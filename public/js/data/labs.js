'use strict';
/* QA-Академия: тренажёры */

// ---------- данные SQL-песочницы ----------
QADATA.sqlData = {
  users: { columns: ['id', 'name', 'email', 'age', 'city', 'plan', 'active'], rows: [
    { id: 1, name: 'Анна Смирнова', email: 'anna.smirnova@gmail.com', age: 28, city: 'Москва', plan: 'premium', active: 1 },
    { id: 2, name: 'Иван Петров', email: 'ivan.petrov@mail.ru', age: 34, city: 'Санкт-Петербург', plan: 'pro', active: 1 },
    { id: 3, name: 'Мария Кузнецова', email: 'maria.k@yandex.ru', age: 25, city: 'Казань', plan: 'free', active: 1 },
    { id: 4, name: 'Пётр Волков', email: 'petr.volkov@gmail.com', age: 41, city: 'Новосибирск', plan: 'pro', active: 0 },
    { id: 5, name: 'Ольга Фёдорова', email: 'olga.f@gmail.com', age: 30, city: 'Москва', plan: 'premium', active: 1 },
    { id: 6, name: 'Дмитрий Соколов', email: 'dmitry.sokolov@mail.ru', age: 22, city: 'Екатеринбург', plan: 'free', active: 1 },
    { id: 7, name: 'Елена Морозова', email: 'elena.m@gmail.com', age: 37, city: 'Самара', plan: 'pro', active: 1 },
    { id: 8, name: 'Никита Орлов', email: 'nikita.orlov@yandex.ru', age: 29, city: 'Москва', plan: 'free', active: 0 },
    { id: 9, name: 'Светлана Крылова', email: 'svetlana.kry@gmail.com', age: 26, city: 'Тюмень', plan: 'pro', active: 1 },
    { id: 10, name: 'Артём Белов', email: 'artem.belov@mail.ru', age: 33, city: 'Челябинск', plan: 'premium', active: 1 },
  ] },
  products: { columns: ['id', 'name', 'category', 'price', 'stock'], rows: [
    { id: 1, name: 'Ноутбук Pro 15', category: 'Ноутбуки', price: 89990, stock: 12 },
    { id: 2, name: 'Ноутбук Air 13', category: 'Ноутбуки', price: 64990, stock: 30 },
    { id: 3, name: 'Смартфон X9', category: 'Смартфоны', price: 45990, stock: 45 },
    { id: 4, name: 'Смартфон X9 Pro', category: 'Смартфоны', price: 69990, stock: 18 },
    { id: 5, name: 'Планшет Tab 11', category: 'Планшеты', price: 32990, stock: 25 },
    { id: 6, name: 'Наушники Buds', category: 'Аксессуары', price: 8990, stock: 120 },
    { id: 7, name: 'Клавиатура Mech', category: 'Аксессуары', price: 5490, stock: 60 },
    { id: 8, name: 'Монитор 27"', category: 'Мониторы', price: 21990, stock: 15 },
    { id: 9, name: 'Монитор 32" 4K', category: 'Мониторы', price: 45990, stock: 8 },
    { id: 10, name: 'Мышь Wireless', category: 'Аксессуары', price: 2990, stock: 0 },
  ] },
  orders: { columns: ['id', 'user_id', 'product_id', 'qty', 'created_at'], rows: [
    { id: 1, user_id: 1, product_id: 1, qty: 1, created_at: '2025-01-12' },
    { id: 2, user_id: 1, product_id: 6, qty: 2, created_at: '2025-02-03' },
    { id: 3, user_id: 2, product_id: 2, qty: 1, created_at: '2025-02-15' },
    { id: 4, user_id: 3, product_id: 3, qty: 1, created_at: '2025-03-01' },
    { id: 5, user_id: 3, product_id: 7, qty: 1, created_at: '2025-03-01' },
    { id: 6, user_id: 4, product_id: 4, qty: 1, created_at: '2025-03-18' },
    { id: 7, user_id: 5, product_id: 1, qty: 2, created_at: '2025-04-02' },
    { id: 8, user_id: 6, product_id: 8, qty: 1, created_at: '2025-04-20' },
    { id: 9, user_id: 7, product_id: 9, qty: 1, created_at: '2025-05-05' },
    { id: 10, user_id: 8, product_id: 6, qty: 1, created_at: '2025-05-22' },
    { id: 11, user_id: 9, product_id: 5, qty: 1, created_at: '2025-06-10' },
    { id: 12, user_id: 10, product_id: 2, qty: 1, created_at: '2025-06-28' },
    { id: 13, user_id: 2, product_id: 10, qty: 1, created_at: '2025-07-09' },
    { id: 14, user_id: 1, product_id: 9, qty: 1, created_at: '2025-07-25' },
  ] },
};

