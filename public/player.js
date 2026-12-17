'use strict';
// 참가자 폰 화면 — QR로 들어온다. 앱 설치·회원가입 없음.
const $ = (s) => document.querySelector(s);
const { GAMES, fmt, isQuiz } = window.SHARED;
const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const MARKS = ['①', '②', '③', '④'];
const isOX = (Q) => Q.type === 'ox';
// ---------- 폰 센서 (흔들기·기울이기) ----------
// 아이폰은 사용자가 버튼을 눌러야만 센서를 허락받을 수 있다. 안드로이드는 https 면 바로 된다.
const NEEDS_SENSOR_ASK = typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function';
let sensorOK = !NEEDS_SENSOR_ASK && window.isSecureContext && 'DeviceMotionEvent' in window;
function askSensor() {
  if (!NEEDS_SENSOR_ASK) { sensorOK = window.isSecureContext; return Promise.resolve(sensorOK); }
  const asks = [DeviceMotionEvent.requestPermission()];
  if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') asks.push(DeviceOrientationEvent.requestPermission());
  return Promise.all(asks).then((r) => (sensorOK = r.every((x) => x === 'granted'))).catch(() => (sensorOK = false));
}
// 센서 값이 실제로 들어오면: 허용된 것으로 보고 안내·버튼 정리
function sensorAlive(msg) {
  sensorOK = true;
  const sm = document.getElementById('sm'); if (sm) sm.textContent = msg;
  document.querySelectorAll('[data-sensor]').forEach((b) => b.remove());
}
function sensorButton(label) {
  return sensorOK || !window.isSecureContext ? '' : `<button class="sensor-btn" data-sensor="1">📱 ${label || '흔들기 게임 준비 (센서 허용)'}</button>`;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-sensor]');
  if (!b) return;
  askSensor().then((ok) => {
    b.outerHTML = ok ? '<div class="sensor-ok">✅ 센서 준비 완료!</div>' : '<div class="sensor-no">센서를 허용하지 않았어요. 설정 &gt; Safari &gt; 동작 및 방향 접근을 켜 주세요</div>';
    if (ok && mod && mod.sensorReady) mod.sensorReady();
  });
});

function gameInfo(G) {
  if (!G) return null;
  const base = GAMES[G.id] || {};
  return G.title ? { ...base, title: esc(G.title), icon: esc(G.icon) } : base;
}

// 폰마다 고유 번호 (새로고침해도 같은 사람으로). ?p=2 처럼 붙이면 한 기기에서 시험용 다른 사람.
const PID_KEY = 'raon_pid' + (new URLSearchParams(location.search).get('p') || '');
let pid = localStorage.getItem(PID_KEY);
if (!pid) {
  pid = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => (b % 36).toString(36)).join('');
  localStorage.setItem(PID_KEY, pid);
}

let S = null, offset = 0, key = '', mod = null, choosing = false, charOpen = false, lookOpen = false;
const now = () => Date.now() + offset;
const net = connect(onMsg, () => ({ t: 'hello', role: 'player', pid }), (ok) => document.body.classList.toggle('is-offline', !ok));

function onMsg(m) {
  if (m.t !== 'state') return;
  offset = m.now - Date.now();
  if (S && S.boot && m.boot && S.boot !== m.boot) return location.reload();   // 게임이 새 버전으로 다시 켜짐 → 새 화면으로
  S = m;
  I18N.follow(S.lang || 'ko');
  render();
}

// object-fit: contain 으로 줄어 그려진 캔버스의 실제 그림 자리 (손가락 위치 계산용)
// 올림픽 종목을 이미 끝낸 사람에게 보여 줄 화면
function olyDone(rec) { return `<div class="center"><div class="ii">🏅</div><h2>끝!</h2><p>내 최고 기록 <b>${rec}</b></p><p class="muted">큰 화면에서 우리 팀을 응원해 주세요</p></div>`; }
function fitRect(cv) {
  const r = cv.getBoundingClientRect(), k = Math.min(r.width / cv.width, r.height / cv.height), w = cv.width * k, h = cv.height * k;
  return { left: r.left + (r.width - w) / 2, top: r.top + (r.height - h) / 2, width: w, height: h };
}

// 폰 팀 캐릭터 고르기 칸 (다른 팀이 바꾸면 흐린 칸도 같이 바뀌게 update 때마다 다시 그림)
function drawChars() {
  const g = document.getElementById('chg2'), team = myTeam();
  if (!g || !team) return;
  const used = new Set(S.teams.filter((o) => o.i !== team.i).map((o) => o.icon));
  const sig = team.icon + [...used].join('');
  if (g.dataset.sig === sig) return;
  g.dataset.sig = sig;
  g.innerHTML = window.SHARED.CHARS.map((c) => `<button class="char ${c === team.icon ? 'on' : ''}" data-c="${c}" ${used.has(c) ? 'disabled' : ''}>${c}</button>`).join('');
}

function myTeam() { return S.me.team != null ? S.teams[S.me.team] : null; }

function render() {
  const team = myTeam();
  document.documentElement.style.setProperty('--team', team ? team.color : '#7c9cff');
  $('#who').textContent = team ? `${team.icon} ${team.name}팀${S.me.name ? ' · ' + S.me.name : ''}` : '라온 게임 천국';

  let view;
  if (!team || choosing) view = 'choose';
  else if (S.phase === 'play' && S.game) view = 'play';
  else view = S.phase;

  const G = S.game;
  const k = view === 'play'
    ? `play|${G.id}|${G.startsAt}`
    : `${view}|${G ? G.id : ''}|${G && G.quiz ? G.quiz.idx : ''}|${view === 'choose' ? S.teams.length : ''}|${view === 'lobby' ? team.name + team.icon + team.look + S.allowRename : ''}`;
  if (k !== key) {
    if (mod && mod.destroy) mod.destroy();
    mod = null; key = k;
    build(view, team);
  }
  update(view);
  if (view === 'lobby') drawChars();
}

function build(view, team) {
  const v = $('#view');
  const G = S.game, g = gameInfo(G);
  v.className = 'v-' + view;
  switch (view) {
    case 'choose': {
      const name = localStorage.getItem('raon_name') || '';
      v.innerHTML = `
        <div class="choose">
          <h1>라온 <b>게임 천국</b></h1>
          <label class="name"><span>내 이름 <small>(선택)</small></span><input id="nm" maxlength="10" placeholder="경품 추첨에 쓰여요" value="${esc(name)}"></label>
          <p class="pick">우리 팀을 골라 주세요</p>
          <div class="teams" id="teams"></div>
          ${team ? '<button class="ghost" id="cancel">취소</button>' : ''}
        </div>`;
      $('#teams').onclick = (e) => {
        const b = e.target.closest('[data-t]');
        if (!b) return;
        const nm = $('#nm').value.trim().slice(0, 10);
        localStorage.setItem('raon_name', nm);
        net.send({ t: 'join', team: Number(b.dataset.t), name: nm });
        choosing = false; vib(30);
      };
      if (team) $('#cancel').onclick = () => { choosing = false; key = ''; render(); };
      break;
    }
    case 'lobby':
      v.innerHTML = `
        <div class="wait">
          <div class="badge"><span class="bi">${team.icon}</span><span class="bn">${esc(team.name)}팀</span></div>
          ${S.allowRename ? `<button class="rename-open" id="rn">✏️ 우리 팀 이름 정하기</button>
          <div class="rename" id="rnb" hidden>
            <input id="rni" maxlength="8" placeholder="예) 불꽃, 믿음의 용사" value="${team.name !== team.base ? esc(team.name) : ''}">
            <button id="rns">저장</button>
            <small class="muted">비워 두고 저장하면 처음 이름(${esc(team.base)})으로 돌아가요</small>
          </div>
          <button class="rename-open" id="lko" ${lookOpen ? 'hidden' : ''}>🧢 3D 선수 생김새 고르기</button>
          <div class="look-pick" id="lkb" ${lookOpen ? '' : 'hidden'}>${window.SHARED.LOOKS.map((l) => `<button class="look ${l.id === (team.look || 'cap') ? 'on' : ''}" data-l="${l.id}"><img src="/looks/${l.id}-${team.ci ?? team.i}.png" alt=""><span>${l.name}</span></button>`).join('')}</div>
          <button class="rename-open" id="cho" ${charOpen ? 'hidden' : ''}>🎭 우리 팀 그림 고르기</button>
          <div class="char-pick" id="chb" ${charOpen ? '' : 'hidden'}><div class="char-grid" id="chg2"></div><small class="muted">누르면 바로 바뀌어요 · 흐린 건 다른 팀이 쓰는 중</small></div>` : ''}
          <p>큰 화면을 봐 주세요!<br>곧 게임이 시작돼요.</p>
          ${S.secure ? sensorButton() : ''}
          <button class="ghost" id="chg">팀 바꾸기</button>
        </div>`;
      $('#chg').onclick = () => { choosing = true; key = ''; render(); };
      if (S.allowRename) {
        $('#rn').onclick = () => { $('#rnb').hidden = false; $('#rn').hidden = true; $('#rni').focus(); };
        const saveName = () => { net.send({ t: 'teamName', name: $('#rni').value }); vib(30); };
        $('#rns').onclick = saveName;
        $('#rni').onkeydown = (e) => { if (e.key === 'Enter') saveName(); };
        $('#lko').onclick = () => { lookOpen = true; $('#lkb').hidden = false; $('#lko').hidden = true; };
        $('#lkb').onclick = (e) => { const b = e.target.closest('[data-l]'); if (b) { net.send({ t: 'teamLook', look: b.dataset.l }); vib(30); } };
        $('#cho').onclick = () => { charOpen = true; $('#chb').hidden = false; $('#cho').hidden = true; drawChars(); };
        $('#chg2').onclick = (e) => { const b = e.target.closest('[data-c]'); if (b && !b.disabled) { net.send({ t: 'teamIcon', icon: b.dataset.c }); vib(30); } };
        drawChars();
      }
      break;
    case 'intro':
      v.innerHTML = `<div class="intro"><div class="ii">${g.icon}</div><h2>${g.title}</h2><p>${g.how}</p>${g.sensor ? sensorButton('센서 허용하고 준비하기') : ''}<p class="muted">큰 화면에서 곧 시작해요</p></div>`;
      break;
    case 'countdown':
      v.innerHTML = `<div class="center"><div class="muted">${G.quiz ? `문제 ${G.quiz.idx + 1} / ${G.quiz.total}` : g.title}</div><div class="cd" id="cd"></div></div>`;
      break;
    case 'play':
      mod = (isQuiz(G.id) ? MODULES.quiz : MODULES[G.id] || (() => ({})))(v, makeCtx(team));
      break;
    case 'reveal': {
      const Q = G.quiz, mine = S.me.answer, gain = S.me.gain;
      const ok = gain != null && gain > 0;
      let ansHtml;
      if (Q.type === 'ox') ansHtml = `<div class="ans ${Q.opts[Q.ans] === 'O' ? 'o' : 'x'}">${Q.opts[Q.ans]}</div>`;
      else if (Q.type === 'text') ansHtml = `<div class="ans-txt c2">${esc(Q.ans)}</div>${mine != null ? `<div class="muted">내 답: ${esc(mine)}</div>` : ''}`;
      else ansHtml = `<div class="ans-txt c${Q.ans}">${MARKS[Q.ans]} ${esc(Q.opts[Q.ans])}</div>`;
      v.innerHTML = `
        <div class="center">
          <div class="muted">정답</div>
          ${ansHtml}
          <div class="verdict ${ok ? 'good' : 'bad'}">${mine == null ? '답하지 못했어요' : ok ? '맞았어요! 🎉' : '아쉬워요 😢'}</div>
          ${ok ? `<div class="plus">+${gain}점</div>` : ''}
          <p class="muted">${esc(Q.note || '')}</p>
        </div>`;
      if (ok) vib([40, 60, 40]);
      break;
    }
    case 'result': {
      const r = ((G && G.result) || []).find((x) => x.team === S.me.team);
      v.innerHTML = `
        <div class="center">
          <div class="muted">${g ? g.title : ''} 결과</div>
          ${r ? `<div class="big-rank">${r.rank}위</div><div class="plus">+${r.points}점</div>` : '<div class="big-rank sm">참가 기록 없음</div>'}
          ${S.me.score != null && g ? `<p>내 기록 <b>${fmt(G.id, S.me.score)}</b></p>` : ''}
          <p class="muted">큰 화면을 봐 주세요</p>
        </div>`;
      break;
    }
    case 'board': {
      const order = [...S.teams].sort((a, b) => b.total - a.total);
      const rank = order.findIndex((t) => t.i === S.me.team) + 1;
      v.innerHTML = `<div class="center"><div class="muted">우리 팀 전체 순위</div><div class="big-rank">${rank}위</div><div class="plus">${team.total}점</div></div>`;
      break;
    }
    case 'podium':
      v.innerHTML = `<div class="center"><div class="ii">🏆</div><h2>시상식 진행 중!</h2><p class="muted">큰 화면을 봐 주세요</p></div>`;
      break;
    default:
      v.innerHTML = '<div class="center muted">잠시만요…</div>';
  }
}

function update(view) {
  if (view === 'choose') {
    const el = $('#teams');
    if (!el) return;
    el.innerHTML = S.teams.map((t) => `
      <button class="team ${t.i === S.me.team ? 'mine' : ''}" data-t="${t.i}" style="--c:${t.color}">
        <span class="ti">${t.icon}</span><span class="tn">${t.name}팀</span><span class="tm">${t.members}명</span>
      </button>`).join('');
  }
}

function makeCtx(team) {
  return {
    color: team.color,
    ended: () => !S.game || now() > S.game.endsAt,
    left: () => (S.game ? (S.game.endsAt - now()) / 1000 : 0),
    send: (v, done) => net.send({ t: 'score', v, done: !!done }),
    answer: (c) => net.send({ t: 'answer', choice: c }),
    me: () => S.me,
    quiz: () => S.game.quiz,
  };
}

// 성경 66권 (앞 39권 = 구약)
const BIBLE = ('창세기 출애굽기 레위기 민수기 신명기 여호수아 사사기 룻기 사무엘상 사무엘하 열왕기상 열왕기하 역대상 역대하 에스라 느헤미야 에스더 욥기 시편 잠언 전도서 아가 이사야 예레미야 예레미야애가 에스겔 다니엘 호세아 요엘 아모스 오바댜 요나 미가 나훔 하박국 스바냐 학개 스가랴 말라기 ' +
      '마태복음 마가복음 누가복음 요한복음 사도행전 로마서 고린도전서 고린도후서 갈라디아서 에베소서 빌립보서 골로새서 데살로니가전서 데살로니가후서 디모데전서 디모데후서 디도서 빌레몬서 히브리서 야고보서 베드로전서 베드로후서 요한일서 요한이서 요한삼서 유다서 요한계시록').split(' ');

// ---------- 미니게임 ----------
// 글자 단위로 나누기 (라오스어처럼 모음 기호가 붙는 글자도 한 덩어리로)
const graphemes = (s) => (window.Intl && Intl.Segmenter ? [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s)].map((x) => x.segment) : [...s]);

