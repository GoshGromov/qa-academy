// SQL-тренажёр — SPA без зависимостей. Hash-роутер: #/ и #/task/<id>
const app = document.getElementById('app');
const progressLabel = document.getElementById('progress-label');
const progressBar = document.getElementById('progress-bar');

let TASKS = [];
let PROGRESS = { solved: [], attempts: {}, hints_used: {} };
let CURRENT = null;      // загруженное задание
let HINTS_SHOWN = 0;     // сколько подсказок раскрыто сейчас
let LAST_RESULT = null;

const api = {
  async get(url) { const r = await fetch(url); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); },
  async post(url, body) {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return r.json();
  }
};

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function paintProgress() {
  const total = TASKS.length;
  const done = (PROGRESS.solved || []).length;
  progressLabel.textContent = total ? `решено ${done} из ${total}` : 'загрузка…';
  progressBar.style.width = total ? Math.round(100 * done / total) + '%' : '0%';
}

async function saveProgress() {
  try { PROGRESS = await api.post('/api/trainer/progress', PROGRESS); } catch (e) { /* офлайн — не критично */ }
  paintProgress();
}

function tableHtml(rows, cols) {
  if (!rows || !rows.length) return '<div class="muted">нет строк</div>';
  const head = '<tr>' + cols.map(c => `<th>${esc(c)}</th>`).join('') + '</tr>';
  const body = rows.map(r => '<tr>' + r.map(v => `<td>${v === null ? '<span class=muted>NULL</span>' : esc(v)}</td>`).join('') + '</tr>').join('');
  return `<div class="tblwrap"><table class="res">${head}${body}</table></div>`;
}

// ------------------------------------------------------------------ список

function renderList() {
  const groups = {};
  for (const t of TASKS) (groups[t.level] ||= []).push(t);
  let html = '';
  for (const level of Object.keys(groups)) {
    html += `<div class="level">${esc(level)}</div>`;
    for (const t of groups[level]) {
      const solved = (PROGRESS.solved || []).includes(t.id);
      html += `<a class="card ${solved ? 'solved' : ''}" href="#/task/${encodeURIComponent(t.id)}">
        <span class="mark">${solved ? '✓' : ''}</span>
        <span class="t"><b>${esc(t.title)}</b><small>${esc(t.task)}</small></span>
      </a>`;
    }
  }
  app.innerHTML = html;
}

// ------------------------------------------------------------------ задание

async function renderTask(id) {
  app.innerHTML = '<div class="muted" style="padding:24px">загружаю задание…</div>';
  let t;
  try { t = await api.get('/api/trainer/task/' + encodeURIComponent(id)); }
  catch (e) { app.innerHTML = `<div class="out err">Не удалось загрузить задание: ${esc(e.message)}</div>`; return; }
  CURRENT = t;
  HINTS_SHOWN = 0;
  LAST_RESULT = null;

  const schemaBlocks = Object.entries(t.tables || {}).map(([name, info]) => `
    <div style="margin-top:12px">
      <b>${esc(name)}</b>
      <table><tr>${info.columns.map(c => `<th>${esc(c)}</th>`).join('')}</tr>
      ${info.rows.map(r => '<tr>' + r.map(v => `<td>${v === null ? '<span class="muted">NULL</span>' : esc(v)}</td>`).join('') + '</tr>').join('')}
      </table>
    </div>`).join('');

  const solved = (PROGRESS.solved || []).includes(t.id);
  app.innerHTML = `
    <div class="task-head">
      <a class="back" href="#/">‹</a>
      <div style="flex:1">
        <h1>${esc(t.title)}</h1>
        <span class="pill">${esc(t.level)}</span>
        ${solved ? '<span class="pill" style="color:var(--ok);border-color:rgba(62,207,142,.4)">решено</span>' : ''}
      </div>
    </div>
    <div class="desc">${esc(t.task)}</div>
    <details class="schema"><summary>Схема и пример данных — ${esc(t.dataset_title)}</summary>
      <div class="muted" style="margin-top:8px">${esc(t.schema).replace(/\n/g, '<br>')}</div>
      ${schemaBlocks}
    </details>
    <textarea id="sql" spellcheck="false" autocapitalize="off" autocorrect="off" placeholder="SELECT ..."></textarea>
    <div class="row">
      <button class="primary" id="run">Проверить</button>
      <button class="hint" id="hint">Подсказка</button>
    </div>
    <div id="out"></div>`;

  const ta = document.getElementById('sql');
  const saved = localStorage.getItem('draft:' + t.id);
  if (saved) ta.value = saved;
  ta.addEventListener('input', () => localStorage.setItem('draft:' + t.id, ta.value));
  ta.addEventListener('keydown', e => {
    if (e.key === 'Tab') { e.preventDefault(); const p = ta.selectionStart; ta.setRangeText('  ', p, p, 'end'); }
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); runCheck(); }
  });
  document.getElementById('run').addEventListener('click', runCheck);
  document.getElementById('hint').addEventListener('click', showHint);
}

