// 라온 게임 천국 — 큰 화면 3D 장면 (three.js)
// 팀마다 우리 캐릭터 한 명이 나와서 경기한다. 위치·사과 수는 팀원 평균 점수로 정한다.
//   track   : 🏃 100m 달리기 — 트랙 레인을 달린다
//   orchard : 🫨 흔들흔들   — 나무를 흔들면 사과가 떨어져 상자에 쌓인다
//   pool · range : 🏊 수영 · 🏹 양궁
//   tower · balloon · treasure : 나머지 미니게임 — 블록 탑 · 열기구 · 보물 더미가 점수만큼 올라간다
//   field · lift · highbar : 🦘🎯🔨 필드 종목 · 🏋️ 역도 · 🤸 높이뛰기
//   standings : 📊 전체 순위 — 팀 기둥이 점수만큼 솟는다
//   ceremony : 🏆 시상식 — 1·2·3등 시상대, 꼴찌부터 한 팀씩 공개
//   lobby : 👋 대기실 팀 현황 — 팀 선수가 손을 흔들고, 들어온 사람 수만큼 작은 팀원이 선다 (선수를 누르면 팀 꾸미기)
import * as THREE from './vendor/three.module.js';

const SKIN = 0xffd7b0;
const mat = (color, opt) => new THREE.MeshStandardMaterial({ color, roughness: 0.65, metalness: 0, ...(opt || {}) });
const shade = (hex, k) => new THREE.Color(hex).multiplyScalar(k);

// ---------- 글씨 띠 (머리 위 팀 이름 등) ----------
class Label {
  constructor(w = 512, h = 128) {
    this.c = document.createElement('canvas'); this.c.width = w; this.c.height = h;
    this.x = this.c.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.c); this.tex.colorSpace = THREE.SRGBColorSpace;
    this.sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex, depthTest: false, transparent: true }));
    this.sprite.renderOrder = 10;
    this.key = '';
  }
  draw(text, bg, fg = '#fff', size = 64) {
    const k = text + bg + fg + size;
    if (k === this.key) return; this.key = k;
    const { x, c } = this;
    x.clearRect(0, 0, c.width, c.height);
    x.font = `900 ${size}px "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif`;
    const tw = Math.min(c.width - 16, x.measureText(text).width + 56);
    const L = (c.width - tw) / 2, H = c.height - 16;
    if (bg) {
      x.fillStyle = 'rgba(0,0,0,.35)'; roundRect(x, L + 4, 12, tw, H, H / 2); x.fill();
      x.fillStyle = bg; roundRect(x, L, 8, tw, H, H / 2); x.fill();
      x.lineWidth = 6; x.strokeStyle = 'rgba(255,255,255,.85)'; x.stroke();
    }
    x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
    if (!bg) { x.lineWidth = 10; x.strokeStyle = 'rgba(0,0,0,.6)'; x.strokeText(text, c.width / 2, 8 + H / 2, c.width - 40); }
    x.fillText(text, c.width / 2, 8 + H / 2 + 2, c.width - 40);
    this.tex.needsUpdate = true;
  }
}
function roundRect(x, l, t, w, h, r) {
  x.beginPath(); x.moveTo(l + r, t); x.arcTo(l + w, t, l + w, t + h, r); x.arcTo(l + w, t + h, l, t + h, r);
  x.arcTo(l, t + h, l, t, r); x.arcTo(l, t, l + w, t, r); x.closePath();
}

// ---------- 우리 캐릭터: 팀 색 옷과 모자를 쓴 동글동글한 사람 ----------
// 머리 꾸미기(생김새) — 팀마다 고른다. 얼굴·몸은 같고 머리 위만 바뀐다. id 목록은 shared.js LOOKS 와 같다.
const HAIR = 0x5b3a1e;
function headgear(head, look, color, add) {
  const cloth = mat(color), dark = mat(shade(color, 0.55)), white = mat(0xffffff);
  const hood = () => { const h = add(head, new THREE.SphereGeometry(0.61, 28, 16, 0, Math.PI * 2, 0, Math.PI / 1.9), cloth, 0, 0.02, -0.02); h.rotation.x = -0.25; return h; };
  const hair = () => { const h = add(head, new THREE.SphereGeometry(0.59, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2.3), mat(HAIR), 0, 0.05, -0.03); h.rotation.x = -0.18; return h; };
  switch (look) {
    case 'band': {                                    // 머리카락 + 팀 색 머리띠
      hair();
      const t = add(head, new THREE.TorusGeometry(0.575, 0.07, 10, 32), cloth, 0, 0.2, 0); t.rotation.x = Math.PI / 2 - 0.2;
      add(head, new THREE.SphereGeometry(0.13, 12, 10), cloth, 0.3, 0.3, -0.45);
      break;
    }
    case 'crown': {                                   // 머리카락 + 금관
      hair();
      const gold = mat(0xfacc15, { metalness: 0.5, roughness: 0.3, emissive: 0x5c4300 });
      add(head, new THREE.CylinderGeometry(0.36, 0.33, 0.2, 18, 1, true), mat(0xfacc15, { metalness: 0.5, roughness: 0.3, emissive: 0x5c4300, side: THREE.DoubleSide }), 0, 0.58, 0);
      for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; add(head, new THREE.ConeGeometry(0.07, 0.2, 6), gold, Math.sin(a) * 0.34, 0.77, Math.cos(a) * 0.34); }
      add(head, new THREE.SphereGeometry(0.06, 10, 8), mat(color, { emissive: shade(color, 0.3) }), 0, 0.58, 0.35);
      break;
    }
    case 'bunny': {                                   // 토끼 귀 모자
      hood();
      for (const s of [-1, 1]) {
        const e = add(head, new THREE.CapsuleGeometry(0.11, 0.55, 6, 12), cloth, s * 0.2, 0.9, -0.08); e.rotation.z = -s * 0.15;
        const n = add(head, new THREE.CapsuleGeometry(0.06, 0.4, 4, 8), mat(0xffb6c1), s * 0.2 + s * 0.005, 0.9, 0.02); n.rotation.z = -s * 0.15; n.scale.z = 0.4;
      }
      break;
    }
    case 'bear': {                                    // 곰 귀 모자
      hood();
      for (const s of [-1, 1]) { add(head, new THREE.SphereGeometry(0.2, 14, 12), cloth, s * 0.42, 0.45, -0.05); const n = add(head, new THREE.SphereGeometry(0.11, 12, 10), dark, s * 0.42, 0.45, 0.07); n.scale.z = 0.5; }
      break;
    }
    case 'cat': {                                     // 고양이 귀 모자
      hood();
      for (const s of [-1, 1]) { const e = add(head, new THREE.ConeGeometry(0.2, 0.38, 4), cloth, s * 0.33, 0.62, -0.02); e.rotation.z = -s * 0.35; e.rotation.y = Math.PI / 4;
        const n = add(head, new THREE.ConeGeometry(0.1, 0.22, 4), mat(0xffb6c1), s * 0.33, 0.6, 0.08); n.rotation.z = -s * 0.35; n.rotation.y = Math.PI / 4; }
      for (const s of [-1, 1]) for (const dy of [-0.06, 0.04]) { const w = add(head, new THREE.CylinderGeometry(0.008, 0.008, 0.32, 4), mat(0x1f2937), s * 0.4, -0.1 + dy, 0.42); w.rotation.z = Math.PI / 2 + s * dy * 2; }
      break;
    }
    case 'viking': {                                  // 바이킹 투구
      const steel = mat(0x9ca3af, { metalness: 0.6, roughness: 0.35 });
      add(head, new THREE.SphereGeometry(0.61, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2.1), steel, 0, 0.05, 0);
      const b = add(head, new THREE.TorusGeometry(0.6, 0.06, 8, 32), cloth, 0, 0.1, 0); b.rotation.x = Math.PI / 2;
      for (const s of [-1, 1]) { const h = add(head, new THREE.ConeGeometry(0.1, 0.5, 12), mat(0xfef3c7), s * 0.68, 0.42, 0); h.rotation.z = -s * 0.75; }
      break;
    }
    case 'wizard': {                                  // 마법사 모자
      hair();
      add(head, new THREE.CylinderGeometry(0.82, 0.82, 0.05, 32), cloth, 0, 0.36, 0);
      const c = add(head, new THREE.ConeGeometry(0.5, 1.25, 24), cloth, 0.05, 0.98, -0.05); c.rotation.z = -0.15;
      const st = mat(0xfacc15, { emissive: 0x806000 });
      for (const [x, y, z] of [[0.1, 0.85, 0.36], [-0.12, 1.15, 0.25], [0.2, 1.35, 0.12]]) add(head, new THREE.OctahedronGeometry(0.07), st, x, y, z);
      break;
    }
    case 'chef': {                                    // 요리사 모자
      hair();
      add(head, new THREE.CylinderGeometry(0.47, 0.45, 0.4, 24), white, 0, 0.55, 0);
      for (const [x, z] of [[0, 0], [0.25, 0.15], [-0.25, 0.15], [0.2, -0.2], [-0.2, -0.2]]) add(head, new THREE.SphereGeometry(0.3, 16, 12), white, x, 0.85, z);
      const r = add(head, new THREE.TorusGeometry(0.465, 0.04, 8, 32), cloth, 0, 0.4, 0); r.rotation.x = Math.PI / 2;
      break;
    }
    case 'pirate': {                                  // 해적 두건 + 안대
      const h = add(head, new THREE.SphereGeometry(0.6, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2.1), cloth, 0, 0.05, 0); h.rotation.x = -0.15;
      for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI * 2; add(head, new THREE.SphereGeometry(0.045, 8, 6), white, Math.sin(a) * 0.4, 0.42 + Math.cos(a) * 0.05, Math.cos(a) * 0.4); }
      add(head, new THREE.SphereGeometry(0.12, 10, 8), cloth, 0, 0.1, -0.6);
      for (const s of [-1, 1]) { const t = add(head, new THREE.CapsuleGeometry(0.06, 0.22, 4, 8), cloth, s * 0.1, -0.08, -0.62); t.rotation.z = s * 0.5; }
      const p = add(head, new THREE.CylinderGeometry(0.12, 0.12, 0.04, 16), mat(0x111827), 0.19, -0.01, 0.52); p.rotation.x = Math.PI / 2 - 0.1;
      break;
    }
    default: {                                        // cap: 처음 모자 (팀 색 모자 + 챙 + 방울)
      const cap = add(head, new THREE.SphereGeometry(0.6, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2.15), cloth, 0, 0.04, 0);
      cap.rotation.x = -0.12;
      add(head, new THREE.CylinderGeometry(0.62, 0.62, 0.08, 24, 1, false, -Math.PI * 0.45, Math.PI * 0.9), dark, 0, 0.06, 0.08);
      add(head, new THREE.SphereGeometry(0.11, 12, 10), white, 0, 0.6, -0.05);
    }
  }
}

// 생김새마다 머리 위로 더 솟은 높이 (머리 위 글씨를 그만큼 올린다)
const LOOK_TALL = { bunny: 0.8, wizard: 1.0, chef: 0.55, crown: 0.25, cat: 0.15, viking: 0.1 };

class Person {
  constructor(color, look) {
    const g = this.g = new THREE.Group();
    this.tall = LOOK_TALL[look] || 0;
    const body = new THREE.Group(); this.body = body; g.add(body);
    const cloth = mat(color), dark = mat(shade(color, 0.55)), skin = mat(SKIN), black = mat(0x1f2937), white = mat(0xffffff);
    const add = (parent, geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; parent.add(o); return o; };
    add(body, new THREE.CapsuleGeometry(0.46, 0.45, 6, 14), cloth, 0, 1.18, 0);              // 몸
    add(body, new THREE.CylinderGeometry(0.47, 0.47, 0.14, 16), white, 0, 1.05, 0);           // 허리띠
    const head = this.head = new THREE.Group(); head.position.set(0, 2.05, 0); body.add(head);
    add(head, new THREE.SphereGeometry(0.56, 28, 20), skin, 0, 0, 0);                         // 얼굴
    headgear(head, look, color, add);                                                          // 모자·귀 등 (팀이 고른 생김새)
    for (const s of [-1, 1]) {
      add(head, new THREE.SphereGeometry(0.075, 12, 10), black, s * 0.19, -0.02, 0.5);        // 눈
      add(head, new THREE.SphereGeometry(0.025, 8, 6), white, s * 0.19 + 0.025, 0.01, 0.57);  // 눈빛
      add(head, new THREE.SphereGeometry(0.09, 12, 8), mat(0xff9aa2), s * 0.32, -0.17, 0.42); // 볼
    }
    const smile = add(head, new THREE.TorusGeometry(0.11, 0.025, 6, 16, Math.PI), black, 0, -0.17, 0.52);
    smile.rotation.z = Math.PI;
    this.arms = []; this.legs = [];
    for (const s of [-1, 1]) {
      const a = new THREE.Group(); a.position.set(s * 0.55, 1.5, 0); body.add(a);
      add(a, new THREE.CapsuleGeometry(0.13, 0.4, 4, 10), cloth, 0, -0.3, 0);
      add(a, new THREE.SphereGeometry(0.15, 12, 10), skin, 0, -0.62, 0);
      a.rotation.z = s * 0.12; this.arms.push(a);
      const l = new THREE.Group(); l.position.set(s * 0.22, 0.78, 0); g.add(l);
      add(l, new THREE.CapsuleGeometry(0.15, 0.36, 4, 10), dark, 0, -0.3, 0);
      add(l, new THREE.BoxGeometry(0.28, 0.16, 0.42), black, 0, -0.62, 0.07);
      this.legs.push(l);
    }
  }
  run(t, k) {                       // k: 0(서 있음) ~ 1(전력 질주)
    const s = Math.sin(t * (8 + 6 * k)) * (0.25 + 0.75 * k);
    this.legs[0].rotation.x = s; this.legs[1].rotation.x = -s;
    this.arms[0].rotation.x = -s * 1.1; this.arms[1].rotation.x = s * 1.1;
    this.body.position.y = Math.abs(Math.sin(t * (8 + 6 * k))) * 0.16 * k;
    this.body.rotation.x = 0.18 * k;
  }
  cheer(t) {                        // 두 팔 번쩍 + 깡충
    this.arms[0].rotation.x = Math.PI * 0.95; this.arms[1].rotation.x = Math.PI * 0.95;
    this.arms[0].rotation.z = -0.3 + Math.sin(t * 10) * 0.15; this.arms[1].rotation.z = 0.3 - Math.sin(t * 10) * 0.15;
    this.legs[0].rotation.x = 0; this.legs[1].rotation.x = 0;
    this.body.rotation.x = 0;
    this.g.position.y = Math.abs(Math.sin(t * 6)) * 0.5;
  }
  idle(t) {
    this.legs[0].rotation.x = 0; this.legs[1].rotation.x = 0;
    this.arms[0].rotation.x = Math.sin(t * 2) * 0.08; this.arms[1].rotation.x = -Math.sin(t * 2) * 0.08;
    this.body.position.y = Math.sin(t * 2) * 0.02; this.body.rotation.x = 0;
  }
  shake(t, k) {                     // 나무 줄기를 잡고 흔들기
    this.arms[0].rotation.x = -1.35; this.arms[1].rotation.x = -1.35;
    this.arms[0].rotation.z = 0.25; this.arms[1].rotation.z = -0.25;
    const w = Math.sin(t * 22) * 0.12 * k;
    this.body.rotation.z = w; this.body.position.y = Math.abs(w) * 0.6;
    this.head.rotation.z = -w * 1.5;
  }
}