// ---------- HTML-сниппет для тренажёра локаторов ----------
QADATA.selectorSnippet = `
<div class="page" data-tid="page">
  <h1 class="title" data-tid="title">Пользователи</h1>
  <form id="search-form" data-tid="search-form">
    <input type="text" id="search-input" data-tid="in-search" placeholder="Поиск...">
    <button class="btn btn-primary" type="submit" data-tid="find">Найти</button>
  </form>
  <table class="users-table" data-tid="users-table">
    <thead><tr><th>Имя</th><th>Email</th><th>Действия</th></tr></thead>
    <tbody>
      <tr data-row="1" data-tid="row-1"><td data-tid="td-1-1">Анна</td><td data-tid="td-1-2">anna@example.com</td><td data-tid="td-1-3"><button class="btn btn-danger" data-tid="del-1">Удалить</button></td></tr>
      <tr data-row="2" data-tid="row-2"><td data-tid="td-2-1">Иван</td><td data-tid="td-2-2">ivan@example.com</td><td data-tid="td-2-3"><button class="btn btn-danger" data-tid="del-2">Удалить</button></td></tr>
      <tr data-row="3" data-tid="row-3"><td data-tid="td-3-1">Мария</td><td data-tid="td-3-2">maria@example.com</td><td data-tid="td-3-3"><button class="btn btn-danger" data-tid="del-3">Удалить</button></td></tr>
    </tbody>
  </table>
  <a href="/export" class="link" data-tid="a-export">Экспорт в CSV</a>
  <a href="/import" class="link" data-tid="a-import">Импорт</a>
  <footer><span class="badge" data-tid="badge">v2.4</span></footer>
</div>`;

// ---------- тренажёры по модулям ----------
QADATA.labs = {};

// ============ М2: баг-репорты ============
QADATA.labs.m2 = [{
  type: 'bugreport', icon: '🐞', slug: 'bugreports', title: 'Тренажёр баг-репортов',
  short: '3 сценария: оформите баг по правилам индустрии',
  tasks: [
    {
      slug: 'br1', title: 'Кнопка «Оплатить» не реагирует',
      chip: 'Пустая корзина',
      scenario: '**Ситуация.** Интернет-магазин, страница оформления заказа. Если корзина пуста, нажатие на кнопку «Оплатить» не даёт никакой реакции. По требованиям должна появляться подсказка «Корзина пуста». Составьте баг-репорт.',
      summaryKeywords: ['оплат', 'корзин', 'пуст'],
      severity: 'Minor', priority: 'Low',
      severityWhy: 'Основной сценарий (непустая корзина) работает; затронут вспомогательный сценарий с понятным обходным путём.',
      priorityWhy: 'Баг виден пользователям, но не блокирует покупки — можно чинить в обычном порядке.',
      hint: 'Заголовок должен содержать: кнопка «Оплатить», условие (пустая корзина), что происходит (нет реакции). Шаги: откройте страницу оформления заказа → очистите корзину → нажмите «Оплатить». Ожидаемый: подсказка «Корзина пуста». Фактический: ничего не происходит. Серьёзность: Minor (не критично, есть обходной путь). Приоритет: Low.',
    },
    {
      slug: 'br2', title: 'Ошибка 500 при регистрации',
      chip: 'Невалидный email',
      scenario: '**Ситуация.** В форме регистрации при вводе email без символа «@» (например, `testexample.com`) появляется сообщение «Ошибка 500. Попробуйте позже», и форма сбрасывается. По требованиям должно выводиться понятное сообщение о неверном формате email. Составьте баг-репорт.',
      summaryKeywords: ['регистрац', 'email', '500'],
      severity: 'Major', priority: 'High',
      severityWhy: 'Сценарий регистрации с некорректными данными полностью ломается (показывается ошибка сервера вместо валидации).',
      priorityWhy: 'Регистрация — воронка привлечения пользователей; баг воспроизводится стабильно и виден каждому, кто опечатается.',
      hint: 'Заголовок: регистрация + невалидный email + ошибка 500. Шаги: открыть форму регистрации → ввести email без «@» → заполнить остальные поля → отправить. Фактический: «Ошибка 500», форма сброшена. Ожидаемый: сообщение о неверном формате email, данные сохраняются. Серьёзность Major, приоритет High.',
    },
    {
      slug: 'br3', title: 'Кнопка «Выйти» перекрывает меню',
      chip: 'Мобильная версия',
      scenario: '**Ситуация.** В мобильной версии приложения на iPhone SE (320×568) кнопка «Выйти» накладывается на пункт меню «Настройки», и в «Настройки» невозможно попасть. Составьте баг-репорт.',
      summaryKeywords: ['выйти', 'настройк', 'перекрыва'],
      severity: 'Major', priority: 'Medium',
      severityWhy: 'Функция недоступна, но только на одном типе устройств и есть частичный обход (свайп-жест, если есть).',
      priorityWhy: 'Затронута часть аудитории с малыми экранами; не блокирует релиз, но чинить нужно в ближайшем спринте.',
      hint: 'Заголовок: мобильная версия + кнопка «Выйти» перекрывает «Настройки» + устройство (iPhone SE, 320×568). Шаги: открыть приложение на iPhone SE → открыть меню → попытаться нажать «Настройки». Фактический: кнопка «Выйти» перекрывает пункт, нажатие попадает по «Выйти». Ожидаемый: все пункты меню доступны. Обязательно укажите устройство в окружении!',
    },
  ],
}];

