// Урок 15a2-xy: Как перебрать все пары x и y, если переменных две?
/* eslint-disable */
import { BTN, H, NOTE, S, T, at, boolTxt, cellsIg, codeP, conBox, ctx, defSlide, drag, ease, fitTexts, glow, guessSlide, hd, ig, key, panel, py, range, renderBar, review, sbtn, setRole, stepper, swallow, tween, txt, wait } from '../engine';
import { boundPick, calc, codeIg, dnd, fixCode, grid2, gridIg, lessonOf, logNote, ovw, progRun, rowsG, rowsPic, sliderQuiz, stripG } from '../kit15';

var LESSON = { key: '15a2-xy', title: 'Как перебрать все пары x и y, если переменных две?', tags: ['Две переменные: x и y'] };
var ARROW = '<path d="M89 46v16M82 55l7 8 7-8" fill="none" stroke="#141a2a" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>';
function pending(S, k) { return function () { return !!S[k].done; }; }
function mark(t) { return '<mark>' + t + '</mark>'; }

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
LESSON.state = S1;
LESSON.steps = [
  { name: 'Обзор', build: a1 },
  { name: 'Пара чисел', build: a2 },
  { name: 'Все пары', build: a3 },
  { name: 'Двигаем A', build: a4, done: pending(S1, 'pick') },
  { name: 'Порядок пар', build: a5, done: pending(S1, 'ord') },
  { name: 'Два for', build: a6, done: pending(S1, 'gen') },
  { name: 'Программа', build: a7 },
  { name: 'До 300', build: a8, done: pending(S1, 'lim') },
  { name: 'Определения', build: a9 },
  { name: 'Итоги', build: a10, done: function () { return LESSON.fin; } }
];

export var lesson = lessonOf(LESSON);
