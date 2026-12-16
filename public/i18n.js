// 🌐 언어 바꾸기 (한국어 · English · ພາສາລາວ)
// 화면에 나오는 한국어 글자를 사전(public/i18n/en.json, lo.json)에서 찾아 바꿔 보여 준다.
// 게임 코드는 그대로 한국어로 쓰고, 이 파일이 화면에 그려지는 글자만 바꾼다.
// 사전 고치기: i18n/lo.json 을 열어 "한국어": "번역" 의 오른쪽만 고치면 된다. {0} {1} 은 숫자·이름이 들어가는 자리.
(function () {
  const HAN = /[가-힣ㄱ-ㅎ]/;
  const NAMES = { ko: '한국어', en: 'English', lo: 'ພາສາລາວ' };
  const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'NOSCRIPT']);
  const ATTRS = ['placeholder', 'title', 'aria-label'];
  const I = (window.I18N = { lang: 'ko', names: NAMES, langs: Object.keys(NAMES) });
  const dicts = {};
  let exact = new Map(), pats = [], memo = new Map();
  const textRec = new WeakMap(), attrRec = new WeakMap();

  const norm = (s) => s.replace(/\s+/g, ' ').trim();
  const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  function build(d) {
    exact = new Map(); pats = []; memo = new Map();
    for (const [k, v] of Object.entries(d || {})) {
      if (typeof v !== 'string') continue;
      if (/\{\d+\}/.test(k)) {
        const parts = k.split(/\{(\d+)\}/);
        let re = '^', idx = [];
        parts.forEach((p, i) => { if (i % 2) { re += '(.+?)'; idx.push(Number(p)); } else re += reEsc(p); });
        pats.push({ re: new RegExp(re + '$'), idx, v, lit: k.replace(/\{\d+\}/g, '').length });
      } else exact.set(k, v);
    }
    pats.sort((a, b) => b.lit - a.lit);
  }

  function tr(core, depth) {
    if (!HAN.test(core)) return core;
    const e = exact.get(core);
    if (e != null) return e;
    if (depth > 3) return core;
    for (const p of pats) {
      const m = p.re.exec(core);
      if (!m) continue;
      // 끼워 넣은 자리에 번역 안 되는 한국어가 남으면 이 틀은 맞지 않는 것으로 본다
      const vals = {};
      let ok = true;
      p.idx.forEach((n, i) => { const v = tr(m[i + 1], depth + 1); if (HAN.test(v)) ok = false; vals[n] = v; });
      if (!ok) continue;
      return p.v.replace(/\{(\d+)\}/g, (x, n) => (vals[n] != null ? vals[n] : x));
    }
    // 앞뒤에 그림 글자·숫자가 붙은 경우 (예: "⚡ 순발력 13")
    const af = /^([^\p{L}\p{Nd}]*?)([\p{L}\p{Nd}][\s\S]*?)([\s\d.,+\-/:()%×]*)$/u.exec(core);
    if (af && (af[1] || af[3])) { const inner = tr(af[2].trim(), depth + 1); if (!HAN.test(inner)) return af[1] + inner + af[3]; }
    // 숫자 + 단위 (예: "3개", "12초")
    const u = /^([+\-]?[\d.,]+)\s*([가-힣]+)$/.exec(core);
    if (u && exact.has(u[2])) { const t = exact.get(u[2]); return t ? `${u[1]} ${t}` : u[1]; }
    // " · " 로 이어진 글은 조각마다
    if (core.includes(' · ')) {
      const parts = core.split(' · '), out = parts.map((x) => tr(x, depth + 1));
      if (out.some((x, i) => x !== parts[i])) return out.join(' · ');
    }
    return core;
  }

  // 한 줄 번역 (앞뒤 빈칸은 그대로)
  function T(s) {
    if (I.lang === 'ko' || s == null) return s;
    s = String(s);
    if (!HAN.test(s)) return s;
    let r = memo.get(s);
    if (r != null) return r;
    const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s);
    r = m[1] + tr(norm(m[2]), 0) + m[3];
    if (memo.size > 5000) memo = new Map();
    memo.set(s, r);
    return r;
  }
  I.t = T;
  // 번역이 있는지 (없으면 null)
  I.has = (s) => { if (I.lang === 'ko') return s; const r = T(s); return HAN.test(r) ? null : r; };

  function skip(el) {
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
      if (SKIP.has(e.tagName) || e.isContentEditable || e.getAttribute('translate') === 'no') return true;
    }
    return false;
  }
  function doText(n) {
    const cur = n.nodeValue;
    const rec = textRec.get(n);
    const src = rec && rec.out === cur ? rec.src : cur;
    if (!HAN.test(src) && !(rec && rec.out === cur)) return;
    if (n.parentElement && skip(n.parentElement)) return;
    const out = T(src);
    textRec.set(n, { src, out });
    if (out !== cur) n.nodeValue = out;
  }
  function doAttr(el, a) {
    const cur = el.getAttribute(a);
    if (cur == null) return;
    let recs = attrRec.get(el);
    if (!recs) attrRec.set(el, (recs = {}));
    const rec = recs[a];
    const src = rec && rec.out === cur ? rec.src : cur;
    if (!HAN.test(src)) return;
    const out = T(src);
    recs[a] = { src, out };
    if (out !== cur) el.setAttribute(a, out);
  }
  function walk(root) {
    if (!root) return;
    if (root.nodeType === 3) return doText(root);
    if (root.nodeType !== 1 && root.nodeType !== 9) return;
    if (root.nodeType === 1 && skip(root)) return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    let n = root.nodeType === 1 ? root : w.nextNode();
    for (; n; n = w.nextNode()) {
      if (n.nodeType === 3) doText(n);
      else if (n.nodeType === 1) for (const a of ATTRS) if (n.hasAttribute(a)) doAttr(n, a);
    }
  }
  const mo = new MutationObserver((muts) => {
    if (I.lang === 'ko') return;
    for (const m of muts) {
      if (m.type === 'characterData') doText(m.target);
      else if (m.type === 'attributes') doAttr(m.target, m.attributeName);
      else m.addedNodes.forEach(walk);
    }
  });
  mo.observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });

  // 알림창·캔버스 글자도
  for (const f of ['alert', 'confirm', 'prompt']) {
    const o = window[f];
    window[f] = function (msg, ...rest) { return o.call(window, T(msg), ...rest); };
  }
  const C = window.CanvasRenderingContext2D && CanvasRenderingContext2D.prototype;
  if (C) for (const f of ['fillText', 'strokeText', 'measureText']) {
    const o = C[f];
    C[f] = function (txt, ...rest) { return o.call(this, typeof txt === 'string' ? T(txt) : txt, ...rest); };
  }

  // 사전 불러오기 (이 기기에 한 번 받아 두고, 켤 때마다 새 것으로 확인)
  function cached(l) { try { return JSON.parse(localStorage.getItem('raon_dict_' + l) || 'null'); } catch { return null; } }
  function load(l) {
    if (l === 'ko' || dicts[l]) return Promise.resolve();
    const c = cached(l);
    if (c) dicts[l] = c;
    const p = fetch(`/i18n/${l}.json`, { cache: 'no-cache' }).then((r) => r.text()).then((txt) => {
      const d = JSON.parse(txt);
      const changed = JSON.stringify(d) !== JSON.stringify(dicts[l]);
      dicts[l] = d;
      try { localStorage.setItem('raon_dict_' + l, txt); } catch { /* 저장 공간 부족 */ }
      if (changed && I.lang === l) apply();
    }).catch(() => {});
    return c ? Promise.resolve() : p;
  }
  function apply() {
    build(dicts[I.lang]);
    document.documentElement.lang = I.lang;
    // 한국어로 돌아갈 때도 원래 글자로 되돌린다
    const back = I.lang === 'ko';
    if (back) { build({}); }
    walkAll(back);
    dispatchEvent(new CustomEvent('langchange', { detail: I.lang }));
  }
  function walkAll(back) {
    const w = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    for (let n = w.currentNode; n; n = w.nextNode()) {
      if (n.nodeType === 3) {
        const rec = textRec.get(n);
        if (back) { if (rec && rec.out === n.nodeValue) n.nodeValue = rec.src; textRec.delete(n); }
        else doText(n);
      } else if (n.nodeType === 1) {
        const recs = attrRec.get(n);
        for (const a of ATTRS) {
          if (!n.hasAttribute(a)) continue;
          if (back) { const r = recs && recs[a]; if (r && r.out === n.getAttribute(a)) n.setAttribute(a, r.src); }
          else doAttr(n, a);
        }
        if (back) attrRec.delete(n);
      }
    }
  }
  I.set = function (l) {
    if (!NAMES[l]) l = 'ko';
    if (l === I.lang) return;
    if (l === 'ko') { I.lang = 'ko'; apply(); return; }
    load(l).then(() => { I.lang = l; apply(); });
  };

  // 어떤 언어로 보일지: 폰은 자기가 고른 것 > 진행 화면이 고른 것 > 한국어
  I.mine = () => { const v = localStorage.getItem('raon_lang'); return NAMES[v] ? v : null; };
  I.setMine = (v) => { if (v) localStorage.setItem('raon_lang', v); else localStorage.removeItem('raon_lang'); I.follow(I.server); };
  I.server = localStorage.getItem('raon_srv_lang') || 'ko';
  // 서버(진행 화면) 언어가 오면 부른다. host 이면 폰 선택을 무시한다.
  I.follow = function (srv, isHost) {
    if (NAMES[srv]) { I.server = srv; localStorage.setItem('raon_srv_lang', srv); }
    I.set(isHost ? I.server : I.mine() || I.server);
  };
  // 폰용 언어 고르기 창
  I.menu = function () {
    const old = document.getElementById('langsheet');
    if (old) { old.remove(); return; }
    const d = document.createElement('div');
    d.id = 'langsheet'; d.setAttribute('translate', 'no');
    const cur = I.mine();
    d.innerHTML = `<div class="ls-box">
      <button data-l="" class="${cur ? '' : 'on'}">🔄 ${T('진행 화면과 같게')} (${NAMES[I.server]})</button>
      ${Object.entries(NAMES).map(([k, n]) => `<button data-l="${k}" class="${cur === k ? 'on' : ''}">${n}</button>`).join('')}</div>`;
    d.onclick = (e) => { const b = e.target.closest('button'); if (b) I.setMine(b.dataset.l || null); d.remove(); };
    document.body.appendChild(d);
  };

  // 처음 켤 때: 지난번 언어로 바로
  const first = document.currentScript && document.currentScript.dataset.role === 'host' ? I.server : I.mine() || I.server;
  if (first !== 'ko') I.set(first);
})();
