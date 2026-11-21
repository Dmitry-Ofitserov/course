// Общие части уроков задания 15 уровней 2–3: обзор, подстановка в любой шаблон, клетки x, сетка пар (x, y),
// полоска A, ползунок с вопросом, запуск программы. Вид и движения - как в уроках уровня 1 (task15a1.js).
/* eslint-disable */
import { BTN, H, NOTE, S, T, TV, aSlider, at, boolTxt, codeP, conBox, ctx, drag, editorBtn, esc, fitTexts, glow, go, hd, key, panel, py, range, renderBar, sbtn, setRole, swallow, title, txt, wait } from './engine';

/* ---------- урок: заголовок, ключ, условия; init() из начального состояния ---------- */
export function lessonsOf(list) {
  var out = {};
  list.forEach(function (l) { var snap = JSON.stringify(l.state); l.init = function () { return JSON.parse(snap); }; out[l.key] = l; });
  return out;
}

/* ---------- обзор: формулировка ЕГЭ с отмеченной частью и плитки того, что узнаем ---------- */
export function ovw(s, exam, tiles) {
  title(s, 'Обзор урока', true);
  var t = txt(key(panel(s, 32, 104, 896, 116, '', 'Задание ЕГЭ'), 'dano'), exam, 20); t.style.fontSize = '16px';
  var n = tiles.length, w = n === 2 ? 436 : 282, gap = n === 2 ? 24 : 25;
  tiles.forEach(function (it, i) {
    var b = key(at(H('button', 'tile w3', '<span class="tab">' + (i + 1) + '</span>' + it.ig + '<div class="tt">' + it.title + '</div><div class="td">' + it.text + '</div>', s), 32 + i * (w + gap), 248, w, 264), 'tile' + i);
    b.type = 'button'; b.title = 'Открыть шаг ' + (it.go + 1); b.onclick = function () { go(it.go); };
  });
  return {};
}

/* ---------- подстановка в любой шаблон ----------
   spec.parts: скобки {b: [токены], f(env) → bool} и между ними строки-операции ('∨', '→', 'or'…);
   токен: строка | {v: 'x'} | {c: [токены], f(env) → число} (вычисляемая часть).
   spec.total(vals) → bool; spec.py - запись Python (True/False, без лишних скобок); spec.w - ширина значений в знаках. */
