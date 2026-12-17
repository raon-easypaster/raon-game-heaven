'use strict';
// 큰 화면(진행 화면) — 노트북 크롬에서 http://localhost:4800/ 로 연다.
const $ = (s) => document.querySelector(s);
const { GAMES, CATS, CHARS, LOOKS, fmt } = window.SHARED;
let lobbyCat = 'all';   // 대기실 미니게임 분류 탭 (다시 그려도 유지)

let S = null, offset = 0, key = '', bars = null, celebrated = false, lastPodStep = -1;
const now = () => Date.now() + offset;
const net = connect(onMsg, () => ({ t: 'hello', role: 'host' }), (ok) => document.body.classList.toggle('is-offline', !ok));
const cmd = (action, extra) => net.send({ t: 'cmd', action, ...(extra || {}) });

function onMsg(m) {
  if (m.t !== 'state') return;
  offset = m.now - Date.now();
  const prev = S;
  if (prev && prev.boot && m.boot && prev.boot !== m.boot) return location.reload();   // 새 버전으로 다시 켜짐 → 새 화면으로
  S = m;
  I18N.follow(S.lang || 'ko', true);
  if (prev && prev.phase !== S.phase) {
    if (S.phase === 'play') beep(1046, 0.35, 'square', 0.12);
    if (S.phase === 'result') fanfare();
    if (S.phase === 'reveal') beep(784, 0.35, 'triangle', 0.22);
  }
  if (prev && prev.joinUrl !== S.joinUrl) urlNotice(prev.joinUrl, S.joinUrl);
  syncMusic();
  render();
}

// 참가 주소가 바뀌면(터널을 새로 열었을 때) 화면 위에 알림 띠
let lastHttpsUrl = null;
function urlNotice(from, to) {
  if (from && from.startsWith('https://')) lastHttpsUrl = from;
  if (to.startsWith('https://') && to === lastHttpsUrl) { document.querySelector('.url-notice')?.remove(); return; }   // 고정 주소가 다시 이어짐 — 바뀐 게 없다
  let el = document.querySelector('.url-notice');
  if (!el) { el = document.createElement('div'); el.className = 'url-notice'; document.body.appendChild(el); el.onclick = () => el.remove(); }
  const https = to.startsWith('https://');
  el.innerHTML = https
    ? `🔄 참가 주소가 새로 바뀌었어요 — 폰이 끊겼다면 <b>대기실 QR을 다시 찍어</b> 주세요<br><small>${esc(to)}</small>`
    : `⚠️ 인터넷 주소가 끊겨 새로 받는 중이에요 — 잠시 뒤 새 주소가 나와요<br><small>그동안은 같은 와이파이로만 들어올 수 있어요</small>`;
  clearTimeout(el._t); if (https) el._t = setTimeout(() => el.remove(), 30000);
}

// ---------- 배경음악: 게임하는 동안(play)만, 게임 종류에 맞는 곡 ----------
function musicMood(id) {
  const g = GAMES[id] || {};
  if (g.olympic) return 'olympic';
  if (g.kind === 'quiz' || id === 'quiz') return 'quiz';
  return g.cat || 'quick';
}
function syncMusic() {
  const want = S && S.phase === 'play' && S.game ? S.game.id : null;
  if (want === BGM.playing) return;
  if (want) BGM.play(want, musicMood(want)); else BGM.stop();
}
(() => {
  const b = document.createElement('button');
  b.className = 'bgm-btn';
  const paint = () => { b.textContent = BGM.on ? '🎵 음악 켜짐' : '🔇 음악 꺼짐'; b.classList.toggle('off', !BGM.on); };
  b.title = '게임 중 배경음악 켜기·끄기 (M 키)';
  b.onclick = (e) => { e.currentTarget.blur(); BGM.toggle(); paint(); if (S) syncMusic(); };
  document.addEventListener('keydown', (e) => { if ((e.key === 'm' || e.key === 'M' || e.key === 'ㅡ') && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) b.click(); });
  paint(); document.body.appendChild(b);
})();

function teamLabel(t) { return `${t.icon} ${t.name}팀`; }

function render() {
  const G = S.game;
  const k = [S.phase, G && G.id, G && G.quiz && G.quiz.idx, G && G.startsAt, S.teams.length, S.phase === 'lobby' ? S.joinUrl + S.tunnelBusy : ''].join('|');
  $('#status').textContent = `참가자 ${S.online}명 접속 · ${S.rounds}경기 진행`;
  if (k !== key) { key = k; if (bars && bars.destroy) bars.destroy(); bars = null; build(); }
  update();
  if (!$('#modal').hidden) refreshSettings();
}

function controls(list) {
  const el = $('#controls');
  el.innerHTML = '';
  for (const [label, fn, cls] of list) {
    const b = document.createElement('button');
    b.className = 'btn ' + (cls || '');
    b.innerHTML = label;
    b.onclick = (e) => { e.currentTarget.blur(); fn(); };
    el.appendChild(b);
  }
}

