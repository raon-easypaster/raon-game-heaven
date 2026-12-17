'use strict';
// 라온 게임 천국 — 노트북 한 대가 서버가 되고, 참가자 폰은 같은 와이파이로 접속한다.

// 자동 업데이트로 받아 둔 새 프로그램이 있으면 그것을 실행 (게임 폴더 안 파일은 그대로, data/app-update)
if (!process.env.RAON_BUNDLE_DIR) {
  process.env.RAON_BUNDLE_DIR = __dirname;
  const updater = require('./lib/updater');
  const next = updater.pick(__dirname);
  if (next) {
    try { require(next); return; }   // eslint-disable-line no-unreachable
    catch (e) { console.error('받아 둔 새 버전을 켜지 못해 게임 폴더에 든 버전으로 켭니다:', e); updater.markBad(next, e); }
  }
}
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { WebSocketServer } = require('ws');
const QRCode = require('qrcode');
const { GAMES, TEAMS, POINTS, CHARS, LOOKS, isQuiz } = require('./public/shared.js');

const PORT = Number(process.env.PORT) || 4800;
const updater = require('./lib/updater');
const HOME = updater.home();                  // 게임 폴더 (자료는 늘 여기: data·quizzes)
const PUB = path.join(__dirname, 'public');   // 프로그램 (업데이트로 받은 새 버전이면 그쪽 것)
const SAVE_DIR = updater.dataDir();
const SAVE_FILE = path.join(SAVE_DIR, 'state.json');

function lanIP() {
  const nets = os.networkInterfaces();
  const names = ['en0', 'en1', ...Object.keys(nets)];
  for (const name of names) {
    for (const n of nets[name] || []) {
      if (n.family === 'IPv4' && !n.internal) return n.address;
    }
  }
  return 'localhost';
}
const LAN_URL = `http://${lanIP()}:${PORT}/join`;
let JOIN_URL = process.env.JOIN_URL || LAN_URL;

// ---------- 인터넷 터널 (https 주소) ----------
// cloudflared 가 있고 인터넷이 되면 무료 https 주소를 받아 QR 을 그 주소로 바꾼다.
// https 여야 폰의 흔들기·기울이기 센서를 쓸 수 있고, 폰이 LTE 로도 들어올 수 있다.
// 끄려면: NO_TUNNEL=1 node server.js
let tunnel = null, tunnelTries = 0, stopping = false;
const TUNNEL_MAX_TRIES = 5;
function findCloudflared() {
  const exe = process.platform === 'win32' ? 'cloudflared.exe' : 'cloudflared';
  const pf = [process.env.ProgramFiles, process.env['ProgramFiles(x86)']].filter(Boolean).map((d) => path.join(d, 'cloudflared', exe));
  const onPath = (process.env.PATH || '').split(path.delimiter).filter(Boolean).map((d) => path.join(d, exe));
  // 게임 폴더 안 → 맥 홈브루 → 윈도우 Program Files → PATH 순서로 찾는다
  for (const p of [path.join(HOME, exe), '/opt/homebrew/bin/cloudflared', '/usr/local/bin/cloudflared', ...pf, ...onPath]) {
    try { if (fs.statSync(p).isFile()) return p; } catch { /* 없음 */ }
  }
  return null;
}
// 고정 주소: 고정주소_설정.command 가 data/fixed_tunnel.json 을 만들면 늘 그 주소를 쓴다(끊겨 다시 이어도 같은 주소)
function fixedTunnel() {
  try {
    const c = JSON.parse(fs.readFileSync(path.join(SAVE_DIR, 'fixed_tunnel.json'), 'utf8'));
    if (c && /^[a-z0-9-]+$/i.test(c.name || '') && /^[a-z0-9.-]+$/i.test(c.hostname || '')) return c;
  } catch { /* 없음 */ }
  return null;
}
function startTunnel() {
  const bin = findCloudflared();
  if (process.env.NO_TUNNEL || process.env.JOIN_URL || !bin) {
    if (!bin && !process.env.NO_TUNNEL) console.log('  (cloudflared 가 없어 같은 와이파이 주소로만 접속돼요)');
    return;
  }
  tunnelTries++;
  console.log(`  인터넷 https 주소를 받는 중… (${tunnelTries}번째)`);
  const { spawn } = require('child_process');
  const fixed = fixedTunnel();
  tunnel = fixed
    ? spawn(bin, ['tunnel', '--no-autoupdate', 'run', '--url', `http://localhost:${PORT}`, fixed.name], { stdio: ['ignore', 'pipe', 'pipe'] })
    : spawn(bin, ['tunnel', '--no-autoupdate', '--url', `http://localhost:${PORT}`], { stdio: ['ignore', 'pipe', 'pipe'] });
  const onData = (buf) => {
    const m = fixed
      ? (/Registered tunnel connection/.test(String(buf)) ? [`https://${fixed.hostname}`] : null)
      : String(buf).match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);
    if (m && !JOIN_URL.startsWith('https://')) {
      JOIN_URL = m[0] + '/join'; tunnelSince = Date.now(); tunnelBusy = false;
      console.log(`  ✅ 인터넷 주소: ${JOIN_URL}  (LTE 로도 접속 · 흔들기 게임 가능)`);
      broadcast();
    }
  };
  tunnel.stdout.on('data', onData);
  tunnel.stderr.on('data', onData);
  tunnel.on('exit', () => {
    const had = JOIN_URL.startsWith('https://');
    JOIN_URL = LAN_URL; tunnel = null;
    if (wss) broadcast();
    if (stopping) return;
    if (had) tunnelTries = 0; // 잘 되다 끊긴 것이면 처음부터 다시
    if (tunnelTries < TUNNEL_MAX_TRIES) {
      console.log(had ? (quickRestart ? '  🔄 새 인터넷 주소를 받는 중…' : '  ⚠️ 인터넷 터널이 끊겼어요. 30초 뒤 다시 연결해요 (그동안은 같은 와이파이 주소)')
                      : '  (인터넷 주소를 아직 못 받았어요. 30초 뒤 다시 해 볼게요 · 그동안은 같은 와이파이 주소)');
      setTimeout(startTunnel, quickRestart ? 2000 : 30000); quickRestart = false;
    } else {
      console.log('  (인터넷 주소를 아직 못 받았어요. 같은 와이파이 주소로 진행하면서 2분마다 다시 해 볼게요 · 흔들기 게임은 잠겨요)');
      setTimeout(startTunnel, 120000);   // 행사 중에는 포기하지 않는다
    }
  });
}
// ---------- 터널 감시 ----------
// cloudflared 는 살아 있는데 주소만 인터넷에서 사라지는 일이 있다(2026-12-10 두 번).
// 2분마다 바깥 DNS(1.1.1.1·8.8.8.8)로 우리 주소를 찾아 /__alive 에 들어가 보고,
// 우리 서버가 낸 표가 돌아오지 않으면 20초 뒤 한 번 더 보고, 그래도 안 되면 터널을 새로 연다.
const crypto = require('crypto');
const ALIVE = crypto.randomBytes(8).toString('hex');
const CHECK_MS = Number(process.env.TUNNEL_CHECK_MS) || 120000;
let tunnelSince = 0, checking = false, quickRestart = false;
// 터널을 거쳐 온 폰이 마지막으로 답한 때. 빠른 터널은 한 번에 200개까지라 꽉 차면 /__alive 가 막히는데,
// 그래도 폰들과 주고받는 게 있으면 터널은 살아 있는 것이므로 새로 열지 않는다(열면 모두 끊긴다).
let tunnelSeen = 0, tunnelBusy = false;
function probeTunnel() {
  return new Promise((done) => {
    const base = JOIN_URL.replace(/\/join$/, '');
    let host; try { host = new URL(base).hostname; } catch { return done(false); }
    const dns = require('dns');
    const rs = new dns.Resolver(); rs.setServers(['1.1.1.1', '8.8.8.8']);
    const timer = setTimeout(() => done(false), 15000);
    rs.resolve4(host, (err, ips) => {
      if (err || !ips || !ips.length) { clearTimeout(timer); return done(false); }
      const req = require('https').get({ host: ips[0], servername: host, headers: { Host: host }, path: '/__alive', timeout: 12000 }, (res) => {
        let body = ''; res.on('data', (d) => { body += d; }); res.on('end', () => { clearTimeout(timer); done(res.statusCode === 200 && body.trim() === ALIVE); });
      });
      req.on('error', () => { clearTimeout(timer); done(false); });
      req.on('timeout', () => req.destroy());
    });
  });
}
async function watchTunnel() {
  if (checking || stopping || !tunnel || !JOIN_URL.startsWith('https://')) return;
  if (Date.now() - tunnelSince < 60000) return;   // 새 주소는 퍼지는 데 시간이 걸린다
  checking = true;
  try {
    const alive = () => Date.now() - tunnelSeen < 45000;
    if (await probeTunnel()) { if (tunnelBusy) { tunnelBusy = false; broadcast(); } return; }
    await new Promise((r) => setTimeout(r, 20000));
    if (stopping || !tunnel || !JOIN_URL.startsWith('https://')) return;
    if (await probeTunnel()) { if (tunnelBusy) { tunnelBusy = false; broadcast(); } return; }
    if (alive()) {   // 폰들은 터널로 잘 오가는데 새 요청만 막힘 = 인원이 가득 참
      if (!tunnelBusy) { tunnelBusy = true; broadcast(); console.log('  ⚠️ 인터넷 주소 인원이 가득 찼어요(약 200명). 더 들어올 사람은 같은 와이파이 주소로 들어오세요'); }
      return;
    }
    console.log(fixedTunnel() ? '  ⚠️ 고정 주소가 응답하지 않아요. 터널을 다시 이어요 (주소는 그대로)' : '  ⚠️ 인터넷 주소가 응답하지 않아요. 터널을 새로 열어요 (참가 주소가 바뀌어요)');
    quickRestart = true;
    try { tunnel.kill('SIGKILL'); } catch { /* 이미 꺼짐 */ }   // 멈춰 버린 cloudflared 도 확실히 끈다
  } finally { checking = false; }
}
if (!process.env.NO_TUNNEL && !process.env.JOIN_URL) setInterval(watchTunnel, CHECK_MS).unref();
function stopTunnel() { stopping = true; if (tunnel) { try { tunnel.kill(); } catch { /* 이미 꺼짐 */ } } }
process.on('exit', stopTunnel);
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => { stopTunnel(); process.exit(0); });

