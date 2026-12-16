'use strict';
// 라온 게임 천국 — 게임 중 배경음악 (진행 화면 전용)
// 음원 파일 없이 브라우저 소리 장치(WebAudio)로 그 자리에서 연주한다 → 저작권 걱정 없음.
// 게임마다 같은 곡(게임 id로 정해짐), 게임 종류마다 빠르기·분위기가 다르다.
//   BGM.play(gameId, catOrKind) · BGM.stop() · BGM.toggle() · BGM.on
window.BGM = (() => {
  let ctx = null, master = null, timer = null, song = null, step = 0, nextT = 0, noiseBuf = null;
  let on = localStorage.getItem('raon_bgm') !== 'off';
  let vol = Number(localStorage.getItem('raon_bgm_vol') || 0.5);

  // 분위기: bpm · 음계(장조 기준 반음) · 화음 진행(도수) · 드럼 · 소리 모양
  const MOODS = {
    quick:   { bpm: 152, prog: [0, 4, 5, 3], drum: 'four', lead: 'square', root: 62 },   // 신나고 빠르게
    brain:   { bpm: 100, prog: [0, 5, 3, 4], drum: 'soft', lead: 'triangle', root: 60 }, // 차분하게 생각하는 곡
    eye:     { bpm: 116, prog: [0, 3, 4, 3], drum: 'soft', lead: 'triangle', root: 65 },
    timing:  { bpm: 124, prog: [0, 4, 5, 4], drum: 'back', lead: 'square', root: 64 },   // 박자가 또렷하게
    bible:   { bpm: 92,  prog: [0, 3, 0, 4], drum: 'none', lead: 'sine', root: 60 },     // 찬양 느낌 잔잔하게
    sensor:  { bpm: 140, prog: [0, 5, 3, 4], drum: 'four', lead: 'square', root: 62 },
    olympic: { bpm: 132, prog: [0, 3, 4, 0], drum: 'march', lead: 'sawtooth', root: 60 }, // 행진곡
    quiz:    { bpm: 108, prog: [5, 3, 0, 4], drum: 'soft', lead: 'triangle', root: 57 },
  };
  const MAJOR = [0, 2, 4, 5, 7, 9, 11];
  const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

  // 게임 id 로 늘 같은 가락이 나오게 하는 간단한 난수
  function rng(seed) { let s = 0; for (const c of String(seed)) s = (s * 31 + c.charCodeAt(0)) >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

  function makeSong(id, mood) {
    const m = MOODS[mood] || MOODS.quick, r = rng(id);
    const deg = (d) => m.root + MAJOR[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7);
    // 가락: 4마디 × 16칸. 화음 음(1·3·5도)을 중심으로, 가끔 이웃 음 · 쉼표
    const mel = [];
    const rhythm = [1, 0, 1, 0, 1, 0, 0, 1, 1, 0, 1, 0, 1, 1, 0, 0].map((x, i) => (r() < 0.25 ? 1 - x : x));
    let prev = 4;
    for (let bar = 0; bar < 4; bar++) {
      const ch = m.prog[bar];
      for (let i = 0; i < 16; i++) {
        if (!rhythm[i] || (bar === 3 && i >= 12)) { mel.push(null); continue; }
        const tones = [ch, ch + 2, ch + 4, ch + 7];
        let d = tones[Math.floor(r() * tones.length)];
        if (r() < 0.3) d = prev + (r() < 0.5 ? 1 : -1);
        while (d - prev > 4) d -= 7; while (prev - d > 4) d += 7;
        d = Math.max(-1, Math.min(11, d)); prev = d;
        mel.push(deg(d) + 12);
      }
    }
    // 2번째 반복 때 마지막 마디는 으뜸음으로 끝맺기
    return { m, mel, deg, beat: 60 / m.bpm / 4 };
  }

  function init() {
    if (ctx) return true;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.3, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      return true;
    } catch { return false; }
  }

  function tone(t, freq, dur, type, v, slide) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(t, dur, v, hp) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf; f.type = 'highpass'; f.frequency.value = hp;
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(master); s.start(t); s.stop(t + dur + 0.02);
  }

  function playStep(i, t) {
    const { m, mel, deg, beat } = song, bar = Math.floor(i / 16) % 4, s = i % 16, ch = m.prog[bar];
    // 베이스: 박마다 근음, 8분 뒤에 5도
    if (s % 4 === 0) tone(t, hz(deg(ch) - 12), beat * 3, 'triangle', 0.32);
    if (m.drum !== 'none' && s % 4 === 2 && m.bpm > 110) tone(t, hz(deg(ch + 4) - 12), beat * 1.5, 'triangle', 0.18);
    // 화음 반주: 2박마다 짧게
    if (s % 8 === (m.drum === 'back' ? 4 : 0)) for (const k of [0, 2, 4]) tone(t, hz(deg(ch + k)), beat * (m.drum === 'none' ? 7 : 2.5), m.drum === 'none' ? 'sine' : 'square', m.drum === 'none' ? 0.06 : 0.03);
    // 가락
    const n = mel[(i % 64)];
    if (n) tone(t, hz(n), beat * (m.bpm < 100 ? 2.6 : 1.6), m.lead, m.lead === 'sine' ? 0.12 : m.lead === 'sawtooth' ? 0.045 : 0.06);
    // 드럼
    if (m.drum === 'four') { if (s % 4 === 0) tone(t, 140, 0.18, 'sine', 0.5, 45); if (s % 8 === 4) noise(t, 0.12, 0.2, 1500); if (s % 2 === 1) noise(t, 0.04, 0.06, 7000); }
    if (m.drum === 'back') { if (s === 0 || s === 10) tone(t, 140, 0.18, 'sine', 0.5, 45); if (s % 8 === 4) noise(t, 0.14, 0.22, 1500); if (s % 2 === 0) noise(t, 0.03, 0.05, 8000); }
    if (m.drum === 'soft') { if (s === 0 || s === 8) tone(t, 120, 0.15, 'sine', 0.3, 50); if (s % 4 === 2) noise(t, 0.03, 0.035, 8000); }
    if (m.drum === 'march') { if (s % 4 === 0) tone(t, 120, 0.2, 'sine', 0.45, 50); if (s === 4 || s === 12 || s === 14) noise(t, 0.1, 0.18, 1200); }
  }

  function tickLoop() {
    while (nextT < ctx.currentTime + 0.12) { playStep(step, nextT); step++; nextT += song.beat; }
  }

  function play(id, mood) {
    if (!on || !init()) return;
    if (ctx.state === 'suspended') ctx.resume();
    stop(true);
    song = makeSong(id, mood);
    step = 0; nextT = ctx.currentTime + 0.08;
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setValueAtTime(0.0001, ctx.currentTime);
    master.gain.exponentialRampToValueAtTime(Math.max(0.001, vol * 0.9), ctx.currentTime + 0.8);
    timer = setInterval(tickLoop, 25);
    tickLoop();
    current = id;
  }
  let current = null;
  function stop(now) {
    if (!timer) { current = null; return; }
    clearInterval(timer); timer = null; current = null;
    if (!ctx) return;
    const t = ctx.currentTime;
    master.gain.cancelScheduledValues(t);
    master.gain.setValueAtTime(master.gain.value || 0.0001, t);
    master.gain.exponentialRampToValueAtTime(0.0001, t + (now ? 0.05 : 0.6));
  }
  function toggle() {
    on = !on; localStorage.setItem('raon_bgm', on ? 'on' : 'off');
    if (!on) stop();
    return on;
  }
  return { play, stop, toggle, get on() { return on; }, get playing() { return current; } };
})();