function build() {
  const st = $('#stage');
  const G = S.game, g = gameInfo(G);
  st.className = 'phase-' + S.phase;

  switch (S.phase) {
    case 'lobby':
      st.innerHTML = `
        <div class="lobby">
          <section class="join card">
            <img class="qr" src="/qr.svg?${Date.now()}" alt="참가 QR 코드">
            <div class="join-url">${esc(S.joinUrl)}</div>
            ${S.tunnelBusy ? `<div class="busy-note">⚠️ 인터넷 주소 인원이 가득 찼어요 (약 200명)<br>더 들어올 분은 <b>교회 와이파이</b>에 연결하고 <b>${esc(S.lanUrl)}</b></div>` : ''}
            <p class="join-help">휴대폰 카메라로 QR을 찍어 주세요<br>${S.secure
              ? '<small class="net-ok">🌐 인터넷 주소 · 와이파이·LTE 모두 접속돼요</small>'
              : '<small>노트북과 <b>같은 와이파이</b>에 연결해야 들어올 수 있어요</small>'}</p>
          </section>
          <section class="right">
            <h2>팀 현황</h2>
            <div class="lobby3d" id="l3d" hidden></div>
            <div class="team-grid" id="tg"></div>
            <h2 class="mini-h">미니게임 <span class="cat-tabs" id="ct">${(() => {
              const mini = Object.values(GAMES).filter((x) => x.kind !== 'quiz' && !x.olympic);
              return `<button class="cat-tab" data-cat-tab="all">전체 ${mini.length}</button>` + CATS.map((c) =>
                `<button class="cat-tab" data-cat-tab="${c.id}" style="--cc:var(--cat-${c.id})" title="${c.desc}">${c.icon} ${c.name} ${mini.filter((x) => x.cat === c.id).length}</button>`).join('')
                + `<button class="cat-tab" data-cat-tab="olympic" style="--cc:var(--cat-olympic)" title="큰 화면에서 팀 선수가 경기해요">🏅 올림픽 ${Object.values(GAMES).filter((x) => x.olympic).length}</button>`;
            })()}</span></h2>
            <div class="game-grid mini" id="mg" data-show="${lobbyCat}">
              ${Object.entries(GAMES).filter(([, x]) => x.kind !== 'quiz' && !x.olympic)
                .sort(([, a], [, b]) => CATS.findIndex((c) => c.id === a.cat) - CATS.findIndex((c) => c.id === b.cat)).map(([id, x]) => {
                const locked = x.sensor && !S.secure;
                return `<button class="game-card ${x.sensor ? 'sensor' : ''} ${locked ? 'locked' : ''}" data-cat="${x.cat}" style="--cc:var(--cat-${x.cat})" ${locked ? 'data-locked="1"' : `data-game="${id}"`}>
                  <span class="gi">${x.icon}</span><span class="gt">${x.title}</span>${x.sensor ? `<span class="gn">${locked ? '🔒 인터넷 주소 필요' : '📱 폰 센서'}</span>` : ''}
                </button>`;
              }).join('')}
              ${Object.entries(GAMES).filter(([, x]) => x.olympic).map(([id, x]) => `<button class="game-card olympic" data-cat="olympic" style="--cc:var(--cat-olympic)" data-game="${id}"><span class="gi">${x.icon}</span><span class="gt">${x.title}</span></button>`).join('')}
            </div>
            <h2>🏅 올림픽 <small class="h-note">큰 화면에서 팀 선수가 경기해요</small></h2>
            <div class="game-grid olympic">
              ${Object.entries(GAMES).filter(([, x]) => x.olympic).map(([id, x]) => `<button class="game-card olympic" data-game="${id}"><span class="gi">${x.icon}</span><span class="gt">${x.title}</span></button>`).join('')}
            </div>
            <h2>퀴즈 <button class="btn sm maker-btn" id="mk">📝 퀴즈 만들기</button></h2>
            <div class="game-grid" id="sg"></div>
          </section>
        </div>`;
      setsSig = ''; lobbySig = '';
      mountLobby3D();
      const markTab = () => st.querySelectorAll('.cat-tab').forEach((t) => t.classList.toggle('on', t.dataset.catTab === lobbyCat));
      markTab();
      st.querySelector('.right').onclick = (e) => {
        const tc = e.target.closest('[data-rename]');
        if (tc) { openTeamEdit(Number(tc.dataset.rename)); return; }
        const tab = e.target.closest('[data-cat-tab]');
        if (tab) { lobbyCat = tab.dataset.catTab; $('#mg').dataset.show = lobbyCat; markTab(); return; }
        const b = e.target.closest('[data-game]');
        if (b) cmd('pick', { game: b.dataset.game });
        const s = e.target.closest('[data-set]');
        if (s) cmd('pick', { game: 'quiz', set: s.dataset.set });
        if (e.target.closest('[data-locked]')) alert('흔들기·기울이기 게임은 폰 보안 때문에 https 인터넷 주소일 때만 할 수 있어요.\n\n교회에 인터넷이 연결된 상태에서 바탕화면의 라온 게임 천국 앱으로 다시 켜면 QR이 인터넷 주소로 바뀌어요.');
      };
      $('#mk').onclick = () => window.open('/maker', 'raon-maker');
      controls([
        ['⚙️ 설정', openSettings],
        ['📊 전체 순위', () => cmd('board')],
        ['🏆 시상식', () => { if (confirm('시상식을 시작할까요?')) cmd('podium'); }],
        ['🎡 경품 돌림판', () => window.open('/wheel', 'raon-wheel')],
      ]);
      break;

    case 'intro':
      st.innerHTML = `
        <div class="intro">
          <div class="intro-icon">${g.icon}</div>
          <h1>${esc(g.title)}</h1>
          <p class="how">${G.quiz ? `${G.quiz.total}문제 · 문제마다 ${G.perQuestion}초<br>${g.how}` : g.how}</p>
          <p class="ready" id="ready"></p>
        </div>`;
      controls([['▶ 시작 <kbd>스페이스</kbd>', () => cmd('go'), 'primary'], ['취소', () => cmd('abort')]]);
      break;

    case 'countdown':
      st.innerHTML = `
        <div class="countdown">
          <div class="cd-title">${G.quiz ? `${g.icon} 문제 ${G.quiz.idx + 1} / ${G.quiz.total}` : `${g.icon} ${esc(g.title)}`}</div>
          <div class="cd" id="cd"></div>
        </div>`;
      controls([['취소', () => { if (confirm('이 게임을 취소할까요? 점수는 들어가지 않아요.')) cmd('abort'); }]]);
      break;

    case 'play':
      if (G.quiz) {
        st.innerHTML = `
          <div class="quiz">
            <div class="quiz-top"><span>${g.icon} 문제 ${G.quiz.idx + 1} / ${G.quiz.total}</span><span class="timer" id="timer"></span></div>
            <div class="quiz-q">${esc(G.quiz.q)}</div>
            ${optsHtml(G.quiz)}
            <div class="quiz-sub" id="qa"></div>
          </div>`;
      } else {
        st.innerHTML = `
          <div class="play">
            <div class="play-top">
              <span class="play-title">${g.icon} ${g.title}</span>
              <span class="play-sub" id="psub"></span>
              <span class="timer" id="timer"></span>
            </div>
            <div id="bars"></div>
          </div>`;
        bars = (g.scene3d && window.Scene3D && Scene3D.ok) ? Scene3D.create(g.scene3d, $('#bars'), S.teams, g)
          : g.scene ? new Scene($('#bars'), G.id) : new Bars($('#bars'));
      }
      controls([
        ['⏹ 지금 끝내기', () => cmd('endNow')],
        ['취소', () => { if (confirm('이 게임을 취소할까요? 점수는 들어가지 않아요.')) cmd('abort'); }],
      ]);
      break;

    case 'reveal': {
      const Q = G.quiz, label = Q.type === 'text' ? Q.ans : Q.opts[Q.ans];
      let ansHtml;
      if (Q.type === 'ox') ansHtml = `<div class="answer-row"><div class="answer ${label === 'O' ? 'o' : 'x'}">${label}</div><div class="note">${esc(Q.note || '')}</div></div>`;
      else if (Q.type === 'text') ansHtml = `<div class="answer-row"><div class="answer txt">${esc(label)}</div><div class="note">${esc(Q.note || '')}</div></div>`;
      else ansHtml = `${optsHtml(Q, Q.ans)}<div class="note center-note">✅ ${esc(label)}${Q.note ? ' · ' + esc(Q.note) : ''}</div>`;
      st.innerHTML = `
        <div class="reveal">
          <div class="quiz-top"><span>${g.icon} 문제 ${Q.idx + 1} / ${Q.total}</span></div>
          <div class="quiz-q small">${esc(Q.q)}</div>
          ${ansHtml}
          <div class="rv-bottom">
            <div class="rv-bars"><h3 class="sub-h">팀별 정답률</h3><div id="bars"></div></div>
            ${topHtml(Q.top, '🏅 개인 순위')}
          </div>
        </div>`;
      bars = new Bars($('#bars'));
      controls([
        [(Q.idx + 1 < Q.total ? '다음 문제 ▶' : '결과 보기 ▶') + ' <kbd>스페이스</kbd>', () => cmd('nextQ'), 'primary'],
        ['취소', () => { if (confirm('퀴즈를 취소할까요? 점수는 들어가지 않아요.')) cmd('abort'); }],
      ]);
      break;
    }

    case 'result': {
      const res = (G && G.result) || [];
      const hasTop = !!(G && G.top && G.top.length);
      st.innerHTML = `
        <div class="result ${hasTop ? 'with-top' : ''}">
          <h1>${g.icon} ${esc(g.title)} 결과</h1>
          ${res.length ? `<ol class="res-list">${res.map((r, i) => {
            const t = S.teams[r.team];
            return `<li style="--c:${t.color};animation-delay:${(res.length - 1 - i) * 0.3}s">
              <span class="rk">${r.rank}위</span>
              <span class="tn">${teamLabel(t)}</span>
              <span class="av">${fmt(G.id, r.avg)} <small>${r.n}명 평균</small></span>
              <span class="pt">+${r.points}</span>
            </li>`;
          }).join('')}</ol>` : '<p class="empty">참가한 팀이 없어요</p>'}
          ${hasTop ? topHtml(G.top, '🏅 개인 TOP 5', true) : ''}
        </div>`;
      // 3D 시상대: 등수만큼 기둥이 솟고, 기둥 위에 팀 기록과 얻은 점수
      if (res.length && window.Scene3D && Scene3D.ok && Scene3D.has('standings')) {
        st.innerHTML = `
          <div class="result r3d">
            <h1>${g.icon} ${esc(g.title)} 결과</h1>
            <div class="r3d-body"><div id="bars"></div>${hasTop ? topHtml(G.top, '🏅 개인 TOP 5', true) : ''}</div>
          </div>`;
        const last = Math.max(...res.map((r) => r.rank));
        bars = Scene3D.create('standings', $('#bars'), S.teams, null);
        bars.update(res.map((r) => ({ key: r.team, value: r.avg, rank: r.rank,
          h: 0.25 + 0.75 * (last - r.rank + 1) / last,
          text: `${fmt(G.id, r.avg)} · +${r.points}점` })));
      }
      controls([['📊 전체 순위 ▶ <kbd>스페이스</kbd>', () => cmd('board'), 'primary'], ['대기 화면', () => cmd('lobby')]]);
      break;
    }

    case 'board':
      st.innerHTML = `<div class="board"><h1>📊 전체 순위</h1><div id="bars"></div></div>`;
      bars = (window.Scene3D && Scene3D.ok && Scene3D.has('standings')) ? Scene3D.create('standings', $('#bars'), S.teams, null) : new Bars($('#bars'));
      controls([
        ['대기 화면 ▶ <kbd>스페이스</kbd>', () => cmd('lobby'), 'primary'],
        ['🏆 시상식', () => { if (confirm('시상식을 시작할까요?')) cmd('podium'); }],
      ]);
      break;

    case 'podium':
      st.innerHTML = `<div class="podium-wrap"><h1>🏆 시상식</h1><div class="podium-body" id="pod"></div></div>`;
      celebrated = false; lastPodStep = -1;
      if (window.Scene3D && Scene3D.ok && Scene3D.has('ceremony')) { $('#pod').className = 'pod3d'; bars = Scene3D.create('ceremony', $('#pod'), S.teams, null); }
      controls([['다음 공개 ▶ <kbd>스페이스</kbd>', () => cmd('podiumNext'), 'primary'], ['대기 화면', () => cmd('lobby')]]);
      break;
  }
}

