// HTTP-тренажёр — выбор ответа, объяснение после проверки
const app = document.getElementById('app');
const progressLabel = document.getElementById('progress-label');
const progressBar = document.getElementById('progress-bar');
let TASKS = [], PROGRESS = { solved: [], attempts: {} }, CURRENT = null;

const api = {
  get: async u => (await fetch(u)).json(),
  post: async (u, b) => (await fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) })).json()
};
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function paint() {
  const done = (PROGRESS.solved || []).length;
  progressLabel.textContent = TASKS.length ? `верно ${done} из ${TASKS.length}` : 'загрузка…';
  progressBar.style.width = TASKS.length ? Math.round(100 * done / TASKS.length) + '%' : '0%';
}

function renderList() {
  const groups = {};
  TASKS.forEach(t => (groups[t.level] ||= []).push(t));
  app.innerHTML = Object.keys(groups).map(lvl => {
    const cards = groups[lvl].map(t => {
      const ok = (PROGRESS.solved || []).includes(t.id);
      return `<a class="card ${ok ? 'solved' : ''}" href="#/task/${encodeURIComponent(t.id)}">
        <span class="mark">${ok ? '✓' : ''}</span>
        <span class="t"><b>${esc(t.topic)}</b><small>${esc(t.question).slice(0, 80)}…</small></span></a>`;
    }).join('');
    return `<div class="level">${esc(lvl)}</div>${cards}`;
  }).join('');
}

async function renderTask(id) {
  app.innerHTML = '<div class="muted" style="padding:20px">загружаю…</div>';
  const t = await api.get('/api/httptrainer/task/' + encodeURIComponent(id));
  CURRENT = t;
  const type = t.multi ? 'checkbox' : 'radio';
  const opts = t.options.map(o => `<label class="opt" for="o-${o.id}">
      <input type="${type}" name="opt" id="o-${o.id}" value="${o.id}">
      <span>${esc(o.text)}</span></label>`).join('');
  app.innerHTML = `
    <div class="task-head">
      <a class="back" href="#/">‹</a>
      <div style="flex:1"><h1>${esc(t.topic)}</h1><span class="pill">${esc(t.level)}</span>
      ${t.multi ? '<span class="pill">несколько ответов</span>' : ''}</div>
    </div>
    <div class="story" style="border-left-color:#5b8cff"><b>Вопрос</b>${esc(t.question)}</div>
    <div id="opts">${opts}</div>
    <div class="row"><button class="primary" id="run">Проверить</button></div>
    <div id="out"></div>
    <style>#opts{display:flex;flex-direction:column;gap:10px}
      .opt{display:flex;gap:12px;align-items:flex-start;background:var(--panel);border:1px solid var(--line);
        border-radius:12px;padding:14px 16px;min-height:52px;cursor:pointer}
      .opt:has(input:checked){border-color:var(--accent);background:rgba(91,140,255,.10)}
      .opt input{margin-top:3px;accent-color:#5b8cff;width:18px;height:18px}</style>`;
  document.getElementById('run').addEventListener('click', check);
}

async function check() {
  const t = CURRENT;
  const selected = [...document.querySelectorAll('#opts input:checked')].map(e => e.value);
  const box = document.getElementById('out');
  if (!selected.length) { box.innerHTML = '<div class="out err"><h3>Выберите ответ</h3></div>'; return; }
  const r = await api.post('/api/httptrainer/check', { id: t.id, selected });
  if (r.ok) {
    PROGRESS.solved = [...new Set([...(PROGRESS.solved || []), t.id])];
    paint();
  }
  const right = r.answer.map(a => {
    const o = t.options.find(x => x.id === a); return o ? o.text : a;
  }).join(', ');
  box.innerHTML = `<div class="out ${r.ok ? 'ok' : 'err'}">
    <h3>${r.ok ? 'Верно ✓' : 'Неверно'}</h3>
    <div><b>Правильный ответ:</b> ${esc(right)}</div>
    <h3 style="margin-top:12px">Почему</h3><div>${esc(r.explain)}</div>
    ${r.ok ? '' : `<div class="muted" style="margin-top:8px">Попытка ${r.attempts}. Перечитайте вопрос и попробуйте снова.</div>`}
  </div>`;
}

async function boot() {
  try {
    TASKS = (await api.get('/api/httptrainer/tasks')).tasks;
    PROGRESS = await api.get('/api/httptrainer/progress').catch(() => PROGRESS);
  } catch (e) { app.innerHTML = `<div class="out err">Сервер не ответил: ${esc(e.message)}</div>`; return; }
  paint(); route();
}

function route() {
  const m = (location.hash || '#/').match(/^#\/task\/(.+)$/);
  if (m) renderTask(decodeURIComponent(m[1])); else renderList();
}
window.addEventListener('hashchange', route);
boot();