function tokText(t) { return typeof t === 'string' ? t.replace(/&[a-z]+;/g, 'x') : t.v ? t.v : t.c.map(tokText).join(''); }
export function calc(p, left, top, spec) {
  var CH = 9.7 * (spec.size || 16) / 16;
  var B = spec.py ? boolTxt : TV, word = function (v) { return spec.py ? (v ? 'True' : 'False') : (v ? 'истина' : 'ложь'); };
  var vw = spec.w || 2, slotW = Math.max(30, vw * CH + 14);
  var cols = [76], h = '', col = 2, brackets = [], opCols = [];
  function item(r, c, html, cls, attr) { h += '<div class="it' + (cls ? ' ' + cls : '') + '" style="grid-row:' + r + ';grid-column:' + c + '"' + (attr || '') + '>' + html + '</div>'; }
  ['Шаблон', 'Подставили', 'Посчитали', 'Итог'].forEach(function (t, i) { item(i + 1, 1, t, 'lbl' + (i > 1 ? ' r' + (i + 1) : '')); });
  function pill(v) { return '<b class="pv ' + (v === 'A' ? 'a' : 'xv') + '" data-v="' + v + '">' + v + '</b>'; }
  function slot(v, sm) { return '<span class="ph ' + (v === 'A' ? 'sa' : 'sx') + (sm ? ' sm' : '') + '" data-s="' + v + '"></span>'; }
  var ci = 0;
  function tok(t) {
    var c = col++;
    if (typeof t === 'string') { for (var r = 1; r <= 3; r++) item(r, c, t, r === 3 ? 'r3' : ''); cols.push(Math.max(8, tokText(t).length * CH + 2)); return; }
    if (t.v) { item(1, c, pill(t.v)); item(2, c, slot(t.v)); item(3, c, '', 'r3 ' + (t.v === 'A' ? 'va' : 'vx'), ' data-c="' + t.v + '"'); cols.push(slotW + 4); return; }
    var id = 'k' + ci++, r1 = '', r2 = '', w1 = 0, w2 = 0;
    t.c.forEach(function (u) {
      if (typeof u === 'string') { r1 += u; r2 += u; var n = tokText(u).length * CH; w1 += n; w2 += n; }
      else { r1 += pill(u.v); r2 += slot(u.v, true); w1 += CH + 8; w2 += Math.max(26, vw * CH + 10); }
    });
    item(1, c, r1); item(2, c, r2); item(3, c, '', 'r3', ' data-c="' + id + '"');
    cols.push(Math.max(w1, w2, (spec.cw || 4) * CH) + 6);
    t.id = id;
  }
  spec.parts.forEach(function (part) {
    if (typeof part === 'string') { var oc = col++; opCols.push(oc); for (var r = 1; r <= 4; r++) item(r, oc, part, r > 2 ? 'r' + r : ''); cols.push(Math.max(18, tokText(part).length * CH + 8)); return; }
    var c0 = col, paren = !spec.py && part.paren !== false;
    if (paren) tok('(');
    part.b.forEach(tok);
    if (paren) tok(')');
    brackets.push({ c0: c0, c1: col, part: part });
  });
  var cRes = col; cols.push(74);
  brackets.forEach(function (b, i) { var span = b.c0 + ' / ' + b.c1; item(3, span, '', 'bk r3', ' data-bk="' + i + '"'); item(4, span, '', 'r4', ' data-ch="' + i + '"'); });
  item(4, cRes, '', 'r4 res', ' data-ch="res"');
  var e = at(H('div', 'sub2', h, p), left, top);
  e.style.gridTemplateColumns = cols.map(function (w) { return Math.round(w) + 'px'; }).join(' ');
  if (spec.size) e.style.fontSize = spec.size + 'px';
  var q = function (sel) { return e.querySelector(sel); }, qa = function (sel) { return Array.prototype.slice.call(e.querySelectorAll(sel)); };
  var vars = []; ['A', 'x', 'y', 'z'].forEach(function (v) { if (q('[data-v="' + v + '"]')) vars.push(v); });
  function put(v, val) { qa('[data-s="' + v + '"]').forEach(function (el) { el.textContent = val == null ? '' : val; el.classList.toggle('on', val != null); }); }
  function comps() { var r = []; spec.parts.forEach(function (pt) { if (typeof pt !== 'string') pt.b.forEach(function (t) { if (t && t.c) r.push(t); }); }); return r; }
  var api = { el: e, tpl: e, env: {} };
  api.clear = function () {
    vars.forEach(function (v) { if (v !== 'A') put(v, null); });
    e.classList.remove('s3', 's4');
    brackets.forEach(function (b, i) { q('[data-bk="' + i + '"]').className = 'it bk r3'; q('[data-ch="' + i + '"]').innerHTML = ''; });
    q('[data-ch="res"]').innerHTML = '';
  };
  api.setA = function (A) { api.env.A = A; put('A', A); };
  api.result = function () { return q('[data-ch="res"] .tv') || e; };
  api.slots = function (v) { return qa('[data-s="' + v + '"]'); };
  api.pills = function (v) { return qa('[data-v="' + v + '"]'); };
  api.value = function (env) { return spec.total(brackets.map(function (b) { return !!b.part.f(env); })); };
  api.run = async function (c, s, o) {
    var env = Object.assign({}, api.env, o.env), slow = o.slow && !c.instant, src = o.src || {};
    var step = slow && o.step ? o.step : function () { return Promise.resolve(); }, say = slow && o.say ? o.say : function () {};
    api.clear(); api.env = env;
    for (var i = 0; i < vars.length; i++) {
      var v = vars[i], el = src[v];
      if (v === 'A' && !(slow && el)) { put('A', env.A); continue; }
      if (slow && el) {
        if (v !== 'A' && i > 0) await step(c, 'Подставить ' + v);
        put(v, null); api.pills(v).forEach(function (x) { x.classList.add('hit'); });
        if (o.known) { put(v, env[v]); await glow(c, [el].concat(api.slots(v))); }
        else await drag(c, s, el, api.slots(v), String(env[v]), 'flyv', 550);
        api.pills(v).forEach(function (x) { x.classList.remove('hit'); });
        say(v === 'A' ? 'На место A в шаблоне встаёт число ' + env.A + '.' : v + ' = ' + env[v] + ' встаёт на ' + (api.slots(v).length > 1 ? 'все места, где в шаблоне стоит ' + v : 'своё место') + '.');
      }
      put(v, env[v]);
    }
    vars.forEach(function (v) { var cell = q('[data-c="' + v + '"]'); qa('[data-c="' + v + '"]').forEach(function (x) { x.textContent = env[v]; }); });
    var cs = comps();
    if (cs.length) {
      if (slow) {
        await step(c, 'Посчитать');
        cs.forEach(function (t) { q('[data-c="' + t.id + '"]').innerHTML = '<span class="wk">' + t.c.map(function (u) { return typeof u === 'string' ? u : env[u.v]; }).join('') + '</span>'; });
        e.classList.add('s3');
        await wait(c, 900);
      }
      cs.forEach(function (t) { var val = t.f(env); q('[data-c="' + t.id + '"]').innerHTML = slow ? '<span class="got">' + fmt(val) + '</span>' : fmt(val); });
      say('Считаем: ' + cs.map(function (t) { return t.c.map(function (u) { return typeof u === 'string' ? u : env[u.v]; }).join('') + ' = ' + fmt(t.f(env)); }).join(', ') + '.');
    }
    e.classList.add('s3');
    if (slow) await step(c, brackets.length > 1 ? 'Какая скобка истинна?' : 'Сравнить');
    e.classList.add('s4');
    var vals = [];
    for (var k = 0; k < brackets.length; k++) {
      var bv = !!brackets[k].part.f(env); vals.push(bv);
      q('[data-bk="' + k + '"]').className = 'it bk r3 ' + (bv ? 't' : 'f'); q('[data-ch="' + k + '"]').innerHTML = B(bv);
      if (slow) { q('[data-ch="' + k + '"]').firstChild.classList.add('pop'); await wait(c, 750); }
    }
    if (brackets.length > 1) say(vals.map(function (v, i) { return (spec.names ? spec.names[i] : (i + 1) + '-я скобка') + ': ' + word(v); }).join(', ') + '.');
    var r = spec.total(vals);
    if (slow) await step(c, 'Итог');
    q('[data-ch="res"]').innerHTML = '→ ' + B(r);
    if (slow) { q('[data-ch="res"] .tv').classList.add('pop'); await wait(c, 450); }
    say(spec.why ? spec.why(vals, r, env) : (r ? 'Всё выражение истинно.' : 'Всё выражение ложно.'));
    return r;
  };
  return api;
}
function fmt(v) { return typeof v === 'number' ? (v < 0 ? '−' + Math.abs(v) : String(v)) : String(v); }