const MARKS = ['①', '②', '③', '④'];
let setsSig = '';
// 퀴즈는 세트 제목·아이콘을 쓴다
function gameInfo(G) {
  if (!G) return null;
  const base = GAMES[G.id] || {};
  return G.title ? { ...base, title: G.title, icon: G.icon } : base;
}
function topHtml(top, title, wide) {
  if (!top || !top.length) return '';
  return `<div class="top5 ${wide ? 'wide' : ''}"><h3 class="sub-h">${title}</h3><ol>${top.map((p, i) => {
    const t = S.teams[p.team];
    return `<li style="--c:${t ? t.color : '#888'}"><span class="tr">${i + 1}</span><span class="tnm">${t ? t.icon : ''} ${esc(p.name)}</span><b>${p.score.toLocaleString()}</b></li>`;
  }).join('')}</ol></div>`;
}
function optsHtml(Q, right) {
  if (Q.type === 'text') return '<div class="text-hint">✍️ 폰에 답을 적어 주세요</div>';
  if (Q.type === 'ox') return '<div class="ox-hint"><span class="o">O</span><span class="x">X</span></div>';
  return `<div class="opts ${right != null ? 'revealed' : ''}">${Q.opts.map((o, i) =>
    `<div class="opt c${i} ${i === right ? 'right' : ''}"><span class="mk">${MARKS[i]}</span>${esc(o)}</div>`).join('')}</div>`;
}