function tree(scale = 1) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.4, 2.6, 10), mat(0x7c4a21));
  trunk.position.y = 1.3; trunk.castShadow = true; g.add(trunk);
  const leaf = mat(0x2f9e44), leaf2 = mat(0x40c057);
  for (const [x, y, z, r, m] of [[0, 3.4, 0, 1.6, leaf], [0.9, 3.0, 0.3, 1.1, leaf2], [-0.9, 3.1, -0.2, 1.15, leaf2], [0.1, 4.3, 0.1, 1.05, leaf2]]) {
    const s = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), m); s.position.set(x, y, z); s.castShadow = true; g.add(s);
  }
  g.scale.setScalar(scale);
  return g;
}

function sky(scene, top = 0x60a5fa, horizon = 0xdbeafe) {
  const c = document.createElement('canvas'); c.width = 4; c.height = 256;
  const x = c.getContext('2d'); const gr = x.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#' + new THREE.Color(top).getHexString()); gr.addColorStop(1, '#' + new THREE.Color(horizon).getHexString());
  x.fillStyle = gr; x.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  scene.background = t;
  scene.fog = new THREE.Fog(horizon, 70, 170);
}

// ---------- 장면 공통 ----------
class Base {
  constructor(el, teams) {
    this.el = el; this.teams = teams; this.isScene = true; this.isScene3d = true;
    el.className = 'arena3d';
    el.innerHTML = '<div class="a3-board' + (teams.length > 8 ? ' many' : '') + '" id="a3b"></div><div class="a3-banner" id="a3n"></div>';
    this.board = el.querySelector('#a3b'); this.banner = el.querySelector('#a3n');
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.outputColorSpace = THREE.SRGBColorSpace;
    el.prepend(r.domElement);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 400);
    const hemi = new THREE.HemisphereLight(0xffffff, 0x4d7c0f, 1.3); this.scene.add(hemi);
    const sun = this.sun = new THREE.DirectionalLight(0xfff4e0, 2.2);
    sun.position.set(-30, 50, 30); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 1, far: 160 });
    this.scene.add(sun); this.scene.add(sun.target);
    this.clock = new THREE.Clock(); this.t = 0;
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(el);
    this.resize();
    const loop = () => { this.raf = requestAnimationFrame(loop); const dt = Math.min(0.05, this.clock.getDelta()); if (!this.ready) return; this.t += dt; this.tick(dt, this.t); r.render(this.scene, this.camera); };
    this.raf = requestAnimationFrame(loop);
    this.leader = null;
  }
  resize() {
    const w = this.el.clientWidth || 800, h = this.el.clientHeight || 450;
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = '100%'; this.renderer.domElement.style.height = '100%';
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }
  ground(color = 0x65a30d, size = 400) {
    const g = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat(color));
    g.rotation.x = -Math.PI / 2; g.receiveShadow = true; this.scene.add(g); return g;
  }
  // 왼쪽 위 순위표와 아래 알림 띠
  paintBoard(rows, fmtv) {
    const order = [...rows].sort((a, b) => b.avg - a.avg || a.team - b.team);
    this.board.innerHTML = `<div class="a3-h">실시간 순위</div>` + order.map((s, k) => {
      const t = this.teams[s.team];
      return `<div class="a3-row" style="--c:${t.color}"><b>${k + 1}</b><span>${t.icon} ${escH(t.name)}</span><em>${s.n ? fmtv(s) : '—'}</em></div>`;
    }).join('');
    const top = order[0];
    if (top && top.avg > 0 && top.team !== this.leader) {
      this.leader = top.team;
      const t = this.teams[top.team];
      this.banner.innerHTML = `<span style="--c:${t.color}">${t.icon} ${escH(t.name)}팀 선두!</span>`;
      this.banner.classList.remove('pop'); void this.banner.offsetWidth; this.banner.classList.add('pop');
    }
  }
  destroy() {
    cancelAnimationFrame(this.raf); this.ro.disconnect();
    this.scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); }); } });
    this.renderer.dispose(); this.renderer.domElement.remove();
  }
}
const escH = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- 🏃 트랙 ----------
class Track extends Base {
  constructor(el, teams, game) {
    super(el, teams);
    this.game = game;
    const n = teams.length, LEN = this.LEN = 60, LW = this.LW = 2.6;
    const width = n * LW;
    sky(this.scene);
    this.ground(0x5aa52b);
    // 트랙 바닥과 레인 줄
    const track = new THREE.Mesh(new THREE.PlaneGeometry(LEN + 24, width + 1.6), mat(0xc2542d));
    track.rotation.x = -Math.PI / 2; track.position.set(LEN / 2, 0.01, 0); track.receiveShadow = true; this.scene.add(track);
    const lineM = mat(0xffffff);
    for (let i = 0; i <= n; i++) {
      const ln = new THREE.Mesh(new THREE.BoxGeometry(LEN + 24, 0.02, 0.08), lineM);
      ln.position.set(LEN / 2, 0.02, -width / 2 + i * LW); this.scene.add(ln);
    }
    const start = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.02, width), lineM); start.position.set(0, 0.025, 0); this.scene.add(start);
    // 결승선 (체크무늬) + 결승 문
    const cc = document.createElement('canvas'); cc.width = 64; cc.height = 64 * Math.ceil(width);
    const cx = cc.getContext('2d');
    for (let y = 0; y < cc.height / 16; y++) for (let x = 0; x < 4; x++) { cx.fillStyle = (x + y) % 2 ? '#111' : '#fff'; cx.fillRect(x * 16, y * 16, 16, 16); }
    const ct = new THREE.CanvasTexture(cc); ct.colorSpace = THREE.SRGBColorSpace;
    const fin = new THREE.Mesh(new THREE.PlaneGeometry(1.2, width), new THREE.MeshStandardMaterial({ map: ct, roughness: 0.8 }));
    fin.rotation.x = -Math.PI / 2; fin.position.set(LEN, 0.03, 0); this.scene.add(fin);
    const postM = mat(0xf8fafc);
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 6, 10), postM); p.position.set(LEN, 3, s * (width / 2 + 0.9)); p.castShadow = true; this.scene.add(p); }
    const gate = new Label(1024, 128); gate.draw('🏁 FINISH', '#dc2626', '#fff', 80);
    const gm = new THREE.Mesh(new THREE.PlaneGeometry(width + 2, (width + 2) / 8), new THREE.MeshBasicMaterial({ map: gate.tex, transparent: true, side: THREE.DoubleSide }));
    gm.position.set(LEN, 6, 0); gm.rotation.y = -Math.PI / 2; this.scene.add(gm);
    // 관중석과 관중
    const stand = new THREE.Group();
    for (let k = 0; k < 4; k++) { const b = new THREE.Mesh(new THREE.BoxGeometry(LEN + 30, 1, 2), mat(k % 2 ? 0x94a3b8 : 0xa8b3c4)); b.position.set(LEN / 2, 0.5 + k, -width / 2 - 4 - k * 2); b.receiveShadow = true; b.castShadow = true; stand.add(b); }
    this.scene.add(stand);
    const crowd = new THREE.InstancedMesh(new THREE.SphereGeometry(0.42, 10, 8), mat(0xffffff), 4 * 34);
    const m4 = new THREE.Matrix4(), col = new THREE.Color();
    const PAL = [0xef4444, 0x3b82f6, 0x10b981, 0xf59e0b, 0xec4899, 0xa855f7, 0xf97316, 0x06b6d4, 0xfacc15, 0xffffff];
    let ci = 0;
    for (let k = 0; k < 4; k++) for (let j = 0; j < 34; j++) {
      m4.makeTranslation(-12 + j * ((LEN + 24) / 34) + Math.random() * 0.6, 1.45 + k, -width / 2 - 4 - k * 2);
      crowd.setMatrixAt(ci, m4); crowd.setColorAt(ci, col.setHex(PAL[ci % PAL.length])); ci++;
    }
    this.crowd = crowd; this.scene.add(crowd);
    // 앞쪽 나무
    for (let i = 0; i < 7; i++) { const t = tree(0.9 + Math.random() * 0.4); t.position.set(-14 + i * 14 + Math.random() * 4, 0, width / 2 + 9 + Math.random() * 5); this.scene.add(t); }
    // 선수
    this.p = teams.map((t, i) => {
      const per = new Person(t.color, t.look); const z = -width / 2 + LW / 2 + i * LW;
      per.g.position.set(-1.2, 0, z); per.g.rotation.y = Math.PI / 2; per.g.scale.setScalar(1.35); this.scene.add(per.g);
      const lab = new Label(); lab.draw(`${t.icon} ${t.name}`, t.color); lab.sprite.scale.set(5, 1.25, 1); this.scene.add(lab.sprite);
      const medal = new Label(256, 256); medal.sprite.scale.set(2, 2, 1); medal.sprite.visible = false; this.scene.add(medal.sprite);
      return { per, lab, medal, x: -1.2, target: -1.2, z, done: false, place: 0 };
    });
    // 카메라: 옆 앞 위에서 트랙 전체를 내려다본다
    this.camBase = new THREE.Vector3(LEN * 0.5 - 2, 7 + width * 0.55, width / 2 + 13 + width * 0.75);
    this.look = new THREE.Vector3(LEN * 0.5, 0.5, -width * 0.1);
    this.camera.position.copy(this.camBase); this.camera.lookAt(this.look);
    this.sun.position.set(LEN / 2 - 25, 50, 35); this.sun.target.position.set(LEN / 2, 0, 0);
    this.ready = true;
  }
  update(live) {
    const race = this.game.race;
    const order = live.filter((s) => s.avg >= race).sort((a, b) => b.avg - a.avg);
    for (const s of live) {
      const r = this.p[s.team]; if (!r) continue;
      r.target = -1.2 + Math.min(1, s.avg / race) * (this.LEN + 1.2);
      const place = order.findIndex((o) => o.team === s.team) + 1;
      if (place && place <= 3 && r.place !== place) { r.place = place; r.medal.draw(['🥇', '🥈', '🥉'][place - 1], null, '#fff', 190); r.medal.sprite.visible = true; }
    }
    this.paintBoard(live, (s) => (s.avg >= race ? `🏁 +${(s.avg - race).toFixed(1)}초` : `${s.avg.toFixed(1)}m`));
  }
  tick(dt, t) {
    for (const r of this.p) {
      const gap = r.target - r.x;
      r.x += gap * Math.min(1, dt * 2.6);
      const speed = Math.min(1, Math.abs(gap) / 3);
      const fin = r.target >= this.LEN - 0.01 && gap < 0.3;
      r.per.g.position.x = r.x;
      if (fin) { r.per.cheer(t + r.z); r.per.g.rotation.y = Math.PI / 2 + Math.sin(t * 2) * 0.6; }
      else if (speed > 0.03) { r.per.g.position.y = 0; r.per.run(t + r.z, speed); r.per.g.rotation.y = Math.PI / 2; }
      else { r.per.g.position.y = 0; r.per.idle(t + r.z); }
      r.lab.sprite.position.set(r.x, 4.4 + r.per.g.position.y, r.z);
      r.medal.sprite.position.set(r.x, 6.2 + r.per.g.position.y, r.z);
    }
    // 관중이 들썩
    const m4 = new THREE.Matrix4(), p = new THREE.Vector3();
    for (let i = 0; i < this.crowd.count; i += 1) {
      this.crowd.getMatrixAt(i, m4); p.setFromMatrixPosition(m4);
      const k = Math.floor(i / 34);
      p.y = 1.45 + k + Math.max(0, Math.sin(t * 7 + i * 1.7)) * 0.35;
      m4.setPosition(p); this.crowd.setMatrixAt(i, m4);
    }
    this.crowd.instanceMatrix.needsUpdate = true;
    // 카메라는 선두를 살짝 따라간다
    const lead = Math.max(...this.p.map((r) => r.x));
    const cx = this.camBase.x + Math.max(-6, Math.min(8, (lead - this.LEN * 0.5) * 0.25));
    this.camera.position.x += (cx - this.camera.position.x) * Math.min(1, dt * 1.5);
    this.camera.lookAt(this.look.x + (this.camera.position.x - this.camBase.x), this.look.y, this.look.z);
  }
}

