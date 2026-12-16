'use strict';
// 퀴즈 만들기 — 진행 노트북에서만 열린다 (http://localhost:4800/maker)
const $ = (s, el = document) => el.querySelector(s);
const TYPE_NAME = { ox: '⭕ OX', choice: '🔢 4지선다', text: '✍️ 단답형' };
const MARKS = ['①', '②', '③', '④'];
let sets = [], cur = null, dirty = false;

async function api(path, opts = {}) {
  const r = await fetch(path, { ...opts, headers: { 'Content-Type': 'application/json', 'X-Raon': '1' } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || '문제가 생겼어요');
  return j;
}

function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'value') e.value = v;
    else if (k === 'checked') e.checked = v;
    else e.setAttribute(k, v);
  }
  for (const k of kids) if (k != null) e.append(k);
  return e;
}
const markDirty = () => { dirty = true; $('#saved').textContent = '저장하지 않은 내용이 있어요'; $('#saved').className = 'saved warn'; };

// ---------- 세트 목록 ----------
async function loadSets() {
  sets = await api('/api/sets');
  const box = $('#setList');
  box.replaceChildren(...sets.map((s) => el('button', {
    class: 'set-item' + (cur && cur.id === s.id ? ' on' : ''),
    onclick: () => openSet(s.id),
  }, el('span', { class: 'si' }, s.icon), el('span', { class: 'st' }, s.title), el('span', { class: 'sn' }, `${s.n}문제`))));
}
async function openSet(id) {
  if (dirty && !confirm('저장하지 않은 내용이 사라져요. 다른 퀴즈를 열까요?')) return;
  cur = await api('/api/sets/' + id);
  dirty = false; $('#saved').textContent = '';
  render(); loadSets();
}
$('#new').onclick = () => {
  if (dirty && !confirm('저장하지 않은 내용이 사라져요. 새로 만들까요?')) return;
  cur = { id: null, title: '', icon: '📝', seconds: 15, count: 0, shuffle: true, questions: [blank('choice')] };
  dirty = false; render(); loadSets();
  $('#ttl').focus();
};
function blank(type) {
  if (type === 'ox') return { type, q: '', a: 'O', note: '' };
  if (type === 'choice') return { type, q: '', choices: ['', '', '', ''], a: '', note: '' };
  return { type: 'text', q: '', a: '', alts: [], note: '' };
}

// ---------- 편집기 ----------
function render() {
  const ed = $('#editor');
  const head = el('section', { class: 'card ed-head' },
    el('div', { class: 'row' },
      el('input', { id: 'ico', class: 'ico', maxlength: '4', value: cur.icon, oninput: (e) => { cur.icon = e.target.value; markDirty(); } }),
      el('input', { id: 'ttl', class: 'ttl', maxlength: '40', placeholder: '퀴즈 제목 (예: 주일 설교 퀴즈)', value: cur.title, oninput: (e) => { cur.title = e.target.value; markDirty(); } })),
    el('div', { class: 'row opts-row' },
      el('label', {}, '문제당 시간 ', el('input', { type: 'number', min: '5', max: '120', value: cur.seconds, oninput: (e) => { cur.seconds = Number(e.target.value); markDirty(); } }), '초'),
      el('label', {}, '내는 문제 수 ', el('input', { type: 'number', min: '0', max: '200', value: cur.count, oninput: (e) => { cur.count = Number(e.target.value); markDirty(); } }), '개 ', el('small', {}, '(0 = 전부)')),
      el('label', {}, el('input', { type: 'checkbox', checked: cur.shuffle !== false, onchange: (e) => { cur.shuffle = e.target.checked; markDirty(); } }), ' 문제 순서 섞기')));

  const list = el('div', { class: 'qlist' }, ...cur.questions.map((q, i) => qCard(q, i)));
  const adds = el('div', { class: 'adds' },
    ...['ox', 'choice', 'text'].map((t) => el('button', { class: 'btn', onclick: () => { cur.questions.push(blank(t)); markDirty(); render(); setTimeout(() => window.scrollTo(0, document.body.scrollHeight), 0); } }, '+ ' + TYPE_NAME[t])));
  const foot = el('div', { class: 'ed-foot' },
    el('button', { class: 'btn primary', onclick: save }, '💾 저장하기'),
    cur.id ? el('button', { class: 'btn danger', onclick: removeSet }, '🗑 이 퀴즈 지우기') : null);
  ed.replaceChildren(head, list, adds, foot);
}

