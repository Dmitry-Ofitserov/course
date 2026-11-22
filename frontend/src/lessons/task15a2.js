// Задание 15а, уровень 2: две переменные, с 0 или с 1, ДЕЛ, отрезок B, поразрядная конъюнкция.
// Примеры проверены перебором: (x + y ≥ 5) ∨ (x < A) → 5 (с 1 → 4); (ДЕЛ(x, 2) ∧ ДЕЛ(x, 3)) → ДЕЛ(x, A) → 6;
// (x ∈ [5; 9]) → (x + A > 12) → 8; (x & 5 ≠ 0) → (x & A ≠ 0) → 5.
/* eslint-disable */
import { BTN, H, NOTE, S, T, at, boolTxt, cellsIg, codeP, conBox, ctx, defSlide, drag, ease, fitTexts, glow, guessSlide, hd, ig, key, panel, py, range, renderBar, review, sbtn, setRole, stepper, swallow, tween, txt, wait } from './engine';
import { boundPick, calc, codeIg, dnd, fixCode, grid2, gridIg, lessonsOf, logNote, ovw, progRun, rowsG, rowsPic, sliderQuiz, stripG } from './kit15';

var LESSONS = [
  { key: '15a2-xy', title: 'Как перебрать все пары x и y, если переменных две?', tags: ['Две переменные: x и y'] },
  { key: '15a2-start', title: 'Как понять, когда перебирать x и y с 0, а когда с 1?', tags: ['Перебор с 0 или с 1'] },
  { key: '15a2-del', title: 'Как проверить делимость ДЕЛ(n, m) в Python?', tags: ['ДЕЛ'] },
  { key: '15a2-seg', title: 'Как записать в Python, что x лежит на отрезке B?', tags: ['Отрезок B (x ∈ B)'] },
  { key: '15a2-and', title: 'Что такое поразрядная конъюнкция & и как её считать?', tags: ['Поразрядная конъюнкция (&)'] }
];
var ARROW = '<path d="M89 46v16M82 55l7 8 7-8" fill="none" stroke="#141a2a" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>';
// читаем состояние при вызове: при загрузке прогресса объекты состояния подменяются
function pending(S, k) { return function () { return !!S[k].done; }; }
function mark(t) { return '<mark>' + t + '</mark>'; }

/* ================= Урок 1: две переменные ================= */
var XS = range(0, 6), XY = function (x, y, A) { return x + y >= 5 || x < A; };
var XY_SPEC = { names: ['Левая скобка', 'Правая скобка'], parts: [
  { b: [{ c: [{ v: 'x' }, ' + ', { v: 'y' }], f: function (e) { return e.x + e.y; } }, ' ≥ ', '5'], f: function (e) { return e.x + e.y >= 5; } }, '∨',
  { b: [{ v: 'x' }, ' &lt; ', { v: 'A' }], f: function (e) { return e.x < e.A; } }], total: function (v) { return v[0] || v[1]; },
  why: function (v, r) { return r ? 'Хотя бы одна скобка истинна, значит, всё выражение истинно.' : 'Обе скобки ложны, значит, всё выражение ложно.'; } };