// ---------- 🫨 과수원 ----------
class Orchard extends Base {
  constructor(el, teams, game) {
    super(el, teams);
    this.game = game;
    const n = teams.length, cols = Math.min(n, 6), rows = Math.ceil(n / cols), SP = 8.5;
    sky(this.scene, 0x7dd3fc, 0xecfccb);
    this.ground(0x7cb342);
    // 길과 울타리
    const path = new THREE.Mesh(new THREE.PlaneGeometry(cols * SP + 16, 3), mat(0xd6b98c)); path.rotation.x = -Math.PI / 2; path.position.set(0, 0.01, 3.4); path.receiveShadow = true; this.scene.add(path);
    const fenceM = mat(0xf5f5f4);
    for (let i = 0; i < 40; i++) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.1, 0.18), fenceM); f.position.set(-cols * SP / 2 - 6 + i * ((cols * SP + 12) / 39), 0.55, -rows * 9 - 3); f.castShadow = true; this.scene.add(f); }
    const rail = new THREE.Mesh(new THREE.BoxGeometry(cols * SP + 12, 0.14, 0.1), fenceM); rail.position.set(0, 0.85, -rows * 9 - 3); this.scene.add(rail);
    for (let i = 0; i < 10; i++) { const t = tree(0.8 + Math.random() * 0.5); t.position.set(-cols * SP / 2 - 6 + i * ((cols * SP + 12) / 9), 0, -rows * 9 - 8 - Math.random() * 6); this.scene.add(t); }
    const appleGeo = this.appleGeo = new THREE.SphereGeometry(0.2, 12, 10);
    this.appleM = mat(0xdc2626, { roughness: 0.35 }); this.goldM = mat(0xfacc15, { roughness: 0.2, metalness: 0.6, emissive: 0x7a5a00 });
    this.plots = teams.map((t, i) => {
      const c = i % cols, r = Math.floor(i / cols);
      const x = (c - (cols - 1) / 2) * SP, z = -r * 9;
      const g = new THREE.Group(); g.position.set(x, 0, z); this.scene.add(g);
      const tr = tree(1); tr.position.set(0, 0, -1.2); g.add(tr);
      // 나무에 달린 사과
      const onTree = [];
      for (let k = 0; k < 12; k++) {
        const a = new THREE.Mesh(appleGeo, this.appleM);
        const th = Math.random() * Math.PI * 2, y = 2.6 + Math.random() * 1.9;
        a.position.set(Math.cos(th) * 1.35, y, Math.sin(th) * 1.0 + 0.3); tr.add(a); onTree.push(a);
      }
      const gold = new THREE.Mesh(new THREE.SphereGeometry(0.36, 16, 12), this.goldM); gold.position.set(0, 5.6, 0); gold.visible = false; tr.add(gold);
      // 사과 상자
      const crate = new THREE.Group(); crate.position.set(2.1, 0, 1.3); g.add(crate);
      const wood = mat(0xb7793e);
      const side = (w, h, d, px, py, pz) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wood); b.position.set(px, py, pz); b.castShadow = true; b.receiveShadow = true; crate.add(b); };
      side(1.8, 0.12, 1.3, 0, 0.06, 0); side(1.8, 0.45, 0.1, 0, 0.27, 0.6); side(1.8, 0.7, 0.1, 0, 0.4, -0.6); side(0.1, 0.55, 1.3, 0.9, 0.32, 0); side(0.1, 0.55, 1.3, -0.9, 0.32, 0);
      const pile = new THREE.InstancedMesh(appleGeo, this.appleM, 60); pile.count = 0; pile.castShadow = true; crate.add(pile);
      const per = new Person(t.color, t.look); per.g.scale.setScalar(1.3); g.add(per.g);
      const lab = new Label(); lab.draw(`${t.icon} ${t.name}`, t.color); lab.sprite.scale.set(5.6, 1.4, 1); lab.sprite.position.set(x, 6.9, z - 1.2); this.scene.add(lab.sprite);
      const cnt = new Label(512, 128); cnt.sprite.scale.set(4.4, 1.1, 1); cnt.sprite.position.set(x + 2.1, 2.2, z + 1.3); this.scene.add(cnt.sprite);
      return { t, g, tr, onTree, gold, pile, per, cnt, crate, shown: 0, want: 0, sway: 0, falling: [] };
    });
    // 사람은 나무 왼쪽에 서서 옆으로 줄기를 잡는다 (얼굴이 옆으로 보이게)
    for (const p of this.plots) { p.per.g.rotation.y = Math.PI / 2 - 0.35; p.per.g.position.set(-1.25, 0, -0.7); }
    const W = cols * SP, D = rows * 9;
    this.camera.position.set(0, 5.2 + D * 0.6, 3 + W * 0.36 + D * 0.7);
    this.camera.lookAt(0, 2.4, -1.5 - D * 0.45);
    this.board.style.display = 'none';   // 과수원은 나무마다 숫자가 있어 순위표를 숨긴다
    this.sun.position.set(-20, 40, 30); this.sun.target.position.set(0, 0, -D / 2);
    this.ready = true;
  }
  update(live) {
    let lead = null;
    for (const s of live) {
      const p = this.plots[s.team]; if (!p) continue;
      const want = Math.min(60, Math.floor(s.avg / 2));
      if (want > p.want) p.sway = Math.min(1, p.sway + 0.5 + (want - p.want) * 0.1);
      p.want = want;
      p.cnt.draw(s.n ? `🍎 ${s.avg.toFixed(1)}회` : '—', null, '#fff', 66);
      if (s.n && s.avg > 0 && (!lead || s.avg > lead.avg)) lead = s;
    }
    for (const p of this.plots) p.gold.visible = !!lead && p === this.plots[lead.team];
    this.paintBoard(live, (s) => `${s.avg.toFixed(1)}회`);
  }
  pilePos(k) {                     // 상자 안 사과 쌓기 자리 (4×3 한 층 = 12개)
    const layer = Math.floor(k / 12), j = k % 12, cx = (j % 4) - 1.5, cz = Math.floor(j / 4) - 1;
    return new THREE.Vector3(cx * 0.38 + (layer % 2) * 0.12, 0.32 + layer * 0.3, cz * 0.36 + (layer % 2) * 0.1);
  }
  tick(dt, t) {
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
    for (const p of this.plots) {
      p.sway = Math.max(0, p.sway - dt * 0.9);
      p.tr.rotation.z = Math.sin(t * 18) * 0.08 * p.sway;
      p.tr.rotation.x = Math.cos(t * 15) * 0.04 * p.sway;
      if (p.sway > 0.02) p.per.shake(t, p.sway); else { p.per.idle(t); p.per.arms[0].rotation.x = -1.2; p.per.arms[1].rotation.x = -1.2; p.per.body.rotation.z = 0; p.per.head.rotation.z = 0; }
      p.onTree.forEach((a, k) => { a.scale.setScalar(1 + Math.sin(t * 3 + k) * 0.04); });
      // 사과가 하나씩 떨어져 상자로
      if (p.shown + p.falling.length < p.want && (!p.lastDrop || t - p.lastDrop > 0.12)) {
        p.lastDrop = t;
        const a = new THREE.Mesh(this.appleGeo, this.appleM); a.castShadow = true;
        const from = new THREE.Vector3((Math.random() - 0.5) * 2.2, 3 + Math.random() * 1.5, -1.0 + Math.random() * 0.8);
        a.position.copy(from); p.g.add(a);
        p.falling.push({ a, from, to: this.pilePos(p.shown + p.falling.length).add(p.crate.position), k: 0 });
      }
      p.falling = p.falling.filter((f) => {
        f.k += dt * 1.6;
        const k = Math.min(1, f.k);
        f.a.position.lerpVectors(f.from, f.to, k);
        f.a.position.y += Math.sin(k * Math.PI) * 1.2;
        if (k >= 1) { p.g.remove(f.a); p.shown++; return false; }
        return true;
      });
      if (p.pile.count !== p.shown) {
        for (let k = p.pile.count; k < p.shown; k++) { m4.compose(this.pilePos(k), q, one); p.pile.setMatrixAt(k, m4); }
        p.pile.count = p.shown; p.pile.instanceMatrix.needsUpdate = true;
      }
      p.gold.rotation.y += dt * 2; p.gold.position.y = 5.6 + Math.sin(t * 3) * 0.15;
    }
    this.camera.position.x = Math.sin(t * 0.15) * 0.8;
  }
}

// ---------- 관중석 (수영장·사대 공용) ----------
function stands(scene, x0, len, z) {
  for (let k = 0; k < 4; k++) { const b = new THREE.Mesh(new THREE.BoxGeometry(len, 1, 2), mat(k % 2 ? 0x94a3b8 : 0xa8b3c4)); b.position.set(x0 + len / 2, 0.5 + k, z - k * 2); b.receiveShadow = true; b.castShadow = true; scene.add(b); }
  const per = Math.round(len / 2.2);
  const crowd = new THREE.InstancedMesh(new THREE.SphereGeometry(0.42, 10, 8), mat(0xffffff), 4 * per);
  const m4 = new THREE.Matrix4(), col = new THREE.Color();
  const PAL = [0xef4444, 0x3b82f6, 0x10b981, 0xf59e0b, 0xec4899, 0xa855f7, 0xf97316, 0x06b6d4, 0xfacc15, 0xffffff];
  let ci = 0;
  for (let k = 0; k < 4; k++) for (let j = 0; j < per; j++) {
    m4.makeTranslation(x0 + 1 + j * ((len - 2) / per) + Math.random() * 0.5, 1.45 + k, z - k * 2);
    crowd.setMatrixAt(ci, m4); crowd.setColorAt(ci, col.setHex(PAL[ci % PAL.length])); ci++;
  }
  crowd.userData.per = per; scene.add(crowd);
  return crowd;
}
function bounce(crowd, t, k0 = 1) {
  const m4 = new THREE.Matrix4(), p = new THREE.Vector3(), per = crowd.userData.per;
  for (let i = 0; i < crowd.count; i++) {
    crowd.getMatrixAt(i, m4); p.setFromMatrixPosition(m4);
    p.y = 1.45 + Math.floor(i / per) + Math.max(0, Math.sin(t * 7 + i * 1.7)) * 0.35 * k0;
    m4.setPosition(p); crowd.setMatrixAt(i, m4);
  }
  crowd.instanceMatrix.needsUpdate = true;
}