function qCard(q, i) {
  const set = (k) => (e) => { q[k] = e.target.value; markDirty(); };
  const move = (d) => () => {
    const j = i + d;
    if (j < 0 || j >= cur.questions.length) return;
    [cur.questions[i], cur.questions[j]] = [cur.questions[j], cur.questions[i]];
    markDirty(); render();
  };
  const typeSel = el('select', { onchange: (e) => { cur.questions[i] = { ...blank(e.target.value), q: q.q, note: q.note }; markDirty(); render(); } },
    ...Object.entries(TYPE_NAME).map(([k, v]) => { const o = el('option', { value: k }, v); if (k === q.type) o.selected = true; return o; }));

  let body;
  if (q.type === 'ox') {
    body = el('div', { class: 'ans-ox' }, '정답 ',
      ...['O', 'X'].map((v) => el('label', { class: 'oxr ' + v.toLowerCase() },
        el('input', { type: 'radio', name: 'ox' + i, checked: q.a === v, onchange: () => { q.a = v; markDirty(); } }), ' ' + v)));
  } else if (q.type === 'choice') {
    q.choices = q.choices || ['', '', '', ''];
    while (q.choices.length < 4) q.choices.push('');
    body = el('div', { class: 'ans-choice' }, ...q.choices.map((c, k) => el('label', { class: 'ch c' + k },
      el('input', { type: 'radio', name: 'ch' + i, title: '정답으로', checked: !!c && q.a === c, onchange: () => { q.a = q.choices[k]; markDirty(); } }),
      el('span', {}, MARKS[k]),
      el('input', { class: 'cin', maxlength: '40', placeholder: k < 2 ? `보기 ${k + 1}` : `보기 ${k + 1} (안 써도 돼요)`, value: c, oninput: (e) => {
        const wasAns = q.a === q.choices[k] && q.a !== '';
        q.choices[k] = e.target.value; if (wasAns) q.a = e.target.value; markDirty();
      } }))), el('small', { class: 'muted' }, '동그라미를 눌러 정답을 고르세요. 보기 순서는 진행할 때 섞여요.'));
  } else {
    body = el('div', { class: 'ans-text' },
      el('label', {}, '정답 ', el('input', { maxlength: '40', placeholder: '예: 다윗', value: q.a, oninput: set('a') })),
      el('label', {}, '다른 정답 ', el('input', { maxlength: '120', placeholder: '쉼표로 구분 (예: 계시록, 요한 계시록)', value: (q.alts || []).join(', '),
        oninput: (e) => { q.alts = e.target.value.split(',').map((s) => s.trim()).filter(Boolean); markDirty(); } })),
      el('small', { class: 'muted' }, '띄어쓰기·문장부호는 무시하고 채점해요.'));
  }

  return el('section', { class: 'card qcard' },
    el('div', { class: 'qtop' }, el('b', { class: 'qno' }, `${i + 1}번`), typeSel,
      el('span', { class: 'sp' }),
      el('button', { class: 'btn sm', title: '위로', onclick: move(-1) }, '▲'),
      el('button', { class: 'btn sm', title: '아래로', onclick: move(1) }, '▼'),
      el('button', { class: 'btn sm danger', title: '이 문제 빼기', onclick: () => { cur.questions.splice(i, 1); markDirty(); render(); } }, '✕')),
    el('textarea', { class: 'qtext', rows: '2', maxlength: '200', placeholder: q.type === 'text' ? '문제 (예: ㄷㅇ — 골리앗을 이긴 소년)' : '문제를 적어 주세요', value: q.q, oninput: set('q') }),
    body,
    el('input', { class: 'note', maxlength: '120', placeholder: '해설 (정답 발표 때 나와요 · 예: 사무엘상 17:49)', value: q.note || '', oninput: set('note') }));
}

function problems() {
  const out = [];
  if (!cur.title.trim()) out.push('퀴즈 제목을 적어 주세요');
  cur.questions.forEach((q, i) => {
    const n = `${i + 1}번`;
    if (!q.q.trim()) out.push(`${n}: 문제가 비어 있어요`);
    if (q.type === 'choice') {
      const filled = q.choices.filter((c) => c.trim());
      if (filled.length < 2) out.push(`${n}: 보기를 2개 이상 적어 주세요`);
      if (!q.a || !q.choices.includes(q.a)) out.push(`${n}: 정답 동그라미를 골라 주세요`);
    }
    if (q.type === 'text' && !String(q.a).trim()) out.push(`${n}: 정답을 적어 주세요`);
  });
  if (!cur.questions.length) out.push('문제가 하나도 없어요');
  return out;
}

async function save() {
  const bad = problems();
  if (bad.length) { alert('저장하기 전에 확인해 주세요\n\n· ' + bad.slice(0, 8).join('\n· ')); return; }
  const body = { ...cur, questions: cur.questions.map((q) => q.type === 'choice' ? { ...q, choices: q.choices.filter((c) => c.trim()) } : q) };
  try {
    const r = await api('/api/sets', { method: 'POST', body: JSON.stringify(body) });
    cur.id = r.id; dirty = false;
    $('#saved').textContent = '✅ 저장했어요'; $('#saved').className = 'saved ok';
    await loadSets(); render();
  } catch (e) { alert('저장하지 못했어요: ' + e.message); }
}
async function removeSet() {
  if (!confirm(`'${cur.title}' 퀴즈를 지울까요?\n(quizzes/_지운퀴즈 폴더로 옮겨져서 나중에 되살릴 수 있어요)`)) return;
  await api(`/api/sets/${cur.id}/delete`, { method: 'POST', body: '{}' });
  cur = null; dirty = false; $('#saved').textContent = '';
  $('#editor').replaceChildren(el('div', { class: 'empty-ed' }, '지웠어요. 왼쪽에서 다른 퀴즈를 고르세요'));
  loadSets();
}
addEventListener('beforeunload', (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });
loadSets();
