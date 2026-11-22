// Урок 15a2-seg: Как записать в Python, что x лежит на отрезке B?
/* eslint-disable */
import { BTN, H, NOTE, S, T, at, boolTxt, cellsIg, codeP, conBox, ctx, defSlide, drag, ease, fitTexts, glow, guessSlide, hd, ig, key, panel, py, range, renderBar, review, sbtn, setRole, stepper, swallow, tween, txt, wait } from '../engine';
import { boundPick, calc, codeIg, dnd, fixCode, grid2, gridIg, lessonOf, logNote, ovw, progRun, rowsG, rowsPic, sliderQuiz, stripG } from '../kit15';

var LESSON = { key: '15a2-seg', title: 'Как записать в Python, что x лежит на отрезке B?', tags: ['Отрезок B (x ∈ B)'] };
var ARROW = '<path d="M89 46v16M82 55l7 8 7-8" fill="none" stroke="#141a2a" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>';
function pending(S, k) { return function () { return !!S[k].done; }; }
function mark(t) { return '<mark>' + t + '</mark>'; }
// из соседних уроков
var X12 = range(1, 12);

var INB = function (x) { return x >= 5 && x <= 9; };
var SEG = function (x, A) { return !INB(x) || x + A > 12; };
var SEG_SPEC = { size: 15, names: ['Левая часть', 'Правая часть'], parts: [
  { b: [{ v: 'x' }, ' ∈ B'], f: function (e) { return INB(e.x); } }, '→',
  { b: [{ c: [{ v: 'x' }, ' + ', { v: 'A' }], f: function (e) { return e.x + e.A; } }, ' &gt; 12'], f: function (e) { return e.x + e.A > 12; } }], total: function (v) { return !v[0] || v[1]; },
  why: function (v, r) { return v[0] ? (r ? 'x лежит в B, и правая часть истинна: импликация истинна.' : 'x лежит в B, а правая часть ложна: импликация ложна.') : 'x не лежит в B, поэтому импликация истинна.'; } };
var CHAIN_SPEC = { py: true, names: ['5 <= x', 'x <= 9'], parts: [
  { b: ['5 &lt;= ', { v: 'x' }], f: function (e) { return 5 <= e.x; } }, 'and', { b: [{ v: 'x' }, ' &lt;= 9'], f: function (e) { return e.x <= 9; } }], total: function (v) { return v[0] && v[1]; },
  why: function (v, r) { return r ? 'Оба сравнения верны: x лежит в B.' : 'Одно из сравнений неверно: x не лежит в B.'; } };