// ---------- 상태 ----------
function fresh() {
  return { teamCount: 6, totals: TEAMS.map(() => 0), players: {}, phase: 'lobby', game: null, history: [], podiumStep: 0, names: [], allowRename: true, lang: 'ko' };
}
let S = fresh();
try {
  Object.assign(S, JSON.parse(fs.readFileSync(SAVE_FILE, 'utf8')));
  // 게임 도중 꺼졌다면 그 판만 취소하고 대기 화면으로 (누적 점수는 그대로)
  if (S.game && !['result', 'board'].includes(S.phase)) { S.game = null; S.phase = 'lobby'; }
} catch { /* 처음 실행 */ }

let saveTimer = null;
function saveNow() {   // 기다리던 저장을 바로 씀 (업데이트로 다시 켜기 전에)
  clearTimeout(saveTimer);
  try { fs.mkdirSync(SAVE_DIR, { recursive: true }); fs.writeFileSync(SAVE_FILE, JSON.stringify(S)); } catch (e) { console.error('저장하지 못함:', e.message); }
}
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    fs.mkdirSync(SAVE_DIR, { recursive: true });
    fs.writeFile(SAVE_FILE, JSON.stringify(S), () => {});
  }, 400);
}

const int = (v) => Math.trunc(Number(v)) || 0;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const cleanName = (s) => String(s || '').replace(/[<>&"'`]/g, '').trim().slice(0, 10);
// 팀 이름: 끝의 '팀'은 화면이 붙이므로 뺀다 · 8자까지 · 비우면 처음 이름(성경 인물)으로
const cleanTeamName = (s) => String(s || '').replace(/[<>&"'`\n\r]/g, '').trim().replace(/\s*팀$/, '').trim().slice(0, 8);
const teamName = (i) => (S.names && S.names[i]) || TEAMS[i].name;
// 팀 캐릭터: 정해진 그림(CHARS) 중에서만 · 다른 팀이 쓰는 그림은 못 고름
const teamIcon = (i) => (S.icons && S.icons[i]) || TEAMS[i].icon;
function setTeamIcon(i, icon) {
  if (!CHARS.includes(icon)) return false;
  for (let j = 0; j < S.teamCount; j++) if (j !== i && teamIcon(j) === icon) return false;
  if (!Array.isArray(S.icons)) S.icons = [];
  S.icons[i] = icon === TEAMS[i].icon ? null : icon;
  return true;
}
// 3D 캐릭터 생김새: LOOKS 중에서 · 여러 팀이 같아도 됨 (옷 색이 팀마다 다름)
const teamLook = (i) => (S.looks && S.looks[i]) || 'cap';
function setTeamLook(i, look) {
  if (!LOOKS.some((l) => l.id === look)) return false;
  if (!Array.isArray(S.looks)) S.looks = [];
  S.looks[i] = look === 'cap' ? null : look;
  return true;
}
function setTeamName(i, raw) {
  if (!Array.isArray(S.names)) S.names = [];
  const n = cleanTeamName(raw);
  S.names[i] = n && n !== TEAMS[i].name ? n : null;
}
// 팀 색 칸: 조를 지우면 뒤 조들이 당겨지는데, 색·생김새 그림은 그 조를 따라가야 하므로 '몇 번 색'을 따로 둔다
const teamCi = (i) => (S.cis && Number.isInteger(S.cis[i]) ? S.cis[i] : i);
// 팀 수를 늘려 새 조가 생길 때, 이미 쓰는 이름·그림·색과 겹치지 않는 처음 조를 골라 준다
function freshSlot(i) {
  const used = { n: new Set(), ic: new Set(), ci: new Set() };
  for (let j = 0; j < i; j++) { used.n.add(teamName(j)); used.ic.add(teamIcon(j)); used.ci.add(teamCi(j)); }
  if (!used.n.has(teamName(i)) && !used.ic.has(teamIcon(i)) && !used.ci.has(teamCi(i))) return;
  const k = TEAMS.findIndex((t, x) => !used.n.has(t.name) && !used.ic.has(t.icon) && !used.ci.has(x));
  if (k < 0) return;
  for (const key of ['names', 'icons', 'looks', 'cis']) if (!Array.isArray(S[key])) S[key] = [];
  S.names[i] = TEAMS[k].name === TEAMS[i].name ? null : TEAMS[k].name;
  S.icons[i] = TEAMS[k].icon === TEAMS[i].icon ? null : TEAMS[k].icon;
  S.looks[i] = null; S.cis[i] = k === i ? null : k;
}
// 조 하나 지우기: 그 조만 빠지고 뒤 조들이 이름·그림·생김새·색·점수·사람을 데리고 한 칸씩 당겨진다
function removeTeam(t) {
  if (S.teamCount <= 2 || t < 0 || t >= S.teamCount) return false;
  const n = S.teamCount;
  const keep = Array.from({ length: n }, (_, i) => ({ name: teamName(i), icon: teamIcon(i), look: teamLook(i), ci: teamCi(i), total: S.totals[i] || 0 })).filter((_, i) => i !== t);
  S.names = []; S.icons = []; S.looks = []; S.cis = [];
  keep.forEach((k, i) => {
    S.names[i] = k.name === TEAMS[i].name ? null : k.name;
    S.icons[i] = k.icon === TEAMS[i].icon ? null : k.icon;
    S.looks[i] = k.look === 'cap' ? null : k.look;
    S.cis[i] = k.ci === i ? null : k.ci;
  });
  S.totals = TEAMS.map((_, i) => (i < keep.length ? keep[i].total : 0));
  for (const p of Object.values(S.players)) {
    if (p.team == null) continue;
    if (p.team === t) p.team = null; else if (p.team > t) p.team -= 1;
  }
  for (const h of S.history) h.result = (h.result || []).filter((x) => x.team !== t).map((x) => ({ ...x, team: x.team > t ? x.team - 1 : x.team }));
  S.teamCount = n - 1;
  return true;
}
const validTeam = (p) => p && p.team != null && p.team >= 0 && p.team < S.teamCount;

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
// ---------- 퀴즈 세트 (quizzes/*.json) ----------
// 세트: { title, icon, seconds, count(0=전부), shuffle, created, questions: [...] }
// 문제: OX     { "type":"ox",     "q":"...", "a":"O"|"X", "note":"..." }
//       4지선다 { "type":"choice", "q":"...", "choices":["가","나","다","라"], "a":"정답 글자", "note":"..." }
//       단답형  { "type":"text",   "q":"...", "a":"정답", "alts":["다른 정답"], "note":"..." }
// 퀴즈는 두 곳: 게임 폴더/quizzes(진행 화면에서 만든 것·처음 깔 때 든 것) + 프로그램에 든 기본 퀴즈(업데이트로 새로 들어옴)
// 같은 이름이면 진행 화면에서 고친(saved) 것이 이기고, 아니면 프로그램에 든 새 것이 이긴다. 지운 기본 퀴즈는 _hidden.json 에 적어 둔다
const QUIZ_DIR = path.join(HOME, 'quizzes');
const APP_QUIZ_DIR = path.join(__dirname, 'quizzes');
const HIDDEN_FILE = path.join(QUIZ_DIR, '_hidden.json');
const hiddenSets = () => { try { const a = JSON.parse(fs.readFileSync(HIDDEN_FILE, 'utf8')); return new Set(Array.isArray(a) ? a : []); } catch { return new Set(); } };
const SET_ID = /^[a-z0-9-]{1,40}$/;
const normAns = (s) => String(s).normalize('NFC').replace(/[\s.,!?·'"]/g, '').toLowerCase();

function qType(x) {
  if (x.type) return x.type;
  if (Array.isArray(x.choices)) return 'choice';
  if (x.a === 'O' || x.a === 'X') return 'ox';
  return 'text';
}
function normalizeQuiz(x) {
  if (!x || typeof x.q !== 'string' || !x.q.trim()) return null;
  const note = String(x.note || '');
  const type = qType(x);
  if (type === 'choice') {
    const choices = (x.choices || []).map(String).filter((s) => s.trim()).slice(0, 4);
    const opts = shuffle([...choices]);
    const ans = opts.indexOf(String(x.a));
    return opts.length >= 2 && ans >= 0 ? { type, q: x.q, opts, ans, note } : null;
  }
  if (type === 'ox') return x.a === 'O' || x.a === 'X' ? { type, q: x.q, opts: ['O', 'X'], ans: x.a === 'O' ? 0 : 1, note } : null;
  if (type === 'text' && String(x.a || '').trim()) {
    const accept = [x.a, ...(Array.isArray(x.alts) ? x.alts : [])].map(normAns).filter(Boolean);
    return { type, q: x.q, opts: null, ans: String(x.a), accept, note };
  }
  return null;
}
const readJSON = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
function readSet(id) {
  if (!SET_ID.test(id) || hiddenSets().has(id)) return null;
  const user = readJSON(path.join(QUIZ_DIR, id + '.json'));
  const app = APP_QUIZ_DIR === QUIZ_DIR ? null : readJSON(path.join(APP_QUIZ_DIR, id + '.json'));
  const s = user && (user.saved || !app) ? user : app || user;
  return s ? { ...s, id } : null;
}
function listSets() {
  const ids = new Set();
  for (const d of [QUIZ_DIR, APP_QUIZ_DIR]) {
    try { for (const f of fs.readdirSync(d)) if (f.endsWith('.json') && SET_ID.test(f.slice(0, -5))) ids.add(f.slice(0, -5)); } catch { /* 없음 */ }
  }
  return [...ids]
    .map((id) => readSet(id)).filter(Boolean)
    .map((s) => ({ id: s.id, title: s.title || '이름 없는 퀴즈', icon: s.icon || '📝', n: (s.questions || []).length, created: s.created || 0, typed: (s.questions || []).some((q) => q.type === 'text') }))
    .sort((a, b) => a.created - b.created);
}
let SETS = listSets();

function topPlayers(scores, n) {
  return Object.entries(scores)
    .filter(([pid]) => validTeam(S.players[pid]))
    .sort((a, b) => b[1] - a[1]).slice(0, n)
    .map(([pid, score]) => { const p = S.players[pid]; return { name: p.name || `${teamName(p.team)}팀 친구`, team: p.team, score }; });
}

// 진행 화면의 퀴즈 만들기에서 보낸 세트를 검사해서 저장
function cleanSet(body) {
  const str = (v, n) => String(v == null ? '' : v).slice(0, n);
  const qs = (Array.isArray(body.questions) ? body.questions : []).slice(0, 200).map((x) => {
    const type = ['ox', 'choice', 'text'].includes(x && x.type) ? x.type : qType(x || {});
    const o = { type, q: str(x.q, 200).trim(), a: str(x.a, 40).trim(), note: str(x.note, 120).trim() };
    if (type === 'choice') o.choices = (Array.isArray(x.choices) ? x.choices : []).slice(0, 4).map((c) => str(c, 40).trim());
    if (type === 'text') o.alts = (Array.isArray(x.alts) ? x.alts : []).slice(0, 5).map((c) => str(c, 40).trim()).filter(Boolean);
    return o;
  }).filter((x) => x.q);
  return {
    title: str(body.title, 40).trim() || '이름 없는 퀴즈',
    icon: str(body.icon, 8).trim() || '📝',
    seconds: clamp(int(body.seconds) || 15, 5, 120),
    count: clamp(int(body.count), 0, 200),
    shuffle: body.shuffle !== false,
    questions: qs,
  };
}

// ---------- 접속 ----------
let wss;
function onlinePlayers() {
  const set = new Set();
  for (const c of wss.clients) {
    if (c.meta && c.meta.role === 'player' && validTeam(S.players[c.meta.pid])) set.add(c.meta.pid);
  }
  return [...set];
}
function allDone() {
  const on = onlinePlayers();
  return on.length > 0 && on.every((p) => S.game.done[p]);
}
function allAnswered() {
  const on = onlinePlayers();
  return on.length > 0 && on.every((p) => p in S.game.quiz.answers);
}

function teamStats() {
  const G = S.game;
  const sum = Array(S.teamCount).fill(0), cnt = Array(S.teamCount).fill(0);
  for (const [pid, v] of Object.entries(G.scores)) {
    const p = S.players[pid];
    if (!validTeam(p)) continue;
    sum[p.team] += v; cnt[p.team]++;
  }
  return sum.map((s, i) => ({ team: i, avg: cnt[i] ? s / cnt[i] : 0, n: cnt[i] }));
}

function finishRound() {
  const G = S.game;
  const stats = teamStats().filter((s) => s.n > 0).sort((a, b) => b.avg - a.avg);
  let rank = 0, prev = null;
  stats.forEach((s, i) => {
    if (prev === null || Math.abs(s.avg - prev) > 1e-9) rank = i;
    prev = s.avg;
    s.rank = rank + 1;
    s.points = POINTS[rank] ?? 1;
    S.totals[s.team] += s.points;
  });
  G.result = stats;
  if (G.quiz) G.top = topPlayers(G.scores, 5);
  S.history.push({ id: G.id, at: Date.now(), result: stats.map((s) => ({ team: s.team, points: s.points })) });
  S.phase = 'result';
  save(); broadcast();
}

function reveal() {
  const G = S.game, Q = G.quiz;
  const item = Q.list[Q.idx], span = G.perQuestion * 1000;
  const per = Array.from({ length: S.teamCount }, () => ({ right: 0, total: 0 }));
  const gains = {};
  for (const [pid, a] of Object.entries(Q.answers)) {
    const p = S.players[pid];
    if (!validTeam(p)) continue;
    per[p.team].total++;
    const right = item.type === 'text' ? item.accept.includes(normAns(a.c)) : a.c === item.ans;
    // 정답이면 500점 + 빨리 낸 만큼 최대 500점
    const pts = right ? Math.round(500 + 500 * clamp(1 - (a.at - G.startsAt) / span, 0, 1)) : 0;
    if (right) per[p.team].right++;
    G.scores[pid] = (G.scores[pid] || 0) + pts;
    gains[pid] = pts;
  }
  Q.gains = gains;
  Q.top = topPlayers(G.scores, 5);
  Q.lastReveal = per;
  S.phase = 'reveal';
  save(); broadcast();
}

function publicState() {
  const G = S.game;
  const online = new Set(onlinePlayers());
  const members = Array(S.teamCount).fill(0), onlineBy = Array(S.teamCount).fill(0);
  for (const [pid, p] of Object.entries(S.players)) {
    if (!validTeam(p)) continue;
    members[p.team]++;
    if (online.has(pid)) onlineBy[p.team]++;
  }
  const teams = TEAMS.slice(0, S.teamCount).map((t, i) => ({
    i, name: teamName(i), base: t.name, icon: teamIcon(i), baseIcon: t.icon, look: teamLook(i), color: TEAMS[teamCi(i)].color, ci: teamCi(i), total: S.totals[i], members: members[i], online: onlineBy[i],
  }));
  let game = null;
  if (G) {
    game = {
      id: G.id, title: G.title || null, icon: G.icon || null, perQuestion: G.perQuestion || null,
      startsAt: G.startsAt, endsAt: G.endsAt, live: teamStats(),
      doneCount: Object.keys(G.done).length, playing: Object.keys(G.scores).length, result: G.result, top: G.top || null,
    };
    if (G.quiz) {
      const Q = G.quiz, item = Q.list[Q.idx], shown = S.phase === 'reveal';
      game.quiz = {
        idx: Q.idx, total: Q.list.length, type: item.type, q: item.q, opts: item.opts, answered: Object.keys(Q.answers).length,
        ans: shown ? item.ans : null, note: shown ? item.note || '' : null,
        perTeam: shown ? Q.lastReveal : null, top: shown ? Q.top : null,
      };
    }
  }
  return { t: 'state', now: Date.now(), phase: S.phase, teams, game, podiumStep: S.podiumStep, rounds: S.history.length, online: online.size, joinUrl: JOIN_URL, lanUrl: LAN_URL, tunnelBusy, secure: JOIN_URL.startsWith('https://'), sets: SETS, allowRename: S.allowRename !== false, lang: S.lang || 'ko', version: APP_VERSION, boot: BOOT, updateCheck: S.updateCheck !== false };
}

function sendTo(ws, base) {
  if (ws.readyState !== 1) return;
  let msg = base || publicState();
  if (ws.meta.role === 'player') {
    const pid = ws.meta.pid, p = S.players[pid], G = S.game;
    msg = {
      ...msg,
      me: {
        pid, name: p ? p.name : '', team: validTeam(p) ? p.team : null,
        score: G && pid in G.scores ? G.scores[pid] : null,
        done: !!(G && G.done[pid]),
        answer: G && G.quiz && pid in G.quiz.answers ? G.quiz.answers[pid].c : null,
        gain: G && G.quiz && S.phase === 'reveal' && G.quiz.gains ? G.quiz.gains[pid] ?? null : null,
      },
    };
  }
  ws.send(JSON.stringify(msg));
}

let bTimer = null;
function broadcast() {
  if (bTimer) return;
  bTimer = setTimeout(() => {
    bTimer = null;
    const base = publicState();
    for (const c of wss.clients) if (c.meta && c.meta.role) sendTo(c, base);
  }, 100);
}

// ---------- 진행자 명령 ----------
function hostCmd(m) {
  const now = Date.now();
  switch (m.action) {
    case 'setTeams': {
      const before = S.teamCount;
      S.teamCount = clamp(int(m.n), 2, TEAMS.length);
      for (const p of Object.values(S.players)) if (p.team >= S.teamCount) p.team = null;
      for (let i = before; i < S.teamCount; i++) { S.totals[i] = 0; freshSlot(i); }
      break;
    }
    case 'pick': {
      const def = GAMES[m.game];
      if (!def) return;
      if (def.sensor && !JOIN_URL.startsWith('https://')) return; // 센서 게임은 https 주소일 때만
      S.game = { id: m.game, scores: {}, done: {}, startsAt: 0, endsAt: 0, result: null };
      if (def.kind === 'quiz') {
        const set = readSet(String(m.set || ''));
        let list = set ? (set.questions || []).map(normalizeQuiz).filter(Boolean) : [];
        if (!list.length) { S.game = null; return; }
        if (set.shuffle !== false) shuffle(list);
        if (set.count > 0) list = list.slice(0, set.count);
        Object.assign(S.game, { title: set.title || '퀴즈', icon: set.icon || '📝', perQuestion: clamp(int(set.seconds) || 15, 5, 120) });
        S.game.quiz = { list, idx: 0, answers: {} };
      }
      S.phase = 'intro';
      break;
    }
    case 'go': {
      if (S.phase !== 'intro') return;
      const G = S.game;
      G.startsAt = now + 3500;
      G.endsAt = G.startsAt + (G.quiz ? G.perQuestion : GAMES[G.id].duration) * 1000;
      S.phase = 'countdown';
      break;
    }
    case 'nextQ': {
      if (S.phase !== 'reveal') return;
      const G = S.game, Q = G.quiz;
      if (Q.idx + 1 >= Q.list.length) { finishRound(); return; }
      Q.idx++; Q.answers = {};
      G.startsAt = now + 1500;
      G.endsAt = G.startsAt + G.perQuestion * 1000;
      S.phase = 'countdown';
      break;
    }
    case 'endNow': if (S.phase === 'play') S.game.endsAt = now; break;
    case 'abort':
    case 'lobby': S.game = null; S.phase = 'lobby'; break;
    case 'board': S.game = null; S.phase = 'board'; break;
    case 'podium': S.game = null; S.phase = 'podium'; S.podiumStep = 0; break;
    case 'teamName': {
      const t = int(m.team);
      if (t >= 0 && t < TEAMS.length) setTeamName(t, m.name);
      break;
    }
    case 'teamIcon': {
      const t = int(m.team);
      if (t >= 0 && t < S.teamCount) setTeamIcon(t, m.icon);
      break;
    }
    case 'teamLook': {
      const t = int(m.team);
      if (t >= 0 && t < S.teamCount) setTeamLook(t, m.look);
      break;
    }
    case 'resetNames': S.names = []; S.icons = []; S.looks = []; S.cis = []; break;
    case 'removeTeam': if (S.phase === 'lobby' || S.phase === 'board') removeTeam(int(m.team)); break;   // 게임 중에는 못 지움
    case 'allowRename': S.allowRename = !!m.on; break;
    case 'updateCheck': S.updateCheck = !!m.on; break;   // 새 버전 알림 켜기·끄기
    case 'setLang': if (['ko', 'en', 'lo'].includes(m.lang)) S.lang = m.lang; break;
    case 'podiumNext': if (S.phase === 'podium') S.podiumStep = Math.min(S.podiumStep + 1, S.teamCount); break;
    case 'adjust': {
      const t = int(m.team);
      if (t >= 0 && t < S.teamCount) S.totals[t] += clamp(int(m.delta), -100, 100);
      break;
    }
    case 'resetScores': S.totals = TEAMS.map(() => 0); S.history = []; S.game = null; S.phase = 'lobby'; break;
    case 'resetPlayers': S.players = {}; break;
    default: return;
  }
  save(); broadcast();
}

// ---------- 참가자 메시지 ----------
function playerMsg(pid, m) {
  const now = Date.now(), G = S.game;
  if (m.t === 'teamLook') {
    const p = S.players[pid];
    if (!validTeam(p) || S.allowRename === false) return;
    if (!['lobby', 'board', 'result'].includes(S.phase)) return;
    if (setTeamLook(p.team, m.look)) { save(); broadcast(); }
    return;
  }
  if (m.t === 'teamIcon') {
    const p = S.players[pid];
    if (!validTeam(p) || S.allowRename === false) return;
    if (!['lobby', 'board', 'result'].includes(S.phase)) return;
    if (setTeamIcon(p.team, m.icon)) { save(); broadcast(); }
    return;
  }
  if (m.t === 'teamName') {
    const p = S.players[pid];
    if (!validTeam(p) || S.allowRename === false) return;
    if (!['lobby', 'board', 'result'].includes(S.phase)) return; // 게임 중에는 못 바꿈
    setTeamName(p.team, m.name);
    save(); broadcast();
    return;
  }
  if (m.t === 'join') {
    const team = int(m.team);
    if (team < 0 || team >= S.teamCount) return;
    const p = S.players[pid];
    const midGame = !['lobby', 'board', 'result', 'podium'].includes(S.phase);
    if (validTeam(p) && p.team !== team && midGame) return; // 게임 중에는 팀 못 바꿈
    S.players[pid] = { name: cleanName(m.name), team };
    save(); broadcast();
    return;
  }
  const p = S.players[pid];
  if (!validTeam(p) || !G) return;

  const def = GAMES[G.id];
  if (m.t === 'score' && S.phase === 'play' && !isQuiz(G.id)) {
    if (now > G.endsAt + 1500) return;
    if (def.oneShot && G.done[pid]) return;
    let v = Number(m.v);
    if (!Number.isFinite(v) || v < 0) return;
    const el = Math.max(0, (now - G.startsAt) / 1000) + 1;
    const cap = def.perSec ? el * def.perSec : def.max;
    const q = def.dec ? Math.pow(10, def.dec) : 1;   // 소수점 기록(멀리뛰기 7.85m 등)은 그 자리까지 살린다
    v = Math.min(Math.round(v * q) / q, Math.floor(cap));
    G.scores[pid] = Math.max(G.scores[pid] || 0, v);
    if (m.done) G.done[pid] = true;
    if (def.oneShot && allDone()) G.endsAt = Math.min(G.endsAt, now);
    broadcast();
  } else if (m.t === 'answer' && S.phase === 'play' && isQuiz(G.id)) {
    if (now > G.endsAt + 500) return;
    const Q = G.quiz, item = Q.list[Q.idx];
    if (pid in Q.answers) return;
    let c;
    if (item.type === 'text') {
      c = String(m.choice == null ? '' : m.choice).trim().slice(0, 30);
      if (!c) return;
    } else {
      c = Number(m.choice);
      if (!Number.isInteger(c) || c < 0 || c >= item.opts.length) return;
    }
    Q.answers[pid] = { c, at: now };
    if (!(pid in G.scores)) G.scores[pid] = 0;
    if (allAnswered()) G.endsAt = Math.min(G.endsAt, now);
    broadcast();
  }
}

// ---------- 시간 진행 ----------
setInterval(() => {
  const G = S.game;
  if (!G) return;
  const now = Date.now();
  if (S.phase === 'countdown' && now >= G.startsAt) { S.phase = 'play'; broadcast(); }
  else if (S.phase === 'play' && now >= G.endsAt + (isQuiz(G.id) ? 300 : 1000)) {
    if (isQuiz(G.id)) reveal(); else finishRound();
  }
}, 200);

// ---------- HTTP ----------
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.ico': 'image/x-icon',
};
const HOST_ONLY = new Set(['host.html', 'wheel.html', 'host.js', 'maker.html', 'maker.js', 'update.js']);
function sendJSON(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}
function readBody(req, limit = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > limit) { reject(new Error('too big')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}
// 퀴즈 세트 저장·불러오기·지우기 (이 노트북에서만)
async function setsApi(req, res, p) {
  const sub = p.slice('/api/sets'.length).split('/').filter(Boolean);
  if (req.method === 'GET' && sub.length === 0) return sendJSON(res, 200, SETS);
  if (req.method === 'GET' && sub.length === 1) {
    const s = readSet(sub[0]);
    return s ? sendJSON(res, 200, s) : sendJSON(res, 404, { error: '없는 퀴즈예요' });
  }
  // 다른 사이트가 몰래 보내지 못하게, 편집기가 붙이는 머리표가 있어야만 받는다
  if (req.method !== 'POST' || req.headers['x-raon'] !== '1') return sendJSON(res, 400, { error: '잘못된 요청' });
  if (sub.length === 0) {
    let body;
    try { body = JSON.parse(await readBody(req)); } catch { return sendJSON(res, 400, { error: '내용을 읽지 못했어요' }); }
    const set = cleanSet(body);
    if (!set.questions.length) return sendJSON(res, 400, { error: '문제가 하나도 없어요' });
    let id = typeof body.id === 'string' && SET_ID.test(body.id) && readSet(body.id) ? body.id : null;
    const old = id ? readSet(id) : null;
    if (!id) id = 'q' + Date.now().toString(36);
    set.created = old ? old.created || 0 : Date.now();
    set.saved = Date.now();   // 진행 화면에서 고친 것 (업데이트로 들어온 같은 이름의 기본 퀴즈보다 먼저)
    fs.mkdirSync(QUIZ_DIR, { recursive: true });
    fs.writeFileSync(path.join(QUIZ_DIR, id + '.json'), JSON.stringify(set, null, 2));
    SETS = listSets(); broadcast();
    return sendJSON(res, 200, { id });
  }
  if (sub.length === 2 && sub[1] === 'delete' && readSet(sub[0])) {
    // 바로 지우지 않고 quizzes/_지운퀴즈 폴더로 옮긴다 (되살릴 수 있게)
    const trash = path.join(QUIZ_DIR, '_지운퀴즈');
    fs.mkdirSync(trash, { recursive: true });
    const own = path.join(QUIZ_DIR, sub[0] + '.json');
    if (fs.existsSync(own)) fs.renameSync(own, path.join(trash, `${sub[0]}-${Date.now()}.json`));
    if (APP_QUIZ_DIR !== QUIZ_DIR && fs.existsSync(path.join(APP_QUIZ_DIR, sub[0] + '.json')) || /-/.test(sub[0])) {
      // 기본 퀴즈(프로그램에 든 것)는 지워도 업데이트 때 다시 들어오지 않게 적어 둔다
      const h = hiddenSets(); h.add(sub[0]);
      fs.writeFileSync(HIDDEN_FILE, JSON.stringify([...h]));
    }
    SETS = listSets(); broadcast();
    return sendJSON(res, 200, { ok: true });
  }
  return sendJSON(res, 404, { error: '없는 요청' });
}
// ---------- 새 버전 알림·자동 설치 ----------
// GitHub 배포에서 최신 버전 번호와 설명만 확인 (6시간에 한 번, 이쪽 정보는 보내지 않음)
const APP_VERSION = require('./package.json').version;
const BOOT = crypto.randomBytes(4).toString('hex');   // 켤 때마다 바뀜 → 열린 화면이 새 버전으로 다시 켜진 것을 알아채고 새로고침
const DOWNLOAD_PAGE = 'https://raon-easypaster.github.io/raon-game-heaven/';
const RELEASE_API = process.env.RAON_UPDATE_API || 'https://api.github.com/repos/raon-easypaster/raon-game-heaven/releases/latest';
const upd = { at: 0, latest: null, notes: '', page: '', pkg: '', sums: '', sig: '', busy: false };
// 배포 설명에서 '받기' 표 앞까지만 (무엇이 바뀌었는지)
const releaseNotes = (body) => String(body || '').split(/\n#{2,3}\s*받기/)[0].replace(/^##\s*라온 게임 천국 v[\d.]+\s*\n/, '').trim().slice(0, 4000);
// 받는 주소는 우리 깃허브 배포 파일만 (다른 곳으로 받지 않음)
const okAsset = (u) => { try { const x = new URL(u); return x.protocol === 'https:' && x.hostname === 'github.com' && x.pathname.startsWith('/raon-easypaster/raon-game-heaven/releases/download/'); } catch { return false; } };
async function fetchRelease() {
  const r = await fetch(RELEASE_API, { headers: { 'User-Agent': 'raon-game-heaven', Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(6000) });
  if (!r.ok) throw new Error('깃허브 응답 ' + r.status);
  const j = await r.json();
  const tag = String(j.tag_name || '').replace(/^v/, '');
  if (!/^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(tag)) throw new Error('버전 번호를 읽지 못함');
  const asset = (n) => ((j.assets || []).find((x) => x.name === n) || {}).browser_download_url || '';
  const test = !!process.env.RAON_UPDATE_API;   // 자동 점검에서만 다른 주소 허용
  const pick = (n) => { const u = asset(n); return u && (test || okAsset(u)) ? u : ''; };
  Object.assign(upd, { latest: tag, notes: releaseNotes(j.body), page: String(j.html_url || ''), pkg: pick(updater.UPDATE_ASSET), sums: pick(updater.SUMS), sig: pick(updater.SUMS + '.sig') });
}
async function getBuf(url, max) {
  const r = await fetch(url, { headers: { 'User-Agent': 'raon-game-heaven' }, redirect: 'follow', signal: AbortSignal.timeout(10 * 60e3) });
  if (!r.ok) throw new Error('받지 못했습니다 (' + r.status + ')');
  const b = Buffer.from(await r.arrayBuffer());
  if (b.length > max) throw new Error('파일이 너무 큽니다');
  return b;
}
async function updateApi(req, res, p, url) {
  if (p === '/api/update' && req.method === 'GET') {
    if (S.updateCheck === false) return sendJSON(res, 200, { current: APP_VERSION, off: true });
    if (Date.now() - upd.at > 6 * 3600e3 || (url.searchParams.get('now') === '1' && Date.now() - upd.at > 60e3)) {
      upd.at = Date.now();
      try { await fetchRelease(); } catch { upd.at = Date.now() - 6 * 3600e3 + 10 * 60e3; }   // 인터넷이 없으면 조용히 넘어감, 10분 뒤 다시
    }
    const newer = !!upd.latest && updater.isNewer(upd.latest, APP_VERSION);
    return sendJSON(res, 200, { current: APP_VERSION, latest: upd.latest, newer, url: DOWNLOAD_PAGE,
      notes: newer ? upd.notes : '', page: /^https:\/\/github\.com\//.test(upd.page) ? upd.page : '',
      canInstall: newer && !!upd.pkg && !!upd.sums && !!upd.sig, installing: upd.busy });
  }
  // 지금 업데이트: 서명 확인 → 받기 → 확인값 대조 → 게임 폴더/data/app-update 에 풀기 → 다시 켜기
  if (p === '/api/update/install' && req.method === 'POST' && req.headers['x-raon'] === '1') {
    if (upd.busy) return sendJSON(res, 409, { error: '이미 업데이트하는 중이에요' });
    if (!upd.latest || !updater.isNewer(upd.latest, APP_VERSION) || !upd.pkg || !upd.sums) return sendJSON(res, 400, { error: '설치할 새 버전이 없어요' });
    if (!upd.sig) return sendJSON(res, 400, { error: '이 배포에는 서명이 없어 자동으로 설치하지 않아요. 받는 곳에서 새 게임 폴더를 받아 바꿔 넣으세요', manual: true });
    upd.busy = true;
    try {
      const sums = (await getBuf(upd.sums, 64 * 1024)).toString('utf8');
      const sig = (await getBuf(upd.sig, 4 * 1024)).toString('utf8');
      // 서명부터 확인 (틀리면 큰 파일은 받지도 않음)
      if (!updater.verifySig(sums, sig)) throw Object.assign(new Error('배포 파일의 서명이 맞지 않아 설치하지 않았어요. 받는 곳에서 새 게임 폴더를 받아 바꿔 넣으세요'), { manual: true });
      if (!updater.sumFor(sums, updater.UPDATE_ASSET)) throw new Error('확인값(SHA256SUMS)에 업데이트 파일이 없어요');
      const pkg = await getBuf(upd.pkg, 150 * 1024 * 1024);
      saveNow();
      const r = updater.install(pkg, { expectVersion: upd.latest, currentVersion: APP_VERSION, sums, sig });
      sendJSON(res, 200, { ok: true, version: r.version });
      setTimeout(restartSelf, 400);
    } catch (e) {
      upd.busy = false;
      sendJSON(res, 500, { error: e.message, manual: !!e.manual });
    }
    return;
  }
  return sendJSON(res, 400, { error: '잘못된 요청' });
}
// 다시 켜기
// - 시작 파일(앱·시작.command·Start.bat)로 켰으면: 저장하고 끝 코드 75로 꺼짐 → 시작 파일이 곧바로 다시 켬 (같은 창·같은 기록 파일)
// - 그냥 node server.js 로 켰으면: 새 본체를 먼저 띄워 자료를 다 읽게 한 뒤(준비됨 신호) 지금 것을 끔
function restartSelf() {
  saveNow();
  const bye = (code) => {
    stopTunnel();
    for (const c of wss.clients) { try { c.terminate(); } catch { /* 이미 끊김 */ } }
    try { server.closeAllConnections && server.closeAllConnections(); } catch { /* 없음 */ }
    server.close();
    setTimeout(() => process.exit(code), 150);
  };
  if (process.env.RAON_LAUNCHER_LOOP === '1') return bye(75);
  const { spawn } = require('child_process');
  const dir = process.env.RAON_BUNDLE_DIR || __dirname;
  const env = { ...process.env, RAON_RESTARTED: '1' };
  delete env.RAON_BUNDLE_DIR;   // 새 본체가 받아 둔 버전을 다시 고르게
  try {
    if (process.platform === 'win32') {
      spawn('cmd.exe', ['/c', 'start', '"Raon Game Heaven"', '/min', `"${process.execPath}"`, 'server.js'],
        { cwd: dir, env, detached: true, stdio: 'ignore', windowsHide: true, windowsVerbatimArguments: true }).unref();
      setTimeout(() => bye(0), 300);
    } else {
      const child = spawn(process.execPath, ['server.js'], { cwd: dir, env, detached: true, stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });
      const t = setTimeout(() => bye(0), 30000);   // 준비 신호가 안 와도 30초 뒤엔 넘겨 줌
      child.on('message', (m) => { if (m === 'ready') { clearTimeout(t); child.disconnect(); child.unref(); bye(0); } });
      child.on('exit', (code) => { clearTimeout(t); upd.busy = false; console.error('새 본체가 바로 꺼졌어요 (코드 ' + code + '). 지금 버전으로 계속합니다'); });
    }
  } catch (e) { upd.busy = false; console.error('다시 켜지 못했어요:', e); }
}

// 이 노트북에서 직접 연 것만 진행자로 본다.
// 터널로 들어온 요청도 노트북 안에서 오는 것처럼 보이므로, 주소창 이름과 cloudflare 머리표로 한 번 더 가린다.
const isLocal = (req) =>
  ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress) &&
  /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host || '') &&
  !req.headers['cf-connecting-ip'] && !req.headers['cf-ray'] && !req.headers['x-forwarded-for'];

function notFound(res) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('없는 페이지예요'); }
function sendFile(res, name) {
  fs.readFile(path.join(PUB, name), (e, buf) => {
    if (e) return notFound(res);
    res.writeHead(200, { 'Content-Type': MIME[path.extname(name)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(buf);
  });
}

const server = http.createServer(async (req, res) => {
  let url;
  try { url = new URL(req.url, 'http://x'); } catch { return notFound(res); }
  const local = isLocal(req);
  const p = url.pathname;

  if (p === '/__alive') { res.writeHead(200, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' }); return res.end(ALIVE); }   // 터널 감시용
  if (p === '/') {
    if (!local) { res.writeHead(302, { Location: '/join' }); return res.end(); }
    return sendFile(res, 'host.html');
  }
  if (p === '/join') return sendFile(res, 'join.html');
  if (p === '/wheel') return local ? sendFile(res, 'wheel.html') : notFound(res);
  if (p === '/maker') return local ? sendFile(res, 'maker.html') : notFound(res);
  if (p === '/api/sets' || p.startsWith('/api/sets/')) {
    if (!local) return notFound(res);
    return setsApi(req, res, p).catch(() => sendJSON(res, 500, { error: '저장하지 못했어요' }));
  }
  if (p === '/api/boot') return sendJSON(res, 200, { boot: BOOT, version: APP_VERSION });
  if (p === '/api/update' || p === '/api/update/install') {
    if (!local) return notFound(res);
    return updateApi(req, res, p, url).catch((e) => sendJSON(res, 500, { error: e.message }));
  }
  if (p === '/qr.svg') {
    const svg = await QRCode.toString(JOIN_URL, { type: 'svg', margin: 1, color: { dark: '#111827', light: '#ffffff' } });
    res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-store' });
    return res.end(svg);
  }
  if (p === '/api/players') {
    if (!local) return notFound(res);
    const list = Object.values(S.players).filter(validTeam).map((x) => ({ name: x.name, team: teamName(x.team) }));
    res.writeHead(200, { 'Content-Type': MIME['.json'], 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify(list));
  }

  let rel;
  try { rel = path.normalize(decodeURIComponent(p)).replace(/^[/\\]+/, ''); } catch { return notFound(res); }
  const fp = path.join(PUB, rel);
  if (!fp.startsWith(PUB + path.sep)) return notFound(res);
  if (HOST_ONLY.has(path.basename(fp)) && !local) return notFound(res);
  sendFile(res, rel);
});

wss = new WebSocketServer({ server, path: '/ws' });
wss.on('error', () => { /* 포트 오류는 아래 server.on('error') 에서 다룸 (업데이트 뒤 다시 켤 때 기다렸다 다시 열기) */ });
wss.on('connection', (ws, req) => {
  ws.meta = { role: null, pid: null, local: isLocal(req), viaTunnel: !!(req.headers['cf-ray'] || req.headers['cf-connecting-ip']) };
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; if (ws.meta.viaTunnel) tunnelSeen = Date.now(); });
  ws.on('message', (raw) => {
    if (ws.meta.viaTunnel) tunnelSeen = Date.now();
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    if (m.t === 'hello') {
      if (m.role === 'host' && ws.meta.local) ws.meta.role = 'host';
      else if (m.role === 'player' && typeof m.pid === 'string' && /^[a-z0-9]{6,40}$/i.test(m.pid)) {
        ws.meta.role = 'player'; ws.meta.pid = m.pid;
      }
      sendTo(ws); broadcast();
      return;
    }
    if (ws.meta.role === 'host' && m.t === 'cmd') return hostCmd(m);
    if (ws.meta.role === 'player') return playerMsg(ws.meta.pid, m);
  });
  ws.on('close', () => broadcast());
});
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) { ws.terminate(); continue; }
    ws.isAlive = false; ws.ping();
  }
}, 15000);

if (process.env.RAON_RESTARTED === '1' && process.send) { try { process.send('ready'); } catch { /* 앞 본체 없음 */ } }   // 자료를 다 읽었음 → 앞의 본체가 꺼져도 됨
// 업데이트로 다시 켜질 때는 앞 본체가 포트를 놓을 때까지 잠깐 기다렸다가 연다
let listenTries = 0;
server.on('error', (e) => {
  if (e.code === 'EADDRINUSE' && process.env.RAON_RESTARTED === '1' && ++listenTries < 100) return setTimeout(() => server.listen(PORT), 300);
  throw e;
});
server.listen(PORT, () => {
  console.log('');
  console.log('  🎮 라온 게임 천국이 켜졌어요');
  console.log(`  진행 화면 (이 노트북에서) : http://localhost:${PORT}/`);
  console.log(`  참가 주소 (폰, 같은 와이파이): ${LAN_URL}`);
  console.log('  끄려면 이 창에서 Ctrl + C');
  console.log('');
  startTunnel();
});
