// Тренажёр тест-дизайна: ввод набора граничных значений и проверка по эталону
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
  TASKS.forEach(t => (groups[t.level] ||= []).push(t));
  app.innerHTML = Object.keys(groups).map(lvl => {
    const cards = groups[lvl].map(t => {
      const ok = (PROGRESS.solved || []).includes(t.id);
      const best = (PROGRESS.best || {})[t.id] || 0;
      return `<a class="card ${ok ? 'solved' : ''}" href="#/task/${encodeURIComponent(t.id)}">
        <span class="mark">${ok ? '✓' : (best || '')}</span>
        <span class="t"><b>${esc(t.title)}</b><small>${esc(t.rule)}</small></span></a>`;
    }).join('');
    return `<div class="level">${esc(lvl)}</div>${cards}`;
  }).join('');
}

async function renderTask(id) {
  app.innerHTML = '<div class="muted" style="padding:20px">загружаю…</div>';
  const t = await api.get('/api/designtrainer/task/' + encodeURIComponent(id));
  CURRENT = t;
  const hintPlaceholder = t.kind === 'date' ? '28.02.2026, 01.03.2026, …'
    : t.kind === 'length' ? 'введите длины строк: 1, 2, 3, 49, 50, 51'
    : 'значения через запятую или пробел';
  app.innerHTML = `
    <div class="task-head">
      <a class="back" href="#/">‹</a>
      <div style="flex:1"><h1>${esc(t.title)}</h1><span class="pill">${esc(t.level)}</span></div>
    </div>
    <div class="story"><b>Правило валидации</b>${esc(t.rule)}</div>
    <label class="f"><span>Ваши значения${t.unit ? ' (' + esc(t.unit) + ')' : ''}</span>
      <textarea id="vals" placeholder="${esc(hintPlaceholder)}"></textarea></label>
    <div class="row"><button class="primary" id="run">Проверить набор</button>
      <button class="hint" id="hint">Подсказка</button></div>
    <div id="out"></div>`;
  const ta = document.getElementById('vals');
  const saved = localStorage.getItem('designdraft:' + t.id);
  if (saved) ta.value = saved;
  ta.addEventListener('input', () => localStorage.setItem('designdraft:' + t.id, ta.value));
  document.getElementById('run').addEventListener('click', check);
  document.getElementById('hint').addEventListener('click', () => {
    document.getElementById('out').innerHTML = `<div class="out"><h3>Подсказка</h3><div>${esc(t.hint)}</div></div>`;
  });
}

async function check() {
  const t = CURRENT;
  const raw = document.getElementById('vals').value.trim();
  const box = document.getElementById('out');
  if (!raw) { box.innerHTML = '<div class="out err"><h3>Введите значения</h3></div>'; return; }
  box.innerHTML = '<div class="out muted">проверяю…</div>';
  const r = await api.post('/api/designtrainer/check', { id: t.id, values: raw });
  if (r.passed) { PROGRESS.solved = [...new Set([...(PROGRESS.solved || []), t.id])]; paint(); }

  const list = (arr, color) => arr.length
    ? `<div style="margin-top:6px">${arr.map(v => `<span class="chip" style="border-color:${color};color:${color}">${esc(v)}</span>`).join(' ')}</div>`
    : '<div class="muted">—</div>';

  let html = `<div class="out ${r.passed ? 'ok' : 'err'}">
    <div class="score"><span class="num" style="color:${r.passed ? 'var(--ok)' : 'var(--warn)'}">${r.score}</span>
      <span class="track"><i style="width:${r.score}%"></i></span><span class="muted">из 100</span></div>
    <h3>${r.passed ? 'Набор полный ✓' : 'Набор неполный'}</h3>
    <div><b style="color:var(--ok)">Найдено границ: ${r.hits.length}</b>${list(r.hits, 'var(--ok)')}</div>
    <div style="margin-top:12px"><b style="color:var(--err)">Не хватает:</b>${list(r.missing, 'var(--err)')}</div>`;
  if (r.redundant && r.redundant.length) {
    html += `<div style="margin-top:12px"><b class="muted">Лишние значения (не проверяют новую границу):</b>${list(r.redundant, 'var(--dim)')}</div>`;
  }
  if (r.unparsed && r.unparsed.length) {
    html += `<div class="muted" style="margin-top:8px">Не разобрал: ${esc(r.unparsed.join(', '))}</div>`;
  }
  if (r.passed) {
    html += `<h3 style="margin-top:14px">Эталонный набор</h3><div>${r.expected_pretty.map(v => `<code>${esc(v)}</code>`).join(' · ')}</div>
      <h3 style="margin-top:12px">Почему так</h3><div>${esc(r.explanation)}</div>`;
  } else {
    html += `<div class="muted" style="margin-top:10px">Попытка ${r.attempts}. Для зачёта нужно 80+ из 100.</div>`;
  }
  html += '</div>';
  box.innerHTML = html;
  box.insertAdjacentHTML('beforeend', `<style>.chip{display:inline-block;border:1px solid;border-radius:999px;
    padding:2px 10px;margin:2px 4px 2px 0;font-size:13px}code{background:#0b0d13;padding:2px 8px;border-radius:6px}</style>`);
}

async function boot() {
  try {
    TASKS = (await api.get('/api/designtrainer/tasks')).tasks;
    PROGRESS = await api.get('/api/designtrainer/progress').catch(() => PROGRESS);
  } catch (e) { app.innerHTML = `<div class="out err">Сервер не ответил: ${esc(e.message)}</div>`; return; }
  paint(); route();
}

function route() {
  const m = (location.hash || '#/').match(/^#\/task\/(.+)$/);
  if (m) renderTask(decodeURIComponent(m[1])); else renderList();
}
window.addEventListener('hashchange', route);
boot();
