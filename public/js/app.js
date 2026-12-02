'use strict';
/* QA-Академия — логика приложения */

// ---------- helpers ----------
const $ = (s, el) => (el || document).querySelector(s);
const $$ = (s, el) => [...((el || document).querySelectorAll(s))];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function mdInline(s) {
  return esc(s)
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
    .replace(/`([^`]+)`/g, '<code>$1</code>');
}
function debounce(fn, ms) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}
function shuffle(a) {
  const r = a.slice();
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}
let toastTimer = null;
function toast(msg, kind) {
  const el = $('#toast');
  el.textContent = msg;
  el.className = 'toast show' + (kind === 'err' ? ' err' : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.className = 'toast'; }, 2600);
}
async function http(path, opts) {
  let r;
  try {
    r = await fetch(path, opts);
  } catch (e) {
    return { status: 0, ok: false, body: { error: 'Сервер недоступен' } };
  }
  let body = null;
  try { body = await r.json(); } catch (e) { body = null; }
  return { status: r.status, ok: r.ok, body };
}

// ---------- state ----------
const XP = { theory: 10, quiz: 25, lab: 30 };
const S = {
  profile: null,   // единственный профиль на сервере, имя приходит из /api/progress
  progress: null,
  quiz: null,          // активная сессия квиза
  selMode: 'css',      // режим тренажёра локаторов
  labSel: {},          // выбранные элементы в лабах
  apiRes: [],          // история запросов API-тренажёра
  sqlLast: null,       // последний результат SQL
  br: {},              // поля баг-репортов
};

const modById = id => QADATA.modules.find(m => m.id === id);
const modProg = mid => (S.progress.modules[mid] || {});
function computeXp() {
  let xp = 0;
  for (const m of QADATA.modules) {
    const p = modProg(m.id);
    if (p.theory) xp += XP.theory;
    if (p.quiz && p.quiz.passed) xp += XP.quiz;
    const labs = (QADATA.labs[m.id] || []);
    for (const lab of labs) for (const t of lab.tasks) {
      if (p.labs && p.labs[t.slug] && p.labs[t.slug].passed) xp += XP.lab;
    }
  }
  return xp;
}
function modPct(m) {
  const p = modProg(m.id);
  let got = 0, total = 1;
  if (p.theory) got++;
  const labs = (QADATA.labs[m.id] || []);
  for (const lab of labs) for (const t of lab.tasks) {
    total++;
    if (p.labs && p.labs[t.slug] && p.labs[t.slug].passed) got++;
  }
  if (m.quiz && m.quiz.questions.length) { total++; if (p.quiz && p.quiz.passed) got++; }
  return Math.round(got / total * 100);
}
function moduleDone(m) {
  const p = modProg(m.id);
  if (!p.theory) return false;
  if (m.quiz && m.quiz.questions.length && !(p.quiz && p.quiz.passed)) return false;
  const labs = (QADATA.labs[m.id] || []);
  return labs.every(lab => lab.tasks.every(t => p.labs && p.labs[t.slug] && p.labs[t.slug].passed));
}
function setMod(mid, fn) {
  if (!S.progress.modules[mid]) S.progress.modules[mid] = {};
  fn(S.progress.modules[mid]);
  updateXP();
  saveProgress();
}
function labPassed(mid, slug, score) {
  setMod(mid, p => {
    if (!p.labs) p.labs = {};
    const old = p.labs[slug];
    p.labs[slug] = { passed: true, score: Math.max(score || 1, old && old.score || 0) };
  });
}
const saveProgress = debounce(async () => {
  if (!S.progress) return;
  try { localStorage.setItem('qa_progress_backup', JSON.stringify(S.progress)); } catch (e) { /* ignore */ }
  const r = await http('/api/progress', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ data: S.progress }),
  });
  if (!r.ok) toast('Не удалось сохранить прогресс', 'err');
}, 500);
function updateXP() {
  const el = $('#xp-pill');
  if (el) el.textContent = '⚡ ' + computeXp() + ' XP';
}

// ---------- загрузка ----------
async function boot() {
  const r = await http('/api/progress');
  if (r.ok && r.body && r.body.data) {
    S.progress = r.body.data;
    S.profile = r.body.owner || 'Профиль';
  } else {
    // сервер недоступен — работаем от локальной копии, синхронизация подхватится позже
    const backup = localStorage.getItem('qa_progress_backup');
    try { S.progress = backup ? JSON.parse(backup) : { v: 1, modules: {} }; }
    catch (e) { S.progress = { v: 1, modules: {} }; }
    S.profile = 'Профиль (офлайн)';
    toast('Сервер недоступен — прогресс сохраняется локально', 'err');
  }
  if (!S.progress.modules) S.progress.modules = {};
  render();
}

// ---------- роутинг ----------
function route() {
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  if (parts.length === 0) return { view: 'dashboard' };
  if (parts[0] === 'settings') return { view: 'settings' };
  if (/^m[1-8]$/.test(parts[0])) {
    const r = { view: 'module', id: parts[0] };
    if (parts[1] === 'quiz') r.tab = 'quiz';
    else if (parts[1] === 'labs') r.tab = 'labs';
    else if (parts[1] === 'lab' && parts[2] !== undefined) { r.tab = 'lab'; r.labIndex = parseInt(parts[2], 10); }
    else r.tab = 'theory';
    return r;
  }
  return { view: 'dashboard' };
}
window.addEventListener('hashchange', () => { if (S.progress) render(); });

function topTitle(r) {
  if (r.view === 'settings') return 'Настройки';
  if (r.view === 'module') return modById(r.id).title;
  return 'Главная';
}

function render() {
  const r = route();
  const view = $('#view');
  view.innerHTML = '';
  renderSidebar(r);
  $('#topbar-title').textContent = topTitle(r);
  if (r.view === 'dashboard') renderDashboard(view);
  else if (r.view === 'module') renderModule(view, r);
  else renderSettings(view);
  updateXP();
  window.scrollTo(0, 0);
}

// ---------- сайдбар ----------
function renderSidebar(r) {
  const nav = $('#side-modules');
  nav.innerHTML = QADATA.modules.map(m => {
    const done = moduleDone(m);
    const pct = modPct(m);
    return `
      <a href="#/${m.id}" class="nav-item ${r.view === 'module' && r.id === m.id ? 'active' : ''}">
        <span class="nav-ico">${m.icon}</span><span>${m.num}. ${m.short}</span>
        <span class="nav-prog">${done ? '✓' : (pct ? pct + '%' : '')}</span>
      </a>`;
  }).join('');
  $$('#side-nav .nav-item').forEach(el => {
    if (el.getAttribute('href') === ('#' + location.hash.replace(/\/.*/, '')) || (el.getAttribute('href') === '#/' && route().view === 'dashboard')) {
      el.classList.add('active');
    } else el.classList.remove('active');
  });
}

function closeSidebar() {
  $('#sidebar').classList.remove('open');
  $('#scrim').classList.remove('show');
}

// ---------- dashboard ----------
function renderDashboard(view) {
  const totalPct = Math.round(QADATA.modules.reduce((s, m) => s + modPct(m), 0) / QADATA.modules.length);
  const doneMods = QADATA.modules.filter(moduleDone).length;
  const labsAll = QADATA.modules.reduce((s, m) => s + (QADATA.labs[m.id] || []).reduce((x, l) => x + l.tasks.length, 0), 0);
  const labsPassed = QADATA.modules.reduce((s, m) => {
    const p = modProg(m.id);
    return s + (QADATA.labs[m.id] || []).reduce((x, l) => x + l.tasks.filter(t => p.labs && p.labs[t.slug] && p.labs[t.slug].passed).length, 0);
  }, 0);
  view.innerHTML = `
    <div class="hero">
      <h1>Привет, ${esc(S.profile)}! 👋</h1>
      <p>Программа обучения профессии QA-инженер: 8 модулей теории, интерактивные тренажёры и тесты с автоматической проверкой. Занимайтесь по 30–60 минут в день — и через 2–3 месяца вы сможете претендовать на позицию Junior QA.</p>
      <div class="hero-stats">
        <div class="stat"><b>${totalPct}%</b><span>общий прогресс</span></div>
        <div class="stat"><b>${doneMods}/${QADATA.modules.length}</b><span>модулей пройдено</span></div>
        <div class="stat"><b>${labsPassed}/${labsAll}</b><span>заданий выполнено</span></div>
        <div class="stat"><b>${computeXp()}</b><span>очков опыта</span></div>
      </div>
    </div>
    <div class="grid-modules">
      ${QADATA.modules.map(m => {
        const pct = modPct(m);
        const done = moduleDone(m);
        const labs = QADATA.labs[m.id] || [];
        const quizN = m.quiz.questions.length;
        return `
        <div class="card mod-card" data-href="#/${m.id}">
          <div class="mod-card-head">
            <div class="mod-ico">${m.icon}</div>
            <div>
              <h3>${m.num}. ${m.short}</h3>
              <div class="mod-meta">${m.minutes} мин · ${labs.length ? 'тренажёры: ' + labs.map(l => l.title.toLowerCase()).join(', ') + ' · ' : ''}тест: ${quizN} вопр.</div>
            </div>
            <span class="badge ${done ? 'badge-done' : (pct ? 'badge-progress' : 'badge-new')}">${done ? 'Пройден ✓' : (pct ? 'В процессе' : 'Новый')}</span>
          </div>
          <div class="mod-foot">
            <div class="progressbar"><i style="width:${pct}%"></i></div>
            <span class="mod-pct">${pct}%</span>
          </div>
        </div>`;
      }).join('')}
    </div>`;
  $$('.mod-card', view).forEach(el => {
    el.addEventListener('click', () => { location.hash = el.dataset.href.slice(1); });
  });
}

// ---------- модуль ----------
function renderModule(view, r) {
  const m = modById(r.id);
  const labs = QADATA.labs[m.id] || [];
  const tab = r.tab === 'quiz' && !m.quiz.questions.length ? 'theory' : r.tab;

  view.innerHTML = `
    <div class="back-link" id="mod-back">← Все модули</div>
    <div class="mod-head">
      <h1 class="h1">${m.icon} ${m.num}. ${m.title}</h1>
      <p class="sub">${esc(m.desc)} · примерно ${m.minutes} минут</p>
    </div>
    <div class="tabs">
      <button class="tab ${tab === 'theory' ? 'active' : ''}" data-tab="theory">📖 Теория</button>
      ${labs.length ? `<button class="tab ${(tab === 'labs' || tab === 'lab') ? 'active' : ''}" data-tab="labs">🛠 Тренажёры <span class="tab-badge">${labs.reduce((s, l) => s + l.tasks.length, 0)}</span></button>` : ''}
      ${m.quiz.questions.length ? `<button class="tab ${tab === 'quiz' ? 'active' : ''}" data-tab="quiz">✅ Тест <span class="tab-badge">${m.quiz.questions.length}</span></button>` : ''}
    </div>
    <div id="tab-body"></div>`;

  $('#mod-back').addEventListener('click', () => { location.hash = '#/'; });
  $$('.tab', view).forEach(el => {
    el.addEventListener('click', () => {
      const t = el.dataset.tab;
      if (t === 'labs') location.hash = '#/' + m.id + '/labs';
      else if (t === 'quiz') location.hash = '#/' + m.id + '/quiz';
      else location.hash = '#/' + m.id;
    });
  });

  const body = $('#tab-body');
  if (tab === 'theory') renderTheory(body, m, r);
  else if (tab === 'labs') renderLabList(body, m);
  else if (tab === 'quiz') renderQuizIntro(body, m);
  else renderLab(body, m, r);
}

function renderTheory(view, m, r) {
  const wrap = document.createElement('div');
  wrap.className = 'theory';
  renderBlocks(wrap, m.theory);
  view.appendChild(wrap);
  const p = modProg(m.id);
  const next = QADATA.modules[QADATA.modules.indexOf(m) + 1];
  const foot = document.createElement('div');
  foot.className = 'theory-footer';
  if (p.theory) {
    foot.innerHTML = `<span class="badge badge-done">✓ Теория прочитана</span>`;
    if (next) foot.innerHTML += `<button class="btn btn-primary" data-go="#/${next.id}">Следующий модуль: ${next.num}. ${next.short} →</button>`;
  } else {
    foot.innerHTML = `<button class="btn btn-primary" id="mark-read">✓ Отметить прочитанным (+${XP.theory} XP)</button>`;
  }
  wrap.appendChild(foot);
  const go = foot.querySelector('[data-go]');
  if (go) go.addEventListener('click', () => { location.hash = go.dataset.go; });
  const mr = $('#mark-read');
  if (mr) mr.addEventListener('click', () => {
    setMod(m.id, p => { p.theory = true; });
    toast('Теория отмечена ✓');
    render();
  });
}

function renderBlocks(container, blocks) {
  for (const b of blocks) {
    if (b.t === 'h') {
      const h = document.createElement('h3');
      h.innerHTML = mdInline(b.x);
      container.appendChild(h);
    } else if (b.t === 'p') {
      const el = document.createElement('p');
      el.innerHTML = mdInline(b.x);
      container.appendChild(el);
    } else if (b.t === 'ul' || b.t === 'ol') {
      const el = document.createElement(b.t);
      el.innerHTML = b.x.map(i => `<li>${mdInline(i)}</li>`).join('');
      container.appendChild(el);
    } else if (b.t === 'code') {
      const d = document.createElement('div');
      d.className = 'codeblock';
      d.innerHTML = `<span class="lang-tag">${esc(b.lang || '')}</span><pre>${esc(b.x)}</pre><button class="copy-btn">Копировать</button>`;
      d.querySelector('.copy-btn').addEventListener('click', () => {
        navigator.clipboard.writeText(b.x).then(() => toast('Скопировано')).catch(() => {});
      });
      container.appendChild(d);
    } else if (b.t === 'table') {
      const wrap = document.createElement('div');
      wrap.className = 'tbl-wrap';
      wrap.innerHTML = `<table class="tbl"><thead><tr>${b.head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${b.rows.map(row => `<tr>${row.map(c => `<td>${mdInline(String(c))}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
      container.appendChild(wrap);
    } else if (b.t === 'callout') {
      const d = document.createElement('div');
      d.className = 'callout ' + (b.k || 'info');
      d.innerHTML = `<b>${esc(b.title || '')}</b>${mdInline(b.x)}`;
      container.appendChild(d);
    } else if (b.t === 'terms') {
      const d = document.createElement('div');
      d.className = 'terms';
      d.innerHTML = b.x.map(t => `<div class="term"><b>${esc(t[0])}</b> — <span>${mdInline(t[1])}</span></div>`).join('');
      container.appendChild(d);
    }
  }
}