/* ---------- строки клеток: одна строка на A, клетка на каждое x из xs ---------- */
export function rowsG(p, o) {
  var xs = o.xs, W = o.w || 880, X0 = o.x0 || 150, CW = o.cw || 48, CHh = o.ch || 30, RH = o.rh || 62, Y0 = o.y0 || 4;
  var Hh = o.h || (Y0 + (o.rows || 1) * RH);
  var svg = S('svg', { width: W, height: Hh, viewBox: '0 0 ' + W + ' ' + Hh, class: 'gr rows' }, p);
  svg.style.left = (o.left == null ? 6 : o.left) + 'px'; svg.style.top = (o.top || 22) + 'px';
  var lab = o.label || function (A) { return 'A = ' + A; };
  var rows = [];
  function add(i, A) {
    var y = Y0 + i * RH, g = S('g', {}, svg), r = { A: A, g: g, cells: {}, num: {}, upto: -1, y: y };
    r.ahl = S('rect', { y: y + CHh / 2 - 13, height: 26, rx: 6, class: 'ahl', opacity: 0 }, g);
    r.lab = T(g, 6, y + CHh / 2, '', { style: 'fill:#141a2a;font-size:' + (CW < 30 ? 14 : 16) + 'px' });
    r.xtag = T(g, X0 - 8, y + CHh + 11, (o.v || 'x') + ':', { 'text-anchor': 'end', class: 'xtag' });
    xs.forEach(function (v, k) {
      r.cells[v] = S('rect', { x: X0 + k * CW + 1.5, y: y, width: CW - 3, height: CHh, rx: 5, class: 'cl' }, g);
      r.num[v] = T(g, X0 + (k + 0.5) * CW, y + CHh + 11, v, { 'text-anchor': 'middle', style: CW < 30 ? 'font-size:10px' : '' });
      if (o.click) { r.cells[v].style.cursor = 'pointer'; r.cells[v].addEventListener('click', function () { o.click(v, r); }); }
    });
    r.fx = S('rect', { y: y - 2.5, width: CW, height: CHh + 5, rx: 7, class: 'fx', opacity: 0 }, g);
    r.st = T(g, X0 + xs.length * CW + 10, y + CHh / 2, '', { style: 'font-size:18px' });
    r.setA = function (a, keep) { r.A = a; r.lab.textContent = lab(a); if (!keep) r.upto = -1; r.paint(); r.done(null); };
    r.paint = function () { xs.forEach(function (v, k) { r.cells[v].setAttribute('class', 'cl' + (k <= r.upto ? (o.ex(v, r.A) ? ' t' : ' f') : '')); }); };
    r.full = function () { r.upto = xs.length - 1; r.paint(); };
    r.cell = function (v, st) { r.cells[v].setAttribute('class', 'cl' + (st === true ? ' t' : st === false ? ' f' : st ? ' ' + st : '')); };
    r.done = function (ok) { r.st.textContent = ok == null ? '' : ok ? '✓' : '✗'; r.st.style.fill = ok ? '#147b40' : '#e11d48'; };
    r.show = function (on) { g.setAttribute('opacity', on ? 1 : 0); };
    r.focusA = function (on) {
      if (on) { try { var b = r.lab.getBBox(); r.ahl.setAttribute('x', b.x - 6); r.ahl.setAttribute('width', b.width + 12); } catch (e) {} }
      r.ahl.setAttribute('opacity', on ? 1 : 0);
    };
    r.focusX = function (v) {
      xs.forEach(function (k) { r.num[k].classList.toggle('xon', k === v); });
      r.xtag.classList.toggle('xon', v != null);
      r.fx.setAttribute('opacity', v == null ? 0 : 1);
      if (v != null) r.fx.setAttribute('x', X0 + xs.indexOf(v) * CW);
    };
    r.setA(A);
    rows.push(r);
    return r;
  }
  return { svg: svg, add: add, rows: rows };
}

