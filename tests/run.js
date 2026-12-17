#!/usr/bin/env node
// 라온 게임 천국 자동 점검 — 명령 하나로 전체를 돌림: node tests/run.js  (하나라도 실패하면 끝 코드 1)
// 실제 자료(data·quizzes)와 켜져 있는 게임(4800번)은 건드리지 않음: 임시 폴더 + 4891번 포트, 깃허브 대신 가짜 배포 서버
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const { spawn, execSync } = require('child_process');
const WebSocket = require('ws');
const { launch, sleep, findChrome } = require('./cdp');
const updater = require('../lib/updater');

const ROOT = path.join(__dirname, '..');
const PORT = 4891;
const B = `http://localhost:${PORT}`;
// 임시 게임 폴더는 게임 폴더 안에 둠 → 받아 둔 새 버전도 위쪽의 node_modules 를 찾아 씀
const HOME = fs.mkdtempSync(path.join(ROOT, '.test-home-'));
let pass = 0, fail = 0;
const ok = (cond, name, detail) => {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '\n      실제: ' + String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 400) : '')); }
};
const killPort = () => { try { execSync(`lsof -tiTCP:${PORT} -sTCP:LISTEN | xargs kill -9`, { stdio: 'ignore' }); } catch { /* 없음 */ } };
// 다른 기기에서 온 요청 흉내 (fetch 는 Host 머리표를 못 바꿔서 http 로)
const getFar = (p) => new Promise((res, rej) => { http.get({ host: '127.0.0.1', port: PORT, path: p, headers: { Host: 'example.org' } }, (r) => { let t = ''; r.on('data', (d) => { t += d; }); r.on('end', () => res({ status: r.statusCode, loc: r.headers.location, text: t.slice(0, 80) })); }).on('error', rej); });
const get = async (p, headers) => { const r = await fetch(B + p, { headers, redirect: 'manual' }); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch { /* 글자 */ } return { status: r.status, text: t, json: j, loc: r.headers.get('location') }; };
const post = async (p, body, headers = { 'X-Raon': '1', 'Content-Type': 'application/json' }) => { const r = await fetch(B + p, { method: 'POST', headers, body: body ? JSON.stringify(body) : '' }); return { status: r.status, json: await r.json().catch(() => null) }; };

// ── 가짜 깃허브 배포 서버 ──
const key = crypto.generateKeyPairSync('ed25519');
const signWith = (text) => crypto.sign(null, Buffer.from(text), key.privateKey).toString('base64');
const rel = { pkg: Buffer.alloc(0), sums: '', sig: '' };
const mock = http.createServer((q, r) => {
  const M = `http://localhost:${mock.address().port}`;
  if (q.url === '/release') {
    r.setHeader('Content-Type', 'application/json');
    return r.end(JSON.stringify({ tag_name: 'v99.0.0', html_url: 'https://github.com/raon-easypaster/raon-game-heaven/releases/tag/v99.0.0',
      body: '## 라온 게임 천국 v99.0.0\n\n### 새로 생긴 것\n- **점검용 새 게임**\n\n### 받기\n| 표 | 받기표 |',
      assets: [{ name: updater.UPDATE_ASSET, browser_download_url: M + '/pkg' }, { name: 'SHA256SUMS.txt', browser_download_url: M + '/sums' }, { name: 'SHA256SUMS.txt.sig', browser_download_url: M + '/sig' }] }));
  }
  if (q.url === '/pkg') return r.end(rel.pkg);
  if (q.url === '/sums') return r.end(rel.sums);
  if (q.url === '/sig') return r.end(rel.sig);
  r.statusCode = 404; r.end();
});