function teamItem(i, value, text) {
  const t = S.teams[i];
  return { key: i, label: teamLabel(t), color: t.color, value, text };
}

// ---------- 대기실 3D 팀 현황 ----------
// 팀 이름·그림·생김새·팀 수가 바뀌면 장면을 새로 만들고, 사람 수·점수만 바뀌면 장면에 넘긴다
let lobbySig = '';
function mountLobby3D() {
  const box = $('#l3d');
  if (!box || !(window.Scene3D && Scene3D.ok && Scene3D.has('lobby'))) return;
  const sig = S.teams.map((t) => [t.name, t.icon, t.look, t.color].join('/')).join('|');
  if (sig === lobbySig && bars && bars.isLobby) return;
  if (bars && bars.destroy) bars.destroy();
  lobbySig = sig; box.hidden = false; $('#tg').classList.add('as-3d');
  bars = Scene3D.create('lobby', box, S.teams, { onPick: (i) => openTeamEdit(i) });
  bars.isLobby = true;
  bars.update(S.teams.map((t) => ({ i: t.i, online: t.online, total: t.total })));
}
window.addEventListener('scene3d-ready', () => { if (S && S.phase === 'lobby') mountLobby3D(); });

function update() {
  const G = S.game;
  if (S.phase === 'lobby') {
    mountLobby3D();
    if (bars && bars.isLobby) bars.update(S.teams.map((t) => ({ i: t.i, online: t.online, total: t.total })));
    $('#tg').innerHTML = S.teams.map((t) => `
      <div class="team-card" style="--c:${t.color}" data-rename="${t.i}" title="눌러서 팀 이름 바꾸기">
        <div class="tc-icon">${t.icon}</div>
        <div class="tc-name">${esc(t.name)}팀</div>
        <div class="tc-n">${t.online}<small>명</small></div>
        <div class="tc-total">${t.total}점</div>
      </div>`).join('');
    const sig = JSON.stringify(S.sets || []) + I18N.lang;
    if (sig !== setsSig) {
      setsSig = sig;
      $('#sg').innerHTML = (S.sets || []).filter((s) => !(s.typed && I18N.lang !== 'ko')).map((s) => `
        <button class="game-card quiz-card" data-set="${esc(s.id)}">
          <span class="gi">${esc(s.icon)}</span><span class="gt">${esc(s.title)}</span><span class="gn">${s.n}문제</span>
        </button>`).join('') || '<p class="empty">아직 퀴즈가 없어요</p>';
    }
  }
  if (S.phase === 'intro') $('#ready').textContent = `지금 ${S.online}명이 기다리고 있어요`;
  if (S.phase === 'play' && G) {
    if (G.quiz) $('#qa').textContent = `${G.quiz.answered}명 응답`;
    else {
      $('#psub').textContent = GAMES[G.id].oneShot ? `완료 ${G.doneCount} / ${G.playing}명` : `${G.playing}명 참가 중`;
      if (bars.isScene || bars instanceof Scene) bars.update(G.live);
      else bars.update(G.live.map((s) => teamItem(s.team, s.avg, s.n ? `${fmt(G.id, s.avg)} · ${s.n}명` : '—')));
    }
  }
  if (S.phase === 'reveal') {
    const per = G.quiz.perTeam || [];
    bars.update(S.teams.map((t, i) => {
      const p = per[i] || { right: 0, total: 0 };
      const pct = p.total ? (p.right / p.total) * 100 : 0;
      return teamItem(i, pct, p.total ? `${Math.round(pct)}% (${p.right}/${p.total})` : '—');
    }));
  }
  if (S.phase === 'board') bars.update(S.teams.map((t) => teamItem(t.i, t.total, `${t.total}점`)));
  if (S.phase === 'podium') renderPodium();
}