/* ---------- сетка пар: x вправо, y вверх; клетка - пара (x, y) ---------- */
export function grid2(p, o) {
  var xs = o.xs, ys = o.ys, CW = o.cw || 34, L = o.left == null ? 8 : o.left, Tp = o.top || 22, X0 = 44, Y0 = 26;
  var W = X0 + xs.length * CW + 34, Hh = Y0 + ys.length * CW + 40;
  var svg = S('svg', { width: W, height: Hh, viewBox: '0 0 ' + W + ' ' + Hh, class: 'gr rows' }, p);
  svg.style.left = L + 'px'; svg.style.top = Tp + 'px';
  var g = { svg: svg, cells: {}, xn: {}, yn: {}, A: null, w: W, h: Hh };
  var cx = function (x) { return X0 + xs.indexOf(x) * CW; }, cy = function (y) { return Y0 + (ys.length - 1 - ys.indexOf(y)) * CW; };
  g.lab = T(svg, X0, 12, '', { style: 'fill:#141a2a;font-size:15px' });
  xs.forEach(function (x) {
    g.xn[x] = T(svg, cx(x) + CW / 2, Y0 + ys.length * CW + 13, x, { 'text-anchor': 'middle', style: 'font-size:12px' });
    ys.forEach(function (y) {
      var r = S('rect', { x: cx(x) + 1.5, y: cy(y) + 1.5, width: CW - 3, height: CW - 3, rx: 5, class: 'cl' }, svg);
      g.cells[x + ',' + y] = r;
      if (o.click) { r.style.cursor = 'pointer'; r.addEventListener('click', function () { o.click(x, y); }); }
    });
  });
  ys.forEach(function (y) { g.yn[y] = T(svg, X0 - 8, cy(y) + CW / 2, y, { 'text-anchor': 'end', style: 'font-size:12px' }); });
  T(svg, X0 + xs.length * CW + 10, Y0 + ys.length * CW + 13, 'x', { style: 'font-size:17px;font-weight:700;fill:#1e3a8a' });
  T(svg, X0 - 26, Y0 - 8, 'y', { style: 'font-size:17px;font-weight:700;fill:#1e3a8a' });
  g.fx = S('rect', { width: CW + 4, height: CW + 4, rx: 7, class: 'fx', opacity: 0 }, svg);
  g.st = T(svg, X0 + xs.length * CW + 12, Y0 + 12, '', { style: 'font-size:20px' });
  g.order = []; xs.forEach(function (x) { ys.forEach(function (y) { g.order.push([x, y]); }); });
  g.cell = function (x, y, st) { g.cells[x + ',' + y].setAttribute('class', 'cl' + (st === true ? ' t' : st === false ? ' f' : st ? ' ' + st : '')); };
  g.setA = function (A) { g.A = A; g.lab.textContent = o.label ? o.label(A) : 'A = ' + A; g.clear(); };
  g.clear = function () { g.order.forEach(function (q) { g.cell(q[0], q[1], null); }); g.done(null); g.focus(null); };
  g.paint = function (A) { if (A != null) { g.A = A; g.lab.textContent = o.label ? o.label(A) : 'A = ' + A; } g.order.forEach(function (q) { g.cell(q[0], q[1], o.ex(q[0], q[1], g.A)); }); };
  g.done = function (ok) { g.st.textContent = ok == null ? '' : ok ? '✓' : '✗'; g.st.style.fill = ok ? '#147b40' : '#e11d48'; };
  g.focus = function (x, y) {
    xs.forEach(function (k) { g.xn[k].classList.toggle('xon', k === x); });
    ys.forEach(function (k) { g.yn[k].classList.toggle('xon', k === y); });
    g.fx.setAttribute('opacity', x == null ? 0 : 1);
    if (x != null) { g.fx.setAttribute('x', cx(x) - 2); g.fx.setAttribute('y', cy(y) - 2); }
  };
  g.at = function (x, y) { return g.cells[x + ',' + y]; };
  return g;
}

