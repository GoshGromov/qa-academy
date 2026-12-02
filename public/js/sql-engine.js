'use strict';
/* Мини-SQL-движок для тренажёра.
   Поддерживает: SELECT ... FROM ... [JOIN ... ON ...] [WHERE ...] [GROUP BY ...]
   [HAVING ...] [ORDER BY ...] [LIMIT n], агрегаты COUNT/SUM/AVG/MIN/MAX,
   операторы = <> != < > <= >=, IN, BETWEEN, LIKE, IS NULL, AND/OR/NOT, скобки.
   Только чтение (SELECT). Ошибки — на русском. */

const SQLEngine = (() => {

  const KEYWORDS = new Set(['select','from','where','group','by','having','order','limit','join','inner','left','right','on','as','and','or','not','in','between','like','is','null','asc','desc']);

  function tokenize(sql) {
    const tokens = [];
    let i = 0;
    const s = sql;
    while (i < s.length) {
      const c = s[i];
      if (/\s/.test(c)) { i++; continue; }
      if (c === "'" || c === '"') {
        const q = c;
        let j = i + 1, out = '';
        while (j < s.length && s[j] !== q) {
          if (s[j] === '\\' && j + 1 < s.length) { out += s[j + 1]; j += 2; continue; }
          out += s[j]; j++;
        }
        if (j >= s.length) throw new Error('Незакрытая строка: ' + c);
        tokens.push({ t: 'str', v: out }); i = j + 1; continue;
      }
      if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(s[i + 1] || ''))) {
        let j = i, seenDot = false;
        while (j < s.length && (/[0-9]/.test(s[j]) || (s[j] === '.' && !seenDot))) { if (s[j] === '.') seenDot = true; j++; }
        tokens.push({ t: 'num', v: parseFloat(s.slice(i, j)) }); i = j; continue;
      }
      if (/[A-Za-zА-Яа-яЁё_]/.test(c)) {
        let j = i;
        while (j < s.length && /[A-Za-zА-Яа-яЁё0-9_.$]/.test(s[j])) j++;
        const word = s.slice(i, j);
        if (KEYWORDS.has(word.toLowerCase())) tokens.push({ t: 'kw', v: word.toLowerCase() });
        else tokens.push({ t: 'id', v: word });
        i = j; continue;
      }
      const two = s.slice(i, i + 2);
      if (two === '<=' || two === '>=' || two === '<>' || two === '!=') { tokens.push({ t: 'op', v: two }); i += 2; continue; }
      if ('=<>'.includes(c)) { tokens.push({ t: 'op', v: c }); i++; continue; }
      if (c === '(') { tokens.push({ t: 'lp' }); i++; continue; }
      if (c === ')') { tokens.push({ t: 'rp' }); i++; continue; }
      if (c === ',') { tokens.push({ t: 'comma' }); i++; continue; }
      if (c === '*') { tokens.push({ t: 'star' }); i++; continue; }
      throw new Error('Непонятный символ: ' + c);
    }
    return tokens;
  }

  class P {
    constructor(tokens) { this.t = tokens; this.i = 0; }
    peek() { return this.t[this.i]; }
    next() { return this.t[this.i++]; }
    eof() { return this.i >= this.t.length; }
    expectKw(kw) {
      const t = this.next();
      if (!t || t.t !== 'kw' || t.v !== kw) throw new Error('Ожидалось "' + kw.toUpperCase() + '", найдено: ' + (t ? (t.v || t.t) : 'конец запроса'));
      return t;
    }
    expect(t) {
      const tok = this.next();
      if (!tok || tok.t !== t) throw new Error('Ожидался символ "' + t + '"');
      return tok;
    }
    maybeKw(kw) { const t = this.peek(); if (t && t.t === 'kw' && t.v === kw) { this.i++; return true; } return false; }
    isKw(kw) { const t = this.peek(); return !!(t && t.t === 'kw' && t.v === kw); }
  }

  function parseOr(p) {
    let left = parseAnd(p);
    while (p.isKw('or')) { p.next(); left = { k: 'or', a: left, b: parseAnd(p) }; }
    return left;
  }
  function parseAnd(p) {
    let left = parseCond(p);
    while (p.isKw('and')) { p.next(); left = { k: 'and', a: left, b: parseCond(p) }; }
    return left;
  }
  function parseCond(p) {
    if (p.peek() && p.peek().t === 'lp') { p.next(); const e = parseOr(p); p.expect('rp'); return e; }
    const left = parseOperand(p);
    if (p.isKw('in')) {
      p.next(); p.expect('lp');
      const list = [];
      if (p.peek() && p.peek().t !== 'rp') { list.push(parseOperand(p)); while (p.peek() && p.peek().t === 'comma') { p.next(); list.push(parseOperand(p)); } }
      p.expect('rp');
      return { k: 'in', a: left, list };
    }
    if (p.isKw('between')) { p.next(); const lo = parseOperand(p); p.expectKw('and'); const hi = parseOperand(p); return { k: 'between', a: left, lo, hi }; }
    if (p.isKw('like')) { p.next(); return { k: 'like', a: left, pat: parseOperand(p) }; }
    if (p.isKw('is')) { p.next(); const not = p.maybeKw('not'); p.expectKw('null'); return { k: 'isnull', a: left, not }; }
    const t = p.peek();
    if (t && t.t === 'op' && ['=', '<>', '!=', '<', '>', '<=', '>='].includes(t.v)) {
      p.next();
      return { k: 'cmp', op: t.v, a: left, b: parseOperand(p) };
    }
    throw new Error('Ожидался оператор сравнения, найдено: ' + (t ? (t.v || t.t) : 'конец запроса'));
  }
  function parseOperand(p) {
    const t = p.peek();
    if (!t) throw new Error('Ожидалось значение, найден конец запроса');
    if (t.t === 'num') { p.next(); return { k: 'lit', v: t.v }; }
    if (t.t === 'str') { p.next(); return { k: 'lit', v: t.v }; }
    if (t.t === 'id') {
      p.next();
      const lower = t.v.toLowerCase();
      if (['count', 'sum', 'avg', 'min', 'max'].includes(lower) && p.peek() && p.peek().t === 'lp') {
        p.next();
        let arg = null, distinct = false;
        if (p.peek() && p.peek().t === 'id' && p.peek().v.toLowerCase() === 'distinct') { distinct = true; p.next(); }
        if (p.peek() && p.peek().t === 'star') { arg = '*'; p.next(); }
        else arg = p.expect('id').v;
        p.expect('rp');
        return { k: 'agg', fn: lower, arg, distinct };
      }
      return { k: 'col', v: t.v };
    }
    throw new Error('Неожиданный токен: ' + (t.v || t.t));
  }

  function parse(sql) {
    const p = new P(tokenize(sql));
    if (p.eof()) throw new Error('Пустой запрос');
    p.expectKw('select');
    const cols = [];
    if (p.peek() && p.peek().t === 'star') { p.next(); cols.push({ k: 'star' }); }
    else {
      while (true) {
        const item = parseOperand(p);
        if (p.maybeKw('as')) { item.alias = p.expect('id').v; }
        cols.push(item);
        if (!(p.peek() && p.peek().t === 'comma')) break;
        p.next();
      }
    }
    if (!p.isKw('from')) throw new Error('Ожидалось FROM');
    p.next();
    const tables = [];
    function parseTableRef() {
      const t = p.expect('id');
      let alias = null;
      if (p.maybeKw('as')) alias = p.expect('id').v;
      else if (p.peek() && p.peek().t === 'id') alias = p.next().v;
      tables.push({ table: t.v, alias: alias || t.v });
    }
    parseTableRef();
    while (p.isKw('join') || p.isKw('inner') || p.isKw('left')) {
      let kind = 'inner';
      if (p.maybeKw('left')) kind = 'left';
      if (p.maybeKw('inner')) kind = 'inner';
      p.expectKw('join');
      parseTableRef();
      p.expectKw('on');
      tables[tables.length - 1].on = parseOr(p);
      tables[tables.length - 1].kind = kind;
    }
    const q = { cols, tables };
    if (p.isKw('where')) { p.next(); q.where = parseOr(p); }
    if (p.isKw('group')) { p.next(); p.expectKw('by'); q.groupBy = [p.expect('id').v]; while (p.peek() && p.peek().t === 'comma') { p.next(); q.groupBy.push(p.expect('id').v); } }
    if (p.isKw('having')) { p.next(); q.having = parseOr(p); }
    if (p.isKw('order')) {
      p.next(); p.expectKw('by'); q.orderBy = [];
      while (true) {
        const key = parseOperand(p);
        let dir = 'asc';
        if (p.isKw('asc')) p.next();
        else if (p.isKw('desc')) { p.next(); dir = 'desc'; }
        q.orderBy.push({ key, dir });
        if (!(p.peek() && p.peek().t === 'comma')) break;
        p.next();
      }
    }
    if (p.isKw('limit')) { p.next(); q.limit = Math.max(0, Math.floor(p.expect('num').v)); }
    if (!p.eof()) { const t = p.peek(); throw new Error('Неожиданный токен после конца запроса: ' + (t.v || t.t)); }
    return q;
  }

  // ---------- исполнение ----------
  function resolveCol(row, name) {
    if (row === null || row === undefined) return null;
    if (Object.prototype.hasOwnProperty.call(row, name)) return row[name];
    if (name.indexOf('.') !== -1) {
      const [alias, col] = name.split('.');
      if (row[alias] && typeof row[alias] === 'object' && Object.prototype.hasOwnProperty.call(row[alias], col)) {
        return row[alias][col];
      }
      throw new Error('Колонка не найдена: ' + name);
    }
    const keys = Object.keys(row).filter(k => k.endsWith('.' + name));
    if (keys.length === 1) return row[keys[0]];
    if (keys.length > 1) throw new Error('Неоднозначная колонка "' + name + '" — уточните: ' + keys.join(' или '));
    // обёртка одиночной таблицы: {users: {...}}
    const objKeys = Object.keys(row).filter(k => row[k] && typeof row[k] === 'object');
    if (objKeys.length === 1 && row[objKeys[0]] !== null && Object.prototype.hasOwnProperty.call(row[objKeys[0]], name)) {
      return row[objKeys[0]][name];
    }
    throw new Error('Колонка не найдена: ' + name);
  }

  function evalAgg(c, rows) {
    const vals = [];
    for (const r of rows) {
      let v = null;
      try { v = c.arg === '*' ? (r === null ? null : 1) : (r === null ? null : resolveCol(r, c.arg)); }
      catch (e) { if (rows.length === 0) throw e; v = null; }
      if (v !== null && v !== undefined) vals.push(v);
    }
    if (c.fn === 'count') {
      if (c.arg === '*') return rows.length;
      return c.distinct ? new Set(vals.map(String)).size : vals.length;
    }
    const nums = vals.filter(v => typeof v === 'number' || (typeof v === 'string' && v !== '' && !isNaN(Number(v)))).map(Number);
    if (nums.length === 0) return null;
    if (c.fn === 'sum') return round(nums.reduce((a, b) => a + b, 0));
    if (c.fn === 'avg') return round(nums.reduce((a, b) => a + b, 0) / nums.length);
    if (c.fn === 'min') return nums.length === vals.length ? Math.min(...nums) : minAny(vals);
    if (c.fn === 'max') return nums.length === vals.length ? Math.max(...nums) : maxAny(vals);
    throw new Error('Неизвестная функция: ' + c.fn);
  }
  function minAny(vals) { let m = vals[0]; for (const v of vals) if (cmpVals(v, m) < 0) m = v; return m; }
  function maxAny(vals) { let m = vals[0]; for (const v of vals) if (cmpVals(v, m) > 0) m = v; return m; }
  function round(n) { return Math.round(n * 1e6) / 1e6; }

  function cmpVals(a, b) {
    if (typeof a === 'number' && typeof b === 'number') return a - b;
    const aNum = typeof a === 'number' || (typeof a === 'string' && a !== '' && !isNaN(Number(a)));
    const bNum = typeof b === 'number' || (typeof b === 'string' && b !== '' && !isNaN(Number(b)));
    if (aNum && bNum) return Number(a) - Number(b);
    return String(a).localeCompare(String(b), 'ru');
  }
  function eqVals(a, b) {
    if (a === null || a === undefined || b === null || b === undefined) return false;
    if (typeof a === 'number' && typeof b === 'number') return a === b;
    const aNum = typeof a === 'number' || (typeof a === 'string' && a !== '' && !isNaN(Number(a)));
    const bNum = typeof b === 'number' || (typeof b === 'string' && b !== '' && !isNaN(Number(b)));
    if (aNum && bNum) return Number(a) === Number(b);
    return String(a) === String(b);
  }
  function likeMatch(value, pattern) {
    if (value === null || value === undefined) return false;
    let re = '^';
    for (const ch of String(pattern)) {
      if (ch === '%') re += '.*';
      else if (ch === '_') re += '.';
      else re += ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }
    re += '$';
    return new RegExp(re, 'i').test(String(value));
  }

  function evalExpr(node, row, group) {
    if (!node) return null;
    switch (node.k) {
      case 'and': return !!evalExpr(node.a, row, group) && !!evalExpr(node.b, row, group);
      case 'or': return !!evalExpr(node.a, row, group) || !!evalExpr(node.b, row, group);
      case 'cmp': {
        const va = valOf(node.a, row, group), vb = valOf(node.b, row, group);
        switch (node.op) {
          case '=': return eqVals(va, vb);
          case '<>': case '!=': return !eqVals(va, vb);
          case '<': return cmpVals(va, vb) < 0;
          case '>': return cmpVals(va, vb) > 0;
          case '<=': return cmpVals(va, vb) <= 0;
          case '>=': return cmpVals(va, vb) >= 0;
        }
        return false;
      }
      case 'in': {
        const va = valOf(node.a, row, group);
        return node.list.some(x => eqVals(va, valOf(x, row, group)));
      }
      case 'between': {
        const va = valOf(node.a, row, group);
        return cmpVals(va, valOf(node.lo, row, group)) >= 0 && cmpVals(va, valOf(node.hi, row, group)) <= 0;
      }
      case 'like': return likeMatch(valOf(node.a, row, group), valOf(node.pat, row, group));
      case 'isnull': { const va = valOf(node.a, row, group); return node.not ? (va !== null && va !== undefined) : (va === null || va === undefined); }
      default: return valOf(node, row, group);
    }
  }
  function valOf(node, row, group) {
    if (node.k === 'lit') return node.v;
    if (node.k === 'col') return resolveCol(row, node.v);
    if (node.k === 'agg') return evalAgg(node, group ? group.rows : [row]);
    return null;
  }

  function colLabel(c) {
    if (c.k === 'agg') return c.fn.toUpperCase() + '(' + (c.arg === '*' ? '*' : c.arg) + ')';
    return c.v;
  }

  function evaluate(q, data) {
    const tinfo = [];
    for (const t of q.tables) {
      const tab = data[t.table];
      if (!tab) throw new Error('Таблица не найдена: ' + t.table + '. Доступны: ' + Object.keys(data).join(', '));
      tinfo.push({ alias: t.alias, columns: tab.columns, rows: tab.rows, on: t.on, kind: t.kind || 'inner' });
    }
    let rows = tinfo[0].rows.map(r => ({ [tinfo[0].alias]: r }));
    for (let ti = 1; ti < tinfo.length; ti++) {
      const info = tinfo[ti];
      const next = [];
      for (const row of rows) {
        let matched = false;
        for (const r2 of info.rows) {
          const merged = Object.assign({}, row, { [info.alias]: r2 });
          if (info.on ? !!evalExpr(info.on, merged, null) : true) { next.push(merged); matched = true; }
        }
        if (!matched && info.kind === 'left') next.push(Object.assign({}, row, { [info.alias]: null }));
      }
      rows = next;
    }
    if (q.where) rows = rows.filter(r => !!evalExpr(q.where, r, null));

    const starKeys = tinfo.length === 1 ? tinfo[0].columns
      : tinfo.map(t => t.columns.map(c => t.alias + '.' + c)).reduce((a, b) => a.concat(b), []);
    const hasAgg = q.cols.some(c => c.k === 'agg');

    let groups = null;
    if (q.groupBy && q.groupBy.length) {
      groups = [];
      const map = new Map();
      for (const r of rows) {
        const vals = q.groupBy.map(g => resolveCol(r, g));
        const key = JSON.stringify(vals);
        let g = map.get(key);
        if (!g) { g = { rows: [] }; map.set(key, g); groups.push(g); }
        g.rows.push(r);
      }
    } else if (hasAgg) {
      groups = [{ rows }];
    }

    let out;
    if (groups) {
      out = groups.map(g => {
        const obj = {};
        for (const c of q.cols) {
          if (c.k === 'star') throw new Error('SELECT * нельзя использовать вместе с агрегатами или GROUP BY');
          const label = c.alias || colLabel(c);
          obj[label] = c.k === 'agg' ? evalAgg(c, g.rows) : (g.rows.length ? resolveCol(g.rows[0], c.v) : null);
        }
        return { row: obj, group: g };
      });
      if (q.having) out = out.filter(o => !!evalExpr(q.having, o.group.rows[0] || {}, o.group));
    } else {
      out = rows.map(r => {
        const obj = {};
        for (const c of q.cols) {
          if (c.k === 'star') { for (const k of starKeys) obj[k] = resolveCol(r, k); }
          else if (c.k === 'agg') obj[c.alias || colLabel(c)] = evalAgg(c, [r]);
          else obj[c.alias || c.v] = resolveCol(r, c.v);
        }
        return { row: obj, group: null };
      });
    }

    if (q.orderBy) {
      out.sort((a, b) => {
        for (const o of q.orderBy) {
          let va, vb;
          if (o.key.k === 'agg') { va = evalAgg(o.key, a.group ? a.group.rows : [a.row]); vb = evalAgg(o.key, b.group ? b.group.rows : [b.row]); }
          else { va = resolveCol(a.row, o.key.v); vb = resolveCol(b.row, o.key.v); }
          if (va === vb) continue;
          if (va === null || va === undefined) return o.dir === 'asc' ? -1 : 1;
          if (vb === null || vb === undefined) return o.dir === 'asc' ? 1 : -1;
          const cmp = cmpVals(va, vb);
          return o.dir === 'asc' ? cmp : -cmp;
        }
        return 0;
      });
    }
    let result = out.map(o => o.row);
    const total = result.length;
    if (q.limit !== undefined && q.limit !== null) result = result.slice(0, q.limit);
    const columns = result.length ? Object.keys(result[0])
      : (q.cols.length === 1 && q.cols[0].k === 'star' ? starKeys : q.cols.map(c => c.alias || colLabel(c)));
    return { columns, rows: result, total };
  }

  function run(sql, data) {
    if (!sql || !sql.trim()) throw new Error('Пустой запрос');
    const q = parse(sql);
    return evaluate(q, data);
  }

  return { run, tokenize };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = SQLEngine;
