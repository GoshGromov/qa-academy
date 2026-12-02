// Юнит-тесты SQL-движка (запуск: node test-sql.js)
const SQL = require('./public/js/sql-engine.js');

const data = {
  users: { columns: ['id','name','email','age','city','plan','active'], rows: [
    {id:1,name:'Анна Смирнова',email:'anna.smirnova@gmail.com',age:28,city:'Москва',plan:'premium',active:1},
    {id:2,name:'Иван Петров',email:'ivan.petrov@mail.ru',age:34,city:'Санкт-Петербург',plan:'pro',active:1},
    {id:3,name:'Мария Кузнецова',email:'maria.k@yandex.ru',age:25,city:'Казань',plan:'free',active:1},
    {id:4,name:'Пётр Волков',email:'petr.volkov@gmail.com',age:41,city:'Новосибирск',plan:'pro',active:0},
    {id:5,name:'Ольга Фёдорова',email:'olga.f@gmail.com',age:30,city:'Москва',plan:'premium',active:1},
    {id:6,name:'Дмитрий Соколов',email:'dmitry.sokolov@mail.ru',age:22,city:'Екатеринбург',plan:'free',active:1},
    {id:7,name:'Елена Морозова',email:'elena.m@gmail.com',age:37,city:'Самара',plan:'pro',active:1},
    {id:8,name:'Никита Орлов',email:'nikita.orlov@yandex.ru',age:29,city:'Москва',plan:'free',active:0},
  ]},
  products: { columns: ['id','name','category','price','stock'], rows: [
    {id:1,name:'Ноутбук Pro 15',category:'Ноутбуки',price:89990,stock:12},
    {id:2,name:'Ноутбук Air 13',category:'Ноутбуки',price:64990,stock:30},
    {id:3,name:'Смартфон X9',category:'Смартфоны',price:45990,stock:45},
    {id:4,name:'Смартфон X9 Pro',category:'Смартфоны',price:69990,stock:18},
    {id:5,name:'Планшет Tab 11',category:'Планшеты',price:32990,stock:25},
    {id:6,name:'Наушники Buds',category:'Аксессуары',price:8990,stock:120},
    {id:7,name:'Клавиатура Mech',category:'Аксессуары',price:5490,stock:60},
    {id:8,name:'Монитор 27"',category:'Мониторы',price:21990,stock:15},
    {id:9,name:'Монитор 32" 4K',category:'Мониторы',price:45990,stock:8},
    {id:10,name:'Мышь Wireless',category:'Аксессуары',price:2990,stock:0},
  ]},
  orders: { columns: ['id','user_id','product_id','qty','created_at'], rows: [
    {id:1,user_id:1,product_id:1,qty:1,created_at:'2025-01-12'},
    {id:2,user_id:1,product_id:6,qty:2,created_at:'2025-02-03'},
    {id:3,user_id:2,product_id:2,qty:1,created_at:'2025-02-15'},
    {id:4,user_id:3,product_id:3,qty:1,created_at:'2025-03-01'},
    {id:5,user_id:3,product_id:7,qty:1,created_at:'2025-03-01'},
    {id:6,user_id:4,product_id:4,qty:1,created_at:'2025-03-18'},
    {id:7,user_id:5,product_id:1,qty:2,created_at:'2025-04-02'},
    {id:8,user_id:6,product_id:8,qty:1,created_at:'2025-04-20'},
    {id:9,user_id:7,product_id:9,qty:1,created_at:'2025-05-05'},
  ]},
};

let pass = 0, fail = 0;
function t(name, sql, expect) {
  try {
    const r = SQL.run(sql, data);
    const canon = r.rows.map(row => Object.entries(row).sort((a,b)=>String(a[0]).localeCompare(b[0])).map(e=>e[1]===null?'NULL':(typeof e[1]==='number'?Math.round(e[1]*1e4)/1e4:String(e[1]))).join('|')).sort().join(' ;; ');
    if (canon === expect) { pass++; console.log('  ✓ ' + name); }
    else { fail++; console.log('  ✗ ' + name + '\n    got:  ' + canon + '\n    want: ' + expect); }
  } catch (e) {
    fail++; console.log('  ✗ ' + name + ' — ОШИБКА: ' + e.message);
  }
}