/* ---------- полоска «какие A уже проверили» ---------- */
export function stripG(p, left, top, W, As, o) {
  o = o || {};
  var X0 = o.x0 || 150, CW = o.cw || 32, sorted = As.slice().sort(function (a, b) { return a - b; });
  var svg = S('svg', { width: W, height: 46, viewBox: '0 0 ' + W + ' 46', class: 'gr rows' }, p); svg.style.left = left + 'px'; svg.style.top = top + 'px';
  T(svg, X0 - 8, 13, 'A:', { 'text-anchor': 'end', class: 'xtag' });
  var st = { cells: {}, nums: {} };
  sorted.forEach(function (a, k) {
    st.cells[a] = S('rect', { x: X0 + k * CW + 1, y: 1, width: CW - 2, height: 24, rx: 4, class: 'cl' }, svg);
    st.nums[a] = T(svg, X0 + (k + 0.5) * CW, 36, a, { 'text-anchor': 'middle', style: CW < 22 ? 'font-size:9.5px' : '' });
  });
  st.mark = function (a, ok) { if (st.cells[a]) st.cells[a].setAttribute('class', 'cl' + (ok === true ? ' t' : ok === false ? ' f' : ok ? ' ' + ok : '')); };
  st.cur = function (a) { sorted.forEach(function (k) { st.cells[k].classList.toggle('acur', k === a); st.nums[k].classList.toggle('aon', k === a); }); };
  st.reset = function () { sorted.forEach(function (k) { st.mark(k, null); }); st.cur(null); };
  return st;
}

