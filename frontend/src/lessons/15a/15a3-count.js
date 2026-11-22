// Урок 15a3-count: Как посчитать, сколько существует подходящих A?
/* eslint-disable */
import { BTN, H, NOTE, S, T, aSlider, at, boolTxt, cellsIg, chipRow, codeP, conBox, ctx, defSlide, drag, ease, fitTexts, glow, hd, ig, key, panel, py, range, renderBar, review, sbtn, setRole, stepper, swallow, tween, txt, wait } from '../engine';
import { boundPick, calc, codeIg, dnd, fixCode, lessonOf, logNote, ovw, progRun, rowsG, rowsPic, sliderQuiz, stripG } from '../kit15';

var LESSON = { key: '15a3-count', title: 'Как посчитать, сколько существует подходящих A?', tags: ['Количество A'] };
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

var DEL = function (x, A) { return !(x % 2 === 0 && x % 3 === 0) || x % A === 0; };
var DEL_OK = function (A) { for (var x = 1; x <= 60; x++) if (!DEL(x, A)) return false; return true; };
var DEL_PY = '(x % 2 == 0 and x % 3 == 0) <= (x % A == 0)';
var T5 = { cnt: { at: {}, done: false }, rev: 0 };
var IG5 = {
  many: ig(range(0, 12).map(function (i) { var ok = [0, 1, 2, 5].indexOf(i) >= 0; return '<rect class="' + (ok ? 'g' : 'r') + '" x="' + (8 + i * 14) + '" y="40" width="12" height="24" rx="3"/>'; }).join('') + '<text x="89" y="96" text-anchor="middle" style="font-size:12px">подходят 1, 2, 3, 6 → 4</text>'),
  k: ig(codeIg(['k = 0', 'for A in …:', '    if all(…):', '        k += 1', 'print(k)'], 18))
};
var TILES5 = [
  { title: 'Все подходящие A', text: 'Не останавливаемся на первом: считаем все.', ig: IG5.many, go: 1 },
  { title: 'Счётчик', text: 'Вместо print и break - k += 1, а print(k) после цикла.', ig: IG5.k, go: 2 }
];
function e1(s) { return ovw(s, mark('Сколько существует натуральных значений A,') + ' при которых формула <span class="m">(ДЕЛ(x, 2) ∧ ДЕЛ(x, 3)) → ДЕЛ(x, A)</span> тождественно истинна при любом натуральном x?', TILES5); }
function e2(s) {
  hd(s, 'Подходит не одно A', 'Возьмём пример из урока про ДЕЛ. Тогда мы искали наибольшее A. Теперь проверим все A от 1 до 12.');
  var lp = key(panel(s, 32, 96, 896, 190, '', 'Что сейчас проверяем'), 'line');
  var row = rowsG(lp, { xs: X12, ex: DEL, w: 880, x0: 120, cw: 56, h: 70 }).add(0, 1);
  var strip = stripG(lp, 8, 110, 880, range(1, 12), { x0: 120, cw: 56 });
  var btn = key(sbtn(s, 32, 310, 220, 'Проверить все A'), 'btn');
  var log = logNote(s, '', 'Считаем', [276, 310, 652, 210]);
  var cnt = at(H('div', 'cnt', '', lp), 760, 116);
  function start() { strip.reset(); row.setA(1); cnt.innerHTML = 'подходят: <span class="big">0</span>'; log.clear('', 'Считаем'); log.add('Для каждого A проверим все x. Подходящие A посчитаем.'); }
  start();
  return { btn: btn, play: async function (c) {
    start(); var n = 0;
    for (var A = 1; A <= 12; A++) {
      row.setA(A); strip.cur(A);
      for (var i = 0; i < X12.length; i++) { row.cell(X12[i], DEL(X12[i], A)); await wait(c, A < 3 ? 60 : 15); }
      var ok = DEL_OK(A); row.done(ok); strip.mark(A, ok); if (ok) { n++; cnt.innerHTML = 'подходят: <span class="big">' + n + '</span>'; }
      await wait(c, A < 3 ? 700 : 300);
    }
    strip.cur(null);
    log.add('Подходят A = 1, 2, 3 и 6 - все делители числа 6. Всего <b>4</b> значения. Останавливаться на первом нельзя: нужно пройти все A и посчитать.', 'good', 'Вывод');
  } };
}
function e3(s) {
  hd(s, 'Вместо break - счётчик', 'break останавливал перебор на первом подходящем A. Теперь break убран. Перетащите три строки счётчика туда, где они должны стоять.');
  var st = T5.cnt;
  var cp = key(panel(s, 32, 96, 640, 272, '', 'Программа'), 'code');
  var el = at(H('div', 'code fit tall gen', '<div class="ln"><span class="no">1</span><span data-s="k0"></span></div>' +
    '<div class="ln"><span class="no">2</span>' + py('for A in range(1, 13):') + '</div>' +
    '<div class="ln"><span class="no">3</span>' + py('    if all(' + DEL_PY) + '</div>' +
    '<div class="ln"><span class="no">4</span>' + py('           for x in range(1, 13)):') + '</div>' +
    '<div class="ln"><span class="no">5</span>' + py('        ') + '<span data-s="inc"></span></div>' +
    '<div class="ln"><span class="no">6</span><span data-s="out"></span></div>', cp), 16, 26, 600);
  key(panel(s, 696, 96, 232, 272, '', 'Строки'), 'parts');
  var log = logNote(s, '', 'Что делает каждая строка', [32, 392, 896, 128]);
  var WHY = {
    'inc:k0': 'Здесь k обнулялся бы при каждом подходящем A и никогда не вырос бы.', 'inc:out': 'Тогда k печаталось бы при каждом подходящем A: 1, 2, 3, 4. А нужно одно число в конце.',
    'out:inc': 'После цикла единица прибавится только один раз. А прибавлять нужно при каждом подходящем A.', 'out:k0': 'После цикла обнулять поздно: всё уже посчитано.',
    'k0:inc': 'Прибавлять к k можно, только когда k уже создан. Сначала k = 0.', 'k0:out': 'До цикла k ещё ноль: печатать рано.' };
  dnd(s, { st: st, chips: [
      { id: 'out', html: py('print(k)'), x: 724, y: 140 }, { id: 'inc', html: py('k += 1'), x: 724, y: 200 }, { id: 'k0', html: py('k = 0'), x: 724, y: 260 }],
    slots: ['k0', 'inc', 'out'].map(function (k) { return { id: k, el: el.querySelector('[data-s="' + k + '"]') }; }),
    fits: function (slot, chip) { return slot === chip ? true : WHY[slot + ':' + chip]; },
    say: function (h) { log.clear('bad', 'Не туда'); log.add(h); },
    change: function (a) {
      if (!['k0', 'inc', 'out'].every(function (k) { return a[k] === k; })) return false;
      log.clear('good', 'Что делает каждая строка');
      log.add('<b>k = 0</b> - счётчик, пока ноль. <b>k += 1</b> - нашли подходящее A, прибавили единицу. <b>print(k)</b> - после цикла, без отступа: печатаем один раз, когда все A проверены.');
      return true;
    } });
  return {};
}
var PROG_CNT = ['k = 0', 'for A in range(1, 13):', '    if all(' + DEL_PY + ' for x in range(1, 13)):', '        k += 1', 'print(k)'];
function e5(s) {
  return progRun(s, { title: 'Программа целиком', lead: 'Проходим все A и считаем подходящие.', lines: PROG_CNT, fresh: [0, 3, 4], mode: 'count',
    marks: { k0: 1, a: 2, test: 3, act: 4, out: 5 }, As: range(1, 12), pic: 'row', xs: X12, ex: DEL, agg: 'all',
    cells: function (A) { return X12.map(function (x) { var v = DEL(x, A); return { k: x, v: v, ok: v }; }); },
    editor: PROG_CNT.join('\n').replace('range(1, 13):', 'range(1, 1000):').replace('range(1, 13))', 'range(1, 10000))') + '\n',
    notes: ['Нашли подходящее A - прибавляем 1 к k и идём дальше, без break.', 'Когда все A проверены, печатаем k.', 'Ответ: <b>4</b> ✅'] });
}
function e6(s) {
  return review(s, T5, [
    { q: 'Почему здесь нельзя break?', opts: ['Нужно пройти все A и посчитать подходящие', 'break работает только для наименьшего', 'break замедляет программу'], ok: 0, why: { 1: 'break останавливает перебор, а нам нужны все A.', 2: 'Наоборот, break ускоряет, но тут он всё портит.' },
      title: 'Все подходящие A', learned: 'Считаем все A, без остановки на первом.', ig: IG5.many },
    { q: 'Где ставить print(k)?', opts: ['Внутри if', 'После цикла, без отступа', 'Перед циклом'], ok: 1, why: { 0: 'Тогда счётчик напечатается много раз.', 2: 'Перед циклом k ещё ноль.' },
      title: 'Счётчик', learned: 'k = 0 до цикла, k += 1 внутри if, print(k) после цикла.', ig: IG5.k }
  ]);
}
LESSON.state = T5;
LESSON.steps = [
  { name: 'Обзор', build: e1 }, { name: 'Все A', build: e2 }, { name: 'Счётчик', build: e3, done: pending(T5, 'cnt') },
  { name: 'Программа', build: e5 },
  { name: 'Итоги', build: e6, done: function () { return LESSON.fin; } }
];

export var lesson = lessonOf(LESSON);