console.log('SELECT * ...');
t('star', 'SELECT * FROM users', '0|29|Москва|nikita.orlov@yandex.ru|8|Никита Орлов|free ;; 0|41|Новосибирск|petr.volkov@gmail.com|4|Пётр Волков|pro ;; 1|22|Екатеринбург|dmitry.sokolov@mail.ru|6|Дмитрий Соколов|free ;; 1|25|Казань|maria.k@yandex.ru|3|Мария Кузнецова|free ;; 1|28|Москва|anna.smirnova@gmail.com|1|Анна Смирнова|premium ;; 1|30|Москва|olga.f@gmail.com|5|Ольга Фёдорова|premium ;; 1|34|Санкт-Петербург|ivan.petrov@mail.ru|2|Иван Петров|pro ;; 1|37|Самара|elena.m@gmail.com|7|Елена Морозова|pro');

console.log('WHERE ...');
t('city', "SELECT * FROM users WHERE city = 'Москва'", '0|29|Москва|nikita.orlov@yandex.ru|8|Никита Орлов|free ;; 1|28|Москва|anna.smirnova@gmail.com|1|Анна Смирнова|premium ;; 1|30|Москва|olga.f@gmail.com|5|Ольга Фёдорова|premium');

console.log('ORDER BY / LIMIT ...');
t('order-limit', 'SELECT name, price FROM products ORDER BY price DESC LIMIT 3', 'Ноутбук Air 13|64990 ;; Ноутбук Pro 15|89990 ;; Смартфон X9 Pro|69990');

console.log('GROUP BY ...');
t('group-count', 'SELECT category, COUNT(*) FROM products GROUP BY category', 'Аксессуары|3 ;; Мониторы|2 ;; Ноутбуки|2 ;; Планшеты|1 ;; Смартфоны|2');

console.log('JOIN ...');
t('join2', 'SELECT u.name, p.name FROM orders o JOIN users u ON u.id = o.user_id JOIN products p ON p.id = o.product_id',
  'Клавиатура Mech|Мария Кузнецова ;; Монитор 27"|Дмитрий Соколов ;; Монитор 32" 4K|Елена Морозова ;; Наушники Buds|Анна Смирнова ;; Ноутбук Air 13|Иван Петров ;; Ноутбук Pro 15|Анна Смирнова ;; Ноутбук Pro 15|Ольга Фёдорова ;; Смартфон X9 Pro|Пётр Волков ;; Смартфон X9|Мария Кузнецова');

console.log('LIKE ...');
t('like', "SELECT name, email FROM users WHERE email LIKE '%@gmail.com'", 'anna.smirnova@gmail.com|Анна Смирнова ;; elena.m@gmail.com|Елена Морозова ;; olga.f@gmail.com|Ольга Фёдорова ;; petr.volkov@gmail.com|Пётр Волков');

console.log('AVG ...');
t('avg', "SELECT AVG(price) FROM products WHERE category = 'Ноутбуки'", '77490');

console.log('HAVING ...');
t('having', 'SELECT category, AVG(price) FROM products GROUP BY category HAVING AVG(price) > 20000 ORDER BY AVG(price) DESC',
  '32990|Планшеты ;; 33990|Мониторы ;; 57990|Смартфоны ;; 77490|Ноутбуки');

console.log('IN + BETWEEN ...');
t('in-between', "SELECT name, category, price, stock FROM products WHERE category IN ('Смартфоны','Мониторы') AND price > 20000 AND stock > 0 ORDER BY price",
  'Мониторы|Монитор 27"|21990|15 ;; Мониторы|Монитор 32" 4K|45990|8 ;; Смартфоны|Смартфон X9 Pro|69990|18 ;; Смартфоны|Смартфон X9|45990|45');

console.log('Ошибки ...');
function terr(name, sql, msgPart) {
  try { SQL.run(sql, data); fail++; console.log('  ✗ ' + name + ' — ошибка не выброшена'); }
  catch (e) { if (e.message.includes(msgPart)) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name + ' — не та ошибка: ' + e.message); } }
}
terr('нет таблицы', 'SELECT * FROM nope', 'Таблица не найдена');
terr('нет колонки', 'SELECT xyz FROM users', 'Колонка не найдена');
terr('синтаксис', 'SELEC * FROM users', 'Ожидалось "SELECT"');

console.log('\nИтог: ' + pass + ' ✓, ' + fail + ' ✗');
process.exit(fail ? 1 : 0);