/* ---------- ползунок A + картинка + вопрос «какое A?»: неверный ответ показывается на картинке ----------
   o: st {A, seen, tried, done}, min, max, good(A), kind 'min'|'max', opts, ok, pic(s) → {set(A), bad(A) → текст или ''},
   q, right, g (рамка вопроса), say(A) → текст «сейчас». */
export function sliderQuiz(s, o) {
  var st = o.st, qg = o.qg || [548, 96, 380, 190];
  var q = NOTE(s, 'warn', 'Вопрос', '', qg), body = q.t;
  var pic = o.pic(s);
  var holder = at(H('div', 'sl-holder', null, pic.host), pic.sx, pic.sy, pic.sw, 116);
  var sl = aSlider(holder, o.min, o.max, { get: function () { return st.A; }, set: function (a, u) { set(a, u); }, seen: st.seen, good: o.good });
  var live = H('div', 'dim slv', '', null);
  function set(a, user) { st.A = a; if (user) st.seen[a] = true; pic.set(a); sl.draw(); if (o.say) { live.innerHTML = o.say(a); fitTexts(s); } }
  body.innerHTML = '<b>' + o.q + '</b><div class="qts"></div><div class="fb"></div>';
  body.appendChild(live);
  var qs = body.querySelector('.qts'), fb = body.querySelector('.fb'), busy = false;
  o.opts.forEach(function (v) {
    var b = H('button', 'qt' + (st.tried[v] ? (v === o.ok ? ' yes' : ' no') : ''), String(v), qs); b.type = 'button';
    if (st.done) b.disabled = true;
    b.onclick = async function () {
      if (busy || st.done) return; busy = true; st.tried[v] = true;
      var c = ctx(false);
      try {
        set(v, false); st.seen[v] = true; sl.draw();
        qs.querySelectorAll('.qt').forEach(function (e) { e.disabled = true; });
        fb.innerHTML = 'Проверим…'; fitTexts(s);
        if (pic.check) await pic.check(c, v);
        qs.querySelectorAll('.qt').forEach(function (e) { e.disabled = !!st.done; });
        if (v === o.ok) {
          qs.querySelectorAll('.qt').forEach(function (e) { e.disabled = true; }); b.className = 'qt yes';
          fb.innerHTML = '<b>Верно!</b> ' + o.right; st.done = true; setRole(q.p, 'good', 'Верно'); live.innerHTML = ''; renderBar();
        } else {
          b.className = 'qt no';
          var better = o.good(v);
          fb.innerHTML = better ? 'A = ' + v + ' подходит, но есть ' + (o.kind === 'max' ? 'больше' : 'меньше') + '. Подвигайте ползунок.' : (pic.bad(v) || 'При A = ' + v + ' условие не выполняется.');
        }
      } catch (e) { swallow(e); }
      busy = false; fitTexts(s);
    };
  });
  if (st.done) { st.A = o.ok; fb.innerHTML = '<b>Верно!</b> ' + o.right; setRole(q.p, 'good', 'Верно'); }
  set(st.A, false);
  return { set: set, pic: pic };
}