function renderLabList(view, m) {
  const labs = QADATA.labs[m.id] || [];
  const p = modProg(m.id);
  const wrap = document.createElement('div');
  wrap.className = 'lab-cards';
  wrap.innerHTML = labs.map((lab, i) => {
    const total = lab.tasks.length;
    const passed = lab.tasks.filter(t => p.labs && p.labs[t.slug] && p.labs[t.slug].passed).length;
    return `
      <div class="card lab-card" data-href="#/${m.id}/lab/${i}">
        <div class="lab-card-ico">${lab.icon}</div>
        <div>
          <h4>${esc(lab.title)}</h4>
          <div class="lab-desc">${esc(lab.short)}</div>
        </div>
        <span class="badge ${passed === total ? 'badge-done' : (passed ? 'badge-progress' : 'badge-new')}">${passed}/${total}</span>
        <button class="btn ${passed === total ? 'btn-ghost' : 'btn-primary'}" style="pointer-events:none">${passed === total ? 'Повторить' : (passed ? 'Продолжить' : 'Начать')}</button>
      </div>`;
  }).join('');
  view.appendChild(wrap);
  $$('.lab-card', wrap).forEach(el => {
    el.addEventListener('click', () => { location.hash = el.dataset.href.slice(1); });
  });
}

// ---------- квиз ----------
function renderQuizIntro(view, m) {
  const p = modProg(m.id);
  const wrap = document.createElement('div');
  wrap.className = 'card';
  wrap.style.maxWidth = '640px';
  if (p.quiz && p.quiz.total) {
    const pct = Math.round(p.quiz.score / p.quiz.total * 100);
    wrap.innerHTML = `
      <h2 class="h2">Тест по модулю «${esc(m.short)}»</h2>
      <p class="sub">Лучший результат: <b>${p.quiz.score} из ${p.quiz.total}</b> (${pct}%) ${p.quiz.passed ? '— зачтено ✓' : '— нужно ≥70%'}</p>
      <div style="display:flex;gap:10px;flex-wrap:wrap">
        <button class="btn btn-primary" id="quiz-go">Пройти ещё раз</button>
      </div>`;
  } else {
    wrap.innerHTML = `
      <h2 class="h2">Тест по модулю «${esc(m.short)}»</h2>
      <p class="sub">${m.quiz.questions.length} вопросов · результат засчитывается от 70% правильных · можно пересдавать</p>
      <button class="btn btn-primary" id="quiz-go">Начать тест →</button>`;
  }
  view.appendChild(wrap);
  $('#quiz-go').addEventListener('click', () => { startQuiz(m); });
}