var XY_PY = 'x + y >= 5 or x < A';
var S1 = { pick: { A: 3, seen: {}, tried: {}, done: false }, ord: { done: false }, gen: { at: {}, done: false }, lim: { i: 0, tried: {}, done: false }, rev: 0 };
var IG1 = {
  pair: ig('<text x="89" y="18" text-anchor="middle" style="font-size:12px;fill:#2f5bd3">(x + y ≥ 5) ∨ (x &lt; A)</text><text x="89" y="40" text-anchor="middle" style="font-size:12px">(1 + 2 ≥ 5) ∨ (1 &lt; 3)</text>' + ARROW + '<rect class="g" x="56" y="76" width="66" height="26" rx="5"/><text x="89" y="89" text-anchor="middle" style="font-size:12px">истина</text>'),
  grid: ig(gridIg(6, 6, function (x, y) { return XY(x, y, 3); })),
  gen: ig(codeIg(['all(…', '  for x in …', '  for y in …)']))
};
var TILES1 = [
  { title: 'Подставляем пару', text: 'В шаблон встают сразу два числа: x и y.', ig: IG1.pair, go: 1 },
  { title: 'Сетка пар', text: 'Каждая пара - клетка: x вправо, y вверх.', ig: IG1.grid, go: 2 },
  { title: 'Два for', text: 'В генераторе два for: сначала по x, потом по y.', ig: IG1.gen, go: 5 }
];
function examXY(m) {
  var a = 'тождественно истинно, т. е. принимает значение 1 при любых целых неотрицательных x и y';
  return 'Для какого наименьшего целого неотрицательного числа A выражение <span class="m">(x + y ≥ 5) ∨ (x &lt; A)</span> ' + (m ? mark(a) : a) + '?';
}
function a1(s) { return ovw(s, examXY(true), TILES1); }
// сетка слева, подстановка справа сверху
function gridPic(s, o) {
  o = o || {};
  var gp = key(panel(s, 32, 96, 330, 424, '', o.tab || 'Пары (x, y)'), 'line');
  var sel = null, cur = o.A == null ? 3 : o.A;
  var g = grid2(gp, { xs: o.xs || XS, ys: o.xs || XS, cw: 30, ex: o.ex || XY, left: 10, top: 22, click: o.click ? function (x, y) { sel = [x, y]; api.set(cur); } : null });
  var cp = key(panel(s, 386, 96, 542, 190, '', 'Подставляем пару'), 'calc'), sub = calc(cp, 12, 30, XY_SPEC);
  sub.setA(cur);
  function bads(A) { return g.order.filter(function (q) { return !(o.ex || XY)(q[0], q[1], A); }); }
  var api = {
    host: gp, sx: 14, sy: 300, sw: 300, g: g, sub: sub, bads: bads,
    set: function (A) {
      if (A !== cur) sel = null;
      cur = A; g.paint(A); var b = bads(A); g.done(!b.length); sub.setA(A);
      var q = sel || b[0] || [A > 0 ? A - 1 : 0, 0];
      g.focus(q[0], q[1]); sub.run(ctx(true), s, { env: { A: A, x: q[0], y: q[1] } }).catch(swallow);
    },
    bad: function (A) { var b = bads(A); return b.length ? 'При A = ' + A + ' красных клеток: ' + b.length + '. Например, при x = ' + b[0][0] + ', y = ' + b[0][1] + ': ' + b[0][0] + ' + ' + b[0][1] + ' &lt; 5, и ' + b[0][0] + ' &lt; ' + A + ' неверно.' : ''; },
    check: async function (c, A) {
      var b = bads(A), q = b[0] || [A - 1, 0]; g.focus(q[0], q[1]);
      await sub.run(c, s, { env: { A: A, x: q[0], y: q[1] }, src: { x: g.xn[q[0]], y: g.yn[q[1]], A: g.lab }, slow: true, known: true });
      await glow(c, [sub.result(), g.at(q[0], q[1])]);
    }
  };
  return api;
}
function a2(s) {
  hd(s, 'Подставляем пару чисел', 'В уровне 1 мы подставляли одно x. Теперь в выражении две переменные, поэтому подставляем пару: x и y.');
  var pic = gridPic(s), g = pic.g, sub = pic.sub; g.setA(3);
  var btn = BTN(s, 'Подставить A', 386, 308, 300);
  var nt = NOTE(s, '', 'План', '', [386, 378, 542, 142]);
  var step = stepper(btn, 6), say = function (h) { nt.set('key', 'Что происходит', h); };
  var PLAN = 'Возьмём A = 3 и пару x = 1, y = 2. Посчитаем по шагам, как в уровне 1.';
  nt.set('', 'План', PLAN);
  return { btn: btn, play: async function (c) {
    step.reset(); g.setA(3); sub.clear(); nt.set('', 'План', PLAN);
    g.focus(1, 2);
    var r = await sub.run(c, s, { env: { A: 3, x: 1, y: 2 }, src: { A: g.lab, x: g.xn[1], y: g.yn[2] }, slow: true, step: step, say: say });
    await step(c, 'Покрасить клетку');
    await drag(c, s, sub.result(), g.at(1, 2), r ? 'истина' : 'ложь', 'flyv ' + (r ? 't' : 'f'), 500);
    g.cell(1, 2, r); g.focus(null);
    nt.set('good', 'Пара - это клетка', 'У каждой пары своя клетка: x отсчитываем вправо, y вверх. Пара (1, 2) дала истину, поэтому её клетка зелёная.');
  } };
}
function a3(s) {
  hd(s, 'Проверим все пары при A = 3', 'Чтобы A подошло, выражение должно быть истинным при любой паре. Пройдём все клетки.');
  var pic = gridPic(s), g = pic.g, sub = pic.sub; g.setA(3);
  var btn = BTN(s, 'Проверить все пары', 386, 308, 300);
  var nt = NOTE(s, '', 'Правило', 'Подставляем каждую пару так же, как (1, 2). Если найдётся красная клетка, A = 3 не подходит.', [386, 378, 542, 142]);
  return { btn: btn, play: async function (c) {
    g.setA(3); nt.set('', 'Правило', 'Подставляем каждую пару так же, как (1, 2). Если найдётся красная клетка, A = 3 не подходит.');
    for (var i = 0; i < g.order.length; i++) {
      var q = g.order[i], slow = i < 2 || (q[0] === 3 && q[1] === 0);
      g.focus(q[0], q[1]);
      var v = await sub.run(c, s, { env: { A: 3, x: q[0], y: q[1] }, src: { x: g.xn[q[0]], y: g.yn[q[1]] }, slow: slow, known: true });
      if (slow) await glow(c, [sub.result(), g.at(q[0], q[1])]);
      g.cell(q[0], q[1], v);
      await wait(c, slow ? 400 : 70);
    }
    g.focus(null); g.done(false);
    nt.set('bad', 'Вывод', 'При A = 3 есть три красные клетки: x = 3, y = 0; x = 3, y = 1 и x = 4, y = 0. В них x + y &lt; 5 и при этом x ≥ 3. Значит, A = 3 не подходит.');
  } };
}
function a4(s) {
  hd(s, 'Двигаем A', 'Двигайте A ползунком: сетка перекрашивается сразу. Нажмите на клетку, чтобы проверить её пару.');
  sliderQuiz(s, { st: S1.pick, min: 0, max: 8, kind: 'min', opts: [4, 5, 6], ok: 5, qg: [386, 308, 542, 212],
    q: 'Поставьте ползунком наименьшее A, при котором красных клеток нет, и нажмите «Это ответ».', right: 'При A = 5 последняя красная клетка x = 4, y = 0 стала зелёной: 4 &lt; 5 ✅',
    good: function (A) { return XS.every(function (x) { return XS.every(function (y) { return XY(x, y, A); }); }); },
    say: function (A) { var b = this.picApi.bads(A); return b.length ? 'Красных клеток: ' + b.length + '.' : 'Красных клеток нет ✅'; },
    pic: function (s) { var p = gridPic(s, { click: true }); this.picApi = p; return p; } });
  return {};
}
var LOOP2 = ['for x in range(0, 7):', '    for y in range(0, 7):', '        print(x, y)'];
function a5(s) {
  hd(s, 'В каком порядке перебираются пары?', 'Чтобы перебрать все пары, вложим один цикл в другой. Запустите программу: в какой-то момент она спросит вас, какая пара следующая.');
  var st = S1.ord;
  var code = codeP(s, LOOP2, [0, 1, 2], [386, 96, 542]);
  var btn = key(sbtn(s, 386, code.bottom + 16, 200, 'Запустить'), 'btn');
  var con = conBox(s, [610, code.bottom + 16, 318, 96], 2);
  var log = logNote(s, '', 'Что видно', [386, code.bottom + 134, 542, 520 - code.bottom - 134]);
  var gp = key(panel(s, 32, 96, 330, 424, '', 'Пары (x, y)'), 'line');
  var waiting = null;
  var g = grid2(gp, { xs: XS, ys: XS, cw: 30, ex: XY, left: 10, top: 22, click: function (x, y) {
    if (!waiting) return;
    if (x === 1 && y === 0) { var w = waiting; waiting = null; w(); return; }
    log.clear('bad', 'Попробуйте ещё'); log.add('При x = 0 программа прошла все y от 0 до 6. <b>Какую пару она напечатает следующей?</b> Нажмите на её клетку.');
    log.add(x === 0 ? 'Нет: при x = 0 все y от 0 до 6 уже напечатаны, внутренний цикл закончился.'
      : x === 1 ? 'Почти: x стал равен 1, но внутренний цикл по y начинается заново, с 0.'
      : 'Нет: внешний цикл берёт следующее x, то есть 1. А y снова начинается с 0.');
  } });
  g.lab.textContent = '';
  var cnt = at(H('div', 'cnt', '', gp), 24, 330);
  return { btn: btn, play: async function (c) {
    g.clear(); con.clear(); log.clear('', 'Что видно'); waiting = null; cnt.innerHTML = '';
    for (var i = 0; i < g.order.length; i++) {
      var q = g.order[i], slow = i < 3 || i === 7;
      if (i === 7 && !st.done && !c.instant) {
        code.cb.mark(null); g.focus(null);
        log.add('При x = 0 программа прошла все y от 0 до 6. <b>Какую пару она напечатает следующей?</b> Нажмите на её клетку.', 'warn', 'Ваш ход');
        await new Promise(function (res) { waiting = res; });
        if (!c.alive()) return;
        log.clear('good', 'Верно'); log.add('Верно! Внешний цикл взял x = 1, а внутренний начал y снова с 0.');
        st.done = true; renderBar();
      }
      if (q[1] === 0) { code.cb.mark(1); await wait(c, slow ? 450 : 30); }
      code.cb.mark(2); g.focus(q[0], q[1]); await wait(c, slow ? 350 : 20);
      code.cb.mark(3);
      if (i < 2) await drag(c, s, g.at(q[0], q[1]), con.box, q[0] + ' ' + q[1], 'flyv', 450);
      con.print(q[0] + ' ' + q[1]); g.cell(q[0], q[1], 'seen'); cnt.innerHTML = 'строк: ' + (i + 1);
      await wait(c, slow ? 300 : i < 14 ? 90 : 25);
    }
    code.cb.mark(null); g.focus(null);
    log.add('Так программа проходит сетку столбик за столбиком и не пропускает ни одной пары: 7 значений x, у каждого 7 значений y, всего 7 · 7 = 49 строк.', 'good', 'Вывод');
  } };
}
function a6(s) {
  hd(s, 'Два for внутри all()', 'Соберите генератор из частей вложенных циклов: перетащите каждую часть в своё гнездо.');
  var st = S1.gen;
  var cp = key(panel(s, 32, 96, 440, 150, '', 'Вложенные циклы'), 'code');
  at(H('div', 'code sm fit', '<div class="ln">' + py('for x in range(0, 7):') + '</div><div class="ln">' + py('    for y in range(0, 7):') + '</div><div class="ln">' + py('        ' + XY_PY) + '</div>', cp), 16, 26, 396);
  key(panel(s, 496, 96, 432, 150, '', 'Части'), 'parts');
  var gp = key(panel(s, 32, 270, 896, 170, '', 'Генератор'), 'calc');
  var gen = at(H('div', 'code fit gen', '<div class="ln">' + py('all(') + '<span data-s="what"></span></div><div class="ln">' + py('    ') + '<span data-s="fx"></span></div><div class="ln">' + py('    ') + '<span data-s="fy"></span>' + py(')') + '</div>', gp), 16, 24, 860);
  var log = logNote(s, '', 'Читаем', [32, 462, 896, 58]);
  var NEED = { what: 'what', fx: 'fx', fy: 'fy' };
  var WHY = { what: 'Сначала в генераторе пишем, что проверяем: само выражение.', fx: 'Первым идёт внешний цикл, как в программе слева: for x.', fy: 'Последним идёт внутренний цикл: for y.' };
  dnd(s, { st: st, chips: [
      { id: 'fy', html: py('for y in range(0, 7)'), x: 516, y: 126 },
      { id: 'what', html: py(XY_PY), x: 516, y: 166 },
      { id: 'fx', html: py('for x in range(0, 7)'), x: 516, y: 206 }],
    slots: ['what', 'fx', 'fy'].map(function (k) { return { id: k, el: gen.querySelector('[data-s="' + k + '"]'), size: k }; }),
    fits: function (slot, chip) { return NEED[slot] === chip ? true : WHY[slot]; },
    say: function (h) { log.clear('bad', 'Не туда'); log.add(h); },
    change: function (at2) {
      var n = Object.keys(at2).length;
      if (n === 3) { log.clear('good', 'Читаем'); log.add('Читаем так: «проверить <b>x + y &gt;= 5 or x &lt; A</b> для каждого x из range(0, 7) и для каждого y из range(0, 7)». all() получит все 49 значений по одному.'); return true; }
      if (n === 0) { log.clear('', 'Читаем'); log.add('Части идут в том же порядке, что и в циклах: что проверяем, внешний for, внутренний for.'); }
      return false;
    } });
  return {};
}
var PROG_XY = ['for A in range(0, 10):', '    if all(' + XY_PY + ' for x in range(0, 7) for y in range(0, 7)):', '        print(A)', '        break'];
function a7(s) {
  return progRun(s, { title: 'Программа целиком', lead: 'Цикл по A снаружи, внутри all() с двумя for. Первое A, при котором все пары дают True, и есть ответ.', lines: PROG_XY, fresh: [1],
    As: range(0, 9), pic: 'grid', xs: XS, ys: XS, ex: XY, agg: 'all',
    cells: function (A) { var g = []; XS.forEach(function (x) { XS.forEach(function (y) { var v = XY(x, y, A); g.push({ k: [x, y], v: v, ok: v }); }); }); return g; },
    editor: PROG_XY.join('\n').replace('range(0, 10)', 'range(0, 1000)').replace(/range\(0, 7\)/g, 'range(0, 300)') + '\n',
    notes: ['all() идёт по парам, как вложенные циклы, и останавливается на первом False.', 'При A = 5 все пары True: печатаем 5 ✅'] });
}
function a8(s) {
  hd(s, 'До какого числа перебирать x и y?', 'Для каждого A программа проверяет все пары x и y. Чем больше граница, тем больше пар. За пару секунд Python успевает около 250 000 проверок. Выберите самую большую границу, которая укладывается.');
  return boundPick(s, { st: S1.lim, values: [10, 100, 300, 1000, 10000], limit: 250000, ok: 300, vars: 'x и y',
    count: function (n) { return n * n; }, code: function (n) { return 'range(0, ' + n + ')'; }, formula: function (n) { return n.toLocaleString('ru-RU') + ' · ' + n.toLocaleString('ru-RU'); },
    right: '<b>Верно!</b> 300 · 300 = 90 000 проверок - успевает. А 1 000 · 1 000 = 1 000 000, уже в четыре раза больше нормы. Во всех задачах ЕГЭ границы 300 хватает.' });
}
function a9(s) {
  return defSlide(s, { title: 'Определение: генератор с двумя for', cards: [
    { name: 'Два for', head: 'f for x in X for y in Y', rows: [['Как читать', 'Для каждого x из X и для каждого y из Y вычисляем выражение f.'], ['Порядок', 'Первый for внешний, второй внутренний: при каждом x проходим все y.'], ['Сколько значений', 'Число значений X, умноженное на число значений Y.']], ex: ['x: 1, 2; y: 0, 1', 'пары (1, 0), (1, 1), (2, 0), (2, 1)', true] },
    { name: 'Внутри all()', head: 'all(f for x in X for y in Y)', rows: [['Принимает', 'Все значения выражения по одному, для каждой пары (x, y).'], ['Возвращает', 'True, если выражение истинно при всех парах.'], ['Когда останавливается', 'На первой паре, где выражение ложно.']], ex: ['all(x + y > 0 …)', 'False: при x = 0 и y = 0 получится 0 &gt; 0', true] }
  ] });
}
function a10(s) {
  return review(s, S1, [
    { q: 'Что подставляем в выражение с x и y?', opts: ['Только x', 'Пару чисел: x и y', 'x и y по очереди, отдельно'], ok: 1, why: { 0: 'В выражении две переменные, и обе нужно заменить числами.', 2: 'Каждая проверка - это одна пара, x и y вместе.' },
      title: 'Подставляем пару', learned: 'Одна проверка - одна пара (x, y).', ig: IG1.pair },
    { q: 'Когда A подходит?', opts: ['Когда в сетке есть зелёные клетки', 'Когда вся сетка зелёная', 'Когда зелёная диагональ'], ok: 1, why: { 0: 'Нужно «при любых x и y» - значит, при всех парах.', 2: 'Важны все пары, а не только некоторые.' },
      title: 'Сетка пар', learned: 'A подходит, если зелёные все клетки сетки.', ig: IG1.grid },
    { q: 'Как перебрать все пары в all()?', opts: ['Два for подряд: for x in … for y in …', 'Один for по x', 'Два отдельных all()'], ok: 0, why: { 1: 'Тогда y останется без значения.', 2: 'Один all() с двумя for проверяет все пары сразу.' },
      title: 'Два for', learned: 'all(… for x in range(300) for y in range(300)).', ig: IG1.gen }
  ]);
}
LESSONS[0].state = S1;
LESSONS[0].steps = [
  { name: 'Обзор', build: a1 },
  { name: 'Пара чисел', build: a2 },
  { name: 'Все пары', build: a3 },
  { name: 'Двигаем A', build: a4, done: pending(S1, 'pick') },
  { name: 'Порядок пар', build: a5, done: pending(S1, 'ord') },
  { name: 'Два for', build: a6, done: pending(S1, 'gen') },
  { name: 'Программа', build: a7 },
  { name: 'До 300', build: a8, done: pending(S1, 'lim') },
  { name: 'Определения', build: a9 },
  { name: 'Итоги', build: a10, done: function () { return LESSONS[0].fin; } }
];