/* ---------- программа целиком: перебор A, для каждого A - клетки; печать или счётчик ----------
   o: title, lead, lines, fresh, tab, notes[3], As (порядок перебора), cells(A) → [{k, v}], mode 'first'|'count',
   agg 'all'|'any', pic: 'row' {xs} | 'grid' {xs, ys}, ex, marks {a, test, act, brk}, editor. */
export function progRun(s, o) {
  hd(s, o.title, o.lead);
  var code = codeP(s, o.lines, o.fresh, [32, 96, 896]), B0 = code.bottom;
  var btn = key(sbtn(s, 32, B0 + 14, 200, 'Запустить'), 'btn');
  if (o.editor) editorBtn(s, 252, B0 + 20, 200, o.editor);
  var As = o.As, sorted = As.slice().sort(function (a, b) { return a - b; }), np, con, pp, strip, pic;
  if (o.pic === 'grid') {
    // сетке нужна высота: она справа во весь остаток, полоска A - рядом с ней, вывод - под пояснением
    np = key(panel(s, 32, B0 + 80, 440, 376 - B0, '', o.tab || 'Как читать'), 'note');
    con = conBox(s, [32, 470, 440, 50], 1);
    pp = key(panel(s, 496, B0 + 14, 432, 506 - B0, '', 'Что сейчас проверяем'), 'line');
    var gc = Math.min(24, Math.floor((506 - B0 - 22 - 70) / o.ys.length));
    pic = grid2(pp, { xs: o.xs, ys: o.ys, cw: gc, ex: o.ex, left: 6, top: 20 });
    var sx = pic.w + 10, scw = Math.min(22, Math.floor((432 - sx - 34) / sorted.length));
    strip = stripG(pp, sx, 40, 432 - sx - 4, As, { x0: 24, cw: scw });
  } else {
    np = key(panel(s, 32, B0 + 80, 440, 440 - B0, '', o.tab || 'Как читать'), 'note');
    con = conBox(s, [496, B0 + 14, 432, 80], 2);
    pp = key(panel(s, 496, B0 + 112, 432, 408 - B0, '', 'Что сейчас проверяем'), 'line');
    var cw = Math.min(24, Math.floor((424 - 80) / sorted.length));
    strip = stripG(pp, 4, 408 - B0 - 56, 424, As, { x0: 76, cw: cw });
    var xcw = Math.min(26, Math.floor((424 - 76 - 34) / o.xs.length));
    var row = rowsG(pp, { xs: o.xs, ex: o.ex, w: 424, x0: 76, cw: xcw, ch: 24, h: 52, left: 4, top: 22 }).add(0, As[0]);
    pic = { setA: function (A) { row.setA(A); }, cell: function (k, v) { row.cell(k, v); }, done: function (ok) { row.done(ok); }, focus: function () {} };
  }
  var body = txt(np, '', 20);
  var M = o.marks || { a: 1, test: 2, act: 3, brk: 4 };
  function say(i) { if (body.children.length > i || !o.notes[i]) return; body.insertAdjacentHTML('beforeend', '<div class="rv slin">' + o.notes[i] + '</div>'); fitTexts(s); }
  function keyOf(k) { return Array.isArray(k) ? k : [k]; }
  return { btn: btn, play: async function (c) {
    body.innerHTML = ''; con.clear(); strip.reset();
    var count = 0;
    if (o.mode === 'count') { code.cb.mark(M.k0 || 1); await wait(c, 500); }
    for (var i = 0; i < As.length; i++) {
      var a = As[i], slow = i < 2;
      code.cb.mark(M.a); strip.cur(a); pic.setA(a); await wait(c, slow ? 350 : 25);
      code.cb.mark(M.test);
      var list = o.cells(a), ok = o.agg === 'any' ? false : true, stopAt = -1;
      for (var j = 0; j < list.length; j++) {
        var it = list[j], kk = keyOf(it.k);
        if (stopAt >= 0) { pic.cell.apply(null, kk.concat(['sk'])); continue; }
        pic.cell.apply(null, kk.concat([it.v]));
        if (o.agg === "any" ? it.ok : !it.ok) { stopAt = j; ok = o.agg === 'any'; }
        await wait(c, slow ? 70 : 3);
      }
      pic.done(ok); strip.mark(a, ok);
      if (i === 0) say(0);
      await wait(c, slow ? 450 : 30);
      if (ok && o.mode === 'count') { code.cb.mark(M.act); count++; con.print('A = ' + a + ' подходит, k = ' + count); await wait(c, 450); }
      if (ok && o.mode !== 'count') { code.cb.mark(M.act); con.print(a + '   ✅'); await wait(c, 650); code.cb.mark(M.brk); say(1); await wait(c, 650); break; }
    }
    if (o.mode === 'count') { code.cb.mark(M.out); con.print('k = ' + count + '   ✅'); say(1); await wait(c, 500); }
    code.cb.mark(null); strip.cur(null); say(2);
  } };
}