function startQuiz(m) {
  S.quiz = {
    mid: m.id,
    qs: shuffle(m.quiz.questions.map((q, i) => ({ q, idx: i }))),
    i: 0,
    score: 0,
    total: m.quiz.questions.length,
    picked: null,   // single: index; multi: Set; order: array
  };
  renderQuizStep();
}

function renderQuizStep() {
  const view = $('#view');
  const s = S.quiz;
  const q = s.qs[s.i].q;
  view.innerHTML = `
    <div class="back-link" id="quiz-back">← Прервать тест</div>
    <div class="card" style="max-width:680px">
      <div class="quiz-progress">
        <span style="color:var(--muted);font-size:14px;font-weight:700">${s.i + 1} / ${s.total}</span>
        <div class="progressbar"><i style="width:${Math.round((s.i + 1) / s.total * 100)}%"></i></div>
      </div>
      <p class="quiz-q">${mdInline(q.q)}</p>
      <div id="q-zone"></div>
      <div class="q-actions">
        <button class="btn btn-primary" id="q-check">Проверить</button>
      </div>
      <div id="q-feedback"></div>
    </div>`;
  $('#quiz-back').addEventListener('click', () => { S.quiz = null; location.hash = '#/' + s.mid + '/quiz'; });

  const zone = $('#q-zone');
  s.picked = null;
  if (q.type === 'single' || q.type === 'bool') {
    zone.innerHTML = `<div class="q-options">${q.options.map((o, i) => `<button class="q-opt" data-i="${i}">${mdInline(o)}</button>`).join('')}</div>`;
    $$('.q-opt', zone).forEach(el => {
      el.addEventListener('click', () => {
        s.picked = parseInt(el.dataset.i, 10);
        $$('.q-opt', zone).forEach(o => o.classList.remove('sel'));
        el.classList.add('sel');
      });
    });
  } else if (q.type === 'multi') {
    s.picked = new Set();
    zone.innerHTML = `<div class="q-options">${q.options.map((o, i) => `<button class="q-opt" data-i="${i}">${mdInline(o)}</button>`).join('')}</div><p style="color:var(--muted2);font-size:13px">Выберите все подходящие варианты</p>`;
    $$('.q-opt', zone).forEach(el => {
      el.addEventListener('click', () => {
        const i = parseInt(el.dataset.i, 10);
        if (s.picked.has(i)) s.picked.delete(i); else s.picked.add(i);
        el.classList.toggle('sel', s.picked.has(i));
      });
    });
  } else if (q.type === 'order') {
    s.picked = [];
    s.pool = shuffle(q.items.map((_, i) => i));
    renderOrderZone(zone, s, q);
  }
  $('#q-check').addEventListener('click', () => checkQuizAnswer(s, q));
}

function renderOrderZone(zone, s, q) {
  zone.innerHTML = `
    <p style="color:var(--muted2);font-size:13px;margin:0 0 6px">Нажимайте на пункты в правильном порядке</p>
    <div class="order-slots" id="o-slots"></div>
    <div class="order-pool" id="o-pool"></div>`;
  const slots = $('#o-slots');
  const pool = $('#o-pool');
  const draw = () => {
    slots.innerHTML = s.picked.map((itemIdx, pos) => `
      <span class="opt-chip sel order-slot" data-item="${itemIdx}"><span class="num">${pos + 1}.</span>${esc(q.items[itemIdx])}</span>`).join('');
    pool.innerHTML = s.pool.map(itemIdx => `<span class="opt-chip" data-item="${itemIdx}">${esc(q.items[itemIdx])}</span>`).join('');
    $$('#o-slots .opt-chip', zone).forEach(el => {
      el.addEventListener('click', () => {
        const itemIdx = parseInt(el.dataset.item, 10);
        s.picked = s.picked.filter(x => x !== itemIdx);
        s.pool.push(itemIdx);
        draw();
      });
    });
    $$('#o-pool .opt-chip', zone).forEach(el => {
      el.addEventListener('click', () => {
        const itemIdx = parseInt(el.dataset.item, 10);
        s.pool = s.pool.filter(x => x !== itemIdx);
        s.picked.push(itemIdx);
        draw();
      });
    });
  };
  draw();
}