/* ================= Урок 2: с 0 или с 1 ================= */
var XN1 = range(1, 6);
var S2 = { words: { at: {}, done: false }, zero: { found: false, done: false }, fix: { done: false }, fixA: { done: false }, rev: 0 };
var IG2 = {
  words: ig('<text x="89" y="34" text-anchor="middle" style="font-size:15px">неотрицательные: <tspan style="fill:#2f5bd3">с 0</tspan></text><text x="89" y="74" text-anchor="middle" style="font-size:15px">натуральные: <tspan style="fill:#2f5bd3">с 1</tspan></text><text x="89" y="114" text-anchor="middle" style="font-size:15px">положительные: <tspan style="fill:#2f5bd3">с 1</tspan></text>'),
  zero: ig(gridIg(5, 5, function (x, y) { return x === 4 && y === 0 ? false : true; }) + '<text x="16" y="96" style="font-size:12px;fill:#e11d48">0</text>'),
  aone: ig('<text x="89" y="40" text-anchor="middle" style="font-size:15px">A натуральное</text><text x="89" y="76" text-anchor="middle" style="font-size:15px;fill:#2f5bd3">range(1, …)</text><text x="89" y="112" text-anchor="middle" style="font-size:15px">ответ не 0</text>')
};
var TILES2 = [
  { title: 'Читаем условие', text: 'Неотрицательные - с 0, натуральные - с 1.', ig: IG2.words, go: 1 },
  { title: 'Ноль меняет ответ', text: 'Лишняя пара с нулём может дать другое A.', ig: IG2.zero, go: 2 },
  { title: 'A тоже', text: 'Перебор A начинаем с того же, что сказано про A.', ig: IG2.aone, go: 4 }
];
function b1(s) {
  return ovw(s, 'Для какого наименьшего ' + mark('натурального') + ' числа A выражение <span class="m">(x + y ≥ 5) ∨ (x &lt; A)</span> тождественно истинно, т. е. принимает значение 1 при любых ' + mark('натуральных') + ' x и y?', TILES2);
}
function b2(s) {
  hd(s, 'С какого числа начинать перебор x и y?', 'Конец перебора мы берём с запасом и не меняем: 300, когда переменных две, и 10 000, когда x один. А начало бывает 0 или 1: это зависит от слов в условии.');
  var st = S2.words;
  var cp = key(panel(s, 32, 96, 896, 92, '', 'Программа: что поставить вместо ?'), 'code');
  at(H('div', 'code1 big', py('all(x + y >= 5 or x < A for x in range(') + '<span class="qmark">?</span>' + py(', 300) for y in range(') + '<span class="qmark">?</span>' + py(', 300))'), cp), 16, 24);
  key(panel(s, 32, 208, 896, 70, '', 'Слова из условия: перетащите каждое вниз'), 'words');
  var p0 = key(panel(s, 32, 298, 436, 140, '', 'Начинаются с 0'), 'b0'), p1 = key(panel(s, 492, 298, 436, 140, '', 'Начинаются с 1'), 'b1');
  at(H('div', 'txt2 binh', '<span class="m">0, 1, 2, …</span>   →   <span class="code1">' + py('range(0, 300)') + '</span>', p0), 18, 22);
  at(H('div', 'txt2 binh', '<span class="m">1, 2, 3, …</span>   →   <span class="code1">' + py('range(1, 300)') + '</span>', p1), 18, 22);
  var b0 = at(H('div', 'binbox', '', p0), 16, 66, 400, 58), b1 = at(H('div', 'binbox', '', p1), 16, 66, 400, 58);
  var log = logNote(s, '', 'Запомним', [32, 458, 896, 62]);
  var HOME = { nn: 0, nat: 1, pos: 1 };
  var WHY = { nn: '«Неотрицательные» - это все числа, которые не меньше нуля. Ноль тоже входит, значит, начинаем с 0.',
    nat: 'Ноль не натуральное число: натуральные числа - это 1, 2, 3, …', pos: 'Ноль не положительный: он не больше нуля. Положительные числа начинаются с 1.' };
  dnd(s, { st: st, chips: [
      { id: 'nat', html: 'натуральные', x: 60, y: 236, cls: 'word' },
      { id: 'nn', html: 'целые неотрицательные', x: 300, y: 236, cls: 'word' },
      { id: 'pos', html: 'целые положительные', x: 620, y: 236, cls: 'word' }],
    slots: [{ id: 'b0', el: b0, many: true }, { id: 'b1', el: b1, many: true }],
    fits: function (slot, chip) { return slot === 'b' + HOME[chip] ? true : WHY[chip]; },
    say: function (h) { log.clear('bad', 'Не туда'); log.add(h); },
    change: function (a) {
      if (Object.keys(a).length < 3) { log.put('Перетащите каждое слово в рамку, где начинаются такие числа.', '', 'Задание'); return false; }
      log.put('Натуральные и положительные - range(1, …), неотрицательные - range(0, …). Ноль не натуральный и не положительный.', 'key', 'Запомним');
      return true;
    } });
  return {};
}
function b3(s) {
  hd(s, 'Влияет ли ноль на ответ?', 'Выражение (x + y ≥ 5) ∨ (x &lt; A), A = 4. Слева все пары x и y от 0 до 6: зелёная клетка - выражение истинно, красная - ложно.');
  var st = S2.zero;
  var gp = key(panel(s, 32, 96, 330, 424, '', 'x, y = 0, 1, 2, …'), 'line');
  var cp = key(panel(s, 386, 96, 542, 190, '', 'Подставляем пару'), 'calc'), sub = calc(cp, 12, 30, XY_SPEC);
  var log = logNote(s, 'warn', 'Найдите', [386, 308, 542, 140]);
  var cut = H('button', 'sbtn', '<span>Оставить только натуральные x и y</span>', s); cut.type = 'button'; at(cut, 386, 470, 542);
  var g = grid2(gp, { xs: XS, ys: XS, cw: 30, ex: XY, left: 10, top: 22, click: function (x, y) { look(x, y, true); } });
  function cutDraw() {
    g.paint(4);
    if (st.done) { g.order.forEach(function (q) { if (q[0] === 0 || q[1] === 0) g.cell(q[0], q[1], 'sk'); }); g.done(true); }
    else g.done(false);
  }
  function look(x, y, user) {
    g.focus(x, y); sub.setA(4); sub.run(ctx(true), s, { env: { A: 4, x: x, y: y } }).catch(swallow);
    if (!user) return;
    if (st.done && (x === 0 || y === 0)) { log.add('Клетки x = ' + x + ', y = ' + y + ' больше нет: в ней ноль, а он не натуральный.'); return; }
    if (x === 4 && y === 0 && !st.found) {
      st.found = true; cut.disabled = false;
      log.clear('', 'Красная клетка');
      log.add('При x = 4 и y = 0: 4 + 0 ≥ 5 - ложь, и 4 &lt; 4 - тоже ложь. Обе скобки ложны, поэтому при A = 4 выражение ложно, и A = 4 не подходит.');
      log.add('А если в условии x и y натуральные? <b>Нажмите кнопку ниже.</b>');
    }
  }
  cut.onclick = function () {
    if (!st.found || st.done) return;
    st.done = true; cut.disabled = true; cutDraw(); renderBar();
    log.clear('good', 'Вывод');
    log.add('Ноль ушёл, а вместе с ним и клетка x = 4, y = 0. Все остальные клетки зелёные, поэтому при натуральных x и y A = 4 подходит. А с нулём нужно A = 5: одно слово в условии меняет ответ.');
  };
  g.setA(4); cutDraw();
  if (st.done) { cut.disabled = true; look(4, 0, false); log.clear('good', 'Вывод'); log.add('Без нуля клетки x = 4, y = 0 нет, все клетки зелёные: при натуральных x и y A = 4 подходит. С нулём нужно A = 5: одно слово в условии меняет ответ.'); }
  else if (st.found) { look(4, 0, false); log.clear('', 'Красная клетка'); log.add('При x = 4 и y = 0 получилась ложь, поэтому A = 4 не подходит. А если x и y натуральные? <b>Нажмите кнопку ниже.</b>'); }
  else { cut.disabled = true; look(1, 2, false); log.add('Найдите на сетке красную клетку и нажмите на неё: посмотрим, что в ней получается.'); }
  return {};
}
// наименьшее A от a0, при котором f(x, y, A) истинно для всех x, y из [x0; 12] × [y0; 12]
function firstA(f, a0, x0, y0) {
  for (var A = a0; A < 100; A++) { var ok = true; for (var x = x0; x <= 12 && ok; x++) for (var y = y0; y <= 12 && ok; y++) if (!f(x, y, A)) ok = false; if (ok) return A; }
  return null;
}
function b4(s) {
  hd(s, 'Исправьте программу', 'В программе три перебора: A, x и y. Их начальные значения - числа в жёлтых рамках, сейчас везде 0. Нажмите на такое число, чтобы поменять 0 на 1, и запустите. Добейтесь, чтобы программа решала задачу из условия.');
  var cond = key(panel(s, 32, 96, 896, 74, '', 'Условие'), 'dano');
  txt(cond, 'Для какого наименьшего ' + mark('натурального') + ' числа A выражение <span class="m">(x + y ≥ 5) ∨ (x &lt; A)</span> тождественно истинно при любых ' + mark('натуральных') + ' x и y?', 20).style.fontSize = '15px';
  var con = conBox(s, [616, 190, 312, 96], 2);
  var log = logNote(s, '', 'Что вышло', [616, 306, 312, 214]);
  var fc = fixCode(s, { st: S2.fix, g: [32, 190, 560], opts: [['0', '1'], ['0', '1'], ['0', '1']],
    lines: ['for A in range(⟦0⟧, 100):', '    if all(x + y >= 5 or x < A', '           for x in range(⟦1⟧, 300)', '           for y in range(⟦2⟧, 300)):', '        print(A)', '        break'],
    onToggle: function () { con.clear(); },
    run: async function (c, v) {
      con.clear(); log.clear('', 'Что вышло');
      var A = firstA(XY, +v[0], +v[1], +v[2]);
      fc.mark(1); await wait(c, 400); fc.mark(2); await wait(c, 500); fc.mark(5); con.print(String(A)); await wait(c, 400); fc.mark(null);
      if (v[1] === '0' || v[2] === '0') { log.add('Программа напечатала ' + A + '. Но x и y в условии натуральные, а натуральные числа начинаются с 1. Найдите, где перебор x или y начинается с нуля.', 'bad', 'Пока не то'); return false; }
      if (v[0] === '0') { log.add('Напечатано 4, и это верный ответ. Но A в условии тоже натуральное: перебор A начинаем с 1. В другой задаче с нулём можно получить ответ 0.', 'warn', 'Почти'); return false; }
      log.add('Верно: всё начинается с 1, как сказано в условии. Ответ <b>4</b> ✅', 'good', 'Верно');
      return true;
    } });
  return { btn: fc.btn, play: fc.play };
}
var XY2 = function (x, y, A) { return x + y >= 2 || x < A; };
function b5(s) {
  hd(s, 'Когда важно, с чего начинать A', 'Новое выражение: (x + y ≥ 2) ∨ (x &lt; A), x и y натуральные. Найдём наименьшее натуральное A.');
  var gp = key(panel(s, 616, 96, 312, 228, '', 'x, y = 1, 2, 3, …'), 'line');
  var g = grid2(gp, { xs: XN1, ys: XN1, cw: 24, ex: XY2, left: 70, top: 14 }); g.paint(0); g.done(true); g.lab.textContent = 'A = 0';
  var log = logNote(s, '', 'Почему так', [616, 346, 312, 174]);
  log.add('Самые маленькие значения - x = 1 и y = 1: 1 + 1 = 2 ≥ 2. Левая скобка истинна при любых натуральных x и y, поэтому подходит любое A, даже 0.');
  var con = conBox(s, [32, 400, 560, 120], 2);
  var fc = fixCode(s, { st: S2.fixA, g: [32, 96, 560], opts: [['0', '1']],
    lines: ['for A in range(⟦0⟧, 100):', '    if all(x + y >= 2 or x < A', '           for x in range(1, 300)', '           for y in range(1, 300)):', '        print(A)', '        break'],
    onToggle: function () { con.clear(); },
    run: async function (c, v) {
      con.clear();
      fc.mark(1); await wait(c, 400); fc.mark(2); await wait(c, 500); fc.mark(5); con.print(v[0]); await wait(c, 400); fc.mark(null);
      log.clear('', 'Почему так');
      if (v[0] === '0') { log.add('Программа напечатала 0. Но 0 не натуральное число, а спрашивают натуральное A. Нажмите на начало перебора A в коде и поменяйте его.', 'bad', 'Пока не то'); return false; }
      log.add('Верно: наименьшее натуральное A - это 1. Начало перебора A тоже берём из условия ✅', 'good', 'Верно');
      return true;
    } });
  return { btn: fc.btn, play: fc.play };
}
function b6(s) {
  return review(s, S2, [
    { q: '«При любых натуральных x» - как перебирать x?', opts: ['range(0, 300)', 'range(1, 300)', 'Неважно'], ok: 1, why: { 0: 'Ноль не натуральное число.', 2: 'Лишний ноль может изменить ответ, как с парой (4, 0).' },
      title: 'Читаем условие', learned: 'Неотрицательные - с 0, натуральные и положительные - с 1.', ig: IG2.words },
    { q: 'Почему важно, с какого числа начинать?', opts: ['Программа будет работать медленнее', 'Лишнее или пропущенное значение меняет ответ', 'Иначе будет ошибка'], ok: 1, why: { 0: 'Одно значение на скорость не влияет.', 2: 'Ошибки обычно нет, просто ответ получается другим.' },
      title: 'Ноль меняет ответ', learned: 'Пара с нулём дала ответ 5 вместо 4.', ig: IG2.zero },
    { q: 'Спрашивают наименьшее натуральное A. С чего начать перебор A?', opts: ['range(0, 1000)', 'range(1, 1000)', 'range(1000, 0, -1)'], ok: 1, why: { 0: 'Тогда можно получить ответ 0, а он не натуральный.', 2: 'Это перебор сверху вниз - он для наибольшего A.' },
      title: 'A тоже', learned: 'Начало перебора A тоже берём из условия.', ig: IG2.aone }
  ]);
}
LESSONS[1].state = S2;
LESSONS[1].steps = [
  { name: 'Обзор', build: b1 },
  { name: 'Слова условия', build: b2, done: pending(S2, 'words') },
  { name: 'Ноль меняет ответ', build: b3, done: pending(S2, 'zero') },
  { name: 'Исправьте программу', build: b4, done: pending(S2, 'fix') },
  { name: 'Начало A', build: b5, done: pending(S2, 'fixA') },
  { name: 'Итоги', build: b6, done: function () { return LESSONS[1].fin; } }
];