// ---------- 🏊 수영장 ----------
class Pool extends Base {
  constructor(el, teams, game) {
    super(el, teams);
    this.game = game;
    const n = teams.length, LEN = this.LEN = 50, LW = this.LW = 2.8, width = n * LW;
    sky(this.scene, 0x38bdf8, 0xe0f2fe);
    this.ground(0x84cc16);
    const Y = this.Y = 1.2;   // 물 높이 (수영장을 땅 위에 올려 물이 잘 보이게)
    // 둘레 바닥(타일) — 물 둘레를 네 조각으로 감싼다
    const deckM = mat(0xf1f5f9);
    for (const [w, d, x, z] of [[LEN + 16, 4, LEN / 2, -width / 2 - 2], [LEN + 16, 5, LEN / 2, width / 2 + 2.5], [8, width, -4, 0], [8, width, LEN + 4, 0]]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, Y + 0.2, d), deckM); b.position.set(x, (Y + 0.2) / 2, z); b.receiveShadow = true; b.castShadow = true; this.scene.add(b);
    }
    // 물 (바닥 + 물결 면)
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(LEN, width), mat(0x0ea5e9));
    floor.rotation.x = -Math.PI / 2; floor.position.set(LEN / 2, 0.03, 0); this.scene.add(floor);
    for (let i = 0; i < n; i++) { const s = new THREE.Mesh(new THREE.PlaneGeometry(LEN - 4, 0.3), mat(0x1e3a8a)); s.rotation.x = -Math.PI / 2; s.position.set(LEN / 2, 0.05, -width / 2 + LW / 2 + i * LW); this.scene.add(s); }
    const wg = new THREE.PlaneGeometry(LEN, width, 60, Math.max(8, n * 4));
    this.water = new THREE.Mesh(wg, new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.78 }));
    this.water.rotation.x = -Math.PI / 2; this.water.position.set(LEN / 2, Y - 0.05, 0); this.water.receiveShadow = true; this.scene.add(this.water);
    this.wBase = Float32Array.from(wg.attributes.position.array);
    // 레인 줄 (빨강·하양 구슬)
    const beadsPer = 60;
    const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 8, 6), mat(0xffffff), (n - 1) * beadsPer);
    const m4 = new THREE.Matrix4(), col = new THREE.Color(); let bi = 0;
    for (let i = 1; i < n; i++) for (let j = 0; j < beadsPer; j++) {
      m4.makeTranslation(j * (LEN / (beadsPer - 1)), Y + 0.02, -width / 2 + i * LW);
      beads.setMatrixAt(bi, m4); beads.setColorAt(bi, col.setHex(j < 5 || j > beadsPer - 6 ? 0xef4444 : (j % 2 ? 0xffffff : 0x2563eb))); bi++;
    }
    if (n > 1) this.scene.add(beads);
    // 출발대와 결승 표지
    teams.forEach((t, i) => {
      const z = -width / 2 + LW / 2 + i * LW;
      const blk = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.7, 1.3), mat(0xffffff)); blk.position.set(-1.1, Y + 0.55, z); blk.castShadow = true; this.scene.add(blk);
      const top = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.08, 1.35), mat(t.color)); top.position.set(-1.1, Y + 0.92, z); this.scene.add(top);
    });
    const gate = new Label(1024, 128); gate.draw('🏁 FINISH', '#dc2626', '#fff', 80);
    const gm = new THREE.Mesh(new THREE.PlaneGeometry(width + 2, (width + 2) / 8), new THREE.MeshBasicMaterial({ map: gate.tex, transparent: true, side: THREE.DoubleSide }));
    gm.position.set(LEN + 0.6, Y + 4.5, 0); gm.rotation.y = -Math.PI / 2; this.scene.add(gm);
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 5, 10), mat(0xf8fafc)); p.position.set(LEN + 0.6, Y + 2.4, s * (width / 2 + 1)); this.scene.add(p); }
    this.crowd = stands(this.scene, -10, LEN + 20, -width / 2 - 6);
    for (let i = 0; i < 6; i++) { const t = tree(0.9 + Math.random() * 0.4); t.position.set(-10 + i * 14 + Math.random() * 4, 0, width / 2 + 9 + Math.random() * 5); this.scene.add(t); }
    // 선수: 물에 엎드린 자세 (머리 = +X 쪽, 얼굴 = 아래)
    const splashGeo = new THREE.SphereGeometry(0.16, 8, 6), splashM = mat(0xffffff, { transparent: true, opacity: 0.85 });
    this.p = teams.map((t, i) => {
      const z = -width / 2 + LW / 2 + i * LW;
      const per = new Person(t.color, t.look);
      const w2 = new THREE.Group(); w2.rotation.z = -Math.PI / 2; w2.add(per.g);
      const w1 = new THREE.Group(); w1.rotation.x = Math.PI / 2; w1.add(w2);
      const root = new THREE.Group(); root.add(w1); root.scale.setScalar(1.25); root.position.set(-1, Y + 0.1, z); this.scene.add(root);
      per.g.position.y = -1.4;                   // 몸 가운데가 기준점에 오게
      const sp = new THREE.InstancedMesh(splashGeo, splashM, 10); this.scene.add(sp);
      const lab = new Label(); lab.draw(`${t.icon} ${t.name}`, t.color); lab.sprite.scale.set(5, 1.25, 1); this.scene.add(lab.sprite);
      const medal = new Label(256, 256); medal.sprite.scale.set(2, 2, 1); medal.sprite.visible = false; this.scene.add(medal.sprite);
      return { per, root, w1, w2, sp, lab, medal, x: -1, target: -1, z, place: 0, upright: false };
    });
    this.camBase = new THREE.Vector3(LEN * 0.5 - 2, 8 + width * 0.6, width / 2 + 12 + width * 0.75);
    this.look = new THREE.Vector3(LEN * 0.5, 0.8, -width * 0.1);
    this.camera.position.copy(this.camBase); this.camera.lookAt(this.look);
    this.sun.position.set(LEN / 2 - 25, 50, 35); this.sun.target.position.set(LEN / 2, 0, 0);
    this.ready = true;
  }
  update(live) {
    const race = this.game.race;
    const order = live.filter((s) => s.avg >= race).sort((a, b) => b.avg - a.avg);
    for (const s of live) {
      const r = this.p[s.team]; if (!r) continue;
      r.target = -1 + Math.min(1, s.avg / race) * (this.LEN - 1.2);
      const place = order.findIndex((o) => o.team === s.team) + 1;
      if (place && place <= 3 && r.place !== place) { r.place = place; r.medal.draw(['🥇', '🥈', '🥉'][place - 1], null, '#fff', 190); r.medal.sprite.visible = true; }
    }
    this.paintBoard(live, (s) => (s.avg >= race ? `🏁 +${(s.avg - race).toFixed(1)}초` : `${s.avg.toFixed(1)}m`));
  }
  tick(dt, t) {
    // 물결
    const pos = this.water.geometry.attributes.position, b = this.wBase;
    for (let i = 0; i < pos.count; i++) pos.array[i * 3 + 2] = Math.sin(b[i * 3] * 0.5 + t * 2) * 0.06 + Math.cos(b[i * 3 + 1] * 0.7 + t * 1.6) * 0.05;
    pos.needsUpdate = true;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    for (const r of this.p) {
      const gap = r.target - r.x;
      r.x += gap * Math.min(1, dt * 2.4);
      const k = Math.min(1, Math.abs(gap) / 2.5);
      const fin = r.target >= this.LEN - 1.25 && gap < 0.3;
      r.root.position.x = r.x;
      if (fin) {
        if (!r.upright) { r.upright = true; r.w1.rotation.x = 0; r.w1.rotation.y = 0; r.w2.rotation.z = 0; r.root.position.y = this.Y; }
        r.per.cheer(t + r.z); r.per.g.position.y = -1.55 + Math.abs(Math.sin(t * 6 + r.z)) * 0.25;
        r.root.rotation.y = -Math.PI / 2 + Math.sin(t * 2) * 0.5;
      } else {
        // 자유형: 팔은 번갈아 크게 돌리고 발은 첨벙첨벙
        const sp = t * (5 + 5 * k);
        r.per.arms[0].rotation.x = -sp; r.per.arms[1].rotation.x = -sp + Math.PI;
        r.per.arms[0].rotation.z = 0; r.per.arms[1].rotation.z = 0;
        r.per.legs[0].rotation.x = Math.sin(t * 16) * 0.35 * (0.3 + k); r.per.legs[1].rotation.x = -Math.sin(t * 16) * 0.35 * (0.3 + k);
        r.per.body.rotation.x = 0; r.per.body.position.y = 0;
        r.per.head.rotation.y = Math.sin(sp) > 0.85 ? 0.6 : 0;    // 숨쉬기
        r.root.position.y = this.Y + 0.1 + Math.sin(t * 4 + r.z) * 0.05;
        r.w1.rotation.y = Math.sin(sp) * 0.12;                       // 몸이 좌우로 굴러감
      }
      // 물보라
      for (let i = 0; i < 10; i++) {
        const ph = (t * 2.2 + i / 10) % 1;
        const on = !fin && k > 0.04;
        v.set(r.x - 1.6 - ph * 1.6 + (i % 3) * 0.3, on ? this.Y + 0.1 + Math.sin(ph * Math.PI) * 0.6 : -5, r.z + ((i % 2) - 0.5) * 0.7);
        sc.setScalar(on ? (1 - ph) * (0.6 + k) : 0.001);
        m4.compose(v, q, sc); r.sp.setMatrixAt(i, m4);
      }
      r.sp.instanceMatrix.needsUpdate = true;
      r.lab.sprite.position.set(r.x, this.Y + (fin ? 3.2 : 2.2), r.z);
      r.medal.sprite.position.set(r.x, this.Y + (fin ? 5 : 4), r.z);
    }
    bounce(this.crowd, t);
    const lead = Math.max(...this.p.map((r) => r.x));
    const cx = this.camBase.x + Math.max(-6, Math.min(8, (lead - this.LEN * 0.5) * 0.25));
    this.camera.position.x += (cx - this.camera.position.x) * Math.min(1, dt * 1.5);
    this.camera.lookAt(this.look.x + (this.camera.position.x - this.camBase.x), this.look.y, this.look.z);
  }
}

// ---------- 🏹 양궁 사대 ----------
class Range extends Base {
  constructor(el, teams, game) {
    super(el, teams);
    this.game = game;
    const n = teams.length, SP = this.SP = 5.2, W = (n - 1) * SP, DIST = this.DIST = 17;
    sky(this.scene, 0x60a5fa, 0xfef3c7);
    this.ground(0x65a30d);
    const lane = new THREE.Mesh(new THREE.PlaneGeometry(W + 10, DIST + 6), mat(0x86c232)); lane.rotation.x = -Math.PI / 2; lane.position.set(0, 0.01, -DIST / 2); lane.receiveShadow = true; this.scene.add(lane);
    const lineM = mat(0xffffff);
    const shoot = new THREE.Mesh(new THREE.BoxGeometry(W + 8, 0.02, 0.15), lineM); shoot.position.set(0, 0.02, 1.2); this.scene.add(shoot);
    // 뒤쪽 흙둑과 나무
    const berm = new THREE.Mesh(new THREE.BoxGeometry(W + 30, 3, 4), mat(0x9a6b3c)); berm.position.set(0, 1.5, -DIST - 5); berm.receiveShadow = true; this.scene.add(berm);
    for (let i = 0; i < 9; i++) { const t = tree(1 + Math.random() * 0.4); t.position.set(-W / 2 - 14 + i * ((W + 28) / 8), 0, -DIST - 9 - Math.random() * 4); this.scene.add(t); }
    // 바람 깃발
    this.flags = [];
    for (const s of [-1, 1]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 5, 8), mat(0xf8fafc)); pole.position.set(s * (W / 2 + 4), 2.5, -DIST / 2); this.scene.add(pole);
      const f = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.8, 8, 2), mat(0xfacc15, { side: THREE.DoubleSide })); f.position.set(s * (W / 2 + 4) + 0.7, 4.5, -DIST / 2); this.scene.add(f);
      this.flags.push({ f, base: Float32Array.from(f.geometry.attributes.position.array) });
    }
    const RC = [0xf8fafc, 0x111827, 0x2563eb, 0xdc2626, 0xfacc15];
    this.arrowGeo = new THREE.CylinderGeometry(0.04, 0.04, 1.4, 6); this.arrowGeo.rotateX(Math.PI / 2);
    this.lanes = teams.map((t, i) => {
      const x = -W / 2 + i * SP;
      // 과녁: 다리 + 둥근 판
      const tg = new THREE.Group(); tg.position.set(x, 0, -DIST); tg.scale.setScalar(1.2); this.scene.add(tg);
      for (const s of [-1, 1]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.15, 3.4, 0.15), mat(0x7c4a21)); leg.position.set(s * 0.9, 1.5, -0.4); leg.rotation.x = 0.18; leg.castShadow = true; tg.add(leg); }
      const back = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.75, 0.3, 40), mat(0xd6c49a)); back.rotation.x = Math.PI / 2; back.position.set(0, 2.6, -0.2); back.castShadow = true; tg.add(back);
      RC.forEach((c, k) => { const d = new THREE.Mesh(new THREE.CircleGeometry(1.6 - k * 0.32, 40), mat(c)); d.position.set(0, 2.6, -0.04 + k * 0.004); tg.add(d); });
      const tl = new Label(); tl.draw(`${t.icon} ${t.name}`, t.color); tl.sprite.scale.set(5, 1.25, 1); tl.sprite.position.set(x, 6.4, -DIST); this.scene.add(tl.sprite);
      const sc = new Label(512, 128); sc.sprite.scale.set(4.4, 1.1, 1); sc.sprite.position.set(x, 5.3, -DIST + 0.2); this.scene.add(sc.sprite); sc.draw('—', null, '#fff', 70);
      // 궁수: 사대에 서서 과녁을 본다 (등이 카메라 쪽)
      const per = new Person(t.color, t.look); per.g.scale.setScalar(1.25); per.g.position.set(x - 0.6, 0, 0.6); per.g.rotation.y = Math.PI - 0.25; this.scene.add(per.g);
      const bow = new THREE.Group();
      const arc = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.05, 6, 20, Math.PI), mat(0x92400e)); arc.rotation.z = Math.PI / 2; bow.add(arc);
      const str = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 1.5, 4), mat(0xffffff)); bow.add(str);
      bow.position.set(0, -0.75, 0.15); per.arms[0].add(bow);
      return { t, x, tg, sc, per, arrows: [], flying: [], last: 0, recoil: 0 };
    });
    this.W = W;
    this.camera.position.set(0, 5.5 + W * 0.1, 8 + W * 0.38);
    this.camera.lookAt(0, 2.6, -DIST * 0.55);
    this.board.style.display = 'none';   // 과녁마다 점수가 있어 순위표를 숨긴다
    this.sun.position.set(-20, 40, 25); this.sun.target.position.set(0, 0, -DIST / 2);
    this.ready = true;
  }
  update(live) {
    for (const s of live) {
      const L = this.lanes[s.team]; if (!L) continue;
      L.sc.draw(s.n ? `${s.avg.toFixed(1)}점` : '—', null, '#fff', 70);
      const pts = (s.avg - L.last) * Math.max(1, s.n);
      if (s.avg > L.last + 1e-6) {
        // 늘어난 점수만큼 화살 한 발 (점수가 높을수록 가운데에 꽂힘)
        const q = Math.min(1, pts / 10);
        const r = (1 - q) * 1.45 + Math.random() * 0.12, a = Math.random() * Math.PI * 2;
        this.fire(L, new THREE.Vector3(L.x + Math.cos(a) * r * 1.2, 3.12 + Math.sin(a) * r * 1.2, -this.DIST + 0.08));
      }
      L.last = s.avg;
    }
    this.paintBoard(live, (s) => `${s.avg.toFixed(1)}점`);
  }
  fire(L, to) {
    const g = new THREE.Group();
    const shaft = new THREE.Mesh(this.arrowGeo, mat(0xfef3c7)); g.add(shaft);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.25, 6), mat(0x475569)); tip.rotation.x = -Math.PI / 2; tip.position.z = -0.8; g.add(tip);
    const fl = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.22, 0.35), mat(L.t.color)); fl.position.z = 0.6; g.add(fl);
    const fl2 = fl.clone(); fl2.rotation.z = Math.PI / 2; g.add(fl2);
    const from = new THREE.Vector3(L.x - 0.45, 2.75, 0.2);
    g.position.copy(from); this.scene.add(g);
    L.flying.push({ g, from, to, k: 0 }); L.recoil = 1;
    if (L.arrows.length + L.flying.length > 14) { const old = L.arrows.shift(); if (old) this.scene.remove(old); }
  }
  tick(dt, t) {
    const prev = new THREE.Vector3();
    for (const L of this.lanes) {
      // 활 당기기 자세 + 쏜 뒤 반동
      L.recoil = Math.max(0, L.recoil - dt * 2.5);
      L.per.arms[0].rotation.x = -1.5; L.per.arms[0].rotation.z = 0.15;
      L.per.arms[1].rotation.x = -1.35 + L.recoil * 0.5; L.per.arms[1].rotation.z = -0.9 + L.recoil * 0.6;
      L.per.body.position.y = Math.sin(t * 2 + L.x) * 0.02; L.per.body.rotation.x = -L.recoil * 0.1;
      L.flying = L.flying.filter((f) => {
        f.k += dt * 1.7;
        const k = Math.min(1, f.k);
        prev.copy(f.g.position);
        f.g.position.lerpVectors(f.from, f.to, k); f.g.position.y += Math.sin(k * Math.PI) * 1.6;
        if (k < 1) { const ahead = f.g.position.clone().multiplyScalar(2).sub(prev); f.g.lookAt(ahead); f.g.rotateY(Math.PI); }
        else { L.arrows.push(f.g); return false; }
        return true;
      });
    }
    for (const fl of this.flags) {
      const p = fl.f.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) { const x = fl.base[i * 3]; p.array[i * 3 + 2] = Math.sin(x * 3 + t * 6) * 0.12 * (x + 0.7); }
      p.needsUpdate = true;
    }
    // 팀이 많아도 맨 끝 궁수까지 화면에 들어오게 거리를 맞춘다
    const fit = (this.W / 2 + 3.5) / (Math.tan((this.camera.fov / 2) * Math.PI / 180) * this.camera.aspect) + 1;
    const z = Math.max(8 + this.W * 0.38, fit);
    this.camera.position.set(Math.sin(t * 0.2) * 0.6, 5.5 + z * 0.12, z);
    this.camera.lookAt(0, 2.6, -this.DIST * 0.55);
  }
}