// ---------- 막대 경주 ----------
class Bars {
  constructor(el) { this.el = el; el.className = 'bars'; this.rows = new Map(); }
  update(items) {
    const max = Math.max(0, ...items.map((i) => i.value));
    const sorted = [...items].sort((a, b) => b.value - a.value || a.key - b.key);
    const H = this.el.clientHeight || 400;
    const rh = Math.min(H / Math.max(1, sorted.length), 104);
    const keep = new Set();
    sorted.forEach((it, idx) => {
      keep.add(it.key);
      let r = this.rows.get(it.key);
      if (!r) {
        r = document.createElement('div');
        r.className = 'bar-row';
        r.innerHTML = '<div class="bar-label"></div><div class="bar-track"><div class="bar-fill"></div></div><div class="bar-val"></div>';
        this.el.appendChild(r);
        this.rows.set(it.key, r);
      }
      r.style.setProperty('--c', it.color);
      r.style.height = (rh - 10) + 'px';
      r.style.transform = `translateY(${idx * rh}px)`;
      r.querySelector('.bar-label').textContent = it.label;
      r.querySelector('.bar-fill').style.width = (max > 0 ? (it.value / max) * 100 : 0) + '%';
      r.querySelector('.bar-val').textContent = it.text;
      r.classList.toggle('lead', idx === 0 && it.value > 0);
    });
    for (const [k, r] of this.rows) if (!keep.has(k)) { r.remove(); this.rows.delete(k); }
  }
}

