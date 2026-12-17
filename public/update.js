'use strict';
// 새 버전 알림 창 (진행 화면) — 서버가 6시간에 한 번 깃허브에서 최신 버전 번호와 설명만 확인한다
// [지금 업데이트] → 서버가 받아 확인값·서명을 맞춰 보고 설치 → 잠깐 꺼졌다 새 버전으로 다시 켜짐 → 이 화면은 저절로 새로고침
const UPD = { info: null, shownFor: null, timer: null };
const LATER_KEY = 'raon_update_later';
// 게임이 한창일 때는 창을 저절로 띄우지 않는다 (대기실·누적 점수 화면에서만)
const updQuiet = () => !S || ['lobby', 'board'].includes(S.phase);

// 업데이트 내용(마크다운)을 안전하게: 글자를 먼저 바꾸고(esc) 제목·목록·굵게만 살린다
function mdLite(md) {
  return String(md || '').split('\n').map((line) => {
    let t = esc(line.trim()).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
    if (/^#{1,6}\s/.test(line.trim())) return `<h4>${t.replace(/^#+\s*/, '')}</h4>`;
    if (/^[-*]\s/.test(line.trim())) return `<li>${t.replace(/^[-*]\s*/, '')}</li>`;
    return t ? `<p>${t}</p>` : '';
  }).join('').replace(/(<li>.*?<\/li>)+/g, (m) => `<ul>${m}</ul>`);
}

async function checkUpdate(now) {
  try {
    const r = await fetch('/api/update' + (now ? '?now=1' : ''), { cache: 'no-store' });
    UPD.info = await r.json();
  } catch { return null; }
  paintBell();
  const u = UPD.info;
  if (u && u.newer && !now && updQuiet() && $('#modal').hidden && UPD.shownFor !== u.latest) {
    let later = {};
    try { later = JSON.parse(localStorage.getItem(LATER_KEY) || '{}'); } catch { /* 없음 */ }
    if (!(later.v === u.latest && later.until > Date.now())) openUpdate();
  }
  return u;
}

// 위쪽 🔔 새 버전 단추 (나중에를 눌러도 언제든 다시 열 수 있게)
function paintBell() {
  let b = document.getElementById('upd-bell');
  const show = UPD.info && UPD.info.newer;
  if (!show) { if (b) b.remove(); return; }
  if (!b) {
    b = document.createElement('button');
    b.id = 'upd-bell'; b.className = 'btn sm upd-bell';
    b.onclick = (e) => { e.currentTarget.blur(); openUpdate(); };
    $('#top').insertBefore(b, $('#status'));
  }
  b.textContent = `🔔 새 버전 v${UPD.info.latest}`;
}

function openUpdate() {
  const u = UPD.info;
  if (!u || !u.newer) return;
  UPD.shownFor = u.latest;
  const m = $('#modal');
  m.hidden = false;
  m.innerHTML = `
    <div class="sheet upd">
      <div class="upd-head">
        <img src="/icon.png" alt="" onerror="this.remove()">
        <div><h2>새 버전이 있습니다</h2><div class="upd-ver" translate="no">v${esc(u.current)} → <b>v${esc(u.latest)}</b></div></div>
      </div>
      <div class="upd-notes">${u.notes ? mdLite(u.notes) : '<p class="muted">새 게임과 고친 점이 들어 있어요.</p>'}</div>
      ${u.page ? `<a class="upd-gh" href="${esc(u.page)}" target="_blank" rel="noopener">GitHub에서 전체 보기 ↗</a>` : ''}
      <p class="upd-note">자료(팀 점수·만든 퀴즈)는 그대로 남습니다. 받은 뒤 잠깐 꺼졌다가 새 버전으로 다시 켜집니다.</p>
      <div class="upd-msg" id="updmsg"></div>
      <button class="btn primary upd-go" id="updgo">${u.canInstall ? '지금 업데이트' : '받는 곳 열기'}</button>
      <button class="link-btn" id="updlater">나중에</button>
    </div>`;
  $('#updlater').onclick = () => {
    localStorage.setItem(LATER_KEY, JSON.stringify({ v: u.latest, until: Date.now() + 24 * 3600e3 }));   // 그 버전은 하루 동안 저절로 안 띄움
    m.hidden = true; m.innerHTML = '';
  };
  $('#updgo').onclick = () => (u.canInstall ? installUpdate() : window.open(u.url, '_blank'));
}

async function installUpdate() {
  if (!updQuiet() && !confirm('지금 게임을 하는 중이에요. 업데이트하면 이 판은 취소되고 잠깐 꺼졌다 켜져요. 그래도 할까요?')) return;
  const msg = $('#updmsg'), go = $('#updgo');
  go.disabled = true; $('#updlater').disabled = true;
  msg.className = 'upd-msg'; msg.textContent = '받는 중… (1~3분 걸릴 수 있어요)';
  try {
    const r = await fetch('/api/update/install', { method: 'POST', headers: { 'X-Raon': '1' } });
    const j = await r.json();
    if (!r.ok || !j.ok) throw Object.assign(new Error(j.error || '설치하지 못했어요'), { manual: j.manual });
    msg.textContent = '설치했습니다. 다시 켜는 중…';
    // 다시 켜진 새 서버가 연결되면 boot 값이 바뀌어 host.js 가 새로고침한다. 혹시 몰라 직접도 확인
    const boot0 = S && S.boot;
    for (let i = 0; i < 120; i++) {
      await new Promise((ok) => setTimeout(ok, 1000));
      try { const b = await (await fetch('/api/boot', { cache: 'no-store' })).json(); if (b.boot !== boot0) return location.reload(); } catch { /* 다시 켜는 중 */ }
    }
    msg.textContent = '다시 켜지는 데 오래 걸려요. 게임 앱을 한 번 껐다 켜 주세요.';
  } catch (e) {
    msg.className = 'upd-msg err';
    msg.textContent = '❌ ' + e.message;
    go.disabled = false; $('#updlater').disabled = false;
    go.textContent = e.manual ? '받는 곳 열기' : '다시 해 보기';
    if (e.manual) go.onclick = () => window.open(UPD.info.url, '_blank');
  }
}

// 켤 때 한 번(연결된 뒤), 그 뒤 30분마다 (서버는 6시간에 한 번만 깃허브에 물어봄)
setTimeout(() => checkUpdate(), 4000);
UPD.timer = setInterval(() => checkUpdate(), 30 * 60e3);
