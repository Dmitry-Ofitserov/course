// Задание 15а, уровень 2: две переменные, с 0 или с 1, ДЕЛ, отрезок B, поразрядная конъюнкция.
// Примеры проверены перебором: (x + y ≥ 5) ∨ (x < A) → 5 (с 1 → 4); (ДЕЛ(x, 2) ∧ ДЕЛ(x, 3)) → ДЕЛ(x, A) → 6;
// (x ∈ [5; 9]) → (x + A > 12) → 8; (x & 5 ≠ 0) → (x & A ≠ 0) → 5.
/* eslint-disable */
import { BTN, H, NOTE, S, T, at, boolTxt, cellsIg, codeP, conBox, ctx, defSlide, drag, ease, glow, guessSlide, hd, ig, key, panel, py, range, renderBar, review, sbtn, setRole, stepper, swallow, tween, txt, wait } from './engine';
import { calc, codeIg, grid2, gridIg, lessonsOf, ovw, progRun, rowsG, rowsPic, sliderQuiz, stripG } from './kit15';

var LESSONS = [
  { key: '15a2-xy', title: 'Две переменные: x и y', tags: ['Две переменные: x и y'] },
  { key: '15a2-start', title: 'С 0 или с 1?', tags: ['Перебор с 0 или с 1'] },
  { key: '15a2-del', title: 'ДЕЛ: делится без остатка', tags: ['ДЕЛ'] },
  { key: '15a2-seg', title: 'Отрезок B: x ∈ B', tags: ['Отрезок B (x ∈ B)'] },
  { key: '15a2-and', title: 'Поразрядная конъюнкция &', tags: ['Поразрядная конъюнкция (&)'] }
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
var S1 = { pick: { A: 3, seen: {}, tried: {}, done: false }, g1: { tried: {} }, rev: 0 };
var IG1 = {
  pair: ig('<text x="89" y="18" text-anchor="middle" style="font-size:12px;fill:#2f5bd3">(x + y ≥ 5) ∨ (x &lt; A)</text><text x="89" y="40" text-anchor="middle" style="font-size:12px">(1 + 2 ≥ 5) ∨ (1 &lt; 3)</text>' + ARROW + '<rect class="g" x="56" y="76" width="66" height="26" rx="5"/><text x="89" y="89" text-anchor="middle" style="font-size:12px">истина</text>'),
  grid: ig(gridIg(6, 6, function (x, y) { return XY(x, y, 3); })),
  gen: ig(codeIg(['all(… for x in …', '      for y in …)'], 50))
};
var TILES1 = [
  { title: 'Подставляем пару', text: 'В шаблон встают сразу два числа: x и y.', ig: IG1.pair, go: 1 },
  { title: 'Сетка пар', text: 'Каждая пара - клетка: x вправо, y вверх.', ig: IG1.grid, go: 2 },
  { title: 'Два for', text: 'В генераторе два for: сначала по x, потом по y.', ig: IG1.gen, go: 6 }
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
    bad: function (A) { var b = bads(A); return b.length ? 'При A = ' + A + ' есть ложь: ' + b.map(function (q) { return '(' + q[0] + ', ' + q[1] + ')'; }).join(', ') + '. Например, ' + b[0][0] + ' + ' + b[0][1] + ' &lt; 5 и ' + b[0][0] + ' &lt; ' + A + ' неверно.' : ''; },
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
    nt.set('bad', 'Вывод', 'При A = 3 есть три красные клетки: (3, 0), (3, 1) и (4, 0). В них x + y &lt; 5 и при этом x ≥ 3. Значит, A = 3 не подходит.');
  } };
}
function a4(s) {
  hd(s, 'Двигаем A', 'Двигайте A ползунком: сетка перекрашивается сразу. Нажмите на клетку, чтобы проверить её пару.');
  sliderQuiz(s, { st: S1.pick, min: 0, max: 8, kind: 'min', opts: [4, 5, 6], ok: 5, qg: [386, 308, 542, 212],
    q: 'Наименьшее A, при котором красных клеток нет?', right: 'При A = 5 последняя красная клетка (4, 0) стала зелёной: 4 &lt; 5 ✅',
    good: function (A) { return XS.every(function (x) { return XS.every(function (y) { return XY(x, y, A); }); }); },
    say: function (A) { var b = this.picApi.bads(A); return b.length ? 'Красных клеток: ' + b.length + '.' : 'Красных клеток нет ✅'; },
    pic: function (s) { var p = gridPic(s, { click: true }); this.picApi = p; return p; } });
  return {};
}
function a5(s) {
  hd(s, 'Как перебрать все пары в коде?', 'Вложим один цикл в другой: для каждого x перебираем все y.');
  var lines = ['for x in range(0, 7):', '    for y in range(0, 7):', '        print(x, y)'];
  var code = codeP(s, lines, [0, 1, 2], [386, 96, 542]);
  var btn = key(sbtn(s, 386, code.bottom + 16, 200, 'Запустить'), 'btn');
  var con = conBox(s, [386, code.bottom + 80, 542, 112], 3);
  var nt = NOTE(s, 'appear', 'Порядок', '', [386, code.bottom + 216, 542, 520 - code.bottom - 216]);
  var gp = key(panel(s, 32, 96, 330, 424, '', 'Пары (x, y)'), 'line');
  var g = grid2(gp, { xs: XS, ys: XS, cw: 30, ex: XY, left: 10, top: 22 }); g.lab.textContent = '';
  return { btn: btn, play: async function (c) {
    g.clear(); con.clear(); nt.p.classList.remove('in');
    for (var i = 0; i < g.order.length; i++) {
      var q = g.order[i], slow = i < 3;
      if (q[1] === 0) { code.cb.mark(1); await wait(c, slow ? 450 : 30); }
      code.cb.mark(2); g.focus(q[0], q[1]); await wait(c, slow ? 350 : 20);
      code.cb.mark(3);
      if (slow) await drag(c, s, g.at(q[0], q[1]), con.box, q[0] + ' ' + q[1], 'flyv', 450);
      con.print(q[0] + ' ' + q[1]); g.cell(q[0], q[1], 'seen');
      await wait(c, slow ? 300 : i < 14 ? 90 : 25);
    }
    code.cb.mark(null); g.focus(null);
    nt.set('good', 'Порядок', 'Внешний цикл берёт x = 0, и внутренний проходит все y от 0 до 6. Потом x = 1, и снова все y. Так программа проходит сетку столбик за столбиком и не пропускает ни одной пары.');
  } };
}
function a5g(s) {
  return guessSlide(s, { st: S1.g1, title: 'Угадайте: сколько пар?', lines: ['for x in range(0, 7):', '    for y in range(0, 7):', '        print(x, y)'],
    q: 'Сколько строк напечатает эта программа?', opts: ['14', '49', '7'], ok: 1,
    why: { 0: 'Не так: 7 + 7 было бы, если бы циклы шли друг за другом. А здесь для каждого x перебираются все 7 значений y.', 2: 'Не так: 7 значений у одного x, а x тоже 7.' },
    right: 'Для каждого из 7 значений x печатается 7 значений y: 7 · 7 = 49.',
    build: function (s) {
      var gp = key(panel(s, 496, 96, 432, 424, '', 'Проверим'), 'line');
      var g = grid2(gp, { xs: XS, ys: XS, cw: 30, ex: XY, left: 50, top: 22 }); g.lab.textContent = '';
      var cnt = at(H('div', 'cnt', '', gp), 60, 340);
      return { reset: function () { g.clear(); cnt.innerHTML = ''; },
        show: async function (c) {
          for (var i = 0; i < g.order.length; i++) { g.cell(g.order[i][0], g.order[i][1], 'seen'); cnt.innerHTML = 'строк: <span class="big">' + (i + 1) + '</span>'; await wait(c, 45); }
        } };
    } });
}
function a6(s) {
  hd(s, 'Два for внутри all()', 'Перенесём вложенные циклы в генератор: сначала что проверяем, потом for по x, потом for по y.');
  var cp = key(panel(s, 32, 96, 440, 154, '', 'Вложенные циклы'), 'code');
  var src = at(H('div', 'code sm fit', '<div class="ln"><span data-g="fx">' + py('for x in range(0, 7)') + '</span>' + py(':') + '</div><div class="ln">' + py('    ') + '<span data-g="fy">' + py('for y in range(0, 7)') + '</span>' + py(':') + '</div><div class="ln">' + py('        ') + '<span data-g="what">' + py(XY_PY) + '</span></div>', cp), 16, 24, 396);
  var gp = key(panel(s, 496, 96, 432, 154, '', 'Генератор'), 'calc');
  var tgt = at(H('div', 'code1 mid abs', py('all(') + '<span data-g="what">' + py(XY_PY) + '</span>' + '<br>' + py('    ') + '<span data-g="fx">' + py('for x in range(0, 7)') + '</span><br>' + py('    ') + '<span data-g="fy">' + py('for y in range(0, 7)') + '</span>' + py(')'), gp), 14, 26);
  tgt.style.whiteSpace = 'pre';
  var btn = key(sbtn(s, 32, 272, 200, 'Собрать'), 'btn');
  var nt = NOTE(s, '', 'Читаем', 'Части идут в том же порядке, что и в циклах.', [256, 272, 672, 248]);
  var q = function (root, k) { return root.querySelector('[data-g="' + k + '"]'); };
  function start() { ['what', 'fx', 'fy'].forEach(function (k) { q(src, k).className = ''; q(tgt, k).className = 'ghost'; }); nt.set('', 'Читаем', 'Части идут в том же порядке, что и в циклах.'); }
  start();
  var COLS = { what: 'hlY', fx: 'hlB', fy: 'hlB' };
  return { btn: btn, play: async function (c) {
    start(); await wait(c, 300);
    var order = ['what', 'fx', 'fy'];
    for (var i = 0; i < order.length; i++) {
      var k = order[i];
      q(src, k).className = COLS[k]; await wait(c, 500);
      await drag(c, s, q(src, k), q(tgt, k), py(q(src, k).textContent), 'code1', 800);
      q(tgt, k).className = COLS[k]; await wait(c, 300);
    }
    nt.set('good', 'Читаем', 'Читаем так: «проверить <b>x + y &gt;= 5 or x &lt; A</b> для каждого x из range(0, 7) и для каждого y из range(0, 7)».<br>Первый for внешний, второй внутренний, как во вложенных циклах. all() получит все 49 значений по одному.');
  } };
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
  hd(s, 'Почему x и y до 300, а не до 10000?', 'Посчитаем, сколько проверок делает all() для одного A.');
  var p = key(panel(s, 32, 96, 896, 268, '', 'Сколько проверок на одно A'), 'calc');
  var rowsD = [
    ['Одна переменная', 'range(1, 10000)', 10000, '10 000', 'g'],
    ['Две переменные', 'range(10000) × range(10000)', 100000000, '100 000 000', 'r'],
    ['Две переменные', 'range(300) × range(300)', 90000, '90 000', 'g']];
  var tab = at(H('div', 'wtab', '<div class="wh">Что перебираем</div><div class="wh">Как</div><div class="wh">Проверок</div>' + rowsD.map(function (r, i) {
    return '<div class="wr" data-r="' + i + '">' + r[0] + '</div><div class="wr" data-r="' + i + '"><span class="code1">' + py(r[1]) + '</span></div><div class="wr" data-r="' + i + '"><b class="m" data-n="' + i + '">0</b></div>'; }).join(''), p), 20, 34);
  tab.style.gridTemplateColumns = '170px 330px 1fr';
  var btn = key(sbtn(s, 32, 388, 220, 'Посчитать'), 'btn');
  var nt = NOTE(s, '', 'Вывод', 'Сто миллионов проверок на каждое A - это минуты ожидания, а A ещё и много.', [276, 388, 652, 132]);
  function rowsOf(i) { return tab.querySelectorAll('[data-r="' + i + '"]'); }
  function start() { for (var i = 0; i < 3; i++) { rowsOf(i).forEach(function (e) { e.classList.remove('in'); }); tab.querySelector('[data-n="' + i + '"]').textContent = '0'; tab.querySelector('[data-n="' + i + '"]').style.color = ''; } nt.set('', 'Вывод', 'Сравним три способа.'); }
  start();
  return { btn: btn, play: async function (c) {
    start();
    for (var i = 0; i < 3; i++) {
      rowsOf(i).forEach(function (e) { e.classList.add('in'); }); await wait(c, 500);
      var n = tab.querySelector('[data-n="' + i + '"]'), total = rowsD[i][2];
      await tween(c, 1200, function (t) { n.textContent = Math.round(total * ease(t)).toLocaleString('ru-RU'); });
      n.textContent = rowsD[i][3]; n.style.color = rowsD[i][4] === 'g' ? '#147b40' : '#e11d48';
      if (i === 1) nt.set('bad', 'Слишком долго', 'Сто миллионов проверок на каждое A. Программа будет думать несколько минут 😩');
      await wait(c, 900);
    }
    nt.set('good', 'Вывод', 'С двумя переменными берём x и y до 300: это 90 000 проверок, как и с одной переменной до 10 000. Во всех задачах ЕГЭ такого диапазона хватает.');
  } };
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
  { name: 'Вложенные циклы', build: a5 },
  { name: 'Угадайте', build: a5g, done: pending(S1, 'g1') },
  { name: 'Два for', build: a6 },
  { name: 'Программа', build: a7 },
  { name: 'До 300', build: a8 },
  { name: 'Определения', build: a9 },
  { name: 'Итоги', build: a10, done: function () { return LESSONS[0].fin; } }
];