const MODULES = {
  tap(root, ctx) {
    let n = ctx.me().score || 0, last = 0;
    root.innerHTML = `<div class="g-tap"><div class="count" id="c">${n}</div><button class="tap-btn" id="b">두드려!</button></div>`;
    const btn = $('#b'), cnt = $('#c');
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (ctx.ended()) return;
      n++; cnt.textContent = n;
      btn.classList.remove('pop'); void btn.offsetWidth; btn.classList.add('pop');
      const t = performance.now();
      if (t - last > 150) { last = t; ctx.send(n); }
    });
    const iv = setInterval(() => ctx.send(n), 400);
    return { destroy() { clearInterval(iv); } };
  },

  numbers(root, ctx) {
    let total = ctx.me().score || 0, next = 1, lock = false;
    root.innerHTML = `<div class="g-num"><div class="num-head">다음 <b id="nx">1</b> · 맞힌 개수 <b id="nt">${total}</b></div><div class="num-grid" id="ng"></div></div>`;
    const ng = $('#ng');
    function deal() {
      next = 1; $('#nx').textContent = 1;
      const arr = Array.from({ length: 16 }, (_, i) => i + 1);
      for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
      ng.innerHTML = arr.map((n) => `<button class="cell" data-n="${n}">${n}</button>`).join('');
    }
    ng.addEventListener('pointerdown', (e) => {
      const b = e.target.closest('.cell');
      if (!b || lock || ctx.ended() || b.classList.contains('hit')) return;
      e.preventDefault();
      if (Number(b.dataset.n) === next) {
        b.classList.add('hit'); next++; total++;
        $('#nt').textContent = total; ctx.send(total);
        if (next > 16) setTimeout(deal, 200); else $('#nx').textContent = next;
      } else {
        lock = true; b.classList.add('miss'); ng.classList.add('shake'); vib(120);
        setTimeout(() => { lock = false; b.classList.remove('miss'); ng.classList.remove('shake'); }, 600);
      }
    });
    deal();
    const iv = setInterval(() => ctx.send(total), 500);
    return { destroy() { clearInterval(iv); } };
  },

  reaction(root, ctx) {
    if (ctx.me().done) { root.innerHTML = `<div class="center"><h2>끝!</h2><p>합계 <b>${ctx.me().score}점</b></p><p class="muted">큰 화면을 봐 주세요</p></div>`; return {}; }
    let tries = 0, total = ctx.me().score || 0, state = 'idle', t0 = 0, timer = null;
    root.innerHTML = `
      <div class="g-react">
        <div class="pad" id="pad"><div class="pm" id="pm">여기를 누르면 시작</div><div class="ps" id="ps">5번 도전 · 0/5</div></div>
        <div class="ptotal">합계 <b id="pt">${total}</b>점</div>
      </div>`;
    const pad = $('#pad'), pm = $('#pm'), ps = $('#ps'), pt = $('#pt');
    function arm() {
      state = 'wait'; pad.className = 'pad wait'; pm.textContent = '기다리세요…';
      timer = setTimeout(() => { state = 'go'; pad.className = 'pad go'; pm.textContent = '지금!'; t0 = performance.now(); }, 1000 + Math.random() * 2500);
    }
    function after(text) {
      tries++; ps.textContent = `5번 도전 · ${tries}/5`; pt.textContent = total;
      ctx.send(total, tries >= 5);
      state = 'show'; pm.textContent = text; pad.className = 'pad show';
      if (tries < 5) setTimeout(() => { if (!ctx.ended()) arm(); }, 1200);
      else setTimeout(() => { pm.textContent = '끝! 큰 화면을 봐 주세요'; }, 1200);
    }
    pad.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (ctx.ended()) return;
      if (state === 'idle') arm();
      else if (state === 'wait') { clearTimeout(timer); vib(150); after('너무 빨라요! 0점'); }
      else if (state === 'go') {
        const ms = Math.round(performance.now() - t0), pts = Math.max(0, 1000 - ms);
        total += pts; vib(30); after(`${ms}ms · +${pts}점`);
      }
    });
    return { destroy() { clearTimeout(timer); } };
  },

  stop10(root, ctx) {
    if (ctx.me().done) { root.innerHTML = `<div class="center"><h2>기록 완료!</h2><p><b>${ctx.me().score}점</b></p><p class="muted">큰 화면을 봐 주세요</p></div>`; return {}; }
    let st = 'idle', t0 = 0, raf = 0;
    root.innerHTML = `<div class="g-stop"><div class="clock" id="clk">0.00</div><button class="stop-btn" id="sb">시작</button><div class="smsg" id="sm">시작을 누르고 마음속으로 10초!</div></div>`;
    const clk = $('#clk'), sb = $('#sb'), sm = $('#sm');
    function tick() {
      if (st !== 'run') return;
      const el = (performance.now() - t0) / 1000;
      clk.textContent = el < 3 ? el.toFixed(2) : '?.??';
      raf = requestAnimationFrame(tick);
    }
    sb.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (ctx.ended()) return;
      if (st === 'idle') {
        st = 'run'; t0 = performance.now(); sb.textContent = '멈춤!'; sb.classList.add('run'); sm.textContent = '10초가 됐다 싶으면 멈춤!'; vib(30); tick();
      } else if (st === 'run') {
        st = 'done'; cancelAnimationFrame(raf);
        const el = (performance.now() - t0) / 1000, err = Math.abs(el - 10);
        const score = Math.max(0, Math.round(1000 - (err * 1000) / 3));
        clk.textContent = el.toFixed(2) + '초';
        sm.innerHTML = `오차 ${err.toFixed(2)}초 · <b>${score}점</b>`;
        sb.disabled = true; sb.textContent = '완료'; sb.classList.remove('run');
        ctx.send(score, true); vib([40, 60, 40]);
      }
    });
    return { destroy() { cancelAnimationFrame(raf); } };
  },

  quiz(root, ctx) {
    const Q = ctx.quiz(), ox = isOX(Q);
    let chosen = ctx.me().answer;
    if (Q.type === 'text') {
      root.innerHTML = `
        <div class="g-quiz">
          <div class="muted">문제 ${Q.idx + 1} / ${Q.total}</div>
          <div class="qq">${esc(Q.q)}</div>
          <form class="txt-ans" id="tf"><input id="ti" maxlength="30" autocomplete="off" autocapitalize="off" placeholder="답을 적어 주세요"><button>제출</button></form>
          <div class="qm" id="qm"></div>
        </div>`;
      const ti = $('#ti'), qm = $('#qm');
      const paintT = () => { if (chosen != null) { ti.value = chosen; ti.disabled = true; $('#tf button').disabled = true; qm.textContent = '제출 완료! 정답 발표를 기다려요'; } };
      $('#tf').addEventListener('submit', (e) => {
        e.preventDefault();
        const val = ti.value.trim();
        if (!val || chosen != null || ctx.ended()) return;
        chosen = val; ctx.answer(val); ti.blur(); vib(30); paintT();
      });
      paintT();
      if (chosen == null) setTimeout(() => ti.focus(), 100);
      return {};
    }
    root.innerHTML = `
      <div class="g-quiz">
        <div class="muted">문제 ${Q.idx + 1} / ${Q.total}</div>
        <div class="qq">${esc(Q.q)}</div>
        <div class="${ox ? 'ox' : 'opt4'}" id="opts">${Q.opts.map((o, i) =>
          ox ? `<button data-c="${i}" class="${i ? 'x' : 'o'}">${o}</button>`
             : `<button data-c="${i}" class="c${i}"><span>${MARKS[i]}</span> ${esc(o)}</button>`).join('')}</div>
        <div class="qm" id="qm"></div>
      </div>`;
    function paint() {
      root.querySelectorAll('#opts button').forEach((b) => { b.classList.toggle('picked', Number(b.dataset.c) === chosen); b.disabled = chosen != null; });
      $('#qm').textContent = chosen != null ? `${ox ? Q.opts[chosen] : MARKS[chosen]} 선택 완료! 정답 발표를 기다려요` : '';
    }
    $('#opts').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b || chosen != null || ctx.ended()) return;
      chosen = Number(b.dataset.c); ctx.answer(chosen); vib(30); paint();
    });
    paint();
    return {};
  },

  // 🫨 흔들흔들 — 흔든 횟수 세기 (가속도가 크게 솟을 때마다 1회)
  shake(root, ctx) {
    let n = ctx.me().score || 0, armed = true, lastT = 0, got = false;
    const team = myTeam();
    root.innerHTML = `
      <div class="g-shake">
        <div class="shake-ico" id="si">${team.icon}</div>
        <div class="count" id="c">${n}</div>
        <div class="muted" id="sm">폰을 꽉 잡고 힘껏 흔드세요!</div>
        ${sensorButton('센서 허용하기')}
      </div>`;
    const ico = $('#si'), cnt = $('#c');
    function onMotion(e) {
      const a = e.accelerationIncludingGravity || e.acceleration;
      if (!a || a.x == null) return;
      if (!got) sensorAlive('폰을 꽉 잡고 힘껏 흔드세요!');
      got = true;
      const m = Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z);
      const t = performance.now();
      if (armed && m > 18 && t - lastT > 120) {
        if (ctx.ended()) return;
        armed = false; lastT = t; n++;
        cnt.textContent = n;
        ico.classList.remove('wob'); void ico.offsetWidth; ico.classList.add('wob');
      } else if (m < 13) armed = true;
    }
    addEventListener('devicemotion', onMotion);
    const iv = setInterval(() => ctx.send(n), 300);
    const check = setTimeout(() => { if (!got) $('#sm').textContent = '센서가 안 잡혀요. 위의 버튼으로 센서를 허용해 주세요'; }, 2500);
    return { destroy() { removeEventListener('devicemotion', onMotion); clearInterval(iv); clearTimeout(check); ctx.send(n); } };
  },

  // 🎯 기울여 담기 — 기울기로 공을 굴려 별 모으기
  tilt(root, ctx) {
    let n = ctx.me().score || 0, base = null, gx = 0, gy = 0, got = false, raf = 0;
    root.innerHTML = `
      <div class="g-tilt">
        <div class="ph">모은 별 <b id="c">${n}</b></div>
        <div class="arena" id="ar"><div class="star" id="st">⭐</div><div class="ball" id="bl"></div></div>
        <div class="muted" id="sm">폰을 평평하게 들고 기울여 보세요</div>
        ${sensorButton('센서 허용하기')}
      </div>`;
    const ar = $('#ar'), bl = $('#bl'), st = $('#st');
    let W = ar.clientWidth, H = ar.clientHeight, x = W / 2, y = H / 2, vx = 0, vy = 0, sx = 0, sy = 0;
    const R = 18;
    function placeStar() {
      do { sx = rnd(30, W - 30); sy = rnd(30, H - 30); } while (Math.hypot(sx - x, sy - y) < W / 3);
      st.style.transform = `translate(${sx - 16}px, ${sy - 16}px)`;
    }
    function onTilt(e) {
      if (e.gamma == null || e.beta == null) return;
      if (!got) sensorAlive('폰을 평평하게 들고 기울여 보세요');
      got = true;
      if (base === null) base = e.beta; // 처음 들고 있던 각도를 '평평함'으로
      gx = clamp(e.gamma, -45, 45);
      gy = clamp(e.beta - base, -45, 45);
    }
    function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
    function step() {
      raf = requestAnimationFrame(step);
      if (ctx.ended()) return;
      W = ar.clientWidth; H = ar.clientHeight;
      vx = (vx + gx * 0.045) * 0.95; vy = (vy + gy * 0.045) * 0.95;
      x += vx; y += vy;
      if (x < R) { x = R; vx = -vx * 0.4; } if (x > W - R) { x = W - R; vx = -vx * 0.4; }
      if (y < R) { y = R; vy = -vy * 0.4; } if (y > H - R) { y = H - R; vy = -vy * 0.4; }
      bl.style.transform = `translate(${x - R}px, ${y - R}px)`;
      if (Math.hypot(sx - x, sy - y) < R + 16) { n++; $('#c').textContent = n; ctx.send(n); vib(25); placeStar(); }
    }
    addEventListener('deviceorientation', onTilt);
    placeStar(); step();
    const iv = setInterval(() => ctx.send(n), 500);
    const check = setTimeout(() => { if (!got) $('#sm').textContent = '센서가 안 잡혀요. 위의 버튼으로 센서를 허용해 주세요'; }, 2500);
    return { destroy() { removeEventListener('deviceorientation', onTilt); cancelAnimationFrame(raf); clearInterval(iv); clearTimeout(check); } };
  },

  // 🧮 빠른 셈 — 셈의 답을 4개 중에서
  math(root, ctx) {
    let total = ctx.me().score || 0, lock = false, ans = 0;
    root.innerHTML = `<div class="g-pick"><div class="ph">맞힌 문제 <b id="tt">${total}</b></div><div class="prob" id="pr"></div><div class="choices" id="ch"></div></div>`;
    const pr = $('#pr'), ch = $('#ch');
    function gen() {
      const lvl = Math.min(3, Math.floor(total / 4));
      const kind = rnd(0, lvl >= 2 ? 2 : 1);
      let a, b, op;
      if (kind === 0) { a = rnd(2, lvl ? 49 : 19); b = rnd(2, lvl ? 49 : 19); op = '+'; ans = a + b; }
      else if (kind === 1) { a = rnd(10, lvl ? 99 : 30); b = rnd(1, a); op = '−'; ans = a - b; }
      else { a = rnd(2, 9); b = rnd(2, 9); op = '×'; ans = a * b; }
      const set = new Set([ans]);
      while (set.size < 4) { const d = ans + rnd(-10, 10); if (d >= 0) set.add(d); }
      pr.textContent = `${a} ${op} ${b} = ?`;
      ch.innerHTML = shuffle([...set]).map((v) => `<button class="choice" data-v="${v}">${v}</button>`).join('');
    }
    ch.addEventListener('pointerdown', (e) => {
      const b = e.target.closest('.choice');
      if (!b || lock || ctx.ended()) return;
      e.preventDefault();
      if (Number(b.dataset.v) === ans) { total++; $('#tt').textContent = total; ctx.send(total); vib(20); gen(); }
      else {
        lock = true; b.classList.add('miss'); pr.classList.add('shake'); vib(150);
        setTimeout(() => { lock = false; b.classList.remove('miss'); pr.classList.remove('shake'); }, 1000);
      }
    });
    gen();
    const iv = setInterval(() => ctx.send(total), 500);
    return { destroy() { clearInterval(iv); } };
  },

  // 🎨 색깔 함정 — 글자 뜻이 아니라 칠해진 색을 고른다
  stroop(root, ctx) {
    const COLS = [['빨강', '#ef4444'], ['파랑', '#3b82f6'], ['초록', '#22c55e'], ['노랑', '#facc15']];
    let total = ctx.me().score || 0, lock = false, ink = 0;
    root.innerHTML = `<div class="g-pick"><div class="ph">맞힌 개수 <b id="tt">${total}</b></div><div class="prob word" id="pr"></div>
      <div class="choices">${COLS.map(([n], i) => `<button class="choice" data-i="${i}">${n}</button>`).join('')}</div>
      <div class="muted tip">글자의 <b>색깔</b>을 누르세요</div></div>`;
    const pr = $('#pr');
    function gen() {
      const word = rnd(0, 3);
      ink = Math.random() < 0.75 ? (word + rnd(1, 3)) % 4 : word;
      pr.textContent = COLS[word][0]; pr.style.color = COLS[ink][1];
    }
    root.querySelector('.choices').addEventListener('pointerdown', (e) => {
      const b = e.target.closest('.choice');
      if (!b || lock || ctx.ended()) return;
      e.preventDefault();
      if (Number(b.dataset.i) === ink) { total++; $('#tt').textContent = total; ctx.send(total); vib(20); gen(); }
      else {
        lock = true; b.classList.add('miss'); pr.classList.add('shake'); vib(150);
        setTimeout(() => { lock = false; b.classList.remove('miss'); pr.classList.remove('shake'); gen(); }, 800);
      }
    });
    gen();
    const iv = setInterval(() => ctx.send(total), 500);
    return { destroy() { clearInterval(iv); } };
  },

  // 🔍 다른 색 찾기 — 판이 올라갈수록 칸이 많아지고 색 차이가 줄어든다
  oddcolor(root, ctx) {
    let total = ctx.me().score || 0, lock = false, odd = 0;
    root.innerHTML = `<div class="g-num"><div class="num-head">찾은 판 <b id="tt">${total}</b></div><div class="odd-grid" id="og"></div></div>`;
    const og = $('#og');
    function gen() {
      const n = Math.min(7, 2 + Math.floor(total / 2));
      const h = rnd(0, 359), l = rnd(38, 58), diff = Math.max(5, 24 - total * 1.6);
      odd = rnd(0, n * n - 1);
      og.style.gridTemplateColumns = `repeat(${n}, 1fr)`;
      og.innerHTML = Array.from({ length: n * n }, (_, i) =>
        `<button class="oc" data-i="${i}" style="background:hsl(${h},70%,${i === odd ? l + diff : l}%)"></button>`).join('');
    }
    og.addEventListener('pointerdown', (e) => {
      const b = e.target.closest('.oc');
      if (!b || lock || ctx.ended()) return;
      e.preventDefault();
      if (Number(b.dataset.i) === odd) { total++; $('#tt').textContent = total; ctx.send(total); vib(20); gen(); }
      else { lock = true; og.classList.add('shake'); vib(150); setTimeout(() => { lock = false; og.classList.remove('shake'); }, 800); }
    });
    gen();
    const iv = setInterval(() => ctx.send(total), 500);
    return { destroy() { clearInterval(iv); } };
  },

  // 💡 반짝 기억 — 반짝인 순서대로 누르기, 맞히면 한 칸씩 길어진다
  memory(root, ctx) {
    let total = ctx.me().score || 0, len = 3, seq = [], pos = 0, mode = 'wait';
    const timers = [];
    const later = (fn, ms) => timers.push(setTimeout(fn, ms));
    root.innerHTML = `<div class="g-num"><div class="num-head">점수 <b id="tt">${total}</b> · <span id="mm">잘 보세요!</span></div>
      <div class="mem-grid" id="mg">${Array.from({ length: 9 }, (_, i) => `<button class="mc" data-i="${i}"></button>`).join('')}</div></div>`;
    const cells = [...root.querySelectorAll('.mc')], mm = $('#mm');
    const flash = (i, cls, ms) => { cells[i].classList.add(cls); later(() => cells[i].classList.remove(cls), ms); };
    function round() {
      if (ctx.ended()) return;
      seq = [];
      while (seq.length < len) { const c = rnd(0, 8); if (c !== seq[seq.length - 1]) seq.push(c); }
      mode = 'show'; pos = 0; mm.textContent = `${len}칸 · 잘 보세요!`;
      seq.forEach((c, k) => later(() => flash(c, 'lit', 450), 500 + k * 650));
      later(() => { mode = 'input'; mm.textContent = '이제 순서대로 누르세요!'; }, 500 + seq.length * 650);
    }
    root.querySelector('#mg').addEventListener('pointerdown', (e) => {
      const b = e.target.closest('.mc');
      if (!b || mode !== 'input' || ctx.ended()) return;
      e.preventDefault();
      const i = Number(b.dataset.i);
      if (i === seq[pos]) {
        flash(i, 'tap', 200); pos++; vib(15);
        if (pos === seq.length) {
          total += len; len++; $('#tt').textContent = total; ctx.send(total);
          mode = 'wait'; mm.textContent = '정답! 🎉'; later(round, 800);
        }
      } else {
        flash(i, 'bad', 500); vib(150);
        mode = 'wait'; mm.textContent = '틀렸어요! 다시'; len = Math.max(3, len - 1); later(round, 1000);
      }
    });
    round();
    return { destroy() { timers.forEach(clearTimeout); } };
  },

  // 🔐 금고 열기 — 업·다운 힌트로 1~99 비밀 숫자 맞히기
  updown(root, ctx) {
    let total = ctx.me().score || 0, secret, tries, lo, hi, input = '', lock = false;
    root.innerHTML = `
      <div class="g-safe">
        <div class="ph">점수 <b id="tt">${total}</b> · 금고 <b id="sn">1</b>번</div>
        <div class="safe-range" id="rg"></div>
        <div class="safe-input" id="si">__</div>
        <div class="safe-msg" id="sm">숫자를 넣고 확인!</div>
        <div class="keypad" id="kp">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '←', 0, '확인'].map((k) => `<button data-k="${k}" class="${k === '확인' ? 'ok' : ''}">${k}</button>`).join('')}</div>
      </div>`;
    let safeNo = 1;
    function newSafe() { secret = rnd(1, 99); tries = 0; lo = 1; hi = 99; input = ''; paint(); }
    function paint() { $('#rg').textContent = `${lo} ~ ${hi} 사이`; $('#si').textContent = input || '__'; $('#sn').textContent = safeNo; }
    $('#kp').addEventListener('pointerdown', (e) => {
      const b = e.target.closest('button');
      if (!b || lock || ctx.ended()) return;
      e.preventDefault();
      const k = b.dataset.k;
      if (k === '←') input = input.slice(0, -1);
      else if (k === '확인') {
        const g = Number(input);
        if (!g || g < 1 || g > 99) { $('#si').classList.add('shake'); setTimeout(() => $('#si').classList.remove('shake'), 300); return; }
        tries++; input = '';
        if (g === secret) {
          const pts = Math.max(3, 11 - tries);
          total += pts; $('#tt').textContent = total; ctx.send(total); vib([40, 60, 40]);
          $('#sm').innerHTML = `🔓 열렸다! ${tries}번 만에 <b>+${pts}점</b>`;
          lock = true; setTimeout(() => { lock = false; safeNo++; newSafe(); $('#sm').textContent = '새 금고! 숫자를 넣고 확인'; }, 1100);
        } else if (g < secret) { lo = Math.max(lo, g + 1); $('#sm').textContent = `${g}보다 커요 ⬆️ 업!`; vib(30); }
        else { hi = Math.min(hi, g - 1); $('#sm').textContent = `${g}보다 작아요 ⬇️ 다운!`; vib(30); }
      } else if (input.length < 2) input += k;
      paint();
    });
    newSafe();
    return {};
  },
  // 🎈 풍선 터뜨리기 — 올라오는 풍선 누르기, 폭탄은 피하기
  balloon(root, ctx) {
    let n = ctx.me().score || 0, frozen = false, spawnT = null;
    root.innerHTML = `<div class="g-fill"><div class="ph">터뜨린 풍선 <b id="tt">${n}</b> · <span id="bm">폭탄 조심!</span></div><div class="sky" id="sky"></div></div>`;
    const sky = $('#sky');
    function spawn() {
      if (ctx.ended()) return;
      const bomb = Math.random() < 0.2;
      const b = document.createElement('button');
      b.className = 'bal' + (bomb ? ' bomb' : '');
      b.textContent = bomb ? '💣' : '🎈';
      b.style.left = rnd(4, 80) + '%';
      b.style.animationDuration = (rnd(24, 36) / 10) + 's';
      if (!bomb) b.style.filter = `hue-rotate(${rnd(0, 359)}deg)`;
      b.addEventListener('animationend', () => b.remove());
      sky.appendChild(b);
      spawnT = setTimeout(spawn, Math.max(260, 480 - n * 6));
    }
    sky.addEventListener('pointerdown', (e) => {
      const b = e.target.closest('.bal');
      if (!b || frozen || ctx.ended() || b.classList.contains('popped')) return;
      e.preventDefault();
      b.classList.add('popped');
      if (b.classList.contains('bomb')) {
        b.textContent = '💥'; frozen = true; sky.classList.add('frozen'); vib(200);
        $('#bm').textContent = '쾅! 잠깐 멈춤';
        setTimeout(() => { frozen = false; sky.classList.remove('frozen'); $('#bm').textContent = '폭탄 조심!'; }, 1500);
      } else {
        b.textContent = '💥'; n++; $('#tt').textContent = n; ctx.send(n); vib(15);
      }
      setTimeout(() => b.remove(), 160);
    });
    spawn();
    const iv = setInterval(() => ctx.send(n), 500);
    return { destroy() { clearTimeout(spawnT); clearInterval(iv); } };
  },

  // 🧭 화살표 따라가기 — 파랑은 같은 쪽, 빨강은 반대쪽
  arrow(root, ctx) {
    const AR = ['⬆', '➡', '⬇', '⬅'];
    let total = ctx.me().score || 0, lock = false, want = 0;
    root.innerHTML = `<div class="g-pick"><div class="ph">맞힌 개수 <b id="tt">${total}</b></div>
      <div class="arrow-big" id="ab"></div>
      <div class="dpad" id="dp">${AR.map((a, i) => `<button class="choice d${i}" data-i="${i}">${a}</button>`).join('')}</div>
      <div class="muted tip">파랑 = 같은 쪽 · <b style="color:#f87171">빨강 = 반대쪽</b></div></div>`;
    const ab = $('#ab');
    function gen() {
      const d = rnd(0, 3), red = total >= 2 && Math.random() < 0.45;
      want = red ? (d + 2) % 4 : d;
      ab.textContent = AR[d]; ab.className = 'arrow-big ' + (red ? 'red' : 'blue');
    }
    $('#dp').addEventListener('pointerdown', (e) => {
      const b = e.target.closest('.choice');
      if (!b || lock || ctx.ended()) return;
      e.preventDefault();
      if (Number(b.dataset.i) === want) { total++; $('#tt').textContent = total; ctx.send(total); vib(15); gen(); }
      else {
        lock = true; b.classList.add('miss'); ab.classList.add('shake'); vib(150);
        setTimeout(() => { lock = false; b.classList.remove('miss'); ab.classList.remove('shake'); gen(); }, 800);
      }
    });
    gen();
    const iv = setInterval(() => ctx.send(total), 500);
    return { destroy() { clearInterval(iv); } };
  },

  // 📖 성경 순서 — 두 책 중 앞에 나오는 책 고르기
  bibleorder(root, ctx) {
    const B = BIBLE;
    let total = ctx.me().score || 0, lock = false, first = 0;
    root.innerHTML = `<div class="g-pick"><div class="ph">맞힌 개수 <b id="tt">${total}</b></div>
      <div class="muted">어느 책이 <b>먼저</b> 나올까요?</div>
      <div class="books" id="bk"></div><div class="muted tip" id="bt">&nbsp;</div></div>`;
    const bk = $('#bk');
    function gen() {
      const gap = rnd(1, Math.max(2, 30 - total * 3));
      const i = rnd(0, B.length - 1 - gap), j = i + gap;
      first = i;
      bk.innerHTML = shuffle([i, j]).map((k) => `<button class="choice book" data-i="${k}">${B[k]}</button>`).join('');
    }
    bk.addEventListener('pointerdown', (e) => {
      const b = e.target.closest('.choice');
      if (!b || lock || ctx.ended()) return;
      e.preventDefault();
      if (Number(b.dataset.i) === first) { total++; $('#tt').textContent = total; ctx.send(total); vib(15); $('#bt').innerHTML = '&nbsp;'; gen(); }
      else {
        lock = true; b.classList.add('miss'); vib(150);
        $('#bt').textContent = `먼저 나오는 책: ${B[first]}`;
        setTimeout(() => { lock = false; gen(); }, 1200);
      }
    });
    gen();
    const iv = setInterval(() => ctx.send(total), 500);
    return { destroy() { clearInterval(iv); } };
  },

  // 🏹 과녁 맞히기 — 왔다 갔다 하는 화살을 가운데에서 멈추기 (5발)
  timing(root, ctx) {
    if (ctx.me().done) { root.innerHTML = `<div class="center"><h2>끝!</h2><p>합계 <b>${ctx.me().score}점</b></p><p class="muted">큰 화면을 봐 주세요</p></div>`; return {}; }
    let shot = 0, total = ctx.me().score || 0, moving = true, t0 = performance.now(), raf = 0, p = 0;
    root.innerHTML = `<div class="g-pick">
        <div class="ph">합계 <b id="tt">${total}</b>점 · <span id="sh">1</span>/5발</div>
        <div class="tbar"><div class="tz2"></div><div class="tz1"></div><div class="tz0"></div><div class="tmark" id="tm">🏹</div></div>
        <div class="tmsg" id="tg">가운데에 올 때 누르세요!</div>
        <button class="tap-btn sm" id="fire">쏘기!</button></div>`;
    const tm = $('#tm');
    const period = () => Math.max(500, 1500 - shot * 220);
    function step() {
      raf = requestAnimationFrame(step);
      if (!moving) return;
      const ph = ((performance.now() - t0) / period()) % 2;
      p = ph < 1 ? ph : 2 - ph; // 0→1→0
      tm.style.left = (p * 100) + '%';
    }
    $('#fire').addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (!moving || ctx.ended()) return;
      moving = false;
      const d = Math.abs(p - 0.5) * 2; // 0 = 정가운데
      const pts = Math.max(0, Math.round(1000 * (1 - d * 1.6)));
      total += pts; shot++; $('#tt').textContent = total; vib(pts > 800 ? [30, 40, 30] : 30);
      $('#tg').textContent = pts >= 950 ? `🎯 정중앙! +${pts}` : pts > 0 ? `+${pts}점` : '빗나갔어요! 0점';
      ctx.send(total, shot >= 5);
      if (shot < 5) setTimeout(() => { if (ctx.ended()) return; $('#sh').textContent = shot + 1; $('#tg').textContent = '다음 화살!'; t0 = performance.now() - rnd(0, 900); moving = true; }, 1100);
      else setTimeout(() => { $('#tg').textContent = '끝! 큰 화면을 봐 주세요'; }, 1100);
    });
    step();
    return { destroy() { cancelAnimationFrame(raf); } };
  },

  // 🃏 짝 찾기 — 그림 중 똑같은 두 개 찾기
  pair(root, ctx) {
    const POOL = [...'🍎🍌🍇🍓🍒🍑🍍🥝🥕🌽🍄🌻🌷🌵🐶🐱🐰🦊🐻🐼🐸🐵🐔🐧🐢🐙🦋🐝⚽🏀🎸🚗🚲⛵🎁🔔'];
    let total = ctx.me().score || 0, lock = false, pick = null, dup = '';
    const EM = POOL;
    root.innerHTML = `<div class="g-num"><div class="num-head">찾은 판 <b id="tt">${total}</b></div><div class="pair-grid" id="pg"></div></div>`;
    const pg = $('#pg');
    function gen() {
      const n = total < 3 ? 3 : total < 7 ? 4 : 5;
      const pool = shuffle([...EM]).slice(0, n * n - 1);
      dup = pool[0];
      const cells = shuffle([...pool, dup]);
      pick = null;
      pg.style.gridTemplateColumns = `repeat(${n}, 1fr)`;
      pg.innerHTML = cells.map((c, i) => `<button class="pc" data-i="${i}" data-e="${c}">${c}</button>`).join('');
    }
    pg.addEventListener('pointerdown', (e) => {
      const b = e.target.closest('.pc');
      if (!b || lock || ctx.ended()) return;
      e.preventDefault();
      if (pick === b) { b.classList.remove('sel'); pick = null; return; }
      if (!pick) { pick = b; b.classList.add('sel'); vib(10); return; }
      if (pick.dataset.e === b.dataset.e) {
        b.classList.add('sel'); total++; $('#tt').textContent = total; ctx.send(total); vib(25);
        lock = true; setTimeout(() => { lock = false; gen(); }, 250);
      } else {
        lock = true; pick.classList.add('bad'); b.classList.add('bad'); pg.classList.add('shake'); vib(150);
        const a = pick; pick = null;
        setTimeout(() => { lock = false; a.classList.remove('bad', 'sel'); b.classList.remove('bad'); pg.classList.remove('shake'); }, 700);
      }
    });
    gen();
    const iv = setInterval(() => ctx.send(total), 500);
    return { destroy() { clearInterval(iv); } };
  },

  // 🐑 양 세기 — 잠깐 보인 양의 수 맞히기
  count(root, ctx) {
    let total = ctx.me().score || 0, ans = 0, mode = 'wait';
    const timers = [];
    const later = (fn, ms) => timers.push(setTimeout(fn, ms));
    root.innerHTML = `<div class="g-pick"><div class="ph">맞힌 개수 <b id="tt">${total}</b> · <span id="cm">잘 보세요!</span></div>
      <div class="field" id="fd"></div><div class="choices" id="ch"></div></div>`;
    const fd = $('#fd'), ch = $('#ch'), cm = $('#cm');
    function round() {
      if (ctx.ended()) return;
      ans = rnd(3, Math.min(14, 6 + total));
      const others = rnd(total < 2 ? 0 : 2, Math.min(8, 2 + total));
      const slots = shuffle(Array.from({ length: 30 }, (_, i) => i)).slice(0, ans + others);
      const OTH = ['🐐', '🐄', '🐖', '🐕'];
      fd.innerHTML = slots.map((s, k) => {
        const x = (s % 5) * 20 + rnd(2, 8), y = Math.floor(s / 5) * 16.6 + rnd(1, 5);
        return `<span class="an" style="left:${x}%;top:${y}%">${k < ans ? '🐑' : OTH[rnd(0, 3)]}</span>`;
      }).join('');
      ch.innerHTML = ''; mode = 'show'; cm.textContent = '잘 보세요!';
      later(() => {
        fd.innerHTML = '<div class="q">🐑 몇 마리?</div>'; mode = 'pick'; cm.textContent = '골라 주세요';
        const set = new Set([ans]);
        while (set.size < 4) { const d = ans + rnd(-3, 3); if (d > 0) set.add(d); }
        ch.innerHTML = [...set].sort((a, b) => a - b).map((v) => `<button class="choice" data-v="${v}">${v}</button>`).join('');
      }, Math.max(900, 1700 - total * 60));
    }
    ch.addEventListener('pointerdown', (e) => {
      const b = e.target.closest('.choice');
      if (!b || mode !== 'pick' || ctx.ended()) return;
      e.preventDefault();
      mode = 'wait';
      if (Number(b.dataset.v) === ans) { total++; $('#tt').textContent = total; ctx.send(total); vib(25); cm.textContent = '정답! 🎉'; later(round, 600); }
      else { b.classList.add('miss'); vib(150); cm.textContent = `${ans}마리였어요`; later(round, 1300); }
    });
    round();
    return { destroy() { timers.forEach(clearTimeout); } };
  },

  // 🐹 두더지 잡기 — 올라온 두더지 누르기, 토끼는 누르면 멈춤
  mole(root, ctx) {
    let n = ctx.me().score || 0, frozen = false, spT = null, tok = 0;
    root.innerHTML = `<div class="g-pick"><div class="ph">잡은 두더지 <b id="tt">${n}</b></div>
      <div class="muted tip" id="mm">🐰 토끼는 누르지 마세요</div>
      <div class="holes" id="hl">${Array.from({ length: 9 }, (_, i) => `<button class="hole" data-i="${i}"><span class="mo"></span></button>`).join('')}</div></div>`;
    const hl = $('#hl'), holes = [...hl.querySelectorAll('.hole')];
    function spawn() {
      if (ctx.ended()) return;
      const free = holes.filter((h) => !h.classList.contains('up'));
      if (free.length) {
        const h = free[rnd(0, free.length - 1)];
        const bunny = n >= 3 && Math.random() < 0.22;
        const my = String(++tok);
        h.dataset.k = bunny ? 'b' : 'm'; h.dataset.tok = my;
        h.firstChild.textContent = bunny ? '🐰' : '🐹';
        h.classList.remove('hit'); h.classList.add('up');
        setTimeout(() => { if (h.dataset.tok === my) h.classList.remove('up'); }, Math.max(600, 1150 - n * 15));
      }
      spT = setTimeout(spawn, Math.max(330, 700 - n * 10));
    }
    hl.addEventListener('pointerdown', (e) => {
      const h = e.target.closest('.hole');
      if (!h || frozen || ctx.ended() || !h.classList.contains('up') || h.classList.contains('hit')) return;
      e.preventDefault();
      h.classList.add('hit');
      if (h.dataset.k === 'b') {
        frozen = true; vib(200); hl.classList.add('frozen'); $('#mm').textContent = '앗, 토끼예요! 잠깐 멈춤';
        setTimeout(() => { frozen = false; hl.classList.remove('frozen'); $('#mm').textContent = '🐰 토끼는 누르지 마세요'; }, 1200);
      } else { n++; $('#tt').textContent = n; ctx.send(n); vib(15); h.firstChild.textContent = '💫'; }
      const my = h.dataset.tok;
      setTimeout(() => { if (h.dataset.tok === my) h.classList.remove('up'); }, 200);
    });
    spawn();
    const iv = setInterval(() => ctx.send(n), 500);
    return { destroy() { clearTimeout(spT); clearInterval(iv); } };
  },

  // ✊ 가위바위보 — 지시대로 이기기·지기·비기기
  rps(root, ctx) {
    const H = ['✌️', '✊', '🖐️'], NM = ['가위', '바위', '보'];
    const ORD = [['이기세요!', 'win'], ['지세요!', 'lose'], ['비기세요!', 'draw']];
    let total = ctx.me().score || 0, lock = false, want = 0;
    root.innerHTML = `<div class="g-pick"><div class="ph">맞힌 개수 <b id="tt">${total}</b></div>
      <div class="rps-q"><div class="rps-hand" id="rh"></div><div class="rps-ord" id="ro"></div></div>
      <div class="rps-btns" id="rb">${H.map((h, i) => `<button class="choice" data-i="${i}">${h}<small>${NM[i]}</small></button>`).join('')}</div></div>`;
    const rh = $('#rh'), ro = $('#ro');
    function gen() {
      const c = rnd(0, 2), o = total < 2 ? 0 : rnd(0, 2);
      want = o === 0 ? (c + 1) % 3 : o === 1 ? (c + 2) % 3 : c;
      rh.textContent = H[c]; ro.textContent = ORD[o][0]; ro.className = 'rps-ord ' + ORD[o][1];
    }
    $('#rb').addEventListener('pointerdown', (e) => {
      const b = e.target.closest('.choice');
      if (!b || lock || ctx.ended()) return;
      e.preventDefault();
      if (Number(b.dataset.i) === want) { total++; $('#tt').textContent = total; ctx.send(total); vib(15); gen(); }
      else {
        lock = true; b.classList.add('miss'); rh.classList.add('shake'); vib(150);
        setTimeout(() => { lock = false; b.classList.remove('miss'); rh.classList.remove('shake'); gen(); }, 800);
      }
    });
    gen();
    const iv = setInterval(() => ctx.send(total), 500);
    return { destroy() { clearInterval(iv); } };
  },

  // 🎹 건반 따라치기 — 위에 나온 음을 차례로 누르기
  piano(root, ctx) {
    const K = [['도', '#ef4444', 261.63], ['레', '#f59e0b', 293.66], ['미', '#eab308', 329.63], ['솔', '#22c55e', 392], ['라', '#3b82f6', 440]];
    let total = ctx.me().score || 0, lock = false, ac = null;
    const q = [];
    function beep(f, bad) {
      try {
        ac = ac || new (window.AudioContext || window.webkitAudioContext)();
        const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
        o.type = bad ? 'sawtooth' : 'triangle'; o.frequency.value = bad ? 110 : f;
        g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
        o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + 0.36);
      } catch { /* 소리 없음 */ }
    }
    const next = () => { let v; do { v = rnd(0, 4); } while (q.length && v === q[q.length - 1] && Math.random() < 0.6); return v; };
    root.innerHTML = `<div class="g-pick"><div class="ph">친 음 <b id="tt">${total}</b></div>
      <div class="notes" id="nq"></div><div class="muted tip">맨 왼쪽 음부터 차례로!</div>
      <div class="keys" id="ky">${K.map((k, i) => `<button class="key" data-i="${i}" style="--k:${k[1]}">${k[0]}</button>`).join('')}</div></div>`;
    const nq = $('#nq');
    const draw = () => { nq.innerHTML = q.map((v, i) => `<span class="note ${i === 0 ? 'now' : ''}" style="--k:${K[v][1]}">${K[v][0]}</span>`).join(''); };
    while (q.length < 5) q.push(next());
    draw();
    $('#ky').addEventListener('pointerdown', (e) => {
      const b = e.target.closest('.key');
      if (!b || lock || ctx.ended()) return;
      e.preventDefault();
      const i = Number(b.dataset.i);
      if (i === q[0]) {
        beep(K[i][2]); total++; $('#tt').textContent = total; ctx.send(total);
        q.shift(); q.push(next()); draw();
        b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
      } else {
        beep(0, true); lock = true; b.classList.add('miss'); nq.classList.add('shake'); vib(150);
        setTimeout(() => { lock = false; b.classList.remove('miss'); nq.classList.remove('shake'); }, 600);
      }
    });
    const iv = setInterval(() => ctx.send(total), 500);
    return { destroy() { clearInterval(iv); try { ac && ac.close(); } catch { /* 이미 닫힘 */ } } };
  },

  // 🪔 등불 지키기 — 꾹 눌러 기름을 부어 초록 칸 안에 맞추기
  lamp(root, ctx) {
    let pts = ctx.me().score || 0, lvl = 35, hold = false, t = 0, raf = 0, last = performance.now();
    root.innerHTML = `<div class="g-pick"><div class="ph">점수 <b id="tt">${pts}</b>점</div>
      <div class="lamp-wrap"><div class="lamp-bar"><div class="lamp-zone" id="lz"></div><div class="lamp-oil" id="lo"></div></div><div class="lamp-fire" id="lf">🪔</div></div>
      <div class="tmsg" id="lm">기름이 <b>초록 칸</b> 안에 있게 하세요</div>
      <button class="tap-btn sm" id="pour">꾹 눌러 붓기</button></div>`;
    const lz = $('#lz'), lo = $('#lo'), lf = $('#lf'), lm = $('#lm'), pour = $('#pour');
    let wasIn = null;
    pour.addEventListener('pointerdown', (e) => { e.preventDefault(); hold = true; pour.classList.add('held'); try { pour.setPointerCapture(e.pointerId); } catch { /* 무시 */ } });
    const up = () => { hold = false; pour.classList.remove('held'); };
    pour.addEventListener('pointerup', up); pour.addEventListener('pointercancel', up); pour.addEventListener('lostpointercapture', up);
    let acc = pts / 10;
    function step() {
      raf = requestAnimationFrame(step);
      const nowT = performance.now(), dt = Math.min(0.05, (nowT - last) / 1000); last = nowT;
      if (ctx.ended()) return;
      lvl = Math.max(0, Math.min(100, lvl + (hold ? 58 : -36) * dt));
      t += dt;
      const w = Math.max(14, 26 - acc * 0.5);
      const c = 50 + 26 * Math.sin(t * 0.9) + 8 * Math.sin(t * 2.3);
      const lo_ = Math.max(2, c - w / 2), hi = Math.min(98, c + w / 2);
      const inside = lvl >= lo_ && lvl <= hi;
      if (inside) { acc += dt; pts = Math.floor(acc * 10); }
      lz.style.bottom = lo_ + '%'; lz.style.height = (hi - lo_) + '%';
      lo.style.height = lvl + '%';
      if (inside !== wasIn) {
        wasIn = inside;
        lf.classList.toggle('dim', !inside);
        lm.innerHTML = inside ? '🔥 좋아요! 불이 밝아요' : (lvl < lo_ ? '기름이 모자라요 — <b>꾹</b> 누르세요' : '너무 많아요 — 손을 떼세요');
      }
      $('#tt').textContent = pts;
    }
    step();
    const iv = setInterval(() => ctx.send(pts), 300);
    return { destroy() { cancelAnimationFrame(raf); clearInterval(iv); } };
  },

  // 🧱 성벽 쌓기 — 움직이는 돌을 아래 돌 위에 딱 맞춰 내려놓기
  stack(root, ctx) {
    let total = ctx.me().score || 0, lock = false, lv = [], w = 60, x = 0, dir = 1, raf = 0, last = performance.now(), mv = null;
    root.innerHTML = `<div class="g-pick"><div class="ph">쌓은 돌 <b id="tt">${total}</b> · <span id="sm">성벽을 높이!</span></div>
      <div class="wall" id="wl"></div><button class="tap-btn sm" id="drop">내려놓기!</button></div>`;
    const wl = $('#wl'), sm = $('#sm');
    function draw() {
      const top = Math.max(0, lv.length - 7);
      let h = '';
      lv.slice(top).forEach((b, i) => { h += `<div class="stone ${top + i === 0 ? 'base' : ''}" style="left:${b.x}%;width:${b.w}%;bottom:${i * 11}%"></div>`; });
      h += `<div class="stone mv" id="mv" style="left:${x}%;width:${w}%;bottom:${(lv.length - top) * 11}%"></div>`;
      wl.innerHTML = h; mv = $('#mv');
    }
    function reset() { lv = [{ x: 20, w: 60 }]; w = 60; x = 0; dir = 1; draw(); }
    function step() {
      raf = requestAnimationFrame(step);
      const nowT = performance.now(), dt = Math.min(0.05, (nowT - last) / 1000); last = nowT;
      if (lock || ctx.ended() || !mv) return;
      const sp = Math.min(115, 45 + lv.length * 5);
      x += dir * sp * dt;
      if (x <= 0) { x = 0; dir = 1; } else if (x >= 100 - w) { x = 100 - w; dir = -1; }
      mv.style.left = x + '%';
    }
    function drop(e) {
      e.preventDefault();
      if (lock || ctx.ended()) return;
      const tp = lv[lv.length - 1];
      let a = Math.max(x, tp.x);
      let ov = Math.min(x + w, tp.x + tp.w) - a;
      if (ov < 3) {
        lock = true; vib([80, 60, 120]); wl.classList.add('shake'); sm.textContent = '와르르! 다시 쌓아요';
        setTimeout(() => { wl.classList.remove('shake'); sm.textContent = '성벽을 높이!'; reset(); lock = false; }, 1000);
        return;
      }
      if (Math.abs(x - tp.x) < 1.5) { a = tp.x; ov = tp.w; sm.textContent = '✨ 딱 맞았어요!'; vib([20, 30, 20]); }
      else { sm.textContent = '성벽을 높이!'; vib(20); }
      lv.push({ x: a, w: ov }); w = ov; total++; $('#tt').textContent = total; ctx.send(total);
      if (Math.random() < 0.5) { x = 0; dir = 1; } else { x = 100 - w; dir = -1; }
      draw();
    }
    $('#drop').addEventListener('pointerdown', drop);
    wl.addEventListener('pointerdown', drop);
    reset(); step();
    const iv = setInterval(() => ctx.send(total), 500);
    return { destroy() { cancelAnimationFrame(raf); clearInterval(iv); } };
  },

  // ✂️ 전선 끊기 — 지시대로 선을 끊어 시한폭탄 멈추기
  wire(root, ctx) {
    const C = [['빨간', '#ef4444'], ['파란', '#3b82f6'], ['노란', '#eab308'], ['초록', '#22c55e'], ['흰', '#e5e7eb']];
    let total = ctx.me().score || 0, lock = false, need = new Set();
    root.innerHTML = `<div class="g-pick"><div class="ph">멈춘 폭탄 <b id="tt">${total}</b></div>
      <div class="w-ord" id="wo"></div><div class="wires" id="wr"></div><div class="muted tip" id="wt">선을 눌러 끊어요</div></div>`;
    const wo = $('#wo'), wr = $('#wr'), wt = $('#wt');
    function gen() {
      const k = total < 4 ? 4 : 5;
      const cols = shuffle([0, 1, 2, 3, 4]).slice(0, k);
      const pick = cols[rnd(0, k - 1)];
      const except = total >= 3 && Math.random() < 0.45;
      need = new Set(except ? cols.filter((c) => c !== pick) : [pick]);
      const ink = total >= 5 && Math.random() < 0.5 ? C[(pick + rnd(1, 4)) % 5][1] : C[pick][1];
      wo.innerHTML = except ? `<b style="color:${ink}">${C[pick][0]} 선</b>만 남기고 <b>모두</b> 끊으세요` : `<b style="color:${ink}">${C[pick][0]} 선</b>을 끊으세요`;
      wr.innerHTML = cols.map((c) => `<button class="wire" data-c="${c}" style="--w:${C[c][1]}"><span></span></button>`).join('');
      wt.textContent = '선을 눌러 끊어요';
    }
    wr.addEventListener('pointerdown', (e) => {
      const b = e.target.closest('.wire');
      if (!b || lock || ctx.ended() || b.classList.contains('cut')) return;
      e.preventDefault();
      const c = Number(b.dataset.c);
      b.classList.add('cut');
      if (need.has(c)) {
        need.delete(c); vib(15);
        if (!need.size) { total++; $('#tt').textContent = total; ctx.send(total); wt.textContent = '✅ 폭탄이 멈췄어요!'; lock = true; setTimeout(() => { lock = false; gen(); }, 450); }
      } else {
        lock = true; vib([100, 50, 200]); wr.classList.add('shake'); wt.textContent = '💥 펑! 잘못 끊었어요';
        setTimeout(() => { lock = false; wr.classList.remove('shake'); gen(); }, 1200);
      }
    });
    gen();
    const iv = setInterval(() => ctx.send(total), 500);
    return { destroy() { clearInterval(iv); } };
  },

  // ☄️ 운석 피하기 — 좌우로 움직여 떨어지는 운석 피하기
  dodge(root, ctx) {
    let n = ctx.me().score || 0, lane = 1, frozen = false, raf = 0, last = performance.now(), spawnAcc = 0;
    let rocks = [];
    root.innerHTML = `<div class="g-fill"><div class="ph">피한 운석 <b id="tt">${n}</b> · <span id="dm">좌우로 피하세요!</span></div>
      <div class="space" id="sp"><div class="ship" id="sh">🚀</div></div>
      <div class="lr"><button class="choice" id="gl">◀</button><button class="choice" id="gr">▶</button></div></div>`;
    const sp = $('#sp'), sh = $('#sh'), dm = $('#dm');
    const placeShip = () => { sh.style.left = (lane * 33.33 + 16.66) + '%'; };
    const move = (d) => { if (frozen || ctx.ended()) return; lane = Math.max(0, Math.min(2, lane + d)); placeShip(); };
    $('#gl').addEventListener('pointerdown', (e) => { e.preventDefault(); move(-1); });
    $('#gr').addEventListener('pointerdown', (e) => { e.preventDefault(); move(1); });
    sp.addEventListener('pointerdown', (e) => { e.preventDefault(); const r = sp.getBoundingClientRect(); move(e.clientX < r.left + r.width / 2 ? -1 : 1); });
    function add(l) {
      const el = document.createElement('div'); el.className = 'rock'; el.textContent = '☄️';
      el.style.left = (l * 33.33 + 16.66) + '%'; sp.appendChild(el);
      rocks.push({ l, y: -8, el });
    }
    function step() {
      raf = requestAnimationFrame(step);
      const nowT = performance.now(), dt = Math.min(0.05, (nowT - last) / 1000); last = nowT;
      if (frozen || ctx.ended()) return;
      const speed = Math.min(105, 52 + n * 1.5);
      spawnAcc += dt * 1000;
      if (spawnAcc >= Math.max(420, 820 - n * 14)) {
        spawnAcc = 0;
        const a = rnd(0, 2); add(a);
        if (n >= 8 && Math.random() < 0.35) add((a + rnd(1, 2)) % 3);
      }
      for (const r of rocks) {
        r.y += speed * dt; r.el.style.top = r.y + '%';
        if (!r.hit && r.l === lane && r.y > 74 && r.y < 90) {
          r.hit = true; frozen = true; sh.textContent = '💥'; vib([100, 50, 150]); dm.textContent = '쾅! 잠깐 멈춤';
          setTimeout(() => { rocks.forEach((x) => x.el.remove()); rocks = []; sh.textContent = '🚀'; dm.textContent = '좌우로 피하세요!'; frozen = false; last = performance.now(); }, 1000);
          return;
        }
      }
      const gone = rocks.filter((r) => r.y > 100);
      if (gone.length) {
        gone.forEach((r) => r.el.remove());
        rocks = rocks.filter((r) => r.y <= 100);
        n += gone.length; $('#tt').textContent = n; ctx.send(n);
      }
    }
    placeShip(); step();
    const iv = setInterval(() => ctx.send(n), 500);
    return { destroy() { cancelAnimationFrame(raf); clearInterval(iv); } };
  },

  // 📜 구약 신약 — 나온 책이 구약인지 신약인지 고르기
  otnt(root, ctx) {
    let total = ctx.me().score || 0, lock = false, book = 0;
    root.innerHTML = `<div class="g-pick"><div class="ph">맞힌 개수 <b id="tt">${total}</b></div>
      <div class="ot-book" id="ob"></div><div class="muted tip" id="ot">&nbsp;</div>
      <div class="choices" id="oc"><button class="choice ot" data-v="0">구약</button><button class="choice nt" data-v="1">신약</button></div></div>`;
    const ob = $('#ob');
    const gen = () => { let b; do { b = rnd(0, 65); } while (b === book); book = b; ob.textContent = BIBLE[book]; };
    $('#oc').addEventListener('pointerdown', (e) => {
      const b = e.target.closest('.choice');
      if (!b || lock || ctx.ended()) return;
      e.preventDefault();
      const ans = book < 39 ? 0 : 1;
      if (Number(b.dataset.v) === ans) { total++; $('#tt').textContent = total; ctx.send(total); vib(15); $('#ot').innerHTML = '&nbsp;'; gen(); }
      else {
        lock = true; b.classList.add('miss'); vib(150);
        $('#ot').textContent = `${BIBLE[book]} → ${ans ? '신약' : '구약'}`;
        setTimeout(() => { lock = false; b.classList.remove('miss'); gen(); }, 1000);
      }
    });
    gen();
    const iv = setInterval(() => ctx.send(total), 500);
    return { destroy() { clearInterval(iv); } };
  },

  // ✖️ 구구단 — 답을 숫자판으로 입력
  gugudan(root, ctx) {
    let total = ctx.me().score || 0, lock = false, ans = 0, typed = '';
    root.innerHTML = `<div class="g-pick"><div class="ph">맞힌 개수 <b id="tt">${total}</b></div>
      <div class="gu-q"><span id="gq"></span> = <span class="gu-a" id="ga"></span></div>
      <div class="muted tip" id="gt">&nbsp;</div>
      <div class="keypad" id="kp">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, '⌫'].map((k) => k === '' ? '<span></span>' : `<button class="kk" data-k="${k}">${k}</button>`).join('')}</div></div>`;
    const ga = $('#ga');
    function gen() {
      const a = rnd(2, total < 4 ? 5 : 9), b = rnd(2, 9);
      ans = a * b; typed = ''; $('#gq').textContent = `${a} × ${b}`; ga.textContent = '?'; ga.className = 'gu-a';
    }
    $('#kp').addEventListener('pointerdown', (e) => {
      const b = e.target.closest('.kk');
      if (!b || lock || ctx.ended()) return;
      e.preventDefault();
      const k = b.dataset.k;
      if (k === '⌫') { typed = typed.slice(0, -1); ga.textContent = typed || '?'; return; }
      typed += k; ga.textContent = typed; vib(8);
      if (typed.length < String(ans).length) return;
      if (Number(typed) === ans) {
        total++; $('#tt').textContent = total; ctx.send(total); ga.className = 'gu-a ok'; $('#gt').innerHTML = '&nbsp;';
        lock = true; setTimeout(() => { lock = false; gen(); }, 250);
      } else {
        lock = true; ga.className = 'gu-a bad'; vib(150); $('#gt').textContent = `정답은 ${ans}`;
        setTimeout(() => { lock = false; $('#gt').innerHTML = '&nbsp;'; gen(); }, 1000);
      }
    });
    gen();
    const iv = setInterval(() => ctx.send(total), 500);
    return { destroy() { clearInterval(iv); } };
  },

  // 🧽 창문 닦기 — 화면을 좌우로 문질러 닦기
  rub(root, ctx) {
    let n = ctx.me().score || 0, ext = null, dir = 0, panes = 0;
    const PER = 20;
    root.innerHTML = `<div class="g-fill"><div class="ph">문지른 횟수 <b id="tt">${n}</b> · 닦은 창문 <b id="pn">0</b></div>
      <div class="pane" id="pa"><div class="dirt" id="dt"></div><div class="sponge" id="sg">🧽</div><div class="pane-msg" id="pm">좌우로 문지르세요!</div></div></div>`;
    const pa = $('#pa'), dt = $('#dt'), sg = $('#sg'), pm = $('#pm');
    let inPane = n % PER;
    const paint = () => { dt.style.opacity = String(Math.max(0, 1 - inPane / PER)); };
    function stroke() {
      if (ctx.ended()) return;
      n++; inPane++; $('#tt').textContent = n; vib(6);
      if (inPane >= PER) {
        inPane = 0; panes++; $('#pn').textContent = panes; pm.textContent = '✨ 반짝반짝! 다음 창문'; vib([20, 30, 20]);
        setTimeout(() => { pm.textContent = '계속 문지르세요!'; }, 700);
      }
      paint();
    }
    pa.addEventListener('pointerdown', (e) => { e.preventDefault(); ext = e.clientX; dir = 0; try { pa.setPointerCapture(e.pointerId); } catch { /* 무시 */ } });
    pa.addEventListener('pointermove', (e) => {
      if (ext == null) return;
      const r = pa.getBoundingClientRect();
      sg.style.left = (e.clientX - r.left) + 'px'; sg.style.top = (e.clientY - r.top) + 'px';
      const X = e.clientX;
      if (dir === 0) { if (X - ext > 30) { dir = 1; ext = X; } else if (X - ext < -30) { dir = -1; ext = X; } return; }
      if (dir === 1) { if (X > ext) ext = X; else if (X < ext - 30) { stroke(); dir = -1; ext = X; } }
      else { if (X < ext) ext = X; else if (X > ext + 30) { stroke(); dir = 1; ext = X; } }
    });
    const end = () => { ext = null; };
    pa.addEventListener('pointerup', end); pa.addEventListener('pointercancel', end);
    paint();
    const iv = setInterval(() => ctx.send(n), 300);
    return { destroy() { clearInterval(iv); } };
  },

  // 🏃 100m 달리기 — 왼발·오른발 번갈아 누르기 (큰 화면에서 팀이 달린다)
  run(root, ctx) {
    const GOAL = GAMES.run.race;
    if (ctx.me().done) { root.innerHTML = `<div class="center"><div class="ii">🏁</div><h2>완주!</h2><p class="muted">큰 화면에서 우리 팀을 응원해 주세요</p></div>`; return {}; }
    let d = Math.min(ctx.me().score || 0, GOAL - 1), next = 0, stun = false, fin = false;
    root.innerHTML = `<div class="g-pick">
      <div class="ph"><b id="dd">${Math.floor(d)}</b> / ${GOAL}m · <span id="rm">번갈아 누르세요!</span></div>
      <div class="o-track"><div class="o-fin">🏁</div><div class="o-man run" id="om">🏃</div></div>
      <div class="feet" id="ft"><button class="foot" data-f="0">👣<small>왼발</small></button><button class="foot r" data-f="1">👣<small>오른발</small></button></div></div>`;
    const om = $('#om'), rm = $('#rm'), feet = [...root.querySelectorAll('.foot')];
    const paint = () => { om.style.left = (d / GOAL * 86) + '%'; $('#dd').textContent = Math.floor(d); feet.forEach((f, i) => f.classList.toggle('next', i === next)); };
    $('#ft').addEventListener('pointerdown', (e) => {
      const b = e.target.closest('.foot');
      if (!b || stun || fin || ctx.ended()) return;
      e.preventDefault();
      if (Number(b.dataset.f) === next) {
        d += 1.25; next ^= 1; vib(8);
        if (d >= GOAL) {
          fin = true; d = GOAL;
          const bonus = Math.max(0, Math.floor(ctx.left()));
          ctx.send(GOAL + bonus, true); paint();
          rm.textContent = `🏁 완주! ${bonus}초 남기고`; vib([40, 60, 40]);
          return;
        }
        rm.textContent = '번갈아 누르세요!';
      } else {
        stun = true; vib(150); b.classList.add('miss'); rm.textContent = '앗, 비틀!';
        setTimeout(() => { stun = false; b.classList.remove('miss'); rm.textContent = '번갈아 누르세요!'; }, 500);
      }
      paint();
    });
    paint();
    const iv = setInterval(() => { if (!fin) ctx.send(Math.floor(d)); }, 300);
    return { destroy() { clearInterval(iv); } };
  },

  // 🏊 50m 수영 — 힘 막대가 초록일 때 저으면 쭉쭉
  swim(root, ctx) {
    const GOAL = GAMES.swim.race;
    if (ctx.me().done) { root.innerHTML = `<div class="center"><div class="ii">🏁</div><h2>완주!</h2><p class="muted">큰 화면에서 우리 팀을 응원해 주세요</p></div>`; return {}; }
    let d = Math.min(ctx.me().score || 0, GOAL - 1), cool = false, fin = false, raf = 0, p = 0, t0 = performance.now();
    const CHARGE = 700; // 힘이 다 차는 시간(ms) · 넘기면 처음부터 다시
    root.innerHTML = `<div class="g-pick">
      <div class="ph"><b id="dd">${Math.floor(d)}</b> / ${GOAL}m · <span id="rm">초록일 때 저어요!</span></div>
      <div class="o-track pool"><div class="o-fin">🏁</div><div class="o-man swim" id="om">🏊</div></div>
      <div class="pow"><div class="pow-zone"></div><div class="pow-fill" id="pf"></div></div>
      <button class="tap-btn sm" id="sw">젓기!</button></div>`;
    const om = $('#om'), rm = $('#rm'), pf = $('#pf'), sw = $('#sw');
    const paint = () => { om.style.left = (d / GOAL * 86) + '%'; $('#dd').textContent = Math.floor(d); };
    function step() {
      raf = requestAnimationFrame(step);
      p = (performance.now() - t0) / CHARGE;
      if (p > 1) { p = 0; t0 = performance.now(); if (!fin && !ctx.ended()) rm.textContent = '늦었어요! 다시 모아요'; }
      pf.style.width = (p * 100) + '%';
      pf.classList.toggle('hot', p >= 0.75);
    }
    sw.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (cool || fin || ctx.ended()) return;
      const gain = 0.4 + 2.8 * p * p;
      d += gain; cool = true; sw.classList.add('held');
      rm.textContent = p >= 0.75 ? '💦 쭉!' : p >= 0.45 ? '좋아요' : '살짝…';
      t0 = performance.now();
      vib(p >= 0.75 ? 25 : 8);
      setTimeout(() => { cool = false; sw.classList.remove('held'); }, 250);
      if (d >= GOAL) {
        fin = true; d = GOAL;
        const bonus = Math.max(0, Math.floor(ctx.left()));
        ctx.send(GOAL + bonus, true); rm.textContent = `🏁 완주! ${bonus}초 남기고`; vib([40, 60, 40]);
      }
      paint();
    });
    paint(); step();
    const iv = setInterval(() => { if (!fin) ctx.send(Math.floor(d)); }, 300);
    return { destroy() { cancelAnimationFrame(raf); clearInterval(iv); } };
  },

  // 🏹 양궁 — 흔들리는 조준점을 과녁 가운데에서 쏘기 (5발)
  archery(root, ctx) {
    if (ctx.me().done) { root.innerHTML = `<div class="center"><h2>끝!</h2><p>합계 <b>${ctx.me().score}점</b></p><p class="muted">큰 화면을 봐 주세요</p></div>`; return {}; }
    let shot = 0, total = ctx.me().score || 0, aiming = true, raf = 0, x = 0, y = 0;
    const t0 = performance.now(), ph1 = Math.random() * 6, ph2 = Math.random() * 6;
    const RINGS = ['#f8fafc', '#f8fafc', '#111827', '#111827', '#2563eb', '#2563eb', '#dc2626', '#dc2626', '#facc15', '#facc15'];
    root.innerHTML = `<div class="g-pick">
      <div class="ph">합계 <b id="tt">${total}</b>점 · <span id="sh">1</span>/5발</div>
      <div class="tgt" id="tg">${RINGS.map((c, i) => `<div class="ring" style="--s:${100 - i * 10}%;background:${c}"></div>`).join('')}<div class="aim" id="am"></div></div>
      <div class="tmsg" id="msg">조준점이 가운데 올 때 쏘세요!</div>
      <button class="tap-btn sm" id="fire">쏘기!</button></div>`;
    const am = $('#am'), tg = $('#tg'), msg = $('#msg');
    function step() {
      raf = requestAnimationFrame(step);
      if (!aiming) return;
      const t = (performance.now() - t0) / 1000, a = 0.55 + shot * 0.07;
      x = a * (0.65 * Math.sin(t * 1.3 + ph1) + 0.35 * Math.sin(t * 3.1 + ph2));
      y = a * (0.65 * Math.cos(t * 1.1 + ph2) + 0.35 * Math.sin(t * 2.7 + ph1));
      am.style.left = (50 + x * 50) + '%'; am.style.top = (50 + y * 50) + '%';
    }
    $('#fire').addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (!aiming || ctx.ended()) return;
      aiming = false;
      const r = Math.hypot(x, y);
      const pts = r >= 1 ? 0 : 10 - Math.floor(r * 10);
      total += pts; shot++;
      const hit = document.createElement('div'); hit.className = 'hit'; hit.style.left = am.style.left; hit.style.top = am.style.top; tg.appendChild(hit);
      $('#tt').textContent = total; vib(pts >= 9 ? [30, 40, 30] : 30);
      msg.textContent = pts === 10 ? '🎯 10점 명중!' : pts > 0 ? `${pts}점` : '과녁 밖! 0점';
      ctx.send(total, shot >= 5);
      if (shot < 5) setTimeout(() => { if (ctx.ended()) return; $('#sh').textContent = shot + 1; msg.textContent = '다음 화살!'; aiming = true; }, 1000);
      else setTimeout(() => { msg.textContent = '끝! 큰 화면을 봐 주세요'; }, 1000);
    });
    step();
    return { destroy() { cancelAnimationFrame(raf); } };
  },

  // ===== 올림픽 필드·역도 종목 (멀리뛰기·창·해머 5번 시도 · 최고 기록) =====
  // 🦘 멀리뛰기 — 번갈아 눌러 속도를 올리고, 발 구름판 앞에서 점프 → 각도 맞추기
  longjump(root, ctx) {
    if (ctx.me().done) { root.innerHTML = olyDone(`${(ctx.me().score || 0).toFixed(2)}m`); return {}; }
    const W = 320, H = 150, BOARD = 236, PX = 8.5;   // PX: 1m 당 픽셀 (모래판)
    let tryN = 0, best = ctx.me().score || 0, mode = 'run', x = 16, v = 0, next = 0, stun = 0, ang = 45, t0 = 0, loss = 0, fly = null, raf = 0, last = performance.now();
    root.innerHTML = `<div class="g-pick">
      <div class="ph">최고 <b id="bb">${best.toFixed(2)}</b>m · <span id="tn">1</span>/5번째</div>
      <canvas class="oly-cv" id="cv" width="${W}" height="${H}"></canvas>
      <div class="tmsg" id="msg">왼발·오른발 번갈아 눌러 달려요!</div>
      <div class="feet sm" id="ft"><button class="foot" data-f="0">👣<small>왼발</small></button><button class="foot r" data-f="1">👣<small>오른발</small></button></div>
      <button class="tap-btn sm" id="jp">점프!</button></div>`;
    const cv = $('#cv'), g = cv.getContext('2d'), msg = $('#msg'), feet = [...root.querySelectorAll('.foot')];
    const reset = () => { mode = 'run'; x = 16; v = 0; next = 0; fly = null; msg.textContent = '왼발·오른발 번갈아 눌러 달려요!'; $('#tn').textContent = tryN + 1; };
    function finish(d, text) {
      tryN++; mode = 'show';
      if (d > best) { best = d; $('#bb').textContent = best.toFixed(2); }
      msg.textContent = text; vib(d > 0 ? [30, 40, 30] : 150);
      ctx.send(best, tryN >= 5);
      setTimeout(() => { if (ctx.ended()) return; if (tryN < 5) reset(); else msg.textContent = '끝! 큰 화면을 봐 주세요'; }, 1300);
    }
    $('#ft').addEventListener('pointerdown', (e) => {
      const b = e.target.closest('.foot'); if (!b || mode !== 'run' || stun > 0 || ctx.ended()) return;
      e.preventDefault();
      if (Number(b.dataset.f) === next) { v = Math.min(10, v + 0.85); next ^= 1; vib(6); }
      else { v = Math.max(0, v - 2); stun = 300; b.classList.add('miss'); vib(120); setTimeout(() => b.classList.remove('miss'), 300); }
    });
    $('#jp').addEventListener('pointerdown', (e) => {
      e.preventDefault(); if (ctx.ended()) return;
      if (mode === 'run' && x > 40) { mode = 'angle'; loss = Math.max(0, (BOARD - x) / PX); t0 = performance.now(); msg.textContent = '각도가 45° 근처일 때 한 번 더!'; vib(15); }
      else if (mode === 'angle') jump();
    });
    function jump() {
      const th = ang * Math.PI / 180;
      const d = Math.max(0, 8.95 * Math.pow(v / 10, 1.5) * Math.sin(2 * th) - loss);
      mode = 'fly'; fly = { from: x, to: BOARD + d * PX, k: 0, d };
    }
    function step() {
      raf = requestAnimationFrame(step);
      const t = performance.now(), dt = Math.min(0.05, (t - last) / 1000); last = t;
      if (ctx.ended()) return;
      stun = Math.max(0, stun - dt * 1000);
      if (mode === 'run' || mode === 'angle') { v *= Math.pow(0.55, dt); x += v * 7 * dt * (mode === 'angle' ? 0 : 1); }
      if (mode === 'run' && x > BOARD + 3) finish(0, '❌ 파울! 구름판을 넘었어요');
      if (mode === 'angle') { ang = 45 + 25 * Math.sin((t - t0) / 1000 * 2.0 - Math.PI / 2); if (t - t0 > 3000) jump(); }   // 20°~70° 를 천천히 오간다
      if (mode === 'fly') { fly.k = Math.min(1, fly.k + dt * 1.4); if (fly.k >= 1) finish(fly.d, fly.d > 0 ? `🦘 ${fly.d.toFixed(2)}m!` : '0m — 너무 일찍 뛰었어요'); }
      feet.forEach((f, i) => f.classList.toggle('next', mode === 'run' && i === next));
      draw();
    }
    function draw() {
      g.fillStyle = '#7dd3fc'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#b4532a'; g.fillRect(0, 108, BOARD, 24);
      g.fillStyle = '#e9c46a'; g.fillRect(BOARD + 4, 104, W - BOARD, 30);
      g.fillStyle = '#fff'; g.fillRect(BOARD - 2, 106, 4, 28);
      g.fillStyle = 'rgba(0,0,0,.45)'; g.font = '10px sans-serif'; g.textAlign = 'center';
      for (let m = 2; m <= 8; m += 2) { g.fillRect(BOARD + m * PX, 132, 1, 6); g.fillText(m + 'm', BOARD + m * PX, 147); }
      // 속도 막대
      g.fillStyle = 'rgba(15,23,42,.5)'; g.fillRect(10, 10, 120, 12); g.fillStyle = v > 8 ? '#22c55e' : '#facc15'; g.fillRect(10, 10, v * 12, 12);
      g.fillStyle = '#0f172a'; g.textAlign = 'left'; g.font = 'bold 11px sans-serif'; g.fillText('속도', 134, 20);
      let px = x, py = 100;
      if (mode === 'fly' || (mode === 'show' && fly)) { const k = fly.k; px = fly.from + (fly.to - fly.from) * k; py = 100 - Math.sin(k * Math.PI) * 55 * Math.sin(ang * Math.PI / 90); }
      if (mode === 'angle') {
        g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(px, py, 34, -Math.PI / 2, 0); g.stroke();
        const a = ang * Math.PI / 180; g.strokeStyle = Math.abs(ang - 45) < 12 ? '#22c55e' : '#ef4444'; g.lineWidth = 4;
        g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(a) * 40, py - Math.sin(a) * 40); g.stroke();
      }
      g.save(); g.translate(px, py); g.scale(-1, 1); g.font = '30px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'bottom'; g.fillText(mode === 'fly' ? '🤸' : '🏃', 0, 8); g.restore();
      root.dataset.st = JSON.stringify({ mode, x: Math.round(x), v: +v.toFixed(2), ang: Math.round(ang) });
    }
    step();
    return { destroy() { cancelAnimationFrame(raf); } };
  },

  // 🎯 창던지기 — 3초 동안 연타로 힘 모으기 → 각도(35° 근처) 맞춰 던지기 · 바람 변수
  javelin(root, ctx) {
    if (ctx.me().done) { root.innerHTML = olyDone(`${(ctx.me().score || 0).toFixed(1)}m`); return {}; }
    const W = 320, H = 150, SC = 3.1;
    let tryN = 0, best = ctx.me().score || 0, mode = 'ready', p = 0, ang = 35, t0 = 0, wind = 0, fly = null, raf = 0, last = performance.now();
    root.innerHTML = `<div class="g-pick">
      <div class="ph">최고 <b id="bb">${best.toFixed(1)}</b>m · <span id="tn">1</span>/5번째 · <span id="wd"></span></div>
      <canvas class="oly-cv" id="cv" width="${W}" height="${H}"></canvas>
      <div class="pow"><div class="pow-zone"></div><div class="pow-fill" id="pf"></div></div>
      <div class="tmsg" id="msg">버튼을 누르면 달리기 시작!</div>
      <button class="tap-btn sm" id="bt">달려!</button></div>`;
    const cv = $('#cv'), g = cv.getContext('2d'), msg = $('#msg'), bt = $('#bt'), pf = $('#pf');
    const newWind = () => { wind = Math.round((Math.random() * 2 - 1) * 4); $('#wd').textContent = wind ? (wind > 0 ? `바람 ▶ +${wind}m` : `◀ 바람 ${wind}m`) : '바람 없음'; };
    const reset = () => { mode = 'ready'; p = 0; fly = null; bt.textContent = '달려!'; msg.textContent = '버튼을 누르면 달리기 시작! 3초 동안 마구 눌러요'; $('#tn').textContent = tryN + 1; newWind(); };
    function finish(d, text) {
      tryN++; mode = 'show';
      if (d > best) { best = d; $('#bb').textContent = best.toFixed(1); }
      msg.textContent = text; vib(d > 0 ? [30, 40, 30] : 150); ctx.send(best, tryN >= 5);
      setTimeout(() => { if (ctx.ended()) return; if (tryN < 5) reset(); else msg.textContent = '끝! 큰 화면을 봐 주세요'; }, 1300);
    }
    function release() {
      const f = Math.max(0, 1 - Math.pow((ang - 35) / 38, 2));
      const d = Math.max(0, 90 * (p / 100) * f + (f > 0.05 ? wind : 0));
      mode = 'fly'; fly = { k: 0, d };
    }
    bt.addEventListener('pointerdown', (e) => {
      e.preventDefault(); if (ctx.ended()) return;
      bt.classList.remove('pop'); void bt.offsetWidth; bt.classList.add('pop');
      if (mode === 'ready') { mode = 'run'; t0 = performance.now(); msg.textContent = '마구 눌러서 힘을 모아요!'; }
      if (mode === 'run') { p = Math.min(100, p + 6); vib(5); }
      else if (mode === 'angle') release();
    });
    function step() {
      raf = requestAnimationFrame(step);
      const t = performance.now(), dt = Math.min(0.05, (t - last) / 1000); last = t;
      if (ctx.ended()) return;
      if (mode === 'run') { p *= Math.pow(0.5, dt); if (t - t0 > 3000) { mode = 'angle'; t0 = t; bt.textContent = '던져!'; msg.textContent = '각도가 35° 근처일 때 던져요!'; } }
      if (mode === 'angle') { ang = 40 + 35 * Math.sin((t - t0) / 1000 * 3 - Math.PI / 2); if (t - t0 > 2200) release(); }
      if (mode === 'fly') { fly.k = Math.min(1, fly.k + dt * 1.1); if (fly.k >= 1) finish(fly.d, fly.d > 0 ? `🎯 ${fly.d.toFixed(1)}m!` : '0m — 각도가 너무 빗나갔어요'); }
      pf.style.width = p + '%'; pf.classList.toggle('hot', p >= 75);
      draw();
    }
    function draw() {
      g.fillStyle = '#7dd3fc'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#4d9a2a'; g.fillRect(0, 118, W, 32);
      g.fillStyle = 'rgba(255,255,255,.8)'; g.font = '10px sans-serif'; g.textAlign = 'center';
      for (let m = 20; m <= 80; m += 20) { g.fillRect(24 + m * SC, 118, 1, 32); g.fillText(m + 'm', 24 + m * SC, 145); }
      g.font = '30px sans-serif'; g.textBaseline = 'bottom';
      g.save(); g.translate(20, 122); g.scale(-1, 1); g.fillText('🏃', 0, 0); g.restore();
      let jx = 26, jy = 96, a = ang * Math.PI / 180;
      if (mode === 'fly' || (mode === 'show' && fly)) {
        const k = fly.k, L = fly.d * SC; jx = 26 + L * k; jy = 96 - Math.sin(k * Math.PI) * Math.min(80, 15 + L * 0.35) + k * 24;
        a = Math.atan2(Math.cos(k * Math.PI) * 1.2, 1) * (fly.d > 0 ? 1 : 0.3);
      }
      g.strokeStyle = '#78350f'; g.lineWidth = 3; g.beginPath(); g.moveTo(jx - Math.cos(a) * 16, jy + Math.sin(a) * 16); g.lineTo(jx + Math.cos(a) * 16, jy - Math.sin(a) * 16); g.stroke();
      if (mode === 'angle') { g.strokeStyle = Math.abs(ang - 35) < 7 ? '#22c55e' : '#ef4444'; g.lineWidth = 2; g.beginPath(); g.arc(jx, jy, 28, -Math.PI / 2, 0); g.stroke(); g.fillStyle = '#0f172a'; g.font = 'bold 14px sans-serif'; g.textBaseline = 'alphabetic'; g.fillText(Math.round(ang) + '°', jx + 40, jy - 18); }
      root.dataset.st = JSON.stringify({ mode, p: Math.round(p), ang: Math.round(ang), wind });
    }
    newWind(); reset(); step();
    return { destroy() { cancelAnimationFrame(raf); } };
  },

  // 🔨 해머던지기 — 연타로 빙글빙글 빨라지고, 공이 초록 부채꼴에 올 때 놓기 (빠를수록 멀리 · 맞추기는 어려움)
  hammer(root, ctx) {
    if (ctx.me().done) { root.innerHTML = olyDone(`${(ctx.me().score || 0).toFixed(1)}m`); return {}; }
    const W = 300, H = 230, CX = 150, CY = 125, R = 78, SECT = 22 * Math.PI / 180, WMAX = 16;
    let tryN = 0, best = ctx.me().score || 0, mode = 'spin', a = Math.PI / 2, w = 2.5, t0 = performance.now(), fly = null, raf = 0, last = performance.now();
    root.innerHTML = `<div class="g-pick">
      <div class="ph">최고 <b id="bb">${best.toFixed(1)}</b>m · <span id="tn">1</span>/5번째</div>
      <canvas class="oly-cv" id="cv" width="${W}" height="${H}"></canvas>
      <div class="tmsg" id="msg">[돌려!]를 연타해서 빠르게 돌리고, 위쪽 초록에서 [놓아!]</div>
      <div class="oly-two"><button class="tap-btn sm" id="sp">돌려!</button><button class="tap-btn sm alt" id="rl">놓아!</button></div></div>`;
    const cv = $('#cv'), g = cv.getContext('2d'), msg = $('#msg'), sp = $('#sp');
    const reset = () => { mode = 'spin'; a = Math.PI / 2; w = 2.5; t0 = performance.now(); fly = null; $('#tn').textContent = tryN + 1; msg.textContent = '연타로 빠르게! 위쪽 초록에서 놓아요 (6초 안에)'; };
    function finish(d, text) {
      tryN++; mode = 'show';
      if (d > best) { best = d; $('#bb').textContent = best.toFixed(1); }
      msg.textContent = text; vib(d > 0 ? [30, 40, 30] : 150); ctx.send(best, tryN >= 5);
      setTimeout(() => { if (ctx.ended()) return; if (tryN < 5) reset(); else msg.textContent = '끝! 큰 화면을 봐 주세요'; }, 1300);
    }
    const off = () => { let d = ((a - (-Math.PI / 2)) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI; return d; };   // 위쪽에서 얼마나 벗어났나
    function release() {
      if (mode !== 'spin') return;
      const o = Math.abs(off());
      if (o > SECT) { mode = 'fly'; fly = { k: 0, d: 0, foul: true }; return; }
      const d = 82 * Math.pow(w / WMAX, 1.2) * (1 - 0.25 * o / SECT);
      mode = 'fly'; fly = { k: 0, d };
    }
    sp.addEventListener('pointerdown', (e) => { e.preventDefault(); if (mode !== 'spin' || ctx.ended()) return; w = Math.min(WMAX, w + 0.75); vib(5); sp.classList.remove('pop'); void sp.offsetWidth; sp.classList.add('pop'); });
    $('#rl').addEventListener('pointerdown', (e) => { e.preventDefault(); if (!ctx.ended()) release(); });
    function step() {
      raf = requestAnimationFrame(step);
      const t = performance.now(), dt = Math.min(0.05, (t - last) / 1000); last = t;
      if (ctx.ended()) return;
      if (mode === 'spin') { w = Math.max(2.5, w * Math.pow(0.7, dt)); a += w * dt; if (t - t0 > 6000) { msg.textContent = '시간 초과!'; release(); if (mode === 'spin') { mode = 'fly'; fly = { k: 0, d: 0, foul: true }; } } }
      if (mode === 'fly') { fly.k = Math.min(1, fly.k + dt * 1.3); if (fly.k >= 1) finish(fly.d, fly.foul ? '❌ 파울! 초록 부채꼴 밖으로 날아갔어요' : `🔨 ${fly.d.toFixed(1)}m!`); }
      draw();
    }
    function draw() {
      g.fillStyle = '#4d9a2a'; g.fillRect(0, 0, W, H);
      // 던지는 부채꼴 (위쪽)
      g.fillStyle = 'rgba(34,197,94,.55)'; g.beginPath(); g.moveTo(CX, CY); g.arc(CX, CY, 140, -Math.PI / 2 - SECT, -Math.PI / 2 + SECT); g.closePath(); g.fill();
      g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(CX, CY, 22, 0, 7); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1; g.beginPath(); g.arc(CX, CY, R, 0, 7); g.stroke();
      // 속도 막대
      g.fillStyle = 'rgba(15,23,42,.5)'; g.fillRect(10, H - 18, 120, 10); g.fillStyle = w > 12 ? '#ef4444' : '#facc15'; g.fillRect(10, H - 18, (w / WMAX) * 120, 10);
      g.fillStyle = '#fff'; g.font = 'bold 11px sans-serif'; g.textAlign = 'left'; g.fillText('회전 속도', 136, H - 9);
      let bx = CX + Math.cos(a) * R, by = CY + Math.sin(a) * R;
      if (fly) { const k = fly.k; const dir = fly.foul ? a + Math.PI / 2 : -Math.PI / 2 + off() * 0.3; bx += Math.cos(dir) * k * 200; by += Math.sin(dir) * k * 200; }
      else { g.strokeStyle = '#e2e8f0'; g.lineWidth = 2; g.beginPath(); g.moveTo(CX, CY); g.lineTo(bx, by); g.stroke(); }
      g.fillStyle = '#1f2937'; g.beginPath(); g.arc(bx, by, 10, 0, 7); g.fill();
      g.font = '26px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('🧍', CX, CY);
      root.dataset.st = JSON.stringify({ mode, w: +w.toFixed(2), off: +off().toFixed(2) });
    }
    reset(); step();
    return { destroy() { cancelAnimationFrame(raf); } };
  },

  // 🏋️ 역도 — 연타로 바벨을 끝까지 들고(무거울수록 빨리 내려옴), 흔들리는 바벨을 ◀▶로 2.5초 버티기
  lift(root, ctx) {
    if (ctx.me().done) { root.innerHTML = olyDone(`${Math.round(ctx.me().score || 0)}kg`); return {}; }
    const WEIGHTS = [60, 80, 100, 120, 140, 160, 180, 200];
    let idx = 0, fails = 0, best = ctx.me().score || 0, mode = 'ready', lv = 0, t0 = 0, pos = 0, vel = 0, raf = 0, last = performance.now(), over = false;
    while (idx < WEIGHTS.length - 1 && WEIGHTS[idx] <= best) idx++;
    root.innerHTML = `<div class="g-pick">
      <div class="ph">성공 <b id="bb">${best}</b>kg · 도전 <b id="wt"></b>kg · 실패 <span id="fl">0</span>/2</div>
      <div class="lift-stage"><div class="lift-man" id="lm">🏋️</div></div>
      <div class="pow" id="lpow"><div class="pow-fill hot" id="pf"></div></div>
      <div class="lbal" id="bal" hidden><div class="lbal-zone" id="bz"></div><div class="lbal-needle" id="bn"></div></div>
      <div class="tmsg" id="msg"></div>
      <button class="tap-btn sm" id="up">들어!</button>
      <div class="oly-two" id="lr" hidden><button class="tap-btn sm alt" data-d="-1">◀</button><button class="tap-btn sm alt" data-d="1">▶</button></div></div>`;
    const msg = $('#msg'), up = $('#up'), pf = $('#pf'), lm = $('#lm'), bn = $('#bn');
    const W = () => WEIGHTS[idx];
    const ZONE = () => 0.9 - (W() - 60) / 140 * 0.52;   // 초록 구간 반폭: 60kg 0.90 → 200kg 0.38 (바늘이 초록 밖으로 나가면 실패)
    function ready() {
      mode = 'ready'; lv = 0; pos = 0; vel = 0;
      $('#wt').textContent = W(); $('#bz').style.left = $('#bz').style.right = ((1 - ZONE()) * 50) + '%'; $('#bal').hidden = true; $('#lr').hidden = true; up.hidden = false; $('#lpow').hidden = false;
      msg.textContent = `${W()}kg! [들어!]를 마구 눌러 5초 안에 끝까지 들어요`;
    }
    function result(ok) {
      mode = 'show';
      if (ok) { best = W(); $('#bb').textContent = best; msg.textContent = `💪 ${best}kg 성공!`; vib([30, 40, 30]); idx++; }
      else { fails++; $('#fl').textContent = fails; msg.textContent = '😵 실패… 바벨을 놓쳤어요'; vib(200); }
      over = fails >= 2 || idx >= WEIGHTS.length;
      ctx.send(best, over);
      setTimeout(() => { if (ctx.ended()) return; if (!over) ready(); else msg.textContent = `끝! 최고 ${best}kg · 큰 화면을 봐 주세요`; }, 1500);
    }
    up.addEventListener('pointerdown', (e) => {
      e.preventDefault(); if (ctx.ended()) return;
      if (mode === 'ready') { mode = 'lift'; t0 = performance.now(); }
      if (mode === 'lift') { lv = Math.min(100, lv + 7); if (lv >= 100) lv = 100.5; vib(5); up.classList.remove('pop'); void up.offsetWidth; up.classList.add('pop'); }
    });
    $('#lr').addEventListener('pointerdown', (e) => { const b = e.target.closest('[data-d]'); if (!b || mode !== 'hold') return; e.preventDefault(); vel += Number(b.dataset.d) * 0.55; vib(8); });
    function step() {
      raf = requestAnimationFrame(step);
      const t = performance.now(), dt = Math.min(0.05, (t - last) / 1000); last = t;
      if (ctx.ended()) return;
      if (mode === 'lift') {
        if (lv < 100) lv = Math.max(0, lv - (W() * 0.3 - 6) * dt);
        if (lv >= 100) { mode = 'hold'; t0 = t; pos = (Math.random() - 0.5) * 0.2 * ZONE(); vel = (Math.random() - 0.5) * 0.6; $('#bal').hidden = false; $('#lr').hidden = false; up.hidden = true; $('#lpow').hidden = true; msg.textContent = '버텨요! ◀▶로 바늘을 초록 안에 (2.5초)'; }
        else if (t - t0 > 5000) result(false);
      }
      if (mode === 'hold') {
        const shake = 1.6 + W() / 45;
        vel += (Math.random() - 0.5) * shake * dt * 6 + pos * 0.9 * dt;   // 무거울수록 크게 흔들리고, 기울면 더 기운다
        vel *= Math.pow(0.6, dt); pos += vel * dt;
        if (Math.abs(pos) >= ZONE()) result(false);
        else if (t - t0 > 2500) result(true);
        else msg.textContent = `버텨요! ${((2500 - (t - t0)) / 1000).toFixed(1)}초`;
      }
      pf.style.width = Math.min(100, lv) + '%';
      bn.style.left = (50 + pos * 50) + '%';
      lm.style.setProperty('--lv', mode === 'hold' || (mode === 'show' && lv >= 100) ? 1 : lv / 100);
      lm.style.setProperty('--tilt', (mode === 'hold' ? pos * 18 : 0) + 'deg');
      root.dataset.st = JSON.stringify({ mode, lv: Math.round(lv), pos: +pos.toFixed(2), w: W() });
    }
    ready(); step();
    return { destroy() { cancelAnimationFrame(raf); } };
  },

  // 🤸 높이뛰기 — 움직이는 표시가 초록 칸에 올 때 [뛰어!] · 높아질수록 칸이 좁고 빨라짐 · 같은 높이 두 번 실패하면 끝
  highjump(root, ctx) {
    if (ctx.me().done) { root.innerHTML = olyDone(`${Math.round(ctx.me().score || 0)}cm`); return {}; }
    let h = Math.max(150, (ctx.me().score || 140) + 10), miss = 0, best = ctx.me().score || 0, mode = 'aim', zc = 50, zw = 26, sp = 1, t0 = performance.now(), mk = 0, raf = 0, anim = 0, ok = false;
    root.innerHTML = `<div class="g-pick">
      <div class="ph">성공 <b id="bb">${best}</b>cm · 도전 <b id="hh"></b>cm · 실패 <span id="ms">0</span>/2</div>
      <div class="hj-stage" id="hs"><div class="hj-bar" id="hb"></div><div class="hj-man" id="hm">🏃</div></div>
      <div class="pow hj-pow"><div class="hj-zone" id="hz"></div><div class="hj-mark" id="mk"></div></div>
      <div class="tmsg" id="msg"></div>
      <button class="tap-btn sm" id="jp">뛰어!</button></div>`;
    const msg = $('#msg'), hz = $('#hz'), mkEl = $('#mk'), hm = $('#hm');
    function setup() {
      mode = 'aim'; t0 = performance.now(); anim = 0;
      zw = Math.max(5, 30 - (h - 150) * 0.3);   // 150cm 30% → 200cm 15% → 230cm 이상 5% sp = 0.8 + (h - 150) * 0.011;
      zc = zw / 2 + 5 + Math.random() * (90 - zw);
      hz.style.left = (zc - zw / 2) + '%'; hz.style.width = zw + '%';
      $('#hh').textContent = h; $('#hb').style.bottom = (12 + (h - 140) * 0.55) + '%';
      hm.className = 'hj-man'; msg.textContent = `${h}cm! 표시가 초록 칸에 올 때 [뛰어!]`;
      mk = 2; mkEl.style.left = mk + '%'; root.dataset.st = JSON.stringify({ mode, mk, zc: +zc.toFixed(1), zw: +zw.toFixed(1), h });
    }
    $('#jp').addEventListener('pointerdown', (e) => {
      e.preventDefault(); if (mode !== 'aim' || ctx.ended()) return;
      ok = Math.abs(mk - zc) <= zw / 2;
      mode = 'jump'; hm.className = 'hj-man ' + (ok ? 'over' : 'knock'); vib(ok ? [30, 40, 30] : 150);
      setTimeout(() => {
        if (ctx.ended()) return;
        let over = false;
        if (ok) { best = h; $('#bb').textContent = best; msg.textContent = `🤸 ${h}cm 성공!`; h += 10; miss = 0; over = h > 250; }
        else { miss++; msg.textContent = miss >= 2 ? `😵 ${h}cm 두 번 실패` : '😵 바를 건드렸어요! 한 번 더'; over = miss >= 2; }
        $('#ms').textContent = miss; ctx.send(best, over);
        if (over) { mode = 'end'; setTimeout(() => { msg.textContent = `끝! 최고 ${best}cm · 큰 화면을 봐 주세요`; }, 900); }
        else setTimeout(() => { if (!ctx.ended()) setup(); }, 900);
      }, 900);
    });
    function step() {
      raf = requestAnimationFrame(step);
      if (ctx.ended() || mode !== 'aim') return;
      const t = (performance.now() - t0) / 1000;
      mk = 50 - 48 * Math.cos(t * sp * Math.PI);   // 왼쪽 끝에서 오른쪽 끝을 오간다
      mkEl.style.left = mk + '%';
      root.dataset.st = JSON.stringify({ mode, mk: +mk.toFixed(1), zc: +zc.toFixed(1), zw: +zw.toFixed(1), h });
    }
    setup(); step();
    return { destroy() { cancelAnimationFrame(raf); } };
  },


  // 🍉 과일 썰기 — 튀어 오르는 과일을 손가락으로 쓱 긋기 (폭탄 조심)
  slice(root, ctx) {
    let n = ctx.me().score || 0, frozen = false, raf = 0, last = performance.now(), acc = 0, down = false, items = [];
    const FR = ['🍉', '🍎', '🍊', '🍇', '🍐', '🍑', '🍋'];
    root.innerHTML = `<div class="g-fill"><div class="ph">썬 과일 <b id="tt">${n}</b> · <span id="sm">쓱 그어 썰기!</span></div><div class="fz" id="fz"></div></div>`;
    const fz = $('#fz'), sm = $('#sm');
    function launch() {
      const bomb = Math.random() < 0.16;
      const el = document.createElement('div'); el.className = 'fr'; el.textContent = bomb ? '💣' : FR[rnd(0, FR.length - 1)];
      fz.appendChild(el);
      items.push({ el, bomb, x: rnd(12, 88), y: 108, vx: (Math.random() - 0.5) * 30, vy: -(95 + Math.random() * 22), r: 0 });
    }
    function cut(cx, cy) {
      if (frozen || ctx.ended()) return;
      const R = fz.getBoundingClientRect();
      for (const it of items) {
        if (it.cut) continue;
        const px = R.left + (it.x / 100) * R.width, py = R.top + (it.y / 100) * R.height;
        if (Math.hypot(px - cx, py - cy) > 42) continue;
        it.cut = true;
        if (it.bomb) {
          frozen = true; vib([100, 50, 150]); sm.textContent = '펑! 잠깐 멈춤'; fz.classList.add('boom');
          setTimeout(() => { items.forEach((x) => x.el.remove()); items = []; fz.classList.remove('boom'); sm.textContent = '쓱 그어 썰기!'; frozen = false; last = performance.now(); }, 1200);
          return;
        }
        it.el.classList.add('cut'); it.el.textContent = '💦'; n++; $('#tt').textContent = n; ctx.send(n); vib(12);
      }
    }
    fz.addEventListener('pointerdown', (e) => { e.preventDefault(); down = true; cut(e.clientX, e.clientY); });
    fz.addEventListener('pointermove', (e) => { if (down) cut(e.clientX, e.clientY); });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) fz.addEventListener(ev, () => { down = false; });
    function step() {
      raf = requestAnimationFrame(step);
      const t = performance.now(), dt = Math.min(0.05, (t - last) / 1000); last = t;
      if (frozen || ctx.ended()) return;
      acc += dt * 1000;
      if (acc > Math.max(480, 950 - n * 12)) { acc = 0; launch(); if (n > 8 && Math.random() < 0.4) launch(); }
      for (const it of items) {
        it.vy += 105 * dt; it.x += it.vx * dt; it.y += it.vy * dt; it.r += dt * 200;
        it.el.style.left = it.x + '%'; it.el.style.top = it.y + '%'; it.el.style.transform = `translate(-50%,-50%) rotate(${it.r}deg)`;
      }
      const gone = items.filter((it) => it.y > 115 || (it.cut && it.vy > 40));
      if (gone.length) { gone.forEach((it) => it.el.remove()); items = items.filter((it) => !gone.includes(it)); }
    }
    step();
    const iv = setInterval(() => ctx.send(n), 500);
    return { destroy() { cancelAnimationFrame(raf); clearInterval(iv); } };
  },

  // 🧺 과일 받기 — 바구니를 끌어 떨어지는 과일 받기 (돌 조심)
  harvest(root, ctx) {
    let n = ctx.me().score || 0, frozen = false, raf = 0, last = performance.now(), acc = 0, bx = 50, items = [];
    const FR = ['🍎', '🍊', '🍇', '🍐', '🍑', '🍓'];
    root.innerHTML = `<div class="g-fill"><div class="ph">받은 과일 <b id="tt">${n}</b> · <span id="cm">손가락으로 바구니를 움직여요</span></div>
      <div class="cz" id="cz"><div class="basket" id="bk">🧺</div></div></div>`;
    const cz = $('#cz'), bk = $('#bk'), cm = $('#cm');
    const place = () => { bk.style.left = bx + '%'; };
    const to = (e) => { if (frozen || ctx.ended()) return; const R = cz.getBoundingClientRect(); bx = Math.max(8, Math.min(92, ((e.clientX - R.left) / R.width) * 100)); place(); };
    cz.addEventListener('pointerdown', (e) => { e.preventDefault(); to(e); });
    cz.addEventListener('pointermove', to);
    function step() {
      raf = requestAnimationFrame(step);
      const t = performance.now(), dt = Math.min(0.05, (t - last) / 1000); last = t;
      if (frozen || ctx.ended()) return;
      acc += dt * 1000;
      if (acc > Math.max(380, 780 - n * 12)) {
        acc = 0;
        const rock = Math.random() < 0.2;
        const el = document.createElement('div'); el.className = 'drop'; el.textContent = rock ? '🪨' : FR[rnd(0, FR.length - 1)];
        cz.appendChild(el); items.push({ el, rock, x: rnd(8, 92), y: -6 });
      }
      const sp = Math.min(95, 38 + n * 1.4);
      for (const it of items) {
        it.y += sp * dt; it.el.style.left = it.x + '%'; it.el.style.top = it.y + '%';
        if (!it.done && it.y > 80 && it.y < 92 && Math.abs(it.x - bx) < 11) {
          it.done = true; it.el.remove();
          if (it.rock) {
            frozen = true; vib([100, 50, 150]); bk.classList.add('hurt'); cm.textContent = '아야! 잠깐 멈춤';
            setTimeout(() => { bk.classList.remove('hurt'); cm.textContent = '손가락으로 바구니를 움직여요'; frozen = false; last = performance.now(); }, 1000);
          } else { n++; $('#tt').textContent = n; ctx.send(n); vib(10); bk.classList.remove('pop'); void bk.offsetWidth; bk.classList.add('pop'); }
        }
      }
      const gone = items.filter((it) => it.done || it.y > 105);
      if (gone.length) { gone.forEach((it) => it.el.remove()); items = items.filter((it) => !gone.includes(it)); }
    }
    place(); step();
    const iv = setInterval(() => ctx.send(n), 500);
    return { destroy() { cancelAnimationFrame(raf); clearInterval(iv); } };
  },

  // 🥁 리듬 따라치기 — 들려준 박자를 똑같이 두드리기
  rhythm(root, ctx) {
    let total = ctx.me().score || 0, len = 3, pat = [], taps = [], state = 'ready', ac = null, timers = [];
    root.innerHTML = `<div class="g-pick"><div class="ph">맞힌 박자 <b id="tt">${total}</b></div>
      <div class="rh-dots" id="rd"></div><div class="rh-msg" id="rm">[들려줘]를 누르고 잘 들어 보세요</div>
      <button class="rh-pad" id="rp">🥁</button><button class="choice rh-listen" id="rl">▶ 들려줘</button></div>`;
    const rp = $('#rp'), rm = $('#rm'), rd = $('#rd'), rl = $('#rl');
    function beep(f) {
      try {
        ac = ac || new (window.AudioContext || window.webkitAudioContext)();
        const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
        o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0.3, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
        o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + 0.16);
      } catch { /* 소리 없음 */ }
    }
    const dots = (k, cls) => { rd.innerHTML = Array.from({ length: len }, (_, i) => `<span class="${i < k ? cls : ''}"></span>`).join(''); };
    const flash = () => { rp.classList.remove('beat'); void rp.offsetWidth; rp.classList.add('beat'); };
    function make() {      // 박자 사이 간격: 짧게(0.3초)·보통(0.6초) 섞기
      pat = [0]; for (let i = 1; i < len; i++) pat.push(pat[i - 1] + (Math.random() < 0.5 ? 300 : 600));
      root.dataset.p = JSON.stringify(pat);
    }
    function play() {
      if (state === 'play' || ctx.ended()) return;
      state = 'play'; root.dataset.s = 'play'; rm.textContent = '잘 들어요…'; dots(0, 'on'); rl.disabled = true;
      pat.forEach((t, i) => timers.push(setTimeout(() => { beep(660); flash(); dots(i + 1, 'on'); }, 400 + t)));
      timers.push(setTimeout(() => { state = 'go'; root.dataset.s = 'go'; taps = []; dots(0, 'me'); rm.textContent = `이제 똑같이 ${len}번!`; }, 400 + pat[pat.length - 1] + 500));
    }
    function judge() {
      let ok = true;
      for (let i = 1; i < len; i++) { const want = pat[i] - pat[i - 1], got = taps[i] - taps[i - 1]; if (Math.abs(got - want) > want * 0.38 + 70) ok = false; }
      state = 'wait'; root.dataset.s = 'wait';
      if (ok) { total += len; $('#tt').textContent = total; ctx.send(total); rm.textContent = '👏 딱 맞았어요!'; vib(30); len = Math.min(8, len + 1); }
      else { rm.textContent = '아쉬워요! 다시 들어 봐요'; vib(150); rp.classList.add('miss'); setTimeout(() => rp.classList.remove('miss'), 500); }
      make(); timers.push(setTimeout(() => { state = 'ready'; root.dataset.s = 'ready'; rl.disabled = false; dots(0, ''); rm.textContent = '[들려줘]를 누르세요'; }, 900));
    }
    rl.addEventListener('pointerdown', (e) => { e.preventDefault(); play(); });
    rp.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (state !== 'go' || ctx.ended()) return;
      beep(880); flash(); taps.push(performance.now()); dots(taps.length, 'me');
      if (taps.length >= len) judge();
    });
    make(); dots(0, '');
    const iv = setInterval(() => ctx.send(total), 600);
    return { destroy() { clearInterval(iv); timers.forEach(clearTimeout); } };
  },

  // 🎣 낚시 — 찌가 쑥 들어가는 순간 낚아채기
  fish(root, ctx) {
    let total = ctx.me().score || 0, state = 'idle', tm = 0;
    root.innerHTML = `<div class="g-pick"><div class="ph">잡은 점수 <b id="tt">${total}</b></div>
      <div class="pond" id="pd"><div class="bob" id="bb"></div><div class="catchfish" id="cf"></div></div>
      <div class="rh-msg" id="fm">낚싯대를 던져요!</div><button class="choice fish-btn" id="fbn">🎣 던지기</button></div>`;
    const pd = $('#pd'), bb = $('#bb'), fm = $('#fm'), btn = $('#fbn'), cf = $('#cf');
    const set = (s, msg, label) => { state = s; root.dataset.s = s; pd.className = 'pond s-' + s; fm.textContent = msg; btn.textContent = label; };
    function cast() {
      set('wait', '기다려요… 찌를 잘 보세요', '낚아채기!'); cf.textContent = '';
      tm = setTimeout(() => { set('bite', '지금! 덥석!', '낚아채기!'); vib(60); tm = setTimeout(() => { set('idle', '놓쳤어요 😢', '🎣 던지기'); }, 850); }, rnd(1200, 3600));
    }
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (ctx.ended()) return;
      if (state === 'idle') cast();
      else if (state === 'wait') { clearTimeout(tm); set('early', '너무 일찍! 물고기가 도망갔어요', '…'); vib(150); tm = setTimeout(() => set('idle', '다시 던져요!', '🎣 던지기'), 800); }
      else if (state === 'bite') {
        clearTimeout(tm);
        const r = Math.random(), [f, p] = r < 0.08 ? ['🐋', 5] : r < 0.3 ? ['🐠', 2] : ['🐟', 1];
        total += p; $('#tt').textContent = total; ctx.send(total); vib(30);
        cf.textContent = f; set('got', `${f} +${p}점!`, '…');
        tm = setTimeout(() => set('idle', '또 던져요!', '🎣 던지기'), 700);
      }
    });
    root.dataset.s = 'idle';
    const iv = setInterval(() => ctx.send(total), 600);
    return { destroy() { clearTimeout(tm); clearInterval(iv); } };
  },

  // 🪢 줄넘기 — 줄이 발밑에 올 때 점프
  jump(root, ctx) {
    let n = ctx.me().score || 0, a = 0, w = 3.2, jumped = false, frozen = false, raf = 0, last = performance.now(), hop = 0;
    const WIN = 0.42;
    root.innerHTML = `<div class="g-pick"><div class="ph">넘은 횟수 <b id="tt">${n}</b> · <span id="jm">줄이 아래 올 때!</span></div>
      <div class="jr" id="jr"><div class="jr-zone"></div><div class="jr-arm" id="ja"><span>●</span></div><div class="jr-kid" id="jk">🧒</div></div>
      <button class="choice jump-btn" id="jb">⬆ 점프!</button></div>`;
    const ja = $('#ja'), jk = $('#jk'), jm = $('#jm');
    const trip = (msg) => {
      frozen = true; vib([80, 40, 120]); jk.textContent = '😵'; jm.textContent = msg; w = Math.max(3.2, w * 0.85);
      setTimeout(() => { jk.textContent = '🧒'; jm.textContent = '줄이 아래 올 때!'; a = 0; jumped = false; frozen = false; last = performance.now(); }, 1000);
    };
    const off = () => { const d = ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2); return d - Math.PI; };   // 0 = 발밑
    $('#jb').addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (frozen || ctx.ended()) return;
      if (Math.abs(off()) < WIN && !jumped) { jumped = true; hop = 1; n++; w = Math.min(8, w + 0.14); $('#tt').textContent = n; ctx.send(n); vib(15); }
      else trip('걸렸어요!');
    });
    function step() {
      raf = requestAnimationFrame(step);
      const t = performance.now(), dt = Math.min(0.05, (t - last) / 1000); last = t;
      hop = Math.max(0, hop - dt * 3);
      jk.style.transform = `translate(-50%, ${-Math.sin(hop * Math.PI) * 40}%)`;
      if (frozen || ctx.ended()) return;
      const before = off();
      a += w * dt;
      const o = off();
      if (before < WIN && o >= WIN) { if (!jumped) return trip('발에 걸렸어요!'); }
      if (before > 0 && o < 0) jumped = false;            // 한 바퀴 지나면 다시 뛸 수 있게
      ja.style.transform = `rotate(${a}rad)`; root.dataset.o = o.toFixed(3);
    }
    step();
    const iv = setInterval(() => ctx.send(n), 500);
    return { destroy() { cancelAnimationFrame(raf); clearInterval(iv); } };
  },

  // 🏀 농구 슛 — 움직이는 골대 쪽으로 손가락을 위로 튕기기
  hoop(root, ctx) {
    let n = ctx.me().score || 0, busy = false, raf = 0, t0 = performance.now(), sx = 0, sy = 0;
    root.innerHTML = `<div class="g-fill"><div class="ph">넣은 골 <b id="tt">${n}</b> · <span id="hm">공을 위로 쓱 튕겨요</span></div>
      <div class="court" id="hc"><div class="hoop" id="hp"></div><div class="bball" id="hb">🏀</div></div></div>`;
    const hc = $('#hc'), hp = $('#hp'), hb = $('#hb'), hm = $('#hm');
    const hoopX = (t) => 50 + 34 * Math.sin((t - t0) / 1000 * (1.1 + Math.min(1.6, n * 0.08)));
    function step() { raf = requestAnimationFrame(step); if (!ctx.ended()) { const x = hoopX(performance.now()); hp.style.left = x + '%'; root.dataset.h = x.toFixed(1); } }
    hc.addEventListener('pointerdown', (e) => { e.preventDefault(); sx = e.clientX; sy = e.clientY; });
    hc.addEventListener('pointerup', (e) => {
      if (busy || ctx.ended()) return;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (dy > -25) return;
      const R = hc.getBoundingClientRect();
      const x0 = R.width * 0.5, y0 = R.height * 0.86, yT = R.height * 0.17;
      const xT = x0 + dx * ((y0 - yT) / -dy), pct = (xT / R.width) * 100;
      busy = true;
      hb.style.transition = 'left .45s linear, top .45s cubic-bezier(.2,.7,.4,1), transform .45s'; hb.style.left = pct + '%'; hb.style.top = '17%'; hb.style.transform = 'translate(-50%,-50%) scale(.6) rotate(400deg)';
      setTimeout(() => {
        const hx = hoopX(performance.now());
        if (Math.abs(hx - pct) < 9.5) { n++; $('#tt').textContent = n; ctx.send(n); hm.textContent = '골인! 🎉'; hp.classList.add('in'); vib(25); }
        else { hm.textContent = '아깝다!'; }
        setTimeout(() => { hp.classList.remove('in'); hb.style.transition = 'none'; hb.style.left = '50%'; hb.style.top = '86%'; hb.style.transform = 'translate(-50%,-50%)'; busy = false; hm.textContent = '공을 위로 쓱 튕겨요'; }, 380);
      }, 450);
    });
    step();
    const iv = setInterval(() => ctx.send(n), 500);
    return { destroy() { cancelAnimationFrame(raf); clearInterval(iv); } };
  },

  // ⚖️ 어느 게 더 클까 — 넓이가 더 큰 도형 고르기
  bigger(root, ctx) {
    let total = ctx.me().score || 0, lock = false;
    const C = ['#f87171', '#60a5fa', '#34d399', '#fbbf24', '#c084fc', '#f472b6'];
    root.innerHTML = `<div class="g-pick"><div class="ph">맞힌 개수 <b id="tt">${total}</b></div><div class="muted tip">넓이가 더 <b>큰</b> 쪽을 누르세요</div>
      <div class="bg-row" id="br"><button class="bg-box" data-i="0"><i></i></button><button class="bg-box" data-i="1"><i></i></button></div><div class="rh-msg" id="bm">&nbsp;</div></div>`;
    const boxes = [...root.querySelectorAll('.bg-box')];
    let big = 0;
    function gen() {
      const d = Math.max(0.1, 0.55 - total * 0.03), A = rnd(2600, 6000);
      big = rnd(0, 1);
      boxes.forEach((b, i) => {
        const area = i === big ? A * (1 + d) : A, circle = Math.random() < 0.5;
        const s = circle ? Math.sqrt((4 * area) / Math.PI) : Math.sqrt(area);
        const sh = b.firstElementChild;
        sh.style.width = sh.style.height = s + 'px'; sh.style.borderRadius = circle ? '50%' : '10px'; sh.style.background = C[rnd(0, C.length - 1)];
        sh.style.transform = circle ? 'none' : `rotate(${rnd(0, 1) * 45}deg)`; b.dataset.a = Math.round(area);
      });
    }
    $('#br').addEventListener('pointerdown', (e) => {
      const b = e.target.closest('.bg-box');
      if (!b || lock || ctx.ended()) return;
      e.preventDefault();
      if (Number(b.dataset.i) === big) { total++; $('#tt').textContent = total; ctx.send(total); vib(12); $('#bm').innerHTML = '&nbsp;'; gen(); }
      else { lock = true; b.classList.add('miss'); vib(150); $('#bm').textContent = '반대쪽이 조금 더 커요!'; setTimeout(() => { lock = false; b.classList.remove('miss'); $('#bm').innerHTML = '&nbsp;'; gen(); }, 900); }
    });
    gen();
    const iv = setInterval(() => ctx.send(total), 500);
    return { destroy() { clearInterval(iv); } };
  },

  // 🔎 같은 그림 찾기 — 두 카드에 똑같이 있는 그림 하나 찾기
  spot(root, ctx) {
    let total = ctx.me().score || 0, lock = false, same = '';
    const P = ['🍎', '🐑', '🐟', '⭐', '🌙', '☀️', '🕊️', '🌿', '🍇', '🍞', '🏺', '⛵', '🐪', '🦁', '🐍', '🌈', '🔥', '💧', '🗝️', '👑', '🎺', '🪔', '🌾', '🐦', '🌸', '🍯', '🧺', '⚓', '🐄', '🐘', '🦋', '🍊', '🌻', '🐢', '🐝', '🍋', '🎈', '🔔'];
    root.innerHTML = `<div class="g-pick"><div class="ph">찾은 개수 <b id="tt">${total}</b></div><div class="muted tip">두 카드에 <b>똑같이</b> 있는 그림 하나!</div>
      <div class="sp-cards" id="sc"><div class="sp-card" id="s0"></div><div class="sp-card" id="s1"></div></div><div class="rh-msg" id="sm">&nbsp;</div></div>`;
    function gen() {
      const pool = [...P].sort(() => Math.random() - 0.5);
      same = pool[0];
      const k = total < 6 ? 5 : 6;
      const A = [same, ...pool.slice(1, k)], B = [same, ...pool.slice(k, 2 * k - 1)];
      for (const [id, arr] of [['#s0', A], ['#s1', B]]) {
        $(id).innerHTML = arr.sort(() => Math.random() - 0.5).map((e) => `<button class="sp-i" data-e="${e}" style="font-size:${rnd(30, 44)}px;transform:rotate(${rnd(-40, 40)}deg)">${e}</button>`).join('');
      }
    }
    $('#sc').addEventListener('pointerdown', (e) => {
      const b = e.target.closest('.sp-i');
      if (!b || lock || ctx.ended()) return;
      e.preventDefault();
      if (b.dataset.e === same) { total++; $('#tt').textContent = total; ctx.send(total); vib(15); gen(); }
      else {
        lock = true; b.classList.add('miss'); vib(150); $('#sm').textContent = `정답은 ${same}`;
        root.querySelectorAll(`.sp-i[data-e="${same}"]`).forEach((x) => x.classList.add('sp-ans'));
        setTimeout(() => { lock = false; $('#sm').innerHTML = '&nbsp;'; gen(); }, 1100);
      }
    });
    gen();
    const iv = setInterval(() => ctx.send(total), 500);
    return { destroy() { clearInterval(iv); } };
  },

  // 🃏 높을까 낮을까 — 다음 숫자가 지금보다 높을지 낮을지
  hilo(root, ctx) {
    let total = ctx.me().score || 0, lock = false, cur = rnd(1, 13), streak = 0;
    root.innerHTML = `<div class="g-pick"><div class="ph">맞힌 개수 <b id="tt">${total}</b> · 연속 <b id="hs">0</b></div>
      <div class="hl-cards"><div class="hl-card" id="hc">${cur}</div><div class="hl-card back" id="hn">?</div></div>
      <div class="muted tip">다음 카드(1~13)는? 같으면 둘 다 정답</div>
      <div class="choices" id="hb"><button class="choice hi" data-v="1">⬆ 높다</button><button class="choice lo" data-v="-1">⬇ 낮다</button></div></div>`;
    const hc = $('#hc'), hn = $('#hn');
    $('#hb').addEventListener('pointerdown', (e) => {
      const b = e.target.closest('.choice');
      if (!b || lock || ctx.ended()) return;
      e.preventDefault(); lock = true;
      const nx = rnd(1, 13), v = Number(b.dataset.v), ok = nx === cur || Math.sign(nx - cur) === v;
      hn.textContent = nx; hn.classList.remove('back'); hn.classList.add(ok ? 'hl-ok' : 'hl-bad');
      if (ok) { streak++; total += streak >= 3 ? 2 : 1; $('#tt').textContent = total; ctx.send(total); vib(12); }
      else { streak = 0; vib(150); }
      $('#hs').textContent = streak;
      setTimeout(() => { cur = nx; hc.textContent = cur; hn.textContent = '?'; hn.className = 'hl-card back'; lock = false; }, ok ? 500 : 1000);
    });
    const iv = setInterval(() => ctx.send(total), 500);
    return { destroy() { clearInterval(iv); } };
  },

  // 🧩 숫자 퍼즐 — 빈칸 옆 조각을 밀어 1~8 순서 맞추기
  slide(root, ctx) {
    let total = ctx.me().score || 0, b = [], lock = false;
    root.innerHTML = `<div class="g-pick"><div class="ph">맞춘 판 <b id="tt">${total}</b></div><div class="muted tip">빈칸 옆 조각을 눌러 <b>1~8 차례대로</b>!</div>
      <div class="sl-grid" id="sg"></div><div class="rh-msg" id="sm">&nbsp;</div></div>`;
    const sg = $('#sg');
    const nb = (i) => [i - 3, i + 3, i % 3 ? i - 1 : -1, i % 3 < 2 ? i + 1 : -1].filter((j) => j >= 0 && j < 9);
    function deal() {
      b = [1, 2, 3, 4, 5, 6, 7, 8, 0];
      let z = 8, prev = -1;
      const k = Math.min(36, 10 + total * 4);
      for (let s = 0; s < k; s++) { const c = nb(z).filter((j) => j !== prev); const j = c[rnd(0, c.length - 1)]; [b[z], b[j]] = [b[j], b[z]]; prev = z; z = j; }
      if (b.every((v, i) => v === (i + 1) % 9)) return deal();
      draw();
    }
    const draw = () => { sg.innerHTML = b.map((v, i) => `<button class="sl-t ${v ? '' : 'empty'} ${v === i + 1 ? 'right' : ''}" data-i="${i}">${v || ''}</button>`).join(''); root.dataset.b = b.join(''); };
    sg.addEventListener('pointerdown', (e) => {
      const t = e.target.closest('.sl-t');
      if (!t || lock || ctx.ended()) return;
      e.preventDefault();
      const i = Number(t.dataset.i), z = b.indexOf(0);
      if (!nb(z).includes(i)) return;
      [b[z], b[i]] = [b[i], b[z]]; draw(); vib(8);
      if (b.every((v, k) => v === (k + 1) % 9)) {
        total++; $('#tt').textContent = total; ctx.send(total); lock = true; $('#sm').textContent = '🎉 완성!'; vib(40);
        setTimeout(() => { lock = false; $('#sm').innerHTML = '&nbsp;'; deal(); }, 700);
      }
    });
    deal();
    const iv = setInterval(() => ctx.send(total), 600);
    return { destroy() { clearInterval(iv); } };
  },

  // 👤 성경 인물 맞히기 — 설명을 보고 누구인지 고르기
  who(root, ctx) {
    const Q = [
      ['방주를 만들어 가족과 동물들을 살렸어요', '노아'], ['홍해 앞에서 지팡이를 들었어요', '모세'], ['물맷돌로 골리앗을 쓰러뜨렸어요', '다윗'],
      ['큰 물고기 배 속에 사흘 밤낮 있었어요', '요나'], ['사자 굴에 들어갔지만 무사했어요', '다니엘'], ['형들에게 팔렸다가 애굽의 총리가 되었어요', '요셉'],
      ['백 세에 아들 이삭을 얻었어요', '아브라함'], ['왕후가 되어 자기 민족을 구했어요', '에스더'], ['시어머니 나오미를 끝까지 따라갔어요', '룻'],
      ['머리카락에 힘의 비밀이 있었어요', '삼손'], ['하나님께 지혜를 구한 왕이에요', '솔로몬'], ['불 수레와 회오리바람으로 하늘에 올라갔어요', '엘리야'],
      ['여리고 성을 돌아 무너뜨렸어요', '여호수아'], ['아들을 달라고 기도해 사무엘을 낳았어요', '한나'], ['닭 울기 전에 예수님을 세 번 부인했어요', '베드로'],
      ['다메섹 가는 길에서 예수님을 만났어요', '바울'], ['키가 작아 뽕나무에 올라갔어요', '삭개오'], ['죽은 지 나흘 만에 무덤에서 살아났어요', '나사로'],
      ['광야에서 외치며 예수님의 길을 예비했어요', '세례 요한'], ['흙으로 지음 받은 첫 사람이에요', '아담'], ['동생 아벨을 죽였어요', '가인'],
      ['팥죽 한 그릇에 장자의 명분을 팔았어요', '에서'], ['꿈에 하늘까지 닿은 사다리를 보았어요', '야곱'], ['은 삼십에 예수님을 팔았어요', '가룟 유다'],
      ['돌에 맞아 순교하며 원수를 위해 기도했어요', '스데반'], ['무너진 예루살렘 성벽을 52일 만에 다시 쌓았어요', '느헤미야'], ['용사 300명으로 미디안을 이겼어요', '기드온'],
      ['이스라엘의 첫 번째 왕이에요', '사울'], ['갈멜산에서 바알 선지자들과 대결했어요', '엘리야'], ['세리였다가 예수님의 제자가 되었어요', '마태'],
    ];
    const NAMES = [...new Set(Q.map((q) => q[1]))];
    let total = ctx.me().score || 0, lock = false, cur = -1, ans = '';
    root.innerHTML = `<div class="g-pick"><div class="ph">맞힌 개수 <b id="tt">${total}</b></div>
      <div class="who-q" id="wq"></div><div class="who-ch" id="wc"></div><div class="rh-msg" id="wm">&nbsp;</div></div>`;
    function gen() {
      let i; do { i = rnd(0, Q.length - 1); } while (i === cur); cur = i; ans = Q[i][1];
      const opts = [ans]; while (opts.length < 4) { const n = NAMES[rnd(0, NAMES.length - 1)]; if (!opts.includes(n)) opts.push(n); }
      opts.sort(() => Math.random() - 0.5);
      $('#wq').textContent = Q[i][0];
      $('#wc').innerHTML = opts.map((o) => `<button class="choice who-o" data-n="${o}">${o}</button>`).join('');
      root.dataset.a = ans;
    }
    $('#wc').addEventListener('pointerdown', (e) => {
      const b = e.target.closest('.who-o');
      if (!b || lock || ctx.ended()) return;
      e.preventDefault();
      if (b.dataset.n === ans) { total++; $('#tt').textContent = total; ctx.send(total); vib(15); gen(); }
      else {
        lock = true; b.classList.add('miss'); vib(150); $('#wm').textContent = `정답: ${ans}`;
        setTimeout(() => { lock = false; $('#wm').innerHTML = '&nbsp;'; gen(); }, 1100);
      }
    });
    gen();
    const iv = setInterval(() => ctx.send(total), 500);
    return { destroy() { clearInterval(iv); } };
  },

  // ⭕ 성경 OX — 맞는 말이면 O, 틀린 말이면 X
  ox(root, ctx) {
    const Q = [
      ['노아의 방주에는 노아의 가족 여덟 명이 탔어요', 1], ['다윗은 물맷돌로 골리앗을 쓰러뜨렸어요', 1], ['요나는 큰 물고기 배 속에 사흘 밤낮 있었어요', 1],
      ['예수님은 베들레헴에서 태어나셨어요', 1], ['성경은 모두 66권이에요', 1], ['모세는 시내산에서 십계명을 받았어요', 1],
      ['아브라함의 아들 이름은 이삭이에요', 1], ['오병이어는 떡 다섯 개와 물고기 두 마리예요', 1], ['신약 성경의 첫 책은 마태복음이에요', 1],
      ['예수님은 가나 혼인 잔치에서 물을 포도주로 바꾸셨어요', 1], ['삭개오는 예수님을 보려고 뽕나무에 올라갔어요', 1], ['시편은 모두 150편이에요', 1],
      ['다니엘은 사자 굴에서 살아 나왔어요', 1], ['예수님의 제자 중에 베드로가 있어요', 1],
      ['구약 성경은 27권이에요', 0], ['요셉의 형제는 세 명뿐이었어요', 0], ['예수님은 나사렛에서 태어나셨어요', 0],
      ['바울은 열두 제자 중 한 사람이에요', 0], ['다윗은 이스라엘의 첫 번째 왕이에요', 0], ['성경의 마지막 책은 유다서예요', 0],
      ['오병이어는 떡 두 개와 물고기 다섯 마리예요', 0], ['이스라엘 백성은 배를 타고 홍해를 건넜어요', 0], ['삼손의 힘의 비밀은 손톱에 있었어요', 0],
      ['요나는 니느웨로 가라는 말씀에 바로 순종했어요', 0], ['아담과 하와가 처음 살던 곳은 바벨탑이에요', 0], ['구약 성경의 첫 책은 출애굽기예요', 0],
      ['예수님의 제자는 모두 일곱 명이었어요', 0], ['노아는 방주를 돌로 만들었어요', 0],
    ];
    let total = ctx.me().score || 0, lock = false, cur = -1;
    root.innerHTML = `<div class="g-pick"><div class="ph">맞힌 개수 <b id="tt">${total}</b></div>
      <div class="ox-q" id="oq"></div><div class="rh-msg" id="om">&nbsp;</div>
      <div class="choices" id="oc"><button class="choice ox-o" data-v="1">⭕</button><button class="choice ox-x" data-v="0">❌</button></div></div>`;
    function gen() { let i; do { i = rnd(0, Q.length - 1); } while (i === cur); cur = i; $('#oq').textContent = Q[i][0]; root.dataset.a = Q[i][1]; }
    $('#oc').addEventListener('pointerdown', (e) => {
      const b = e.target.closest('.choice');
      if (!b || lock || ctx.ended()) return;
      e.preventDefault();
      if (Number(b.dataset.v) === Q[cur][1]) { total++; $('#tt').textContent = total; ctx.send(total); vib(15); gen(); }
      else {
        lock = true; b.classList.add('miss'); vib(150); $('#om').textContent = Q[cur][1] ? '맞는 말이었어요 ⭕' : '틀린 말이었어요 ❌';
        setTimeout(() => { lock = false; b.classList.remove('miss'); $('#om').innerHTML = '&nbsp;'; gen(); }, 1100);
      }
    });
    gen();
    const iv = setInterval(() => ctx.send(total), 500);
    return { destroy() { clearInterval(iv); } };
  },

  // 🥤 컵 속 구슬 — 섞이는 컵을 눈으로 따라가 구슬이 든 컵 고르기
  cups(root, ctx) {
    let total = ctx.me().score || 0, state = 'show', timers = [];
    root.innerHTML = `<div class="g-pick"><div class="ph">찾은 구슬 <b id="tt">${total}</b></div><div class="rh-msg" id="cm">구슬이 어디 있는지 잘 보세요!</div>
      <div class="cup-stage" id="cs"></div><button class="choice rh-listen" id="cgo">▶ 섞기</button></div>`;
    const cs = $('#cs'), cm = $('#cm'), go = $('#cgo');
    let cups = [];
    const later = (f, ms) => timers.push(setTimeout(f, ms));
    function setup() {
      const n = total < 4 ? 3 : 4;
      cs.innerHTML = ''; cups = [];
      const ball = rnd(0, n - 1);
      for (let i = 0; i < n; i++) {
        const el = document.createElement('button'); el.className = 'cup up'; el.innerHTML = '<i>🥤</i><b>🔴</b>';
        el.dataset.slot = i; el.style.left = ((i + 0.5) / n) * 100 + '%';
        el.classList.toggle('has', i === ball); if (i === ball) el.dataset.b = 1;
        cs.appendChild(el); cups.push({ el, slot: i, ball: i === ball });
      }
      state = 'show'; root.dataset.s = 'show'; go.disabled = false; cm.textContent = '구슬이 어디 있는지 잘 보세요!';
    }
    function shuffle() {
      if (state !== 'show' || ctx.ended()) return;
      state = 'mix'; root.dataset.s = 'mix'; go.disabled = true; cm.textContent = '눈을 떼지 마세요…';
      cups.forEach((c) => c.el.classList.remove('up'));
      const n = cups.length, k = 5 + Math.min(8, total), dur = Math.max(190, 430 - total * 20);
      cs.style.setProperty('--d', dur + 'ms');
      for (let s = 0; s < k; s++) later(() => {
        const a = rnd(0, n - 1); let b; do { b = rnd(0, n - 1); } while (b === a);
        const A = cups.find((c) => c.slot === a), B = cups.find((c) => c.slot === b);
        A.slot = b; B.slot = a;
        for (const c of [A, B]) c.el.style.left = ((c.slot + 0.5) / n) * 100 + '%';
        A.el.classList.add('hop'); B.el.classList.add('dip'); later(() => { A.el.classList.remove('hop'); B.el.classList.remove('dip'); }, dur);
      }, 500 + s * (dur + 40));
      later(() => { state = 'pick'; root.dataset.s = 'pick'; cm.textContent = '구슬이 든 컵은?'; }, 500 + k * (dur + 40) + 100);
    }
    go.addEventListener('pointerdown', (e) => { e.preventDefault(); shuffle(); });
    cs.addEventListener('pointerdown', (e) => {
      const b = e.target.closest('.cup');
      if (!b || state !== 'pick' || ctx.ended()) return;
      e.preventDefault(); state = 'done';
      cups.forEach((c) => c.el.classList.add('up'));
      if (b.dataset.b) { total++; $('#tt').textContent = total; ctx.send(total); vib(25); cm.textContent = '찾았어요! 🎉'; }
      else { vib(150); b.classList.add('miss'); cm.textContent = '아쉬워요! 여기 있었어요'; }
      later(setup, 1100);
    });
    setup();
    const iv = setInterval(() => ctx.send(total), 600);
    return { destroy() { clearInterval(iv); timers.forEach(clearTimeout); } };
  },

  // 🐍 꼬리 뱀 — 방향을 바꿔 사과를 먹으면 꼬리가 길어져요
  snake(root, ctx) {
    const W = 12, H = 15;
    let total = ctx.me().score || 0, body, dir, nextDir, apple, acc = 0, raf = 0, last = performance.now(), frozen = false, ate = 0;
    root.innerHTML = `<div class="g-fill"><div class="ph">먹은 사과 <b id="tt">${total}</b> · <span id="sm">밀거나 버튼으로 방향 바꾸기</span></div>
      <canvas class="sn-cv" id="sc" width="${W * 30}" height="${H * 30}"></canvas>
      <div class="sn-pad"><button class="choice" data-d="0,-1">▲</button><button class="choice" data-d="-1,0">◀</button><button class="choice" data-d="0,1">▼</button><button class="choice" data-d="1,0">▶</button></div></div>`;
    const cv = $('#sc'), g = cv.getContext('2d'), sm = $('#sm');
    const place = () => { do { apple = [rnd(0, W - 1), rnd(0, H - 1)]; } while (body.some((p) => p[0] === apple[0] && p[1] === apple[1])); };
    const reset = () => { body = [[5, 9], [5, 10], [5, 11]]; dir = [0, -1]; nextDir = dir; ate = 0; place(); };
    const turn = (d) => { if (frozen || ctx.ended()) return; if (d[0] === -dir[0] && d[1] === -dir[1]) return; nextDir = d; };
    root.querySelector('.sn-pad').addEventListener('pointerdown', (e) => { const b = e.target.closest('[data-d]'); if (!b) return; e.preventDefault(); turn(b.dataset.d.split(',').map(Number)); });
    let sx = 0, sy = 0;
    cv.addEventListener('pointerdown', (e) => { e.preventDefault(); sx = e.clientX; sy = e.clientY; });
    cv.addEventListener('pointerup', (e) => { const dx = e.clientX - sx, dy = e.clientY - sy; if (Math.max(Math.abs(dx), Math.abs(dy)) < 20) return; turn(Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)]); });
    function draw() {
      g.fillStyle = '#14532d'; g.fillRect(0, 0, cv.width, cv.height);
      for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) if ((x + y) % 2) { g.fillStyle = '#166534'; g.fillRect(x * 30, y * 30, 30, 30); }
      g.font = '26px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('🍎', apple[0] * 30 + 15, apple[1] * 30 + 16);
      body.forEach((p, i) => { g.fillStyle = frozen ? '#9ca3af' : i ? '#facc15' : '#f59e0b'; g.beginPath(); g.roundRect(p[0] * 30 + 2, p[1] * 30 + 2, 26, 26, 8); g.fill(); });
      const h = body[0]; g.fillStyle = '#111'; g.beginPath(); g.arc(h[0] * 30 + 11, h[1] * 30 + 12, 3, 0, 7); g.arc(h[0] * 30 + 19, h[1] * 30 + 12, 3, 0, 7); g.fill();
      root.dataset.st = JSON.stringify({ body, apple, dir });
    }
    function tick() {
      dir = nextDir;
      const h = [body[0][0] + dir[0], body[0][1] + dir[1]];
      if (h[0] < 0 || h[1] < 0 || h[0] >= W || h[1] >= H || body.some((p) => p[0] === h[0] && p[1] === h[1])) {
        frozen = true; vib([100, 50, 150]); sm.textContent = '쿵! 잠깐 멈춤'; draw();
        setTimeout(() => { reset(); frozen = false; sm.textContent = '밀거나 버튼으로 방향 바꾸기'; last = performance.now(); }, 1000);
        return;
      }
      body.unshift(h);
      if (h[0] === apple[0] && h[1] === apple[1]) { total++; ate++; $('#tt').textContent = total; ctx.send(total); vib(15); place(); }
      else body.pop();
    }
    function step() {
      raf = requestAnimationFrame(step);
      const t = performance.now(), dt = t - last; last = t;
      if (frozen || ctx.ended()) return;
      acc += dt;
      const sp = Math.max(110, 260 - ate * 10);
      if (acc >= sp) { acc = 0; tick(); }
      if (!frozen) draw();
    }
    reset(); draw(); step();
    const iv = setInterval(() => ctx.send(total), 500);
    return { destroy() { cancelAnimationFrame(raf); clearInterval(iv); } };
  },

  // ✏️ 선 따라 그리기 — 손가락을 떼지 않고 길 밖으로 나가지 않게
  trace(root, ctx) {
    let total = ctx.me().score || 0, path = [], marks = [], best = 0, prog = 0, drawing = false, level = 0, out = false;
    root.innerHTML = `<div class="g-fill"><div class="ph">통과한 깃발 <b id="tt">${total}</b> · <span id="tm">초록 ●에서 시작!</span></div><canvas class="tr-cv" id="tc"></canvas></div>`;
    const cv = $('#tc'), g = cv.getContext('2d'), tm = $('#tm');
    let Wd = 0, Ht = 0, tol = 30;
    function size() { const r = cv.getBoundingClientRect(); Wd = cv.width = Math.round(r.width); Ht = cv.height = Math.round(r.height); }
    function newPath() {
      size();
      tol = Math.max(15, 30 - level * 3);
      const n = 6 + Math.min(4, level), pts = [];
      for (let i = 0; i <= n; i++) pts.push([Wd * (0.15 + Math.random() * 0.7), Ht * (0.92 - (i / n) * 0.84)]);
      path = [];
      for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
        for (let k = 0; k < 24; k++) { const t = k / 24, t2 = t * t, t3 = t2 * t;
          path.push([0, 1].map((j) => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3))); }
      }
      path.push(pts[pts.length - 1]);
      marks = []; for (let i = 1; i <= 10; i++) marks.push(Math.round((path.length - 1) * i / 10));
      best = 0; prog = 0; drawing = false; out = false; draw();
      root.dataset.p = JSON.stringify(path.map((p) => [Math.round(p[0]), Math.round(p[1])]));
    }
    function draw() {
      g.clearRect(0, 0, Wd, Ht);
      g.lineCap = g.lineJoin = 'round';
      g.strokeStyle = out ? '#7f1d1d' : '#334155'; g.lineWidth = tol * 2; g.beginPath(); path.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.stroke();
      g.strokeStyle = '#facc15'; g.lineWidth = 8; g.beginPath(); path.slice(0, prog + 1).forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.stroke();
      g.font = '26px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      marks.forEach((m, i) => { const p = path[m]; g.fillText(i < best ? '✅' : i === marks.length - 1 ? '🏁' : '🚩', p[0], p[1]); });
      const s = path[0]; g.fillStyle = '#22c55e'; g.beginPath(); g.arc(s[0], s[1], 16, 0, 7); g.fill();
    }
    const near = (x, y) => { let bi = -1, bd = 1e9; for (let i = Math.max(0, prog - 10); i < Math.min(path.length, prog + 30); i++) { const d = Math.hypot(path[i][0] - x, path[i][1] - y); if (d < bd) { bd = d; bi = i; } } return [bi, bd]; };
    const pos = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * (Wd / r.width), (e.clientY - r.top) * (Ht / r.height)]; };
    cv.addEventListener('pointerdown', (e) => {
      e.preventDefault(); if (ctx.ended()) return;
      const [x, y] = pos(e);
      if (Math.hypot(path[0][0] - x, path[0][1] - y) < 40) { drawing = true; prog = 0; out = false; tm.textContent = '천천히, 길 안으로!'; draw(); }
    });
    cv.addEventListener('pointermove', (e) => {
      if (!drawing || ctx.ended()) return;
      const [x, y] = pos(e), [i, d] = near(x, y);
      if (d > tol) { drawing = false; out = true; prog = 0; vib(120); tm.textContent = '길을 벗어났어요! 초록 ●에서 다시'; draw(); return; }
      if (i > prog) prog = i;
      const reached = marks.filter((m) => prog >= m).length;
      if (reached > best) { total += reached - best; best = reached; $('#tt').textContent = total; ctx.send(total); vib(10); }
      draw();
      if (best >= marks.length) { drawing = false; level++; tm.textContent = '🎉 완주! 다음 길은 더 좁아요'; setTimeout(() => { newPath(); tm.textContent = '초록 ●에서 시작!'; }, 700); }
    });
    for (const ev of ['pointerup', 'pointercancel']) cv.addEventListener(ev, () => { if (drawing) { drawing = false; tm.textContent = '손을 뗐어요! 초록 ●에서 다시'; } });
    requestAnimationFrame(newPath);
    const iv = setInterval(() => ctx.send(total), 500);
    return { destroy() { clearInterval(iv); } };
  },

  // 💣 지뢰 피하기 — 숫자를 보고 지뢰 없는 칸만 열기
  mines(root, ctx) {
    const N = 5;
    let total = ctx.me().score || 0, bombs, open, lock = false, round = 0;
    root.innerHTML = `<div class="g-pick"><div class="ph">연 칸 <b id="tt">${total}</b></div><div class="muted tip">숫자 = 둘레 8칸에 숨은 지뢰 수 · 💣는 피하세요!</div>
      <div class="mn-grid" id="mg"></div><div class="rh-msg" id="mm">&nbsp;</div></div>`;
    const mg = $('#mg'), mm = $('#mm');
    const nb = (i) => { const r = Math.floor(i / N), c = i % N, out = []; for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) { if (!dr && !dc) continue; const rr = r + dr, cc = c + dc; if (rr >= 0 && cc >= 0 && rr < N && cc < N) out.push(rr * N + cc); } return out; };
    const cnt = (i) => nb(i).filter((j) => bombs.has(j)).length;
    function deal(first) {
      round++; bombs = new Set(); open = new Set();
      const k = Math.min(7, 4 + Math.floor(round / 2));
      while (bombs.size < k) { const b = rnd(0, N * N - 1); if (b !== first && !nb(first).includes(b)) bombs.add(b); }
    }
    function draw() {
      mg.innerHTML = Array.from({ length: N * N }, (_, i) => {
        if (!open.has(i)) return `<button class="mn-c" data-i="${i}"></button>`;
        if (bombs.has(i)) return `<button class="mn-c boom" data-i="${i}">💣</button>`;
        const c = cnt(i); return `<button class="mn-c op n${c}" data-i="${i}">${c || ''}</button>`;
      }).join('');
      if (bombs) root.dataset.b = [...bombs].join(',');
    }
    function reveal(i) {
      const st = [i];
      let gained = 0;
      while (st.length) { const j = st.pop(); if (open.has(j) || bombs.has(j)) continue; open.add(j); gained++; if (!cnt(j)) st.push(...nb(j)); }
      return gained;
    }
    let started = false;
    mg.addEventListener('pointerdown', (e) => {
      const b = e.target.closest('.mn-c');
      if (!b || lock || ctx.ended()) return;
      e.preventDefault();
      const i = Number(b.dataset.i);
      if (!started) { deal(i); started = true; }
      if (open.has(i)) return;
      if (bombs.has(i)) {
        open.add(i); lock = true; vib([100, 50, 150]); mm.textContent = '펑! 새 판으로 가요'; bombs.forEach((x) => open.add(x)); draw();
        setTimeout(() => { lock = false; started = false; open = new Set(); bombs = null; mm.innerHTML = '&nbsp;'; draw(); }, 1100);
        return;
      }
      total += reveal(i); $('#tt').textContent = total; ctx.send(total); vib(8); draw();
      if (open.size === N * N - bombs.size) {
        total += 3; $('#tt').textContent = total; ctx.send(total); lock = true; mm.textContent = '🎉 다 찾았어요! +3';
        setTimeout(() => { lock = false; started = false; open = new Set(); bombs = null; mm.innerHTML = '&nbsp;'; draw(); }, 900);
      }
    });
    open = new Set(); bombs = null; draw();
    const iv = setInterval(() => ctx.send(total), 500);
    return { destroy() { clearInterval(iv); } };
  },

  // 🔢 숫자 합치기 — 밀어서 같은 숫자끼리 합치기
  merge(root, ctx) {
    const N = 4;
    let total = ctx.me().score || 0, b, lock = false;
    root.innerHTML = `<div class="g-pick"><div class="ph">점수 <b id="tt">${total}</b> · 최고 <b id="mx">2</b></div><div class="muted tip">밀거나 버튼을 눌러 <b>같은 숫자</b>를 합쳐요</div>
      <div class="mg-grid" id="mgg"></div><div class="rh-msg" id="mm">&nbsp;</div>
      <div class="sn-pad"><button class="choice" data-d="u">▲</button><button class="choice" data-d="l">◀</button><button class="choice" data-d="d">▼</button><button class="choice" data-d="r">▶</button></div></div>`;
    const grid = $('#mgg'), mm = $('#mm');
    const add = () => { const e = b.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0); if (e.length) b[e[rnd(0, e.length - 1)]] = Math.random() < 0.85 ? 2 : 4; };
    const reset = () => { b = Array(N * N).fill(0); add(); add(); draw(); };
    function draw() {
      grid.innerHTML = b.map((v) => `<div class="mg-t v${Math.min(v, 2048)}">${v || ''}</div>`).join('');
      $('#mx').textContent = Math.max(...b); root.dataset.b = b.join(',');
    }
    function line(d, k) { return Array.from({ length: N }, (_, j) => (d === 'l' ? k * N + j : d === 'r' ? k * N + (N - 1 - j) : d === 'u' ? j * N + k : (N - 1 - j) * N + k)); }
    function move(d) {
      if (lock || ctx.ended()) return;
      let moved = false, pts = 0;
      for (let k = 0; k < N; k++) {
        const idx = line(d, k), vals = idx.map((i) => b[i]).filter(Boolean), outv = [];
        for (let j = 0; j < vals.length; j++) { if (vals[j] === vals[j + 1]) { const v = vals[j] * 2; outv.push(v); pts += Math.log2(v) - 1; j++; } else outv.push(vals[j]); }
        while (outv.length < N) outv.push(0);
        idx.forEach((i, j) => { if (b[i] !== outv[j]) moved = true; b[i] = outv[j]; });
      }
      if (!moved) return;
      add();
      if (pts) { total += pts; $('#tt').textContent = total; ctx.send(total); vib(10); }
      draw();
      const can = b.includes(0) || b.some((v, i) => (i % N < N - 1 && v === b[i + 1]) || (i + N < N * N && v === b[i + N]));
      if (!can) { lock = true; mm.textContent = '꽉 찼어요! 새 판으로'; setTimeout(() => { lock = false; mm.innerHTML = '&nbsp;'; reset(); }, 1000); }
    }
    root.querySelector('.sn-pad').addEventListener('pointerdown', (e) => { const x = e.target.closest('[data-d]'); if (!x) return; e.preventDefault(); move(x.dataset.d); });
    let sx = 0, sy = 0;
    grid.addEventListener('pointerdown', (e) => { e.preventDefault(); sx = e.clientX; sy = e.clientY; });
    grid.addEventListener('pointerup', (e) => { const dx = e.clientX - sx, dy = e.clientY - sy; if (Math.max(Math.abs(dx), Math.abs(dy)) < 20) return; move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'r' : 'l') : (dy > 0 ? 'd' : 'u')); });
    reset();
    const iv = setInterval(() => ctx.send(total), 500);
    return { destroy() { clearInterval(iv); } };
  },

  // 🔤 성경 초성 — 초성만 보고 성경 인물·성경책 맞히기
  chosung(root, ctx) {
    const P = ['노아', '모세', '다윗', '요나', '다니엘', '요셉', '아브라함', '에스더', '룻', '삼손', '솔로몬', '엘리야', '여호수아', '한나', '베드로',
      '바울', '삭개오', '나사로', '아담', '하와', '이삭', '야곱', '기드온', '사무엘', '사울', '마리아', '디모데', '느헤미야', '엘리사', '스데반'];
    const B = ['창세기', '출애굽기', '레위기', '민수기', '신명기', '사사기', '사무엘상', '열왕기상', '역대상', '에스라', '욥기', '시편', '잠언', '전도서', '이사야',
      '예레미야', '에스겔', '호세아', '마태복음', '마가복음', '누가복음', '요한복음', '사도행전', '로마서', '갈라디아서', '에베소서', '빌립보서', '골로새서', '히브리서', '야고보서', '요한계시록'];
    const CH = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
    const cho = I18N.lang === 'ko'
      ? (s) => [...s].map((c) => { const k = c.charCodeAt(0) - 0xac00; return k >= 0 && k < 11172 ? CH[Math.floor(k / 588)] : c; }).join('')
      : (s) => { const g = graphemes(I18N.t(s)); return g.map((c, i) => (i === 0 || c === ' ' ? c : '_')).join(' '); };   // 다른 언어: 첫 글자 + 빈칸
    let total = ctx.me().score || 0, lock = false, last = '', ans = '';
    root.innerHTML = `<div class="g-pick"><div class="ph">맞힌 개수 <b id="tt">${total}</b></div>
      <div class="chs-kind" id="ck"></div><div class="chs-q" id="cq"></div><div class="chs-ch" id="cc"></div><div class="rh-msg" id="cm">&nbsp;</div></div>`;
    function gen() {
      const list = Math.random() < 0.5 ? P : B;
      do { ans = list[rnd(0, list.length - 1)]; } while (ans === last);
      last = ans;
      const others = list.filter((w) => w !== ans && cho(w) !== cho(ans)).sort((a, b) => Math.abs(a.length - ans.length) - Math.abs(b.length - ans.length) + (Math.random() - 0.5) * 2);
      const opts = [ans, ...others.slice(0, 3)].sort(() => Math.random() - 0.5);
      $('#ck').textContent = list === P ? '👤 성경 인물' : '📖 성경책';
      $('#cq').textContent = cho(ans);
      $('#cc').innerHTML = opts.map((o) => `<button class="choice chs-o" data-n="${o}">${o}</button>`).join('');
      root.dataset.a = ans;
    }
    $('#cc').addEventListener('pointerdown', (e) => {
      const b = e.target.closest('.chs-o');
      if (!b || lock || ctx.ended()) return;
      e.preventDefault();
      if (b.dataset.n === ans) { total++; $('#tt').textContent = total; ctx.send(total); vib(15); gen(); }
      else { lock = true; b.classList.add('miss'); vib(150); $('#cm').textContent = `정답: ${ans}`;
        setTimeout(() => { lock = false; $('#cm').innerHTML = '&nbsp;'; gen(); }, 1100); }
    });
    gen();
    const iv = setInterval(() => ctx.send(total), 500);
    return { destroy() { clearInterval(iv); } };
  },

  // 📜 말씀 퍼즐 — 섞인 낱말을 성경 구절 순서대로 누르기 (개역한글)
  verse(root, ctx) {
    const V = [
      ['태초에 하나님이 천지를 창조하시니라', '창세기 1:1'], ['여호와는 나의 목자시니 내가 부족함이 없으리로다', '시편 23:1'],
      ['항상 기뻐하라 쉬지 말고 기도하라 범사에 감사하라', '데살로니가전서 5:16-18'], ['너희는 세상의 빛이라', '마태복음 5:14'],
      ['내게 능력 주시는 자 안에서 내가 모든 것을 할 수 있느니라', '빌립보서 4:13'], ['수고하고 무거운 짐 진 자들아 다 내게로 오라', '마태복음 11:28'],
      ['나는 길이요 진리요 생명이니', '요한복음 14:6'], ['주 예수를 믿으라 그리하면 너와 네 집이 구원을 얻으리라', '사도행전 16:31'],
      ['믿음은 바라는 것들의 실상이요 보지 못하는 것들의 증거니', '히브리서 11:1'], ['너희는 먼저 그의 나라와 그의 의를 구하라', '마태복음 6:33'],
      ['여호와를 경외하는 것이 지식의 근본이어늘', '잠언 1:7'], ['사랑은 오래 참고 사랑은 온유하며', '고린도전서 13:4'],
      ['예수 그리스도는 어제나 오늘이나 영원토록 동일하시니라', '히브리서 13:8'], ['너의 행사를 여호와께 맡기라', '잠언 16:3'],
    ];
    let total = ctx.me().score || 0, cur = -1, words = [], pos = 0, lock = false;
    root.innerHTML = `<div class="g-pick"><div class="ph">맞춘 낱말 <b id="tt">${total}</b></div>
      <div class="vs-ref" id="vr"></div><div class="vs-line" id="vl" translate="no"></div><div class="vs-pool" id="vp" translate="no"></div><div class="rh-msg" id="vm">&nbsp;</div></div>`;
    function gen() {
      let i; do { i = rnd(0, V.length - 1); } while (i === cur); cur = i;
      const vt = I18N.lang === 'ko' ? null : I18N.has(V[i][0]);
      words = vt ? (vt.includes('|') ? vt.split('|') : vt.split(' ')).map((w) => w.trim()).filter(Boolean) : V[i][0].split(' '); pos = 0;
      $('#vr').textContent = V[i][1];
      $('#vl').innerHTML = words.map(() => '<span class="vs-w"></span>').join('');
      const order = words.map((w, k) => k).sort(() => Math.random() - 0.5);
      $('#vp').innerHTML = order.map((k) => `<button class="vs-b" data-w="${words[k]}">${words[k]}</button>`).join('');
      root.dataset.next = words[0];
    }
    $('#vp').addEventListener('pointerdown', (e) => {
      const b = e.target.closest('.vs-b');
      if (!b || lock || b.disabled || ctx.ended()) return;
      e.preventDefault();
      if (b.dataset.w === words[pos]) {
        b.disabled = true; $('#vl').children[pos].textContent = words[pos]; $('#vl').children[pos].classList.add('on');
        pos++; total++; $('#tt').textContent = total; ctx.send(total); vib(10);
        root.dataset.next = words[pos] || '';
        if (pos >= words.length) { lock = true; $('#vm').textContent = '🎉 다 맞췄어요!'; setTimeout(() => { lock = false; $('#vm').innerHTML = '&nbsp;'; gen(); }, 900); }
      } else { lock = true; b.classList.add('miss'); vib(150); $('#vm').textContent = '다음 낱말이 아니에요';
        setTimeout(() => { lock = false; b.classList.remove('miss'); $('#vm').innerHTML = '&nbsp;'; }, 700); }
    });
    gen();
    const iv = setInterval(() => ctx.send(total), 500);
    return { destroy() { clearInterval(iv); } };
  },

  // 🕐 시계 읽기 — 바늘 시계를 보고 몇 시 몇 분인지 고르기
  clock(root, ctx) {
    let total = ctx.me().score || 0, lock = false, ans = '';
    root.innerHTML = `<div class="g-pick"><div class="ph">맞힌 개수 <b id="tt">${total}</b></div>
      <svg class="clk" id="ck" viewBox="-110 -110 220 220"></svg><div class="choices clk-ch" id="kc"></div><div class="rh-msg" id="km">&nbsp;</div></div>`;
    const fmt = (h, m) => `${h}시${m ? ` ${m}분` : ''}`;
    let ticks = '';
    for (let i = 0; i < 60; i++) { const a = (i * 6 * Math.PI) / 180, r1 = i % 5 ? 92 : 84; ticks += `<line x1="${Math.sin(a) * r1}" y1="${-Math.cos(a) * r1}" x2="${Math.sin(a) * 98}" y2="${-Math.cos(a) * 98}" stroke="#334155" stroke-width="${i % 5 ? 2 : 5}"/>`; }
    for (let i = 1; i <= 12; i++) { const a = (i * 30 * Math.PI) / 180; ticks += `<text x="${Math.sin(a) * 70}" y="${-Math.cos(a) * 70 + 8}" text-anchor="middle" font-size="22" font-weight="900" fill="#1e293b">${i}</text>`; }
    function gen() {
      const h = rnd(1, 12), m = total < 4 ? (Math.random() < 0.5 ? 0 : 30) : rnd(0, 11) * 5;
      ans = fmt(h, m);
      const set = new Set([ans]);
      const cand = [[h % 12 + 1, m], [(h + 10) % 12 + 1, m], [h, (m + 30) % 60], [m / 5 || 12, (h % 12) * 5], [h, (m + 5) % 60], [h, (m + 55) % 60]];
      for (const [a, b] of cand.sort(() => Math.random() - 0.5)) { if (set.size >= 4) break; set.add(fmt(a, b)); }
      const opts = [...set].sort(() => Math.random() - 0.5);
      const ha = ((h % 12) + m / 60) * 30, ma = m * 6;
      $('#ck').innerHTML = `<circle r="104" fill="#fff" stroke="var(--team)" stroke-width="8"/>${ticks}
        <line x1="0" y1="0" x2="0" y2="-48" stroke="#111827" stroke-width="10" stroke-linecap="round" transform="rotate(${ha})"/>
        <line x1="0" y1="0" x2="0" y2="-80" stroke="#ef4444" stroke-width="6" stroke-linecap="round" transform="rotate(${ma})"/><circle r="8" fill="#111827"/>`;
      $('#kc').innerHTML = opts.map((o) => `<button class="choice clk-o" data-n="${o}">${o}</button>`).join('');
      root.dataset.a = ans;
    }
    $('#kc').addEventListener('pointerdown', (e) => {
      const b = e.target.closest('.clk-o');
      if (!b || lock || ctx.ended()) return;
      e.preventDefault();
      if (b.dataset.n === ans) { total++; $('#tt').textContent = total; ctx.send(total); vib(15); gen(); }
      else { lock = true; b.classList.add('miss'); vib(150); $('#km').textContent = `정답: ${ans}`;
        setTimeout(() => { lock = false; $('#km').innerHTML = '&nbsp;'; gen(); }, 1100); }
    });
    gen();
    const iv = setInterval(() => ctx.send(total), 500);
    return { destroy() { clearInterval(iv); } };
  },

  // 🔟 10 만들기 — 더해서 10이 되는 두 숫자를 차례로 누르기
  ten(root, ctx) {
    const N = 16;
    let total = ctx.me().score || 0, b = [], sel = -1, lock = false;
    root.innerHTML = `<div class="g-pick"><div class="ph">만든 10 <b id="tt">${total}</b></div><div class="muted tip">두 숫자를 눌러 <b>합이 10</b>이 되게!</div>
      <div class="tn-grid" id="tg2"></div><div class="rh-msg" id="tm">&nbsp;</div></div>`;
    const pairs = () => { const out = []; for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) if (b[i] + b[j] === 10) out.push([i, j]); return out; };
    function fix() { // 짝이 2개보다 적으면 한 칸을 다른 칸의 짝으로 바꿈
      let guard = 0;
      while (pairs().length < 2 && guard++ < 20) { const i = rnd(0, N - 1); let j; do { j = rnd(0, N - 1); } while (j === i); b[j] = 10 - b[i]; }
    }
    function draw() {
      $('#tg2').innerHTML = b.map((v, i) => `<button class="tn-c ${i === sel ? 'on' : ''}" data-i="${i}">${v}</button>`).join('');
      root.dataset.p = JSON.stringify(pairs()[0] || []);
    }
    b = Array.from({ length: N }, () => rnd(1, 9)); fix(); draw();
    $('#tg2').addEventListener('pointerdown', (e) => {
      const c = e.target.closest('.tn-c');
      if (!c || lock || ctx.ended()) return;
      e.preventDefault();
      const i = Number(c.dataset.i);
      if (sel < 0) { sel = i; draw(); return; }
      if (sel === i) { sel = -1; draw(); return; }
      if (b[sel] + b[i] === 10) {
        total++; $('#tt').textContent = total; ctx.send(total); vib(15);
        b[sel] = rnd(1, 9); b[i] = rnd(1, 9); sel = -1; fix(); draw();
      } else {
        lock = true; vib(150); $('#tm').textContent = `${b[sel]} + ${b[i]} = ${b[sel] + b[i]}`; c.classList.add('miss');
        setTimeout(() => { lock = false; sel = -1; $('#tm').innerHTML = '&nbsp;'; draw(); }, 700);
      }
    });
    const iv = setInterval(() => ctx.send(total), 500);
    return { destroy() { clearInterval(iv); } };
  },

  // 🎴 카드 뒤집기 — 두 장씩 뒤집어 같은 그림 짝 찾기
  flip(root, ctx) {
    const E = ['🍎', '🍌', '🍇', '🍓', '🐶', '🐱', '🐸', '🐟', '⭐', '🌈', '🚗', '⚽', '🎈', '🍰', '🌻', '🐢'];
    let total = ctx.me().score || 0, cards = [], open = [], lock = false;
    root.innerHTML = `<div class="g-pick"><div class="ph">찾은 짝 <b id="tt">${total}</b></div><div class="fp-grid" id="fg"></div><div class="rh-msg" id="fm">&nbsp;</div></div>`;
    function deal() {
      const pick = E.slice().sort(() => Math.random() - 0.5).slice(0, 8);
      cards = [...pick, ...pick].sort(() => Math.random() - 0.5).map((e) => ({ e, up: false, done: false }));
      open = []; draw();
      root.dataset.m = cards.map((c) => c.e).join(',');
    }
    function draw() { $('#fg').innerHTML = cards.map((c, i) => `<button class="fp-c ${c.up || c.done ? 'up' : ''} ${c.done ? 'done' : ''}" data-i="${i}">${c.up || c.done ? c.e : ''}</button>`).join(''); }
    $('#fg').addEventListener('pointerdown', (e) => {
      const el = e.target.closest('.fp-c');
      if (!el || lock || ctx.ended()) return;
      e.preventDefault();
      const c = cards[Number(el.dataset.i)];
      if (c.up || c.done) return;
      c.up = true; open.push(c); draw(); vib(8);
      if (open.length < 2) return;
      const [a, b2] = open; open = [];
      if (a.e === b2.e) {
        a.done = b2.done = true; a.up = b2.up = false; total++; $('#tt').textContent = total; ctx.send(total); vib(20); draw();
        if (cards.every((x) => x.done)) { total += 2; $('#tt').textContent = total; ctx.send(total); lock = true; $('#fm').textContent = '🎉 다 찾았어요! +2';
          setTimeout(() => { lock = false; $('#fm').innerHTML = '&nbsp;'; deal(); }, 900); }
      } else { lock = true; setTimeout(() => { a.up = b2.up = false; lock = false; draw(); }, 750); }
    });
    deal();
    const iv = setInterval(() => ctx.send(total), 500);
    return { destroy() { clearInterval(iv); } };
  },

  // 🟦 칸 기억하기 — 잠깐 켜진 칸들을 기억했다가 똑같이 누르기
  grid(root, ctx) {
    // 난이도: 4칸부터 시작 · 다 맞히면 +1칸 · 7칸부터 5×5 판, 10칸부터 6×6 판 · 칸이 많을수록 보여 주는 시간이 짧아짐
    let total = ctx.me().score || 0, n = 4, targets = new Set(), got = new Set(), state = 'wait', timers = [], side = 0, cells = [];
    root.innerHTML = `<div class="g-pick"><div class="ph">맞힌 칸 <b id="tt">${total}</b> · <span id="gn">4</span>칸 기억</div><div class="rh-msg" id="gm">잘 보세요!</div>
      <div class="gr-grid" id="gg"></div></div>`;
    const gg = $('#gg'), gm = $('#gm');
    const later = (f, ms) => timers.push(setTimeout(f, ms));
    function board(k) {
      if (k === side) return;
      side = k; gg.style.gridTemplateColumns = `repeat(${k}, 1fr)`; gg.style.gap = k >= 6 ? '5px' : k === 5 ? '6px' : '8px';
      gg.innerHTML = Array.from({ length: k * k }, (_, i) => `<button class="gr-c" data-i="${i}"></button>`).join('');
      cells = [...gg.querySelectorAll('.gr-c')];
    }
    function round() {
      board(n >= 10 ? 6 : n >= 7 ? 5 : 4);
      const N = side * side;
      targets = new Set(); got = new Set();
      while (targets.size < n) targets.add(rnd(0, N - 1));
      cells.forEach((c, i) => { c.className = 'gr-c' + (targets.has(i) ? ' lit' : ''); });
      state = 'show'; root.dataset.s = 'show'; root.dataset.t = [...targets].join(','); gm.textContent = '잘 보세요!'; $('#gn').textContent = n;
      const look = Math.max(700, 1500 - (n - 4) * 90);   // 4칸 1.5초 → 12칸 0.78초
      later(() => { cells.forEach((c) => c.classList.remove('lit')); state = 'input'; root.dataset.s = 'input'; gm.textContent = '켜졌던 칸을 누르세요'; }, look);
    }
    gg.addEventListener('pointerdown', (e) => {
      const c = e.target.closest('.gr-c');
      if (!c || state !== 'input' || ctx.ended()) return;
      e.preventDefault();
      const i = Number(c.dataset.i);
      if (got.has(i)) return;
      if (targets.has(i)) {
        got.add(i); c.classList.add('ok'); total++; $('#tt').textContent = total; ctx.send(total); vib(10);
        if (got.size === targets.size) { state = 'wait'; gm.textContent = '🎉 다 맞혔어요!'; n = Math.min(14, n + 1); later(round, 700); }
      } else {
        state = 'wait'; c.classList.add('miss'); vib(150); gm.textContent = '아쉬워요! 여기였어요';
        targets.forEach((t) => { if (!got.has(t)) cells[t].classList.add('lit'); });
        n = Math.max(4, n - 2); later(round, 1300);   // 틀리면 두 칸 줄어듦
      }
    });
    later(round, 400);
    const iv = setInterval(() => ctx.send(total), 500);
    return { destroy() { clearInterval(iv); timers.forEach(clearTimeout); } };
  },

  // 🎰 슬롯 멈추기 — 돌아가는 세 칸을 ⭐에서 멈추기
  slot(root, ctx) {
    const SYM = ['⭐', '🍎', '🍇', '🔔', '🍋', '💎', '🍒'];
    let total = ctx.me().score || 0, idx = [0, 0, 0], stopped = 0, speed = 230, raf = 0, last = performance.now(), acc = [0, 0, 0], lock = false, rounds = 0;
    root.innerHTML = `<div class="g-pick"><div class="ph">점수 <b id="tt">${total}</b></div><div class="muted tip">⭐에서 멈추면 1점 · 세 칸 모두 ⭐면 +2</div>
      <div class="slt-box" id="sb">${[0, 1, 2].map((k) => `<div class="slt-r" id="r${k}"><i></i><b></b><i></i></div>`).join('')}</div>
      <div class="rh-msg" id="sm">&nbsp;</div><button class="choice slt-go" id="sg">멈춤!</button></div>`;
    const reels = [0, 1, 2].map((k) => $('#r' + k));
    idx = [rnd(0, 6), rnd(0, 6), rnd(0, 6)];
    function draw() {
      reels.forEach((r, k) => { const L = SYM.length; r.children[0].textContent = SYM[(idx[k] + L - 1) % L]; r.children[1].textContent = SYM[idx[k]]; r.children[2].textContent = SYM[(idx[k] + 1) % L];
        r.classList.toggle('stop', k < stopped); r.classList.toggle('win', k < stopped && SYM[idx[k]] === '⭐'); });
      root.dataset.cur = stopped < 3 ? SYM[idx[stopped]] : '';
    }
    function step() {
      raf = requestAnimationFrame(step);
      const t = performance.now(), dt = t - last; last = t;
      if (ctx.ended()) return;
      for (let k = stopped; k < 3; k++) { acc[k] += dt; const sp = speed + k * 25; while (acc[k] >= sp) { acc[k] -= sp; idx[k] = (idx[k] + 1) % SYM.length; } }
      draw();
    }
    $('#sg').addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (lock || ctx.ended() || stopped >= 3) return;
      stopped++; vib(20); draw();
      if (stopped === 3) {
        const stars = idx.filter((i) => SYM[i] === '⭐').length, pts = stars + (stars === 3 ? 2 : 0);
        total += pts; $('#tt').textContent = total; ctx.send(total);
        $('#sm').textContent = stars === 3 ? '🎉 잭팟! +5' : pts ? `⭐ ${stars}개 +${pts}` : '아쉬워요!';
        lock = true; rounds++; speed = Math.max(120, 230 - rounds * 12);
        setTimeout(() => { stopped = 0; lock = false; $('#sm').innerHTML = '&nbsp;'; }, 1000);
      }
    });
    step();
    const iv = setInterval(() => ctx.send(total), 500);
    return { destroy() { cancelAnimationFrame(raf); clearInterval(iv); } };
  },

  // 🎈 풍선 불기 — 꾹 눌러 풍선을 불고, 점선 사이 크기에서 손 떼기 (너무 크면 펑!)
  blow(root, ctx) {
    let total = ctx.me().score || 0, s = 0.15, lo = 0.6, hi = 0.72, holding = false, lock = false, raf = 0, last = performance.now();
    root.innerHTML = `<div class="g-fill"><div class="ph">점수 <b id="tt">${total}</b> · <span id="bm">꾹 눌러 불고, 점선 사이에서 손 떼기!</span></div>
      <div class="blw-stage"><div class="blw-ring o" id="bo"></div><div class="blw-ring i" id="bi"></div><div class="blw-b" id="bb">🎈</div></div>
      <button class="choice blw-go" id="bg">꾹 눌러 불기 💨</button></div>`;
    const bb = $('#bb'), bm = $('#bm');
    function target() { lo = 0.45 + Math.random() * 0.35; hi = lo + 0.12 - Math.min(0.05, total * 0.004); $('#bi').style.setProperty('--k', lo); $('#bo').style.setProperty('--k', hi); root.dataset.t = lo + ',' + hi; }
    function reset() { s = 0.15; bb.textContent = '🎈'; bb.classList.remove('pop'); target(); draw(); }
    function draw() { bb.style.setProperty('--k', s); root.dataset.s = s.toFixed(3); }
    function release() {
      if (!holding) return; holding = false;
      if (lock || ctx.ended()) return;
      let pts = 0;
      if (s >= lo && s <= hi) pts = Math.abs(s - (lo + hi) / 2) < (hi - lo) * 0.2 ? 3 : 2;
      else if (s >= lo - 0.06 && s < lo) pts = 1;
      total += pts; $('#tt').textContent = total; ctx.send(total); vib(pts ? 25 : 80);
      bm.textContent = pts === 3 ? '딱 좋아요! +3' : pts === 2 ? '좋아요! +2' : pts ? '조금 작아요 +1' : '너무 작아요!';
      lock = true; setTimeout(() => { lock = false; reset(); }, 800);
    }
    const bg = $('#bg');
    bg.addEventListener('pointerdown', (e) => { e.preventDefault(); if (lock || ctx.ended()) return; holding = true; });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) bg.addEventListener(ev, release);
    function step() {
      raf = requestAnimationFrame(step);
      const t = performance.now(), dt = Math.min(0.05, (t - last) / 1000); last = t;
      if (!holding || lock || ctx.ended()) return;
      s += dt * (0.18 + s * 0.55);
      if (s >= 1) { holding = false; lock = true; bb.textContent = '💥'; bb.classList.add('pop'); vib([100, 50, 150]); bm.textContent = '펑! 너무 컸어요'; setTimeout(() => { lock = false; reset(); }, 900); }
      draw();
    }
    reset(); step();
    const iv = setInterval(() => ctx.send(total), 500);
    return { destroy() { cancelAnimationFrame(raf); clearInterval(iv); } };
  },

  // 🏓 탁구 — 손가락으로 판을 움직여 공을 계속 받아치기
  pong(root, ctx) {
    const W = 360, H = 520, PW = 96, PY = H - 34, R = 11;
    let total = ctx.me().score || 0, px = W / 2, bx, by, vx, vy, base = 6.5, raf = 0, wait = 0, last = performance.now();
    root.innerHTML = `<div class="g-fill"><div class="ph">받아친 공 <b id="tt">${total}</b> · <span id="pm">판을 좌우로 끌어요</span></div><canvas class="pg-cv" id="pc" width="${W}" height="${H}"></canvas></div>`;
    const cv = $('#pc'), g = cv.getContext('2d'), pm = $('#pm');
    function serve() { bx = rnd(60, W - 60); by = 60; const a = (Math.random() - 0.5) * 1.0; const sp = base + Math.min(3, total * 0.04); vx = Math.sin(a) * sp; vy = Math.cos(a) * sp; }
    const move = (e) => { const r = fitRect(cv); px = Math.max(PW / 2, Math.min(W - PW / 2, (e.clientX - r.left) * (W / r.width))); };
    cv.addEventListener('pointerdown', (e) => { e.preventDefault(); move(e); });
    cv.addEventListener('pointermove', move);
    function draw() {
      g.fillStyle = '#0f766e'; g.fillRect(0, 0, W, H);
      g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 4; g.strokeRect(6, 6, W - 12, H + 20);
      g.setLineDash([10, 10]); g.beginPath(); g.moveTo(W / 2, 6); g.lineTo(W / 2, H); g.stroke(); g.setLineDash([]);
      g.fillStyle = '#facc15'; g.beginPath(); g.roundRect(px - PW / 2, PY, PW, 14, 7); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(bx, by, R, 0, 7); g.fill();
      root.dataset.bx = Math.round(bx); root.dataset.vy = vy > 0 ? 1 : -1;
    }
    function step() {
      raf = requestAnimationFrame(step);
      const t = performance.now(), k = Math.min(2.5, (t - last) / 16.7); last = t;
      if (ctx.ended()) return;
      if (wait > 0) { wait -= k * 16.7; if (wait <= 0) { serve(); pm.textContent = '판을 좌우로 끌어요'; } draw(); return; }
      bx += vx * k; by += vy * k;
      if (bx < R + 6) { bx = R + 6; vx = Math.abs(vx); } if (bx > W - R - 6) { bx = W - R - 6; vx = -Math.abs(vx); }
      if (by < R + 6) { by = R + 6; vy = Math.abs(vy); }
      if (vy > 0 && by + R >= PY && by + R <= PY + 18 && Math.abs(bx - px) <= PW / 2 + R) {
        const off = (bx - px) / (PW / 2), sp = Math.min(15, Math.hypot(vx, vy) * 1.04);
        const a = off * 1.0; vx = Math.sin(a) * sp; vy = -Math.cos(a) * sp; by = PY - R;
        total++; $('#tt').textContent = total; ctx.send(total); vib(12);
      }
      if (by > H + 20) { wait = 800; vib(120); pm.textContent = '놓쳤어요! 다시 갑니다'; }
      draw();
    }
    serve(); draw(); step();
    const iv = setInterval(() => ctx.send(total), 500);
    return { destroy() { cancelAnimationFrame(raf); clearInterval(iv); } };
  },

  // 🎳 볼링 — 공을 위로 쓱 밀어 핀 쓰러뜨리기 (한 판에 두 번)
  bowl(root, ctx) {
    const W = 300, H = 520, BR = 15, PR = 9;
    let total = ctx.me().score || 0, pins = [], ball = null, throwN = 0, raf = 0, last = performance.now(), sx = 0, sy = 0, settle = 0, lock = false, st0 = 0, wind = 0;
    // 변수 ① 바람: 던질 때마다 옆으로 미는 힘이 바뀐다 (화살표로 보임)
    // 변수 ② 미는 빠르기: 빠르게 밀면 곧고 세게, 느리면 약하고 많이 휜다
    const newWind = () => { wind = Math.round((Math.random() * 2 - 1) * 3) * 0.22; };
    root.innerHTML = `<div class="g-fill"><div class="ph">쓰러뜨린 핀 <b id="tt">${total}</b> · <span id="wm">공을 위로 쓱 밀어요</span></div><canvas class="bw-cv" id="wc" width="${W}" height="${H}"></canvas></div>`;
    const cv = $('#wc'), g = cv.getContext('2d'), wm = $('#wm');
    function rack() {
      pins = [];
      const sp = 34, top = 70;
      [[0], [-0.5, 0.5], [-1, 0, 1], [-1.5, -0.5, 0.5, 1.5]].forEach((row, r) => row.forEach((c) => pins.push({ x: W / 2 + c * sp, y: top + (3 - r) * sp * 0.87, down: false, vx: 0, vy: 0 })));
      throwN = 0;
    }
    const newBall = () => { ball = { x: W / 2, y: H - 50, vx: 0, vy: 0, go: false }; newWind(); };
    const pos = (e) => { const r = fitRect(cv); return [(e.clientX - r.left) * (W / r.width), (e.clientY - r.top) * (H / r.height)]; };
    cv.addEventListener('pointerdown', (e) => { e.preventDefault(); [sx, sy] = pos(e); st0 = performance.now(); });
    cv.addEventListener('pointerup', (e) => {
      if (lock || ball.go || ctx.ended()) return;
      const [x, y] = pos(e), dx = x - sx, dy = y - sy;
      if (dy > -30) return;
      const len = Math.hypot(dx, dy), dt = Math.max(40, performance.now() - st0);
      const sp = Math.max(3.2, Math.min(9, (len / dt) * 5.5));   // 손가락 빠르기 → 공 빠르기
      ball.vx = (dx / len) * sp; ball.vy = (dy / len) * sp; ball.sp = sp; ball.go = true; ball.x = Math.max(BR + 30, Math.min(W - BR - 30, sx)); vib(15);
    });
    function knock(p, fx, fy, vx, vy) { p.down = true; p.vx = vx * 0.45 + (p.x - fx) * 0.1; p.vy = vy * 0.45 + (p.y - fy) * 0.1; }
    function draw() {
      g.fillStyle = '#d6a76a'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#c08a4e'; for (let x = 0; x < W; x += 25) g.fillRect(x, 0, 2, H);
      g.fillStyle = '#334155'; g.fillRect(0, 0, 26, H); g.fillRect(W - 26, 0, 26, H);
      // 바람 화살표 (레인 가운데쯤)
      const wn = Math.round(Math.abs(wind) / 0.22);
      g.font = 'bold 22px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = 'rgba(15,23,42,.55)'; g.fillRect(W / 2 - 70, 300, 140, 34);
      g.fillStyle = '#fff'; g.fillText(wn ? (wind < 0 ? '◀'.repeat(wn) + ' 바람' : '바람 ' + '▶'.repeat(wn)) : '바람 없음', W / 2, 318);
      if (!ball.go && !lock) { g.fillStyle = 'rgba(255,255,255,.8)'; g.font = 'bold 13px sans-serif'; g.fillText('빠르게 밀면 곧게 · 느리면 휘어요', W / 2, H - 14); }
      for (const p of pins) { g.fillStyle = p.down ? 'rgba(255,255,255,.35)' : '#fff'; g.beginPath(); g.arc(p.x, p.y, PR, 0, 7); g.fill(); if (!p.down) { g.fillStyle = '#ef4444'; g.fillRect(p.x - PR + 2, p.y - 2, PR * 2 - 4, 4); } }
      g.fillStyle = '#1d4ed8'; g.beginPath(); g.arc(ball.x, ball.y, BR, 0, 7); g.fill();
      g.fillStyle = '#0b1e5b'; for (const [a, b] of [[-4, -4], [3, -5], [0, 2]]) { g.beginPath(); g.arc(ball.x + a, ball.y + b, 2.4, 0, 7); g.fill(); }
      root.dataset.st = JSON.stringify({ ready: !ball.go && !lock, wind, pins: pins.filter((p) => !p.down).map((p) => [Math.round(p.x), Math.round(p.y)]) });
    }
    function step() {
      raf = requestAnimationFrame(step);
      const t = performance.now(), k = Math.min(2.5, (t - last) / 16.7); last = t;
      if (ctx.ended()) return;
      if (ball.go) {
        ball.x += (ball.vx + wind) * k; ball.y += ball.vy * k;
        if (ball.x < 26 + BR || ball.x > W - 26 - BR) { ball.vx = 0; ball.x = Math.max(26 + BR, Math.min(W - 26 - BR, ball.x)); }   // 도랑에 빠지면 곧장 굴러감
        for (const p of pins) if (!p.down && Math.hypot(p.x - ball.x, p.y - ball.y) < BR + PR) { knock(p, ball.x, ball.y, ball.vx, ball.vy); ball.vx += (ball.x - p.x) * 0.04; ball.vy *= 0.96; }
        if (ball.y < -BR) { ball.go = false; ball.y = -100; settle = 700; }
      }
      for (const p of pins) if (p.down && (Math.abs(p.vx) > 0.2 || Math.abs(p.vy) > 0.2)) {
        p.x += p.vx * k; p.y += p.vy * k; p.vx *= 0.93; p.vy *= 0.93;
        for (const q of pins) if (!q.down && Math.hypot(q.x - p.x, q.y - p.y) < PR * 2) knock(q, p.x, p.y, p.vx, p.vy);
      }
      if (settle > 0) {
        settle -= k * 16.7;
        if (settle <= 0) {
          const before = pins.filter((p) => p.counted).length, now = pins.filter((p) => p.down);
          now.forEach((p) => { p.counted = true; });
          const got = now.length - before; throwN++;
          let bonus = 0, msg = got ? `+${got}` : '하나도 못 쓰러뜨렸어요';
          if (now.length === 10) { bonus = throwN === 1 ? 3 : 1; msg = throwN === 1 ? '🎳 스트라이크! +3' : '스페어! +1'; }
          total += got + bonus; $('#tt').textContent = total; ctx.send(total); vib(got ? 25 : 80); wm.textContent = msg;
          lock = true;
          setTimeout(() => { lock = false; if (throwN >= 2 || now.length === 10) rack(); newBall(); wm.textContent = throwN ? '한 번 더!' : '공을 위로 쓱 밀어요'; }, 900);
        }
      }
      draw();
    }
    rack(); newBall(); draw(); step();
    const iv = setInterval(() => ctx.send(total), 500);
    return { destroy() { cancelAnimationFrame(raf); clearInterval(iv); } };
  },

  // ===== 새 게임 10종 (2026-12-11) =====
  // 모든 게임은 root.dataset.ans 에 지금 정답을 적어 둔다 (자동 시험용 · 화면에는 안 보임)

  // 📜 성경 낱말 잇기 — 섞인 글자를 차례대로 눌러 성경 낱말 완성
  anagram(root, ctx) {
    const me = root.__g = {};   // 이 판의 표식 — 화면이 바뀐 뒤 남은 타이머는 아무 일도 안 함
    const WORDS = [
      ['아브라함', '인물'], ['다니엘', '인물'], ['엘리야', '인물'], ['엘리사', '인물'], ['느헤미야', '인물'], ['에스더', '인물'], ['사무엘', '인물'],
      ['솔로몬', '인물'], ['예레미야', '인물'], ['이사야', '인물'], ['여호수아', '인물'], ['바나바', '인물'], ['디모데', '인물'], ['삭개오', '인물'],
      ['니고데모', '인물'], ['세례요한', '인물'], ['드보라', '인물'], ['기드온', '인물'], ['나오미', '인물'], ['르호보암', '인물'],
      ['예루살렘', '장소'], ['베들레헴', '장소'], ['갈릴리', '장소'], ['나사렛', '장소'], ['여리고', '장소'], ['가버나움', '장소'], ['겟세마네', '장소'],
      ['골고다', '장소'], ['시내산', '장소'], ['다메섹', '장소'], ['안디옥', '장소'], ['니느웨', '장소'], ['바벨론', '장소'],
      ['창세기', '성경'], ['출애굽기', '성경'], ['레위기', '성경'], ['민수기', '성경'], ['신명기', '성경'], ['사사기', '성경'], ['마태복음', '성경'],
      ['요한계시록', '성경'], ['사도행전', '성경'], ['로마서', '성경'], ['빌립보서', '성경'],
      ['할렐루야', '말'], ['임마누엘', '말'], ['호산나', '말'], ['오병이어', '말'], ['십계명', '말'], ['언약궤', '말'], ['만나와메추라기', '말'],
    ];
    let total = ctx.me().score || 0, word = '', parts = [], pos = 0, lock = false, bag = [];
    root.innerHTML = `<div class="g-pick"><div class="ph">완성 <b id="tt">${total}</b>개</div>
      <div class="muted tip" id="ah"></div><div class="an-slot" id="as" translate="no"></div>
      <div class="an-keys" id="ak" translate="no"></div><div class="rh-msg" id="am">&nbsp;</div></div>`;
    function next() {
      if (!bag.length) bag = shuffle(WORDS.slice());
      const [w, kind] = bag.pop();
      if (I18N.lang === 'ko') { word = w; parts = [...w]; }
      else {
        const t = I18N.has(w);
        const g = t ? graphemes(t).filter((c) => c.trim()) : [];
        if ((!t || g.length < 2 || g.length > 10) && (next.n = (next.n || 0) + 1) < 120) return next();   // 번역이 없거나 너무 길면 건너뜀
        next.n = 0;
        if (t && g.length >= 2) { word = I18N.lang === 'en' ? t.toUpperCase() : t; parts = I18N.lang === 'en' ? g.map((c) => c.toUpperCase()) : g; } else { word = w; parts = [...w]; }
      }
      pos = 0;
      let keys = shuffle(parts.map((c, i) => ({ c, i })));
      if (keys.map((k) => k.c).join('') === word && parts.length > 1) keys = keys.reverse();
      $('#ah').innerHTML = `<b>${kind}</b> · ${parts.length}글자`;
      $('#ak').innerHTML = keys.map((k) => `<button class="an-k" data-c="${k.c}">${k.c}</button>`).join('');
      draw();
    }
    function draw() {
      $('#as').innerHTML = parts.map((c, i) => `<span class="${i < pos ? 'on' : ''}">${i < pos ? c : ''}</span>`).join('');
      root.dataset.ans = parts[pos] || '';
    }
    $('#ak').addEventListener('pointerdown', (e) => {
      const b = e.target.closest('.an-k:not(.used)');
      if (!b || lock || ctx.ended()) return;
      e.preventDefault();
      if (b.dataset.c === parts[pos]) {
        b.classList.add('used'); pos++; vib(8); draw();
        if (pos === parts.length) {
          total++; $('#tt').textContent = total; ctx.send(total); vib([20, 30, 20]);
          lock = true; $('#am').textContent = `✨ ${word}!`;
          setTimeout(() => { if (root.__g !== me) return; lock = false; $('#am').innerHTML = '&nbsp;'; next(); }, 700);
        }
      } else {
        lock = true; b.classList.add('miss'); vib(120);
        setTimeout(() => { if (root.__g !== me) return; lock = false; b.classList.remove('miss'); }, 500);
      }
    });
    next();
    const iv = setInterval(() => ctx.send(total), 500);
    return { destroy() { clearInterval(iv); } };
  },

  // 🧭 화살표 기억 — 하나씩 나오는 화살표 순서를 기억했다가 똑같이 누르기
  arrowseq(root, ctx) {
    const me = root.__g = {};   // 이 판의 표식 — 화면이 바뀐 뒤 남은 타이머는 아무 일도 안 함
    const AR = ['⬆️', '➡️', '⬇️', '⬅️'];
    let total = ctx.me().score || 0, len = 3, seq = [], pos = 0, state = 'wait', timers = [];
    root.innerHTML = `<div class="g-pick"><div class="ph">점수 <b id="tt">${total}</b> · <span id="ln">3</span>개</div>
      <div class="as-show" id="sw">👀</div><div class="rh-msg" id="sm">잘 보세요!</div>
      <div class="as-pad" id="pd">${[0, 1, 2, 3].map((d) => `<button class="choice" data-d="${d}">${AR[d]}</button>`).join('')}</div></div>`;
    const sw = $('#sw'), sm = $('#sm'), later = (f, ms) => timers.push(setTimeout(f, ms));
    function round() {
      seq = Array.from({ length: len }, () => rnd(0, 3)); pos = 0; state = 'show'; $('#ln').textContent = len; sm.textContent = '잘 보세요!';
      root.dataset.ans = '';
      const gap = Math.max(380, 650 - len * 25);
      seq.forEach((d, k) => {
        later(() => { sw.textContent = AR[d]; sw.classList.remove('pop'); void sw.offsetWidth; sw.classList.add('pop'); }, 400 + k * gap);
        later(() => { sw.textContent = '·'; }, 400 + k * gap + gap * 0.7);
      });
      later(() => { state = 'input'; sw.textContent = '❓'; sm.textContent = '순서대로 누르세요!'; root.dataset.ans = seq[0]; }, 400 + len * gap);
    }
    $('#pd').addEventListener('pointerdown', (e) => {
      const b = e.target.closest('[data-d]');
      if (!b || state !== 'input' || ctx.ended()) return;
      e.preventDefault();
      const d = Number(b.dataset.d);
      if (d === seq[pos]) {
        pos++; vib(8); sw.textContent = AR[d]; root.dataset.ans = pos < len ? seq[pos] : '';
        if (pos === len) { state = 'wait'; total += len; $('#tt').textContent = total; ctx.send(total); sm.textContent = `🎉 +${len}점!`; vib([20, 30, 20]); len = Math.min(12, len + 1); later(round, 800); }
      } else {
        state = 'wait'; vib(150); b.classList.add('miss'); setTimeout(() => b.classList.remove('miss'), 400);
        sm.textContent = '아쉬워요! ' + seq.map((x) => AR[x]).join(''); len = Math.max(3, len - 1); later(round, 1600);
      }
    });
    later(round, 300);
    const iv = setInterval(() => ctx.send(total), 500);
    return { destroy() { clearInterval(iv); timers.forEach(clearTimeout); } };
  },

  // ⚖️ 숫자 저울 — 두 쪽 덧셈 중 더 큰(무거운) 쪽 누르기
  scale(root, ctx) {
    const me = root.__g = {};   // 이 판의 표식 — 화면이 바뀐 뒤 남은 타이머는 아무 일도 안 함
    let total = ctx.me().score || 0, L = 0, R = 0, lock = false, streak = 0;
    root.innerHTML = `<div class="g-pick"><div class="ph">맞힘 <b id="tt">${total}</b></div><div class="muted tip">합이 <b>더 큰 쪽</b>을 누르세요</div>
      <div class="sc-row"><button class="sc-pan" data-s="L" id="pl"></button><button class="sc-pan" data-s="R" id="pr"></button></div>
      <div class="sc-beam" id="bm">⚖️</div><div class="rh-msg" id="sm">&nbsp;</div></div>`;
    const terms = (k, mx) => Array.from({ length: k }, () => rnd(1, mx));
    function next() {
      const k = streak < 5 ? 2 : streak < 12 ? 3 : 4, mx = streak < 5 ? 9 : 15;
      let a, b;
      do { a = terms(k, mx); b = terms(k, mx); L = a.reduce((x, y) => x + y); R = b.reduce((x, y) => x + y); } while (L === R || Math.abs(L - R) > 6);
      $('#pl').textContent = a.join(' + '); $('#pr').textContent = b.join(' + ');
      $('#bm').style.transform = 'none'; root.dataset.ans = L > R ? 'L' : 'R';
    }
    $('.sc-row').addEventListener('pointerdown', (e) => {
      const b = e.target.closest('.sc-pan');
      if (!b || lock || ctx.ended()) return;
      e.preventDefault();
      const ok = (b.dataset.s === 'L') === (L > R);
      $('#bm').style.transform = `rotate(${L > R ? -14 : 14}deg)`;
      $('#sm').textContent = `${L} : ${R}`;
      if (ok) { total++; streak++; $('#tt').textContent = total; ctx.send(total); vib(10); lock = true; setTimeout(() => { if (root.__g !== me) return; lock = false; next(); }, 350); }
      else { streak = Math.max(0, streak - 3); vib(150); b.classList.add('miss'); lock = true; setTimeout(() => { if (root.__g !== me) return; lock = false; b.classList.remove('miss'); next(); }, 900); }
    });
    next();
    const iv = setInterval(() => ctx.send(total), 500);
    return { destroy() { clearInterval(iv); } };
  },

  // 🪙 동전 세기 — 동전을 모두 더한 금액 고르기
  coins(root, ctx) {
    const me = root.__g = {};   // 이 판의 표식 — 화면이 바뀐 뒤 남은 타이머는 아무 일도 안 함
    const C = [10, 50, 100, 500];
    let total = ctx.me().score || 0, sum = 0, lock = false, lv = 0;
    root.innerHTML = `<div class="g-pick"><div class="ph">맞힘 <b id="tt">${total}</b></div><div class="muted tip">동전을 모두 더하면 얼마?</div>
      <div class="cn-box" id="cb"></div><div class="choices" id="cc"></div><div class="rh-msg" id="sm">&nbsp;</div></div>`;
    function next() {
      const n = Math.min(9, 3 + Math.floor(lv / 2));
      const list = Array.from({ length: n }, () => C[rnd(lv < 2 ? 1 : 0, 3)]).sort((a, b) => b - a);
      sum = list.reduce((a, b) => a + b);
      $('#cb').innerHTML = shuffle(list.slice()).map((v) => `<span class="cn c${v}">${v}</span>`).join('');
      const opts = new Set([sum]);
      while (opts.size < 4) { const d = [10, 40, 50, 100, 400, 500][rnd(0, 5)] * (Math.random() < 0.5 ? -1 : 1); if (sum + d > 0) opts.add(sum + d); }
      $('#cc').innerHTML = shuffle([...opts]).map((v) => `<button class="choice cn-ch" data-v="${v}">${v.toLocaleString()}원</button>`).join('');
      root.dataset.ans = sum;
    }
    $('#cc').addEventListener('pointerdown', (e) => {
      const b = e.target.closest('[data-v]');
      if (!b || lock || ctx.ended()) return;
      e.preventDefault();
      if (Number(b.dataset.v) === sum) { total++; lv++; $('#tt').textContent = total; ctx.send(total); vib(12); $('#sm').innerHTML = '&nbsp;'; next(); }
      else { lock = true; vib(150); b.classList.add('miss'); $('#sm').textContent = `${sum.toLocaleString()}원이었어요`; lv = Math.max(0, lv - 2);
        setTimeout(() => { if (root.__g !== me) return; lock = false; $('#sm').innerHTML = '&nbsp;'; next(); }, 1100); }
    });
    next();
    const iv = setInterval(() => ctx.send(total), 500);
    return { destroy() { clearInterval(iv); } };
  },

  // 👤 그림자 맞히기 — 검은 그림자를 보고 어떤 그림인지 고르기
  shadow(root, ctx) {
    const me = root.__g = {};   // 이 판의 표식 — 화면이 바뀐 뒤 남은 타이머는 아무 일도 안 함
    const E = ['🐘', '🦒', '🐢', '🐇', '🦀', '🐙', '🦋', '🐌', '🐓', '🦆', '🐬', '🐳', '🐎', '🐄', '🐖', '🐑', '🦌', '🦔', '🦜', '🐧', '🌵', '🌲', '🍄', '🍎', '🍌', '🍇', '🍐', '🎸', '🎺', '🚲', '🚁', '✈️', '🚀', '⚓', '🔑', '✂️', '☂️', '🎩', '👟', '🏠', '⛪', '🔔', '🪁', '🧸', '🐪', '🦕', '🐿️', '🦉', '🐍', '🦈'];
    let total = ctx.me().score || 0, ans = '', lock = false, n = 0;
    root.innerHTML = `<div class="g-pick"><div class="ph">맞힘 <b id="tt">${total}</b></div><div class="muted tip">이 그림자는 무엇일까요?</div>
      <div class="sh-big" id="sb"></div><div class="choices" id="sc"></div><div class="rh-msg" id="sm">&nbsp;</div></div>`;
    function next() {
      const pick = shuffle(E.slice()).slice(0, 4); ans = pick[0];
      const sb = $('#sb'); sb.textContent = ans; sb.classList.remove('show');
      sb.style.transform = n > 6 ? `rotate(${rnd(-50, 50)}deg) scale(${(0.7 + Math.random() * 0.5).toFixed(2)})` : 'none';   // 갈수록 돌리고 크기를 바꿈
      $('#sc').innerHTML = shuffle(pick).map((e) => `<button class="choice" data-e="${e}">${e}</button>`).join('');
      root.dataset.ans = ans;
    }
    $('#sc').addEventListener('pointerdown', (e) => {
      const b = e.target.closest('[data-e]');
      if (!b || lock || ctx.ended()) return;
      e.preventDefault(); lock = true; $('#sb').classList.add('show');
      if (b.dataset.e === ans) { total++; n++; $('#tt').textContent = total; ctx.send(total); vib(12); setTimeout(() => { if (root.__g !== me) return; lock = false; next(); }, 380); }
      else { vib(150); b.classList.add('miss'); setTimeout(() => { if (root.__g !== me) return; lock = false; next(); }, 1000); }
    });
    next();
    const iv = setInterval(() => ctx.send(total), 500);
    return { destroy() { clearInterval(iv); } };
  },

  // 🐟 가운데 물고기 — 여러 마리 중 가운데 물고기가 보는 쪽 누르기
  flanker(root, ctx) {
    const me = root.__g = {};   // 이 판의 표식 — 화면이 바뀐 뒤 남은 타이머는 아무 일도 안 함
    let total = ctx.me().score || 0, dir = 0, lock = false, k = 0;
    root.innerHTML = `<div class="g-pick"><div class="ph">맞힘 <b id="tt">${total}</b></div><div class="muted tip"><b>가운데</b> 물고기가 보는 쪽!</div>
      <div class="fl-row" id="fr"></div>
      <div class="choices"><button class="choice" data-d="0">◀ 왼쪽</button><button class="choice" data-d="1">오른쪽 ▶</button></div><div class="rh-msg" id="sm">&nbsp;</div></div>`;
    function next() {
      dir = rnd(0, 1); const same = Math.random() < 0.35, n = k < 8 ? 5 : 7, mid = (n - 1) / 2;
      $('#fr').innerHTML = Array.from({ length: n }, (_, i) => { const d = i === mid || same ? dir : 1 - dir; return `<span class="${d ? 'r' : ''}">🐟</span>`; }).join('');
      $('#fr').style.transform = `translateX(${rnd(-14, 14)}%)`;
      root.dataset.ans = dir;
    }
    root.querySelector('.choices').addEventListener('pointerdown', (e) => {
      const b = e.target.closest('[data-d]');
      if (!b || lock || ctx.ended()) return;
      e.preventDefault();
      if (Number(b.dataset.d) === dir) { total++; k++; $('#tt').textContent = total; ctx.send(total); vib(8); next(); }
      else { lock = true; vib(150); b.classList.add('miss'); $('#sm').textContent = '가운데를 잘 봐요!'; setTimeout(() => { if (root.__g !== me) return; lock = false; b.classList.remove('miss'); $('#sm').innerHTML = '&nbsp;'; next(); }, 800); }
    });
    next();
    const iv = setInterval(() => ctx.send(total), 500);
    return { destroy() { clearInterval(iv); } };
  },

  // 📏 더 긴 막대 — 위아래 막대 중 더 긴 것 누르기 (갈수록 차이가 작아짐)
  longer(root, ctx) {
    const me = root.__g = {};   // 이 판의 표식 — 화면이 바뀐 뒤 남은 타이머는 아무 일도 안 함
    let total = ctx.me().score || 0, ans = 0, lock = false, k = 0;
    root.innerHTML = `<div class="g-pick"><div class="ph">맞힘 <b id="tt">${total}</b></div><div class="muted tip">더 <b>긴</b> 막대를 누르세요</div>
      <div class="lg-box" id="lb"><button class="lg-bar" data-i="0"><i></i></button><button class="lg-bar" data-i="1"><i></i></button></div>
      <div class="rh-msg" id="sm">&nbsp;</div></div>`;
    const bars = [...root.querySelectorAll('.lg-bar i')];
    function next() {
      const diff = Math.max(3, 22 - k * 1.2), base = rnd(40, 70);
      ans = rnd(0, 1);
      const w = [base, base]; w[ans] = base + diff;
      bars.forEach((b, i) => { b.style.width = w[i] + '%'; b.style.marginLeft = rnd(0, Math.max(0, 96 - w[i])) + '%'; b.style.background = `hsl(${rnd(0, 360)} 70% 55%)`; });
      root.dataset.ans = ans;
    }
    $('#lb').addEventListener('pointerdown', (e) => {
      const b = e.target.closest('.lg-bar');
      if (!b || lock || ctx.ended()) return;
      e.preventDefault();
      if (Number(b.dataset.i) === ans) { total++; k++; $('#tt').textContent = total; ctx.send(total); vib(8); next(); }
      else { lock = true; vib(150); b.classList.add('miss'); $('#sm').textContent = '아쉬워요!'; k = Math.max(0, k - 3);
        setTimeout(() => { if (root.__g !== me) return; lock = false; b.classList.remove('miss'); $('#sm').innerHTML = '&nbsp;'; next(); }, 800); }
    });
    next();
    const iv = setInterval(() => ctx.send(total), 500);
    return { destroy() { clearInterval(iv); } };
  },

  // 🔢 홀짝 빠르게 — 나온 숫자가 홀수인지 짝수인지 빨리 누르기
  oddeven(root, ctx) {
    const me = root.__g = {};   // 이 판의 표식 — 화면이 바뀐 뒤 남은 타이머는 아무 일도 안 함
    let total = ctx.me().score || 0, v = 0, lock = false;
    root.innerHTML = `<div class="g-pick"><div class="ph">맞힘 <b id="tt">${total}</b></div>
      <div class="oe-num" id="on"></div>
      <div class="choices"><button class="choice oe-o" data-p="1">홀수</button><button class="choice oe-e" data-p="0">짝수</button></div><div class="rh-msg" id="sm">&nbsp;</div></div>`;
    function next() { let n; do { n = rnd(1, total < 15 ? 99 : 999); } while (n === v); v = n; $('#on').textContent = v; root.dataset.ans = v % 2; }
    root.querySelector('.choices').addEventListener('pointerdown', (e) => {
      const b = e.target.closest('[data-p]');
      if (!b || lock || ctx.ended()) return;
      e.preventDefault();
      if (Number(b.dataset.p) === v % 2) { total++; $('#tt').textContent = total; ctx.send(total); vib(6); next(); }
      else { lock = true; vib(150); b.classList.add('miss'); $('#sm').textContent = `${v}은(는) ${v % 2 ? '홀수' : '짝수'}!`;
        setTimeout(() => { if (root.__g !== me) return; lock = false; b.classList.remove('miss'); $('#sm').innerHTML = '&nbsp;'; next(); }, 900); }
    });
    next();
    const iv = setInterval(() => ctx.send(total), 500);
    return { destroy() { clearInterval(iv); } };
  },

  // 🚦 초록불만 눌러 — 초록불일 때만 누르고, 빨간불은 참기
  gonogo(root, ctx) {
    const me = root.__g = {};   // 이 판의 표식 — 화면이 바뀐 뒤 남은 타이머는 아무 일도 안 함
    let total = ctx.me().score || 0, light = '', timers = [], shown = 0, pressed = false, frozen = false;
    root.innerHTML = `<div class="g-pick"><div class="ph">점수 <b id="tt">${total}</b></div><div class="muted tip"><b style="color:#22c55e">초록불</b>만 누르기 · 빨간불은 참기!</div>
      <div class="gn-light" id="gl"></div><button class="tap-btn sm" id="gb">누르기!</button><div class="rh-msg" id="sm">&nbsp;</div></div>`;
    const gl = $('#gl'), sm = $('#sm'), later = (f, ms) => timers.push(setTimeout(f, ms));
    function next() {
      if (ctx.ended()) return;
      light = ''; gl.className = 'gn-light'; root.dataset.ans = '';
      later(() => {
        light = Math.random() < 0.68 ? 'go' : 'no'; pressed = false; shown++;
        gl.className = 'gn-light ' + light; root.dataset.ans = light;
        const life = Math.max(550, 1100 - shown * 15);   // 불이 켜져 있는 시간이 점점 짧아짐
        later(() => { if (light === 'go' && !pressed) sm.textContent = '놓쳤어요!'; next(); }, life);
      }, rnd(350, 900));
    }
    $('#gb').addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (ctx.ended() || frozen || pressed) return;
      if (light === 'go') { pressed = true; total++; $('#tt').textContent = total; ctx.send(total); vib(8); sm.textContent = '좋아요!'; gl.className = 'gn-light ok'; }
      else if (light === 'no') { pressed = true; frozen = true; vib(250); sm.textContent = '🚫 빨간불! 2초 쉬어요'; setTimeout(() => { if (root.__g !== me) return; frozen = false; }, 2000); }
    });
    next();
    const iv = setInterval(() => ctx.send(total), 500);
    return { destroy() { clearInterval(iv); timers.forEach(clearTimeout); } };
  },

  // ⏳ 딱 그만큼 누르기 — 정한 시간만큼 꾹 눌렀다 떼기 (시계는 안 보여요)
  holdtime(root, ctx) {
    const me = root.__g = {};   // 이 판의 표식 — 화면이 바뀐 뒤 남은 타이머는 아무 일도 안 함
    let total = ctx.me().score || 0, target = 2, t0 = 0, state = 'ready', tries = 0;
    root.innerHTML = `<div class="g-pick"><div class="ph">점수 <b id="tt">${total}</b></div>
      <div class="ht-target">목표 <b id="tg"></b>초</div><div class="muted tip">버튼을 꾹 누르고, 그만큼 지났다 싶으면 떼세요</div>
      <button class="tap-btn sm" id="hb">꾹!</button><div class="rh-msg" id="sm">&nbsp;</div></div>`;
    const hb = $('#hb'), sm = $('#sm');
    function next() { target = (rnd(10, 40) / 10); $('#tg').textContent = target.toFixed(1); state = 'ready'; hb.textContent = '꾹!'; root.dataset.ans = target; }
    hb.addEventListener('pointerdown', (e) => {
      e.preventDefault(); if (ctx.ended() || state !== 'ready') return;
      state = 'hold'; t0 = performance.now(); hb.classList.add('held'); hb.textContent = '…'; sm.innerHTML = '&nbsp;'; vib(10);
    });
    const up = (e) => {
      if (state !== 'hold' || !hb.isConnected) return;
      e.preventDefault();
      const held = (performance.now() - t0) / 1000, err = Math.abs(held - target);
      const pts = err < 0.1 ? 3 : err < 0.25 ? 2 : err < 0.5 ? 1 : 0;
      state = 'show'; hb.classList.remove('held'); tries++;
      total += pts; $('#tt').textContent = total; ctx.send(total); vib(pts ? [20, 30, 20] : 120);
      sm.textContent = `${held.toFixed(2)}초 · ${pts ? (pts === 3 ? '🎯 딱 맞아요! +3' : `+${pts}`) : '빗나갔어요'}`;
      setTimeout(() => { if (root.__g !== me) return; if (!ctx.ended()) next(); }, 1100);
    };
    hb.addEventListener('pointerup', up); hb.addEventListener('pointercancel', up); hb.addEventListener('pointerleave', up);
    next();
    const iv = setInterval(() => ctx.send(total), 500);
    return { destroy() { clearInterval(iv); } };
  },
};

// ---------- 시계 ----------
(function loop() {
  requestAnimationFrame(loop);
  const tm = $('#ptimer');
  if (!S || !S.game) { tm.textContent = ''; return; }
  const G = S.game, t = now();
  const cd = $('#cd');
  if (cd && S.phase === 'countdown') cd.textContent = Math.max(1, Math.min(3, Math.ceil((G.startsAt - t) / 1000)));
  tm.textContent = S.phase === 'play' ? `⏱ ${Math.max(0, Math.ceil((G.endsAt - t) / 1000))}초` : '';
})();
