// Урок 15a2-del: Как проверить делимость ДЕЛ(n, m) в Python?
/* eslint-disable */
import { BTN, H, NOTE, S, T, at, boolTxt, cellsIg, codeP, conBox, ctx, defSlide, drag, ease, fitTexts, glow, guessSlide, hd, ig, key, panel, py, range, renderBar, review, sbtn, setRole, stepper, swallow, tween, txt, wait } from '../engine';
import { boundPick, calc, codeIg, dnd, fixCode, grid2, gridIg, lessonOf, logNote, ovw, progRun, rowsG, rowsPic, sliderQuiz, stripG } from '../kit15';

var LESSON = { key: '15a2-del', title: 'Как проверить делимость ДЕЛ(n, m) в Python?', tags: ['ДЕЛ'] };
var ARROW = '<path d="M89 46v16M82 55l7 8 7-8" fill="none" stroke="#141a2a" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>';
function pending(S, k) { return function () { return !!S[k].done; }; }
function mark(t) { return '<mark>' + t + '</mark>'; }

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
LESSON.state = S3;
LESSON.steps = [
  { name: 'Обзор', build: c1 },
  { name: 'Остаток', build: c2 },
  { name: 'ДЕЛ в Python', build: c3 },
  { name: 'Разложите сами', build: c4, done: pending(S3, 'dots') },
  { name: 'A = 4', build: c5 },
  { name: 'Наибольшее A', build: c6, done: pending(S3, 'pick') },
  { name: 'A с нуля', build: c7, done: pending(S3, 'zero') },
  { name: 'Программа', build: c8 },
  { name: 'Определения', build: c9 },
  { name: 'Итоги', build: c10, done: function () { return LESSON.fin; } }
];

export var lesson = lessonOf(LESSON);