function checkQuizAnswer(s, q) {
  let ok = false;
  if (q.type === 'single' || q.type === 'bool') ok = s.picked === q.answer;
  else if (q.type === 'multi') ok = s.picked.size === q.answer.length && q.answer.every(a => s.picked.has(a));
  else if (q.type === 'order') ok = s.picked.length === q.answer.length && s.picked.every((v, i) => v === q.answer[i]);

  if (ok) s.score++;
  const zone = $('#q-zone');
  if (q.type === 'order') {
    $$('.opt-chip', zone).forEach(el => { el.style.pointerEvents = 'none'; });
    $('#q-feedback').innerHTML = `<div class="feedback ${ok ? 'ok' : 'err'}">${ok ? '✅ Верно!' : '❌ Неверно. Правильный порядок: <b>' + q.answer.map(i => esc(q.items[i])).join(' → ') + '</b>'}</div>` + (q.explain ? `<div class="feedback info">💡 ${mdInline(q.explain)}</div>` : '');
  } else {
    $$('.q-opt', zone).forEach(el => {
      const i = parseInt(el.dataset.i, 10);
      el.disabled = true;
      const correct = Array.isArray(q.answer) ? q.answer.includes(i) : q.answer === i;
      if (correct) el.classList.add('correct');
      else if (el.classList.contains('sel')) el.classList.add('wrong');
    });
    $('#q-feedback').innerHTML = `
      <div class="feedback ${ok ? 'ok' : 'err'}">${ok ? '✅ Верно!' : '❌ Неверно.'}</div>
      ${q.explain ? `<div class="feedback info">💡 ${mdInline(q.explain)}</div>` : ''}`;
  }
  const fb = $('#q-feedback');
  if (!fb.querySelector('#q-next')) {
    const btn = document.createElement('button');
    btn.className = 'btn btn-primary';
    btn.id = 'q-next';
    btn.textContent = s.i + 1 >= s.total ? 'Показать результат' : 'Следующий вопрос →';
    btn.addEventListener('click', () => {
      if (s.i + 1 >= s.total) renderQuizResult();
      else { s.i++; renderQuizStep(); }
    });
    fb.appendChild(btn);
  }
  $('#q-check').style.display = 'none';
}

function renderQuizResult() {
  const s = S.quiz;
  const m = modById(s.mid);
  const pct = Math.round(s.score / s.total * 100);
  const passed = pct >= 70;
  setMod(s.mid, p => {
    const best = p.quiz && p.quiz.score || -1;
    if (s.score >= best) {
      p.quiz = { score: s.score, total: s.total, passed, date: new Date().toISOString() };
    }
  });
  const view = $('#view');
  view.innerHTML = `
    <div class="card quiz-result" style="max-width:640px">
      <div style="font-size:42px">${passed ? '🎉' : '📚'}</div>
      <div class="quiz-score ${passed ? 'good' : 'bad'}">${s.score} / ${s.total}</div>
      <p style="color:var(--muted)">${pct}% правильных ${passed ? '— тест зачтён!' : '— для зачёта нужно 70%. Перечитайте теорию и попробуйте снова.'}</p>
      <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:14px">
        ${passed ? `<button class="btn btn-primary" id="qz-next">Дальше →</button>` : `<button class="btn" id="qz-retry">Пройти ещё раз</button>`}
        <button class="btn btn-ghost" id="qz-theory">К теории</button>
      </div>
    </div>`;
  const nxt = $('#qz-next');
  if (nxt) {
    const nextMod = QADATA.modules[QADATA.modules.indexOf(m) + 1];
    nxt.textContent = nextMod ? `Следующий модуль →` : 'На главную';
    nxt.addEventListener('click', () => { location.hash = nextMod ? '#/' + nextMod.id : '#/'; });
  }
  const rtry = $('#qz-retry');
  if (rtry) rtry.addEventListener('click', () => startQuiz(m));
  $('#qz-theory').addEventListener('click', () => { location.hash = '#/' + m.id; });
  S.quiz = null;
}

// ---------- тренажёры ----------
function renderLab(view, m, r) {
  const labs = QADATA.labs[m.id] || [];
  const lab = labs[r.labIndex] || labs[0];
  if (!lab) { renderLabList(view, m); return; }
  if (lab.type === 'bugreport') renderBugReport(view, m, lab);
  else if (lab.type === 'boundary') renderBoundary(view, m, lab);
  else if (lab.type === 'decision') renderDecision(view, m, lab);
  else if (lab.type === 'api') renderApiLab(view, m, lab);
  else if (lab.type === 'sql') renderSqlLab(view, m, lab);
  else if (lab.type === 'selector') renderSelectorLab(view, m, lab);
}

function labTaskChips(tasks, activeIdx, passedSet, onPick) {
  const d = document.createElement('div');
  d.className = 'task-chips';
  d.innerHTML = tasks.map((t, i) =>
    `<button class="chip ${i === activeIdx ? 'active' : ''} ${passedSet.has(t.slug) ? 'done' : ''}" data-i="${i}">${passedSet.has(t.slug) ? '✓ ' : ''}${i + 1}. ${esc(t.chip || t.title)}</button>`).join('');
  $$('.chip', d).forEach(el => {
    el.addEventListener('click', () => onPick(parseInt(el.dataset.i, 10)));
  });
  return d;
}

function labFrameHeader(m, lab) {
  return `
    <div class="back-link" id="lab-back">← Тренажёры модуля</div>
    <div class="lab-head">
      <h1 class="h1">${lab.icon} ${esc(lab.title)}</h1>
    </div>`;
}

