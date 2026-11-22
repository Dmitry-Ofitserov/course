// Урок 15a3-xyz: Как перебрать все тройки x, y и z, если переменных три?
/* eslint-disable */
import { BTN, H, NOTE, S, T, aSlider, at, boolTxt, cellsIg, chipRow, codeP, conBox, ctx, defSlide, drag, ease, fitTexts, glow, hd, ig, key, panel, py, range, renderBar, review, sbtn, setRole, stepper, swallow, tween, txt, wait } from '../engine';
import { boundPick, calc, codeIg, dnd, fixCode, lessonOf, logNote, ovw, progRun, rowsG, rowsPic, sliderQuiz, stripG } from '../kit15';

var LESSON = { key: '15a3-xyz', title: 'Как перебрать все тройки x, y и z, если переменных три?', tags: ['Три переменные'] };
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

var XYZ = function (x, y, z, A) { return x + y + z > 3 || x < A; };
var XYZ_SPEC = { size: 15, names: ['Левая скобка', 'Правая скобка'], parts: [
  { b: [{ c: [{ v: 'x' }, ' + ', { v: 'y' }, ' + ', { v: 'z' }], f: function (e) { return e.x + e.y + e.z; } }, ' &gt; 3'], f: function (e) { return e.x + e.y + e.z > 3; } }, '∨',
  { b: [{ v: 'x' }, ' &lt; ', { v: 'A' }], f: function (e) { return e.x < e.A; } }], total: function (v) { return v[0] || v[1]; } };