// ============ М3: тест-дизайн ============
QADATA.labs.m3 = [
  {
    type: 'boundary', icon: '🎚', slug: 'boundary', title: 'Граничные значения',
    short: '4 задачи на самый выгодный тест-дизайн',
    tasks: [
      {
        slug: 'bt1', kind: 'multi', chip: 'Возраст 18–65',
        title: 'Границы диапазона',
        desc: 'Поле «Возраст» принимает целые значения **от 18 до 65**. Отметьте все значения, которые нужно проверить по технике граничных значений.',
        options: ['17', '18', '19', '32', '64', '65', '66'],
        answer: ['17', '18', '19', '64', '65', '66'],
        explain: 'Для каждой границы проверяем N−1, N и N+1: 17/18/19 для нижней и 64/65/66 для верхней. Внутреннее значение 32 покрывается классом эквивалентности.',
      },
      {
        slug: 'bt2', kind: 'multi', chip: 'Гости 1–10',
        title: 'Ещё один диапазон',
        desc: 'Бронирование столика: поле «Количество гостей» принимает значения **от 1 до 10**. Отметьте полный набор граничных значений.',
        options: ['0', '1', '2', '5', '9', '10', '11'],
        answer: ['0', '1', '2', '9', '10', '11'],
        explain: 'Границы 1 и 10: проверяем 0/1/2 и 9/10/11. 0 и 11 — невалидные значения, проверяем обработку ошибок на границе.',
      },
      {
        slug: 'bt3', kind: 'multi', chip: 'Пароль 8–20',
        title: 'Классы эквивалентности пароля',
        desc: 'Пароль: **8–20 символов, только латиница, минимум одна цифра**. Отметьте ВАЛИДНЫЕ значения, которые стоит включить в проверку классов эквивалентности.',
        options: ['abc123', 'abcde123', 'абвг12345', 'abcdefgh', 'Passw0rd', 'Qwerty123456789012345678'],
        answer: ['abcde123', 'Passw0rd'],
        explain: 'Валидны только abcde123 и Passw0rd (8–20 символов, латиница + цифра). abc123 — слишком короткий (7), абвг12345 — кириллица, abcdefgh — нет цифры, длинный — 24 символа. Каждый невалидный — отдельный класс.',
      },
      {
        slug: 'bt4', kind: 'single', chip: 'Скидки',
        title: 'Сколько граничных значений?',
        desc: 'Система лояльности: скидка 5% при сумме 1000–4999, 10% при 5000–9999, 15% от 10000. Сколько значений МИНИМАЛЬНО нужно проверить, чтобы покрыть все границы?',
        options: ['4', '6', '9', '12'],
        answer: '6',
        explain: 'Границы диапазонов: 999, 1000, 4999, 5000, 9999, 10000 — шесть значений. Внутренние значения каждого диапазона (например, 3000) проверяются по классам эквивалентности отдельно.',
      },
    ],
  },
  {
    type: 'decision', icon: '🧮', slug: 'decision', title: 'Таблица решений',
    short: 'Заполните действия по заданным условиям',
    tasks: [
      {
        slug: 'dt1', chip: 'Скидки магазина',
        title: 'Скидки интернет-магазина',
        desc: 'Правила магазина: **скидка 10%** — если сумма заказа больше 5000; **бесплатная доставка** — если сумма больше 5000 ИЛИ сумма больше 3000; **промокод доступен** — только постоянным клиентам. Условия заданы — заполните столбец «Действия» для каждого правила.',
        conditions: [
          { label: 'Сумма заказа > 5000', values: ['Да', 'Нет', 'Да', 'Нет'] },
          { label: 'Постоянный клиент', values: ['Нет', 'Нет', 'Да', 'Да'] },
          { label: 'Сумма заказа > 3000', values: ['—', 'Да', '—', 'Нет'] },
        ],
        actions: [
          { label: 'Скидка 10%', answer: ['Да', 'Нет', 'Да', 'Нет'] },
          { label: 'Бесплатная доставка', answer: ['Да', 'Да', 'Да', 'Да'] },
          { label: 'Промокод доступен', answer: ['Нет', 'Нет', 'Да', 'Да'] },
        ],
        explain: 'Скидка — только при сумме > 5000 (R1, R3). Доставка — при сумме > 5000 ИЛИ > 3000: во всех правилах, кроме R4 (R1–R3 — да). Промокод — только постоянным клиентам (R3, R4). «—» в условии означает «не важно».',
      },
    ],
  },
];