let srv = null;
function start(extraEnv = {}) {
  const env = { ...process.env, PORT: String(PORT), NO_TUNNEL: '1', RAON_HOME: HOME, RAON_UPDATE_API: `http://localhost:${mock.address().port}/release`, RAON_UPDATE_PUBKEY: updater.publicKeyText(key.publicKey), ...extraEnv };
  for (const k of ['RAON_BUNDLE_DIR', 'RAON_RESTARTED', 'RAON_LAUNCHER_LOOP']) if (!(k in extraEnv)) delete env[k];
  srv = spawn(process.execPath, ['server.js'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
  srv.out = ''; srv.stdout.on('data', (d) => { srv.out += d; }); srv.stderr.on('data', (d) => { srv.out += d; });
  return srv;
}
async function waitUp() { for (let i = 0; i < 80; i++) { try { await get('/api/boot'); return true; } catch { await sleep(150); } } return false; }

// 웹소켓으로 진행자·참가자 흉내
function wsClient(hello) {
  const ws = new WebSocket(`ws://localhost:${PORT}/ws`, { headers: { Host: `localhost:${PORT}` } });
  const c = { ws, last: null, waiters: [] };
  ws.on('open', () => ws.send(JSON.stringify(hello)));
  ws.on('error', () => { /* 서버가 다시 켜지는 중 */ });
  ws.on('message', (m) => { const d = JSON.parse(m); if (d.t === 'state') { c.last = d; c.waiters = c.waiters.filter((w) => !w(d)); } });
  c.until = (fn, ms = 4000) => new Promise((res, rej) => { if (c.last && fn(c.last)) return res(c.last); const t = setTimeout(() => rej(new Error('기다린 상태가 오지 않음: ' + JSON.stringify(c.last && { phase: c.last.phase }))), ms); c.waiters.push((d) => { if (fn(d)) { clearTimeout(t); res(d); return true; } return false; }); });
  c.cmd = (action, extra) => ws.send(JSON.stringify({ t: 'cmd', action, ...(extra || {}) }));
  c.send = (o) => ws.send(JSON.stringify(o));
  c.close = () => ws.close();
  return c;
}

async function main() {
  killPort();
  await new Promise((r) => mock.listen(0, r));
  start();
  ok(await waitUp(), '서버: 시험 포트로 켜짐', srv.out);

  console.log('\n[화면·보안]');
  for (const p of ['/', '/join', '/maker', '/wheel', '/host.js', '/update.js', '/player.js', '/icon.png']) {
    const r = await get(p); ok(r.status === 200, `화면: ${p} 열림`, r.status);
  }
  const r1 = await getFar('/'); ok(r1.status === 302 && r1.loc === '/join', '보안: 다른 기기는 진행 화면 대신 참가 화면으로', r1);
  for (const p of ['/maker', '/wheel', '/api/sets', '/api/update', '/host.js', '/update.js']) { const r = await getFar(p); ok(r.status === 404, `보안: 다른 기기는 ${p} 못 봄`, r.status); }
  const qr = await get('/qr.svg'); ok(qr.status === 200 && qr.text.includes('<svg'), '참가 QR 그림 나옴', qr.status);
  const boot0 = (await get('/api/boot')).json;
  ok(boot0 && boot0.version === require('../package.json').version && /^[0-9a-f]{8}$/.test(boot0.boot), '버전·부팅 값 알려 줌', boot0);

  console.log('\n[퀴즈]');
  let sets = (await get('/api/sets')).json;
  ok(['bible-100', 'bible-chosung'].every((id) => sets.some((s) => s.id === id)), '퀴즈: 기본 퀴즈 2개가 보임', sets.map((s) => s.id));
  const bad = await post('/api/sets', { title: 'x', questions: [{ q: '가', a: 'O' }] }, { 'Content-Type': 'application/json' });
  ok(bad.status === 400 && !fs.existsSync(path.join(HOME, 'quizzes')), '퀴즈: 머리표 없는 저장 요청은 거절', bad);
  const mine = await post('/api/sets', { title: '우리 교회 퀴즈', icon: '⛪', questions: [{ type: 'ox', q: '점검 문제', a: 'O' }] });
  ok(mine.json && mine.json.id && fs.existsSync(path.join(HOME, 'quizzes', mine.json.id + '.json')), '퀴즈: 만든 퀴즈가 게임 폴더/quizzes 에 저장됨', mine);
  const tmpq = await post('/api/sets', { title: '지울 퀴즈', questions: [{ type: 'ox', q: '지울 문제', a: 'X' }] });
  const del = await post(`/api/sets/${tmpq.json.id}/delete`);
  sets = (await get('/api/sets')).json;
  ok(del.json && del.json.ok && !sets.some((s) => s.id === tmpq.json.id) && fs.readdirSync(path.join(HOME, 'quizzes', '_지운퀴즈')).length === 1, '퀴즈: 지우면 목록에서 빠지고 _지운퀴즈 로 옮겨짐', del);
  const delb = await post('/api/sets/bible-chosung/delete');
  sets = (await get('/api/sets')).json;
  ok(delb.json && delb.json.ok && !sets.some((s) => s.id === 'bible-chosung') && fs.existsSync(path.join(ROOT, 'quizzes', 'bible-chosung.json')), '퀴즈: 기본 퀴즈를 지우면 숨기기만 함 (프로그램 파일은 그대로)', delb);

  console.log('\n[게임 진행]');
  const host = wsClient({ t: 'hello', role: 'host' });
  let st = await host.until((d) => d.teams);
  ok(st.teams.length === 6 && st.phase === 'lobby' && st.updateCheck === true && st.version, '진행자: 처음 상태 (6팀·대기실·새 버전 알림 켜짐)', { n: st.teams.length, phase: st.phase, u: st.updateCheck });
  const pl = wsClient({ t: 'hello', role: 'player', pid: 'testpid01' });
  await pl.until((d) => d.me);
  pl.send({ t: 'join', team: 1, name: '점검이' });
  st = await host.until((d) => d.teams[1].members === 1);
  ok(st.teams[1].members === 1, '참가자: 팀 고르면 진행 화면에 1명으로 보임');
  host.cmd('teamName', { team: 1, name: '점검' });
  st = await host.until((d) => d.teams[1].name === '점검');
  ok(true, '진행자: 팀 이름 바꾸기');
  host.cmd('pick', { game: 'tap' });
  st = await host.until((d) => d.phase === 'intro');
  host.cmd('go');
  st = await host.until((d) => d.phase === 'countdown');
  ok(st.game && st.game.id === 'tap', '게임: 고르기 → 설명 → 카운트다운');
  host.cmd('abort');
  await host.until((d) => d.phase === 'lobby');
  host.cmd('pick', { game: 'quiz', set: 'bible-100' });
  st = await host.until((d) => d.phase === 'intro');
  ok(st.game && st.game.quiz && st.game.quiz.total > 0, '퀴즈 게임: 기본 퀴즈로 시작', st.game);
  host.cmd('lobby');
  await host.until((d) => d.phase === 'lobby');
  host.cmd('updateCheck', { on: false });
  st = await host.until((d) => d.updateCheck === false);
  const off = (await get('/api/update')).json;
  ok(off && off.off === true, '설정: 새 버전 알림 끄면 확인하지 않음', off);
  host.cmd('updateCheck', { on: true });
  await host.until((d) => d.updateCheck === true);
  pl.close();

  console.log('\n[새 버전 알림·자동 설치]');
  // 가짜 새 버전 99.0.0: 지금 프로그램 + 새 기본 퀴즈 하나
  const NEW = fs.mkdtempSync(path.join(os.tmpdir(), 'rgh-new-'));
  for (const f of ['server.js', 'package.json', 'lib', 'public', 'quizzes']) fs.cpSync(path.join(ROOT, f), path.join(NEW, f), { recursive: true });
  const pj = JSON.parse(fs.readFileSync(path.join(NEW, 'package.json'))); pj.version = '99.0.0'; fs.writeFileSync(path.join(NEW, 'package.json'), JSON.stringify(pj));
  fs.writeFileSync(path.join(NEW, 'quizzes', 'test-new.json'), JSON.stringify({ title: '새 기본 퀴즈', questions: [{ type: 'ox', q: '새 문제', a: 'O' }] }));
  rel.pkg = updater.pack(NEW);
  fs.rmSync(NEW, { recursive: true, force: true });
  rel.sums = '0'.repeat(64) + '  ' + updater.UPDATE_ASSET + '\n';   // 처음엔 틀린 확인값
  rel.sig = signWith(rel.sums);

  const u = (await get('/api/update?now=1')).json;
  ok(u && u.newer && u.latest === '99.0.0' && u.canInstall, '새 버전을 알아봄', u);
  ok(u && u.notes.includes('점검용 새 게임') && !u.notes.includes('받기표') && !u.notes.includes('v99.0.0'), '업데이트 내용에서 머리 줄과 받기 표는 뺌', u && u.notes);

  // 진행 화면(크롬)에 안내 창이 저절로 뜨는지
  let chrome = null;
  if (findChrome()) {
    chrome = await launch(fs.mkdtempSync(path.join(os.tmpdir(), 'rgh-chrome-')), 0, ['--disable-3d-apis']);   // 3D 무대는 점검하지 않음 (무거워서 끔)
    // 3D 화면 때문에 컴퓨터가 바쁘면 대답이 늦을 수 있어 한 번 더 물어봄
    const ev0 = chrome.eval;
    chrome.eval = async (x) => { for (let i = 0; ; i++) { try { return await ev0(x); } catch (e) { if (i >= 3 || !/대답하지 않음/.test(e.message)) throw e; console.log('    (화면이 바빠 다시 물어봄)'); await sleep(1000); } } };
    try {
      await chrome.go(B + '/', 1000);
      // 켜고 4초 뒤 확인함 → 창이 뜰 때까지 최대 30초 기다림 (컴퓨터가 바쁠 때도)
      for (let i = 0; i < 60 && !(await chrome.eval(`!document.querySelector('#modal').hidden`)); i++) await sleep(500);
      const dl = await chrome.eval(`(() => { const m = document.querySelector('#modal'); const t = m.innerText; return { open: !m.hidden, t, btn: !!document.querySelector('#updgo'), bell: (document.querySelector('#upd-bell') || {}).textContent || '' }; })()`);
      ok(dl.open && dl.t.includes('새 버전이 있습니다') && dl.t.includes('v99.0.0') && dl.t.includes('점검용 새 게임') && dl.t.includes('지금 업데이트') && dl.t.includes('나중에') && dl.btn, '진행 화면에 안내 창이 저절로 뜸 (버전·내용·지금 업데이트)', dl);
      ok(dl.bell.includes('99.0.0'), '위쪽에 🔔 새 버전 단추가 생김', dl.bell);
      await chrome.eval(`document.querySelector('#updlater').click()`);
      await chrome.go(B + '/', 6000);
      const again = await chrome.eval(`!document.querySelector('#modal').hidden`);
      ok(!again, '[나중에] 누르면 다시 열어도 그 버전 창은 저절로 안 뜸', again);
      await chrome.eval(`document.querySelector('#upd-bell').click()`);
      ok(await chrome.eval(`!document.querySelector('#modal').hidden && !!document.querySelector('#updgo')`), '🔔 단추로 창을 다시 열 수 있음');
      await chrome.eval(`localStorage.clear()`);
      // 설정에 알림 끄기 항목·버전
      await chrome.eval(`(document.querySelector('#modal').hidden = true, openSettings(), 1)`);
      const sv = await chrome.eval(`({ ck: !!document.querySelector('#uck'), t: document.querySelector('#modal').innerText })`);
      ok(sv.ck && sv.t.includes('새 버전이 나오면 알려 주기') && sv.t.includes('v' + require('../package.json').version), '설정에 「새 버전이 나오면 알려 주기」와 지금 버전이 보임', sv);
      await chrome.go(B + '/join', 1500);
      ok(chrome.errors.length === 0, '진행 화면·참가 화면에 오류 없음', chrome.errors);
      // 업데이트 뒤 저절로 새로고침되는지 보려고 진행 화면을 열어 표시를 남겨 둠
      await chrome.go(B + '/', 1500);
      await chrome.eval(`(window.__before = 1, document.querySelector('#modal').hidden = true, 1)`);
    } catch (e) { ok(false, '화면 점검 중 멈춤', String(e)); }
  } else ok(false, '점검용 크롬을 찾지 못함 (화면 점검을 못 함)');

  const badSum = await post('/api/update/install');
  ok(badSum.status === 500 && /확인값/.test(badSum.json.error) && !fs.existsSync(path.join(HOME, 'data', 'app-update', 'current.json')), '확인값이 틀리면 설치하지 않음', badSum.json);
  rel.sums = updater.sha256(rel.pkg) + '  ' + updater.UPDATE_ASSET + '\n';
  rel.sig = crypto.sign(null, Buffer.from(rel.sums), crypto.generateKeyPairSync('ed25519').privateKey).toString('base64');   // 남의 열쇠로 서명
  const forged = await post('/api/update/install');
  ok(forged.json && /서명/.test(forged.json.error) && forged.json.manual && !fs.existsSync(path.join(HOME, 'data', 'app-update', 'current.json')), '서명이 틀리면 설치하지 않음', forged.json);
  const noHead = await post('/api/update/install', null, {});
  ok(noHead.status === 400, '머리표 없는 설치 요청은 거절', noHead);

  rel.sig = signWith(rel.sums);
  const stateBefore = JSON.parse(fs.readFileSync(path.join(HOME, 'data', 'state.json'), 'utf8'));
  const good = await post('/api/update/install');
  ok(good.json && good.json.ok && good.json.version === '99.0.0', '확인값·서명이 맞으면 설치함', good.json);
  // 다시 켜진 본체가 새 버전인지 (부팅 값이 바뀔 때까지)
  let now = null;
  for (let i = 0; i < 80; i++) { await sleep(300); try { const b = (await get('/api/boot')).json; if (b && b.boot !== boot0.boot) { now = b; break; } } catch { /* 다시 켜는 중 */ } }
  ok(now && now.version === '99.0.0', '실제로 새 버전(99.0.0)으로 다시 켜짐', now || srv.out.slice(-1500));
  ok(fs.existsSync(path.join(HOME, 'data', 'state-before-v99.0.0.json')), '업데이트 전 자료를 한 벌 남김 (state-before-v99.0.0.json)');
  const host2 = wsClient({ t: 'hello', role: 'host' });
  const st2 = await host2.until((d) => d.teams).catch(() => null);
  ok(st2 && st2.teams[1].name === '점검' && st2.teams[1].members === 1 && stateBefore.names[1] === '점검', '업데이트 뒤에도 팀 이름·참가자 그대로', st2 && st2.teams[1]);
  if (chrome) {
    let re = null;
    for (let i = 0; i < 40 && !(re && re.reloaded && re.v); i++) { await sleep(500); re = await chrome.eval(`({ reloaded: window.__before === undefined, bell: !!document.querySelector('#upd-bell'), v: (document.body.innerText.match(/참가자/) || [''])[0] })`).catch(() => null); }
    ok(re && re.reloaded && re.v, '열려 있던 진행 화면이 새 버전으로 저절로 새로고침됨', re);
    chrome.close();
  }
  host.close(); host2.close();
  sets = (await get('/api/sets')).json;
  ok(sets.some((s) => s.id === mine.json.id) && sets.some((s) => s.id === 'test-new') && sets.some((s) => s.id === 'bible-100') && !sets.some((s) => s.id === 'bible-chosung'), '퀴즈: 만든 퀴즈 그대로 + 새 기본 퀴즈 들어옴 + 숨긴 기본 퀴즈는 계속 숨김', sets.map((s) => s.id));
  const u2 = (await get('/api/update?now=1')).json;
  ok(u2 && u2.current === '99.0.0' && !u2.newer, '새 버전으로 켜진 뒤에는 알림 없음', u2);

  console.log('\n[받아 둔 버전 지키기]');
  killPort(); await sleep(300);
  const V = path.join(HOME, 'data', 'app-update', '99.0.0');
  fs.appendFileSync(path.join(V, 'lib', 'updater.js'), '\n// 바꿔치기\n');
  start(); await waitUp();
  const b3 = (await get('/api/boot')).json;
  ok(b3 && b3.version === require('../package.json').version && !fs.existsSync(V), '받아 둔 프로그램이 바뀌었으면 치우고 게임 폴더의 버전으로 켬', b3);
  // 묶음 밖 경로 막기
  const evil = (() => { const idx = Buffer.from(JSON.stringify({ version: '1.0.0', files: [['../evil.js', 1]] })); const h = Buffer.alloc(8); h.write('RGU1', 0, 'ascii'); h.writeUInt32BE(idx.length, 4); return require('zlib').gzipSync(Buffer.concat([h, idx, Buffer.from('x')])); })();
  ok((() => { try { updater.unpack(evil); return false; } catch { return true; } })(), '묶음 밖 경로(../)를 막음');
  ok(['/abs.js', 'C:/x.js', 'a/../../b'].every((r) => !updater.safeRel(r)) && updater.safeRel('public/host.js'), '절대 경로·드라이브 문자도 막음');

  console.log('\n[시작 파일]');
  const tools = process.env.RAON_TOOLS_DIR || path.join(ROOT, 'tools');   // 시작 파일은 깃허브 저장소의 tools 에 있음
  if (fs.existsSync(path.join(tools, 'app.applescript'))) {
    const as = fs.readFileSync(path.join(tools, 'app.applescript'), 'utf8'), sc = fs.readFileSync(path.join(tools, 'start.command'), 'utf8'), bat = fs.readFileSync(path.join(tools, 'Start.bat'), 'utf8');
    ok(/RAON_LAUNCHER_LOOP=1/.test(as) && /-eq 75/.test(as) && /RAON_LAUNCHER_LOOP=1/.test(sc) && /-eq 75/.test(sc) && /RAON_LAUNCHER_LOOP=1/.test(bat) && /"75"/.test(bat) && /goto run/.test(bat), '앱·시작.command·Start.bat 이 업데이트 뒤 다시 켬 (끝 코드 75)');
    let compiled = false; try { execSync(`osacompile -o ${JSON.stringify(path.join(os.tmpdir(), 'rgh-check.app'))} ${JSON.stringify(path.join(tools, 'app.applescript'))}`, { stdio: 'ignore' }); compiled = true; } catch { /* 실패 */ }
    ok(compiled, '맥 앱 원본(AppleScript) 문법 맞음');
    let sh = false; try { execSync(`zsh -n ${JSON.stringify(path.join(tools, 'start.command'))}`); sh = true; } catch { /* 실패 */ }
    ok(sh, '시작.command 문법 맞음');
  } else console.log('  (tools 폴더가 없어 시작 파일 점검은 건너뜀 — 깃허브 저장소에서 돌리면 함)');
}

main().catch((e) => { fail++; console.log('  ✗ 점검이 멈춤: ' + (e.stack || e)); }).finally(() => {
  killPort();
  try { mock.close(); } catch { /* 없음 */ }
  fs.rmSync(HOME, { recursive: true, force: true });
  console.log(`\n점검 ${pass}/${pass + fail} 통과` + (fail ? ` — ${fail}개 실패` : ''));
  process.exit(fail ? 1 : 0);
});