// ---- баг-репорты ----
function renderBugReport(view, m, lab) {
  const p = modProg(m.id);
  const idx = lab.activeTask !== undefined ? lab.activeTask : 0;
  view.innerHTML = labFrameHeader(m, lab);
  view.appendChild(labTaskChips(lab.tasks, idx, new Set(), i => { lab.activeTask = i; renderBugReport(view, m, lab); }));
  $('#lab-back').addEventListener('click', () => { delete lab.activeTask; location.hash = '#/' + m.id + '/labs'; });

  const task = lab.tasks[idx];
  const done = p.labs && p.labs[task.slug] && p.labs[task.slug].passed;
  const d = document.createElement('div');
  d.className = 'card';
  d.style.maxWidth = '760px';
  d.innerHTML = `
    <h2 class="h2">${idx + 1}. ${esc(task.title)}</h2>
    <p class="sub">${mdInline(task.scenario)}</p>
    <div class="callout info"><b>Правило хорошего баг-репорта</b>Заголовок отвечает на вопросы <b>Что? Где? Когда?</b> Шаги воспроизведения — конкретные действия, которые приводят к багу. Фактический результат отличается от ожидаемого.</div>
    <div class="field"><label>Заголовок (Summary)</label><input id="br-summary" placeholder="Коротко: что, где и при каких условиях не работает"></div>
    <div class="field"><label>Шаги воспроизведения (каждый шаг с новой строки)</label><textarea id="br-steps" placeholder="1. Открыть страницу ...&#10;2. Нажать на ..."></textarea></div>
    <div class="field"><label>Фактический результат</label><textarea id="br-actual" placeholder="Что происходит на самом деле"></textarea></div>
    <div class="field"><label>Ожидаемый результат</label><textarea id="br-expected" placeholder="Что должно происходить"></textarea></div>
    <div class="field-row">
      <div class="field"><label>Серьёзность (Severity)</label>
        <select id="br-severity">
          <option value="">— выберите —</option>
          <option>Blocker</option><option>Critical</option><option>Major</option><option>Minor</option><option>Trivial</option>
        </select></div>
      <div class="field"><label>Приоритет (Priority)</label>
        <select id="br-priority">
          <option value="">— выберите —</option>
          <option>High</option><option>Medium</option><option>Low</option>
        </select></div>
    </div>
    <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:6px">
      <button class="btn btn-primary" id="br-check">Проверить</button>
      <button class="btn btn-ghost" id="br-hint">Подсказка</button>
    </div>
    <div id="br-feedback"></div>`;
  view.appendChild(d);

  const fb = $('#br-feedback');
  if (done) fb.innerHTML = `<div class="feedback ok">✓ Задание уже выполнено. Можно улучшить свой баг-репорт и проверить снова.</div>`;

  $('#br-check').addEventListener('click', () => {
    const fields = {
      summary: $('#br-summary').value.trim(),
      steps: $('#br-steps').value.trim(),
      actual: $('#br-actual').value.trim(),
      expected: $('#br-expected').value.trim(),
      severity: $('#br-severity').value,
      priority: $('#br-priority').value,
    };
    const res = evaluateBugReport(task, fields);
    let score = 0;
    fb.innerHTML = `
      <div class="feedback info"><b>Результат проверки</b></div>
      <div style="margin-top:8px">
        ${res.map(r => { if (r.ok) score++; return `
          <div class="check-item ${r.ok ? 'ok' : 'bad'}"><span class="ico">${r.ok ? '✅' : '❌'}</span><span>${esc(r.msg)}</span></div>`; }).join('')}
      </div>
      <div class="feedback ${score >= 5 ? 'ok' : 'err'}" style="margin-top:12px">
        ${score >= 5 ? '🎉 Баг-репорт принят! ' : 'Почти! Исправьте отмеченные пункты и проверьте снова. '}Баллы: ${score}/6 (нужно ≥5)
      </div>`;
    if (score >= 5) labPassed(m.id, task.slug, score);
  });

  $('#br-hint').addEventListener('click', () => {
    fb.innerHTML += `
      <div class="feedback info"><b>💡 Подсказка</b>${mdInline(task.hint)}</div>`;
  });
}

function evaluateBugReport(task, f) {
  const res = [];
  const low = s => s.toLowerCase();
  // summary
  const hits = task.summaryKeywords.filter(k => low(f.summary).includes(low(k)));
  res.push({
    ok: hits.length >= Math.max(2, Math.ceil(task.summaryKeywords.length * 0.6)),
    msg: `Заголовок содержит ключевые детали (${hits.length}/${task.summaryKeywords.length}): ${task.summaryKeywords.join(', ')}`,
  });
  // steps
  const lines = f.steps.split('\n').map(x => x.trim()).filter(Boolean);
  const hasStart = /открыт|перейт|зайти|зашёл|зашел/.test(low(f.steps));
  const hasAction = /нажа|клик|ввел|ввёл|выбрал|нажал/.test(low(f.steps));
  res.push({
    ok: lines.length >= 2 && hasStart && hasAction,
    msg: `Шаги: минимум 2 шага (у вас ${lines.length}), есть начальное действие (${hasStart ? 'да' : 'нет'}) и действие-триггер (${hasAction ? 'да' : 'нет'})`,
  });
  // actual
  res.push({
    ok: /не |не реагир|ничего|отсутств|нет |ошибк|не происходит/.test(low(f.actual)),
    msg: 'Фактический результат описывает, что НЕ работает (а не «кнопка не работает» без деталей)',
  });
  // expected
  res.push({
    ok: /ожида|должн|должен|должна|сообщени|подсказк|предупрежд/.test(low(f.expected)),
    msg: 'Ожидаемый результат сформулирован как «должно быть…»',
  });
  // severity
  res.push({
    ok: f.severity === task.severity,
    msg: `Серьёзность: ожидается «${task.severity}». ${task.severityWhy || ''}`,
  });
  // priority
  res.push({
    ok: f.priority === task.priority,
    msg: `Приоритет: ожидается «${task.priority}». ${task.priorityWhy || ''}`,
  });
  return res;
}

// ---- граничные значения / классы ----
function renderBoundary(view, m, lab) {
  const p = modProg(m.id);
  const idx = lab.activeTask !== undefined ? lab.activeTask : 0;
  const key = lab.slug + ':' + idx;
  if (!S.labSel[key]) S.labSel[key] = new Set();
  view.innerHTML = labFrameHeader(m, lab);
  const passedSet = new Set(lab.tasks.filter(t => p.labs && p.labs[t.slug] && p.labs[t.slug].passed).map(t => t.slug));
  view.appendChild(labTaskChips(lab.tasks, idx, passedSet, i => { lab.activeTask = i; renderBoundary(view, m, lab); }));
  $('#lab-back').addEventListener('click', () => { delete lab.activeTask; location.hash = '#/' + m.id + '/labs'; });

  const task = lab.tasks[idx];
  const sel = S.labSel[key];
  const d = document.createElement('div');
  d.className = 'card';
  d.style.maxWidth = '760px';
  d.innerHTML = `
    <h2 class="h2">${idx + 1}. ${esc(task.title)}</h2>
    <p class="sub">${mdInline(task.desc)}</p>
    <div class="opt-chips" id="bc-chips">${task.options.map(o => `<button class="opt-chip" data-v="${esc(o)}">${esc(o)}</button>`).join('')}</div>
    ${task.kind === 'single' ? '<p style="color:var(--muted2);font-size:13px">Выберите один вариант</p>' : '<p style="color:var(--muted2);font-size:13px">Выберите все подходящие значения</p>'}
    <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:14px">
      <button class="btn btn-primary" id="bc-check">Проверить</button>
      <button class="btn btn-ghost" id="bc-hint">Подсказка</button>
    </div>
    <div id="bc-feedback"></div>`;
  view.appendChild(d);

  const drawSel = () => {
    $$('#bc-chips .opt-chip').forEach(el => el.classList.toggle('sel', sel.has(el.dataset.v)));
  };
  drawSel();
  $$('#bc-chips .opt-chip').forEach(el => {
    el.addEventListener('click', () => {
      const v = el.dataset.v;
      if (task.kind === 'single') { sel.clear(); sel.add(v); }
      else { if (sel.has(v)) sel.delete(v); else sel.add(v); }
      drawSel();
    });
  });

  const fb = $('#bc-feedback');
  $('#bc-check').addEventListener('click', () => {
    let ok;
    if (task.kind === 'single') ok = sel.has(task.answer);
    else {
      const ansSet = new Set(task.answer);
      ok = sel.size === ansSet.size && [...ansSet].every(v => sel.has(v));
    }
    if (ok) labPassed(m.id, task.slug, 1);
    $$('#bc-chips .opt-chip').forEach(el => {
      const v = el.dataset.v;
      const inAns = task.kind === 'single' ? v === task.answer : task.answer.includes(v);
      el.disabled = true;
      if (inAns && sel.has(v)) el.classList.add('correct');
      else if (inAns && !sel.has(v)) el.classList.add('missed');
      else if (!inAns && sel.has(v)) el.classList.add('wrong');
      else el.style.opacity = '0.4';
    });
    fb.innerHTML = `<div class="feedback ${ok ? 'ok' : 'err'}">${ok ? '✅ Верно! Задание засчитано.' : '❌ Не все значения выбраны верно. Зелёные — выбранные верно, жёлтые — пропущенные, красные — лишние.'}</div>
      <div class="feedback info">💡 ${mdInline(task.explain)}</div>
      ${!ok ? '<button class="btn" id="bc-retry" style="margin-top:6px">Попробовать ещё раз</button>' : ''}`;
    const rt = $('#bc-retry');
    if (rt) rt.addEventListener('click', () => {
      sel.clear();
      renderBoundary(view, m, lab);
    });
  });
  $('#bc-hint').addEventListener('click', () => {
    fb.innerHTML += `<div class="feedback info"><b>💡 Подсказка</b>${mdInline(task.hint || task.explain)}</div>`;
  });
}