function showHint() {
  const t = CURRENT;
  if (!t) return;
  const hints = t.hints || [];
  const box = document.getElementById('out');
  if (HINTS_SHOWN >= hints.length) {
    box.innerHTML = `<div class="out"><h3>Подсказки закончились</h3>
      <div class="muted">Попробуйте собрать запрос по частям: сначала SELECT и FROM, потом добавьте WHERE, затем сортировку.</div></div>`;
    return;
  }
  HINTS_SHOWN++;
  PROGRESS.hints_used = PROGRESS.hints_used || {};
  PROGRESS.hints_used[t.id] = Math.max(PROGRESS.hints_used[t.id] || 0, HINTS_SHOWN);
  saveProgress();

  const shown = hints.slice(0, HINTS_SHOWN).map((h, i) =>
    `<div class="hint-line"><b>${i + 1}.</b> ${esc(h)}</div>`).join('');
  const left = hints.length - HINTS_SHOWN;
  box.innerHTML = `<div class="out"><h3>Подсказки (${HINTS_SHOWN} из ${hints.length})</h3>${shown}
    ${left ? `<div class="muted" style="margin-top:6px">осталось подсказок: ${left}</div>` : ''}</div>`;
}

async function runCheck() {
  const t = CURRENT;
  if (!t) return;
  const ta = document.getElementById('sql');
  const sql = ta.value.trim();
  const box = document.getElementById('out');
  if (!sql) { box.innerHTML = '<div class="out err">Напишите запрос</div>'; return; }
  box.innerHTML = '<div class="out muted">проверяю…</div>';

  const res = await api.post('/api/trainer/check', { id: t.id, sql });
  LAST_RESULT = res;

  if (res.ok) {
    if (!(PROGRESS.solved || []).includes(t.id)) {
      PROGRESS.solved = [...(PROGRESS.solved || []), t.id];
      await saveProgress();
    }
    box.innerHTML = `<div class="out ok"><h3>Верно ✓</h3>
      <div class="muted">Строк в результате: ${res.rows}</div>
      ${tableHtml(res.got, res.columns || [])}
      <h3 style="margin-top:14px">Как это работает</h3>
      <div>${esc(res.explanation || '')}</div>
    </div>`;
    const btn = document.getElementById('run');
    if (btn) { btn.textContent = 'Проверить ещё раз'; }
    return;
  }

  // ошибка: разбор
  const parts = [`<div class="out err"><h3>Пока не то</h3><div>${esc(res.error || 'результат не совпал')}</div>`];
  if (res.got && res.expected && !res.error?.startsWith('Ошибка SQL')) {
    parts.push(`<div style="margin-top:12px"><b>Ваш результат</b>${tableHtml(res.got, res.columns || [])}</div>`);
    parts.push(`<div style="margin-top:12px"><b>Ожидалось</b>${tableHtml(res.expected, (res.expected[0] || []).map((_, i) => 'col' + (i + 1)))}</div>`);
    if (res.missing && res.missing.length)
      parts.push(`<div class="muted" style="margin-top:8px">Не хватает строк: ${res.missing.length}</div>`);
    if (res.extra && res.extra.length)
      parts.push(`<div class="muted">Лишних строк: ${res.extra.length}</div>`);
  }
  const tries = res.attempts || 0;
  if (tries >= 3) {
    parts.push(`<div class="muted" style="margin-top:10px">Попыток: ${tries}. Можно посмотреть эталонный запрос:</div>
      <button id="reveal" style="margin-top:8px">Показать решение</button>`);
  } else {
    parts.push(`<div class="muted" style="margin-top:8px">Попытка ${tries}. Есть подсказки — кнопка «Подсказка».</div>`);
  }
  parts.push('</div>');
  box.innerHTML = parts.join('');
  const rb = document.getElementById('reveal');
  if (rb) rb.addEventListener('click', () => {
    // эталон приходит только по запросу после 3 попыток
    api.get('/api/trainer/task/' + encodeURIComponent(t.id)).then(x => {
      box.insertAdjacentHTML('beforeend', `<div class="solution">${esc(x.expected)}</div>
        <div class="muted" style="margin-top:8px">Разберите его по частям: SELECT → FROM → WHERE → GROUP BY.</div>`);
      rb.remove();
    });
  });
}

// ------------------------------------------------------------------ роутер

async function boot() {
  try {
    const data = await api.get('/api/trainer/tasks');
    TASKS = data.tasks;
  } catch (e) {
    app.innerHTML = `<div class="out err">Сервер не ответил: ${esc(e.message)}</div>`;
    return;
  }
  try { PROGRESS = await api.get('/api/trainer/progress'); } catch (e) { /* пусто */ }
  paintProgress();
  route();
}

function route() {
  const h = location.hash || '#/';
  const m = h.match(/^#\/task\/(.+)$/);
  if (m) renderTask(decodeURIComponent(m[1]));
  else renderList();
}

window.addEventListener('hashchange', route);
boot();
