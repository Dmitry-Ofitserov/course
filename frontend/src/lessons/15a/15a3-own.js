// Урок 15a3-own: Как перевести в Python функции из условия: МАКС, МИН и mod?
/* eslint-disable */
import { BTN, H, NOTE, S, T, aSlider, at, boolTxt, cellsIg, chipRow, codeP, conBox, ctx, defSlide, drag, ease, fitTexts, glow, hd, ig, key, panel, py, range, renderBar, review, sbtn, setRole, stepper, swallow, tween, txt, wait } from '../engine';
import { boundPick, calc, codeIg, dnd, fixCode, lessonOf, logNote, ovw, progRun, rowsG, rowsPic, sliderQuiz, stripG } from '../kit15';

var LESSON = { key: '15a3-own', title: 'Как перевести в Python функции из условия: МАКС, МИН и mod?', tags: ['Своя функция'] };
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
function b4(s) {
  hd(s, 'Как это проверить программой?', 'all() отвечает True, когда все значения True. А у нас все значения должны быть False. Перевернём каждое через not.');
  var lp = key(panel(s, 32, 96, 896, 110, '', 'Строка для A = 9'), 'line');
  var row = rowsG(lp, { xs: X12, ex: FL, w: 880, x0: 120, cw: 56, h: 70 }).add(0, 9); row.full();
  var op = key(panel(s, 32, 226, 896, 190, '', 'Что получит all()'), 'out');
  at(H('div', 'txt2', 'значения:', op), 22, 34); at(H('div', 'txt2', 'после not:', op), 22, 108);
  var c1 = chipRow(op, 126, 30, 56, 12), c2 = chipRow(op, 126, 104, 56, 12);
  var btn = key(sbtn(s, 32, 438, 220, 'Показать'), 'btn');
  var log = logNote(s, '', 'Идея', [276, 438, 652, 82]);
  function start() { c1.clear(); c2.clear(); log.clear('', 'Идея'); }
  start();
  return { btn: btn, play: async function (c) {
    start();
    for (var i = 0; i < 12; i++) { var v = FL(X12[i], 9); if (i < 2) await drag(c, s, row.cells[X12[i]], c1.items[i], 'False', 'flyv f', 400); c1.set(i, v); await wait(c, 60); }
    log.add('Все значения False, и это хорошо. Но all() вернул бы False. Перевернём каждое значение через not.');
    await wait(c, 2500);
    for (var j = 0; j < 12; j++) { if (j < 2) await drag(c, s, c1.items[j], c2.items[j], 'True', 'flyv t', 400); c2.set(j, !FL(X12[j], 9)); await wait(c, 60); }
    log.add('Теперь все True, и all(not …) вернёт ' + boolTxt(true) + ': выражение ложно при любом x.', 'good');
  } };
}

var OWN = function (x, A) { return !(Math.max(x, 4) < 8) || x < A; };
var OWN_SPEC = { size: 14, names: ['Левая часть', 'Правая часть'], parts: [
  { b: [{ c: ['МАКС(', { v: 'x' }, ', 4)'], f: function (e) { return Math.max(e.x, 4); } }, ' &lt; 8'], f: function (e) { return Math.max(e.x, 4) < 8; } }, '→',
  { b: [{ v: 'x' }, ' &lt; ', { v: 'A' }], f: function (e) { return e.x < e.A; } }], total: function (v) { return !v[0] || v[1]; },
  why: function (v, r) { return v[0] ? (r ? 'Обе части истинны: импликация истинна.' : 'Левая часть истинна, а правая ложна: импликация ложна.') : 'Левая часть ложна, поэтому импликация истинна.'; } };