// ---------- 줄지어 선 팀마다 무언가 "올라가는" 장면 공통 ----------
// 팀원 평균 점수를 0~1 로 바꿔(선두가 거의 꼭대기) 탑 높이·열기구 높이·보석 수로 보여 준다.
class Rise extends Base {
  constructor(el, teams, game, H) {
    super(el, teams);
    this.game = game; this.H = H;
    const n = teams.length, SP = this.SP = 4.7, W = this.W = (n - 1) * SP;
    const cap = game.perSec ? game.perSec * (game.duration || 30) : (game.max || 100);
    this.floor = cap * 0.12;               // 처음부터 선두가 꼭대기로 튀지 않게 하는 최소 눈금
    this.r = teams.map((t, i) => {
      const x = -W / 2 + i * SP;
      const r = { t, x, k: 0, kk: 0, avg: 0, n: 0, hop: 0, lead: false };
      this.make(r);
      r.lab = new Label(); r.lab.draw(`${t.icon} ${t.name}`, t.color); r.lab.sprite.scale.set(4.3, 1.08, 1); this.scene.add(r.lab.sprite);
      r.val = new Label(512, 128); r.val.sprite.scale.set(3.6, 0.9, 1); r.val.draw('—', null, '#fff', 64); this.scene.add(r.val.sprite);
      r.crown = new Label(256, 256); r.crown.draw('👑', null, '#fff', 180); r.crown.sprite.scale.set(1.5, 1.5, 1); r.crown.sprite.visible = false; this.scene.add(r.crown.sprite);
      return r;
    });
    this.board.style.display = 'none';   // 팀마다 머리 위에 점수가 있어 순위표는 숨긴다
    this.sun.position.set(-18, 40, 30); this.sun.target.position.set(0, 0, 0);
  }
  fmtv(v) { const g = this.game; return (g.dec ? v.toFixed(g.dec) : Math.round(v)) + (g.unit || ''); }
  update(live) {
    let top = 0;
    for (const s of live) top = Math.max(top, s.avg);
    const scale = Math.max(top * 1.12, this.floor, 1e-6);
    for (const s of live) {
      const r = this.r[s.team]; if (!r) continue;
      if (s.avg > r.avg + 1e-6) r.hop = 1;          // 점수가 오르면 깡충
      r.avg = s.avg; r.n = s.n; r.k = Math.min(1, s.avg / scale);
      r.val.draw(s.n ? this.fmtv(s.avg) : '—', null, '#fff', 64);
      r.lead = top > 0 && s.avg === top;
      r.crown.sprite.visible = r.lead;
    }
    this.paintBoard(live, (s) => this.fmtv(s.avg));
  }
  tick(dt, t) {
    for (const r of this.r) {
      r.kk += (r.k - r.kk) * Math.min(1, dt * 3);
      r.hop = Math.max(0, r.hop - dt * 2.2);
      let topY = this.pose(r, dt, t);
      if (r.per && r.per.g.parent === this.scene) topY += r.per.tall * r.per.g.scale.y;   // 사람이 맨 위에 설 때: 키 큰 모자만큼 글씨를 올림
      r.lab.sprite.position.set(r.x, topY + 1.0, 0);
      r.val.sprite.position.set(r.x, topY + 0.05, 0);
      r.crown.sprite.position.set(r.x, topY + 2.25 + Math.sin(t * 3) * 0.12, 0);
    }
    this.frame(dt, t);
    // 팀이 많아도 양 끝과 꼭대기가 다 보이게 거리를 맞춘다
    const tan = Math.tan((this.camera.fov / 2) * Math.PI / 180);
    const tall = this.H + 4.5, cy = tall / 2 - 0.3;
    const z = Math.max((this.W / 2 + 3) / (tan * this.camera.aspect), (tall / 2 + 0.8) / tan) + 3;
    this.camera.position.set(Math.sin(t * 0.15) * 0.8, cy + z * 0.16, z);
    this.camera.lookAt(0, cy - 0.2, 0);
  }
  frame() {}
  backdrop(n = 10) {
    for (let i = 0; i < n; i++) { const tr = tree(1 + Math.random() * 0.5); tr.position.set(-this.W / 2 - 14 + i * ((this.W + 28) / (n - 1)) + Math.random() * 2, 0, -9 - Math.random() * 6); this.scene.add(tr); }
  }
}

// ---------- 🧱 블록 탑 쌓기 ----------
class Tower extends Rise {
  constructor(el, teams, game) {
    super(el, teams, game, 9);
    sky(this.scene, 0x60a5fa, 0xfef9c3);
    this.ground(0x84cc16);
    this.backdrop();
    this.ready = true;
  }
  make(r) {
    const NB = this.NB = 20, BH = this.BH = 0.45;
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.9, 0.3, 24), mat(0xe5e7eb)); pad.position.set(r.x, 0.15, 0); pad.receiveShadow = true; this.scene.add(pad);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.08, 8, 32), mat(r.t.color)); ring.rotation.x = Math.PI / 2; ring.position.set(r.x, 0.3, 0); this.scene.add(ring);
    r.blocks = new THREE.InstancedMesh(new THREE.BoxGeometry(1.7, BH, 1.7), mat(0xffffff, { roughness: 0.5 }), NB);
    r.blocks.castShadow = true; r.blocks.receiveShadow = true;
    const c1 = new THREE.Color(r.t.color), c2 = new THREE.Color(r.t.color).lerp(new THREE.Color(0xffffff), 0.45);
    r.jit = [];
    for (let j = 0; j < NB; j++) { r.blocks.setColorAt(j, j % 2 ? c2 : c1); r.jit.push([(Math.random() - 0.5) * 0.25, (Math.random() - 0.5) * 0.25, (Math.random() - 0.5) * 0.3]); }
    r.blocks.count = 0; this.scene.add(r.blocks);
    r.per = new Person(r.t.color, r.t.look); r.per.g.scale.setScalar(1.05); this.scene.add(r.per.g);
    r.shown = 0; r.born = [];
  }
  pose(r, dt, t) {
    const want = Math.round(r.kk * this.NB);
    while (r.shown < want) r.born[r.shown++] = t;
    if (r.shown > want) r.shown = want;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
    for (let j = 0; j < r.shown; j++) {
      const a = Math.min(1, (t - r.born[j]) * 5);            // 위에서 툭 떨어져 앉는다
      const [jx, jz, jr] = r.jit[j];
      p.set(r.x + jx, 0.3 + this.BH / 2 + j * this.BH + (1 - a) * 1.5, jz);
      q.setFromEuler(e.set(0, jr, 0)); sc.setScalar(1);
      m4.compose(p, q, sc); r.blocks.setMatrixAt(j, m4);
    }
    r.blocks.count = r.shown; r.blocks.instanceMatrix.needsUpdate = true;
    const top = 0.3 + r.shown * this.BH;
    r.per.g.position.set(r.x, top, 0.1);
    if (r.lead && r.shown > 0) r.per.cheer(t + r.x);
    else { r.per.idle(t + r.x); r.per.arms[0].rotation.x = -0.4 - r.hop; r.per.arms[1].rotation.x = -0.4 - r.hop; }
    r.per.g.position.y = top + (r.lead && r.shown > 0 ? Math.abs(Math.sin(t * 6 + r.x)) * 0.5 : Math.sin(r.hop * Math.PI) * 0.6);
    return top + 2.9;
  }
}

// ---------- 🎈 열기구 띄우기 ----------
class Balloon extends Rise {
  constructor(el, teams, game) {
    super(el, teams, game, 10);
    sky(this.scene, 0x38bdf8, 0xfde68a);
    this.ground(0x65a30d);
    this.backdrop(8);
    // 구름
    this.clouds = [];
    const cm = mat(0xffffff, { roughness: 1 });
    for (let i = 0; i < 9; i++) {
      const g = new THREE.Group();
      for (let k = 0; k < 4; k++) { const s = new THREE.Mesh(new THREE.IcosahedronGeometry(1 + Math.random() * 0.6, 1), cm); s.position.set(k * 1.3 - 2, Math.random() * 0.5, Math.random() * 0.6); g.add(s); }
      g.position.set(-this.W / 2 - 10 + Math.random() * (this.W + 20), 6 + Math.random() * 9, -10 - Math.random() * 8);
      g.userData.v = 0.4 + Math.random() * 0.6;
      this.scene.add(g); this.clouds.push(g);
    }
    this.ready = true;
  }
  make(r) {
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.7, 0.2, 24), mat(0xd6d3d1)); pad.position.set(r.x, 0.1, 0); pad.receiveShadow = true; this.scene.add(pad);
    const b = r.bal = new THREE.Group(); this.scene.add(b);
    const env = new THREE.Mesh(new THREE.SphereGeometry(1.6, 28, 20), mat(r.t.color, { roughness: 0.45 })); env.scale.set(1, 1.18, 1); env.position.y = 4.4; env.castShadow = true; b.add(env);
    for (const y of [3.7, 4.9]) { const band = new THREE.Mesh(new THREE.TorusGeometry(y === 3.7 ? 1.55 : 1.5, 0.11, 8, 32), mat(0xffffff)); band.rotation.x = Math.PI / 2; band.position.y = y; b.add(band); }
    const neck = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.1, 20, 1, true), mat(shade(r.t.color, 0.7), { side: THREE.DoubleSide })); neck.rotation.x = Math.PI; neck.position.y = 2.65; b.add(neck);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.5, 4), mat(0x78350f)); rope.position.set(sx * 0.48, 1.65, sz * 0.48); b.add(rope); }
    const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.52, 0.7, 14), mat(0xa16207)); basket.position.y = 0.55; basket.castShadow = true; b.add(basket);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.63, 0.07, 6, 18), mat(0x713f12)); rim.rotation.x = Math.PI / 2; rim.position.y = 0.9; b.add(rim);
    r.per = new Person(r.t.color, r.t.look); r.per.g.scale.setScalar(0.62); r.per.g.position.y = 0.2; b.add(r.per.g);
    r.flame = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.5, 10), new THREE.MeshBasicMaterial({ color: 0xfb923c })); r.flame.position.y = 2.2; b.add(r.flame);
  }
  pose(r, dt, t) {
    const y = r.kk * this.H;
    r.bal.position.set(r.x + Math.sin(t * 0.8 + r.x) * 0.12 * (r.kk > 0.02 ? 1 : 0), y + Math.sin(t * 1.6 + r.x) * 0.1 * (r.kk > 0.02 ? 1 : 0), 0);
    r.bal.rotation.z = Math.sin(t * 0.9 + r.x) * 0.04;
    r.flame.visible = r.hop > 0.05; r.flame.scale.setScalar(0.6 + r.hop);
    if (r.lead && y > 0.3) { r.per.cheer(t + r.x); r.per.g.position.y = 0.2 + Math.abs(Math.sin(t * 6 + r.x)) * 0.15; }
    else { r.per.idle(t + r.x); r.per.arms[0].rotation.x = -0.3 - r.hop * 2.4; r.per.arms[1].rotation.x = -0.3; r.per.g.position.y = 0.2; }
    return r.bal.position.y + 6.3;   // 이름표는 풍선 위에
  }
  frame(dt) {
    for (const c of this.clouds) { c.position.x += c.userData.v * dt; if (c.position.x > this.W / 2 + 14) c.position.x = -this.W / 2 - 14; }
  }
}

// ---------- 💎 보물 모으기 ----------
class Treasure extends Rise {
  constructor(el, teams, game) {
    super(el, teams, game, 3.2);
    sky(this.scene, 0x7dd3fc, 0xfef3c7);
    this.ground(0x9ccc65);
    const sand = new THREE.Mesh(new THREE.PlaneGeometry(this.W + 12, 7), mat(0xf5deb3)); sand.rotation.x = -Math.PI / 2; sand.position.set(0, 0.01, 0); sand.receiveShadow = true; this.scene.add(sand);
    this.backdrop(10);
    this.ready = true;
  }
  make(r) {
    const NG = this.NG = 60;
    // 보물 상자 (뚜껑 열림)
    const box = new THREE.Group(); box.position.set(r.x - 0.2, 0, -1.0); this.scene.add(box);
    const wood = mat(0x92400e), gold = mat(0xfacc15, { metalness: 0.5, roughness: 0.35 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.0, 1.1), wood); body.position.y = 0.5; body.castShadow = true; box.add(body);
    for (const x of [-0.85, 0.85]) { const band = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.04, 1.14), gold); band.position.set(x, 0.5, 0); box.add(band); }
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.9, 16, 1, false, 0, Math.PI), wood); lid.rotation.z = Math.PI / 2; lid.rotation.x = -1.2; lid.position.set(0, 1.1, -0.65); lid.castShadow = true; box.add(lid);
    const glow = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.1, 0.9), mat(0xfde047, { emissive: 0xfacc15, emissiveIntensity: 0.6 })); glow.position.y = 1.0; box.add(glow);
    // 보석 더미 자리 (아래부터 원뿔 모양으로)
    r.spots = [];
    for (let y = 0, layer = 0; r.spots.length < NG; layer++, y += 0.26) {
      const rad = Math.max(0, 1.25 * (1 - layer / 7));
      const cnt = Math.max(1, Math.floor((2 * Math.PI * rad) / 0.42));
      for (let k = 0; k < cnt && r.spots.length < NG; k++) { const a = (k / cnt) * Math.PI * 2 + layer * 0.5; r.spots.push([Math.cos(a) * rad, 0.2 + y, Math.sin(a) * rad * 0.7]); }
    }
    r.gems = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.24, 0), mat(0xffffff, { roughness: 0.3, metalness: 0, flatShading: true, emissive: 0x555555 }), NG);
    r.gems.castShadow = true;
    const PAL = [0xfacc15, 0xef4444, 0x3b82f6, 0x10b981, 0xa855f7, 0xfacc15, 0xf472b6];
    const col = new THREE.Color();
    for (let j = 0; j < NG; j++) r.gems.setColorAt(j, col.setHex(PAL[(j * 5 + r.x * 7 | 0) % PAL.length]));
    r.gems.count = 0; this.scene.add(r.gems);
    r.per = new Person(r.t.color, r.t.look); r.per.g.scale.setScalar(1.1); this.scene.add(r.per.g);
    r.shown = 0; r.born = []; r.spin = Math.random() * 6;
  }
  pose(r, dt, t) {
    const want = Math.round(r.kk * this.NG);
    while (r.shown < want) r.born[r.shown++] = t;
    if (r.shown > want) r.shown = want;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
    for (let j = 0; j < r.shown; j++) {
      const a = Math.min(1, (t - r.born[j]) * 3);
      const [sx, sy, sz] = r.spots[j];
      p.set(r.x + 0.55 + sx, sy + (1 - a) * 2.5, 0.9 + sz);
      q.setFromEuler(e.set(0.4, j * 1.3 + t * (1 - a) * 6, 0.2)); sc.setScalar(0.4 + 0.6 * a);
      m4.compose(p, q, sc); r.gems.setMatrixAt(j, m4);
    }
    r.gems.count = r.shown; r.gems.instanceMatrix.needsUpdate = true;
    r.per.g.position.set(r.x - 1.3, 0, 0.6); r.per.g.rotation.y = 0.35;
    if (r.lead && r.shown > 0) r.per.cheer(t + r.x);
    else { r.per.idle(t + r.x); r.per.arms[0].rotation.x = -r.hop * 2.6; r.per.arms[1].rotation.x = -r.hop * 2.6; r.per.g.position.y = Math.sin(r.hop * Math.PI) * 0.5; }
    return 3.75;
  }
}