// ---- таблица решений ----
function renderDecision(view, m, lab) {
  const p = modProg(m.id);
  const idx = lab.activeTask !== undefined ? lab.activeTask : 0;
  view.innerHTML = labFrameHeader(m, lab);
  const passedSet = new Set(lab.tasks.filter(t => p.labs && p.labs[t.slug] && p.labs[t.slug].passed).map(t => t.slug));
  view.appendChild(labTaskChips(lab.tasks, idx, passedSet, i => { lab.activeTask = i; renderDecision(view, m, lab); }));
  $('#lab-back').addEventListener('click', () => { delete lab.activeTask; location.hash = '#/' + m.id + '/labs'; });

  const task = lab.tasks[idx];
  const d = document.createElement('div');
  d.className = 'card';
  d.style.maxWidth = '820px';
  const nRules = task.conditions[0].values.length;
  const header = `<tr><th>Условия / Действия</th>${Array.from({ length: nRules }, (_, i) => `<th>R${i + 1}</th>`).join('')}</tr>`;
  const rows = [
    ...task.conditions.map((c, ri) => `<tr><td>${esc(c.label)}</td>${c.values.map(v => `<td class="locked">${esc(v)}</td>`).join('')}</tr>`),
    ...task.actions.map((a, ri) => `<tr><td>${esc(a.label)}</td>${a.answer.map((_, ci) => `<td><select data-r="${ri}" data-c="${ci}"><option value="">?</option><option>Да</option><option>Нет</option></select></td>`).join('')}</tr>`),
  ].join('');
  d.innerHTML = `
    <h2 class="h2">${idx + 1}. ${esc(task.title)}</h2>
    <p class="sub">${mdInline(task.desc)}</p>
    <div class="tbl-wrap"><table class="dec-table">${header}${rows}</table></div>
    <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:16px">
      <button class="btn btn-primary" id="dc-check">Проверить</button>
      <button class="btn btn-ghost" id="dc-hint">Подсказка</button>
    </div>
    <div id="dc-feedback"></div>`;
  view.appendChild(d);

  const fb = $('#dc-feedback');
  $('#dc-check').addEventListener('click', () => {
    let wrong = 0;
    $$('.dec-table select').forEach(el => {
      const r = parseInt(el.dataset.r, 10), c = parseInt(el.dataset.c, 10);
      const want = task.actions[r].answer[c];
      const cell = el.closest('td');
      if (el.value === want) { cell.classList.remove('cell-err'); }
      else { cell.classList.add('cell-err'); wrong++; }
    });
    if (wrong === 0) {
      labPassed(m.id, task.slug, 1);
      fb.innerHTML = `<div class="feedback ok">✅ Верно! Вся таблица заполнена правильно.</div><div class="feedback info">💡 ${mdInline(task.explain)}</div>`;
    } else {
      fb.innerHTML = `<div class="feedback err">❌ ${wrong} ${wrong === 1 ? 'ячейка заполнена' : wrong < 5 ? 'ячейки заполнены' : 'ячеек заполнено'} неверно (подсвечены красным). Подумайте, как условия влияют на действия.</div>`;
    }
  });
  $('#dc-hint').addEventListener('click', () => {
    fb.innerHTML += `<div class="feedback info"><b>💡 Логика</b>${mdInline(task.explain)}</div>`;
  });
}

// ---- API-тренажёр ----
function renderApiLab(view, m, lab) {
  const p = modProg(m.id);
  const idx = lab.activeTask !== undefined ? lab.activeTask : 0;
  view.innerHTML = labFrameHeader(m, lab);
  const passedSet = new Set(lab.tasks.filter(t => p.labs && p.labs[t.slug] && p.labs[t.slug].passed).map(t => t.slug));
  view.appendChild(labTaskChips(lab.tasks, idx, passedSet, i => { lab.activeTask = i; renderApiLab(view, m, lab); }));
  $('#lab-back').addEventListener('click', () => { delete lab.activeTask; location.hash = '#/' + m.id + '/labs'; });

  const task = lab.tasks[idx];
  const done = passedSet.has(task.slug);
  const d = document.createElement('div');
  d.className = 'card';
  d.innerHTML = `
    <h2 class="h2">${idx + 1}. ${esc(task.title)}</h2>
    <p class="sub">${mdInline(task.desc)}</p>
    <div class="api-grid">
      <div>
        <div class="req-row">
          <select id="api-method">
            <option>GET</option><option>POST</option><option>PUT</option><option>PATCH</option><option>DELETE</option>
          </select>
          <input id="api-path" placeholder="/api/mock/users" autocomplete="off" autocapitalize="off" spellcheck="false">
        </div>
        <textarea class="req-body" id="api-body" placeholder='Тело запроса (JSON). Например: {"email": "maria@example.com", "password": "maria123"}'></textarea>
        <button class="btn btn-primary" id="api-send">Отправить запрос →</button>
      </div>
      <div>
        <div id="api-resp">
          <p style="color:var(--muted2);font-size:14px">Здесь появится ответ сервера.<br>Тренажёр работает с тестовым API: попробуйте <code>GET /api/mock/users</code>.</p>
        </div>
      </div>
    </div>
    <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:16px">
      <button class="btn ${done ? 'btn-ok' : 'btn-primary'}" id="api-check">${done ? '✓ Выполнено — проверить снова' : 'Проверить задание'}</button>
      <button class="btn btn-ghost" id="api-hint">Подсказка</button>
    </div>
    <div id="api-feedback">${done ? '<div class="feedback ok" style="margin-top:12px">✓ Задание уже выполнено.</div>' : ''}</div>`;
  view.appendChild(d);

  const send = async () => {
    const method = $('#api-method').value;
    let path = $('#api-path').value.trim();
    if (!path) { toast('Введите путь запроса', 'err'); return; }
    if (!path.startsWith('/')) path = '/api/mock/' + path;
    const bodyText = $('#api-body').value.trim();
    const t0 = performance.now();
    let opts = { method, headers: {} };
    if (bodyText && method !== 'GET') {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = bodyText;
    }
    let r;
    try { r = await fetch(path, opts); }
    catch (e) { toast('Сервер недоступен', 'err'); return; }
    const ms = Math.round(performance.now() - t0);
    let body = null;
    const raw = await r.text();
    try { body = JSON.parse(raw); } catch (e) { body = raw; }
    S.apiRes.unshift({ method, path, status: r.status, body, ms, ts: Date.now() });
    if (S.apiRes.length > 30) S.apiRes.length = 30;
    const sClass = r.status >= 500 ? 's5' : r.status >= 400 ? 's4' : r.status >= 300 ? 's3' : 's2';
    const pretty = typeof body === 'string' ? body : JSON.stringify(body, null, 2);
    $('#api-resp').innerHTML = `
      <div class="resp-head">
        <span class="status-pill ${sClass}">${r.status}</span>
        <span class="resp-meta">${method} ${esc(path)} · ${ms} мс</span>
      </div>
      <div class="resp-body">${esc(pretty || '(пустой ответ)')}</div>`;
  };
  $('#api-send').addEventListener('click', send);
  $('#api-path').addEventListener('keydown', e => { if (e.key === 'Enter') send(); });

  const fb = $('#api-feedback');
  $('#api-check').addEventListener('click', async () => {
    const ctx = {
      last: S.apiRes,
      get: async (p) => {
        const r = await fetch(p);
        let b = null;
        try { b = await r.json(); } catch (e) { b = null; }
        return { status: r.status, body: b };
      },
    };
    const res = await task.check(ctx);
    if (res.ok) {
      labPassed(m.id, task.slug, 1);
      fb.innerHTML = `<div class="feedback ok">🎉 ${esc(res.msg)}</div>`;
      renderApiLab(view, m, lab);
    } else {
      fb.innerHTML = `<div class="feedback err">${esc(res.msg)}</div>`;
    }
  });
  $('#api-hint').addEventListener('click', () => {
    fb.innerHTML += `<div class="feedback info"><b>💡 Подсказка</b>${mdInline(task.hint)}</div>`;
  });
}