/* ================= Урок 2: с 0 или с 1 ================= */
var XN1 = range(1, 6);
var S2 = { g1: { tried: {} }, g2: { tried: {} }, rev: 0 };
var IG2 = {
  words: ig('<text x="10" y="30" style="font-size:12px">неотрицательные</text><text x="140" y="30" style="font-size:13px;fill:#2f5bd3">0, 1, 2…</text><text x="10" y="70" style="font-size:12px">натуральные</text><text x="140" y="70" style="font-size:13px;fill:#2f5bd3">1, 2, 3…</text><text x="10" y="110" style="font-size:12px">положительные</text><text x="140" y="110" style="font-size:13px;fill:#2f5bd3">1, 2, 3…</text>'),
  zero: ig(gridIg(5, 5, function (x, y) { return x === 4 && y === 0 ? false : true; }) + '<text x="16" y="96" style="font-size:12px;fill:#e11d48">0</text>'),
  aone: ig(codeIg(['range(0, …) → 0', 'а A натуральное:', 'ответ 1'], 40))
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
  hd(s, 'С какого числа начинать?', 'В условии всегда сказано, какие числа берём. От этого зависит, с чего начинается range().');
  var p = key(panel(s, 32, 96, 896, 250, '', 'Слова условия'), 'calc');
  var rowsD = [['целые неотрицательные', '0, 1, 2, 3, …', 'range(0, 300)'], ['натуральные', '1, 2, 3, …', 'range(1, 300)'], ['целые положительные', '1, 2, 3, …', 'range(1, 300)']];
  var tab = at(H('div', 'wtab', '<div class="wh">В условии</div><div class="wh">Какие числа</div><div class="wh">В коде</div>' + rowsD.map(function (r, i) {
    return '<div class="wr" data-r="' + i + '"><b>' + r[0] + '</b></div><div class="wr m" data-r="' + i + '">' + r[1] + '</div><div class="wr" data-r="' + i + '"><span class="code1">' + py(r[2]) + '</span></div>'; }).join(''), p), 20, 34);
  var btn = key(sbtn(s, 32, 370, 220, 'Показать'), 'btn');
  var nt = NOTE(s, '', 'Запомним', 'Ноль - не натуральное число. Натуральные начинаются с 1.', [276, 370, 652, 150]);
  function rowsOf(i) { return tab.querySelectorAll('[data-r="' + i + '"]'); }
  function start() { for (var i = 0; i < 3; i++) rowsOf(i).forEach(function (e) { e.classList.remove('in'); }); }
  start();
  return { btn: btn, play: async function (c) {
    start();
    for (var i = 0; i < 3; i++) { rowsOf(i).forEach(function (e) { e.classList.add('in'); }); await wait(c, 1100); }
    nt.set('key', 'Запомним', 'Ноль - не натуральное число. Натуральные и целые положительные начинаются с 1, поэтому range(1, …). Неотрицательные включают ноль, поэтому range(0, …).');
  } };
}
function b3(s) {
  hd(s, 'Влияет ли это на ответ?', 'Возьмём выражение из прошлого урока и A = 4. Сравним сетку с нулём и без нуля.');
  var p1 = key(panel(s, 32, 96, 330, 330, '', 'x, y = 0, 1, 2, …'), 'line'), p2 = key(panel(s, 386, 96, 330, 330, '', 'x, y = 1, 2, 3, …'), 'calc');
  var g1 = grid2(p1, { xs: XS, ys: XS, cw: 30, ex: XY, left: 10, top: 22 }), g2 = grid2(p2, { xs: XN1, ys: XN1, cw: 30, ex: XY, left: 40, top: 52 });
  var btn = key(sbtn(s, 740, 96, 188, 'Сравнить'), 'btn');
  var nt = NOTE(s, '', 'Что видно', '', [740, 168, 188, 258]);
  var res = NOTE(s, 'appear', 'Вывод', '', [32, 450, 896, 70]);
  function start() { g1.setA(4); g2.setA(4); nt.set('', 'Что видно', 'Слева x и y с нуля, справа с единицы.'); res.p.classList.remove('in'); }
  start();
  return { btn: btn, play: async function (c) {
    start();
    for (var i = 0; i < g1.order.length; i++) { var q = g1.order[i]; g1.cell(q[0], q[1], XY(q[0], q[1], 4)); if (g2.cells[q[0] + ',' + q[1]]) g2.cell(q[0], q[1], XY(q[0], q[1], 4)); await wait(c, 35); }
    g1.done(false); g2.done(true);
    await wait(c, 500);
    g1.focus(4, 0); await glow(c, [g1.at(4, 0)], 1200);
    nt.set('bad', 'Что видно', 'Слева красная клетка (4, 0): 4 + 0 &lt; 5 и 4 &lt; 4 неверно. Справа пары с нулём нет, и все клетки зелёные.');
    res.set('good', 'Вывод', 'С нулём ответ 5, без нуля ответ 4. Одно слово в условии меняет ответ, поэтому начало range() всегда берём из условия.');
  } };
}
function b4(s) {
  return guessSlide(s, { st: S2.g1, title: 'Угадайте: верный ли ответ?', lines: ['for A in range(1, 100):', '    if all(x + y >= 5 or x < A', '           for x in range(0, 300)', '           for y in range(0, 300)):', '        print(A)', '        break'], qg: [496, 96, 432, 424],
    q: 'В условии сказано «при любых натуральных x и y». Программа напечатала 5. Это ответ?', opts: ['Да, 5', 'Нет: x и y надо брать с 1, ответ 4', 'Нет, ответ 6'], ok: 1,
    why: { 0: 'Программа перебирала x и y с нуля, а натуральные числа начинаются с 1. Пара (4, 0) тут лишняя.', 2: 'Если убрать лишний ноль, красных клеток станет меньше, а не больше.' },
    right: 'Натуральные x и y начинаются с 1. Пишем range(1, 300), и ответ 4.',
    build: function (s) {
      var gp = key(panel(s, 32, 320, 440, 200, '', 'Проверим: x, y с 1'), 'line');
      var g = grid2(gp, { xs: XN1, ys: XN1, cw: 19, ex: XY, left: 6, top: 14 });
      var strip = stripG(gp, 200, 60, 230, range(1, 5), { x0: 30, cw: 36 });
      return { reset: function () { g.setA(1); strip.reset(); },
        show: async function (c) {
          for (var A = 1; A <= 4; A++) {
            g.setA(A); strip.cur(A);
            for (var i = 0; i < g.order.length; i++) { var q = g.order[i]; g.cell(q[0], q[1], XY(q[0], q[1], A)); await wait(c, 12); }
            var ok = g.order.every(function (q) { return XY(q[0], q[1], A); }); g.done(ok); strip.mark(A, ok);
            await wait(c, 450); if (ok) break;
          }
          strip.cur(null);
        } };
    } });
}
var XY2 = function (x, y, A) { return x + y >= 2 || x < A; };
function b5(s) {
  return guessSlide(s, { st: S2.g2, title: 'Угадайте: а с какого числа A?', lines: ['for A in range(0, 100):', '    if all(x + y >= 2 or x < A', '           for x in range(1, 300)', '           for y in range(1, 300)):', '        print(A)', '        break'], qg: [496, 96, 432, 424],
    lead: 'Выражение (x + y ≥ 2) ∨ (x &lt; A), x и y натуральные. Спрашивают <b>наименьшее натуральное A</b>. Программа напечатала 0.',
    q: 'Какой ответ записать?', opts: ['0', '1', 'Ответа нет'], ok: 1,
    why: { 0: 'Ноль не натуральное число, а спрашивают натуральное A.', 2: 'Ответ есть: при любом A выражение истинно, ведь x + y ≥ 2 у натуральных x и y всегда.' },
    right: 'x + y ≥ 2 у натуральных чисел всегда верно, поэтому подходит любое A. Наименьшее натуральное - 1. Перебор A тоже начинаем по условию: range(1, 100).',
    build: function (s) {
      var gp = key(panel(s, 32, 320, 440, 200, '', 'Проверим'), 'line');
      var g = grid2(gp, { xs: XN1, ys: XN1, cw: 19, ex: XY2, left: 6, top: 14 });
      var strip = stripG(gp, 200, 40, 230, range(0, 2), { x0: 30, cw: 40 });
      var note = at(H('div', 'txt2', '', gp), 210, 100); note.style.width = '210px';
      return { reset: function () { g.setA(0); strip.reset(); note.innerHTML = ''; },
        show: async function (c) {
          for (var A = 0; A <= 1; A++) {
            g.setA(A); strip.cur(A); g.paint(A); g.done(true);
            strip.mark(A, A === 0 ? 'sk' : true);
            note.innerHTML = A === 0 ? 'A = 0 подходит, но 0 не натуральное.' : 'A = 1 - первое натуральное ✅';
            await wait(c, 1200);
          }
          strip.cur(null);
        } };
    } });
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
  { name: 'Слова условия', build: b2 },
  { name: 'Ноль меняет ответ', build: b3 },
  { name: 'Угадайте', build: b4, done: pending(S2, 'g1') },
  { name: 'Угадайте', build: b5, done: pending(S2, 'g2') },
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
var S3 = { pick: { A: 4, seen: {}, tried: {}, done: false }, g1: { tried: {} }, g2: { tried: {} }, rev: 0 };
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
  var nt = NOTE(s, '', 'Остаток', 'Остаток - это то, что не поместилось в целые группы.', [276, 410, 652, 110]);
  return { btn: btn, play: async function (c) {
    r1.reset(); r2.reset(); nt.set('', 'Остаток', 'Остаток - это то, что не поместилось в целые группы.');
    await r1.play(c, 550);
    nt.set('bad', 'ДЕЛ(14, 3) - ложь', 'Осталось 2 предмета. Остаток 2, а не 0, поэтому 14 не делится на 3 без остатка.');
    await wait(c, 1600);
    await r2.play(c, 350);
    nt.set('good', 'ДЕЛ(12, 3) - истина', 'Не осталось ничего: остаток 0. Значит, 12 делится на 3 без остатка. <b>ДЕЛ(n, m)</b> истинно, когда остаток от деления n на m равен нулю.');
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
  var ct = at(H('div', 'txt2', 'Если ДЕЛ встречается много раз, напишем функцию один раз. Тогда <span class="m">d(x, 2)</span> - то же, что <span class="m">x % 2 == 0</span>.', cp), 300, 26); ct.style.width = '330px';
  function rowsOf(i) { return tab.querySelectorAll('[data-r="' + i + '"]'); }
  function start() { for (var i = 0; i < 3; i++) rowsOf(i).forEach(function (e) { e.classList.remove('in'); }); cp.classList.remove('in'); }
  start();
  return { btn: btn, play: async function (c) {
    start();
    for (var i = 0; i < 3; i++) {
      rowsOf(i)[0].classList.add('in'); await wait(c, 500);
      await drag(c, s, rowsOf(i)[0], rowsOf(i)[1], py(rowsD[i][1]), 'code1', 650);
      rowsOf(i)[1].classList.add('in'); rowsOf(i)[2].classList.add('in'); await wait(c, 700);
    }
    cp.classList.add('in');
  } };
}
function c4(s) {
  return guessSlide(s, { st: S3.g1, title: 'Угадайте: делится ли?', line: py('18 % 4 == 0'),
    q: 'Что получится?', opts: ['True', 'False'], ok: 1,
    why: { 0: 'Не так: 18 = 4 · 4 + 2. Остаток 2, а не 0.' },
    right: '18 = 4 · 4 + 2, остаток 2, поэтому 18 не делится на 4 без остатка.',
    build: function (s) {
      var gp = key(panel(s, 496, 196, 432, 324, '', 'Проверим'), 'line');
      var svg = S('svg', { width: 420, height: 160, viewBox: '0 0 420 160', class: 'gr' }, gp); svg.style.left = '6px'; svg.style.top = '40px';
      var r = dotRow(svg, 50, 18, 4, 30);
      return { reset: function () { r.reset(); }, show: function (c) { return r.play(c, 450); } };
    } });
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
    q: 'Наибольшее A без красных клеток?', right: 'x, которые делятся на 2 и на 3, - это 6, 12, 18, … Все они делятся на 6, а на большее число 6 уже не делится.',
    good: function (A) { return X12.every(function (x) { return DEL(x, A); }); },
    pic: function (s) { return rowsPic(s, { xs: X12, ex: DEL, spec: DEL_SPEC, A: S3.pick.A, cpw: 600, probe: function () { return 6; } }); } });
  return {};
}
function c7(s) {
  return guessSlide(s, { st: S3.g2, title: 'Угадайте: а если A с нуля?', lines: ['for A in range(0, 13):', '    if all((x % 2 == 0 and x % 3 == 0)', '           <= (x % A == 0)', '           for x in range(1, 13)):', '        print(A)'],
    q: 'Что случится, если перебирать A с нуля?', opts: ['Напечатает 0', 'Ошибка', 'Ничего не изменится'], ok: 1,
    why: { 0: 'При A = 0 нужно посчитать x % 0, а делить на ноль нельзя.', 2: 'При A = 0 программа даже не дойдёт до остальных A.' },
    right: 'x % 0 - деление на ноль. Python останавливается с ошибкой ZeroDivisionError. Всё, на что делим, перебираем с 1.',
    build: function (s) {
      var con = conBox(s, [496, 96, 432, 150], 4);
      return { reset: function () { con.clear(); },
        show: async function (c) {
          await wait(c, 400);
          ['Traceback (most recent call last):', '  ...', 'ZeroDivisionError:', '  integer modulo by zero'].forEach(function (l) { con.print(l); });
          con.box.querySelectorAll('div').forEach(function (d, i) { if (i >= 2) d.className = 'errl'; });
        } };
    } });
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
  { name: 'Угадайте', build: c4, done: pending(S3, 'g1') },
  { name: 'A = 4', build: c5 },
  { name: 'Наибольшее A', build: c6, done: pending(S3, 'pick') },
  { name: 'Угадайте', build: c7, done: pending(S3, 'g2') },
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
var S4 = { pick: { A: 5, seen: {}, tried: {}, done: false }, g1: { tried: {} }, rev: 0 };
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
  var nt = NOTE(s, '', 'Читаем', 'Проверим каждое x: лежит ли оно на отрезке.', [276, 310, 652, 210]);
  function start() { row.setA(0); br.setAttribute('opacity', 0); bt.setAttribute('opacity', 0); nt.set('', 'Читаем', 'Проверим каждое x: лежит ли оно на отрезке.'); }
  start();
  return { btn: btn, play: async function (c) {
    start();
    br.setAttribute('opacity', 1); bt.setAttribute('opacity', 1); await wait(c, 700);
    for (var i = 0; i < X12.length; i++) { var x = X12[i]; row.focusX(x); row.cell(x, INB(x)); await wait(c, x === 5 || x === 9 ? 1100 : 320); if (x === 5) nt.set('key', 'Концы', 'x = 5 - левый конец отрезка. Скобка квадратная, поэтому 5 входит в B.'); }
    row.focusX(null);
    nt.set('good', 'Вывод', 'x ∈ B истинно при x = 5, 6, 7, 8, 9 - вместе с концами. При остальных x ложно.');
  } };
}
function d3(s) {
  hd(s, 'x ∈ B в Python', 'x ∈ [5; 9] значит 5 ≤ x и x ≤ 9. В Python это можно записать одним двойным сравнением.');
  var p = key(panel(s, 32, 96, 896, 130, '', 'Переводим'), 'code');
  at(H('div', 'code1 big', py('5 <= x <= 9') + '<span style="color:#9aa3b5">   то же, что   </span>' + py('5 <= x and x <= 9'), p), 14, 26);
  at(H('div', 'txt2', '¬(x ∈ B) пишем так: <span class="m">not (5 &lt;= x &lt;= 9)</span>', p), 18, 92);
  var cp = key(panel(s, 32, 250, 600, 190, '', 'Проверим x = 7 и x = 10'), 'calc'), sub = calc(cp, 12, 30, CHAIN_SPEC);
  var btn = key(sbtn(s, 656, 250, 272, 'Проверить'), 'btn');
  var nt = NOTE(s, '', 'Что получится', 'x лежит в B, только если верны оба сравнения.', [656, 320, 272, 200]);
  return { btn: btn, play: async function (c) {
    sub.clear(); nt.set('', 'Что получится', 'x лежит в B, только если верны оба сравнения.');
    await sub.run(c, s, { env: { x: 7 }, src: { x: p }, slow: true });
    nt.set('good', 'x = 7', '5 &lt;= 7 и 7 &lt;= 9 - оба верны, 7 лежит в B.'); await wait(c, 2000);
    await sub.run(c, s, { env: { x: 10 }, src: { x: p }, slow: true, known: true });
    nt.set('bad', 'x = 10', '5 &lt;= 10 верно, но 10 &lt;= 9 неверно. 10 не лежит в B.');
  } };
}
function d4(s) {
  return guessSlide(s, { st: S4.g1, title: 'Угадайте: двойное сравнение', line: py('5 <= 10 <= 9'),
    q: 'Что получится?', opts: ['True', 'False', 'Ошибка'], ok: 1,
    why: { 0: 'Не так: нужны оба сравнения, а 10 &lt;= 9 неверно.', 2: 'Ошибки нет: Python понимает двойное сравнение.' },
    right: '5 &lt;= 10 верно, но 10 &lt;= 9 неверно. Двойное сравнение истинно, только если верны оба.',
    build: function (s) {
      var gp = key(panel(s, 496, 196, 432, 324, '', 'Проверим'), 'line'), sub = calc(gp, 10, 30, Object.assign({}, CHAIN_SPEC, { size: 14 }));
      return { reset: function () { sub.clear(); }, show: function (c) { return sub.run(c, s, { env: { x: 10 }, slow: true }); } };
    } });
}
function d5(s) {
  hd(s, 'Наименьшее A', 'Двигайте A ползунком. Важны только x из B: для остальных левая часть ложна, и импликация истинна.');
  sliderQuiz(s, { st: S4.pick, min: 1, max: 12, kind: 'min', opts: [7, 8, 9], ok: 8,
    q: 'Наименьшее A без красных клеток?', right: 'Самое трудное x в B - это 5: нужно 5 + A &gt; 12, то есть A &gt; 7. Наименьшее A = 8.',
    good: function (A) { return X12.every(function (x) { return SEG(x, A); }); },
    pic: function (s) { return rowsPic(s, { xs: X12, ex: SEG, spec: SEG_SPEC, A: S4.pick.A, probe: function () { return 5; } }); } });
  return {};
}
var PROG_SEG = ['for A in range(1, 13):', '    if all((5 <= x <= 9) <= (x + A > 12) for x in range(1, 13)):', '        print(A)', '        break'];
function d6(s) {
  return progRun(s, { title: 'Программа целиком', lead: 'Отрезок записан двойным сравнением в скобках, импликация - через &lt;=.', lines: PROG_SEG, fresh: [1],
    As: range(1, 12), pic: 'row', xs: X12, ex: SEG, agg: 'all',
    cells: function (A) { return X12.map(function (x) { var v = SEG(x, A); return { k: x, v: v, ok: v }; }); },
    editor: PROG_SEG.join('\n').replace('range(1, 13):', 'range(1, 1000):').replace('range(1, 13))', 'range(1, 10000))') + '\n',
    notes: ['Скобки вокруг 5 &lt;= x &lt;= 9 обязательны: без них &lt;= склеится с соседним сравнением.', 'При A = 8 все x дают True: печатаем 8 и выходим.', 'Ответ: <b>8</b> ✅'] });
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
  { name: 'Угадайте', build: d4, done: pending(S4, 'g1') },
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
var S5 = { pick: { A: 4, seen: {}, tried: {}, done: false }, g1: { tried: {} }, g2: { tried: {} }, rev: 0 };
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
  br: ig('<text x="89" y="34" text-anchor="middle" style="font-size:13px;fill:#e11d48">x &amp; 5 != 0</text><text x="89" y="62" text-anchor="middle" style="font-size:12px">↓</text><text x="89" y="92" text-anchor="middle" style="font-size:13px;fill:#147b40">(x &amp; 5) != 0</text>')
};
var TILES5 = [
  { title: 'Разряд за разрядом', text: 'В ответе 1 только там, где 1 у обоих чисел.', ig: IG5.bits, go: 1 },
  { title: 'x & 5 ≠ 0', text: 'У x есть единица там, где она есть у 5.', ig: IG5.nz, go: 3 },
  { title: 'Скобки в Python', text: '(x & 5) != 0 - иначе Python поймёт иначе.', ig: IG5.br, go: 4 }
];
function e1(s) {
  return ovw(s, mark('Обозначим через m &amp; n поразрядную конъюнкцию неотрицательных целых чисел m и n.') + ' Для какого наименьшего неотрицательного целого числа A формула <span class="m">(x &amp; 5 ≠ 0) → (x &amp; A ≠ 0)</span> тождественно истинна при любом неотрицательном целом x?', TILES5);
}
function e2(s) {
  hd(s, 'Поразрядная конъюнкция', 'Запишем числа в двоичной системе и сравним разряды по одному. В ответе 1 только там, где 1 стоит у обоих чисел.');
  var p = key(panel(s, 32, 96, 560, 330, '', '13 & 5'), 'calc'), bt = bitsTable(p, 60, 40, 13, 5);
  var btn = key(sbtn(s, 32, 450, 220, 'Посчитать'), 'btn');
  var nt = NOTE(s, '', 'Правило', '1 &amp; 1 = 1, а во всех остальных случаях 0. Это И для каждого разряда.', [616, 96, 312, 330]);
  return { btn: btn, play: async function (c) {
    bt.reset(); nt.set('', 'Правило', '1 &amp; 1 = 1, а во всех остальных случаях 0. Это И для каждого разряда.');
    await bt.play(c, 700);
    nt.set('good', 'Ответ', '13 = 1101, 5 = 0101. Единицы совпали в разрядах 4 и 1, поэтому 13 &amp; 5 = 0101 = <b>5</b>.');
  } };
}
function e3(s) {
  return guessSlide(s, { st: S5.g1, title: 'Угадайте: 12 & 5', line: py('12 & 5'),
    q: 'Сколько получится?', opts: ['4', '0', '17'], ok: 0,
    why: { 1: 'Не так: у 12 = 1100 и 5 = 0101 есть общий разряд 4.', 2: '17 - это 12 + 5. А & сравнивает разряды, а не складывает.' },
    right: '12 = 1100, 5 = 0101. Общая единица только в разряде 4, поэтому 12 &amp; 5 = 0100 = 4.',
    build: function (s) {
      var gp = key(panel(s, 496, 196, 432, 324, '', 'Проверим'), 'line'), bt = bitsTable(gp, 60, 40, 12, 5);
      return { reset: function () { bt.reset(); }, show: function (c) { return bt.play(c, 450); } };
    } });
}
function e4(s) {
  hd(s, 'Что значит x & 5 ≠ 0?', 'x &amp; 5 не равно нулю, если у x есть единица хотя бы в одном разряде, где она есть у 5 (разряды 4 и 1).');
  var p = key(panel(s, 32, 96, 430, 300, '', 'x & 5'), 'calc'), bt = bitsTable(p, 40, 40, 0, 5);
  var btn = key(sbtn(s, 486, 96, 220, 'Проверить x'), 'btn');
  var nt = NOTE(s, '', 'Смотрим', 'Пройдём x от 0 до 15.', [486, 166, 442, 230]);
  var lp = key(panel(s, 32, 420, 896, 100, '', 'x & 5 ≠ 0'), 'line');
  var row = rowsG(lp, { xs: X16, ex: function (x) { return (x & 5) !== 0; }, cw: 44, h: 64, label: function () { return ''; } }).add(0, 0);
  function start() { row.setA(0); bt.set(0, 5); nt.set('', 'Смотрим', 'Пройдём x от 0 до 15.'); }
  start();
  return { btn: btn, play: async function (c) {
    start();
    for (var i = 0; i < X16.length; i++) {
      var x = X16[i], slow = i < 3;
      bt.set(x, 5); row.focusX(x);
      await bt.play(c, slow ? 300 : 0);
      row.cell(x, (x & 5) !== 0); await wait(c, slow ? 700 : 260);
    }
    row.focusX(null);
    nt.set('key', 'Вывод', 'Красные x = 0, 2, 8, 10: у них нули в разрядах 4 и 1. У всех остальных хотя бы одна общая единица с 5.');
  } };
}
function e5(s) {
  return guessSlide(s, { st: S5.g2, title: 'Угадайте: зачем скобки?', line: py('print(6 & 5 != 0)'),
    q: 'Что напечатает Python?', opts: ['True', 'False', '0'], ok: 2,
    why: { 0: 'Казалось бы, 6 &amp; 5 = 4, и 4 != 0. Но Python сначала сравнивает 5 != 0, а потом делает &amp;.', 1: 'Python напечатает вообще не True и не False: сначала он сравнивает 5 != 0.' },
    right: 'В Python &amp; слабее, чем !=. Получилось 6 &amp; (5 != 0) = 6 &amp; True = 6 &amp; 1 = 0. Поэтому всегда пишем скобки: (x &amp; 5) != 0.',
    build: function (s) {
      var gp = key(panel(s, 496, 196, 432, 324, '', 'Как считает Python'), 'line');
      var lines = ['6 & 5 != 0', '6 & (5 != 0)', '6 & True', '6 & 1', '0'].map(function (t, i) { return at(H('div', 'code1 abs', py(t), gp), 20, 30 + i * 52); });
      return { reset: function () { lines.forEach(function (l, i) { l.style.visibility = i ? 'hidden' : ''; }); },
        show: async function (c) { for (var i = 1; i < lines.length; i++) { await wait(c, 700); lines[i].style.visibility = ''; } } };
    } });
}
function e6(s) {
  hd(s, 'Наименьшее A', 'Двигайте A ползунком. Нажмите на клетку, чтобы проверить её x.');
  sliderQuiz(s, { st: S5.pick, min: 0, max: 15, kind: 'min', opts: [4, 5, 7], ok: 5,
    q: 'Наименьшее A без красных клеток?', right: 'A должно задевать и x = 1, и x = 4, значит, в A нужны разряды 1 и 4: A = 0101 = 5.',
    good: function (A) { return X16.every(function (x) { return BIT(x, A); }); },
    pic: function (s) { return rowsPic(s, { xs: X16, ex: BIT, spec: BIT_SPEC, A: S5.pick.A, cw: 44, probe: function () { return 1; } }); } });
  return {};
}
var PROG_BIT = ['for A in range(0, 16):', '    if all(((x & 5) != 0) <= ((x & A) != 0) for x in range(0, 16)):', '        print(A)', '        break'];
function e7(s) {
  return progRun(s, { title: 'Программа целиком', lead: 'Каждое x &amp; … берём в скобки, импликация - через &lt;=.', lines: PROG_BIT, fresh: [1],
    As: range(0, 15), pic: 'row', xs: X16, ex: BIT, agg: 'all',
    cells: function (A) { return X16.map(function (x) { var v = BIT(x, A); return { k: x, v: v, ok: v }; }); },
    editor: PROG_BIT.join('\n').replace('range(0, 16):', 'range(0, 1000):').replace('range(0, 16))', 'range(0, 10000))') + '\n',
    notes: ['Скобки: (x &amp; 5) != 0, иначе Python сначала сравнит 5 != 0.', 'При A = 5 все x дают True: печатаем 5 и выходим.', 'Ответ: <b>5</b> ✅'] });
}
function e8(s) {
  return defSlide(s, { title: 'Определение: поразрядная конъюнкция', cards: [
    { name: 'm & n', head: 'm & n', rows: [['Принимает', 'Два целых неотрицательных числа.'], ['Возвращает', 'Число.'], ['Что делает', 'Сравнивает двоичные записи разряд за разрядом. В разряде ответа 1, только если в обоих числах там 1.']], ex: ['13 & 5', '5'] },
    { name: 'Скобки', head: '(x & 5) != 0', rows: [['Почему', 'В Python & выполняется после сравнений.'], ['Без скобок', 'x & 5 != 0 значит x & (5 != 0).'], ['Правило', 'Каждое x & … всегда берём в скобки.']], ex: ['6 & 5 != 0', '0'] }
  ] });
}
function e9(s) {
  return review(s, S5, [
    { q: 'Чему равно 6 & 3?', opts: ['2', '9', '0'], ok: 0, why: { 1: '9 - это сумма. & сравнивает разряды: 110 и 011.', 2: 'У 110 и 011 есть общая единица в разряде 2.' },
      title: 'Разряд за разрядом', learned: 'В ответе 1 только там, где 1 у обоих чисел.', ig: IG5.bits },
    { q: 'Когда x & 5 ≠ 0?', opts: ['Когда x больше 5', 'Когда у x есть 1 в разряде 4 или 1', 'Когда x нечётное'], ok: 1, why: { 0: 'Важно не сравнение, а общие единицы.', 2: 'Нечётность - это только разряд 1, а у 5 есть ещё разряд 4.' },
      title: 'x & 5 ≠ 0', learned: 'Есть общая единица с 5 хотя бы в одном разряде.', ig: IG5.nz },
    { q: 'Как записать x & 5 ≠ 0 в Python?', opts: ['x & 5 != 0', '(x & 5) != 0', 'x and 5 != 0'], ok: 1, why: { 0: 'Python сначала посчитает 5 != 0.', 2: 'and - это логическое И, а не поразрядное.' },
      title: 'Скобки в Python', learned: '(x &amp; 5) != 0 - скобки обязательны.', ig: IG5.br }
  ]);
}
LESSONS[4].state = S5;
LESSONS[4].steps = [
  { name: 'Обзор', build: e1 },
  { name: 'Разряды', build: e2 },
  { name: 'Угадайте', build: e3, done: pending(S5, 'g1') },
  { name: 'x & 5 ≠ 0', build: e4 },
  { name: 'Угадайте', build: e5, done: pending(S5, 'g2') },
  { name: 'Наименьшее A', build: e6, done: pending(S5, 'pick') },
  { name: 'Программа', build: e7 },
  { name: 'Определения', build: e8 },
  { name: 'Итоги', build: e9, done: function () { return LESSONS[4].fin; } }
];


export var lessons = lessonsOf(LESSONS);