var S4 = { pick: { A: 5, seen: {}, tried: {}, done: false }, build: { at: {}, done: false }, rev: 0 };
var IG4 = {
  seg: ig(cellsIg(50, 'nnnnggggnnn', 12, 13, 2, 22) + '<path d="M72 40v-8h73v8" fill="none" stroke="#2f5bd3" stroke-width="2.5"/><text x="108" y="22" text-anchor="middle" style="font-size:12px;fill:#2f5bd3">B = [5; 9]</text>'),
  py: ig('<text x="89" y="34" text-anchor="middle" style="font-size:13px">x ∈ [5; 9]</text>' + ARROW.replace(/46/g, '50') + '<text x="89" y="88" text-anchor="middle" style="font-size:13px;fill:#2f5bd3">5 &lt;= x &lt;= 9</text>'),
  pick: ig(cellsIg(40, 'gggggggggggg', 18, 11, 2, 22) + '<text x="89" y="96" text-anchor="middle" style="font-size:12px">наименьшее A = 8</text>')
};
var TILES4 = [
  { title: 'x ∈ B', text: 'x лежит на отрезке B, концы входят.', ig: IG4.seg, go: 1 },
  { title: 'В Python', text: '5 &lt;= x &lt;= 9 - двойное сравнение.', ig: IG4.py, go: 2 },
  { title: 'Подбираем A', text: 'Ползунок и программа, как раньше.', ig: IG4.pick, go: 4 }
];
function d1(s) {
  return ovw(s, mark('На числовой прямой дан отрезок B = [5; 9].') + ' Для какого наименьшего натурального числа A формула <span class="m">(x ∈ B) → (x + A &gt; 12)</span> истинна при любом натуральном x?', TILES4);
}
function d2(s) {
  hd(s, 'Что значит x ∈ B?', 'x ∈ B читается «x принадлежит B»: x лежит на отрезке от 5 до 9. Квадратные скобки значат, что концы 5 и 9 тоже входят.');
  var p = key(panel(s, 32, 96, 896, 190, '', 'B = [5; 9]'), 'calc');
  var row = rowsG(p, { xs: X12, ex: function (x) { return INB(x); }, cw: 56, y0: 40, h: 110, label: function () { return 'x ∈ B'; } }).add(0, 0);
  var br = S('path', { d: 'M' + (150 + 4 * 56 + 4) + ' 30v-12h' + (5 * 56 - 8) + 'v12', fill: 'none', stroke: '#2f5bd3', 'stroke-width': 3, opacity: 0 }, row.g);
  var bt = T(row.g, 150 + 4 * 56 + 5 * 28, 8, 'B = [5; 9]', { 'text-anchor': 'middle', style: 'font-size:14px;fill:#2f5bd3', opacity: 0 });
  var btn = key(sbtn(s, 32, 310, 220, 'Проверить x'), 'btn');
  var log = logNote(s, '', 'Читаем', [276, 310, 652, 210]);
  function start() { row.setA(0); br.setAttribute('opacity', 0); bt.setAttribute('opacity', 0); log.clear('', 'Читаем'); log.add('Проверим каждое x: лежит ли оно на отрезке.'); }
  start();
  return { btn: btn, play: async function (c) {
    start();
    br.setAttribute('opacity', 1); bt.setAttribute('opacity', 1); await wait(c, 700);
    for (var i = 0; i < X12.length; i++) {
      var x = X12[i]; row.focusX(x); row.cell(x, INB(x));
      if (x === 5) log.add('x = 5 - левый конец отрезка. Скобка квадратная, поэтому 5 входит в B.');
      if (x === 9) log.add('x = 9 - правый конец, он тоже входит.');
      await wait(c, x === 5 || x === 9 ? 1800 : 320);
    }
    row.focusX(null);
    log.add('x ∈ B истинно при x = 5, 6, 7, 8, 9 - вместе с концами. При остальных x ложно.', 'good', 'Вывод');
  } };
}
function d3(s) {
  hd(s, 'x ∈ B в Python', 'x ∈ [5; 9] значит 5 ≤ x и x ≤ 9. В Python это можно записать одним двойным сравнением.');
  var p = key(panel(s, 32, 96, 896, 130, '', 'Переводим'), 'code');
  at(H('div', 'code1 big', py('5 <= x <= 9') + '<span style="color:#9aa3b5">   то же, что   </span>' + py('5 <= x and x <= 9'), p), 14, 26);
  at(H('div', 'txt2', '¬(x ∈ B) пишем так: <span class="m">not (5 &lt;= x &lt;= 9)</span>', p), 18, 92);
  var cp = key(panel(s, 32, 250, 600, 190, '', 'Проверим x = 7 и x = 10'), 'calc'), sub = calc(cp, 12, 30, CHAIN_SPEC);
  var btn = key(sbtn(s, 656, 250, 272, 'Проверить'), 'btn');
  var log = logNote(s, '', 'Что получится', [656, 320, 272, 200]);
  function start() { sub.clear(); log.clear('', 'Что получится'); log.add('x лежит в B, только если верны оба сравнения.'); }
  start();
  return { btn: btn, play: async function (c) {
    start();
    await sub.run(c, s, { env: { x: 7 }, src: { x: p }, slow: true });
    log.add('x = 7: 5 &lt;= 7 и 7 &lt;= 9 - оба верны, 7 лежит в B.'); await wait(c, 1500);
    await sub.run(c, s, { env: { x: 10 }, src: { x: p }, slow: true, known: true });
    log.add('x = 10: 5 &lt;= 10 верно, но 10 &lt;= 9 неверно. 10 не лежит в B.');
  } };
}
function d4(s) {
  hd(s, 'Запишите отрезок сами', 'Соберите из фишек запись «x лежит на отрезке B = [5; 9]». Нижняя строка сразу покажет, какие x подходят под вашу запись.');
  var st = S4.build;
  var wp = key(panel(s, 32, 96, 560, 96, '', 'Ваша запись'), 'code');
  var line = at(H('div', 'code1 big wline', '<span data-s="a"></span> <span data-s="o1"></span> ' + py('x') + ' <span data-s="o2"></span> <span data-s="b"></span>', wp), 18, 26);
  key(panel(s, 616, 96, 312, 96, '', 'Фишки'), 'parts');
  var lp = key(panel(s, 32, 216, 896, 170, '', 'Какие x подходят'), 'line');
  var rows = rowsG(lp, { xs: X12, ex: function (x) { return INB(x); }, cw: 56, rows: 2, rh: 70, y0: 10, h: 140, label: function (A) { return A ? 'запись' : 'x ∈ B'; } });
  var rb = rows.add(0, 0), rw = rows.add(1, 1); rb.full();
  var log = logNote(s, '', 'Проверка', [32, 410, 896, 110]);
  var OPS = { lt: '<', le: '<=' };
  function val(id) { return id === 'n5' ? 5 : id === 'n9' ? 9 : OPS[id.slice(0, 2)]; }
  dnd(s, { st: st, free: true, chips: [
      { id: 'n9', html: py('9'), x: 636, y: 136 }, { id: 'lt1', html: py('<'), x: 680, y: 136 }, { id: 'le1', html: py('<='), x: 724, y: 136 },
      { id: 'n5', html: py('5'), x: 782, y: 136 }, { id: 'le2', html: py('<='), x: 826, y: 136 }, { id: 'lt2', html: py('<'), x: 884, y: 136 }],
    slots: ['a', 'o1', 'o2', 'b'].map(function (k) { return { id: k, el: line.querySelector('[data-s="' + k + '"]') }; }),
    fits: function (slot, chip) { var num = chip[0] === 'n'; return (slot === 'a' || slot === 'b') === num ? true : num ? 'Сюда ставим знак сравнения.' : 'Сюда ставим число - конец отрезка.'; },
    say: function (h) { log.clear('bad', 'Не туда'); log.add(h); },
    change: function (a) {
      var by = {}; Object.keys(a).forEach(function (c) { by[a[c]] = val(c); });
      if (!(by.a && by.o1 && by.o2 && by.b)) { rw.setA(1); rw.done(null); log.put('Заполните все четыре гнезда: число, знак, x, знак, число.', '', 'Проверка'); return false; }
      var f = function (x) { var l = by.o1 === '<' ? by.a < x : by.a <= x, r = by.o2 === '<' ? x < by.b : x <= by.b; return l && r; };
      var same = X12.every(function (x) { return f(x) === INB(x); });
      X12.forEach(function (x) { rw.cell(x, f(x)); }); rw.done(same);
      log.clear(same ? 'good' : 'bad', same ? 'Верно' : 'Пока не то');
      if (same) { log.add('Верно: 5 &lt;= x &lt;= 9. Строки совпали: x от 5 до 9 вместе с концами ✅'); return true; }
      if (by.a > by.b) log.add('Сейчас записано ' + by.a + ' ' + by.o1 + ' x ' + by.o2 + ' ' + by.b + ': таких x нет совсем. Меньший конец пишем слева.');
      else log.add('Со знаком &lt; конец не входит: ' + (by.o1 === '<' ? 'x = 5' : 'x = 9') + ' не подходит под запись, а в B он есть. Нужен знак, при котором конец входит.');
      return false;
    } });
  return {};
}
function d5(s) {
  hd(s, 'Наименьшее A', 'Двигайте A ползунком. Важны только x из B: для остальных левая часть ложна, и импликация истинна.');
  sliderQuiz(s, { st: S4.pick, min: 1, max: 12, kind: 'min', opts: [7, 8, 9], ok: 8,
    q: 'Поставьте ползунком наименьшее A, при котором красных клеток нет, и нажмите «Это ответ».', right: 'Самое трудное x в B - это 5: нужно 5 + A &gt; 12, то есть A &gt; 7. Наименьшее A = 8.',
    good: function (A) { return X12.every(function (x) { return SEG(x, A); }); },
    pic: function (s) { return rowsPic(s, { xs: X12, ex: SEG, spec: SEG_SPEC, A: S4.pick.A, probe: function () { return 5; } }); } });
  return {};
}
var PROG_SEG = ['for A in range(1, 13):', '    if all((5 <= x <= 9) <= (x + A > 12) for x in range(1, 13)):', '        print(A)', '        break'];
function d6(s) {
  return progRun(s, { title: 'Программа целиком', lead: 'Импликацию пишем через &lt;=. Двойное сравнение 5 &lt;= x &lt;= 9 обязательно берём в скобки, и правую часть тоже.', lines: PROG_SEG, fresh: [1],
    As: range(1, 12), pic: 'row', xs: X12, ex: SEG, agg: 'all',
    cells: function (A) { return X12.map(function (x) { var v = SEG(x, A); return { k: x, v: v, ok: v }; }); },
    editor: PROG_SEG.join('\n').replace('range(1, 13):', 'range(1, 1000):').replace('range(1, 13))', 'range(1, 10000))') + '\n',
    notes: ['Без скобок Python прочитал бы 5 &lt;= x &lt;= 9 &lt;= x + A &gt; 12 как одну длинную цепочку сравнений, и порядок действий сломался бы. Поэтому каждую часть импликации всегда берём в скобки.', 'При A = 8 все x дают True: печатаем 8 и выходим.', 'Ответ: <b>8</b> ✅'] });
}
function d7(s) {
  return review(s, S4, [
    { q: 'B = [5; 9]. Лежит ли x = 9 в B?', opts: ['Да, концы входят', 'Нет, 9 - это граница', 'Только если x целое'], ok: 0, why: { 1: 'Квадратные скобки значат, что концы входят.', 2: 'Целое или нет, 9 лежит на отрезке.' },
      title: 'x ∈ B', learned: 'x ∈ [5; 9] - это 5 ≤ x ≤ 9, концы входят.', ig: IG4.seg },
    { q: 'Как записать x ∈ [5; 9] в Python?', opts: ['5 <= x <= 9', '5 < x < 9', 'x in [5, 9]'], ok: 0, why: { 1: 'Строгие знаки выкинут концы 5 и 9.', 2: 'Это список из двух чисел: подойдут только 5 и 9.' },
      title: 'В Python', learned: '5 &lt;= x &lt;= 9, в формуле - в скобках.', ig: IG4.py },
    { q: 'Какие x важны для (x ∈ B) → …?', opts: ['Все x', 'Только x из B', 'Только x вне B'], ok: 1, why: { 0: 'Для x вне B левая часть ложна, и импликация истинна сама.', 2: 'Наоборот: вне B импликация всегда истинна.' },
      title: 'Подбираем A', learned: 'Проверять нужно x из B: остальные всегда дают истину.', ig: IG4.pick }
  ]);
}
LESSON.state = S4;
LESSON.steps = [
  { name: 'Обзор', build: d1 },
  { name: 'x ∈ B', build: d2 },
  { name: 'В Python', build: d3 },
  { name: 'Запишите сами', build: d4, done: pending(S4, 'build') },
  { name: 'Наименьшее A', build: d5, done: pending(S4, 'pick') },
  { name: 'Программа', build: d6 },
  { name: 'Итоги', build: d7, done: function () { return LESSON.fin; } }
];

export var lesson = lessonOf(LESSON);