// ============ М4: API-тренажёр ============
QADATA.labs.m4 = [{
  type: 'api', icon: '🔌', slug: 'api', title: 'API-тренажёр',
  short: '10 задач: GET, POST, PUT, DELETE и логин на тестовом API',
  tasks: [
    {
      slug: 'api1', chip: 'Список',
      title: 'Получите список пользователей',
      desc: 'Отправьте запрос, который вернёт список всех пользователей тестового API.',
      hint: 'Метод **GET**, путь `/api/mock/users`. Тело не нужно.',
      check: async (ctx) => {
        const r = ctx.last[0];
        if (!r || r.method !== 'GET' || r.path !== '/api/mock/users') return { ok: false, msg: 'Последний запрос не подходит: нужен GET /api/mock/users.' };
        if (r.status !== 200) return { ok: false, msg: 'Статус ' + r.status + ' — а ожидается 200 OK. Проверьте путь: /api/mock/users.' };
        if (!Array.isArray(r.body) || r.body.length < 8) return { ok: false, msg: 'Ответ получен, но не похож на список пользователей.' };
        return { ok: true, msg: 'Верно! Вы получили список из ' + r.body.length + ' пользователей.' };
      },
    },
    {
      slug: 'api2', chip: 'Фильтр',
      title: 'Отфильтруйте активных пользователей',
      desc: 'Получите только активных пользователей, используя query-параметр `status` со значением `active`.',
      hint: 'GET `/api/mock/users?status=active`. Query-параметры пишутся после «?» в пути.',
      check: async (ctx) => {
        const r = ctx.last[0];
        if (!r || r.method !== 'GET' || !r.path.includes('status=active')) return { ok: false, msg: 'Нужен GET-запрос с query-параметром status=active.' };
        if (r.status !== 200) return { ok: false, msg: 'Статус ' + r.status + ' — проверьте синтаксис: /api/mock/users?status=active.' };
        if (!Array.isArray(r.body) || !r.body.length || !r.body.every(u => u.status === 'active')) return { ok: false, msg: 'Ответ получен, но фильтр не сработал — проверьте значение параметра.' };
        return { ok: true, msg: 'Отлично! Отфильтровано ' + r.body.length + ' активных пользователей.' };
      },
    },
    {
      slug: 'api3', chip: 'По id',
      title: 'Найдите пользователя по id',
      desc: 'Получите пользователя с id=3. Проверьте, что его зовут Мария Кузнецова.',
      hint: 'GET `/api/mock/users/3` — id подставляется в путь.',
      check: async (ctx) => {
        const r = ctx.last[0];
        if (!r || r.method !== 'GET' || r.path !== '/api/mock/users/3') return { ok: false, msg: 'Нужен GET /api/mock/users/3.' };
        if (r.status !== 200) return { ok: false, msg: 'Статус ' + r.status + '. Пользователь с id=3 существует — проверьте путь.' };
        if (r.body.id !== 3) return { ok: false, msg: 'Вернулся не тот пользователь.' };
        return { ok: true, msg: 'Верно! Это ' + r.body.name + ' (' + r.body.email + ').' };
      },
    },
    {
      slug: 'api4', chip: '404',
      title: 'Проверьте несуществующего пользователя',
      desc: 'Запросите пользователя с id=999 и проверьте, что сервер корректно отвечает на отсутствие ресурса.',
      hint: 'GET `/api/mock/users/999`. Отсутствующий ресурс должен вернуть **404 Not Found**.',
      check: async (ctx) => {
        const r = ctx.last[0];
        if (!r || r.method !== 'GET' || r.path !== '/api/mock/users/999') return { ok: false, msg: 'Нужен GET /api/mock/users/999.' };
        if (r.status !== 404) return { ok: false, msg: 'Ожидался 404 Not Found, а получен ' + r.status + '.' };
        return { ok: true, msg: 'Верно! Сервер честно сообщил 404, и в теле есть описание ошибки.' };
      },
    },
    {
      slug: 'api5', chip: 'Логин',
      title: 'Авторизуйтесь в тестовом API',
      desc: 'Отправьте POST-запрос на вход с данными: email `maria@example.com`, пароль `maria123`. Получите токен.',
      hint: 'POST `/api/mock/login`, тело: {"email": "maria@example.com", "password": "maria123"}. Не забудьте заголовок Content-Type: application/json (тренажёр ставит его сам, если заполнено тело).',
      check: async (ctx) => {
        const r = ctx.last[0];
        if (!r || r.method !== 'POST' || !r.path.includes('/api/mock/login')) return { ok: false, msg: 'Нужен POST на /api/mock/login с телом запроса.' };
        if (r.status === 400) return { ok: false, msg: '400 — сервер не разобрал JSON. Проверьте тело: {"email": "maria@example.com", "password": "maria123"}.' };
        if (r.status !== 200) return { ok: false, msg: 'Статус ' + r.status + '. Проверьте email и пароль.' };
        if (!r.body || !r.body.token) return { ok: false, msg: 'Токена в ответе нет — что-то не так с телом ответа.' };
        return { ok: true, msg: 'Вы вошли как ' + (r.body.user && r.body.user.name) + '. Токен: ' + r.body.token.slice(0, 12) + '…' };
      },
    },
    {
      slug: 'api6', chip: 'Неверный пароль',
      title: 'Проверьте неверный пароль',
      desc: 'Отправьте запрос на вход с тем же email `maria@example.com`, но НЕверным паролем. Какой код должен вернуть сервер?',
      hint: 'POST `/api/mock/login` с неправильным паролем. Ожидаемый ответ — **401 Unauthorized**.',
      check: async (ctx) => {
        const r = ctx.last[0];
        if (!r || r.method !== 'POST' || !r.path.includes('/api/mock/login')) return { ok: false, msg: 'Нужен POST на /api/mock/login с неверным паролем.' };
        if (r.status !== 401) return { ok: false, msg: 'Ожидался 401, а получен ' + r.status + '. Вы точно отправили неверный пароль?' };
        return { ok: true, msg: 'Верно! Неверные учётные данные → 401 Unauthorized.' };
      },
    },
    {
      slug: 'api7', chip: 'Валидация',
      title: 'Посмотрите на ошибку валидации',
      desc: 'Попробуйте создать пользователя БЕЗ обязательного поля email (POST). Изучите ответ с ошибкой валидации.',
      hint: 'POST `/api/mock/users` с телом {"name": "Тест"} — без email. Сервер должен вернуть **400** с описанием, какого поля не хватает.',
      check: async (ctx) => {
        const found = ctx.last.slice(0, 5).find(x => x.method === 'POST' && x.path === '/api/mock/users' && x.status === 400);
        if (!found) return { ok: false, msg: 'Среди последних запросов нет POST /api/mock/users с кодом 400. Попробуйте создать пользователя без поля email.' };
        return { ok: true, msg: 'Верно! 400 + объект fields с описанием ошибки — так выглядит нормальная валидация на сервере.' };
      },
    },
    {
      slug: 'api8', chip: 'Создание',
      title: 'Создайте пользователя',
      desc: 'Создайте нового пользователя: name на ваш выбор, корректный email, роль `qa`. Убедитесь, что сервер вернул 201.',
      hint: 'POST `/api/mock/users`, тело: {"name": "Тест Тестов", "email": "test@example.com", "role": "qa"}. Email должен быть уникальным — если 409, поменяйте email.',
      check: async (ctx) => {
        const r = ctx.last[0];
        if (!r || r.method !== 'POST' || r.path !== '/api/mock/users') return { ok: false, msg: 'Нужен POST на /api/mock/users с полными данными.' };
        if (r.status === 400) return { ok: false, msg: '400 — не хватает обязательных полей name и email (см. ответ сервера).' };
        if (r.status === 409) return { ok: false, msg: '409 — такой email уже существует, выберите другой.' };
        if (r.status !== 201) return { ok: false, msg: 'Ожидался 201 Created, получен ' + r.status + '.' };
        if (!r.body || !r.body.id) return { ok: false, msg: 'В ответе нет созданного пользователя.' };
        return { ok: true, msg: 'Пользователь ' + r.body.name + ' создан с id=' + r.body.id + '. Запомните id — пригодится в следующих задачах!' };
      },
    },
    {
      slug: 'api9', chip: 'Обновление',
      title: 'Обновите роль пользователя',
      desc: 'Пользователю, которого вы создали в прошлой задаче, поменяйте роль на `qa_lead` методом PUT (по id из ответа на создание).',
      hint: 'PUT `/api/mock/users/{id}` с телом {"role": "qa_lead"}. id возьмите из ответа на POST в задании 8 (обычно 9).',
      check: async (ctx) => {
        const r = ctx.last[0];
        if (!r || r.method !== 'PUT' || !/\/api\/mock\/users\/\d+/.test(r.path)) return { ok: false, msg: 'Нужен PUT на /api/mock/users/{id} с телом {"role": "qa_lead"}.' };
        if (r.status === 404) return { ok: false, msg: '404 — пользователь с таким id не найден. Сначала выполните задание 8 и возьмите id оттуда.' };
        if (r.status !== 200) return { ok: false, msg: 'Ожидался 200, получен ' + r.status + '.' };
        if (r.body.role !== 'qa_lead') return { ok: false, msg: 'Роль не изменилась — проверьте тело запроса.' };
        return { ok: true, msg: 'Роль обновлена на qa_lead. PUT изменил данные, и сервер вернул обновлённого пользователя.' };
      },
    },
    {
      slug: 'api10', chip: 'Удаление',
      title: 'Удалите пользователя и проверьте',
      desc: 'Удалите созданного вами пользователя методом DELETE, затем запросите его снова и убедитесь, что получили 404.',
      hint: 'DELETE `/api/mock/users/{id}` → должен вернуть **204**. Затем GET `/api/mock/users/{id}` → **404**.',
      check: async (ctx) => {
        const del = ctx.last[0];
        if (!del || del.method !== 'DELETE' || !/\/api\/mock\/users\/\d+/.test(del.path)) return { ok: false, msg: 'Нужен DELETE на /api/mock/users/{id} созданного пользователя.' };
        if (del.status !== 204) return { ok: false, msg: 'Ожидался 204 No Content, получен ' + del.status + '. Проверьте id.' };
        const id = del.path.split('/').pop();
        const chk = await ctx.get('/api/mock/users/' + id);
        if (chk.status !== 404) return { ok: false, msg: 'Удаление прошло, но повторный GET вернул ' + chk.status + ' вместо 404. Отправьте GET по тому же id.' };
        return { ok: true, msg: 'Идеально! DELETE → 204, повторный GET → 404. Полный CRUD-цикл пройден. 🎉' };
      },
    },
  ],
}];