var T1 = { lim: { i: 0, tried: {}, done: false }, rev: 0 };
var IG1 = {
  triple: ig('<text x="89" y="24" text-anchor="middle" style="font-size:12px;fill:#2f5bd3">(x + y + z &gt; 3) ∨ (x &lt; A)</text><text x="89" y="48" text-anchor="middle" style="font-size:12px">(3 + 0 + 0 &gt; 3) ∨ (3 &lt; 2)</text>' + ARROW.replace(/46/g, '58') + '<rect class="r" x="56" y="84" width="66" height="26" rx="5"/><text x="89" y="97" text-anchor="middle" style="font-size:12px">ложь</text>'),
  gen: ig(codeIg(['all(…', ' for x in …', ' for y in …', ' for z in …)'])),
  speed: ig('<text x="10" y="34" style="font-size:12px">300³ = 27 000 000</text><text x="150" y="34" style="font-size:14px;fill:#e11d48">✗</text><text x="10" y="74" style="font-size:12px">60³ = 216 000</text><text x="150" y="74" style="font-size:14px;fill:#147b40">✓</text>')
};
var TILES1 = [
  { title: 'Тройка чисел', text: 'Подставляем сразу x, y и z.', ig: IG1.triple, go: 1 },
  { title: 'Три for', text: 'В генератор добавляем ещё один for.', ig: IG1.gen, go: 2 },
  { title: 'До 60', text: 'Чтобы не ждать вечно, x, y и z берём до 60.', ig: IG1.speed, go: 3 }
];
function a1(s) { return ovw(s, 'Для какого наименьшего целого неотрицательного числа A выражение <span class="m">(x + y + z &gt; 3) ∨ (x &lt; A)</span> тождественно истинно ' + mark('при любых целых неотрицательных x, y и z') + '?', TILES1); }
function a2(s) {
  hd(s, 'Подставляем тройку чисел', 'Переменных три, поэтому одна проверка - это тройка чисел: x, y и z. Возьмём A = 2 и тройку (3, 0, 0).');
  var cp = key(panel(s, 32, 96, 640, 190, '', 'Подставляем'), 'calc'), sub = calc(cp, 12, 30, XYZ_SPEC);
  var src = key(panel(s, 32, 308, 640, 100, '', 'Тройка'), 'line');
  var vals = ['A = 2', 'x = 3', 'y = 0', 'z = 0'].map(function (t, i) { return at(H('div', 'xind', t.replace(/(\d+)$/, '<b>$1</b>'), src), 24 + i * 150, 40); });
  var btn = BTN(s, 'Подставить A', 696, 96, 232);
  var nt = NOTE(s, '', 'План', 'Всё как с парой, только мест для чисел три.', [696, 166, 232, 242]);
  var step = stepper(btn, 6), say = function (h) { nt.set('key', 'Что происходит', h); };
  var res = NOTE(s, 'appear', 'Вывод', '', [32, 430, 896, 90]);
  return { btn: btn, play: async function (c) {
    step.reset(); sub.clear(); res.p.classList.remove('in'); nt.set('', 'План', 'Всё как с парой, только мест для чисел три.');
    await sub.run(c, s, { env: { A: 2, x: 3, y: 0, z: 0 }, src: { A: vals[0], x: vals[1], y: vals[2], z: vals[3] }, slow: true, step: step, say: say });
    res.set('bad', 'Вывод', 'Тройка (3, 0, 0) дала ложь, поэтому A = 2 не подходит. Нарисовать все тройки на плоскости уже не выйдет, но программе это и не нужно.');
  } };
}
function a3(s) {
  hd(s, 'Третий for', 'К двум for из прошлого уровня добавим третий, для z. Порядок тот же: внешний, средний, внутренний.');
  var cp = key(panel(s, 32, 96, 896, 210, '', 'Генератор'), 'code');
  var lines = ['all(x + y + z > 3 or x < A', '    for x in range(0, 60)', '    for y in range(0, 60)', '    for z in range(0, 60))'];
  var el = at(H('div', 'code fit', lines.map(function (l, i) { return '<div class="ln"><span class="no">' + (i + 1) + '</span><span data-l="' + i + '">' + py(l) + '</span></div>'; }).join(''), cp), 16, 26, 860);
  var btn = key(sbtn(s, 32, 330, 220, 'Добавить for'), 'btn');
  var nt = NOTE(s, '', 'Читаем', '', [276, 330, 652, 190]);
  var last = el.querySelector('[data-l="3"]');
  function start() { last.style.visibility = 'hidden'; el.querySelector('[data-l="2"]').innerHTML = py('    for y in range(0, 60))'); nt.set('', 'Читаем', 'Так выглядела проверка с x и y.'); }
  start();
  return { btn: btn, play: async function (c) {
    start(); await wait(c, 800);
    el.querySelector('[data-l="2"]').innerHTML = py('    for y in range(0, 60)');
    last.style.visibility = ''; last.className = 'hlB'; await wait(c, 700);
    nt.set('good', 'Читаем', 'Для каждого x перебираем все y, а для каждой пары (x, y) - все z. all() получит значение выражения для каждой тройки.');
  } };
}
function a4(s) {
  hd(s, 'До какого числа перебирать x, y и z?', 'Теперь для каждого A программа проверяет все тройки. Как и с парами, на одно A должно быть не больше 250 000 проверок. Выберите самую большую границу, которая укладывается.');
  return boundPick(s, { st: T1.lim, values: [10, 30, 60, 100, 300], limit: 250000, ok: 60, vars: 'x, y и z',
    count: function (n) { return n * n * n; }, code: function (n) { return 'range(0, ' + n + ')'; }, formula: function (n) { return n + ' · ' + n + ' · ' + n; },
    right: '<b>Верно!</b> 60 · 60 · 60 = 216 000 троек - успевает. А 100 · 100 · 100 - это уже миллион. Чтобы убедиться, что 60 хватает, потом запустим ещё раз до 80: ответ должен совпасть.' });
}
var PROG_XYZ = ['for A in range(0, 100):', '    if all(x + y + z > 3 or x < A', '           for x in range(0, 60)', '           for y in range(0, 60)', '           for z in range(0, 60)):', '        print(A)', '        break'];
function a6(s) {
  hd(s, 'Программа целиком', 'Тот же перебор A, внутри all() с тремя for.');
  var cd = codeP(s, PROG_XYZ, [2, 3, 4], [32, 96, 560]);
  var btn = key(sbtn(s, 616, 96, 312, 'Запустить'), 'btn');
  var con = conBox(s, [616, 166, 312, 250], 7);
  var nt = NOTE(s, 'appear', 'Ответ', '', [32, cd.bottom + 24, 560, 520 - cd.bottom - 24]);
  function firstBad(A) { for (var x = 0; x < 6; x++) for (var y = 0; y < 6; y++) for (var z = 0; z < 6; z++) if (!XYZ(x, y, z, A)) return [x, y, z]; return null; }
  return { btn: btn, play: async function (c) {
    con.clear(); nt.p.classList.remove('in');
    for (var A = 0; A < 10; A++) {
      cd.cb.mark(1); await wait(c, 250); cd.cb.mark(2); await wait(c, 350);
      var b = firstBad(A);
      if (b) { con.print('A = ' + A + ': ложь при (' + b.join(', ') + ')'); continue; }
      cd.cb.mark(6); con.print(A + '   ✅'); await wait(c, 500); cd.cb.mark(7); break;
    }
    cd.cb.mark(null);
    nt.set('good', 'Ответ', 'Ответ: <b>4</b>. Для проверки запускаем ещё раз с range(0, 80): ответ тот же ✅');
  } };
}
function a7(s) {
  return review(s, T1, [
    { q: 'Что подставляем при трёх переменных?', opts: ['Тройку чисел x, y, z', 'Только x', 'Пары (x, y) и (y, z)'], ok: 0, why: { 1: 'Нужно заменить все три переменные.', 2: 'Одна проверка - это все три числа сразу.' },
      title: 'Тройка чисел', learned: 'Одна проверка - одна тройка (x, y, z).', ig: IG1.triple },
    { q: 'Как перебрать все тройки?', opts: ['Три for в одном all()', 'Три отдельных all()', 'Один for до 60³'], ok: 0, why: { 1: 'Нужно проверить сочетания, а не каждую переменную отдельно.', 2: 'Так не получится x, y и z по отдельности.' },
      title: 'Три for', learned: 'all(… for x in … for y in … for z in …).', ig: IG1.gen },
    { q: 'Почему x, y и z берут до 60, а не до 300?', opts: ['300³ - это 27 миллионов проверок', 'Больше 60 они не бывают', 'Так требует ЕГЭ'], ok: 0, why: { 1: 'Бывают, просто для ответа хватает и 60.', 2: 'Диапазон выбираем сами, чтобы программа успела.' },
      title: 'До 60', learned: '60³ = 216 000 проверок. Проверяем запуском до 80.', ig: IG1.speed }
  ]);
}
LESSON.state = T1;
LESSON.steps = [
  { name: 'Обзор', build: a1 }, { name: 'Тройка', build: a2 }, { name: 'Третий for', build: a3 },
  { name: 'До 60', build: a4, done: pending(T1, 'lim') }, { name: 'Программа', build: a6 },
  { name: 'Итоги', build: a7, done: function () { return LESSON.fin; } }
];

export var lesson = lessonOf(LESSON);