// ---------- 올림픽 경기 그림 ----------
// 팀마다 레인 하나 (팀 순서 고정) · 달리기·수영은 선수가 결승선까지 움직이고, 양궁은 과녁에 화살이 꽂힌다
class Scene {
  constructor(el, id) {
    this.el = el; this.id = id; this.g = GAMES[id];
    el.className = 'arena ' + this.g.scene;
    const teams = S.teams;
    if (this.g.scene === 'archery') {
      el.innerHTML = teams.map((t) => `
        <div class="ar-card" style="--c:${t.color}" data-t="${t.i}">
          <div class="ar-name">${t.icon} ${esc(t.name)}팀</div>
          <div class="ar-target">${[0, 1, 2, 3, 4].map((k) => `<i style="--k:${k}"></i>`).join('')}<b class="ar-arrow"></b></div>
          <div class="ar-val">—</div>
        </div>`).join('');
    } else {
      const man = this.g.scene === 'swim' ? '🏊' : '🏃';
      el.innerHTML = `<div class="lanes">${teams.map((t, k) => `
        <div class="lane" style="--c:${t.color}" data-t="${t.i}">
          <div class="ln-name"><span>${k + 1}</span>${t.icon} ${esc(t.name)}</div>
          <div class="ln-track"><div class="ln-man">${man}</div><div class="ln-medal"></div></div>
          <div class="ln-val">—</div>
        </div>`).join('')}</div><div class="finish-line"></div>`;
    }
  }
  update(live) {
    const g = this.g;
    const done = [];
    for (const s of live) {
      const row = this.el.querySelector(`[data-t="${s.team}"]`);
      if (!row) continue;
      const val = row.querySelector(g.scene === 'archery' ? '.ar-val' : '.ln-val');
      val.textContent = s.n ? `${fmt(this.id, s.avg)} · ${s.n}명` : '—';
      if (g.scene === 'archery') {
        // 팀 평균(한 발 평균 점수)이 높을수록 화살이 가운데로
        const per = s.n ? s.avg / 5 : 0;
        const r = s.n ? Math.max(0, (10 - per) / 10) * 46 : 60;
        const ang = (s.team * 137) % 360 * Math.PI / 180;
        const a = row.querySelector('.ar-arrow');
        a.style.left = (50 + r * Math.cos(ang)) + '%'; a.style.top = (50 + r * Math.sin(ang)) + '%';
        a.style.opacity = s.n ? 1 : 0;
      } else {
        const pos = Math.min(1, s.avg / g.race);
        row.querySelector('.ln-man').style.left = `calc(${pos * 100}% - ${pos * 3.2}em)`;
        row.classList.toggle('moving', s.n > 0 && pos < 1);
        if (pos >= 1) done.push(s);
      }
    }
    if (g.scene !== 'archery') {
      done.sort((a, b) => b.avg - a.avg);
      this.el.querySelectorAll('.ln-medal').forEach((m) => { m.textContent = ''; });
      done.slice(0, 3).forEach((s, k) => { const m = this.el.querySelector(`[data-t="${s.team}"] .ln-medal`); if (m) m.textContent = ['🥇', '🥈', '🥉'][k]; });
    }
  }
}

// ---------- 시상식 ----------
function renderPodium() {
  const step = S.podiumStep;
  if (step === lastPodStep) return;
  lastPodStep = step;
  const order = [...S.teams].sort((a, b) => b.total - a.total || a.i - b.i);
  const n = order.length, top = Math.min(3, n);
  const shown = (r) => r > n - step; // r: 1부터 시작하는 등수, 꼴찌부터 공개
  if (bars && bars.isCeremony) {   // 3D 시상식: 장면에 넘기고 소리만 여기서
    bars.update({ order: order.map((t) => ({ i: t.i, total: t.total })), step });
    if (step >= n && !celebrated) { celebrated = true; fanfare(); }
    else if (step > 0 && step < n) beep(880, 0.25, 'triangle', 0.2);
    return;
  }
  const lower = order.slice(top).map((t, i) => ({ t, r: i + top + 1 })).filter((x) => shown(x.r));
  const blocks = [2, 1, 3].filter((r) => r <= top).map((r) => {
    const t = order[r - 1], on = shown(r);
    return `<div class="pblock r${r} ${on ? 'on' : ''}" style="--c:${on ? t.color : '#2a3358'}">
      <div class="pteam">${on ? `<span class="pi">${t.icon}</span><span class="pname">${t.name}팀</span><span class="ppts">${t.total}점</span>` : '<span class="pq">?</span>'}</div>
      <div class="pstep">${r === 1 ? '👑 ' : ''}${r}</div>
    </div>`;
  }).join('');
  $('#pod').innerHTML = `
    <div class="podium">${blocks}</div>
    <ol class="lower">${lower.map((x) => `<li style="--c:${x.t.color}"><span>${x.r}위</span><b>${teamLabel(x.t)}</b><em>${x.t.total}점</em></li>`).join('')}</ol>`;
  if (step >= n && !celebrated) { celebrated = true; confetti(); fanfare(); }
  else if (step > 0 && step < n) beep(880, 0.25, 'triangle', 0.2);
}