var T3 = { pick: { A: 5, seen: {}, tried: {}, done: false }, map: { at: {}, done: false }, mx: { x: 1, seen: {}, done: false }, rev: 0 };
var IG3 = {
  mm: ig('<text x="89" y="30" text-anchor="middle" style="font-size:13px">МАКС(3, 7) = 7</text><text x="89" y="62" text-anchor="middle" style="font-size:13px">МИН(3, 7) = 3</text><text x="89" y="100" text-anchor="middle" style="font-size:12px;fill:#2f5bd3">max(3, 7), min(3, 7)</text>'),
  mod: ig('<text x="89" y="40" text-anchor="middle" style="font-size:13px">mod(17, 5) = 2</text>' + ARROW.replace(/46/g, '54') + '<text x="89" y="96" text-anchor="middle" style="font-size:13px;fill:#2f5bd3">17 % 5</text>'),
  pick: ig(cellsIg(40, 'ggggggggggggg'.slice(0, 12), 7, 12, 2, 24) + '<text x="89" y="96" text-anchor="middle" style="font-size:12px">наименьшее A = 8</text>')
};
var TILES3 = [
  { title: 'МИН и МАКС', text: 'В Python это min() и max().', ig: IG3.mm, go: 1 },
  { title: 'Остаток', text: 'mod(m, n) - это m % n.', ig: IG3.mod, go: 1 },
  { title: 'Подбираем A', text: 'Дальше всё как обычно.', ig: IG3.pick, go: 3 }
];
function c1(s) { return ovw(s, mark('Обозначим через МАКС(a, b) наибольшее из чисел a и b.') + ' Для какого наименьшего натурального числа A выражение <span class="m">(МАКС(x, 4) &lt; 8) → (x &lt; A)</span> тождественно истинно при любом натуральном x?', TILES3); }
function c2(s) {
  hd(s, 'Функции из условия в Python', 'Иногда условие вводит свою функцию. Для самых частых в Python уже есть готовые. Перетащите каждую запись Python к её функции.');
  var st = T3.map;
  var p = key(panel(s, 32, 96, 896, 250, '', 'Переводим'), 'calc');
  var t = table3(p, ['В условии', 'Что значит', 'В Python'], [
    ['<b class="m">МАКС(a, b)</b>', 'наибольшее из a и b', '<span data-s="max"></span>'],
    ['<b class="m">МИН(a, b)</b>', 'наименьшее из a и b', '<span data-s="min"></span>'],
    ['<b class="m">mod(m, n)</b>', 'остаток от деления m на n', '<span data-s="mod"></span>']], '200px 280px 1fr');
  [0, 1, 2].forEach(function (i) { t.row(i).forEach(function (e) { e.classList.add('in'); }); });
  key(panel(s, 32, 366, 896, 70, '', 'Записи Python'), 'parts');
  var log = logNote(s, '', 'Перевод', [32, 456, 896, 64]);
  var WHY = { max: 'max выбирает наибольшее - это МАКС.', min: 'min выбирает наименьшее - это МИН.', mod: '% - это остаток от деления, как mod.', div: '// - это целая часть от деления, а не остаток. Остаток - это %.' };
  dnd(s, { st: st, chips: [
      { id: 'mod', html: py('m % n'), x: 60, y: 396 }, { id: 'div', html: py('m // n'), x: 230, y: 396 },
      { id: 'max', html: py('max(a, b)'), x: 420, y: 396 }, { id: 'min', html: py('min(a, b)'), x: 640, y: 396 }],
    slots: ['max', 'min', 'mod'].map(function (k) { return { id: k, el: t.el.querySelector('[data-s="' + k + '"]') }; }),
    fits: function (slot, chip) { return slot === chip ? true : WHY[chip]; },
    say: function (h) { log.clear('bad', 'Не туда'); log.add(h); },
    change: function (a) {
      if (['max', 'min', 'mod'].every(function (k) { return a[k] === k; })) { log.clear('good', 'Перевод'); log.add('max(3, 7) = 7, min(3, 7) = 3, 17 % 5 = 2. Если готовой функции нет, пишем свою через def, как d(n, m) для ДЕЛ.'); return true; }
      return false;
    } });
  return {};
}
function c3(s) {
  hd(s, 'Как считается МАКС(x, 4)?', 'Двигайте x ползунком: столбики показывают x и 4, а МАКС берёт больший из них. Пройдите все x от 1 до 12 и посмотрите, когда МАКС(x, 4) &lt; 8.');
  var st = T3.mx;
  var p = key(panel(s, 32, 96, 560, 300, '', 'МАКС(x, 4)'), 'calc');
  var svg = S('svg', { width: 540, height: 230, viewBox: '0 0 540 230', class: 'gr' }, p); svg.style.left = '10px'; svg.style.top = '24px';
  var base = 200, U = 14;
  S('line', { x1: 20, x2: 300, y1: base, y2: base, class: 'ax' }, svg);
  S('line', { x1: 20, x2: 300, y1: base - 8 * U, y2: base - 8 * U, class: 'bnd' }, svg); T(svg, 304, base - 8 * U, '8', { class: 'bndt' });
  var bx = S('rect', { x: 60, width: 70, rx: 6, fill: '#dbe5ff', stroke: '#141a2a', 'stroke-width': 2 }, svg), b4 = S('rect', { x: 190, width: 70, rx: 6, y: base - 4 * U, height: 4 * U, fill: '#dbe5ff', stroke: '#141a2a', 'stroke-width': 2 }, svg);
  var lx = T(svg, 95, base + 18, 'x', { 'text-anchor': 'middle', style: 'font-size:15px' }); T(svg, 225, base + 18, '4', { 'text-anchor': 'middle', style: 'font-size:15px' });
  var vx = T(svg, 95, 0, '', { 'text-anchor': 'middle', style: 'font-size:15px;font-weight:700' }); T(svg, 225, base - 4 * U - 10, '4', { 'text-anchor': 'middle', style: 'font-size:15px;font-weight:700' });
  var out = T(svg, 330, 70, '', { style: 'font-size:18px;font-weight:700;fill:#141a2a' }), cmp = T(svg, 330, 110, '', { style: 'font-size:17px' });
  var sp = key(panel(s, 616, 96, 312, 150, '', 'x'), 'sl');
  var holder = at(H('div', 'sl-holder', null, sp), 16, 18, 280, 116);
  var log = logNote(s, '', 'Что видно', [616, 270, 312, 126]);
  var lp = key(panel(s, 32, 416, 896, 104, '', 'МАКС(x, 4) < 8'), 'line');
  var row = rowsG(lp, { xs: X12, ex: function (x) { return Math.max(x, 4) < 8; }, cw: 56, h: 64, x0: 120, label: function () { return ''; } }).add(0, 0);
  var left = function (x) { return Math.max(x, 4) < 8; };
  var sl = aSlider(holder, 1, 12, { name: 'x', get: function () { return st.x; }, set: function (v, u) { st.x = v; if (u) st.seen[v] = true; draw(); }, seen: st.seen, good: left });
  function draw() {
    var x = st.x, m = Math.max(x, 4);
    bx.setAttribute('y', base - x * U); bx.setAttribute('height', x * U); vx.setAttribute('y', base - x * U - 10); vx.textContent = x;
    bx.setAttribute('fill', x >= 4 ? '#7fdca4' : '#dbe5ff'); b4.setAttribute('fill', x <= 4 ? '#7fdca4' : '#dbe5ff');
    out.textContent = 'МАКС(' + x + ', 4) = ' + m;
    cmp.textContent = m + ' < 8 → ' + (m < 8 ? 'истина' : 'ложь'); cmp.style.fill = m < 8 ? '#147b40' : '#e11d48';
    X12.forEach(function (v) { row.cell(v, st.seen[v] ? left(v) : null); }); row.focusX(x);
    sl.draw();
    var n = X12.filter(function (v) { return st.seen[v]; }).length;
    if (n < 12) log.put('Пройдено x: ' + n + ' из 12.', '', 'Что видно');
    else {
      log.put('Пока x меньше 4, МАКС равен 4. Дальше МАКС равен самому x. Поэтому МАКС(x, 4) &lt; 8 при x от 1 до 7, а с x = 8 уже ложь.', 'good', 'Что видно');
      if (!st.done) { st.done = true; renderBar(); }
    }
  }
  st.seen[st.x] = true;
  draw();
  return {};
}
function ownPic(s) { return rowsPic(s, { xs: X12, ex: OWN, spec: OWN_SPEC, A: T3.pick.A, cpw: 600, probe: function () { return 7; } }); }
function c4(s) {
  hd(s, 'Наименьшее A', 'МАКС(x, 4) считаем прямо в шаблоне. Двигайте A ползунком.');
  sliderQuiz(s, { st: T3.pick, min: 1, max: 12, kind: 'min', opts: [7, 8, 9], ok: 8, qg: [656, 96, 272, 190],
    q: 'Поставьте ползунком наименьшее A, при котором красных клеток нет, и нажмите «Это ответ».', right: 'МАКС(x, 4) &lt; 8 при x до 7. Для них нужно x &lt; A, а самое большое такое x - 7. Значит, A = 8.',
    good: function (A) { return X12.every(function (x) { return OWN(x, A); }); }, pic: ownPic });
  return {};
}
var PROG_OWN = ['for A in range(1, 13):', '    if all((max(x, 4) < 8) <= (x < A) for x in range(1, 13)):', '        print(A)', '        break'];
function c5(s) {
  return progRun(s, { title: 'Программа целиком', lead: 'МАКС из условия стал max() из Python. Остальное как обычно.', lines: PROG_OWN, fresh: [1],
    As: range(1, 12), pic: 'row', xs: X12, ex: OWN, agg: 'all',
    cells: function (A) { return X12.map(function (x) { var v = OWN(x, A); return { k: x, v: v, ok: v }; }); },
    editor: PROG_OWN.join('\n').replace('range(1, 13):', 'range(1, 1000):').replace('range(1, 13))', 'range(1, 10000))') + '\n',
    notes: ['max(x, 4) - наибольшее из x и 4.', 'При A = 8 все x дают True: печатаем 8.', 'Ответ: <b>8</b> ✅'] });
}
function c6(s) {
  return defSlide(s, { title: 'Определения: max() и min()', cards: [
    { name: 'max()', head: 'max(a, b)', rows: [['Принимает', 'Два числа или больше.'], ['Возвращает', 'Наибольшее из них.'], ['В условии', 'МАКС(a, b).']], ex: ['max(3, 7)', '7'] },
    { name: 'min()', head: 'min(a, b)', rows: [['Принимает', 'Два числа или больше.'], ['Возвращает', 'Наименьшее из них.'], ['В условии', 'МИН(a, b).']], ex: ['min(3 * 3, 3 * 2)', '6'] }
  ] });
}
function c7(s) {
  return review(s, T3, [
    { q: 'Как записать МИН(x, 2y) в Python?', opts: ['min(x, 2 * y)', 'max(x, 2 * y)', 'x < 2 * y'], ok: 0, why: { 1: 'max - это наибольшее.', 2: 'Это сравнение, а нужно число.' },
      title: 'МИН и МАКС', learned: 'МИН → min(), МАКС → max().', ig: IG3.mm },
    { q: 'Что такое mod(m, n)?', opts: ['m % n', 'm // n', 'm - n'], ok: 0, why: { 1: '// - целая часть, а нужен остаток.', 2: 'Это разность.' },
      title: 'Остаток', learned: 'mod(m, n) - это m % n.', ig: IG3.mod },
    { q: 'Что делать, если готовой функции в Python нет?', opts: ['Написать свою через def', 'Пропустить задачу', 'Заменить на max()'], ok: 0, why: { 1: 'Задача решается, просто нужна своя функция.', 2: 'max() делает другое.' },
      title: 'Подбираем A', learned: 'Своя функция через def, дальше перебор как обычно.', ig: IG3.pick }
  ]);
}
LESSON.state = T3;
LESSON.steps = [
  { name: 'Обзор', build: c1 }, { name: 'В Python', build: c2, done: pending(T3, 'map') }, { name: 'МАКС(x, 4)', build: c3, done: pending(T3, 'mx') },
  { name: 'Наименьшее A', build: c4, done: pending(T3, 'pick') }, { name: 'Программа', build: c5 }, { name: 'Определения', build: c6 },
  { name: 'Итоги', build: c7, done: function () { return LESSON.fin; } }
];

export var lesson = lessonOf(LESSON);
