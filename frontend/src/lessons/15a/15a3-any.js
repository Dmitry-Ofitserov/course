// Урок 15a3-any: Как найти A, при котором выражение истинно хотя бы при одном x?
/* eslint-disable */
import { BTN, H, NOTE, S, T, aSlider, at, boolTxt, cellsIg, chipRow, codeP, conBox, ctx, defSlide, drag, ease, fitTexts, glow, hd, ig, key, panel, py, range, renderBar, review, sbtn, setRole, stepper, swallow, tween, txt, wait } from '../engine';
import { boundPick, calc, codeIg, dnd, fixCode, lessonOf, logNote, ovw, progRun, rowsG, rowsPic, sliderQuiz, stripG } from '../kit15';

var LESSON = { key: '15a3-any', title: 'Как найти A, при котором выражение истинно хотя бы при одном x?', tags: ['Хотя бы при одном x'] };
var ARROW = '<path d="M89 46v16M82 55l7 8 7-8" fill="none" stroke="#141a2a" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>';
function pending(S, k) { return function () { return !!S[k].done; }; }
function mark(t) { return '<mark>' + t + '</mark>'; }
var X12 = range(1, 12);
function revealLines(p, texts, left, top, gap) {
  var els = texts.map(function (t, i) { return at(H('div', 'code1 abs', py(t), p), left, top + i * (gap || 50)); });
  return { els: els, reset: function () { els.forEach(function (e, i) { e.style.visibility = i ? 'hidden' : ''; }); },
    show: async function (c, ms) { for (var i = 1; i < els.length; i++) { await wait(c, ms || 700); els[i].style.visibility = ''; } } };
}
function table3(p, head, rowsD, cols) {
  var tab = at(H('div', 'wtab', head.map(function (h) { return '<div class="wh">' + h + '</div>'; }).join('') + rowsD.map(function (r, i) {
    return r.map(function (c) { return '<div class="wr" data-r="' + i + '">' + c + '</div>'; }).join(''); }).join(''), p), 20, 34);
  if (cols) tab.style.gridTemplateColumns = cols;
  return { el: tab, row: function (i) { return tab.querySelectorAll('[data-r="' + i + '"]'); },
    reset: function () { rowsD.forEach(function (r, i) { tab.querySelectorAll('[data-r="' + i + '"]').forEach(function (e) { e.classList.remove('in'); }); }); } };
}
function code(t) { return '<span class="code1">' + py(t) + '</span>'; }
// из соседних уроков
var FL = function (x, A) { return x > A && x < 10; };
var FL_SPEC = { names: ['Левая скобка', 'Правая скобка'], parts: [
  { b: [{ v: 'x' }, ' &gt; ', { v: 'A' }], f: function (e) { return e.x > e.A; } }, '∧', { b: [{ v: 'x' }, ' &lt; 10'], f: function (e) { return e.x < 10; } }],
  total: function (v) { return v[0] && v[1]; }, why: function (v, r) { return r ? 'Обе скобки истинны, выражение истинно. А нам нужна ложь.' : 'Хотя бы одна скобка ложна, выражение ложно. Это то, что нужно.'; } };