// ---- SQL ----
function renderSqlLab(view, m, lab) {
  const p = modProg(m.id);
  const idx = lab.activeTask !== undefined ? lab.activeTask : 0;
  view.innerHTML = labFrameHeader(m, lab);
  const passedSet = new Set(lab.tasks.filter(t => p.labs && p.labs[t.slug] && p.labs[t.slug].passed).map(t => t.slug));
  view.appendChild(labTaskChips(lab.tasks, idx, passedSet, i => { lab.activeTask = i; S.sqlLast = null; renderSqlLab(view, m, lab); }));
  $('#lab-back').addEventListener('click', () => { delete lab.activeTask; location.hash = '#/' + m.id + '/labs'; });

  const task = lab.tasks[idx];
  const d = document.createElement('div');
  d.className = 'card';
  d.innerHTML = `
    <h2 class="h2">${idx + 1}. ${esc(task.title)}</h2>
    <p class="sub">${mdInline(task.desc)}</p>
    <details class="sql-schema"><summary>📊 Схема базы данных (нажмите, чтобы посмотреть)</summary>
      <div style="padding:6px 0">${Object.entries(QADATA.sqlData).map(([name, t]) => `
        <details style="margin:4px 0"><summary>${name} (${t.rows.length} строк)</summary>
          <div class="cols">${t.columns.map(c => `${c}${c === 'id' ? ' — ключ' : ''}`).join(', ')}</div>
        </details>`).join('')}
      </div>
    </details>
    <textarea class="sql-input" id="sql-input" placeholder="SELECT * FROM users" autocomplete="off" autocapitalize="off" spellcheck="false"></textarea>
    <div style="display:flex;gap:10px;flex-wrap:wrap">
      <button class="btn btn-primary" id="sql-run">Выполнить (Ctrl+↵)</button>
      <button class="btn" id="sql-check">Проверить задание</button>
      <button class="btn btn-ghost" id="sql-hint">Подсказка</button>
    </div>
    <div id="sql-result"></div>`;
  view.appendChild(d);

  const input = $('#sql-input');
  const res = $('#sql-result');
  const run = () => {
    const sql = input.value;
    try {
      const r = SQLEngine.run(sql, QADATA.sqlData);
      S.sqlLast = { ok: true, result: r, canon: canonicalRows(r) };
      const shown = r.rows.slice(0, 200);
      res.innerHTML = `
        <div class="sql-count">${r.total} строк${r.total > 200 ? ` (показаны первые 200)` : ''}</div>
        <div class="tbl-wrap"><table class="tbl"><thead><tr>${r.columns.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead>
        <tbody>${shown.map(row => `<tr>${r.columns.map(c => `<td>${esc(row[c] === null || row[c] === undefined ? 'NULL' : String(row[c]))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    } catch (e) {
      S.sqlLast = { ok: false, err: e.message };
      res.innerHTML = `<div class="sql-err">⚠️ ${esc(e.message)}</div>`;
    }
  };
  $('#sql-run').addEventListener('click', run);
  input.addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') run(); });

  const refCanon = canonicalRows(SQLEngine.run(task.ref, QADATA.sqlData));
  $('#sql-check').addEventListener('click', () => {
    const fb = document.createElement('div');
    if (!S.sqlLast || !S.sqlLast.ok) {
      fb.innerHTML = `<div class="feedback err">Сначала выполните ваш запрос кнопкой «Выполнить».</div>`;
      res.appendChild(fb);
      return;
    }
    if (S.sqlLast.canon === refCanon) {
      labPassed(m.id, task.slug, 1);
      fb.innerHTML = `<div class="feedback ok">🎉 Запрос верный! Результат совпадает с эталонным.</div>`;
      res.appendChild(fb);
    } else {
      fb.innerHTML = `<div class="feedback err">Результат не совпадает с ожидаемым: у вас ${S.sqlLast.result.total} строк, ожидается ${task.refRowsHint || 'другое количество'}. Проверьте условия WHERE и колонки.</div>`;
      res.appendChild(fb);
    }
  });
  $('#sql-hint').addEventListener('click', () => {
    res.insertAdjacentHTML('beforeend', `<div class="feedback info"><b>💡 Подсказка</b>${mdInline(task.hint)}</div>`);
  });
}

function canonicalRows(r) {
  return r.rows.map(row =>
    Object.entries(row)
      .sort((a, b) => String(a[0]).localeCompare(String(b[0])))
      .map(e => e[1] === null || e[1] === undefined ? 'NULL' : (typeof e[1] === 'number' ? Math.round(e[1] * 1e4) / 1e4 : String(e[1])))
      .join('|')
  ).sort().join(' ;; ');
}

// ---- локаторы ----
function renderSelectorLab(view, m, lab) {
  const p = modProg(m.id);
  const idx = lab.activeTask !== undefined ? lab.activeTask : 0;
  view.innerHTML = labFrameHeader(m, lab);
  const passedSet = new Set(lab.tasks.filter(t => p.labs && p.labs[t.slug] && p.labs[t.slug].passed).map(t => t.slug));
  view.appendChild(labTaskChips(lab.tasks, idx, passedSet, i => { lab.activeTask = i; renderSelectorLab(view, m, lab); }));
  $('#lab-back').addEventListener('click', () => { delete lab.activeTask; location.hash = '#/' + m.id + '/labs'; });

  const task = lab.tasks[idx];
  if (task.mode && S.selMode !== task.mode) S.selMode = task.mode;
  const d = document.createElement('div');
  d.className = 'card';
  d.innerHTML = `
    <h2 class="h2">${idx + 1}. ${esc(task.title)}</h2>
    <p class="sub">${mdInline(task.desc)}</p>
    <div class="mode-toggle">
      <button class="${S.selMode === 'css' ? 'active' : ''}" data-mode="css">CSS-селектор</button>
      <button class="${S.selMode === 'xpath' ? 'active' : ''}" data-mode="xpath">XPath</button>
    </div>
    <input class="sel-input" id="sel-input" placeholder="${S.selMode === 'css' ? 'Например: .btn-danger' : 'Например: //button[@class=\"btn-danger\"]'}" autocomplete="off" autocapitalize="off" spellcheck="false">
    <div class="sel-live" id="sel-live"></div>
    <div class="sel-stage" id="sel-stage">${QADATA.selectorSnippet}</div>
    <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:14px">
      <button class="btn btn-primary" id="sel-check">Проверить</button>
      <button class="btn btn-ghost" id="sel-hint">Подсказка</button>
    </div>
    <div id="sel-feedback"></div>`;
  view.appendChild(d);

  $$('.mode-toggle button', d).forEach(el => {
    el.addEventListener('click', () => {
      S.selMode = el.dataset.mode;
      renderSelectorLab(view, m, lab);
    });
  });

  const input = $('#sel-input');
  const stage = $('#sel-stage');
  const live = $('#sel-live');
  const evaluate = () => {
    $$('.sel-hit', stage).forEach(el => el.classList.remove('sel-hit'));
    const sel = input.value.trim();
    if (!sel) { live.textContent = ''; return null; }
    try {
      let nodes;
      if (S.selMode === 'css') nodes = stage.querySelectorAll(sel);
      else {
        const snap = document.evaluate(sel, stage, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
        nodes = [];
        for (let i = 0; i < snap.snapshotLength; i++) nodes.push(snap.snapshotItem(i));
      }
      nodes.forEach(n => { if (n.classList) n.classList.add('sel-hit'); });
      live.textContent = `Найдено: ${nodes.length}`;
      live.style.color = nodes.length ? 'var(--ok)' : 'var(--muted2)';
      return [...nodes];
    } catch (e) {
      live.textContent = '⚠️ ' + e.message;
      live.style.color = 'var(--err)';
      return null;
    }
  };
  const debouncedEval = debounce(evaluate, 250);
  input.addEventListener('input', debouncedEval);

  const fb = $('#sel-feedback');
  $('#sel-check').addEventListener('click', () => {
    const nodes = evaluate();
    if (!nodes) { fb.innerHTML = `<div class="feedback err">Селектор невалиден — проверьте синтаксис.</div>`; return; }
    const got = nodes.map(n => n.getAttribute && n.getAttribute('data-tid')).filter(Boolean);
    const want = task.expected.slice();
    const ok = got.length === want.length && want.every(w => got.includes(w));
    if (ok) {
      labPassed(m.id, task.slug, 1);
      fb.innerHTML = `<div class="feedback ok">✅ Точно! Селектор находит ровно нужные элементы.</div><div class="feedback info">💡 ${mdInline(task.explain)}</div>`;
    } else {
      fb.innerHTML = `<div class="feedback err">Не совпало. Найдено элементов: ${got.length}, ожидается: ${want.length}. Обратите внимание на классы, атрибуты и вложенность.</div>`;
    }
  });
  $('#sel-hint').addEventListener('click', () => {
    fb.innerHTML += `<div class="feedback info"><b>💡 Подсказка</b>${mdInline(task.hint)}</div>`;
  });
}

// ---------- настройки ----------
function renderSettings(view) {
  const dev = /iPhone|iPad/i.test(navigator.userAgent) ? 'iPhone/iPad' : (/Android/i.test(navigator.userAgent) ? 'Android' : 'Mac/ПК');
  view.innerHTML = `
    <h1 class="h1">⚙️ Настройки</h1>
    <div class="settings-block">
      <div class="card">
        <h2 class="h2">Единый профиль</h2>
        <p class="sub">Прогресс хранится на сервере в одном профиле и одинаков на всех устройствах — вводить имя не нужно. Откройте тот же адрес на iPhone или iPad и продолжите с того же места.</p>
        <p style="color:var(--muted2);font-size:13px;margin:10px 0 0">Текущее устройство: ${dev}</p>
      </div>
      <div class="card">
        <h2 class="h2">Прогресс</h2>
        <p class="sub">Очки опыта: <b>${computeXp()} XP</b>. Сброс удалит весь прогресс на всех устройствах.</p>
        <button class="btn" id="set-reset" style="border-color:rgba(248,113,113,0.4);color:var(--err)">Сбросить прогресс</button>
      </div>
      <div class="card">
        <h2 class="h2">О приложении</h2>
        <p class="sub">QA-Академия v1.0 · локальный сервер на вашем Mac. Данные не покидают вашу домашнюю сеть. Для доступа с iPhone/iPad откройте тот же адрес в Safari и добавьте на экран «Домой» через меню «Поделиться».</p>
      </div>
    </div>`;
  $('#set-reset').addEventListener('click', () => {
    const root = $('#modal-root');
    root.innerHTML = `
      <div class="modal-overlay">
        <div class="modal">
          <h3>Сбросить весь прогресс?</h3>
          <p>Все отметки о прохождении модулей, тренажёров и тестов будут удалены. Это действие нельзя отменить.</p>
          <div style="display:flex;gap:10px">
            <button class="btn" id="md-cancel" style="flex:1">Отмена</button>
            <button class="btn btn-primary" id="md-confirm" style="flex:1;background:var(--err)">Сбросить</button>
          </div>
        </div>
      </div>`;
    $('#md-cancel').addEventListener('click', () => { root.innerHTML = ''; });
    $('#md-confirm').addEventListener('click', async () => {
      S.progress = { v: 1, modules: {} };
      await http('/api/progress', { method: 'DELETE' });
      root.innerHTML = '';
      toast('Прогресс сброшен');
      render();
    });
  });
}

// ---------- глобальные обработчики ----------
document.addEventListener('click', e => {
  if (e.target.closest('#burger')) {
    const sb = $('#sidebar');
    sb.classList.toggle('open');
    $('#scrim').classList.toggle('show', sb.classList.contains('open'));
  }
  if (e.target.closest('#scrim')) closeSidebar();
  if (e.target.closest('#sidebar a.nav-item')) closeSidebar();
});

window.addEventListener('online', () => { if (S.progress) saveProgress(); });

boot();