/* ================= Урок 3: ДЕЛ ================= */
var X12 = range(1, 12);
var DEL = function (x, A) { return !(x % 2 === 0 && x % 3 === 0) || x % A === 0; };
var DEL_SPEC = { size: 12, names: ['Левая часть', 'Правая часть'], parts: [
  { paren: false, b: ['ДЕЛ(', { v: 'x' }, ', 2) ∧ ДЕЛ(', { v: 'x' }, ', 3)'], f: function (e) { return e.x % 2 === 0 && e.x % 3 === 0; } }, ' → ',
  { paren: false, b: ['ДЕЛ(', { v: 'x' }, ', ', { v: 'A' }, ')'], f: function (e) { return e.x % e.A === 0; } }], total: function (v) { return !v[0] || v[1]; },
  why: function (v, r) { return v[0] ? (r ? 'Левая часть истинна и правая тоже, поэтому импликация истинна.' : 'Левая часть истинна, а правая ложна. Это единственный случай, когда импликация ложна.') : 'Левая часть ложна, поэтому импликация истинна при любой правой части.'; } };
var DEL_PY = '(x % 2 == 0 and x % 3 == 0) <= (x % A == 0)';
var S3 = { pick: { A: 4, seen: {}, tried: {}, done: false }, dots: { m: 4, tried: {}, done: false }, zero: { done: false }, rev: 0 };
function dotsIg(n, k) { var r = ''; for (var i = 0; i < n; i++) { var g = Math.floor(i / k), left = i >= Math.floor(n / k) * k; r += '<circle cx="' + (16 + i * 11 + g * 4) + '" cy="40" r="4.5" fill="' + (left ? '#ffb3c1' : '#7fdca4') + '" stroke="#141a2a" stroke-width="1.5"/>'; } return r; }
var IG3 = {
  rem: ig(dotsIg(14, 3) + '<text x="89" y="80" text-anchor="middle" style="font-size:13px">14 = 3 · 4 + 2</text><text x="89" y="104" text-anchor="middle" style="font-size:12px;fill:#e11d48">ДЕЛ(14, 3) - ложь</text>'),
  py: ig('<text x="89" y="34" text-anchor="middle" style="font-size:13px">ДЕЛ(x, 2)</text>' + ARROW.replace(/46/g, '50') + '<text x="89" y="88" text-anchor="middle" style="font-size:13px;fill:#2f5bd3">x % 2 == 0</text>'),
  pick: ig('<text x="10" y="24" style="font-size:11px">A = 6</text>' + cellsIg(16, 'gggggggggggg', 52, 9, 1.5, 18) + '<text x="10" y="64" style="font-size:11px">A = 4</text>' + cellsIg(56, 'gggggrgggggg', 52, 9, 1.5, 18) + '<text x="89" y="110" text-anchor="middle" style="font-size:12px">наибольшее A = 6</text>')
};
var TILES3 = [
  { title: 'Делится без остатка', text: 'n делится на m, если остаток равен нулю.', ig: IG3.rem, go: 1 },
  { title: 'ДЕЛ в Python', text: 'ДЕЛ(x, 2) записываем как x % 2 == 0.', ig: IG3.py, go: 2 },
  { title: 'Подбираем A', text: 'Как раньше: клетки x, ползунок, программа.', ig: IG3.pick, go: 5 }
];
function c1(s) {
  return ovw(s, mark('Обозначим через ДЕЛ(n, m) утверждение «натуральное число n делится без остатка на натуральное число m».') + ' Для какого наибольшего натурального числа A формула <span class="m">(ДЕЛ(x, 2) ∧ ДЕЛ(x, 3)) → ДЕЛ(x, A)</span> тождественно истинна при любом натуральном x?', TILES3);
}
// точки n штук; группы по k обводятся по очереди, остаток краснеет
function dotRow(svg, y, n, k, gap) {
  gap = gap || 46;
  var dots = [], boxes = [], g = S('g', {}, svg), full = Math.floor(n / k);
  for (var i = 0; i < n; i++) {
    var grp = Math.floor(i / k), x = 20 + i * gap * 0.62 + grp * gap * 0.3;
    dots.push(S('circle', { cx: x, cy: y, r: 9, fill: '#eef0f4', stroke: '#141a2a', 'stroke-width': 2 }, g));
  }
  for (var b = 0; b < full; b++) {
    var x0 = +dots[b * k].getAttribute('cx') - 15, x1 = +dots[b * k + k - 1].getAttribute('cx') + 15;
    boxes.push(S('rect', { x: x0, y: y - 17, width: x1 - x0, height: 34, rx: 10, fill: 'none', stroke: '#2f5bd3', 'stroke-width': 2.5, opacity: 0 }, g));
  }
  var cap = T(svg, 20, y + 36, '', { style: 'font-size:15px;fill:#141a2a' });
  return {
    reset: function () { dots.forEach(function (d) { d.setAttribute('fill', '#eef0f4'); }); boxes.forEach(function (b) { b.setAttribute('opacity', 0); }); cap.textContent = ''; },
    play: async function (c, ms) {
      for (var b = 0; b < full; b++) { boxes[b].setAttribute('opacity', 1); for (var j = 0; j < k; j++) dots[b * k + j].setAttribute('fill', '#7fdca4'); cap.textContent = 'групп по ' + k + ': ' + (b + 1); await wait(c, ms); }
      for (var r = full * k; r < n; r++) dots[r].setAttribute('fill', '#ffb3c1');
      cap.textContent = n + ' = ' + k + ' · ' + full + ' + ' + (n % k) + ', остаток ' + (n % k);
    }
  };
}
function c2(s) {
  hd(s, 'Что значит «делится без остатка»?', 'Разложим предметы на группы. Если ничего не осталось, число делится.');
  var p = key(panel(s, 32, 96, 896, 290, '', 'Делим на группы по 3'), 'calc');
  var svg = S('svg', { width: 880, height: 260, viewBox: '0 0 880 260', class: 'gr' }, p); svg.style.left = '8px'; svg.style.top = '22px';
  T(svg, 20, 18, '14 предметов', { style: 'font-size:13px;fill:#566076' }); T(svg, 20, 140, '12 предметов', { style: 'font-size:13px;fill:#566076' });
  var r1 = dotRow(svg, 56, 14, 3), r2 = dotRow(svg, 178, 12, 3);
  var btn = key(sbtn(s, 32, 410, 220, 'Разложить'), 'btn');
  var log = logNote(s, '', 'Остаток', [276, 400, 652, 120]);
  function start() { r1.reset(); r2.reset(); log.clear('', 'Остаток'); log.add('Остаток - это то, что не поместилось в целые группы.'); }
  start();
  return { btn: btn, play: async function (c) {
    start();
    await r1.play(c, 550);
    log.add('14 по 3: осталось 2 предмета, поэтому ДЕЛ(14, 3) - ложь.');
    await wait(c, 900);
    await r2.play(c, 350);
    log.add('12 по 3: не осталось ничего, поэтому ДЕЛ(12, 3) - истина. <b>ДЕЛ(n, m)</b> истинно, когда остаток от деления n на m равен нулю.', 'good', 'ДЕЛ(n, m)');
  } };
}
function c3(s) {
  hd(s, 'ДЕЛ в Python', 'Остаток от деления в Python - это знак %. «Остаток равен нулю» записываем как % … == 0.');
  var p = key(panel(s, 32, 96, 896, 240, '', 'Переводим'), 'calc');
  var rowsD = [['ДЕЛ(x, 2)', 'x % 2 == 0', 'x делится на 2'], ['¬ДЕЛ(x, 5)', 'x % 5 != 0', 'x не делится на 5'], ['ДЕЛ(36, x)', '36 % x == 0', '36 делится на x']];
  var tab = at(H('div', 'wtab', '<div class="wh">В условии</div><div class="wh">В Python</div><div class="wh">Читаем</div>' + rowsD.map(function (r, i) {
    return '<div class="wr m" data-r="' + i + '">' + r[0] + '</div><div class="wr" data-r="' + i + '"><span class="code1">' + py(r[1]) + '</span></div><div class="wr" data-r="' + i + '">' + r[2] + '</div>'; }).join(''), p), 20, 34);
  tab.style.gridTemplateColumns = '200px 220px 1fr';
  var btn = key(sbtn(s, 32, 360, 220, 'Перевести'), 'btn');
  var cp = key(panel(s, 276, 360, 652, 160, 'appear', 'Можно короче'), 'code');
  var cb = at(H('div', 'code1 abs', py('def d(n, m):') + '<br>' + py('    return n % m == 0'), cp), 16, 28); cb.style.whiteSpace = 'pre';
  var ct = at(H('div', 'txt2', 'Если ДЕЛ встречается много раз, то можно создать функцию для проверки делимости. Тогда <span class="m">d(x, 2)</span> - то же самое, что <span class="m">x % 2 == 0</span>.', cp), 300, 22); ct.style.width = '336px';
  function rowsOf(i) { return tab.querySelectorAll('[data-r="' + i + '"]'); }
  function start() { for (var i = 0; i < 3; i++) rowsOf(i).forEach(function (e) { e.classList.remove('in'); }); cp.classList.remove('in'); }
  start();
  return { btn: btn, play: async function (c) {
    start();
    for (var i = 0; i < 3; i++) {
      rowsOf(i)[0].classList.add('in'); await wait(c, 500);
      rowsOf(i)[1].style.transform = 'none';
      await drag(c, s, rowsOf(i)[0], rowsOf(i)[1].querySelector('.code1'), py(rowsD[i][1]), 'code1', 650);
      rowsOf(i)[1].classList.add('in'); rowsOf(i)[2].classList.add('in'); await wait(c, 700);
    }
    cp.classList.add('in');
  } };
}
// предметы n штук, разложенные по группам из m: группы раздвинуты, остаток красный
function groupRow(svg, y, n) {
  var g = S('g', {}, svg), dots = [];
  for (var i = 0; i < n; i++) dots.push(S('circle', { cx: 0, cy: y, r: 8, stroke: '#141a2a', 'stroke-width': 2 }, g));
  var cap = T(svg, 14, y + 30, '', { style: 'font-size:15px;fill:#141a2a' });
  return { set: function (m) {
    var full = Math.floor(n / m) * m, r = n % m;
    dots.forEach(function (d, i) {
      d.setAttribute('cx', 22 + i * 22 + Math.floor(i / m) * 12);
      d.setAttribute('fill', i < full ? (Math.floor(i / m) % 2 ? '#a8e6bf' : '#7fdca4') : '#ffb3c1');
    });
    cap.textContent = n + ' = ' + m + ' · ' + Math.floor(n / m) + ' + ' + r + ':  ' + Math.floor(n / m) + ' групп, остаток ' + r;
    cap.style.fill = r ? '#e11d48' : '#147b40';
  } };
}
function c4(s) {
  hd(s, 'Разложите сами', 'm - размер группы: столько предметов кладём в одну группу. Делить 12 на m - значит раскладывать 12 предметов по группам из m. Найдите наибольшее m, на которое без остатка делятся и 12, и 18.');
  var st = S3.dots;
  var p = key(panel(s, 32, 96, 600, 236, '', 'Предметы'), 'calc');
  var svg = S('svg', { width: 584, height: 206, viewBox: '0 0 584 206', class: 'gr' }, p); svg.style.left = '8px'; svg.style.top = '22px';
  T(svg, 14, 12, '12 предметов', { style: 'font-size:13px;fill:#566076' }); T(svg, 14, 112, '18 предметов', { style: 'font-size:13px;fill:#566076' });
  var r12 = groupRow(svg, 40, 12), r18 = groupRow(svg, 140, 18);
  var pyp = key(panel(s, 656, 96, 272, 236, '', 'То же в Python'), 'code');
  var code = at(H('div', 'code1 abs', '', pyp), 14, 26);
  var out = at(H('div', 'con abs pyout', '', pyp), 14, 118); out.style.width = '244px';
  var del = at(H('div', 'txt2 delt', '', pyp), 14, 178); del.style.width = '244px';
  var mp = key(panel(s, 32, 352, 896, 70, '', 'Размер группы m: нажмите на число'), 'm');
  var track = at(H('div', 'bp-track', range(1, 9).map(function (m) { return '<button type="button" data-m="' + m + '">' + m + '</button>'; }).join(''), mp), 18, 18); track.style.right = '18px';
  var q = NOTE(s, 'warn', 'Найдите', '', [32, 442, 896, 78]);
  q.t.innerHTML = '<div class="qrow"><button type="button" class="qt wide ans"></button><div class="fb"></div></div>';
  var ans = q.t.querySelector('.ans'), fb = q.t.querySelector('.fb');
  function both(m) { return 12 % m === 0 && 18 % m === 0; }
  function draw() {
    var m = st.m;
    r12.set(m); r18.set(m);
    code.innerHTML = py('m = ' + m) + '<br>' + py('print(12 % m)') + '<br>' + py('print(18 % m)');
    out.innerHTML = '<div>' + (12 % m) + '</div><div>' + (18 % m) + '</div>';
    del.innerHTML = 'ДЕЛ(12, ' + m + ') - ' + (12 % m ? '<b class="no">ложь</b>' : '<b class="ok">истина</b>') + '<br>ДЕЛ(18, ' + m + ') - ' + (18 % m ? '<b class="no">ложь</b>' : '<b class="ok">истина</b>');
    track.querySelectorAll('button').forEach(function (b) { var v = +b.dataset.m; b.className = (v === m ? 'on ' : '') + (st.tried[v] ? (both(v) ? 't' : 'f') : ''); });
    ans.innerHTML = st.done ? 'Ответ: m = 6 ✅' : 'Это ответ: m = ' + m; ans.disabled = !!st.done; ans.className = 'qt wide ans' + (st.done ? ' yes' : '');
  }
  track.querySelectorAll('button').forEach(function (b) { b.onclick = function () { st.m = +b.dataset.m; st.tried[st.m] = true; fb.innerHTML = ''; draw(); }; });
  var RIGHT = '<b>Верно!</b> 12 % 6 и 18 % 6 равны 0. А 7, 8 и 9 уже не делят 12 без остатка.';
  ans.onclick = function () {
    var m = st.m; st.tried[m] = true;
    if (m === 6) { st.done = true; setRole(q.p, 'good', 'Верно'); fb.innerHTML = RIGHT; renderBar(); }
    else { ans.classList.remove('no'); void ans.offsetWidth; ans.classList.add('no'); fb.innerHTML = both(m) ? 'При m = ' + m + ' остатка нет, но есть m побольше.' : 'При m = ' + m + ' остаток есть: посмотрите на красные предметы.'; }
    draw(); fitTexts(s);
  };
  if (st.done) { setRole(q.p, 'good', 'Верно'); fb.innerHTML = RIGHT; }
  draw();
  return {};
}
function c5(s) {
  hd(s, 'Подставим A = 4', 'Как в уровне 1: подставляем A и каждое x, считаем, красим клетку. Первое x разберём по шагам.');
  var pic = rowsPic(s, { xs: X12, ex: DEL, spec: DEL_SPEC, A: 4, cpw: 600, probe: function () { return 6; } });
  var row = pic.row, sub = pic.sub;
  var btn = BTN(s, 'Подставить A', 656, 96, 272);
  var nt = NOTE(s, '', 'План', '', [656, 166, 272, 120]);
  var step = stepper(btn, 5), say = function (h) { nt.set('key', 'Что происходит', h); };
  var PLAN = 'Начнём с x = 6: оно делится и на 2, и на 3.';
  function start() { step.reset(); row.setA(4); row.focusX(null); sub.setA(4); sub.clear(); nt.set('', 'План', PLAN); }
  start();
  return { btn: btn, play: async function (c) {
    start();
    var order = [6].concat(X12.filter(function (x) { return x !== 6; }));
    for (var i = 0; i < order.length; i++) {
      var x = order[i], first = i === 0, slow = first || x === 12 || x === 1;
      row.focusX(x);
      var r = await sub.run(c, s, { env: { A: 4, x: x }, src: { x: row.num[x], A: first ? row.lab : null }, slow: slow, known: !first, step: first ? step : null, say: first ? say : null });
      if (first) { await step(c, 'Покрасить клетку'); await drag(c, s, sub.result(), row.cells[x], r ? 'истина' : 'ложь', 'flyv ' + (r ? 't' : 'f'), 500); }
      else if (slow) await glow(c, [sub.result(), row.cells[x]]);
      row.cell(x, r);
      await wait(c, slow ? 500 : 200);
    }
    row.focusX(null); row.done(false);
    nt.set('bad', 'Вывод', 'При x = 6 ложь: 6 делится на 2 и на 3, но не делится на 4. Значит, A = 4 не подходит.');
  } };
}
function c6(s) {
  hd(s, 'Наибольшее A', 'Двигайте A ползунком. Нажмите на клетку, чтобы проверить её x.');
  sliderQuiz(s, { st: S3.pick, min: 1, max: 12, kind: 'max', opts: [3, 6, 12], ok: 6, qg: [656, 96, 272, 190],
    q: 'Поставьте ползунком наибольшее A, при котором красных клеток нет, и нажмите «Это ответ».', right: 'x, которые делятся на 2 и на 3, - это 6, 12, 18, … Все они делятся на 6, а на большее число 6 уже не делится.',
    good: function (A) { return X12.every(function (x) { return DEL(x, A); }); },
    pic: function (s) { return rowsPic(s, { xs: X12, ex: DEL, spec: DEL_SPEC, A: S3.pick.A, cpw: 600, probe: function () { return 6; } }); } });
  return {};
}
function c7(s) {
  hd(s, 'Что будет, если перебирать A с нуля?', 'Эта программа печатает все подходящие A, начиная с нуля. Запустите её и посмотрите, что произойдёт.');
  var con = conBox(s, [616, 96, 312, 168], 4); con.box.classList.add('sm13');
  var cp = key(panel(s, 32, 346, 560, 174, '', 'Считаем при A = 0, x = 1'), 'calc');
  var ls = [0, 1, 2].map(function (i) { return at(H('div', 'code1 abs', '', cp), 16, 28 + i * 46); });
  var log = logNote(s, '', 'Что случилось', [616, 284, 312, 236]);
  function clearCalc() { ls.forEach(function (l) { l.style.visibility = 'hidden'; }); }
  clearCalc();
  var fc = fixCode(s, { st: S3.zero, g: [32, 96, 560], opts: [['0', '1']],
    lines: ['for A in range(⟦0⟧, 13):', '    if all((x % 2 == 0 and x % 3 == 0) <= (x % A == 0)', '           for x in range(1, 13)):', '        print(A)'],
    onToggle: function () { con.clear(); clearCalc(); },
    run: async function (c, v) {
      con.clear(); clearCalc(); log.clear('', 'Что случилось');
      fc.mark(1); await wait(c, 500); fc.mark(2);
      if (v[0] === '0') {
        ls[0].innerHTML = py('(x % 2 == 0 and x % 3 == 0) <= (x % A == 0)'); ls[0].style.visibility = ''; await wait(c, 900);
        ls[1].innerHTML = py('(1 % 2 == 0 and 1 % 3 == 0) <= (') + '<span class="zerr">' + py('1 % 0') + '</span>' + py(' == 0)'); ls[1].style.visibility = ''; await wait(c, 1100);
        ls[2].innerHTML = py('(False and False) <= (') + '<span class="zerr">' + py('1 % 0') + '</span>' + py(' == 0)') + '   💥'; ls[2].style.visibility = ''; await wait(c, 900);
        ['Traceback (most recent call last):', '  ...', 'ZeroDivisionError:', 'integer modulo by zero'].forEach(function (l) { con.print(l); });
        con.box.querySelectorAll('div').forEach(function (d, i) { if (i >= 2) d.className = 'errl'; });
        fc.mark(null);
        log.add('При A = 0 нужно посчитать 1 % 0, а на ноль делить нельзя. Python останавливается с ошибкой ZeroDivisionError. Нажмите на начальное значение перебора A и поменяйте его.', 'bad', 'Ошибка');
        return false;
      }
      var found = [];
      for (var A = 1; A <= 12; A++) { fc.mark(2); await wait(c, 120); if (X12.every(function (x) { return DEL(x, A); })) { found.push(A); fc.mark(4); con.print(String(A)); await wait(c, 300); } }
      fc.mark(null);
      log.add('Подходят A = ' + found.join(', ') + '. Наибольшее из них - 6. Всё, на что делим, перебираем с 1 ✅', 'good', 'Работает');
      return true;
    } });
  return { btn: fc.btn, play: fc.play };
}
var PROG_DEL = ['for A in range(12, 0, -1):', '    if all(' + DEL_PY + ' for x in range(1, 13)):', '        print(A)', '        break'];
function c8(s) {
  return progRun(s, { title: 'Программа целиком', lead: 'Ищем наибольшее A, поэтому идём сверху вниз и до нуля не доходим. Импликацию → пишем через &lt;=, как в задании 2.', lines: PROG_DEL, fresh: [0, 1],
    As: range(1, 12).reverse(), pic: 'row', xs: X12, ex: DEL, agg: 'all',
    cells: function (A) { return X12.map(function (x) { var v = DEL(x, A); return { k: x, v: v, ok: v }; }); },
    editor: PROG_DEL.join('\n').replace('range(12, 0, -1)', 'range(1000, 0, -1)').replace('range(1, 13)', 'range(1, 10000)') + '\n',
    notes: ['range(12, 0, -1) даёт 12, 11, …, 1: сверху вниз, и ноль не входит.', 'Первое подходящее A сверху - наибольшее. Печатаем и break.', 'Ответ: <b>6</b> ✅'] });
}
function c9(s) {
  return defSlide(s, { title: 'Определения: остаток и функция d', cards: [
    { name: 'Остаток %', head: 'n % m', rows: [['Принимает', 'Два целых числа n и m, m не ноль.'], ['Возвращает', 'Остаток от деления n на m: число от 0 до m − 1.'], ['ДЕЛ(n, m)', 'Истинно, когда n % m == 0.']], ex: ['14 % 3', '2'] },
    { name: 'Своя функция', head: 'def d(n, m):\n    return n % m == 0', rows: [['Что это', 'Короткое имя для проверки «n делится на m».'], ['Принимает', 'Два числа n и m.'], ['Возвращает', 'True, если n делится на m без остатка, иначе False.']], ex: ['d(12, 3)', 'True'] }
  ] });
}
function c10(s) {
  return review(s, S3, [
    { q: 'Когда ДЕЛ(n, m) истинно?', opts: ['Когда n больше m', 'Когда остаток от деления n на m равен 0', 'Когда n чётное'], ok: 1, why: { 0: 'Важно не сравнение, а остаток.', 2: 'Чётность - это только деление на 2.' },
      title: 'Делится без остатка', learned: 'n делится на m, если остаток равен нулю.', ig: IG3.rem },
    { q: 'Как записать ¬ДЕЛ(x, 7) в Python?', opts: ['x % 7 == 0', 'x % 7 != 0', 'x / 7 != 0'], ok: 1, why: { 0: 'Это само ДЕЛ(x, 7), без отрицания.', 2: '/ - обычное деление, а нам нужен остаток %.' },
      title: 'ДЕЛ в Python', learned: 'ДЕЛ(x, m) - это x % m == 0.', ig: IG3.py },
    { q: 'Почему A в ДЕЛ(x, A) не перебирают с нуля?', opts: ['Ноль не подходит по условию', 'x % 0 - деление на ноль, будет ошибка', 'Так быстрее'], ok: 1, why: { 0: 'Главное другое: программа просто упадёт.', 2: 'Скорость тут ни при чём.' },
      title: 'Подбираем A', learned: 'Всё, на что делим, перебираем с 1.', ig: IG3.pick }
  ]);
}
LESSONS[2].state = S3;
LESSONS[2].steps = [
  { name: 'Обзор', build: c1 },
  { name: 'Остаток', build: c2 },
  { name: 'ДЕЛ в Python', build: c3 },
  { name: 'Разложите сами', build: c4, done: pending(S3, 'dots') },
  { name: 'A = 4', build: c5 },
  { name: 'Наибольшее A', build: c6, done: pending(S3, 'pick') },
  { name: 'A с нуля', build: c7, done: pending(S3, 'zero') },
  { name: 'Программа', build: c8 },
  { name: 'Определения', build: c9 },
  { name: 'Итоги', build: c10, done: function () { return LESSONS[2].fin; } }
];