// ============ М5: SQL ============
QADATA.labs.m5 = [{
  type: 'sql', icon: '🗄', slug: 'sql', title: 'SQL-песочница',
  short: '9 задач на реальной учебной базе: от SELECT * до JOIN и HAVING',
  tasks: [
    {
      slug: 'sql1', chip: 'Разминка',
      title: 'Все пользователи',
      desc: 'Выведите все данные таблицы `users`.',
      ref: 'SELECT * FROM users',
      hint: 'SELECT * FROM users;',
      refRowsHint: '10 строк',
    },
    {
      slug: 'sql2', chip: 'WHERE',
      title: 'Пользователи из Москвы',
      desc: 'Выведите всех пользователей из города **Москва**.',
      ref: "SELECT * FROM users WHERE city = 'Москва'",
      hint: "SELECT * FROM users WHERE city = 'Москва';",
      refRowsHint: '3 строки',
    },
    {
      slug: 'sql3', chip: 'ORDER BY + LIMIT',
      title: 'Топ-3 дорогих товара',
      desc: 'Выведите название и цену трёх самых дорогих товаров.',
      ref: 'SELECT name, price FROM products ORDER BY price DESC LIMIT 3',
      hint: 'Сортировка по убыванию: ORDER BY price DESC, ограничение: LIMIT 3.',
      refRowsHint: '3 строки',
    },
    {
      slug: 'sql4', chip: 'GROUP BY',
      title: 'Товары по категориям',
      desc: 'Посчитайте, сколько товаров в каждой категории.',
      ref: 'SELECT category, COUNT(*) FROM products GROUP BY category',
      hint: 'COUNT(*) + GROUP BY category.',
      refRowsHint: '5 строк',
    },
    {
      slug: 'sql5', chip: 'JOIN',
      title: 'Кто что купил',
      desc: 'Для каждого заказа выведите имя покупателя и название товара (понадобится JOIN двух таблиц через orders).',
      ref: 'SELECT u.name, p.name FROM orders o JOIN users u ON u.id = o.user_id JOIN products p ON p.id = o.product_id',
      hint: 'FROM orders o JOIN users u ON u.id = o.user_id JOIN products p ON p.id = o.product_id. Алиасы: o, u, p.',
      refRowsHint: '14 строк',
    },
    {
      slug: 'sql6', chip: 'LIKE',
      title: 'Пользователи с Gmail',
      desc: 'Выведите имя и email пользователей, чья почта заканчивается на `@gmail.com`.',
      ref: "SELECT name, email FROM users WHERE email LIKE '%@gmail.com'",
      hint: "LIKE '%@gmail.com' — % означает «любые символы». Фиксируется конец строки.",
      refRowsHint: '5 строк',
    },
    {
      slug: 'sql7', chip: 'AVG',
      title: 'Средняя цена ноутбуков',
      desc: 'Посчитайте среднюю цену товаров категории «Ноутбуки».',
      ref: "SELECT AVG(price) FROM products WHERE category = 'Ноутбуки'",
      hint: 'AVG(price) + WHERE category = \'Ноутбуки\'.',
      refRowsHint: '1 строка, значение 77490',
    },
    {
      slug: 'sql8', chip: 'HAVING',
      title: 'Дорогие категории',
      desc: 'Выведите категории со средней ценой выше 20000, отсортировав по средней цене по убыванию.',
      ref: 'SELECT category, AVG(price) FROM products GROUP BY category HAVING AVG(price) > 20000 ORDER BY AVG(price) DESC',
      hint: 'GROUP BY category → HAVING AVG(price) > 20000 → ORDER BY AVG(price) DESC. Фильтр по агрегату — только в HAVING.',
      refRowsHint: '4 строки',
    },
    {
      slug: 'sql9', chip: 'IN + BETWEEN',
      title: 'Смартфоны и мониторы в наличии',
      desc: 'Выведите товары категорий «Смартфоны» и «Мониторы» дороже 20000 и в наличии (stock > 0), отсортировав по цене.',
      ref: "SELECT name, category, price, stock FROM products WHERE category IN ('Смартфоны', 'Мониторы') AND price > 20000 AND stock > 0 ORDER BY price",
      hint: "WHERE category IN ('Смартфоны', 'Мониторы') AND price > 20000 AND stock > 0 ORDER BY price.",
      refRowsHint: '4 строки',
    },
  ],
}];