// ---------- 팀 이름·캐릭터 바꾸기 (대기실 팀 칸을 누르면) ----------
function openTeamEdit(i) {
  const m = $('#modal'), t = S.teams[i];
  if (!t) return;
  m.hidden = false;
  m.innerHTML = `
    <div class="sheet team-edit" style="--c:${t.color}">
      <h2><span class="te-cur" id="tec">${t.icon}</span> 팀 꾸미기</h2>
      <label class="row te-name">팀 이름 <span><input id="ten" maxlength="8" value="${t.name === t.base ? '' : esc(t.name)}" placeholder="${esc(t.base)}"><b>팀</b></span></label>
      <small class="muted">8자까지 · 비워 두면 처음 이름(${esc(t.base)})</small>
      <h3>3D 캐릭터 생김새 <small class="muted">큰 화면 경기에 나오는 우리 선수</small></h3>
      <div class="look-grid" id="telg"></div>
      <h3>팀 그림</h3>
      <div class="char-grid" id="tecg"></div>
      <div class="te-btns"><button class="btn danger-btn" id="tedel" ${S.teams.length <= 2 || !['lobby', 'board'].includes(S.phase) ? 'disabled' : ''}>🗑 이 조 지우기</button><span style="flex:1"></span><button class="btn" id="tex">취소</button><button class="btn primary" id="tes">저장</button></div>
      ${S.teams.length <= 2 ? '<small class="muted">조는 2개보다 줄일 수 없어요</small>' : !['lobby', 'board'].includes(S.phase) ? '<small class="muted">조 지우기는 대기실에서만 할 수 있어요</small>' : ''}
    </div>`;
  let pick = t.icon, look = t.look || 'cap';
  const drawLooks = () => { $('#telg').innerHTML = LOOKS.map((l) => `<button class="look ${l.id === look ? 'on' : ''}" data-l="${l.id}"><img src="/looks/${l.id}-${t.ci ?? i}.png" alt=""><span>${l.name}</span></button>`).join(''); };
  drawLooks();
  $('#telg').onclick = (e) => { const b = e.target.closest('[data-l]'); if (b) { look = b.dataset.l; drawLooks(); } };
  const draw = () => {
    const used = new Map(S.teams.filter((o) => o.i !== i).map((o) => [o.icon, o]));
    $('#tecg').innerHTML = CHARS.map((c) => { const u = used.get(c);
      return `<button class="char ${c === pick ? 'on' : ''}" data-c="${c}" ${u ? `disabled title="${esc(u.name)}팀이 쓰는 중"` : ''}>${c}</button>`; }).join('');
    $('#tec').textContent = pick;
  };
  draw();
  $('#tecg').onclick = (e) => { const b = e.target.closest('[data-c]'); if (b && !b.disabled) { pick = b.dataset.c; draw(); } };
  const close = () => { m.hidden = true; m.innerHTML = ''; };
  $('#tex').onclick = close;
  $('#tedel').onclick = () => {
    const who = t.members ? `\n지금 이 조에 ${t.members}명이 있어요. 이 사람들은 폰에서 다른 조를 다시 골라야 해요.` : '';
    if (!confirm(`${t.icon} ${t.name}팀을 지울까요?\n이 조의 점수 ${t.total}점도 함께 없어져요.${who}\n뒤에 있는 조들은 한 칸씩 앞으로 당겨져요 (이름·그림·점수는 그대로).`)) return;
    cmd('removeTeam', { team: i }); close();
  };
  $('#tes').onclick = () => { cmd('teamName', { team: i, name: $('#ten').value }); if (pick !== t.icon) cmd('teamIcon', { team: i, icon: pick }); if (look !== (t.look || 'cap')) cmd('teamLook', { team: i, look }); close(); };
  $('#ten').onkeydown = (e) => { if (e.key === 'Enter') $('#tes').click(); };
  setTimeout(() => $('#ten').focus(), 50);
}

// ---------- 설정 ----------
function openSettings() {
  const m = $('#modal');
  m.hidden = false;
  m.innerHTML = `
    <div class="sheet">
      <h2>⚙️ 설정</h2>
      <label class="row"><span translate="no">🌐 언어 · Language · ພາສາ</span>
        <select id="lg" translate="no">${I18N.langs.map((l) => `<option value="${l}" ${l === (S.lang || 'ko') ? 'selected' : ''}>${I18N.names[l]}</option>`).join('')}</select>
      </label>
      <small class="muted">폰은 이 언어로 시작하고, 폰마다 위쪽 🌐 단추로 따로 바꿀 수 있어요</small>
      <label class="row">팀 수
        <select id="tc">${Array.from({ length: 11 }, (_, i) => i + 2).map((n) => `<option ${n === S.teams.length ? 'selected' : ''}>${n}</option>`).join('')}</select>
      </label>
      <h3>팀 이름</h3>
      <label class="row"><span><input type="checkbox" id="ar" ${S.allowRename !== false ? 'checked' : ''}> 참가자가 폰에서 팀 이름을 정할 수 있게</span></label>
      <div class="names" id="tnm">${S.teams.map((t) => `<label style="--c:${t.color}"><span>${t.icon}</span><input data-t="${t.i}" maxlength="8" value="${esc(t.name)}" placeholder="${esc(t.base)}"></label>`).join('')}</div>
      <small class="muted">팀 그림·3D 캐릭터 생김새는 대기실의 팀 칸을 누르면 고를 수 있어요</small>
      <button class="btn" id="rnm">팀 이름·캐릭터 처음대로 (성경 인물)</button>
      <h3>점수 직접 고치기</h3>
      <div class="adj" id="adj"></div>
      <h3>업데이트</h3>
      <label class="row"><span><input type="checkbox" id="uck" ${S.updateCheck !== false ? 'checked' : ''}> 새 버전이 나오면 알려 주기</span></label>
      <div class="row upd-row"><span class="muted" translate="no">v${esc(S.version || '')}</span><span style="flex:1"></span><button class="btn sm" id="ucn">🔔 새 버전 확인</button></div>
      <small class="muted" id="ucm"></small>
      <div class="danger">
        <button class="btn" id="rs">점수 모두 지우기</button>
        <button class="btn" id="rp">참가자 모두 내보내기</button>
      </div>
      <button class="btn primary close" id="cl">닫기</button>
    </div>`;
  $('#tc').onchange = (e) => {
    const n = Number(e.target.value);
    if (n < S.teams.length && !confirm('팀 수를 줄이면 없어지는 팀 사람들은 팀을 다시 골라야 해요. 바꿀까요?')) { e.target.value = S.teams.length; return; }
    cmd('setTeams', { n });
  };
  $('#adj').onclick = (e) => {
    const b = e.target.closest('[data-d]');
    if (b) cmd('adjust', { team: Number(b.dataset.t), delta: Number(b.dataset.d) });
  };
  $('#ar').onchange = (e) => cmd('allowRename', { on: e.target.checked });
  $('#uck').onchange = (e) => { cmd('updateCheck', { on: e.target.checked }); if (!e.target.checked) { UPD.info = null; paintBell(); } };
  $('#ucn').onclick = async () => {
    $('#ucm').textContent = '확인하는 중…';
    const u = await checkUpdate(true);
    if (!u) $('#ucm').textContent = '확인하지 못했어요. 인터넷 연결을 확인해 주세요.';
    else if (u.off) $('#ucm').textContent = '새 버전 알림이 꺼져 있어요.';
    else if (u.newer) openUpdate();
    else $('#ucm').textContent = u.latest ? '지금 버전이 가장 새것이에요.' : '확인하지 못했어요. 인터넷 연결을 확인해 주세요.';
  };
  $('#lg').onchange = (e) => cmd('setLang', { lang: e.target.value });
  $('#tnm').onchange = (e) => { const i = e.target.closest('input[data-t]'); if (i) cmd('teamName', { team: Number(i.dataset.t), name: i.value }); };
  $('#rnm').onclick = () => { if (confirm('모든 팀 이름과 캐릭터를 처음(성경 인물)으로 되돌릴까요?')) { cmd('resetNames'); setTimeout(() => { if (!m.hidden) openSettings(); }, 300); } };
  $('#rs').onclick = () => { if (confirm('모든 팀 점수를 0으로 되돌릴까요? 되돌릴 수 없어요.')) cmd('resetScores'); };
  $('#rp').onclick = () => { if (confirm('모든 참가자를 내보낼까요? 참가자는 QR로 다시 들어와야 해요.')) cmd('resetPlayers'); };
  $('#cl').onclick = () => { m.hidden = true; m.innerHTML = ''; };
  refreshSettings();
}
function refreshSettings() {
  const adj = $('#adj');
  if (!adj) return;
  adj.innerHTML = S.teams.map((t) => `
    <div class="adj-row" style="--c:${t.color}">
      <span>${teamLabel(t)}</span><b>${t.total}</b>
      ${[-5, -1, 1, 5].map((d) => `<button class="btn sm" data-t="${t.i}" data-d="${d}">${d > 0 ? '+' + d : d}</button>`).join('')}
    </div>`).join('');
}