/* ================= Урок 4: отрезок B ================= */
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
LESSONS[3].state = S4;
LESSONS[3].steps = [
  { name: 'Обзор', build: d1 },
  { name: 'x ∈ B', build: d2 },
  { name: 'В Python', build: d3 },
  { name: 'Запишите сами', build: d4, done: pending(S4, 'build') },
  { name: 'Наименьшее A', build: d5, done: pending(S4, 'pick') },
  { name: 'Программа', build: d6 },
  { name: 'Итоги', build: d7, done: function () { return LESSONS[3].fin; } }
];

/* ================= Урок 5: поразрядная конъюнкция ================= */
var X16 = range(0, 15);
var BIT = function (x, A) { return (x & 5) === 0 || (x & A) !== 0; };
var BIT_SPEC = { size: 14, w: 2, names: ['Левая часть', 'Правая часть'], parts: [
  { b: [{ c: [{ v: 'x' }, ' & 5'], f: function (e) { return e.x & 5; } }, ' ≠ 0'], f: function (e) { return (e.x & 5) !== 0; } }, '→',
  { b: [{ c: [{ v: 'x' }, ' & ', { v: 'A' }], f: function (e) { return e.x & e.A; } }, ' ≠ 0'], f: function (e) { return (e.x & e.A) !== 0; } }], total: function (v) { return !v[0] || v[1]; },
  why: function (v, r) { return v[0] ? (r ? 'Обе части истинны: импликация истинна.' : 'Левая часть истинна, а правая ложна: импликация ложна.') : 'Левая часть ложна, поэтому импликация истинна.'; } };