/* ---------- маленькие картинки для плиток (178×138) ---------- */
export function gridIg(cols, rows, fill) {
  var r = '', w = 16;
  for (var y = 0; y < rows; y++) for (var x = 0; x < cols; x++) { var f = fill(x, rows - 1 - y); r += '<rect class="' + (f === true ? 'g' : f === false ? 'r' : 'n') + '" x="' + (40 + x * (w + 2)) + '" y="' + (8 + y * (w + 2)) + '" width="' + w + '" height="' + w + '" rx="3"/>'; }
  return r;
}
export function codeIg(lines, y0) {
  return lines.map(function (l, i) { return '<text x="10" y="' + ((y0 || 26) + i * 22) + '" style="font:600 12px JetBrains Mono,monospace;fill:#141a2a">' + esc(l) + '</text>'; }).join('');
}

/* ---------- картинка «строка клеток + подстановка одного x» для ползунка (как в уроке 2 уровня 1) ----------
   o: xs, ex(x, A), spec (шаблон для calc), A, probe(A) - какое x проверять, когда красных нет, cw, ltab */
export function rowsPic(s, o) {
  var cp = key(panel(s, 32, 96, o.cpw || 500, 190, '', 'Проверим одно x'), 'calc');
  var sub = calc(cp, 12, 30, o.spec);
  var lp = key(panel(s, 32, 308, 896, 212, '', o.ltab || 'Какие x подходят'), 'line');
  var sel = null, cur = o.A;
  var row = rowsG(lp, { xs: o.xs, ex: o.ex, y0: 14, h: 66, cw: o.cw, click: function (x) { sel = x; api.set(cur); } }).add(0, o.A);
  function bads(A) { return o.xs.filter(function (x) { return o.isBad ? o.isBad(x, A) : !o.ex(x, A); }); }
  function rowOk(A) { return o.rowOk ? o.rowOk(A) : !bads(A).length; }
  function pick(A) { var b = bads(A); return sel != null ? sel : b.length && !o.rowOk ? b[0] : o.probe(A); }
  var api = {
    host: lp, sx: 140, sy: 80, sw: 620, row: row, sub: sub, bads: bads,
    set: function (A) {
      if (A !== cur) sel = null;
      cur = A; row.setA(A, true); row.full(); row.done(rowOk(A)); sub.setA(A);
      var x = pick(A); row.focusX(x);
      sub.run(ctx(true), s, { env: { A: A, x: x } }).catch(swallow);
    },
    bad: function (A) { if (o.badText) return o.badText(A, bads(A)); var b = bads(A); return b.length ? 'При A = ' + A + ' выражение ложно, когда x = ' + b.join(', ') + '. Слева подробно проверено x = ' + b[0] + '.' : ''; },
    check: async function (c, A) {
      sel = null; var x = pick(A); row.focusX(x);
      await sub.run(c, s, { env: { A: A, x: x }, src: { x: row.num[x], A: row.lab }, slow: true, known: true });
      await glow(c, [sub.result(), row.cells[x]]);
    }
  };
  return api;
}
