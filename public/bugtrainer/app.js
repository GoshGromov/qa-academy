// Тренажёр по баг-репортам — SPA без зависимостей
const app = document.getElementById('app');
const progressLabel = document.getElementById('progress-label');
const progressBar = document.getElementById('progress-bar');

let TASKS = [], PROGRESS = { solved: [], best: {}, attempts: {} }, CURRENT = null;

const api = {
  get: async u => (await fetch(u)).json(),
  post: async (u, b) => (await fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) })).json()
};
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function paint() {
  const done = (PROGRESS.solved || []).length;
  progressLabel.textContent = TASKS.length ? `сдано ${done} из ${TASKS.length}` : 'загрузка…';
  progressBar.style.width = TASKS.length ? Math.round(100 * done / TASKS.length) + '%' : '0%';
}

function renderList() {
  const groups = {};
  for (const t of TASKS) (groups[t.level] ||= []).push(t);
  app.innerHTML = Object.keys(groups).map(level => {
    const cards = groups[level].map(t => {
      const ok = (PROGRESS.solved || []).includes(t.id);
      const best = (PROGRESS.best || {})[t.id] || 0;
      return `<a class="card ${ok ? 'solved' : ''}" href="#/task/${encodeURIComponent(t.id)}">
        <span class="mark">${ok ? '✓' : (best ? best : '')}</span>
        <span class="t"><b>${esc(t.title)}</b><small>${esc(t.story).slice(0, 90)}…</small></span></a>`;
    }).join('');
    return `<div class="level">${esc(level)}</div>${cards}`;
  }).join('');
}

function field(id, label, value, ph, area) {
  const common = `id="${id}" placeholder="${esc(ph)}"`;
  return `<label class="f"><span>${label}</span>` + (area
    ? `<textarea ${common}>${esc(value)}</textarea>`
    : `<input type="text" ${common} value="${esc(value)}">`) + '</label>';
}

async function renderTask(id) {
  app.innerHTML = '<div class="muted" style="padding:20px">загружаю задание…</div>';
  const t = await api.get('/api/bugtrainer/task/' + encodeURIComponent(id));
  CURRENT = t;
  const drafts = JSON.parse(localStorage.getItem('bugdraft:' + t.id) || '{}');
  const sevOpts = t.severities.map(s => `<option value="${s}" ${drafts.severity === s ? 'selected' : ''}>${s}</option>`).join('');
  const prioOpts = t.priorities.map(p => `<option value="${p}" ${drafts.priority === p ? 'selected' : ''}>${p}</option>`).join('');

  app.innerHTML = `
    <div class="task-head">
      <a class="back" href="#/">‹</a>
      <div style="flex:1"><h1>${esc(t.title)}</h1><span class="pill">${esc(t.level)}</span></div>
    </div>
    <div class="story"><b>Что произошло на тестировании</b>${esc(t.story)}</div>
    <label class="f"><span>Заголовок бага</span><input type="text" id="f-title" placeholder="Коротко: что сломано и где" value="${esc(drafts.title || '')}"></label>
    ${field('f-steps', 'Шаги воспроизведения', drafts.steps || '', '1. …\n2. …\n3. …', true)}
    ${field('f-expected', 'Ожидаемый результат', drafts.expected || '', 'Что должно происходить', true)}
    ${field('f-actual', 'Фактический результат', drafts.actual || '', 'Что происходит на самом деле', true)}
    ${field('f-env', 'Окружение', drafts.env || '', 'устройство, ОС, версия приложения/браузера')}
    <div class="two">
      <label class="f"><span>Severity</span><select id="f-severity"><option value="">—</option>${sevOpts}</select></label>
      <label class="f"><span>Priority</span><select id="f-priority"><option value="">—</option>${prioOpts}</select></label>
    </div>
    <div class="row">
      <button class="primary" id="run">Проверить отчёт</button>
      <button class="hint" id="hint">Подсказка</button>
    </div>
    <div id="out"></div>`;

  // автосохранение черновика
  const ids = ['title', 'steps', 'expected', 'actual', 'env', 'severity', 'priority'];
  const save = () => {
    const d = {};
    ids.forEach(k => { const el = document.getElementById('f-' + k); if (el) d[k] = el.value; });
    localStorage.setItem('bugdraft:' + t.id, JSON.stringify(d));
  };
  ids.forEach(k => { const el = document.getElementById('f-' + k); if (el) el.addEventListener('input', save); });
  document.getElementById('run').addEventListener('click', runCheck);
  document.getElementById('hint').addEventListener('click', showHints);
}

function showHints() {
  const t = CURRENT, box = document.getElementById('out');
  box.innerHTML = `<div class="out"><h3>Подсказки</h3>${(t.hints || []).map((h, i) =>
    `<div class="hint-line"><b>${i + 1}.</b> ${esc(h)}</div>`).join('')}
    <div class="muted" style="margin-top:8px">Лучше сначала написать отчёт самому — тренажёр считает баллы, а не ищет слова.</div></div>`;
}