// ============ М7: локаторы ============
QADATA.labs.m7 = [{
  type: 'selector', icon: '🎯', slug: 'selectors', title: 'CSS / XPath локаторы',
  short: '8 задач: найдите элементы точными селекторами',
  tasks: [
    {
      slug: 'sel1', chip: 'Ссылки', mode: 'css',
      title: 'Все ссылки',
      desc: 'Напишите CSS-селектор, который найдёт **обе ссылки** («Экспорт в CSV» и «Импорт») — и ничего больше.',
      expected: ['a-export', 'a-import'],
      hint: 'Селектор по тегу: просто `a`.',
      explain: 'Селектор по тегу — простейший способ найти все элементы типа.',
    },
    {
      slug: 'sel2', chip: 'Поле поиска', mode: 'css',
      title: 'Поле поиска',
      desc: 'Найдите поле ввода поиска по его id.',
      expected: ['in-search'],
      hint: 'По id: `#search-input`.',
      explain: '#id — уникальный быстрый селектор. Но помните: id в вёрстке может меняться, надёжнее testid или role.',
    },
    {
      slug: 'sel3', chip: 'Кнопки удаления', mode: 'css',
      title: 'Все кнопки удаления',
      desc: 'Найдите все три кнопки «Удалить» одним селектором.',
      expected: ['del-1', 'del-2', 'del-3'],
      hint: 'По классу: `.btn-danger`.',
      explain: 'Селектор по классу возвращает все элементы с этим классом.',
    },
    {
      slug: 'sel4', chip: 'Кнопка Найти', mode: 'css',
      title: 'Кнопка «Найти»',
      desc: 'Найдите кнопку «Найти» — и только её (не кнопки удаления).',
      expected: ['find'],
      hint: 'Оба класса сразу: `.btn.btn-primary`.',
      explain: 'Перечисление классов через точку без пробела = элемент должен иметь ВСЕ эти классы.',
    },
    {
      slug: 'sel5', chip: 'Первая строка', mode: 'css',
      title: 'Первая строка таблицы',
      desc: 'Найдите первую строку таблицы (с Анной) по атрибуту.',
      expected: ['row-1'],
      hint: 'По атрибуту: `tr[data-row="1"]`.',
      explain: 'Селекторы по атрибутам — основа устойчивых локаторов: [type="email"], [data-row="1"].',
    },
    {
      slug: 'sel6', chip: 'XPath: кнопки', mode: 'xpath',
      title: 'XPath: кнопки удаления',
      desc: 'Переключите режим на XPath и найдите все кнопки «Удалить» по классу.',
      expected: ['del-1', 'del-2', 'del-3'],
      hint: '//button[contains(@class,"btn-danger")]',
      explain: 'contains() проверяет подстроку в значении атрибута — полезно, когда классов несколько.',
    },
    {
      slug: 'sel7', chip: 'XPath: ссылка', mode: 'xpath',
      title: 'XPath: ссылка на экспорт',
      desc: 'Найдите ссылку «Экспорт в CSV» по значению атрибута href.',
      expected: ['a-export'],
      hint: '//a[@href="/export"]',
      explain: 'Точное сравнение атрибута через @href="значение".',
    },
    {
      slug: 'sel8', chip: 'Ячейки таблицы', mode: 'css',
      title: 'Все ячейки таблицы',
      desc: 'Найдите все ячейки таблицы (td) — их должно быть ровно 9, и ни одной th.',
      expected: ['td-1-1', 'td-1-2', 'td-1-3', 'td-2-1', 'td-2-2', 'td-2-3', 'td-3-1', 'td-3-2', 'td-3-3'],
      hint: 'Потомок таблицы: `.users-table td` — пробел означает «любой потомок».',
      explain: 'Все 9 ячеек таблицы. Пробел в селекторе = «потомок на любой глубине», `>` = «прямой потомок».',
    },
  ],
}];