// ---------- 키보드 (스페이스·PPT 리모컨) ----------
addEventListener('keydown', (e) => {
  if (!S || !$('#modal').hidden) return;
  if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
  if ([' ', 'Enter', 'ArrowRight', 'PageDown'].includes(e.key)) {
    e.preventDefault();
    const action = { intro: 'go', reveal: 'nextQ', result: 'board', board: 'lobby', podium: 'podiumNext' }[S.phase];
    if (action) cmd(action);
  }
});

// ---------- 시계·카운트다운 ----------
(function loop() {
  requestAnimationFrame(loop);
  if (!S || !S.game) return;
  const G = S.game, t = now();
  const cd = $('#cd');
  if (cd && S.phase === 'countdown') {
    const v = String(Math.max(1, Math.min(3, Math.ceil((G.startsAt - t) / 1000))));
    if (cd.textContent !== v) {
      cd.textContent = v;
      cd.classList.remove('pulse'); void cd.offsetWidth; cd.classList.add('pulse');
      beep(660, 0.15, 'sine', 0.2);
    }
  }
  const tm = $('#timer');
  if (tm && S.phase === 'play') {
    const r = Math.max(0, (G.endsAt - t) / 1000);
    tm.textContent = r < 10 ? r.toFixed(1) : Math.ceil(r);
    tm.classList.toggle('hurry', r <= 5);
  }
})();

// ---------- 폭죽 ----------
function confetti() {
  const c = $('#fx'), x = c.getContext('2d');
  c.width = innerWidth; c.height = innerHeight;
  const cols = ['#ffcc4d', '#ff6b6b', '#7c9cff', '#4ade80', '#f472b6', '#ffffff'];
  const P = Array.from({ length: 260 }, () => ({
    x: Math.random() * c.width, y: -20 - Math.random() * c.height * 0.6,
    vx: (Math.random() - 0.5) * 3, vy: 2 + Math.random() * 4, r: 5 + Math.random() * 7,
    a: Math.random() * 6, va: (Math.random() - 0.5) * 0.3, col: cols[(Math.random() * cols.length) | 0],
  }));
  const t0 = performance.now();
  (function f(t) {
    x.clearRect(0, 0, c.width, c.height);
    for (const p of P) {
      p.x += p.vx; p.y += p.vy; p.vy += 0.03; p.a += p.va;
      x.save(); x.translate(p.x, p.y); x.rotate(p.a); x.fillStyle = p.col; x.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); x.restore();
    }
    if (t - t0 < 8000) requestAnimationFrame(f); else x.clearRect(0, 0, c.width, c.height);
  })(t0);
}