// ---------- 🦘 멀리뛰기 · 🎯 창던지기 · 🔨 해머던지기 — 팀마다 한 줄 경기장, 기록 자리에 깃발 ----------
class Field extends Base {
  constructor(el, teams, game) {
    super(el, teams);
    this.game = game; this.kind = game.scene3dKind || (game.max <= 12 ? 'jump' : game.max >= 95 ? 'javelin' : 'hammer');
    const n = teams.length, SP = this.SP = 4.4, W = this.W = (n - 1) * SP, DIST = this.DIST = 30;
    sky(this.scene, 0x60a5fa, 0xe0f2fe);
    this.ground(0x4d9a2a);
    const lineM = mat(0xffffff);
    // 거리 줄 (최대 기록의 1/5 마다)
    for (let k = 1; k <= 5; k++) {
      const z = -DIST * k / 5;
      const ln = new THREE.Mesh(new THREE.BoxGeometry(W + 6, 0.02, 0.1), lineM); ln.position.set(0, 0.03, z); this.scene.add(ln);
      for (const s of [-1, 1]) { const lb = new Label(256, 128); lb.draw(`${(this.game.max * k / 5).toFixed(this.game.max <= 12 ? 0 : 0)}${this.game.unit}`, null, '#fff', 64); lb.sprite.scale.set(2.4, 1.2, 1); lb.sprite.position.set(s * (W / 2 + 4.6), 0.9, z); this.scene.add(lb.sprite); }
    }
    const start = new THREE.Mesh(new THREE.BoxGeometry(W + 6, 0.03, 0.3), lineM); start.position.set(0, 0.03, 0); this.scene.add(start);
    for (let i = 0; i < 12; i++) { const t = tree(1 + Math.random() * 0.5); t.position.set(-W / 2 - 18 + i * ((W + 36) / 11), 0, -DIST - 8 - Math.random() * 5); this.scene.add(t); }
    this.lanes = teams.map((t, i) => {
      const x = -W / 2 + i * SP;
      if (this.kind === 'jump') {   // 달리는 길 + 모래판
        const rw = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 12), mat(0xb4532a)); rw.rotation.x = -Math.PI / 2; rw.position.set(x, 0.02, 7); rw.receiveShadow = true; this.scene.add(rw);
        const sand = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.1, DIST + 2), mat(0xe9c46a)); sand.position.set(x, 0.05, -DIST / 2 - 0.5); sand.receiveShadow = true; this.scene.add(sand);
      } else {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.06, 6, 28), lineM); ring.rotation.x = Math.PI / 2; ring.position.set(x, 0.04, 1.6); this.scene.add(ring);
      }
      const per = new Person(t.color, t.look); per.g.scale.setScalar(1.2); per.g.position.set(x, 0, 1.6); per.g.rotation.y = Math.PI; this.scene.add(per.g);
      const lab = new Label(); lab.draw(`${t.icon} ${t.name}`, t.color); lab.sprite.scale.set(4.2, 1.05, 1); lab.sprite.position.set(x, 4.2 + per.tall * 1.2, 1.6); this.scene.add(lab.sprite);
      // 기록 깃발
      const flag = new THREE.Group(); flag.visible = false; this.scene.add(flag);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3, 8), mat(0xf8fafc)); pole.position.y = 1.5; pole.castShadow = true; flag.add(pole);
      const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.8), mat(t.color, { side: THREE.DoubleSide })); cloth.position.set(0.68, 2.55, 0); flag.add(cloth);
      flag.position.set(x, 0, 0);
      const val = new Label(512, 128); val.sprite.scale.set(3.6, 0.9, 1); val.sprite.visible = false; this.scene.add(val.sprite);
      const crown = new Label(256, 256); crown.draw('👑', null, '#fff', 180); crown.sprite.scale.set(1.4, 1.4, 1); crown.sprite.visible = false; this.scene.add(crown.sprite);
      // 날아가는 물체
      let obj;
      if (this.kind === 'javelin') { obj = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.6, 6), mat(0x78350f)); obj.geometry.rotateX(Math.PI / 2); }
      else if (this.kind === 'hammer') { obj = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 10), mat(0x334155, { metalness: 0.5, roughness: 0.3 })); }
      if (obj) { obj.castShadow = true; obj.visible = false; this.scene.add(obj); }
      return { t, x, per, lab, flag, cloth, val, crown, obj, avg: 0, z: 0, fly: null, spin: 0 };
    });
    this.board.style.display = 'none';
    this.sun.position.set(-20, 45, 25); this.sun.target.position.set(0, 0, -DIST / 2);
    this.ready = true;
  }
  zOf(v) { return -Math.min(1, v / this.game.max) * this.DIST; }
  update(live) {
    let top = 0; for (const s of live) top = Math.max(top, s.avg);
    for (const s of live) {
      const L = this.lanes[s.team]; if (!L) continue;
      if (s.avg > L.avg + 1e-6) { L.fly = { k: 0, from: L.fly ? L.z : 0, to: this.zOf(s.avg) }; L.spin = 1; }
      L.avg = s.avg;
      L.val.draw(s.n ? fmtNum(this.game, s.avg) : '—', null, '#fff', 64);
      L.lead = top > 0 && s.avg === top;
    }
    this.paintBoard(live, (s) => fmtNum(this.game, s.avg));
  }
  tick(dt, t) {
    for (const L of this.lanes) {
      const per = L.per;
      if (L.fly) {
        const f = L.fly; f.k = Math.min(1, f.k + dt * 0.8);
        const z = f.to * f.k, h = Math.sin(f.k * Math.PI) * (this.kind === 'jump' ? 2.2 : 3 + Math.abs(f.to) * 0.25);
        if (this.kind === 'jump') {
          per.g.position.set(L.x, h, 1.6 + (z - 1.6) * f.k);
          per.g.position.z = 1.6 + (f.to - 1.6) * f.k;
          per.arms[0].rotation.x = per.arms[1].rotation.x = -2.6 + f.k; per.legs[0].rotation.x = per.legs[1].rotation.x = -0.9 * Math.sin(f.k * Math.PI);
        } else if (L.obj) {
          L.obj.visible = true; L.obj.position.set(L.x, 1.6 + h, 1.2 + (f.to - 1.2) * f.k);
          if (this.kind === 'javelin') L.obj.rotation.x = 0.7 - f.k * 1.4;
        }
        if (f.k >= 1) { L.fly = null; L.z = f.to; L.flag.position.z = f.to; L.flag.visible = true; L.val.sprite.visible = true; }
      } else if (this.kind === 'jump' && L.avg > 0) { per.idle(t + L.x); per.g.position.set(L.x, 0, L.z); }
      else per.idle(t + L.x);
      // 던지는 사람: 던진 순간 팔을 휘두르거나(창) 빙글 돈다(해머)
      if (this.kind !== 'jump') {
        L.spin = Math.max(0, L.spin - dt * 1.2);
        per.g.rotation.y = Math.PI + (this.kind === 'hammer' ? L.spin * Math.PI * 4 : 0);
        if (this.kind === 'javelin') { per.arms[1].rotation.x = -2.8 * Math.max(0, L.spin - 0.4) * 1.6 + (L.spin > 0 ? 0.8 * (1 - L.spin) : 0); }
        if (this.kind === 'hammer' && L.spin > 0) { per.arms[0].rotation.x = per.arms[1].rotation.x = -1.4; }
      }
      if (L.lead && !L.fly && this.kind !== 'jump') per.cheer(t + L.x);
      if (L.lead && !L.fly && this.kind === 'jump') { per.cheer(t + L.x); per.g.position.z = L.z; }
      if (L.obj && L.obj.visible && !L.fly) { L.obj.position.set(L.x + 0.6, this.kind === 'javelin' ? 0.9 : 0.28, L.z); if (this.kind === 'javelin') L.obj.rotation.x = -0.8; }
      L.cloth.rotation.y = Math.sin(t * 4 + L.x) * 0.25;
      const vz = L.flag.visible ? L.z : 0;
      L.val.sprite.position.set(L.x, 3.6, vz);
      L.crown.sprite.visible = !!L.lead && L.flag.visible; L.crown.sprite.position.set(L.x, 4.8 + Math.sin(t * 3) * 0.12, vz);
      L.lab.sprite.position.set(L.x, 4.2 + per.tall * 1.2 + per.g.position.y, per.g.position.z);
    }
    // 팀이 많아도 양 끝이 다 보이게
    const tan = Math.tan((this.camera.fov / 2) * Math.PI / 180);
    const z = Math.max(11 + this.W * 0.3, (this.W / 2 + 6) / (tan * this.camera.aspect) - 6);
    this.camera.position.set(Math.sin(t * 0.18) * 1.2, 8 + z * 0.35, z);
    this.camera.lookAt(0, 0, -this.DIST * 0.42);
  }
}
const fmtNum = (g, v) => (g.dec ? v.toFixed(g.dec) : Math.round(v)) + (g.unit || '');

// ---------- 🏋️ 역도 — 팀 평균 무게만큼 원판이 붙은 바벨을 번쩍 ----------
class Lift extends Rise {
  constructor(el, teams, game) {
    super(el, teams, game, 6.5);
    sky(this.scene, 0x312e81, 0x6366f1);
    this.ground(0x1e293b);
    const back = new THREE.Mesh(new THREE.BoxGeometry(this.W + 40, 14, 1), mat(0x1e1b4b)); back.position.set(0, 7, -8); this.scene.add(back);
    this.ready = true;
  }
  make(r) {
    const pl = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.3, 3), mat(0xa16207)); pl.position.set(r.x, 0.15, 0); pl.receiveShadow = true; pl.castShadow = true; this.scene.add(pl);
    r.per = new Person(r.t.color, r.t.look); r.per.g.scale.setScalar(1.1); r.per.g.position.set(r.x, 0.3, 0); this.scene.add(r.per.g);
    const bb = r.bar = new THREE.Group(); this.scene.add(bb);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.6, 8), mat(0xcbd5e1, { metalness: 0.6, roughness: 0.3 })); rod.rotation.z = Math.PI / 2; bb.add(rod);
    const PC = [0xdc2626, 0x2563eb, 0xfacc15, 0x16a34a, 0xf8fafc];
    r.plates = [];
    for (let k = 0; k < 5; k++) for (const s of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.62 - k * 0.04, 0.62 - k * 0.04, 0.16, 24), mat(PC[k])); p.rotation.z = Math.PI / 2; p.position.x = s * (1.25 + k * 0.17); p.castShadow = true; p.visible = false; bb.add(p); r.plates.push({ p, k });
    }
    r.press = 0;
  }
  pose(r, dt, t) {
    const n = Math.min(5, Math.ceil((r.avg || 0) / 40));
    for (const q of r.plates) q.p.visible = q.k < n;
    r.press = Math.max(0, r.press - dt * 1.5); if (r.hop > 0.95) r.press = 1;
    const per = r.per, s = per.g.scale.y;
    const up = r.avg > 0 ? 1 - Math.sin(r.press * Math.PI) * 0.45 : 0;
    per.idle(t + r.x);
    per.legs[0].rotation.x = 0; per.legs[1].rotation.x = 0;
    per.arms[0].rotation.x = per.arms[1].rotation.x = -0.2 - up * 2.9;
    per.arms[0].rotation.z = -0.35 * up; per.arms[1].rotation.z = 0.35 * up;
    per.body.position.y = -Math.sin(r.press * Math.PI) * 0.2;
    const y = r.avg > 0 ? 0.3 + (1.5 + 0.62) * s + up * 1.25 * s : 0.3 + 0.62;
    r.bar.position.set(r.x, y, r.avg > 0 ? 0 : 0.9);
    r.bar.rotation.z = r.lead ? Math.sin(t * 2) * 0.03 : 0;
    return Math.max(y + 0.9, 3.6);
  }
}

// ---------- 🤸 높이뛰기 — 팀 평균 높이에 바가 걸리고, 기록이 오르면 선수가 넘는다 ----------
class HighBar extends Rise {
  constructor(el, teams, game) {
    super(el, teams, game, 6.5);
    sky(this.scene, 0x60a5fa, 0xfef9c3);
    this.ground(0x4d9a2a);
    this.backdrop();
    this.ready = true;
  }
  make(r) {
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 5.6, 8), mat(0xe2e8f0)); p.position.set(r.x + s * 1.5, 2.8, 0); p.castShadow = true; this.scene.add(p); }
    r.rod = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3, 8), mat(0xef4444)); r.rod.rotation.z = Math.PI / 2; this.scene.add(r.rod);
    const mt = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.6, 2.4), mat(0x2563eb)); mt.position.set(r.x, 0.3, -1.7); mt.receiveShadow = true; mt.castShadow = true; this.scene.add(mt);
    r.per = new Person(r.t.color, r.t.look); r.per.g.scale.setScalar(0.9); this.scene.add(r.per.g);
    r.j = 1; r.seen = 0;
  }
  barY(v) { return v > 0 ? 0.6 + Math.max(0, (v - 100) / 160) * 4.6 : 1.8; }
  pose(r, dt, t) {
    if (r.avg > r.seen + 1e-6) { r.seen = r.avg; r.j = 0; }
    r.j = Math.min(1, r.j + dt * 0.8);
    r.cur = (r.cur || 1.8) + (this.barY(r.avg) - (r.cur || 1.8)) * Math.min(1, dt * 3);
    const by = r.cur, per = r.per;
    r.rod.position.set(r.x, by, 0);
    if (r.j < 1) {   // 등으로 넘기(배면뛰기)
      const k = r.j;
      per.g.position.set(r.x, Math.sin(k * Math.PI) * (by + 0.3), 2.2 - 4 * k);
      per.g.rotation.set(-Math.sin(k * Math.PI) * 1.4, Math.PI, 0);
      per.arms[0].rotation.x = per.arms[1].rotation.x = 0.4; per.legs[0].rotation.x = per.legs[1].rotation.x = -0.6 * k;
    } else {
      per.g.rotation.set(0, 0, 0); per.g.position.set(r.x, 0, 2.2);
      if (r.lead && r.avg > 0) per.cheer(t + r.x); else per.idle(t + r.x);
    }
    return Math.max(by + 0.9, 5.9);
  }
}