async function runCheck() {
  const t = CURRENT;
  const val = k => (document.getElementById('f-' + k) || {}).value || '';
  const fields = { title: val('title'), steps: val('steps'), expected: val('expected'), actual: val('actual'), env: val('env'), severity: val('severity'), priority: val('priority') };
  const missing = ['title', 'steps', 'expected', 'actual', 'env'].filter(k => !fields[k].trim());
  const box = document.getElementById('out');
  if (missing.length) { box.innerHTML = '<div class="out err"><h3>Заполните поля</h3><div>Не хватает: ' + missing.join(', ') + '</div></div>'; return; }
  if (!fields.severity || !fields.priority) { box.innerHTML = '<div class="out err"><h3>Выберите severity и priority</h3></div>'; return; }

  box.innerHTML = '<div class="out muted">проверяю…</div>';
  const r = await api.post('/api/bugtrainer/check', { id: t.id, fields });
  const pct = Math.round(100 * r.score / r.max);

  if (r.passed) {
    PROGRESS = await api.post('/api/bugtrainer/progress', PROGRESS).catch(() => PROGRESS);
    if (!(PROGRESS.solved || []).includes(t.id)) PROGRESS.solved = [...(PROGRESS.solved || []), t.id];
    paint();
  }

  const checks = r.checks.map(c => `<div class="check">
      <span class="ico" style="color:${c.ok ? 'var(--ok)' : 'var(--err)'}">${c.ok ? '✓' : '✗'}</span>
      <span class="txt"><b>${esc(c.name)}</b><small>${esc(c.tip)}</small></span></div>`).join('');

  let html = `<div class="out ${r.passed ? 'ok' : 'err'}">
    <div class="score"><span class="num" style="color:${r.passed ? 'var(--ok)' : 'var(--warn)'}">${r.score}</span>
      <span class="track"><i style="width:${pct}%"></i></span><span class="muted">из ${r.max}</span></div>
    <h3>${r.passed ? 'Отчёт принят ✓' : 'Отчёт пока не готов'}</h3>
    ${checks}`;

  if (r.passed) {
    const ref = r.reference;
    html += `<div class="ref"><b>Эталонный отчёт</b>
      <div>${esc(ref.title)}</div>
      <b>Шаги</b><div>${esc(ref.steps).replace(/\n/g, '<br>')}</div>
      <b>Ожидалось</b><div>${esc(ref.expected)}</div>
      <b>Фактически</b><div>${esc(ref.actual)}</div>
      <b>Окружение</b><div>${esc(ref.env)}</div>
      <b>Severity / Priority</b><div>${esc(ref.severity)} / ${esc(ref.priority)}</div></div>
      <h3 style="margin-top:14px">Почему так</h3><div>${esc(r.explanation || '')}</div>`;
  } else {
    html += `<div class="muted" style="margin-top:10px">Попытка ${r.attempts}. Сравните формулировки с критериями выше — каждая строка подсказывает, что поправить.</div>`;
    if (r.attempts >= 2) html += `<button id="reveal" style="margin-top:10px">Показать эталон</button>`;
  }
  html += '</div>';
  box.innerHTML = html;
  const rb = document.getElementById('reveal');
  if (rb) rb.addEventListener('click', async () => {
    const full = await api.get('/api/bugtrainer/task/' + encodeURIComponent(t.id) + '?ref=1');
    const ref = full.reference;
    box.insertAdjacentHTML('beforeend', `<div class="ref"><b>Эталонный отчёт</b>
      <div>${esc(ref.title)}</div><b>Шаги</b><div>${esc(ref.steps).replace(/\n/g, '<br>')}</div>
      <b>Ожидалось</b><div>${esc(ref.expected)}</div><b>Фактически</b><div>${esc(ref.actual)}</div>
      <b>Окружение</b><div>${esc(ref.env)}</div>
      <b>Severity / Priority</b><div>${esc(ref.severity)} / ${esc(ref.priority)}</div></div>`);
    rb.remove();
  });
}

async function boot() {
  try {
    const d = await api.get('/api/bugtrainer/tasks');
    TASKS = d.tasks;
    PROGRESS = await api.get('/api/bugtrainer/progress').catch(() => PROGRESS);
  } catch (e) {
    app.innerHTML = `<div class="out err">Сервер не ответил: ${esc(e.message)}</div>`; return;
  }
  paint(); route();
}

function route() {
  const m = (location.hash || '#/').match(/^#\/task\/(.+)$/);
  if (m) renderTask(decodeURIComponent(m[1])); else renderList();
}

window.addEventListener('hashchange', route);
boot();