var S5 = { pick: { A: 4, seen: {}, tried: {}, done: false }, and: { a: 1, b: 0, seen: {}, done: false }, binw: { bits: 0, step: 0, done: false }, pad: { col: 0, picked: {}, done: false }, rev: 0 };
function bin(n) { return ('0000' + n.toString(2)).slice(-4); }
// столбики разрядов: a, b и результат a & b
function bitsTable(p, left, top, a, b) {
  var h = '<div class="bn"></div>' + [8, 4, 2, 1].map(function (w) { return '<div class="bh">' + w + '</div>'; }).join('');
  function rowHtml(name, n, cls) { return '<div class="bn" data-n="' + cls + '">' + name + '</div>' + bin(n).split('').map(function (d, i) { return '<div class="bc' + (d === '1' ? ' one' : '') + '" data-' + cls + '="' + i + '">' + d + '</div>'; }).join(''); }
  h += rowHtml(a, a, 'a') + rowHtml(b, b, 'b') + '<div class="bline"></div>' + '<div class="bn" data-n="r"></div>' + [0, 1, 2, 3].map(function (i) { return '<div class="bc off" data-r="' + i + '"></div>'; }).join('');
  var e = at(H('div', 'bitg', h, p), left, top); e.style.gridTemplateColumns = '90px repeat(4, 40px)';
  var q = function (k, i) { return e.querySelector('[data-' + k + '="' + i + '"]'); };
  var api = { el: e, a: a, b: b };
  api.set = function (na, nb) {
    api.a = na; api.b = nb;
    e.querySelector('[data-n="a"]').textContent = na; e.querySelector('[data-n="b"]').textContent = nb;
    bin(na).split('').forEach(function (d, i) { q('a', i).textContent = d; q('a', i).className = 'bc' + (d === '1' ? ' one' : ''); });
    bin(nb).split('').forEach(function (d, i) { q('b', i).textContent = d; q('b', i).className = 'bc' + (d === '1' ? ' one' : ''); });
    api.reset();
  };
  api.reset = function () { for (var i = 0; i < 4; i++) { q('r', i).className = 'bc off'; q('r', i).textContent = ''; } e.querySelector('[data-n="r"]').textContent = ''; };
  api.play = async function (c, ms) {
    var A = bin(api.a), B = bin(api.b);
    for (var i = 0; i < 4; i++) {
      q('a', i).classList.add('on'); q('b', i).classList.add('on'); await wait(c, ms);
      var one = A[i] === '1' && B[i] === '1';
      q('r', i).className = 'bc ' + (one ? 't' : 'f'); q('r', i).textContent = one ? '1' : '0';
      await wait(c, ms * 0.6);
      q('a', i).classList.remove('on'); q('b', i).classList.remove('on');
    }
    e.querySelector('[data-n="r"]').textContent = '= ' + (api.a & api.b);
  };
  return api;
}
var IG5 = {
  bits: ig('<text x="40" y="24" style="font-size:14px">1101</text><text x="40" y="48" style="font-size:14px">0101</text><path d="M36 60h60" stroke="#141a2a" stroke-width="2"/><text x="40" y="78" style="font-size:14px;fill:#147b40">0101</text><text x="110" y="78" style="font-size:12px">= 5</text><text x="10" y="36" style="font-size:16px">&amp;</text>'),
  nz: ig(cellsIg(30, 'nggggggnggggggg', 8, 10, 1.5, 22).replace(/class="g"/g, 'class="g"') + '<text x="89" y="90" text-anchor="middle" style="font-size:12px">x &amp; 5 ≠ 0</text>'),
  br: ig('<text x="89" y="34" text-anchor="middle" style="font-size:11px;fill:#e11d48">x&amp;5 != 0 &lt;= x&amp;A != 0</text><text x="89" y="62" text-anchor="middle" style="font-size:12px">↓</text><text x="89" y="92" text-anchor="middle" style="font-size:10.5px;fill:#147b40">((x&amp;5) != 0) &lt;= ((x&amp;A) != 0)</text>')
};
var TILES5 = [
  { title: 'Разряд за разрядом', text: 'and для каждой пары двоичных цифр.', ig: IG5.bits, go: 3 },
  { title: 'x & 5 ≠ 0', text: 'У x есть единица там, где она есть у 5.', ig: IG5.nz, go: 4 },
  { title: 'Скобки в Python', text: 'Каждую часть импликации - в скобки.', ig: IG5.br, go: 5 }
];
function e1(s) {
  return ovw(s, mark('Обозначим через m &amp; n поразрядную конъюнкцию неотрицательных целых чисел m и n.') + ' Для какого наименьшего неотрицательного целого числа A формула <span class="m">(x &amp; 5 ≠ 0) → (x &amp; A ≠ 0)</span> тождественно истинна при любом неотрицательном целом x?', TILES5);
}
function e2(s) {
  hd(s, 'Вспомним and', 'and истинно, только когда истинны обе части. Нажимайте на a и b, чтобы менять их: в таблице справа подсветится нужная строка. Попробуйте все четыре сочетания.');
  var st = S5.and;
  var p = key(panel(s, 32, 96, 560, 250, '', 'a and b'), 'calc');
  var box = at(H('div', 'andbox', '<button type="button" class="abit" data-k="a"></button><span class="aop">and</span><button type="button" class="abit" data-k="b"></button><span class="aop">=</span><div class="abit res"></div>', p), 30, 50);
  at(H('div', 'txt2 dim', 'В Python True - это 1, а False - это 0. Под каждым значением подписана цифра.', p), 30, 196).style.width = '500px';
  var tp = key(panel(s, 616, 96, 312, 250, '', 'Таблица and'), 'line');
  var tab = at(H('div', 'atab', '<div class="ah">a</div><div class="ah">b</div><div class="ah">a and b</div><div class="ah"></div>' + ['1,1', '1,0', '0,1', '0,0'].map(function (k) { var v = k.split(',').map(Number), r = v[0] && v[1]; return '<div data-k="' + k + '">' + v[0] + '</div><div data-k="' + k + '">' + v[1] + '</div><div data-k="' + k + '" class="' + (r ? 't' : 'f') + '">' + r + '</div><div data-k="' + k + '" class="mk">✓</div>'; }).join(''), tp), 24, 34);
  var log = logNote(s, '', 'Вывод', [32, 370, 896, 150]);
  function cell(v) { return '<b>' + (v ? 'True' : 'False') + '</b><i>' + (v ? 1 : 0) + '</i>'; }
  function draw() {
    box.querySelector('[data-k="a"]').innerHTML = cell(st.a); box.querySelector('[data-k="a"]').className = 'abit ' + (st.a ? 't' : 'f');
    box.querySelector('[data-k="b"]').innerHTML = cell(st.b); box.querySelector('[data-k="b"]').className = 'abit ' + (st.b ? 't' : 'f');
    var r = st.a && st.b; box.querySelector('.res').innerHTML = cell(r); box.querySelector('.res').className = 'abit res ' + (r ? 't' : 'f');
    tab.querySelectorAll('[data-k]').forEach(function (c) { c.classList.toggle('cur', c.dataset.k === st.a + ',' + st.b); c.classList.toggle('seen', !!st.seen[c.dataset.k]); });
    if (Object.keys(st.seen).length === 4) {
      log.put('and даёт 1 только в одном случае: 1 and 1 = 1. Во всех остальных - 0. Дальше True пишем как 1, а False как 0.', 'good', 'Вывод');
      if (!st.done) { st.done = true; renderBar(); }
    } else log.put('Попробовано сочетаний: ' + Object.keys(st.seen).length + ' из 4.', '', 'Вывод');
  }
  box.querySelectorAll('button.abit').forEach(function (b) { b.onclick = function () { st[b.dataset.k] = st[b.dataset.k] ? 0 : 1; st.seen[st.a + ',' + st.b] = true; draw(); }; });
  st.seen[st.a + ',' + st.b] = true;
  draw();
  return {};
}
// двоичная запись: ученик сам набирает 13, потом 5, нажимая на разряды
function e3a(s) {
  hd(s, 'Как записать число в двоичной системе', 'Дальше для примера возьмём два числа: 13 и 5. Сами числа ничего не значат, это просто пример. Сначала запишем их в двоичной системе.');
  var st = S5.binw, W = [8, 4, 2, 1], GOAL = [13, 5];
  var p = key(panel(s, 32, 96, 560, 290, '', 'Разряды числа'), 'calc');
  var h = '<div class="bn"></div>' + W.map(function (w) { return '<div class="bh">вес ' + w + '</div>'; }).join('');
  h += '<div class="bn">число</div>' + W.map(function (w, i) { return '<button type="button" class="bc xb tgl" data-i="' + i + '"></button>'; }).join('');
  var grid = at(H('div', 'bitg big', h, p), 30, 40); grid.style.gridTemplateColumns = '90px repeat(4, 70px)';
  grid.querySelectorAll('.xb').forEach(function (b) { b.style.width = '70px'; });
  var sum = at(H('div', 'psum', '', p), 30, 170); sum.style.width = '500px';
  var hint = at(H('div', 'txt2 dim', 'Нажимайте на клетки с цифрами: 0 станет 1, а 1 станет 0.', p), 30, 230); hint.style.width = '500px';
  var log = logNote(s, 'warn', 'Задание', [616, 96, 312, 290]);
  var how = key(panel(s, 32, 406, 896, 114, 'key', 'Как читать двоичную запись'), 'how');
  txt(how, 'У каждого разряда свой вес: 8, 4, 2, 1. Число равно сумме весов тех разрядов, где стоит 1. Например, 1101 = 8 + 4 + 1 = 13.', 22);
  function val() { return W.reduce(function (a, w, i) { return a + (st.bits >> (3 - i) & 1) * w; }, 0); }
  function draw() {
    grid.querySelectorAll('.xb').forEach(function (b, i) { var d = st.bits >> (3 - i) & 1; b.textContent = d; b.className = 'bc xb tgl' + (d ? ' one' : ''); });
    var ws = W.filter(function (w, i) { return st.bits >> (3 - i) & 1; });
    sum.innerHTML = ('000' + st.bits.toString(2)).slice(-4) + ' = ' + (ws.length ? ws.join(' + ') : '0') + ' = <b>' + val() + '</b>';
    var lines = [];
    if (st.step >= 1) lines.push('✅ 13 = 1101 = 8 + 4 + 1');
    if (st.step >= 2) lines.push('✅ 5 = 0101 = 4 + 1');
    if (st.step < 2) lines.push('<b>Наберите число ' + GOAL[st.step] + '</b>: нажимайте на разряды, пока сумма весов не станет ' + GOAL[st.step] + '.');
    else lines.push('Готово: теперь у нас есть двоичные записи обоих чисел.');
    log.put(lines, st.step >= 2 ? 'good' : 'warn', st.step >= 2 ? 'Готово' : 'Задание');
  }
  grid.querySelectorAll('.xb').forEach(function (b) { b.onclick = function () {
    st.bits ^= 1 << (3 - +b.dataset.i);
    if (st.step < 2 && val() === GOAL[st.step]) { st.step++; if (st.step < 2) st.bits = 0; else { st.done = true; renderBar(); } }
    draw();
  }; });
  draw();
  return {};
}
// 13 & 5 руками: столбик за столбиком ученик сам ставит цифру ответа, потом складывает веса единиц
function e3(s) {
  hd(s, '& - это and для каждого разряда', 'Запишем 13 и 5 друг под другом. Поразрядная конъюнкция & делает то же, что and, только в каждом столбике отдельно: and двух цифр столбика. Посчитайте сами.');
  var st = S5.pad, A = 13, B = 5, W = [8, 4, 2, 1], ab = bin(A), bb = bin(B);
  var p = key(panel(s, 32, 96, 560, 330, '', '13 & 5'), 'calc');
  var h = '<div class="bn"></div>' + W.map(function (w, i) { return '<button type="button" class="bh bw" data-w="' + i + '">' + w + '</button>'; }).join('');
  h += '<div class="bn">13</div>' + ab.split('').map(function (d, i) { return '<div class="bc' + (d === '1' ? ' one' : '') + '" data-a="' + i + '">' + d + '</div>'; }).join('');
  h += '<div class="bn">5</div>' + bb.split('').map(function (d, i) { return '<div class="bc' + (d === '1' ? ' one' : '') + '" data-b="' + i + '">' + d + '</div>'; }).join('');
  h += '<div class="bline"></div><div class="bn">13 &amp; 5</div>' + W.map(function (w, i) { return '<div class="bc empty" data-r="' + i + '"></div>'; }).join('');
  var grid = at(H('div', 'bitg big', h, p), 40, 36); grid.style.gridTemplateColumns = '120px repeat(4, 54px)';
  var help = at(H('div', 'txt2 dim', '13 = 1101 и 5 = 0101 - мы набрали их на прошлом шаге. Над столбиками - вес разряда.', p), 40, 286); help.style.width = '500px';
  var q = NOTE(s, 'warn', 'Ваш ход', '', [616, 96, 312, 330]);
  q.t.innerHTML = '<div class="pq"></div><div class="pbtns"><button type="button" class="qt" data-v="0">0</button><button type="button" class="qt" data-v="1">1</button></div><div class="plog"></div>';
  var pq = q.t.querySelector('.pq'), pb = q.t.querySelector('.pbtns'), plog = q.t.querySelector('.plog');
  var ap = key(panel(s, 32, 446, 560, 74, '', 'Ответ в десятичной'), 'out'), sum = at(H('div', 'psum', '', ap), 20, 26);
  var q2 = function (k, i) { return grid.querySelector('[data-' + k + '="' + i + '"]'); };
  function rbit(i) { return ab[i] === '1' && bb[i] === '1' ? 1 : 0; }
  function draw() {
    for (var i = 0; i < 4; i++) {
      var r = q2('r', i), done = i < st.col;
      r.className = 'bc' + (done ? (rbit(i) ? ' t' : ' f') : ' empty') + (i === st.col && st.col < 4 ? ' cur' : ''); r.textContent = done ? rbit(i) : '';
      q2('a', i).classList.toggle('on', i === st.col); q2('b', i).classList.toggle('on', i === st.col);
      grid.querySelector('[data-w="' + i + '"]').className = 'bh bw' + (st.col >= 4 && !st.done ? ' pick' : '') + (st.picked[i] ? ' got' : '');
    }
    plog.innerHTML = range(0, Math.min(st.col, 4) - 1).map(function (i) { return '<div>вес ' + W[i] + ': ' + ab[i] + ' and ' + bb[i] + ' = ' + rbit(i) + '</div>'; }).join('');
    var ws = range(0, 3).filter(function (i) { return st.picked[i]; }).map(function (i) { return W[i]; });
    sum.innerHTML = st.col < 4 ? '<span class="dim">Сначала заполните нижнюю строку.</span>' : '0101 = ' + (ws.length ? ws.join(' + ') : '…') + (st.done ? ' = <b>5</b>, значит 13 &amp; 5 = 5 ✅' : '');
    if (st.col < 4) { pb.style.display = ''; pq.innerHTML = 'Столбик с весом <b>' + W[st.col] + '</b>: у 13 там ' + ab[st.col] + ', у 5 там ' + bb[st.col] + '. Сколько будет ' + ab[st.col] + ' and ' + bb[st.col] + '?'; }
    else if (!st.done) { pb.style.display = 'none'; pq.innerHTML = 'В ответе 0101. Переведём в десятичную: <b>нажмите на веса тех столбиков, где в ответе 1</b>.'; }
    else { pb.style.display = 'none'; pq.innerHTML = '<b>Готово!</b> В ответе остались только те единицы, которые есть у обоих чисел.'; setRole(q.p, 'good', 'Верно'); }
    fitTexts(s);
  }
  pb.querySelectorAll('button').forEach(function (b) { b.onclick = function () {
    if (st.col >= 4) return;
    var v = +b.dataset.v, i = st.col;
    if (v === rbit(i)) { st.col++; draw(); return; }
    b.classList.remove('no'); void b.offsetWidth; b.classList.add('no');
    plog.innerHTML += '<div class="bad">Не так: ' + ab[i] + ' and ' + bb[i] + ' = ' + rbit(i) + (rbit(i) ? ', обе цифры - единицы.' : ': единица получается, только если обе цифры - единицы.') + '</div>';
  }; });
  grid.querySelectorAll('.bw').forEach(function (b) { b.onclick = function () {
    if (st.col < 4 || st.done) return;
    var i = +b.dataset.w;
    if (!rbit(i)) { sum.innerHTML = '<span class="bad">В столбике с весом ' + W[i] + ' в ответе 0: он ничего не добавляет.</span>'; return; }
    st.picked[i] = true;
    if (st.picked[1] && st.picked[3]) { st.done = true; renderBar(); }
    draw();
  }; });
  draw();
  return {};
}
// x & 5 для всех x от 0 до 15: смотрим, где получается ноль; клетка строки открывает своё x
function e4(s) {
  hd(s, 'При каких x выполняется x & 5 ≠ 0?', 'В условии стоит x &amp; 5 ≠ 0. Выясним, при каких x это так: посчитаем x &amp; 5 для каждого x от 0 до 15 так же, как 13 &amp; 5.');
  var p = key(panel(s, 32, 96, 500, 300, '', 'x & 5 по разрядам'), 'calc'), bt = bitsTable(p, 40, 40, 0, 5);
  var btn = BTN(s, 'Посчитать для всех x', 556, 96, 372);
  var log = logNote(s, '', 'Что видно', [556, 166, 372, 230]);
  var lp = key(panel(s, 32, 416, 896, 104, '', 'x & 5 ≠ 0: зелёная - да, красная - нет (нажмите на клетку)'), 'line');
  var row = rowsG(lp, { xs: X16, ex: function (x) { return (x & 5) !== 0; }, cw: 44, h: 64, label: function () { return ''; }, click: function (x) { show(x); } }).add(0, 0);
  function show(x) { bt.set(x, 5); bt.play(ctx(true), 0).catch(swallow); row.focusX(x); }
  function start() { row.setA(0); bt.set(0, 5); log.clear('', 'Что видно'); log.add('Сверху x, под ним 5, внизу x &amp; 5: в каждом столбике and двух цифр.'); }
  start();
  return { btn: btn, play: async function (c) {
    start();
    for (var i = 0; i < X16.length; i++) {
      var x = X16[i], slow = i < 3;
      bt.set(x, 5); row.focusX(x);
      await bt.play(c, slow ? 350 : 0);
      row.cell(x, (x & 5) !== 0); await wait(c, slow ? 900 : 300);
    }
    row.focusX(null);
    log.add('x &amp; 5 = 0 только при x = 0, 2, 8, 10. Их двоичная запись: 0000, 0010, 1000, 1010 - в столбиках с весом 4 и 1 у них нули. А у 5 = 0101 единицы как раз там.');
    await wait(c, 1500);
    log.add('Значит, x &amp; 5 ≠ 0, когда у x есть единица хотя бы в столбике с весом 4 или 1.', 'good', 'Вывод');
  } };
}
function e5(s) {
  hd(s, 'Скобки вокруг частей импликации', 'Импликацию пишем через &lt;=. Но &lt;= в Python - тоже сравнение, и несколько сравнений подряд Python читает как цепочку. Сравним две записи при x = 0, A = 5.');
  var p1 = key(panel(s, 32, 96, 440, 290, 'bad', 'Без скобок'), 'calc'), p2 = key(panel(s, 496, 96, 432, 290, '', 'Со скобками'), 'line');
  var L1 = ['x & 5   !=   0   <=   x & A   !=   0', '  0     !=   0   <=     0     !=   0', '       False and True   and   False', '                 False'];
  var L2 = ['((x & 5) != 0) <= ((x & A) != 0)', '(   0    != 0) <= (   0    != 0)', '    False      <=     False', '              True'];
  var NOTE1 = ['', 'подставили x = 0, A = 5', 'три сравнения через and', ''], NOTE2 = ['', 'подставили x = 0, A = 5', 'посчитали скобки', ''];
  function stack(pp, lines, notes) { return lines.map(function (t, i) { var e = at(H('div', 'code1 abs sm2 calcl', py(t), pp), 16, 30 + i * 62); e.style.whiteSpace = 'pre'; if (notes[i]) at(H('div', 'txt2 dim calcn', notes[i], pp), 18, 30 + i * 62 + 36); return e; }); }
  var e1 = stack(p1, L1, NOTE1), e2 = stack(p2, L2, NOTE2);
  var btn = key(sbtn(s, 32, 406, 220, 'Посчитать'), 'btn');
  var log = logNote(s, '', 'Почему так', [276, 406, 652, 114]);
  function vis(i, on) { [e1[i], e2[i]].forEach(function (e) { e.style.visibility = on ? '' : 'hidden'; if (e.nextSibling && e.nextSibling.classList && e.nextSibling.classList.contains('calcn')) e.nextSibling.style.visibility = on ? '' : 'hidden'; }); }
  function start() { for (var i = 0; i < 4; i++) vis(i, i === 0); log.clear('', 'Почему так'); log.add('При x = 0 левая часть ложна, значит, импликация должна быть истинной.'); }
  start();
  return { btn: btn, play: async function (c) {
    start();
    for (var i = 1; i < 4; i++) { await wait(c, 1100); vis(i, true); }
    log.add('Без скобок Python понял запись как три сравнения через and и получил False. Тогда при x = 0 не подойдёт ни одно A. Поэтому каждую часть импликации всегда берём в скобки.', 'key', 'Правило');
  } };
}
function e6(s) {
  hd(s, 'Наименьшее A', 'Двигайте A ползунком. Нажмите на клетку, чтобы проверить её x.');
  sliderQuiz(s, { st: S5.pick, min: 0, max: 15, kind: 'min', opts: [4, 5, 7], ok: 5,
    q: 'Поставьте ползунком наименьшее A, при котором красных клеток нет, и нажмите «Это ответ».', right: 'A должно задевать и x = 1, и x = 4, значит, в A нужны разряды 1 и 4: A = 0101 = 5.',
    good: function (A) { return X16.every(function (x) { return BIT(x, A); }); },
    pic: function (s) { return rowsPic(s, { xs: X16, ex: BIT, spec: BIT_SPEC, A: S5.pick.A, cw: 44, probe: function () { return 1; } }); } });
  return {};
}
var PROG_BIT = ['for A in range(0, 16):', '    if all(((x & 5) != 0) <= ((x & A) != 0) for x in range(0, 16)):', '        print(A)', '        break'];
function e7(s) {
  return progRun(s, { title: 'Программа целиком', lead: 'Импликация - через &lt;=, каждая её часть в скобках.', lines: PROG_BIT, fresh: [1],
    As: range(0, 15), pic: 'row', xs: X16, ex: BIT, agg: 'all',
    cells: function (A) { return X16.map(function (x) { var v = BIT(x, A); return { k: x, v: v, ok: v }; }); },
    editor: PROG_BIT.join('\n').replace('range(0, 16):', 'range(0, 1000):').replace('range(0, 16))', 'range(0, 10000))') + '\n',
    notes: ['Каждая часть импликации в скобках, иначе Python склеит сравнения в цепочку.', 'При A = 5 все x дают True: печатаем 5 и выходим.', 'Ответ: <b>5</b> ✅'] });
}
function e8(s) {
  return defSlide(s, { title: 'Определение: поразрядная конъюнкция', cards: [
    { name: 'm & n', head: 'm & n', rows: [['Принимает', 'Два целых неотрицательных числа.'], ['Возвращает', 'Число.'], ['Что делает', 'Сравнивает двоичные записи разряд за разрядом. В разряде ответа 1, только если в обоих числах там 1.']], ex: ['13 & 5', '5'] },
    { name: 'Скобки', head: '((x & 5) != 0) <= ((x & A) != 0)', rows: [['Почему', '<= в Python - тоже сравнение. Сравнения подряд Python читает как цепочку через and.'], ['Без скобок', 'a != 0 <= b значит (a != 0) and (0 <= b).'], ['Правило', 'Каждую часть импликации берём в скобки.']], ex: ['0 & 5 != 0 <= 0 & 5 != 0', 'False'] }
  ] });
}
function e9(s) {
  return review(s, S5, [
    { q: 'Чему равно 6 & 3?', opts: ['2', '9', '0'], ok: 0, why: { 1: '9 - это сумма. & сравнивает разряды: 110 и 011.', 2: 'У 110 и 011 есть общая единица в разряде 2.' },
      title: 'Разряд за разрядом', learned: 'В ответе 1 только там, где 1 у обоих чисел.', ig: IG5.bits },
    { q: 'Когда x & 5 ≠ 0?', opts: ['Когда x больше 5', 'Когда у x есть 1 в разряде 4 или 1', 'Когда x нечётное'], ok: 1, why: { 0: 'Важно не сравнение, а общие единицы.', 2: 'Нечётность - это только разряд 1, а у 5 есть ещё разряд 4.' },
      title: 'x & 5 ≠ 0', learned: 'Есть общая единица с 5 хотя бы в одном разряде.', ig: IG5.nz },
    { q: 'Как записать (x & 5 ≠ 0) → (x & A ≠ 0) в Python?', opts: ['((x & 5) != 0) <= ((x & A) != 0)', 'x & 5 != 0 <= x & A != 0', '(x & 5 != 0) and (x & A != 0)'], ok: 0, why: { 1: 'Без скобок Python прочитает это как цепочку сравнений через and.', 2: 'and - это не импликация: при ложной левой части импликация истинна.' },
      title: 'Скобки в Python', learned: 'Каждую часть импликации - в скобки.', ig: IG5.br }
  ]);
}
LESSONS[4].state = S5;
LESSONS[4].steps = [
  { name: 'Обзор', build: e1 },
  { name: 'Вспомним and', build: e2, done: pending(S5, 'and') },
  { name: 'Двоичная запись', build: e3a, done: pending(S5, 'binw') },
  { name: 'Разряды', build: e3, done: pending(S5, 'pad') },
  { name: 'x & 5 ≠ 0', build: e4 },
  { name: 'Скобки', build: e5 },
  { name: 'Наименьшее A', build: e6, done: pending(S5, 'pick') },
  { name: 'Программа', build: e7 },
  { name: 'Определения', build: e8 },
  { name: 'Итоги', build: e9, done: function () { return LESSONS[4].fin; } }
];


export var lessons = lessonsOf(LESSONS);
