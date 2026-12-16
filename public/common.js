// 진행 화면과 참가자 폰이 함께 쓰는 연결·소리 도우미
function connect(onMsg, hello, onStatus) {
  let ws, timer;
  function open() {
    ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws');
    ws.onopen = () => { ws.send(JSON.stringify(hello())); onStatus && onStatus(true); };
    ws.onmessage = (e) => { try { onMsg(JSON.parse(e.data)); } catch (err) { console.error(err); } };
    ws.onclose = () => { onStatus && onStatus(false); clearTimeout(timer); timer = setTimeout(open, 1000); };
    ws.onerror = () => ws.close();
  }
  open();
  return { send(o) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); } };
}

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

let AC = null;
function beep(freq = 660, dur = 0.12, type = 'sine', vol = 0.2) {
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    if (AC.state === 'suspended') AC.resume();
    const o = AC.createOscillator(), g = AC.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, AC.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + dur);
    o.connect(g).connect(AC.destination);
    o.start(); o.stop(AC.currentTime + dur);
  } catch { /* 소리 없이 진행 */ }
}
function fanfare() {
  [523, 659, 784, 1047, 784, 1047].forEach((f, i) => setTimeout(() => beep(f, i > 3 ? 0.45 : 0.2, 'triangle', 0.22), i * 150));
}
function vib(ms) { try { navigator.vibrate && navigator.vibrate(ms); } catch { /* 진동 없음 */ } }