// ---------- 📊 전체 순위 — 팀 기둥이 점수만큼 솟고, 1등은 가운데 꼭대기에서 환호 ----------
class Standings extends Base {
  constructor(el, teams) {
    super(el, teams);
    sky(this.scene, 0x1e1b4b, 0x7c3aed);
    this.scene.fog = null;
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(40, 40, 0.4, 48), mat(0x312e81)); floor.position.y = -0.2; floor.receiveShadow = true; this.scene.add(floor);
    const n = teams.length, SP = this.SP = n > 8 ? 3.4 : 4.2;
    this.W = (n - 1) * SP;
    this.cols = teams.map((t) => {
      const g = new THREE.Group(); this.scene.add(g);
      const geo = new THREE.CylinderGeometry(1.25, 1.35, 1, 28); geo.translate(0, 0.5, 0);
      const col = new THREE.Mesh(geo, mat(t.color, { roughness: 0.4 })); col.castShadow = true; col.receiveShadow = true; g.add(col);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 0.16, 28), mat(0xffffff, { roughness: 0.3 })); g.add(cap);
      const per = new Person(t.color, t.look); per.g.scale.setScalar(0.85); g.add(per.g);
      const lab = new Label(); lab.draw(`${t.icon} ${t.name}`, t.color); lab.sprite.scale.set(SP * 0.95, SP * 0.95 / 4, 1); this.scene.add(lab.sprite);
      const pts = new Label(512, 128); pts.sprite.scale.set(3, 0.75, 1); this.scene.add(pts.sprite);
      const rk = new Label(256, 256); rk.sprite.scale.set(1.5, 1.5, 1); this.scene.add(rk.sprite);
      return { t, g, col, cap, per, lab, pts, rk, h: 0.05, H: 0.05, x: 0, X: 0, rank: 0, delay: 0, v: -1 };
    });
    // 반짝이 (1등 위에서 떨어짐)
    const N = 160; this.conf = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.02, 0.1), mat(0xffffff, { side: THREE.DoubleSide }), N);
    const PAL = [0xfacc15, 0xef4444, 0x22c55e, 0x3b82f6, 0xec4899, 0xffffff], c = new THREE.Color();
    this.cf = Array.from({ length: N }, (_, i) => { this.conf.setColorAt(i, c.setHex(PAL[i % PAL.length])); return { x: (Math.random() - 0.5) * 6, y: Math.random() * 14, z: (Math.random() - 0.5) * 4, s: 0.6 + Math.random(), r: Math.random() * 6 }; });
    this.scene.add(this.conf);
    const spot = new THREE.SpotLight(0xfff7d6, 60, 40, 0.35, 0.6); spot.position.set(0, 16, 8); this.scene.add(spot); this.spot = spot; this.scene.add(spot.target);
    this.board.style.display = 'none';
    this.sun.intensity = 1.6;
    this.started = 0;
    this.ready = true;
  }
  // items: [{ key: 팀번호, value: 점수, text?, rank?, h? }]
  //   전체 순위: value = 누적 점수 · 게임 결과: rank·h(0~1 기둥 높이)·text(기록 +점수)를 직접 준다
  //   items 에 없는 팀(그 게임에 안 나온 팀)은 무대에서 뺀다
  update(items) {
    const sorted = [...items].sort((a, b) => (a.rank && b.rank ? a.rank - b.rank : b.value - a.value) || a.key - b.key);
    const max = Math.max(1, ...items.map((i) => i.value));
    const n = sorted.length;
    const inSet = new Set(items.map((i) => i.key));
    for (const c of this.cols) { const on = inSet.has(c.t.i); c.g.visible = on; c.lab.sprite.visible = on; c.pts.sprite.visible = on; if (!on) c.rk.sprite.visible = false; c.off = !on; }
    this.W = Math.max(0, (n - 1) * this.SP);
    sorted.forEach((it, i) => {
      const c = this.cols[it.key]; if (!c) return;
      const rank = it.rank || sorted.findIndex((o) => o.value === it.value) + 1;   // 같은 점수는 같은 등수
      // 1등이 가운데, 2·3등이 양옆 … 바깥으로
      const slot = i === 0 ? 0 : (i % 2 ? -1 : 1) * Math.ceil(i / 2);
      c.X = slot * this.SP; c.H = 0.4 + (it.h != null ? it.h : it.value / max) * 7;
      const txt = it.text || `${it.value}점`;
      if (c.v !== txt) { const long = txt.length > 9; c.pts.draw(txt, null, '#fff', long ? 60 : 72); c.pts.sprite.scale.set(long ? 4.6 : 3, long ? 1.15 : 0.75, 1); c.v = txt; }
      if (c.rank !== rank) { c.rank = rank; c.rk.draw(rank <= 3 ? ['🥇', '🥈', '🥉'][rank - 1] : `${rank}`, rank <= 3 ? null : 'rgba(15,23,42,.75)', '#fff', rank <= 3 ? 190 : 120); }
      c.delay = (n - 1 - i) * 0.35;   // 꼴찌부터 차례로 솟는다
      if (!this.started) c.x = c.X;
    });
    this.top = sorted[0] && sorted[0].value > 0 ? sorted[0].key : -1;
    this.started = this.started || 1;
  }
  tick(dt, t) {
    for (const c of this.cols) {
      const grow = t > c.delay;
      c.h += ((grow ? c.H : 0.05) - c.h) * Math.min(1, dt * 2.2);
      c.x += (c.X - c.x) * Math.min(1, dt * 3);
      c.g.position.x = c.x;
      c.col.scale.y = c.h; c.cap.position.y = c.h + 0.08;
      c.per.g.position.set(0, c.h + 0.16, 0);
      const done = Math.abs(c.h - c.H) < 0.15;
      if (c.t.i === this.top && done) { c.per.cheer(t); c.per.g.position.y += c.h + 0.16; }   // cheer 는 깡충 높이만 주므로 기둥 꼭대기를 더한다
      else { c.per.idle(t + c.x); c.per.g.position.y = c.h + 0.16; }
      const top = c.h + 0.16 + (2.7 + c.per.tall) * 0.85 + (c.t.i === this.top ? 0.6 : 0);   // 1등은 깡충 뛰니 글씨를 조금 더 위로
      c.pts.sprite.position.set(c.x, top + 0.35, 0.2);
      c.lab.sprite.position.set(c.x, top + 1.15, 0.2);
      c.rk.sprite.position.set(c.x, Math.max(0.9, c.h * 0.5), 1.5);
      c.rk.sprite.visible = !c.off && c.h > 0.5;
    }
    // 반짝이: 1등 기둥이 다 솟은 뒤
    const lead = this.cols[this.top];
    const show = lead && Math.abs(lead.h - lead.H) < 0.3;
    this.conf.visible = !!show;
    if (show) {
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1);
      this.cf.forEach((f, i) => {
        f.y -= dt * 2.2 * f.s; if (f.y < lead.h) f.y = lead.h + 9 + Math.random() * 4;
        p.set(lead.x + f.x + Math.sin(t * 2 + i) * 0.4, f.y, f.z); q.setFromEuler(e.set(t * 3 * f.s + f.r, t * 2 + f.r, 0));
        m4.compose(p, q, s); this.conf.setMatrixAt(i, m4);
      });
      this.conf.instanceMatrix.needsUpdate = true;
      this.spot.target.position.set(lead.x, lead.h, 0);
    }
    const tan = Math.tan((this.camera.fov / 2) * Math.PI / 180);
    const hi = Math.max(...this.cols.filter((c) => !c.off).map((c) => c.H), 1) + 4.5;
    const z = Math.max((this.W / 2 + 3.2) / (tan * this.camera.aspect), (hi / 2 + 1.5) / tan) + 2;
    this.camera.position.set(Math.sin(t * 0.25) * 1.5, hi * 0.55 + z * 0.12, z);
    this.camera.lookAt(0, hi * 0.47, 0);
  }
}