var ANY_SPEC = FL_SPEC;
var T6 = { pick: { A: 10, seen: {}, tried: {}, done: false }, vals: { v: [1, 1, 1, 1, 1], t1: false, done: false }, rev: 0 };
var IG6 = {
  one: ig(cellsIg(40, 'rrrrrgrrrrrr', 7, 12, 2, 24) + '<text x="89" y="96" text-anchor="middle" style="font-size:12px">одной зелёной хватит ✓</text>'),
  any: ig('<text x="89" y="30" text-anchor="middle" style="font-size:12px">False or False or True</text>' + ARROW.replace(/46/g, '50') + '<text x="89" y="90" text-anchor="middle" style="font-size:13px;fill:#2f5bd3">any(…) → True</text>'),
  code: ig(codeIg(['for A in …:', '  if any(…):']))
};
var TILES6 = [
  { title: 'Одной клетки хватит', text: 'A подходит, если в строке есть хоть одна зелёная клетка.', ig: IG6.one, go: 1 },
  { title: 'any()', text: 'any() - это or для многих значений.', ig: IG6.any, go: 3 },
  { title: 'Программа', text: 'Та же программа, только any вместо all.', ig: IG6.code, go: 5 }
];
function f1(s) { return ovw(s, 'Для какого наибольшего целого неотрицательного числа A выражение <span class="m">(x &gt; A) ∧ (x &lt; 10)</span> истинно ' + mark('хотя бы при одном натуральном x') + '?', TILES6); }
function anyPic(s) {
  return rowsPic(s, { xs: X12, ex: FL, spec: ANY_SPEC, A: T6.pick.A, isBad: function () { return false; }, rowOk: function (A) { return X12.some(function (x) { return FL(x, A); }); },
    probe: function () { return 9; }, badText: function (A) { return 'При A = ' + A + ' зелёных клеток нет: нет x, который больше ' + A + ' и меньше 10.'; } });
}
function f2(s) {
  hd(s, 'Хватит одного x', 'Раньше выражение должно было быть истинным при любом x. Здесь достаточно одного x.');
  var pic = anyPic(s), row = pic.row, sub = pic.sub;
  var btn = BTN(s, 'Проверить A = 5');
  var nt = NOTE(s, '', 'Правило', 'Хорошая строка - та, где есть хотя бы одна зелёная клетка.');
  return { btn: btn, play: async function (c) {
    row.setA(5); sub.setA(5); nt.set('', 'Правило', 'Хорошая строка - та, где есть хотя бы одна зелёная клетка.');
    for (var i = 0; i < X12.length; i++) {
      var x = X12[i], slow = i === 0 || x === 6;
      row.focusX(x);
      var v = await sub.run(c, s, { env: { A: 5, x: x }, src: { x: row.num[x], A: i === 0 ? row.lab : null }, slow: slow, known: i > 0 });
      if (slow) await glow(c, [sub.result(), row.cells[x]]);
      row.cell(x, v); await wait(c, slow ? 400 : 160);
    }
    row.focusX(null); row.done(true);
    nt.set('good', 'Вывод', 'При x = 6, 7, 8, 9 выражение истинно. Одного такого x уже достаточно, поэтому A = 5 подходит. Но вдруг подойдёт и большее A?');
  } };
}
function f3(s) {
  hd(s, 'Наибольшее A', 'Двигайте A ползунком: пока в строке есть хоть одна зелёная клетка, A подходит.');
  sliderQuiz(s, { st: T6.pick, min: 0, max: 12, kind: 'max', opts: [8, 9, 12], ok: 8,
    q: 'Поставьте ползунком наибольшее A, при котором в строке есть зелёная клетка, и нажмите «Это ответ».', right: 'При A = 8 остаётся x = 9: 9 &gt; 8 и 9 &lt; 10. При A = 9 такого x уже нет.',
    good: function (A) { return X12.some(function (x) { return FL(x, A); }); }, pic: anyPic });
  return {};
}
function f4(s) {
  hd(s, 'Как это проверить программой?', 'all() - это and для многих значений. Нам нужно «хотя бы одно True», то есть or.');
  var lp = key(panel(s, 32, 96, 680, 104, '', 'Строка для A = 8'), 'line');
  var row = rowsG(lp, { xs: X12, ex: FL, w: 672, x0: 120, cw: 44, h: 64 }).add(0, 8); row.full();
  var op = key(panel(s, 32, 224, 896, 160, '', 'Что получит функция'), 'out');
  at(H('div', 'txt2', 'значения:', op), 22, 34);
  var chips = chipRow(op, 126, 30, 44, 12);
  var qb = at(H('div', 'qbox appear', '???', op), 712, 18, 160, 54);
  var res = at(H('div', 'qres', '', op), 712, 84, 160);
  var btn = BTN(s, 'Показать', 736, 96, 192);
  var log = logNote(s, '', 'Идея', [32, 408, 896, 112]);
  var nt = { set: function (r, tb, h) { log.add(h, r, tb); } };
  return { btn: btn, play: async function (c) {
    chips.clear(); qb.className = 'qbox appear'; qb.textContent = '???'; res.innerHTML = '';
    log.clear('', 'Идея'); log.add('Выпишем значения для A = 8.');
    for (var i = 0; i < 12; i++) { chips.set(i, FL(X12[i], 8)); await wait(c, 90); }
    await wait(c, 500);
    nt.set('key', 'Идея', 'Почти все False, но при x = 9 есть True. Нужна функция, которая ответит True, если True есть хоть одно.');
    qb.classList.add('in'); await wait(c, 2200);
    for (var j = 0; j < 12; j++) {
      chips.look(j);
      var v = FL(X12[j], 8);
      await drag(c, s, chips.items[j], qb, v ? 'True' : 'False', 'flyv ' + (v ? 't' : 'f'), j < 2 || v ? 380 : 120);
      if (v) { for (var k = j + 1; k < 12; k++) chips.set(k, 'skip'); break; }
    }
    chips.look(-1); qb.classList.add('think'); await wait(c, 700);
    res.innerHTML = '<b class="tv xl t' + (c.instant ? '' : ' pop') + '">True</b>';
    await wait(c, 600);
    qb.textContent = 'any( )'; qb.classList.add('named');
    nt.set('good', 'Это any()', 'В Python она называется <b>any()</b> («хоть один»): True, если True есть хотя бы одно. Останавливается на первом True. Это or для целого набора.');
  } };
}
function f5(s) {
  hd(s, 'all() и any() на своих значениях', 'Нажимайте на значения, чтобы менять True и False. Справа сразу видно, что ответят all() и any(). Выполните оба задания.');
  var st = T6.vals;
  var p = key(panel(s, 32, 96, 560, 200, '', 'Набор значений'), 'calc');
  var row = at(H('div', 'vrow', '', p), 24, 50);
  var rp = key(panel(s, 616, 96, 312, 200, '', 'Ответы'), 'out');
  var rs = at(H('div', 'vres', '', rp), 20, 40); rs.style.right = '20px';
  var q = logNote(s, 'warn', 'Задания', [32, 320, 896, 200]);
  function draw() {
    row.innerHTML = st.v.map(function (v, i) { return '<button type="button" class="abit sm ' + (v ? 't' : 'f') + '" data-i="' + i + '"><b>' + (v ? 'True' : 'False') + '</b></button>'; }).join('');
    var all = st.v.every(Boolean), any = st.v.some(Boolean);
    rs.innerHTML = '<div><span class="code1">' + py('all(…)') + '</span> → ' + boolTxt(all) + '</div><div><span class="code1">' + py('any(…)') + '</span> → ' + boolTxt(any) + '</div>';
    row.querySelectorAll('button').forEach(function (b) { b.onclick = function () { st.v[+b.dataset.i] = st.v[+b.dataset.i] ? 0 : 1; check(); draw(); }; });
    var lines = [(st.t1 ? '✅ ' : '1. ') + 'Сделайте так, чтобы all() дал False, а any() дал True.'];
    if (st.t1) lines.push((st.done ? '✅ ' : '2. ') + 'Теперь сделайте так, чтобы и any() дал False.');
    if (st.done) lines.push('all() нужны все True: хватает одного False, чтобы он ответил False. any() нужен хоть один True: он отвечает False, только когда все значения False.');
    q.put(lines, st.done ? 'good' : 'warn', st.done ? 'Готово' : 'Задания');
  }
  function check() {
    var all = st.v.every(Boolean), any = st.v.some(Boolean);
    if (!st.t1 && !all && any) st.t1 = true;
    if (st.t1 && !any && !st.done) { st.done = true; renderBar(); }
  }
  draw();
  return {};
}
var PROG_ANY = ['for A in range(12, -1, -1):', '    if any(x > A and x < 10 for x in range(1, 13)):', '        print(A)', '        break'];
function f6(s) {
  return progRun(s, { title: 'Программа целиком', lead: 'Ищем наибольшее A: идём сверху вниз. Вместо all() стоит any().', lines: PROG_ANY, fresh: [1],
    As: range(0, 12).reverse(), pic: 'row', xs: X12, ex: FL, agg: 'any',
    cells: function (A) { return X12.map(function (x) { var v = FL(x, A); return { k: x, v: v, ok: v }; }); },
    editor: PROG_ANY.join('\n').replace('range(12, -1, -1):', 'range(1000, -1, -1):').replace('range(1, 13))', 'range(1, 10000))') + '\n',
    notes: ['any() останавливается на первом True: дальше смотреть незачем.', 'При A = 8 нашлось x = 9: печатаем 8 и выходим.', 'Ответ: <b>8</b> ✅'] });
}
function f7(s) {
  return defSlide(s, { title: 'Определение: any()', cards: [
    { name: 'any(набор)', head: 'any(набор)', rows: [['Принимает', 'Один набор значений: список или генератор.'], ['Возвращает', 'True или False.'], ['Что делает', 'Проверяет, есть ли в наборе хотя бы одно истинное значение. Останавливается на первом True. Аналог or для целого набора.']], ex: ['any([False, True, False])', 'True'] },
    { name: 'all() и any()', head: 'all - «все», any - «хоть один»', rows: [['all()', 'True, если истинны все значения. Аналог and.'], ['any()', 'True, если истинно хотя бы одно. Аналог or.'], ['В условии', '«при любом x» → all(), «хотя бы при одном x» → any().']], ex: ['all([False, True])', 'False'] }
  ] });
}
function f8(s) {
  return review(s, T6, [
    { q: '«Хотя бы при одном x» - какая строка хорошая?', opts: ['Вся зелёная', 'Есть хотя бы одна зелёная клетка', 'Вся красная'], ok: 1, why: { 0: 'Так было бы для «при любом x».', 2: 'Красные - это ложь.' },
      title: 'Одной клетки хватит', learned: 'A подходит, если хотя бы при одном x выражение истинно.', ig: IG6.one },
    { q: 'Чем any() отличается от all()?', opts: ['any() - True, если истинно хоть одно', 'any() быстрее', 'Ничем'], ok: 0, why: { 1: 'Дело не в скорости, а в смысле.', 2: 'all() требует, чтобы были истинны все.' },
      title: 'any()', learned: 'any() - это or для многих значений.', ig: IG6.any },
    { q: 'Что меняется в программе?', opts: ['all() на any()', 'Убираем break', 'Перебираем x сверху вниз'], ok: 0, why: { 1: 'break остаётся: ищем одно A.', 2: 'Порядок x не важен.' },
      title: 'Программа', learned: 'Та же программа, только any() вместо all().', ig: IG6.code }
  ]);
}
LESSON.state = T6;
LESSON.steps = [
  { name: 'Обзор', build: f1 }, { name: 'Одно x', build: f2 }, { name: 'Наибольшее A', build: f3, done: pending(T6, 'pick') },
  { name: 'any()', build: f4 }, { name: 'all и any', build: f5, done: pending(T6, 'vals') }, { name: 'Программа', build: f6 },
  { name: 'Определения', build: f7 }, { name: 'Итоги', build: f8, done: function () { return LESSON.fin; } }
];

export var lesson = lessonOf(LESSON);