// ---------- 🏆 시상식 — 밤 무대 위 1·2·3등 시상대, 꼴찌부터 한 팀씩 하늘에서 내려와 선다 ----------
class Ceremony extends Base {
  constructor(el, teams) {
    super(el, teams);
    this.isCeremony = true;
    sky(this.scene, 0x0b1026, 0x3b1d6e);
    this.scene.fog = null;
    this.sun.intensity = 0.9;
    const stage = new THREE.Mesh(new THREE.CylinderGeometry(26, 27, 0.6, 64), mat(0x1e1b4b, { roughness: 0.35 })); stage.position.y = -0.3; stage.receiveShadow = true; this.scene.add(stage);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(26.2, 0.18, 8, 96), mat(0xfacc15, { emissive: 0xfacc15, emissiveIntensity: 0.6 })); rim.rotation.x = Math.PI / 2; this.scene.add(rim);
    // 뒤 막(커튼)과 현수막
    const cur = new THREE.Mesh(new THREE.CylinderGeometry(30, 30, 22, 64, 1, true, Math.PI * 0.62, Math.PI * 0.76), mat(0x7f1d1d, { side: THREE.BackSide, roughness: 0.9 }));
    cur.position.set(0, 10, 4); this.scene.add(cur);
    const ban = new Label(1024, 192); ban.draw('🏆 라온 게임 천국 시상식', '#b45309', '#fff', 96); ban.sprite.scale.set(16, 3, 1); ban.sprite.position.set(0, 13.2, -12); this.scene.add(ban.sprite);
    // 시상대 (2 · 1 · 3)
    const STEP = { 1: [0, 3.2, 0xfacc15], 2: [-3.4, 2.2, 0xcbd5e1], 3: [3.4, 1.5, 0xd97706] };
    this.steps = {};
    for (const r of [1, 2, 3]) {
      const [x, h, c] = STEP[r];
      const b = new THREE.Mesh(new THREE.BoxGeometry(3.3, h, 3), mat(0xf8fafc, { roughness: 0.4 })); b.position.set(x, h / 2, 0); b.castShadow = true; b.receiveShadow = true; this.scene.add(b);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(3.36, 0.22, 3.06), mat(c, { metalness: 0.5, roughness: 0.3, emissive: c, emissiveIntensity: 0.15 })); trim.position.set(x, h - 0.11, 0); this.scene.add(trim);
      const num = new Label(256, 256); num.draw(String(r), null, '#' + new THREE.Color(c).getHexString(), 200); num.sprite.scale.set(1.6, 1.6, 1); num.sprite.position.set(x, h * 0.45, 1.7); this.scene.add(num.sprite);
      const q = new Label(256, 256); q.draw('?', 'rgba(15,23,42,.7)', '#fff', 170); q.sprite.scale.set(1.5, 1.5, 1); q.sprite.position.set(x, h + 1.6, 0); this.scene.add(q.sprite);
      // 공개될 때 켜지는 빛기둥
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 2.2, 18, 24, 1, true), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
      beam.position.set(x, h + 9, 0); this.scene.add(beam);
      this.steps[r] = { x, h, q, beam };
    }
    // 팀마다 선수·이름·점수 (공개 전엔 숨김)
    this.p = teams.map((t) => {
      const per = new Person(t.color, t.look); per.g.visible = false; this.scene.add(per.g);
      const lab = new Label(); lab.draw(`${t.icon} ${t.name}`, t.color); lab.sprite.scale.set(4.4, 1.1, 1); lab.sprite.visible = false; this.scene.add(lab.sprite);
      const pts = new Label(512, 128); pts.sprite.scale.set(3.2, 0.8, 1); pts.sprite.visible = false; this.scene.add(pts.sprite);
      const rk = new Label(256, 256); rk.sprite.scale.set(1.2, 1.2, 1); rk.sprite.visible = false; this.scene.add(rk.sprite);
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 0.5, 24), mat(t.color)); ped.position.y = 0.25; ped.visible = false; ped.receiveShadow = true; this.scene.add(ped);
      return { t, per, lab, pts, rk, ped, rank: 0, x: 0, y: 0, z: 0, born: -1 };
    });
    this.crown = new Label(256, 256); this.crown.draw('👑', null, '#fff', 190); this.crown.sprite.scale.set(1.8, 1.8, 1); this.crown.sprite.visible = false; this.scene.add(this.crown.sprite);
    // 반짝이 · 불꽃
    const N = 260; this.conf = new THREE.InstancedMesh(new THREE.BoxGeometry(0.18, 0.02, 0.11), mat(0xffffff, { side: THREE.DoubleSide }), N);
    const PAL = [0xfacc15, 0xef4444, 0x22c55e, 0x3b82f6, 0xec4899, 0xffffff], c = new THREE.Color();
    this.cf = Array.from({ length: N }, (_, i) => { this.conf.setColorAt(i, c.setHex(PAL[i % PAL.length])); return { x: (Math.random() - 0.5) * 22, y: 4 + Math.random() * 14, z: (Math.random() - 0.5) * 8, s: 0.6 + Math.random(), r: Math.random() * 6 }; });
    this.conf.visible = false; this.scene.add(this.conf);
    this.fw = []; this.fwT = 0;
    this.camera.fov = 42; this.camera.updateProjectionMatrix();
    this.board.style.display = 'none';
    this.all = false; this.span = 6;
    this.ready = true;
  }
  // order: 등수 순서의 팀 [{ i, total }] · step: 꼴찌부터 몇 팀 공개했나
  update({ order, step }) {
    const n = order.length;
    let k = 0;
    order.forEach((t, idx) => {
      const r = idx + 1, P = this.p[t.i]; if (!P) return;
      const on = r > n - step;
      if (r <= 3) { this.steps[r].q.sprite.visible = !on; }
      if (!on) { P.per.g.visible = P.lab.sprite.visible = P.pts.sprite.visible = P.rk.sprite.visible = P.ped.visible = false; P.born = -1; return; }
      if (P.born < 0) P.born = this.t;   // 지금 막 공개
      P.rank = r;
      if (r <= 3) { const s = this.steps[r]; P.x = s.x; P.y = s.h; P.z = 0; }
      else { k = r - 4; const side = k % 2 ? 1 : -1, j = Math.floor(k / 2); P.x = side * (7.6 + j * 2.7); P.y = 0.5; P.z = 1.2 + j * 0.9; P.ped.position.set(P.x, 0.25, P.z); P.ped.visible = true; }
      P.per.g.visible = P.lab.sprite.visible = P.pts.sprite.visible = true;
      P.pts.draw(`${t.total}점`, null, '#fff', 72);
      if (r > 3) { P.rk.draw(`${r}위`, 'rgba(15,23,42,.8)', '#fff', 90); P.rk.sprite.visible = true; P.rk.sprite.position.set(P.x, 1.3, P.z + 1.1); }
    });
    this.span = Math.max(6, ...this.p.filter((P) => P.per.g.visible).map((P) => Math.abs(P.x) + 2.5));
    this.all = step >= n && n > 0;
    this.first = order[0] ? this.p[order[0].i] : null;
  }
  tick(dt, t) {
    for (const r of [1, 2, 3]) {   // 공개된 자리에 빛기둥이 켜진다
      const s = this.steps[r], lit = !s.q.sprite.visible;
      s.beam.material.opacity += ((lit ? (this.all ? 0.16 : 0.1) : 0) - s.beam.material.opacity) * Math.min(1, dt * 3);
      s.q.sprite.position.y = s.h + 1.6 + Math.sin(t * 2 + r) * 0.15;
    }
    for (const P of this.p) {
      if (!P.per.g.visible) continue;
      const a = Math.min(1, (t - P.born) / 0.9);            // 하늘에서 툭 내려와 선다
      const drop = (1 - a) * (1 - a) * 9;
      const win = this.all ? P.rank <= 3 : P.rank === 1;
      P.per.g.position.set(P.x, P.y + drop, P.z);
      P.per.g.rotation.y = P.x ? -Math.atan2(P.x, 22) * 0.6 : 0;
      if (a >= 1 && win) { P.per.cheer(t + P.x); P.per.g.position.y += P.y; }
      else { P.per.idle(t + P.x); P.per.g.position.y = P.y + drop; if (this.all) { P.per.arms[0].rotation.x = P.per.arms[1].rotation.x = -1.2 + Math.abs(Math.sin(t * 9 + P.x)) * 0.4; } }   // 박수
      const head = P.y + drop + 2.9 + P.per.tall + (win ? 0.5 : 0);
      P.pts.sprite.position.set(P.x, head + 0.1, P.z);
      P.lab.sprite.position.set(P.x, head + 0.95, P.z);
    }
    // 1등 공개 후: 왕관 · 반짝이 · 불꽃
    const F = this.all && this.first;
    this.crown.sprite.visible = !!F;
    if (F) this.crown.sprite.position.set(F.x, F.y + 5.6 + F.per.tall + Math.sin(t * 3) * 0.15, 0);
    this.conf.visible = !!F;
    if (F) {
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1);
      this.cf.forEach((f, i) => {
        f.y -= dt * 2 * f.s; if (f.y < 0) f.y = 14 + Math.random() * 4;
        p.set(f.x + Math.sin(t * 2 + i) * 0.4, f.y, f.z); q.setFromEuler(e.set(t * 3 * f.s + f.r, t * 2 + f.r, 0));
        m4.compose(p, q, s); this.conf.setMatrixAt(i, m4);
      });
      this.conf.instanceMatrix.needsUpdate = true;
      this.fwT -= dt;
      if (this.fwT <= 0) { this.fwT = 0.7 + Math.random() * 0.6; this.burst(new THREE.Vector3((Math.random() - 0.5) * 24, 10 + Math.random() * 5, -8 - Math.random() * 4), t); }
    }
    this.fw = this.fw.filter((b) => {
      const k = (t - b.t0) / 1.6;
      if (k >= 1) { this.scene.remove(b.pts); b.pts.geometry.dispose(); b.pts.material.dispose(); return false; }
      const pos = b.pts.geometry.attributes.position;
      for (let i = 0; i < b.v.length; i++) { const v = b.v[i]; pos.array[i * 3] = b.c.x + v.x * k * 5; pos.array[i * 3 + 1] = b.c.y + v.y * k * 5 - k * k * 2.5; pos.array[i * 3 + 2] = b.c.z + v.z * k * 5; }
      pos.needsUpdate = true; b.pts.material.opacity = 1 - k;
      return true;
    });
    // 공개된 팀이 모두 보이게 거리를 맞추고, 천천히 좌우로 흔든다
    const tan = Math.tan((this.camera.fov / 2) * Math.PI / 180);
    const z = Math.max((this.span + 1.5) / (tan * this.camera.aspect), 9 / tan) + 2;
    this.camera.position.set(Math.sin(t * 0.22) * 2.2, 4.2 + z * 0.12, z);
    this.camera.lookAt(0, 3.6, 0);
  }
  burst(c, t) {
    const n = 70, v = [], arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, b = Math.acos(Math.random() * 2 - 1); v.push(new THREE.Vector3(Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a))); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    const col = [0xfacc15, 0xf472b6, 0x60a5fa, 0x4ade80, 0xffffff][Math.floor(Math.random() * 5)];
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: col, size: 0.35, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.scene.add(pts); this.fw.push({ pts, v, c, t0: t });
  }
}

// ---------- 👋 대기실 팀 현황 — 팀 선수가 받침대에서 손을 흔들고, 들어온 사람 수만큼 작은 팀원이 선다 ----------
class LobbyStage extends Base {
  constructor(el, teams, opts) {
    super(el, teams);
    this.onPick = (opts && opts.onPick) || null;
    el.className = 'arena3d lobby3d';   // Base 가 arena3d 로 덮어쓰므로 대기실 모양을 다시 붙인다
    sky(this.scene, 0x38bdf8, 0xe0f2fe);
    this.scene.fog = null;
    this.ground(0x65a30d);
    const n = teams.length, SP = this.SP = n > 8 ? 2.85 : 3.3, W = this.W = (n - 1) * SP;
    // 줄에 매단 삼각 깃발
    const PAL = [0xef4444, 0xfacc15, 0x22c55e, 0x3b82f6, 0xec4899, 0xf97316];
    const flagGeo = new THREE.BufferGeometry(); flagGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.3, 0, 0, 0.3, 0, 0, 0, -0.55, 0]), 3)); flagGeo.computeVertexNormals();
    this.flags = [];
    const span = W + 8, NF = Math.round(span / 0.9);
    for (let k = 0; k <= NF; k++) {
      const x = -span / 2 + k * (span / NF), y = 5.6 - Math.sin((k / NF) * Math.PI) * 0.9;
      const f = new THREE.Mesh(flagGeo, mat(PAL[k % PAL.length], { side: THREE.DoubleSide })); f.position.set(x, y, -1.6); this.scene.add(f); this.flags.push(f);
    }
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 6, 8), mat(0xf8fafc)); p.position.set(s * span / 2, 3, -1.6); this.scene.add(p); }
    for (let i = 0; i < 8; i++) { const tr = tree(0.9 + Math.random() * 0.4); tr.position.set(-W / 2 - 10 + i * ((W + 20) / 7), 0, -7 - Math.random() * 3); this.scene.add(tr); }
    this.pick = [];
    this.r = teams.map((t, i) => {
      const x = -W / 2 + i * SP;
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.25, 0.6, 28), mat(t.color, { roughness: 0.45 })); ped.position.set(x, 0.3, 0); ped.castShadow = true; ped.receiveShadow = true; this.scene.add(ped);
      const per = new Person(t.color, t.look); per.g.scale.setScalar(0.95); per.g.position.set(x, 0.6, 0); this.scene.add(per.g);
      const lab = new Label(); lab.draw(`${t.icon} ${t.name}`, t.color, '#fff', 84); lab.sprite.scale.set(SP * 0.98, SP * 0.245, 1); this.scene.add(lab.sprite);
      const cnt = new Label(512, 128); cnt.sprite.scale.set(SP * 0.8, SP * 0.2, 1); this.scene.add(cnt.sprite);
      const crown = new Label(256, 256); crown.draw('👑', null, '#fff', 180); crown.sprite.scale.set(1, 1, 1); crown.sprite.visible = false; this.scene.add(crown.sprite);
      // 작은 팀원 (최대 8명까지 보임)
      const mini = [];
      for (let k = 0; k < 8; k++) {
        const g = new THREE.Group();
        const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.18, 4, 8), mat(t.color)); b.position.y = 0.27; b.castShadow = true; g.add(b);
        const h = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), mat(SKIN)); h.position.y = 0.66; g.add(h);
        const a = (k / 8) * Math.PI * 0.9 - Math.PI * 0.45;   // 받침대 앞쪽에 반원으로
        g.position.set(x + Math.sin(a) * 1.55, 0, Math.cos(a) * 1.55 + 0.2); g.visible = false; this.scene.add(g); mini.push(g);
      }
      [ped, ...per.g.children].forEach((o) => { o.userData.team = i; });
      per.g.traverse((o) => { o.userData.team = i; });
      this.pick.push(ped, per.g);
      return { t, x, ped, per, lab, cnt, crown, mini, n: -1, total: 0, hop: 0, born: [], hover: 0 };
    });
    // 선수를 누르면 팀 꾸미기 · 올리면 손 모양 커서
    this.ray = new THREE.Raycaster(); this.mouse = new THREE.Vector2(); this.hoverT = -1;
    const hit = (e) => {
      const r = this.renderer.domElement.getBoundingClientRect();
      this.mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      this.ray.setFromCamera(this.mouse, this.camera);
      const h = this.ray.intersectObjects(this.pick, true)[0];
      return h ? h.object.userData.team : -1;
    };
    this.onMove = (e) => { this.hoverT = hit(e); el.style.cursor = this.hoverT >= 0 ? 'pointer' : ''; };
    this.onClick = (e) => { const i = hit(e); if (i >= 0 && this.onPick) this.onPick(i); };
    el.addEventListener('pointermove', this.onMove); el.addEventListener('click', this.onClick);
    el.addEventListener('pointerleave', () => { this.hoverT = -1; el.style.cursor = ''; });
    this.board.style.display = 'none';
    this.camera.fov = 30; this.camera.updateProjectionMatrix();
    this.sun.position.set(-12, 30, 20); this.sun.target.position.set(0, 0, 0);
    this.ready = true;
  }
  // teams: [{ i, online, total }]
  update(teams) {
    const top = Math.max(0, ...teams.map((t) => t.total));
    for (const t of teams) {
      const r = this.r[t.i]; if (!r) continue;
      if (r.n >= 0 && t.online > r.n) r.hop = 1;            // 누가 들어오면 깡충
      if (r.n !== t.online || r.total !== t.total) r.cnt.draw(`${t.online}명 · ${t.total}점`, 'rgba(15,23,42,.72)', '#fff', 80);
      for (let k = 0; k < r.mini.length; k++) { const on = k < t.online; if (on && !r.mini[k].visible) r.born[k] = this.t; r.mini[k].visible = on; }
      r.n = t.online; r.total = t.total;
      r.crown.sprite.visible = top > 0 && t.total === top;
    }
  }
  tick(dt, t) {
    for (const r of this.r) {
      r.hop = Math.max(0, r.hop - dt * 1.6);
      r.hover += ((this.hoverT === r.t.i ? 1 : 0) - r.hover) * Math.min(1, dt * 10);
      const per = r.per;
      per.idle(t + r.x);
      // 차례로 손 흔들기
      const wave = Math.max(0, Math.sin(t * 1.3 - r.x * 0.35));
      per.arms[1].rotation.x = -Math.PI * 0.85 * Math.min(1, wave * 2); per.arms[1].rotation.z = 0.4 + Math.sin(t * 9) * 0.35 * Math.min(1, wave * 2);
      const s = 0.95 * (1 + r.hover * 0.12);
      per.g.scale.setScalar(s);
      per.g.position.y = 0.6 + Math.sin(r.hop * Math.PI) * 1.1;
      per.g.rotation.y = Math.sin(t * 0.8 + r.x) * 0.25;
      r.mini.forEach((m, k) => { if (!m.visible) return; const a = Math.min(1, (t - (r.born[k] || 0)) * 3); m.scale.setScalar(a); m.position.y = Math.abs(Math.sin(t * 5 + k + r.x)) * 0.12; });
      const head = 0.6 + (2.7 + per.tall) * s + per.g.position.y - 0.6;
      r.lab.sprite.position.set(r.x, head + 0.65, 0);
      r.cnt.sprite.position.set(r.x, head + 0.05, 0);
      r.crown.sprite.position.set(r.x, head + 1.45 + Math.sin(t * 3) * 0.08, 0);
    }
    this.flags.forEach((f, k) => { f.rotation.x = Math.sin(t * 3 + k * 0.7) * 0.35; });
    const tan = Math.tan((this.camera.fov / 2) * Math.PI / 180);
    const z = Math.max((this.W / 2 + 2.2) / (tan * this.camera.aspect), 3.0 / tan);
    this.camera.position.set(Math.sin(t * 0.2) * 0.6, 2.4 + z * 0.1, z);
    this.camera.lookAt(0, 1.75, 0);
  }
  destroy() { this.el.removeEventListener('pointermove', this.onMove); this.el.removeEventListener('click', this.onClick); this.el.style.cursor = ''; super.destroy(); }
}

const KINDS = { track: Track, orchard: Orchard, pool: Pool, range: Range, tower: Tower, balloon: Balloon, treasure: Treasure, field: Field, lift: Lift, highbar: HighBar, standings: Standings, ceremony: Ceremony, lobby: LobbyStage };
window.Scene3D = {
  ok: (() => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; } })(),
  has: (kind) => !!KINDS[kind],
  create: (kind, el, teams, game) => new KINDS[kind](el, teams, game),
};
window.dispatchEvent(new Event('scene3d-ready'));
