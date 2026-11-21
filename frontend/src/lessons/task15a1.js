// Задание 15а, уровень 1: четыре урока. Пример уроков 2–4: (x ≥ 10) ∨ (A > 2x − 2), ответ A = 17.
/* eslint-disable */
import { BTN, CP, H, L, LP, NOTE, ONE, S, ST, T, TV, aSlider, at, boolTxt, cellFly, cellsIg, chipRow, codeP, conBox, ctx, curve, defSlide, dot, drag, drawCurve, ease, editorBtn, eq, esc, fillBg, finish, fitTexts, fly, glow, go, graph, guessSlide, hd, ig, ivsOf, key, lead, num, numline, panel, pathD, pos, py, range, renderBar, review, rowIg, sbtn, setRole, showSlide, stepper, swallow, table, title, tween, txt, typeIn, wait } from './engine';

var L1S = { op4: 'and', s6: { A: 0, seen: {}, q: false, tried: {} } };
var LESSONS = [
  { key: '15a1-logic', title: 'Логические неравенства', code: '15.а.1.1' },
  { key: '15a1-manual', title: 'Как подобрать A вручную?', code: '15.а.1.3' },
  { key: '15a1-code', title: 'Как подобрать A кодом?', code: '15.а.1.5' },
  { key: '15a1-all', title: 'all() и генераторы', code: '15.а.1.6' }
];

function f0(x) { return x * x - 6 * x + 5; }
function ivsA(A) { var D = 4 - A; if (D < 0) return [[-1e9, 1e9, true]]; var r = Math.sqrt(D); return [[-1e9, 3 - r, true], [3 - r, 3 + r, false], [3 + r, 1e9, true]]; }
/* ---------- 1. Обзор урока ---------- */
function para(shift) { var d = ''; for (var i = 0; i <= 40; i++) { var u = -0.2 + 6.4 * i / 40; d += (i ? 'L' : 'M') + (26 + u * 22).toFixed(1) + ' ' + (92 - (f0(u) + shift) * 7).toFixed(1); } return d; }
var AXES = '<path class="a" d="M12 92H170M26 12V132"/>';
var IG = {
  eq: ig(AXES + '<path class="c" d="' + para(0) + '"/><circle class="p" cx="48" cy="92" r="6.5"/><circle class="p" cx="136" cy="92" r="6.5"/>'),
  ineq: ig('<rect class="g" x="12" y="86" width="36" height="12" rx="2"/><rect class="r" x="48" y="86" width="88" height="12" rx="2"/><rect class="g" x="136" y="86" width="34" height="12" rx="2"/>' + AXES + '<path class="c" d="' + para(0) + '"/><circle cx="48" cy="92" r="5.5" fill="#fff" stroke="#141a2a" stroke-width="2.5"/><circle cx="136" cy="92" r="5.5" fill="#fff" stroke="#141a2a" stroke-width="2.5"/>'),
  logic: ig([[26, [[12, 60, 0], [60, 170, 1]]], [62, [[12, 120, 1], [120, 170, 0]]], [116, [[12, 60, 0], [60, 120, 1], [120, 170, 0]]]].map(function (l) {
    return l[1].map(function (b) { return '<rect class="' + (b[2] ? 'g' : 'r') + '" x="' + b[0] + '" y="' + (l[0] - 6) + '" width="' + (b[1] - b[0]) + '" height="12" rx="2"/>'; }).join('') + '<path class="a" d="M8 ' + l[0] + 'H174"/>';
  }).join('') + '<path class="d" d="M60 14V128M120 14V128"/><text x="89" y="89" text-anchor="middle" style="font-size:20px">∧</text>'),
  param: ig('<rect class="g" x="12" y="86" width="158" height="12" rx="2"/>' + AXES + '<path class="d" d="' + para(0) + '"/><path class="c" d="' + para(5) + '"/><path d="M92 116V88M85 96l7-8 7 8" stroke="#2f5bd3" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/><text x="92" y="70" text-anchor="middle" style="fill:#2f5bd3">+A</text>')
};
function s1(s) {
  title(s, 'Обзор урока', true);
  lead(s, 'На уроках математики вы уже познакомились с уравнениями и неравенствами. Теперь нам нужно научиться решать неравенства с логическими операторами <b>И</b>, <b>ИЛИ</b>, <b>НЕ</b>.', true);
  [[1, 'Решение уравнений', 'Ищем точки на графике, где левая часть равна правой.', IG.eq],
   [2, 'Решение неравенств', 'Ищем диапазон на графике, где неравенство истинно.', IG.ineq],
   [3, 'Логические неравенства', 'Несколько неравенств, соединённых И, ИЛИ.', IG.logic],
   [4, 'Как найти параметр A', 'Подбираем A, чтобы неравенство было истинным всегда.', IG.param]].forEach(function (it, i) {
    var b = at(H('button', 'tile', '<span class="tab">' + (i + 1) + '</span>' + it[3] + '<div class="tt">' + it[1] + '</div><div class="td">' + it[2] + '</div>', s), 32 + i * 230, 196, 206, 300);
    b.type = 'button'; b.title = 'Открыть шаг ' + (it[0] + 1); b.onclick = function () { go(it[0]); };
  });
  return {};
}
/* ---------- 2. Уравнение ---------- */
function s2(s) {
  title(s, 'Как мы ищем решение уравнения');
  lead(s, 'Уравнение означает, что стоит знак <b>равно</b>. Нам нужно найти такой x, чтобы левая часть уравнения была равна правой.');
  eq(panel(s, 32, 140, 210, 76, '', '1 · Дано'), 'x² − 6x + 5 = 0');
  var btn = sbtn(s, 32, 246, 210, 'Решить');
  var p2 = panel(s, 266, 140, 360, 284, '', '2 · Подставляем x');
  var ez = at(H('div', null, '<div><span class="ph"></span>² − 6·<span class="ph"></span> + 5</div><div>= <span class="ph res"></span></div>', p2), 0, 20, 240, 252);
  ez.style.cssText += ';position:absolute;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;font:700 19px "JetBrains Mono",monospace';
  var ph = ez.querySelectorAll('.ph'), A = ph[0], B = ph[1], R = ph[2];
  var xs = range(0, 6), tb = table(p2, 244, 24, [48, 48], ['x', 'y'], xs.map(function (x) { return [String(x), '']; }));
  var g = graph(panel(s, 650, 140, 278, 284, '', '3 · График'), 4, 20, 266, 256, { yr: [-5, 7] });
  var res = panel(s, 32, 448, 896, 64, 'good appear', 'Ответ');
  txt(res, 'Среди всех значений x мы нашли такие, при которых левая часть равна нулю: <span class="m">x = 1</span> и <span class="m">x = 5</span>.', 18);
  return { btn: btn, play: async function (c) {
    for (var i = 0; i < xs.length; i++) {
      var x = xs[i], y = f0(x), slow = i < 2, xc = tb.cell(i, 0), yc = tb.cell(i, 1), ms = slow ? 650 : 270;
      xc.classList.add('hl');
      await Promise.all([fly(c, s, xc, A, x, 'x', ms), fly(c, s, xc, B, x, 'x', ms)]);
      A.textContent = B.textContent = x; A.classList.add('on'); B.classList.add('on');
      await wait(c, slow ? 380 : 100);
      R.textContent = num(y); R.classList.add('on'); R.classList.toggle('zero', y === 0);
      await wait(c, slow ? 480 : 130);
      await fly(c, s, R, yc, num(y), '', ms);
      yc.textContent = num(y); xc.classList.remove('hl');
      if (y === 0) { xc.classList.add('g'); yc.classList.add('g'); }
      dot(g, x, y, c, y === 0 ? '#1eb861' : null);
      A.textContent = B.textContent = R.textContent = ''; [A, B, R].forEach(function (e) { e.classList.remove('on', 'zero'); });
      await wait(c, slow ? 300 : 60);
    }
    await drawCurve(c, curve(g, f0), 1200);
    res.classList.add('in');
  } };
}
/* ---------- 3. Неравенство ---------- */
function s3(s) {
  title(s, 'Как найти решение неравенства?');
  lead(s, 'Теперь вместо знака <b>равно</b> стоит <b>больше</b>. Решений бесконечно много, поэтому ищем целые участки оси x, где неравенство истинно.');
  eq(panel(s, 32, 140, 230, 76, '', '1 · Дано'), 'x² − 6x + 5 > 0');
  var btn = sbtn(s, 32, 246, 230, 'Проверить все x');
  var res = panel(s, 32, 322, 230, 190, 'good appear', 'Ответ');
  txt(res, 'Нашли два промежутка: <span class="m">x &lt; 1</span> и <span class="m">x &gt; 5</span>.<br><br>Дальше для простоты параболу не рисуем: решение показываем на числовой прямой. Зелёный - истина, красный - ложь.').style.fontSize = '14px';
  var g = graph(panel(s, 286, 140, 642, 280, '', '2 · График'), 4, 20, 630, 252, { yr: [-6, 10] });
  curve(g, f0, 'cv', true);
  var p3 = panel(s, 286, 446, 642, 66, 'appear', '3 · Числовая прямая');
  var nl = numline(p3, 4, 16, 630, 46);
  var IV = ivsA(0);
  var pt = S('g', { opacity: 0 }, g.over), vx = S('line', { class: 'proj' }, pt), vy = S('line', { class: 'proj' }, pt), dt = S('circle', { r: 7, class: 'dt' }, pt);
  var lx = T(pt, 0, 0, '', { class: 'lab', 'text-anchor': 'middle' }), ly = T(pt, 0, 0, '', { class: 'lab', 'text-anchor': 'end' });
  return { btn: btn, play: async function (c) {
    pt.setAttribute('opacity', 1);
    await tween(c, 6500, function (t) {
      var x = g.xr[0] + (g.xr[1] - g.xr[0]) * t, y = f0(x), X = g.X(x), Y = g.Y(y), ok = y > 0, col = ok ? '#147b40' : '#e11d48';
      fillBg(g, IV, x);
      vx.setAttribute('x1', X); vx.setAttribute('x2', X); vx.setAttribute('y1', Y); vx.setAttribute('y2', g.Y(0));
      vy.setAttribute('x1', g.X(0)); vy.setAttribute('x2', X); vy.setAttribute('y1', Y); vy.setAttribute('y2', Y);
      dt.setAttribute('cx', X); dt.setAttribute('cy', Y); dt.style.fill = ok ? '#1eb861' : '#ee2b54';
      lx.setAttribute('x', X); lx.setAttribute('y', g.Y(0) + (y >= 0 ? 15 : -15)); lx.textContent = 'x = ' + num(x); lx.style.fill = col;
      ly.setAttribute('x', g.X(0) - 6); ly.setAttribute('y', Y); ly.textContent = num(y); ly.style.fill = col;
    });
    pt.setAttribute('opacity', 0);
    [1, 5].forEach(function (v) { S('circle', { cx: g.X(v), cy: g.Y(0), r: 6, class: 'open' }, g.over); });
    nl.paint(IV); nl.open([1, 5]); p3.classList.add('in');
    await wait(c, 450);
    res.classList.add('in');
  } };
}
/* ---------- 4. И, ИЛИ ---------- */
var EX4 = {
  and: { sym: '∧', word: 'И', expr: '(x > 20) ∧ (x < 50)', parts: [['x > 20', function (x) { return x > 20; }, 20], ['x < 50', function (x) { return x < 50; }, 50]], f: function (p, q) { return p && q; },
    res: 'Решение - снова промежуток: <span class="m">20 &lt; x &lt; 50</span>. Обе части истинны только там, где их ответы перекрываются.' },
  or: { sym: '∨', word: 'ИЛИ', expr: '(x < 20) ∨ (x > 50)', parts: [['x < 20', function (x) { return x < 20; }, 20], ['x > 50', function (x) { return x > 50; }, 50]], f: function (p, q) { return p || q; },
    res: 'Решение - два промежутка: <span class="m">x &lt; 20</span> и <span class="m">x &gt; 50</span>. Хватает одной истинной части, поэтому ответы складываются.' }
};
function s4(s) {
  var op = L1S.op4, E = EX4[op], NL = { xr: [0, 70], pl: 110, ticks: [0, 10, 20, 30, 40, 50, 60, 70] };
  title(s, 'Как найти решение неравенства с логическими операторами?');
  lead(s, 'Логическое неравенство - это несколько простых неравенств, соединённых И или ИЛИ. Каждое решаем отдельно, а потом соединяем ответы - как систему или совокупность в математике.');
  var p1 = panel(s, 32, 140, 270, 120, '', '1 · Дано');
  var tgs = H('div', 'tgs', null, p1);
  ['and', 'or'].forEach(function (k) {
    var b = H('button', 'tg' + (k === op ? ' on' : ''), EX4[k].sym + ' ' + EX4[k].word + (ST.done['4' + k] ? '<i>✓</i>' : ''), tgs);
    b.type = 'button'; b.onclick = function () { if (L1S.op4 !== k) { L1S.op4 = k; showSlide(false); } };
  });
  var e = eq(p1, esc(E.expr), 'sm'); e.style.top = '60px';
  var btn = sbtn(s, 32, 284, 270, 'Решить');
  txt(panel(s, 32, 358, 270, 154, 'key', 'Как соединять'), '<b>И</b> - это <b>система</b>: нужны обе части сразу, поэтому берём <b>пересечение</b> ответов.<br><b>ИЛИ</b> - это <b>совокупность</b>: хватит одной части, поэтому берём <b>объединение</b>.').style.fontSize = '13.5px';
  var p2 = panel(s, 326, 140, 602, 176, '', '2 · Каждая часть');
  var lines = E.parts.map(function (pt, i) { return numline(p2, 4, 26 + i * 72, 594, 46, Object.assign({ label: pt[0] }, NL)); });
  var p3 = panel(s, 326, 340, 602, 90, '', '3 · Вместе');
  var m = numline(p3, 4, 26, 594, 46, Object.assign({ label: E.sym + ' ' + E.word }, NL));
  var res = panel(s, 326, 452, 602, 60, 'good appear', 'Ответ'); txt(res, E.res, 9).style.fontSize = '14px';
  var guide = at(H('div', 'vguide', null, s), 0, 158, null, 266); guide.style.display = 'none';
  var cuts = [20, 50], ivM = ivsOf(function (x) { return E.f(E.parts[0][1](x), E.parts[1][1](x)); }, cuts);
  var X0 = 326 + 2 + 4, span = function (x) { return NL.xr[0] + (NL.xr[1] - NL.xr[0]) * x; };
  return { btn: btn, key: '4' + op, play: async function (c) {
    for (var k = 0; k < 2; k++) {
      var part = E.parts[k], n = lines[k], iv = ivsOf(part[1], [part[2]]);
      await tween(c, 1100, function (t) { n.paint(iv, span(t)); });
      n.open([part[2]]);
      await wait(c, 250);
    }
    if (!c.instant) guide.style.display = '';
    await tween(c, 2400, function (t) { var x = span(t); m.paint(ivM, x); guide.style.left = (X0 + m.X(x)) + 'px'; });
    guide.style.display = 'none';
    m.open(cuts);
    await wait(c, 300);
    res.classList.add('in');
    var tick = tgs.children[op === 'and' ? 0 : 1]; if (!tick.querySelector('i')) tick.insertAdjacentHTML('beforeend', '<i>✓</i>');
  } };
}
/* ---------- 5. Параметр A ---------- */
function s5(s) {
  title(s, 'Что если добавить параметр A?');
  lead(s, 'Добавим к левой части число <b>A</b> и посмотрим, что станет с графиком при разных A.');
  eq(panel(s, 32, 140, 250, 76, '', '1 · Дано'), 'y = x² − 6x + 5 + A', 'sm');
  var btn = sbtn(s, 32, 246, 250, 'Перебрать A');
  var AS = [[0, '#141a2a'], [3, '#2f5bd3'], [-2, '#d48a00']], xs = range(0, 6);
  var tb = table(panel(s, 306, 140, 290, 284, '', '2 · Подставляем'), 14, 24, [50, 66, 66, 66], ['x'].concat(AS.map(function (a) { return 'A = ' + num(a[0]); })),
    xs.map(function (x) { return [String(x), num(f0(x)), '', '']; }));
  AS.forEach(function (a, i) { tb.head(i + 1).style.background = a[1]; });
  var g = graph(panel(s, 620, 140, 308, 284, '', '3 · График'), 4, 20, 296, 256, { yr: [-7, 9] });
  curve(g, f0, 'cv0', true);
  xs.forEach(function (x) { dot(g, x, f0(x)); });
  var res = panel(s, 32, 448, 896, 64, 'key appear', 'Вывод');
  txt(res, '<b>A</b> сдвигает весь график на A: вверх, если A &gt; 0, и вниз, если A &lt; 0. Форма параболы не меняется.', 18);
  return { btn: btn, play: async function (c) {
    for (var k = 1; k < AS.length; k++) {
      var A = AS[k][0], col = AS[k][1], fn = function (x) { return f0(x) + A; };
      for (var i = 0; i < xs.length; i++) {
        var cell = tb.cell(i, k + 1); cell.textContent = num(fn(xs[i])); if (!c.instant) cell.classList.add('pop');
        dot(g, xs[i], fn(xs[i]), c, col);
        await wait(c, 200);
      }
      var cv = curve(g, fn, 'cv', false, col);
      await drawCurve(c, cv, 800);
      var X = g.X(3) + (A > 0 ? -10 : 10), y1 = g.Y(-4), y2 = g.Y(-4 + A), dir = A > 0 ? 1 : -1;
      S('path', { d: 'M' + X + ' ' + y1 + 'V' + y2 + 'M' + (X - 6) + ' ' + (y2 + 8 * dir) + 'L' + X + ' ' + y2 + 'L' + (X + 6) + ' ' + (y2 + 8 * dir), stroke: col, 'stroke-width': 3, fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, g.over);
      T(g.over, X + (A > 0 ? -8 : 8), (y1 + y2) / 2, (A > 0 ? '+' : '') + num(A), { class: 'lab', 'text-anchor': A > 0 ? 'end' : 'start', style: 'fill:' + col });
      await wait(c, 600);
    }
    res.classList.add('in');
  } };
}
/* ---------- 6. Ищем A ---------- */
var AMIN = -3, AMAX = 9;
var WRONG = { 3: 'При A = 3 ложно при <span class="m">2 ≤ x ≤ 4</span>.', 4: 'При A = 4 в x = 3 выходит <span class="m">0 &gt; 0</span> - ложь.', 6: 'Подходит, но есть A меньше.' };
var RIGHT = '<b>Верно!</b> Вершина поднялась до 1, вся парабола выше нуля.';
function s6(s) {
  var o = L1S.s6;
  title(s, 'Как найти A в неравенстве?');
  lead(s, 'Цель - подобрать такое <b>A</b>, чтобы <b>любой</b> x был решением. Двигайте A и смотрите, как поднимается парабола и меняется ответ.');
  eq(panel(s, 32, 140, 250, 64, '', '1 · Дано'), 'x² − 6x + 5 + A > 0', 'sm');
  var p2 = panel(s, 32, 228, 250, 116, '', '2 · Параметр A');
  var alab = H('div', 'alab', '', p2), track = H('div', 'track', null, p2);
  var segs = range(AMIN, AMAX).map(function () { return H('i', null, null, track); });
  var thumb = H('div', 'thumb', null, track); thumb.tabIndex = 0; thumb.setAttribute('role', 'slider'); thumb.setAttribute('aria-label', 'Параметр A'); thumb.setAttribute('aria-valuemin', AMIN); thumb.setAttribute('aria-valuemax', AMAX);
  H('div', 'tends', '<span>' + num(AMIN) + '</span><span>' + AMAX + '</span>', p2);
  var p4 = panel(s, 32, 364, 250, 148, '', 'Сейчас'), body = txt(p4, '', 18);
  var g = graph(panel(s, 306, 140, 622, 280, '', '3 · График'), 4, 20, 610, 252, { yr: [-6, 12] });
  curve(g, f0, 'ghost', true);
  var cv = curve(g, f0, 'cv', true);
  var nl = numline(panel(s, 306, 446, 622, 66, '', '4 · Числовая прямая'), 4, 16, 610, 46);
  var SEGW = (206 - 4 - 2 * (AMAX - AMIN)) / (AMAX - AMIN + 1);

  function status(A) {
    if (A < 4) { var r = Math.sqrt(4 - A); return ['bad', 'При <span class="m">A = ' + num(A) + '</span> неравенство ложно на отрезке <span class="m">' + num(3 - r) + ' ≤ x ≤ ' + num(3 + r) + '</span>: там парабола не выше нуля.']; }
    if (A === 4) return ['bad', 'При <span class="m">A = 4</span> ложно только в точке <span class="m">x = 3</span>: там 0 &gt; 0 - ложь.'];
    return ['good', 'При <span class="m">A = ' + num(A) + '</span> неравенство истинно при любом x.'];
  }
  function question() {
    p4.className = 'pn warn'; p4.querySelector('.tab').textContent = 'Вопрос';
    body.style.fontSize = '13.5px'; body.style.top = '16px';
    body.innerHTML = '<b>Какое наименьшее A</b> подходит для любого x?<div class="qts"></div><div class="fb"></div>';
    var qs = body.querySelector('.qts'), fb = body.querySelector('.fb');
    [3, 4, 5, 6].forEach(function (v) {
      var b = H('button', 'qt' + (o.tried[v] ? (v === 5 ? ' yes' : ' no') : ''), String(v), qs); b.type = 'button';
      if (ST.fin) b.disabled = true;
      b.onclick = function () {
        o.tried[v] = true;
        if (v === 5) {
          qs.querySelectorAll('.qt').forEach(function (e) { e.disabled = true; }); b.className = 'qt yes';
          fb.innerHTML = RIGHT;
          p4.className = 'pn good'; set(5, true); finish();
        } else { b.className = 'qt'; void b.offsetWidth; b.className = 'qt no'; fb.innerHTML = WRONG[v]; }
        fitTexts(s);
      };
    });
    if (ST.fin) { fb.innerHTML = RIGHT; p4.className = 'pn good'; }
    fitTexts(s);
  }
  function set(A, user) {
    A = Math.max(AMIN, Math.min(AMAX, A));
    var moved = A !== o.A; o.A = A;
    if (user) o.seen[A] = true;
    alab.textContent = 'A = ' + num(A);
    segs.forEach(function (e, i) { var v = AMIN + i; e.className = o.seen[v] ? (v > 4 ? 't' : 'f') : ''; });
    thumb.style.left = (2 + (A - AMIN) * (SEGW + 2) + SEGW / 2) + 'px';
    thumb.className = 'thumb' + (o.seen[A] ? (A > 4 ? ' t' : ' f') : '');
    thumb.setAttribute('aria-valuenow', A);
    cv.setAttribute('d', pathD(g, function (x) { return f0(x) + A; }));
    var IV = ivsA(A); fillBg(g, IV); nl.paint(IV);
    if (!o.q) {
      var st = status(A), any = Object.keys(o.seen).length > 0;
      p4.className = 'pn' + (any ? ' ' + st[0] : ''); body.innerHTML = st[1]; body.style.fontSize = ''; fitTexts(s);
      if (user && moved && A > 4 && Object.keys(o.seen).some(function (k) { return +k <= 4; })) {
        o.q = true; setTimeout(function () { if (p4.isConnected) question(); }, 900);
      }
    }
  }
  function fromPointer(ev) { var r = track.getBoundingClientRect(), f = (ev.clientX - r.left) / r.width; return AMIN + Math.round(f * (AMAX - AMIN + 1) - 0.5); }
  track.addEventListener('pointerdown', function (ev) {
    ev.preventDefault(); track.setPointerCapture(ev.pointerId); set(fromPointer(ev), true); thumb.focus({ preventScroll: true });
    function mv(e2) { set(fromPointer(e2), true); }
    function up() { track.removeEventListener('pointermove', mv); track.removeEventListener('pointerup', up); track.removeEventListener('pointercancel', up); }
    track.addEventListener('pointermove', mv); track.addEventListener('pointerup', up); track.addEventListener('pointercancel', up);
  });
  thumb.addEventListener('keydown', function (e) {
    var d = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
    if (d) { e.preventDefault(); set(o.A + d, true); }
  });
  set(o.A, false);
  if (o.q) question();
  return {};
}
LESSONS[0].steps = [
  { name: 'Обзор', build: s1 },
  { name: 'Уравнение', build: s2 },
  { name: 'Неравенство', build: s3 },
  { name: 'И и ИЛИ', build: s4, done: function () { return ST.done['4and'] && ST.done['4or']; } },
  { name: 'Параметр A', build: s5 },
  { name: 'Ищем A', build: s6, done: function () { return ST.fin; } }
];
/* ================= Уроки 2–4: один пример - (x ≥ 10) ∨ (A > 2x − 2), ответ A = 17 ================= */
var EX = function (x, A) { return x >= 10 || A > 2 * x - 2; };
var XN = 12, AMAX = 17;
var L2 = { ex5: { A: 8, seen: {} }, ex6: { A: 16, seen: {} }, v5: false, v6: false, tried6: {}, rev: 0 };
var L3 = { rev: 0, g: { tried: {} } }, L4 = { rev: 0, ga: { tried: {} }, gb: { tried: {} }, gc: { tried: {} } };
function firstBad(A) { for (var x = 1; x <= 99; x++) if (!EX(x, A)) return x; return null; }
function badRange(A) { var b = []; for (var x = 1; x <= 99; x++) if (!EX(x, A)) b.push(x); return b; }
function bound(A) { return (A + 2) / 2; }
var COND = 'x >= 10 or A > 2*x - 2';
function examText(mark) {
  var a = 'тождественно истинно, т. е. принимает значение 1 при любом целом положительном x', m = 'наименьшего целого неотрицательного числа A';
  return 'Для какого ' + (mark === 'min' ? '<mark>' + m + '</mark>' : m) + ' выражение <span class="m">(x ≥ 10) ∨ (A &gt; 2x − 2)</span> ' + (mark === 'all' ? '<mark>' + a + '</mark>' : a) + '?';
}
function overview(s, mark, tiles) {
  title(s, 'Обзор урока', true);
  txt(key(panel(s, 32, 104, 896, 104, '', 'Задание ЕГЭ'), 'dano'), examText(mark), 22).style.fontSize = '16.5px';
  tiles.forEach(function (t, i) {
    var b = key(at(H('button', 'tile w3', '<span class="tab">' + (i + 1) + '</span>' + t.ig + '<div class="tt">' + t.title + '</div><div class="td">' + t.text + '</div>', s), 32 + i * 307, 244, 282, 268), 'tile' + i);
    b.type = 'button'; b.title = 'Открыть шаг ' + (t.go + 1); b.onclick = function () { go(t.go); };
  });
  return {};
}
/* ---------- подстановка: строки стоят знак под знаком, каждая вырастает из предыдущей ---------- */
function subst(p, left, top, pyMode) {
  var Ls = pyMode ? [{ v: 'x' }, '&gt;=', '10'] : ['(', { v: 'x' }, '≥', '10', ')'];
  var Rs = pyMode ? [{ v: 'A' }, '&gt;', { calc: 1 }] : ['(', { v: 'A' }, '&gt;', { calc: 1 }, ')'];
  var OP = pyMode ? 'or' : '∨', B = pyMode ? boolTxt : TV, mul = pyMode ? '*' : '·', minus = pyMode ? ' - ' : ' − ', ge = pyMode ? ' &gt;= ' : ' ≥ ';
  var word = function (v) { return pyMode ? (v ? 'True' : 'False') : (v ? 'истина' : 'ложь'); };
  var cOp = 2 + Ls.length, cR = cOp + 1, cRes = cR + Rs.length, spanL = '2 / ' + cOp, spanR = cR + ' / ' + cRes;
  var h = '';
  function item(r, c, html, cls, attr) { h += '<div class="it' + (cls ? ' ' + cls : '') + '" style="grid-row:' + r + ';grid-column:' + c + '"' + (attr || '') + '>' + html + '</div>'; }
  ['Шаблон', 'Подставили', 'Посчитали', 'Итог'].forEach(function (t, i) { item(i + 1, 1, t, 'lbl' + (i > 1 ? ' r' + (i + 1) : '')); });
  item(3, spanL, '', 'bk r3', ' data-bk="L"'); item(3, spanR, '', 'bk r3', ' data-bk="R"');
  function side(toks, c0) {
    toks.forEach(function (t, i) {
      var c = c0 + i;
      if (typeof t === 'string') { for (var r = 1; r <= 3; r++) item(r, c, t, r === 3 ? 'r3' : ''); return; }
      if (t.v) { var ca = t.v === 'A'; item(1, c, '<b class="pv ' + (ca ? 'a' : 'xv') + '" data-v="' + t.v + '">' + t.v + '</b>'); item(2, c, '<span class="ph ' + (ca ? 'sa' : 'sx') + '" data-s="' + t.v + '"></span>'); item(3, c, '', 'r3 ' + (ca ? 'va' : 'vx'), ' data-c="' + t.v + '"'); return; }
      item(1, c, '2' + mul + '<b class="pv xv" data-v="x2">x</b>' + minus + '2');
      item(2, c, '2' + mul + '<span class="ph sx" data-s="x2"></span>' + minus + '2');
      item(3, c, '', 'r3', ' data-c="calc"');
    });
  }
  side(Ls, 2); side(Rs, cR);
  for (var r = 1; r <= 4; r++) item(r, cOp, OP, r > 2 ? 'r' + r : '');
  item(4, spanL, '', 'r4', ' data-ch="L"'); item(4, spanR, '', 'r4', ' data-ch="R"'); item(4, cRes, '', 'r4 res', ' data-ch="res"');
  var e = at(H('div', 'sub2', h, p), left, top);
  e.style.gridTemplateColumns = (pyMode ? [76, 34, 28, 24, 26, 34, 16, 88, 74] : [76, 12, 34, 18, 24, 12, 18, 12, 34, 16, 88, 12, 74]).map(function (w) { return w + 'px'; }).join(' ');
  var q = function (sel) { return e.querySelector(sel); };
  var slot = function (k) { return q('[data-s="' + k + '"]'); }, cv = function (k) { return q('[data-c="' + k + '"]'); };
  var ch = function (k) { return q('[data-ch="' + k + '"]'); }, bk = function (k) { return q('[data-bk="' + k + '"]'); }, pv = function (k) { return q('[data-v="' + k + '"]'); };
  function put(k, v) { var el = slot(k); el.textContent = v == null ? '' : v; el.classList.toggle('on', v != null); }
  var api = { el: e, A: null, tpl: e };
  api.setA = function (A) { api.A = A; put('A', A); };
  api.clear = function () {
    put('x', null); put('x2', null); e.classList.remove('s3', 's4');
    ['L', 'R'].forEach(function (k) { bk(k).className = 'it bk r3'; ch(k).innerHTML = ''; });
    ch('res').innerHTML = '';
  };
  api.result = function () { return ch('res').querySelector('.tv') || e; };
  api.run = async function (c, s, o) {
    var A = api.A, x = o.x, lt = x >= 10, rv = 2 * x - 2, rt = A > rv, r = lt || rt, slow = o.slow && !c.instant;
    var step = slow && o.step ? o.step : function () { return Promise.resolve(); }, say = slow && o.say ? o.say : function () {};
    api.clear();
    if (o.row) { o.row.focusA(true); o.row.focusX(x); }
    if (slow && o.srcA) {
      put('A', null); pv('A').classList.add('hit');
      if (o.known) { put('A', A); await glow(c, [o.srcA, slot('A')]); } else await drag(c, s, o.srcA, slot('A'), String(A), 'flyv', 550);
      pv('A').classList.remove('hit');
      say('На место A в шаблоне встаёт число ' + A + '.');
    }
    put('A', A);
    if (slow) {
      await step(c, 'Подставить x');
      pv('x').classList.add('hit'); pv('x2').classList.add('hit');
      if (o.known) { put('x', x); put('x2', x); await glow(c, [o.srcX, slot('x'), slot('x2')]); } else await drag(c, s, o.srcX, [slot('x'), slot('x2')], String(x), 'flyv', 550);
      pv('x').classList.remove('hit'); pv('x2').classList.remove('hit');
    }
    put('x', x); put('x2', x);
    say('x = ' + x + ' встаёт на оба места, где в шаблоне стоит x.');
    cv('x').textContent = x; cv('A').textContent = A;
    if (slow) {
      await step(c, 'Посчитать');
      cv('calc').innerHTML = '<span class="wk">2' + mul + x + minus + '2</span>'; e.classList.add('s3');
      await wait(c, 900);
    }
    cv('calc').innerHTML = slow ? '<span class="got">' + rv + '</span>' : String(rv);
    e.classList.add('s3');
    say('Считаем: 2' + mul + x + minus + '2 = ' + rv + '. Теперь в каждой скобке осталось просто сравнить два числа.');
    if (slow) await step(c, 'Какая скобка истинна?');
    e.classList.add('s4');
    async function colour(k, v) {
      bk(k).className = 'it bk r3 ' + (v ? 't' : 'f'); ch(k).innerHTML = B(v);
      if (slow) { ch(k).firstChild.classList.add('pop'); await wait(c, 750); }
    }
    await colour('L', lt); await colour('R', rt);
    say('Левая скобка: ' + x + ge + '10, это ' + word(lt) + '. Правая скобка: ' + A + ' &gt; ' + rv + ', это ' + word(rt) + '.');
    if (slow) await step(c, 'Итог');
    ch('res').innerHTML = '→ ' + B(r);
    if (slow) { ch('res').querySelector('.tv').classList.add('pop'); await wait(c, 450); }
    say(r ? 'Хотя бы одна скобка истинна, поэтому всё выражение истинно.' : 'Обе скобки ложны, поэтому всё выражение ложно.');
    return r;
  };
  return api;
}
/* ---------- строки «A = …»: клетки x = 1 … 12 ---------- */
function rowsView(p, o) {
  o = o || {};
  var W = o.w || 880, X0 = o.x0 || 150, CW = o.cw || 48, CH = o.ch || 30, RH = o.rh || 62, Y0 = o.y0 || 4;
  var Hh = o.h || (Y0 + (o.rows || 1) * RH);
  var svg = S('svg', { width: W, height: Hh, viewBox: '0 0 ' + W + ' ' + Hh, class: 'gr rows' }, p);
  svg.style.left = (o.left == null ? 6 : o.left) + 'px'; svg.style.top = (o.top || 22) + 'px';
  var X = function (v) { return X0 + (v - 0.5) * CW; };
  var rows = [];
  function add(i, A) {
    var y = Y0 + i * RH, g = S('g', {}, svg), r = { A: A, g: g, cells: {}, num: {}, upto: 0, y: y };
    r.ahl = S('rect', { y: y + CH / 2 - 13, height: 26, rx: 6, class: 'ahl', opacity: 0 }, g);
    r.lab = T(g, 6, y + CH / 2, '', { style: 'fill:#141a2a;font-size:' + (CW < 30 ? 14 : 16) + 'px' });
    r.xtag = T(g, X0 - 8, y + CH + 11, 'x:', { 'text-anchor': 'end', class: 'xtag' });
    for (var v = 1; v <= XN; v++) {
      r.cells[v] = S('rect', { x: X0 + (v - 1) * CW + 1.5, y: y, width: CW - 3, height: CH, rx: 5, class: 'cl' }, g);
      r.num[v] = T(g, X(v), y + CH + 11, v, { 'text-anchor': 'middle' });
    }
    r.fx = S('rect', { y: y - 2.5, width: CW, height: CH + 5, rx: 7, class: 'fx', opacity: 0 }, g);
    r.st = T(g, X0 + XN * CW + 10, y + CH / 2, '', { style: 'font-size:18px' });
    r.setA = function (a, keep) { r.A = a; r.lab.textContent = 'A = ' + a; if (!keep) r.upto = 0; r.paint(); r.done(null); };
    r.paint = function () { for (var v = 1; v <= XN; v++) r.cells[v].setAttribute('class', 'cl' + (v <= r.upto ? (EX(v, r.A) ? ' t' : ' f') : '')); };
    r.cell = function (v, st) { r.cells[v].setAttribute('class', 'cl' + (st === true ? ' t' : st === false ? ' f' : st ? ' ' + st : '')); };
    r.done = function (ok) { r.st.textContent = ok == null ? '' : ok ? '✓' : '✗'; r.st.style.fill = ok ? '#147b40' : '#e11d48'; };
    r.show = function (on) { g.setAttribute('opacity', on ? 1 : 0); };
    r.focusA = function (on) {
      if (on) { try { var b = r.lab.getBBox(); r.ahl.setAttribute('x', b.x - 6); r.ahl.setAttribute('width', b.width + 12); } catch (e) {} }
      r.ahl.setAttribute('opacity', on ? 1 : 0);
    };
    r.focusX = function (v) {
      for (var k = 1; k <= XN; k++) r.num[k].classList.toggle('xon', k === v);
      r.xtag.classList.toggle('xon', v != null);
      r.fx.setAttribute('opacity', v == null ? 0 : 1);
      if (v != null) r.fx.setAttribute('x', X0 + (v - 1) * CW);
    };
    r.setA(A);
    rows.push(r);
    return r;
  }
  return { svg: svg, add: add, rows: rows };
}
// полоска «какие A уже проверили»: A = 0 … 17
function aStrip(p, left, top, W, o) {
  o = o || {};
  var X0 = o.x0 || 150, CW = o.cw || 32, n = AMAX + 1;
  var svg = S('svg', { width: W, height: 46, viewBox: '0 0 ' + W + ' 46', class: 'gr rows' }, p); svg.style.left = left + 'px'; svg.style.top = top + 'px';
  T(svg, X0 - 8, 13, 'A:', { 'text-anchor': 'end', class: 'xtag' });
  var st = { cells: {}, nums: {} };
  for (var a = 0; a < n; a++) {
    st.cells[a] = S('rect', { x: X0 + a * CW + 1, y: 1, width: CW - 2, height: 24, rx: 4, class: 'cl' }, svg);
    st.nums[a] = T(svg, X0 + (a + 0.5) * CW, 36, a, { 'text-anchor': 'middle', style: CW < 22 ? 'font-size:9.5px' : '' });
  }
  st.mark = function (a, ok) { st.cells[a].setAttribute('class', 'cl' + (ok === true ? ' t' : ok === false ? ' f' : ok ? ' ' + ok : '')); };
  st.cur = function (a) { for (var k = 0; k < n; k++) { st.cells[k].classList.toggle('acur', k === a); st.nums[k].classList.toggle('aon', k === a); } };
  st.reset = function () { for (var k = 0; k < n; k++) st.mark(k, null); st.cur(null); };
  return st;
}
// «что сейчас проверяем» для слайдов с кодом: строка текущего A и полоска A
function picP(s, g) {
  g = g || [496, 232, 432, 150];
  var p = key(panel(s, g[0], g[1], g[2], g[3], '', 'Что сейчас проверяем'), 'line');
  var row = rowsView(p, { w: 424, x0: 76, cw: 26, ch: 24, h: 52, left: 4, top: 22 }).add(0, 0);
  var strip = aStrip(p, 4, 90, 424, { x0: 76, cw: 18 });
  return { p: p, row: row, strip: strip };
}
// программа с all(): общий слайд уроков 3 и 4
var PROG = ['for A in range(0, 18):', '    if all(' + COND + ' for x in range(1, 13)):', '        print(A)', '        break'];
function progSlide(s, o) {
  hd(s, o.title, o.lead);
  var code = codeP(s, PROG, o.fresh, [32, 96, 896]), B0 = code.bottom;
  var btn = key(sbtn(s, 32, B0 + 14, 200, 'Запустить'), 'btn');
  editorBtn(s, 252, B0 + 20, 200, PROG.join('\n').replace('range(0, 18)', 'range(0, 100)').replace('range(1, 13)', 'range(1, 100)') + '\n');
  var np = key(panel(s, 32, B0 + 80, 440, 440 - B0, '', o.tab), 'note'), body = txt(np, '', 20);
  var con = conBox(s, [496, B0 + 14, 432, 80], 2);
  var pic = picP(s, [496, B0 + 112, 432, 408 - B0]), row = pic.row, strip = pic.strip;
  function say(i) { if (body.children.length > i) return; body.insertAdjacentHTML('beforeend', '<div class="rv slin">' + o.notes[i] + '</div>'); fitTexts(s); }
  return { btn: btn, play: async function (c) {
    body.innerHTML = ''; con.clear(); strip.reset();
    for (var a = 0; a <= AMAX; a++) {
      code.cb.mark(1); strip.cur(a); row.setA(a); await wait(c, a < 2 ? 350 : 20);
      code.cb.mark(2);
      var fb = firstBad(a);
      for (var x = 1; x <= XN; x++) { row.cell(x, o.skip && fb != null && x > fb ? 'sk' : EX(x, a)); await wait(c, a < 2 ? 90 : 4); }
      row.done(fb == null); strip.mark(a, fb == null);
      if (a === 0) say(0);
      await wait(c, a < 2 ? 450 : 30);
      if (fb == null) { code.cb.mark(3); con.print(a + '   ✅'); await wait(c, 650); code.cb.mark(4); say(1); await wait(c, 650); break; }
    }
    code.cb.mark(null); strip.cur(null); say(2);
  } };
}
/* ================= Урок 2: Как подобрать A вручную? ================= */
var IG2 = {
  cells: ig('<path d="M6 30H172" stroke="#2f5bd3" stroke-width="4" stroke-linecap="round"/>' + range(0, 7).map(function (i) { return '<circle cx="' + (22.5 + i * 19) + '" cy="30" r="4.5" fill="#fff" stroke="#141a2a" stroke-width="2"/>'; }).join('') +
    '<path d="M89 48v20M82 61l7 8 7-8" fill="none" stroke="#141a2a" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>' + cellsIg(82, 'nnnnnnnn', 14, 17, 2, 26)),
  calc: ig('<text x="89" y="20" text-anchor="middle" style="font-size:12px;fill:#2f5bd3">(x≥10) ∨ (A &gt; 2x−2)</text><text x="89" y="46" text-anchor="middle" style="font-size:12px">(5≥10) ∨ (8 &gt; 2·5−2)</text><text x="89" y="72" text-anchor="middle" style="font-size:12px">(5≥10) ∨ (8 &gt; 8)</text>' +
    '<rect class="r" x="56" y="90" width="66" height="26" rx="5"/><text x="89" y="103" text-anchor="middle" style="font-size:12px">ложь</text>'),
  slide: ig(rowIg([['A=16', 'ggggggggrggg', '✗']]) + '<rect x="42" y="96" width="126" height="10" rx="5" fill="#fff" stroke="#141a2a" stroke-width="2"/><circle cx="140" cy="101" r="9" fill="#1eb861" stroke="#141a2a" stroke-width="2"/>')
};
var TILES2 = [
  { title: 'Только целые x', text: 'Проверяем x = 1, 2, 3, … - каждое отдельно.', ig: IG2.cells, go: 1 },
  { title: 'Подставляем', text: 'Числа - в шаблон, считаем, красим клетку.', ig: IG2.calc, go: 2 },
  { title: 'Двигаем A', text: 'Ищем A, при котором красных клеток нет.', ig: IG2.slide, go: 4 }
];
function v1(s) { return overview(s, 'all', TILES2); }
function v2(s) {
  hd(s, 'Какие x нужно проверить?', 'В уроке 1 x мог быть любым числом. А что сказано в этом задании?');
  var cp = CP(s, 'В задании'), t = txt(cp, '…выражение истинно при любом <span class="hm">целом положительном</span> x.', 34);
  t.style.fontSize = '19px';
  var btn = BTN(s, 'Показать');
  var NOTE1 = 'В уроке 1 x мог быть любым числом: 2,5, 0, −1. Парабола есть при каждом x, поэтому мы красили всю прямую целиком.';
  var nt = NOTE(s, '', 'Урок 1', NOTE1);
  var lp = LP(s, 'Какие x проверяем');
  var X0 = 150, CW = 48, CY = 100, X = function (v) { return X0 + (v - 0.5) * CW; };
  var svg = S('svg', { width: 880, height: 186, viewBox: '0 0 880 186', class: 'gr rows' }, lp); svg.style.left = '6px'; svg.style.top = '20px';
  var axis = S('g', {}, svg);
  S('path', { d: 'M' + X(-1.7) + ' ' + CY + 'H' + X(13.1), class: 'nl' }, axis);
  S('path', { d: 'M' + (X(13.1) - 9) + ' ' + (CY - 7) + 'L' + X(13.1) + ' ' + CY + 'L' + (X(13.1) - 9) + ' ' + (CY + 7), class: 'nl' }, axis);
  T(svg, X(13.1) + 12, CY, 'x', { style: 'font-size:16px;fill:#141a2a' });
  range(-1, 12).forEach(function (v) { S('line', { x1: X(v), x2: X(v), y1: CY - 7, y2: CY + 7, class: 'ax', style: 'stroke-width:1.5' }, axis); T(svg, X(v), CY + 30, v < 0 ? '−1' : v, { 'text-anchor': 'middle', style: 'font-size:12px' }); });
  var cap = T(svg, X(-1.7), 28, '', { style: 'font-size:15px;fill:#2f5bd3' });
  var odd = S('g', {}, svg);
  [[2.5, '2,5'], [-1, '−1'], [0, '0']].forEach(function (d) {
    S('circle', { cx: X(d[0]), cy: CY, r: 7, class: 'oddd' }, odd);
    T(odd, X(d[0]), CY - 26, d[1] + ' ✗', { 'text-anchor': 'middle', style: 'font-size:13px;fill:#e11d48' });
  });
  var cells = {};
  range(1, XN).forEach(function (v) { cells[v] = S('rect', { class: 'cl' }, svg); });
  function grow(k, vis) {
    range(1, XN).forEach(function (v) {
      var w = 14 + (CW - 3 - 14) * k, h = 14 + (32 - 14) * k, r = cells[v];
      r.setAttribute('x', X(v) - w / 2); r.setAttribute('y', CY - h / 2); r.setAttribute('width', w); r.setAttribute('height', h); r.setAttribute('rx', 7 - 2 * k);
      r.setAttribute('opacity', vis === undefined ? 1 : vis);
    });
  }
  function start() { axis.setAttribute('opacity', 1); odd.setAttribute('opacity', 0); grow(0, 0); cap.textContent = 'Урок 1: подходит любое x'; t.querySelector('.hm').classList.remove('on'); nt.set('', 'Урок 1', NOTE1); }
  start();
  return { btn: btn, play: async function (c) {
    start();
    t.querySelector('.hm').classList.add('on');
    nt.set('key', 'Читаем', 'А здесь сказано: при любом <b>целом положительном</b> x. Значит, x может быть только 1, 2, 3 и так далее.');
    await wait(c, 2200);
    cap.textContent = 'Дробные, ноль и отрицательные - не проверяем';
    odd.setAttribute('opacity', 1);
    nt.set('key', 'Лишние x', '2,5 не целое число, а 0 и −1 не положительные. Их проверять не нужно.');
    await wait(c, 2200);
    cap.textContent = 'Остаются x = 1, 2, 3, …';
    for (var v = 1; v <= XN; v++) { cells[v].setAttribute('opacity', 1); await wait(c, 110); }
    nt.set('key', 'Остаются', 'Остаются отдельные числа 1, 2, 3 и так далее. Между ними проверять нечего, поэтому каждое x проверим по отдельности.');
    await wait(c, 2400);
    odd.setAttribute('opacity', 0);
    await tween(c, 900, function (k) { grow(ease(k)); axis.setAttribute('opacity', 1 - 0.85 * k); });
    cap.textContent = 'Каждое x - своя клетка';
    nt.set('good', 'Рисуем', 'Чтобы каждое x было видно отдельно, нарисуем его клеткой. Зелёная клетка значит, что выражение истинно, а красная, что ложно.');
  } };
}
function v3(s) {
  hd(s, 'Подставим A = 8', 'Возьмём A = 8 и проверим каждое x: подставим числа в шаблон, посчитаем, покрасим клетку.');
  var sub = subst(CP(s), 12, 30); sub.A = 8;
  var btn = BTN(s, 'Подставить A', null, null, 300);
  var nt = NOTE(s, '', 'План', 'Сначала подставим A = 8, а потом по очереди x = 1, 2, 3 и так далее. Первое x разберём по шагам.');
  var row = rowsView(LP(s), ONE).add(0, 8);
  var step = stepper(btn, 6), say = function (h) { nt.set('key', 'Что происходит', h); };
  return { btn: btn, play: async function (c) {
    step.reset(); row.setA(8); sub.clear(); nt.set('', 'План', 'Сначала подставим A = 8, а потом по очереди x = 1, 2, 3 и так далее. Первое x разберём по шагам.');
    for (var x = 1; x <= XN; x++) {
      var first = x === 1, slow = x <= 2 || x === 5 || x === 10;
      var r = await sub.run(c, s, { row: row, x: x, srcX: row.num[x], srcA: first ? row.lab : null, slow: slow, known: !first, step: first ? step : null, say: first ? say : null });
      if (first) await step(c, 'Покрасить клетку');
      if (first) await cellFly(c, s, sub.result(), row.cells[x], r, true); else if (slow) await glow(c, [sub.result(), row.cells[x]]);
      row.upto = x; row.paint();
      if (first) { say('При x = 1 выражение истинно, поэтому клетка зелёная. Остальные x проверим так же.'); await step(c, 'Проверить остальные x'); }
      await wait(c, slow ? 600 : 300);
    }
    row.done(false); row.focusX(null);
    nt.set('bad', 'Вывод', 'При A = 8 получается <b>ложь</b>, когда x = 5, 6, 7, 8, 9.<br>Но нам нужно, чтобы подходил любой целый x.<br>Значит, A = 8 <b>не подходит</b>.');
  } };
}
function v4(s) {
  hd(s, 'Другие A - другие x', 'Сделаем то же самое для A = 12 и A = 17 - каждое A на своей строке.');
  var sub = subst(CP(s), 12, 30); sub.A = 8;
  var btn = BTN(s, 'Проверить ещё A');
  var nt = NOTE(s, '', 'Сравним', 'Строка для A = 8 у нас уже есть. Добавим ещё две строки: для A = 12 и для A = 17.');
  var rv = rowsView(LP(s), { rows: 3 }), r1 = rv.add(0, 8), r2 = rv.add(1, 12), r3 = rv.add(2, 17);
  r1.upto = XN; r1.paint(); r1.done(false); r2.show(false); r3.show(false);
  return { btn: btn, play: async function (c) {
    [r2, r3].forEach(function (r) { r.setA(r.A); r.show(false); });
    nt.set('', 'Сравним', 'Строка для A = 8 у нас уже есть. Добавим ещё две строки: для A = 12 и для A = 17.');
    for (var i = 0; i < 2; i++) {
      var r = [r2, r3][i]; r.show(true); sub.A = r.A;
      for (var x = 1; x <= XN; x++) {
        var slow = x === 1, v = await sub.run(c, s, { row: r, x: x, srcX: r.num[x], srcA: r.lab, slow: slow, known: true });
        if (slow) await glow(c, [sub.result(), r.cells[x]]);
        r.upto = x; r.paint();
        if (i === 1 && x === XN - 2) nt.set('good', 'Вывод', 'Чем больше A, тем меньше красных клеток.<br>При <b>A = 17</b> красных клеток нет: выражение истинно при любом x ✅');
        await wait(c, slow ? 400 : 170);
      }
      r.done(i === 1); r.focusX(null); r.focusA(false);
      await wait(c, 600);
    }
  } };
}
// ползунок A + клетки + проверка одного x (по умолчанию - первого красного); на клетку можно нажать
function explorer(s, o, onSet) {
  var sub = subst(CP(s, 'Проверим одно x'), 12, 30);
  var lp = LP(s), row = rowsView(lp, { y0: 14, h: 66 }).add(0, o.A);
  var holder = at(H('div', 'sl-holder', null, lp), 140, 80, 620, 116);
  var sl = aSlider(holder, 0, 20, { get: function () { return o.A; }, set: function (a, u) { set(a, u); }, seen: o.seen, good: function (a) { return firstBad(a) == null; } });
  var selX = null;
  range(1, XN).forEach(function (v) { row.cells[v].style.cursor = 'pointer'; row.cells[v].addEventListener('click', function () { selX = v; set(o.A, false); }); });
  function set(a, user) {
    if (user && a !== o.A) selX = null;
    o.A = a; if (user) o.seen[a] = true;
    var bad = badRange(a), x = selX || (bad.length ? bad[0] : 9);
    row.setA(a, true); row.upto = XN; row.paint(); row.done(!bad.length);
    sub.A = a; sub.run(ctx(true), s, { row: row, x: x }).catch(swallow);
    sl.draw();
    if (onSet) onSet(a, bad, x, user);
  }
  return { set: set, sub: sub, row: row, pick: function (x) { selX = x; } };
}
function badTxt(bad) { return '<span class="m">' + bad[0] + (bad.length > 1 ? ' … ' + bad[bad.length - 1] : '') + '</span>'; }
function v5(s) {
  var o = L2;
  hd(s, 'Двигаем A', 'Двигайте A ползунком - клетки перекрашиваются сразу. Нажмите на клетку, чтобы проверить её x.');
  var nt = NOTE(s, '', 'Сейчас', '', [548, 96, 380, 190]);
  var ex = explorer(s, o.ex5, function (a, bad, x, user) {
    nt.set(Object.keys(o.ex5.seen).length ? (bad.length ? 'bad' : 'good') : '', 'Сейчас',
      (bad.length ? 'Выражение ложно, когда x = ' + bad.join(', ') + '. При этих x обе скобки ложны.' : 'Красных клеток нет ✅ Выражение истинно при любом x.') +
      '<br><span class="dim">Слева подробно проверяется x = ' + x + '. Нажмите на любую клетку, чтобы проверить её.</span>');
    if (!bad.length && user && Object.keys(o.ex5.seen).some(function (k) { return firstBad(+k) != null; }) && !o.v5) { o.v5 = true; renderBar(); }
  });
  ex.set(o.ex5.A, false);
  return {};
}
function v6(s) {
  var o = L2;
  hd(s, 'Наименьшее A', 'Какое самое маленькое A делает все клетки зелёными? Ползунок по-прежнему работает.');
  var q = NOTE(s, 'warn', 'Вопрос', '', [548, 96, 380, 190]), body = q.t;
  var ex = explorer(s, o.ex6);
  var busy = false;
  body.innerHTML = '<b>Наименьшее целое A?</b><div class="qts"></div><div class="fb"></div>';
  var qs = body.querySelector('.qts'), fb = body.querySelector('.fb');
  async function check9(c, a) {
    ex.pick(9); ex.set(a, false);
    await ex.sub.run(c, s, { row: ex.row, x: 9, srcX: ex.row.num[9], srcA: ex.row.lab, slow: true, known: true });
    await glow(c, [ex.sub.result(), ex.row.cells[9]]);
  }
  [16, 17, 18].forEach(function (v) {
    var b = H('button', 'qt' + (o.tried6[v] ? (v === 17 ? ' yes' : ' no') : ''), String(v), qs); b.type = 'button';
    if (o.v6) b.disabled = true;
    b.onclick = async function () {
      if (busy) return; busy = true; o.tried6[v] = true;
      var c = ctx(false);
      try {
        if (v === 16) {
          b.className = 'qt no'; fb.innerHTML = 'Проверим x = 9…';
          await check9(c, 16);
          fb.innerHTML = 'Мало: при x = 9 получилось <span class="m">16 &gt; 16</span> - ложь.';
        } else if (v === 18) {
          b.className = 'qt no'; ex.set(18, false); fb.innerHTML = 'При A = 18 все клетки зелёные…'; await wait(c, 1200);
          ex.set(17, false); fb.innerHTML = '…но и при A = 17 тоже. Подходит, но есть меньше.';
        } else {
          qs.querySelectorAll('.qt').forEach(function (e) { e.disabled = true; }); b.className = 'qt yes';
          fb.innerHTML = 'Проверим x = 9…';
          await check9(c, 17);
          fb.innerHTML = '<b>Верно!</b> При x = 9: <span class="m">17 &gt; 16</span> - истина. Красных клеток нет ✅'; o.v6 = true; setRole(q.p, 'good'); renderBar();
        }
      } catch (e) { swallow(e); }
      busy = false; fitTexts(s);
    };
  });
  if (o.v6) { o.ex6.A = 17; fb.innerHTML = '<b>Верно!</b> A = 17: красных клеток нет ✅'; setRole(q.p, 'good'); }
  ex.set(o.ex6.A, false);
  return {};
}
function v7(s) {
  return review(s, L2, [
    { q: 'Какие x проверяем в этом задании?', opts: ['Только целые положительные: 1, 2, 3, …', 'Любые, как в уроке 1', 'Только от 1 до 10'], ok: 0, why: { 1: 'В задании сказано: при любом целом положительном x.', 2: 'Условие говорит про все целые положительные x, не только до 10.' },
      title: 'Только целые x', learned: 'Проверяем x = 1, 2, 3, … - каждое по отдельности.', ig: IG2.cells },
    { q: 'Как проверить одно x при A = 8?', opts: ['Посмотреть на соседние клетки', 'Подставить числа в шаблон и посчитать обе скобки', 'Сравнить x с 8'], ok: 1, why: { 0: 'Соседи ничего не говорят - каждое x считаем само.', 2: 'Нужно посчитать всё выражение, а не одно сравнение.' },
      title: 'Подставляем', learned: 'Подставили A и x, посчитали, получили истину или ложь.', ig: IG2.calc },
    { q: 'Как найти наименьшее подходящее A ползунком?', opts: ['Взять первое A, при котором есть зелёные x', 'Поднимать A, пока не исчезнет последний красный x', 'Взять A больше 10'], ok: 1, why: { 0: 'Зелёными должны быть все x, а не некоторые.', 2: 'Граница зависит от выражения, а не от числа 10.' },
      title: 'Двигаем A', learned: 'Поднимаем A, пока не исчезнет последний красный x.', ig: IG2.slide }
  ]);
}
LESSONS[1].steps = [
  { name: 'Обзор', build: v1 },
  { name: 'Целые x', build: v2 },
  { name: 'A = 8', build: v3 },
  { name: 'Другие A', build: v4 },
  { name: 'Ползунок', build: v5, done: function () { return L2.v5; } },
  { name: 'Наименьшее A', build: v6, done: function () { return L2.v6; } },
  { name: 'Итоги', build: v7, done: function () { return LESSONS[1].fin; } }
];
/* ================= Урок 3: Как подобрать A кодом? ================= */
var BLOCKS = {
  forA: 'for A in range(0, 18):',
  printA: '    print(A)',
  forX: '    for x in range(1, 13):',
  printAX: '        print(A, x)',
  printCheck: '        print(A, x, ' + COND + ')'
};
var IG3 = {
  loops: ig(range(0, 3).map(function (r) { return cellsIg(14 + r * 26, 'nnnnnnnn', 40, 13, 2, 20) + '<text x="34" y="' + (24 + r * 26) + '" text-anchor="end" style="font-size:11px">A=' + r + '</text>'; }).join('') + '<path d="M44 26h108" stroke="#2f5bd3" stroke-width="3" stroke-linecap="round"/><path d="M146 20l8 6-8 6" fill="none" stroke="#2f5bd3" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>'),
  row: ig(cellsIg(14, 'ggggrrrrrggg', 7, 12, 2, 22) + '<path d="M89 44v16M82 53l7 8 7-8" fill="none" stroke="#141a2a" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><rect x="54" y="68" width="70" height="30" rx="8" fill="#fff3c9" stroke="#141a2a" stroke-width="2"/><text x="89" y="83" text-anchor="middle" style="font-size:14px">???</text><rect class="r" x="62" y="106" width="54" height="22" rx="5"/><text x="89" y="117" text-anchor="middle" style="font-size:11px">False</text>'),
  stop: ig(range(0, 3).map(function (r) { var last = r === 3; return cellsIg(14 + r * 26, last ? 'gggggggg' : 'gggrrrgg', 30, 13, 2, 20) + '<text x="160" y="' + (24 + r * 26) + '" style="font-size:12px;fill:' + (last ? '#147b40' : '#e11d48') + '">' + (last ? '✓' : '✗') + '</text>'; }).join('') + '<text x="89" y="130" text-anchor="middle" style="font-size:12px">print + break</text>')
};
var TILES3 = [
  { title: 'Два цикла', text: 'Снаружи перебираем A, внутри - все x.', ig: IG3.loops, go: 3 },
  { title: 'Строка True и False', text: 'Для каждого A - строка значений. Нужен один ответ.', ig: IG3.row, go: 7 },
  { title: 'Первое A - ответ', text: 'Печатаем подходящее A и останавливаемся.', ig: IG3.stop, go: 8 }
];
function w1(s) { return overview(s, 'min', TILES3); }
function w2(s) {
  hd(s, 'Как мы искали A вручную', 'Вспомним прошлый урок: что именно мы делали руками?');
  var cp = CP(s, 'Что мы делали'), st = txt(cp, '', 26);
  var btn = BTN(s, 'Вспомнить');
  var nt = NOTE(s, 'appear', 'А если…', '');
  var rv = rowsView(LP(s), { rows: 3 });
  [8, 12, 17].forEach(function (a, i) { var r = rv.add(i, a); r.upto = XN; r.paint(); r.done(a === 17); });
  var lines = ['1. Брали значения A одно за другим.', '2. Для каждого A проверяли <b>все x</b>.', '3. Если вся строка зелёная, A подходит.'];
  return { btn: btn, play: async function (c) {
    st.innerHTML = ''; nt.p.classList.remove('in');
    for (var i = 0; i < lines.length; i++) { st.insertAdjacentHTML('beforeend', '<div class="rv slin">' + lines[i] + '</div>'); fitTexts(s); await wait(c, 1000); }
    nt.set('key', 'А если…', 'А если бы ответ был 1000? Проверять тысячу строк руками очень долго 😩 Как перебрать всё быстро? Поручим это программе!');
  } };
}
function w3(s) {
  hd(s, 'Как перебрать всё?', 'Будем брать A = 0, 1, 2, … и для каждого проверять все x - как руками, только быстро.');
  var sub = subst(CP(s), 12, 30); sub.A = 0;
  var btn = BTN(s, 'Перебрать');
  var nt = NOTE(s, '', 'Правило', 'Если в строке есть красная клетка, A не подходит. Тогда берём следующее A.');
  var lp = LP(s, 'Строка для текущего A'), row = rowsView(lp, { h: 70 }).add(0, 0);
  var strip = aStrip(lp, 6, 116, 880);
  return { btn: btn, play: async function (c) {
    strip.reset(); nt.set('', 'Правило', 'Если в строке есть красная клетка, A не подходит. Тогда берём следующее A.');
    for (var a = 0; a <= AMAX; a++) {
      row.setA(a); sub.A = a; strip.cur(a);
      var ok = true;
      for (var x = 1; x <= XN; x++) {
        var slow = a === 0 && x <= 2, v = await sub.run(c, s, { row: row, x: x, srcX: row.num[x], srcA: x === 1 ? row.lab : null, slow: slow, known: true });
        if (slow) await glow(c, [sub.result(), row.cells[x]]);
        if (!v) ok = false;
        row.upto = x; row.paint();
        await wait(c, slow ? 400 : a === 0 ? 170 : a < 3 ? 70 : 14);
      }
      row.done(ok); row.focusX(null); strip.mark(a, ok);
      await wait(c, a < 3 ? 600 : 60);
    }
    strip.cur(null);
    nt.set('good', 'Ответ', 'Первое A, при котором вся строка зелёная, это <b>17</b> ✅ Теперь научим программу делать то же самое.');
  } };
}
function codeSlide(s, o) {
  hd(s, o.title, o.lead);
  var lines = o.keys.map(function (k) { return BLOCKS[k]; });
  var code = codeP(s, lines, o.keys.map(function (k, i) { return o.fresh.indexOf(k) >= 0 ? i : -1; }));
  code.cb.go = function (k) { code.cb.mark(o.keys.indexOf(k) + 1); };
  var con = conBox(s), pic = picP(s);
  var btn = key(sbtn(s, 32, code.bottom + 16, 200, 'Запустить'), 'btn');
  editorBtn(s, 252, code.bottom + 22, 200, lines.join('\n').replace('range(0, 18)', 'range(0, 100)').replace('range(1, 13)', 'range(1, 100)') + '\n');
  var done = o.done ? NOTE(s, 'appear', 'Готово', '', [32, code.bottom + 88, 440, 112]) : null;
  return { cb: code.cb, con: con, row: pic.row, strip: pic.strip, btn: btn, bottom: code.bottom,
    start: function () { if (done) done.p.classList.remove('in'); }, finish: function () { if (done) done.set('good', 'Готово', o.done); } };
}
function w4(s) {
  var k = codeSlide(s, { title: 'Блок 1: перебираем A', lead: 'Начнём с перебора A. Пусть программа просто назовёт каждое A.', keys: ['forA', 'printA'], fresh: ['forA', 'printA'],
    done: 'Программа назвала все A от 0 до 17 ✅ Само 18 не вошло: range(0, 18) останавливается перед ним.' });
  k.row.show(false);
  return { btn: k.btn, play: async function (c) {
    k.start(); k.con.clear(); k.strip.reset();
    for (var a = 0; a <= AMAX; a++) {
      var slow = a < 3;
      k.cb.go('forA'); k.strip.cur(a); await wait(c, slow ? 450 : 60);
      k.cb.go('printA');
      if (slow) await drag(c, s, k.strip.nums[a], k.con.box, String(a), 'flyv', 450);
      k.con.print(String(a)); k.strip.mark(a, 'seen'); await wait(c, slow ? 350 : 50);
    }
    k.cb.mark(null); k.strip.cur(null); k.finish();
  } };
}
function w5(s) {
  var k = codeSlide(s, { title: 'Блок 2: для каждого A перебираем все x', lead: 'Вложим второй цикл: для каждого A он переберёт x = 1 … 12.', keys: ['forA', 'forX', 'printAX'], fresh: ['forX', 'printAX'],
    done: 'Для каждого A программа перебрала все 12 x. Всего 18 × 12 = 216 пар ✅' });
  return { btn: k.btn, play: async function (c) {
    k.start(); k.con.clear(); k.strip.reset();
    for (var a = 0; a <= AMAX; a++) {
      k.cb.go('forA'); k.strip.cur(a); k.row.setA(a); await wait(c, a === 0 ? 450 : 30);
      for (var x = 1; x <= XN; x++) {
        var slow = a === 0 && x <= 3;
        k.cb.go('forX'); k.row.cell(x, 'cur'); k.row.focusX(x); await wait(c, slow ? 300 : a === 0 ? 60 : 4);
        k.cb.go('printAX');
        if (slow) await drag(c, s, k.row.num[x], k.con.box, a + ' ' + x, 'flyv', 450);
        k.con.print(a + ' ' + x); k.row.cell(x, 'seen'); await wait(c, slow ? 300 : a === 0 ? 60 : 6);
      }
      k.strip.mark(a, 'seen');
    }
    k.row.focusX(null); k.cb.mark(null); k.strip.cur(null); k.finish();
  } };
}
function w5g(s) {
  return guessSlide(s, { st: L3.g, title: 'Угадайте: последняя строка', lines: [BLOCKS.forA, BLOCKS.forX, BLOCKS.printAX],
    q: 'Какую строку программа напечатает последней?', opts: ['18 13', '17 12', '12 17'], ok: 1,
    why: { 0: 'Не так: range(0, 18) заканчивается на 17, а range(1, 13) на 12. Правая граница не входит.', 2: 'Не так: первым печатается A, потом x.' },
    right: 'Последняя пара: A = 17 и x = 12.',
    qg: [32, 96 + 3 * 22 + 68 + 24, 440, 520 - (96 + 3 * 22 + 68 + 24)],
    build: function (s) {
      var con = conBox(s, [496, 96, 432, 112], 3), pic = picP(s);
      return { reset: function () { con.clear(); pic.strip.reset(); },
        show: async function (c) {
          for (var a = 0; a <= AMAX; a++) {
            pic.strip.cur(a); pic.row.setA(a);
            for (var x = 1; x <= XN; x++) { pic.row.cell(x, 'seen'); con.print(a + ' ' + x); if (a > 15 || a === 0) await wait(c, a === 0 ? 40 : 90); }
            pic.strip.mark(a, 'seen'); await wait(c, 20);
          }
          pic.strip.cur(null);
        } };
    } });
}
function w6(s) {
  var k = codeSlide(s, { title: 'Блок 3: считаем выражение', lead: 'Для каждой пары подставим A и x в выражение и напечатаем, что получилось.', keys: ['forA', 'forX', 'printCheck'], fresh: ['printCheck'] });
  var sub = subst(CP(s, 'Подставляем', [32, k.bottom + 84, 452, 520 - k.bottom - 84]), 10, 30, true); sub.A = 0;
  var line = k.cb.el.querySelectorAll('.ln')[2];
  return { btn: k.btn, play: async function (c) {
    k.con.clear(); k.strip.reset(); sub.clear();
    await drag(c, s, sub.tpl, line, py(COND), 'code1', 900);
    for (var a = 0; a <= AMAX; a++) {
      k.cb.go('forA'); k.strip.cur(a); k.row.setA(a); sub.A = a; await wait(c, a === 0 ? 400 : 20);
      for (var x = 1; x <= XN; x++) {
        var slow = a === 0 && x <= 2;
        k.cb.go('forX'); await wait(c, slow ? 250 : 3);
        k.cb.go('printCheck');
        var v = await sub.run(c, s, { row: k.row, x: x, srcX: k.row.num[x], srcA: a === 0 && x === 1 ? k.row.lab : null, slow: slow });
        if (slow) await drag(c, s, sub.result(), k.con.box, a + ' ' + x + ' ' + (v ? 'True' : 'False'), 'flyv ' + (v ? 't' : 'f'), 500);
        k.con.print(a + ' ' + x + ' ' + (v ? 'True' : 'False')); k.row.cell(x, v);
        await wait(c, slow ? 400 : a === 0 ? 130 : a < 2 ? 50 : 8);
      }
      k.strip.mark(a, 'seen');
    }
    k.cb.mark(null); k.strip.cur(null);
  } };
}
function w7(s) {
  hd(s, 'Как из строки получить ответ?', 'При A = 8 программа печатает 12 значений. А нам нужен один ответ: подходит ли A = 8?');
  var lp = key(panel(s, 32, 96, 680, 104, '', 'Строка для A = 8'), 'line');
  var row = rowsView(lp, { w: 672, x0: 120, cw: 44, h: 64 }).add(0, 8); row.upto = XN; row.paint();
  var btn = BTN(s, 'Показать', 736, 96, 192);
  var op = key(panel(s, 32, 224, 896, 160, '', 'Что напечатала программа'), 'out');
  at(H('div', 'txt2', 'значения:', op), 22, 34);
  var chips = chipRow(op, 126, 30, 44, XN);
  var qb = at(H('div', 'qbox appear', '???', op), 712, 18, 160, 54);
  var res = at(H('div', 'qres', '', op), 712, 84, 160);
  var nt = NOTE(s, '', 'Идея', '', [32, 408, 896, 112]);
  async function feed(c, v) {
    for (var i = 0; i < XN; i++) { chips.look(i); await drag(c, s, chips.items[i], qb, chips.items[i].textContent, 'flyv ' + (chips.items[i].classList.contains('t') ? 't' : 'f'), i < 2 ? 380 : 110); }
    chips.look(-1);
    if (!c.instant) { qb.classList.remove('think'); void qb.offsetWidth; qb.classList.add('think'); }
    await wait(c, 700);
    res.innerHTML = '<b class="tv xl ' + (v ? 't' : 'f') + (c.instant ? '' : ' pop') + '">' + (v ? 'True' : 'False') + '</b>';
  }
  return { btn: btn, play: async function (c) {
    setRole(lp, '', 'Строка для A = 8'); row.setA(8); row.upto = XN; row.paint(); chips.clear(); qb.className = 'qbox appear'; qb.textContent = '???'; res.innerHTML = '';
    nt.set('', 'Идея', 'Сначала выпишем, что программа напечатала для A = 8.');
    for (var x = 1; x <= XN; x++) { var v = EX(x, 8); await cellFly(c, s, row.cells[x], chips.items[x - 1], v, false, x <= 2 ? 420 : 130); chips.set(x - 1, v); }
    await wait(c, 400);
    nt.set('key', 'Идея', '12 значений, а ответ нужен один. A подходит, только если <b>все</b> значения True. Нам нужна функция, которая из целой строки сделает один ответ.');
    await wait(c, 1800);
    qb.classList.add('in'); await wait(c, 600);
    await feed(c, false);
    nt.set('key', 'Идея', 'Есть хоть одно False, поэтому ответ False. А что будет, если все значения True?');
    await wait(c, 1500);
    setRole(lp, '', 'Строка для A = 17'); row.setA(17); chips.clear(); res.innerHTML = '';
    for (var x2 = 1; x2 <= XN; x2++) { row.upto = x2; row.paint(); chips.set(x2 - 1, true); await wait(c, 80); }
    await wait(c, 300);
    await feed(c, true);
    await wait(c, 600);
    qb.textContent = 'all( )'; qb.classList.add('named'); if (!c.instant) { qb.classList.remove('pop'); void qb.offsetWidth; qb.classList.add('pop'); }
    nt.set('good', 'Это all()', 'Такая функция в Python есть, она называется <b>all()</b> («все»). Она даёт True, только если все значения True. Как её записывать, разберём в следующем уроке.');
  } };
}
function w8(s) {
  return progSlide(s, { title: 'Вся программа', lead: 'Вместо печати всей строки спросим у all(), все ли значения True. Первое такое A и будет ответом.', fresh: [1, 2, 3], tab: 'Что нового',
    notes: ['<span class="m">all(… for x in range(1, 13))</span> проверяет, все ли значения в строке True.', '<span class="m">break</span> останавливает перебор. Первое подходящее A и есть наименьшее.', 'Как устроена запись внутри all(), разберём в следующем уроке 👉'] });
}
function u8d(s) {
  return defSlide(s, { title: 'Определения: all() и генератор', cards: [
    { name: 'all(набор)', head: 'all(набор)', rows: [['Принимает', 'Один набор значений: список или генератор. Значений может быть сколько угодно.'], ['Возвращает', 'True или False.'], ['Что делает', 'Проверяет, истинны ли все элементы набора. Возвращает True, если все истинны, и False, если хотя бы один ложный. Это аналог оператора and для целого набора.']], ex: ['all([True, True, False])', 'False'] },
    { name: 'Генератор', head: 'выражение for x in набор', rows: [['Что это', 'Короткая запись цикла прямо внутри скобок.'], ['Как читать', 'Для каждого x из набора вычисляем выражение.'], ['Что даёт', 'Значения выражения по одному, по порядку. В квадратных скобках [ ] из них получается список. Внутри all( ) лишние скобки не нужны.']], ex: ['[x * 2 for x in range(1, 4)]', '[2, 4, 6]'] }
  ] });
}
function w9(s) {
  return review(s, L3, [
    { q: 'В каком порядке перебираем?', opts: ['Снаружи x, внутри A', 'Снаружи A, внутри x', 'Как угодно'], ok: 1, why: { 0: 'Тогда мы не узнаем, подходит ли A при всех x.', 2: 'Для каждого A нужно проверить все x - значит, A снаружи.' },
      title: 'Два цикла', learned: 'Снаружи перебираем A, внутри для него - все x.', ig: IG3.loops },
    { q: 'Когда A подходит?', opts: ['Когда в строке есть True', 'Когда все значения строки True', 'Когда последнее значение True'], ok: 1, why: { 0: 'Одного True мало: нужно «при любом x».', 2: 'Ложным может оказаться любое x, не только последнее.' },
      title: 'Строка True и False', learned: 'A подходит, если вся строка - True. Это проверяет all().', ig: IG3.row },
    { q: 'Зачем break?', opts: ['Остановиться на первом подходящем A', 'Пропустить один x', 'Напечатать A'], ok: 0, why: { 1: 'break выходит из цикла по A целиком.', 2: 'Печатает print, а break останавливает.' },
      title: 'Первое A - ответ', learned: 'A идут снизу вверх: первое подходящее - наименьшее.', ig: IG3.stop }
  ]);
}
LESSONS[2].steps = [
  { name: 'Обзор', build: w1 },
  { name: 'Вручную', build: w2 },
  { name: 'Перебор', build: w3 },
  { name: 'Блок 1', build: w4 },
  { name: 'Блок 2', build: w5 },
  { name: 'Угадайте', build: w5g, done: function () { return L3.g.done; } },
  { name: 'Блок 3', build: w6 },
  { name: 'Один ответ', build: w7 },
  { name: 'Программа', build: w8 },
  { name: 'Итоги', build: w9, done: function () { return LESSONS[2].fin; } }
];
/* ================= Урок 4: all() и генераторы ================= */
var IG4 = {
  and: ig('<text x="89" y="30" text-anchor="middle" style="font-size:12px">True and True and False</text><path d="M89 48v20M82 61l7 8 7-8" fill="none" stroke="#141a2a" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><rect class="r" x="58" y="84" width="62" height="28" rx="6"/><text x="89" y="98" text-anchor="middle" style="font-size:12px">False</text>'),
  list: ig('<text x="89" y="24" text-anchor="middle" style="font-size:12px">a = a + [x]</text>' + range(0, 4).map(function (i) { return '<rect class="' + (i < 3 ? 'g' : 'n') + '" x="' + (14 + i * 31) + '" y="52" width="27" height="32" rx="5"/>' + (i < 3 ? '<text x="' + (27.5 + i * 31) + '" y="68" text-anchor="middle" style="font-size:13px">' + (i + 1) + '</text>' : ''); }).join('')),
  gen: ig('<rect x="10" y="50" width="70" height="40" rx="8" fill="#e4ebfd" stroke="#141a2a" stroke-width="2"/><text x="45" y="70" text-anchor="middle" style="font-size:11px">for x …</text>' +
    '<path d="M84 70h22" stroke="#141a2a" stroke-width="2.5" stroke-linecap="round"/>' + cellsIg(60, 'gg', 110, 14, 4, 20) + '<rect x="146" y="50" width="26" height="40" rx="6" fill="#fff3c9" stroke="#141a2a" stroke-width="2"/><text x="159" y="70" text-anchor="middle" style="font-size:9px">[ ]</text>')
};
var TILES4 = [
  { title: 'all() - это and для многих', text: 'True, только если все значения True.', ig: IG4.and, go: 2 },
  { title: 'Список циклом', text: 'Пустой список, в конец добавляем каждое x.', ig: IG4.list, go: 5 },
  { title: 'Генератор', text: 'Тот же цикл в одну строку: что кладём - для каких x.', ig: IG4.gen, go: 6 }
];
function u1(s) { return overview(s, 'all', TILES4); }
function u2(s) {
  hd(s, 'Вспомним and', 'Посчитаем выражение с and по шагам: сначала каждую часть, потом всё вместе.');
  var p = key(panel(s, 32, 96, 560, 424, '', 'Считаем по шагам'), 'calc');
  var first = '3 < 7 and 10 % 2 == 0 and 4 > 9';
  var steps = [
    { pre: '', from: '3 < 7', to: 'True', post: ' and 10 % 2 == 0 and 4 > 9', say: '3 &lt; 7 верно, поэтому получаем <b>True</b>.' },
    { pre: 'True and ', from: '10 % 2', to: '0', post: ' == 0 and 4 > 9', say: '10 % 2 это остаток от деления 10 на 2. Он равен <b>0</b>.' },
    { pre: 'True and ', from: '0 == 0', to: 'True', post: ' and 4 > 9', say: '0 == 0 верно, поэтому получаем <b>True</b>.' },
    { pre: 'True and True and ', from: '4 > 9', to: 'False', post: '', say: '4 &gt; 9 неверно, поэтому получаем <b>False</b>.' },
    { pre: '', from: 'True and True and False', to: 'False', post: '', say: 'Одна часть False, поэтому всё выражение False.' }
  ];
  var box = at(H('div', 'code fit big3', '', p), 14, 26, 528), lines = [];
  for (var i = 0; i <= steps.length; i++) lines.push(H('div', 'ln', '', box));
  var btn = BTN(s, 'Посчитать', 616, 96, 220);
  var cp = key(panel(s, 616, 168, 312, 130, '', 'Считаем часть'), 'out'), part = H('div', 'part', '', cp);
  var nt = NOTE(s, '', 'Шаг', 'Будем считать по одной части.', [616, 322, 312, 198]);
  function reset() { lines.forEach(function (l, i) { l.className = 'ln' + (i ? ' off' : ''); l.innerHTML = i ? '' : py(first); }); part.innerHTML = ''; nt.set('', 'Шаг', 'Будем считать по одной части.'); }
  reset();
  return { btn: btn, play: async function (c) {
    reset();
    for (var i = 0; i < steps.length; i++) {
      var st = steps[i], slow = i < 2;
      lines[i].innerHTML = py(st.pre) + '<span class="wk">' + py(st.from) + '</span>' + py(st.post);
      await drag(c, s, lines[i].querySelector('.wk'), part, py(st.from), 'code1', slow ? 600 : 400);
      part.innerHTML = '<div>' + py(st.from) + '</div>';
      await wait(c, slow ? 600 : 300);
      part.innerHTML += '<div class="eqv">= <span class="got">' + py(st.to) + '</span></div>';
      nt.set('key', 'Шаг', st.say);
      await wait(c, slow ? 1000 : 700);
      lines[i + 1].className = 'ln'; lines[i + 1].innerHTML = py(st.pre) + '<span class="slotv">' + py(st.to) + '</span>' + py(st.post);
      var dst = lines[i + 1].querySelector('.slotv');
      await drag(c, s, part.querySelector('.got'), dst, py(st.to), 'code1', slow ? 550 : 400);
      dst.className = 'nv';
      lines[i].innerHTML = py(st.pre + st.from + st.post);
      part.innerHTML = '';
      await wait(c, 300);
    }
    nt.set('good', 'Вывод', 'and истинно, только если истинны <b>все</b> части. Если хоть одна часть ложна, всё выражение ложно.');
  } };
}
function u3(s) {
  hd(s, 'А если частей много?', 'Проверим, все ли числа чётные: 2, 4, 6, 7, 8. Сначала через and.');
  var p1 = key(panel(s, 32, 96, 896, 130, '', 'Через and'), 'calc'), ae = at(H('div', 'typed', '', p1), 14, 26); ae.style.right = '14px';
  var p2 = key(panel(s, 32, 250, 896, 160, '', 'Через all()'), 'list');
  var nums = [2, 4, 6, 7, 8];
  var line = at(H('div', 'code1 big', py('all([') + nums.map(function (n, i) { return '<span data-i="' + i + '">' + py(n + ' % 2 == 0') + '</span>'; }).join(py(', ')) + py('])'), p2), 14, 26);
  var chips = nums.map(function () { return H('div', 'chp wide', '', p2); });
  var res = at(H('div', 'qres', '', p2), 740, 30, 140);
  var btn = key(sbtn(s, 32, 434, 220, 'Показать'), 'btn');
  var nt = NOTE(s, '', 'Идея', '', [276, 434, 652, 86]);
  function place() { nums.forEach(function (n, i) { var sp = line.querySelector('[data-i="' + i + '"]'); at(chips[i], 14 + sp.offsetLeft + sp.offsetWidth / 2 - 30, 92, 60); }); }
  function setChip(i, v) { chips[i].className = 'chp wide' + (v === true ? ' t' : v === false ? ' f' : v ? ' ' + v : ''); chips[i].textContent = v === true ? 'True' : v === false ? 'False' : ''; }
  function start() { ae.innerHTML = ''; line.style.visibility = 'hidden'; nums.forEach(function (n, i) { setChip(i, null); chips[i].style.visibility = 'hidden'; }); res.innerHTML = ''; nt.set('', 'Идея', 'Через and придётся выписать каждую проверку.'); }
  start();
  return { btn: btn, play: async function (c) {
    start(); place();
    var parts = nums.concat([10, 12, 14, 16, 18, 20, 22]).map(function (n) { return n + ' % 2 == 0'; }), text = '';
    for (var i = 0; i < parts.length; i++) {
      text += (i ? ' and ' : '') + parts[i];
      ae.innerHTML = py(text);
      if (i === 4) { await wait(c, 900); nt.set('bad', 'Идея', 'А если чисел 100? Или мы заранее не знаем, сколько их будет? Через and это уже не записать 😩'); }
      await wait(c, i < 5 ? 450 : 160);
    }
    ae.innerHTML = py(text + ' and …');
    await wait(c, 1200);
    nt.set('key', 'Идея', 'Соберём все проверки в один список и отдадим его функции all().');
    line.style.visibility = ''; if (!c.instant) { line.classList.remove('pop'); void line.offsetWidth; line.classList.add('pop'); }
    await wait(c, 800);
    for (var k = 0; k < nums.length; k++) {
      var v = nums[k] % 2 === 0, sp = line.querySelector('[data-i="' + k + '"]');
      chips[k].style.visibility = '';
      await drag(c, s, sp, chips[k], v ? 'True' : 'False', 'flyv ' + (v ? 't' : 'f'), 450);
      setChip(k, v);
    }
    await wait(c, 400);
    for (var j = 0; j < nums.length; j++) {
      chips[j].classList.add('look'); await wait(c, 450); chips[j].classList.remove('look');
      if (nums[j] % 2) { for (var r = j + 1; r < nums.length; r++) setChip(r, 'skip'); break; }
    }
    res.innerHTML = '→ <b class="tv xl f' + (c.instant ? '' : ' pop') + '">False</b>';
    nt.set('good', 'Вывод', 'all() работает как and для целого списка: даёт True, только если все значения True. И неважно, сколько их.');
  } };
}
function guessChips(s, parts, vals, total) {
  var pp = key(panel(s, 496, 196, 432, 324, '', 'Проверим'), 'line'), rows = [];
  parts.forEach(function (t, i) {
    var r = at(H('div', 'gq', '<span class="code1">' + py(t) + '</span><span class="chp wide"></span>', pp), 18, 30 + i * 52);
    rows.push({ src: r.querySelector('.code1'), chip: r.querySelector('.chp') });
  });
  var res = at(H('div', 'gq', '<span class="code1">' + py('all(…)') + '</span><span class="qres2"></span>', pp), 18, 30 + parts.length * 52 + 16);
  var out = res.querySelector('.qres2');
  function set(i, v) { var e = rows[i].chip; e.className = 'chp wide' + (v === true ? ' t' : v === false ? ' f' : v ? ' ' + v : ''); e.textContent = v === true ? 'True' : v === false ? 'False' : ''; }
  return { reset: function () { rows.forEach(function (r, i) { set(i, null); }); out.innerHTML = ''; },
    show: async function (c) {
      for (var i = 0; i < parts.length; i++) {
        await drag(c, s, rows[i].src, rows[i].chip, vals[i] ? 'True' : 'False', 'flyv ' + (vals[i] ? 't' : 'f'), 450);
        set(i, vals[i]);
        if (!vals[i] && total) { for (var k = i + 1; k < parts.length; k++) set(k, 'skip'); break; }
      }
      await wait(c, 400);
      var all = vals.every(Boolean);
      out.innerHTML = '→ <b class="tv xl ' + (all ? 't' : 'f') + (c.instant ? '' : ' pop') + '">' + (all ? 'True' : 'False') + '</b>';
    } };
}
function g4a(s) {
  var parts = ['5 > 3', '2 == 2', '7 % 2 == 0'];
  return guessSlide(s, { st: L4.ga, title: 'Угадайте: что ответит all()?', line: py('all([5 > 3, 2 == 2, 7 % 2 == 0])'),
    q: 'Что вернёт эта строка?', opts: ['True', 'False', 'Ошибку'], ok: 1,
    why: { 0: 'Не так: 7 % 2 = 1, а не 0. Третье значение False, значит all() даёт False.', 2: 'Ошибки нет: в списке просто три значения True или False.' },
    right: '7 % 2 = 1, поэтому третье значение False. Значит, всё False.',
    build: function (s) { return guessChips(s, parts, [true, true, false], true); } });
}
function g4b(s) {
  return guessSlide(s, { st: L4.gb, title: 'Угадайте: что получится?', line: py('a = [') + '<span class="hlY">' + py('1') + '</span> <span class="hlB">' + py('for x in range(1, 6)') + '</span>' + py(']'),
    q: 'Какой список получится?', opts: ['[1, 1, 1, 1, 1]', '[1, 2, 3, 4, 5]', '[1]'], ok: 0,
    why: { 1: 'Не так: в список кладём не x, а 1. x тут только считает шаги.', 2: 'Не так: цикл делает 5 шагов, и на каждом кладёт 1.' },
    right: 'Цикл делает 5 шагов и каждый раз кладёт 1.',
    build: function (s, o) {
      var pp = key(panel(s, 496, 196, 432, 324, '', 'Проверим'), 'line');
      var xi = at(H('div', 'xind', '', pp), 18, 34);
      at(H('div', 'xind', 'a =', pp), 18, 110);
      var cells = range(0, 4).map(function (i) { return at(H('div', 'lcell', '', pp), 66 + i * 70, 100, 60, 48); });
      return { reset: function () { xi.textContent = ''; cells.forEach(function (e) { e.className = 'lcell'; e.textContent = ''; }); },
        show: async function (c) {
          var one = o.lineEl.querySelector('.hlY');
          for (var x = 1; x <= 5; x++) {
            xi.innerHTML = 'x = <b>' + x + '</b>'; await wait(c, 350);
            await drag(c, s, one, cells[x - 1], '1', 'flyv', x <= 2 ? 450 : 250);
            cells[x - 1].className = 'lcell on'; cells[x - 1].textContent = '1';
          }
        } };
    } });
}
function g4c(s) {
  return guessSlide(s, { st: L4.gc, rows: true, title: 'Угадайте: что ответит all()?', line: py('all(') + '<span class="hlY">' + py('x < 5') + '</span> <span class="hlB">' + py('for x in range(1, 13)') + '</span>' + py(')'),
    q: 'Что вернёт эта строка?', opts: ['True', 'False'], ok: 1,
    why: { 0: 'Не так: при x = 5 получится 5 &lt; 5, а это False. all() сразу отвечает False.' },
    right: 'При x = 5 условие 5 &lt; 5 ложно, и дальше all() не смотрит.',
    build: function (s) {
      var pp = key(panel(s, 32, 340, 896, 180, '', 'Проверим'), 'line');
      var row = rowsView(pp, { w: 880, x0: 150, cw: 48, ch: 30, h: 56, left: 6, top: 22 }).add(0, 0); row.lab.textContent = 'x < 5';
      var box = at(H('div', 'agen', '<span class="code1">' + py('all(') + '</span><span class="slots"></span><span class="code1">' + py(')') + '</span><span class="qres2"></span>', pp), 16, 104);
      var sl = box.querySelector('.slots'), out = box.querySelector('.qres2');
      var slots = range(1, XN).map(function () { return H('span', 'chp sl', '', sl); });
      function set(i, v) { slots[i].className = 'chp sl' + (v === true ? ' t' : v === false ? ' f' : v ? ' ' + v : ''); slots[i].textContent = v === true ? 'True' : v === false ? 'False' : ''; }
      return { reset: function () { for (var x = 1; x <= XN; x++) { row.cell(x, null); set(x - 1, null); } row.focusX(null); out.innerHTML = ''; },
        show: async function (c) {
          for (var x = 1; x <= XN; x++) {
            var v = x < 5; row.focusX(x); row.cell(x, v);
            await drag(c, s, row.cells[x], slots[x - 1], v ? 'True' : 'False', 'flyv ' + (v ? 't' : 'f'), x <= 2 || x === 5 ? 450 : 200);
            set(x - 1, v);
            if (!v) { for (var k = x + 1; k <= XN; k++) { row.cell(k, 'sk'); set(k - 1, 'skip'); } break; }
          }
          row.focusX(null);
          out.innerHTML = '→ <b class="tv xl f' + (c.instant ? '' : ' pop') + '">False</b>';
        } };
    } });
}
function u4(s) {
  hd(s, 'Как записать список чисел?', 'Нужен список всех целых чисел от 1 до 5. Запишем его руками.');
  var p1 = key(panel(s, 32, 96, 896, 100, '', 'От 1 до 5'), 'calc'), t1 = at(H('div', 'typed', '', p1), 14, 28); t1.style.right = '14px';
  var p2 = key(panel(s, 32, 220, 896, 170, 'appear', 'А от 1 до 100?'), 'list'), t2 = at(H('div', 'typed', '', p2), 14, 28); t2.style.right = '14px';
  var btn = key(sbtn(s, 32, 414, 220, 'Записать'), 'btn');
  var nt = NOTE(s, 'appear', 'Итог', '', [276, 414, 652, 106]);
  var long = 'a = [' + range(1, 52).join(', ');
  return { btn: btn, play: async function (c) {
    t1.innerHTML = ''; t2.innerHTML = ''; p2.classList.remove('in'); nt.p.classList.remove('in');
    await typeIn(c, t1, 'a = [1, 2, 3, 4, 5]', 90);
    await wait(c, 900);
    p2.classList.add('in'); await wait(c, 500);
    await typeIn(c, t2, long, function (i) { return Math.max(6, 70 - i); });
    t2.innerHTML = py(long + ', …');
    await wait(c, 500);
    nt.set('bad', 'Итог', 'До 100 писать уже утомительно, а если нужно до 1000? Руками это долго, и легко ошибиться 😩 Пусть список заполнит цикл.');
  } };
}
function u5(s) {
  hd(s, 'Заполним список циклом', 'Начнём с пустого списка и будем добавлять в конец каждое x.');
  var lines = ['a = []', 'for x in range(1, 6):', '    a = a + [x]', 'print(a)'];
  var code = codeP(s, lines, null);
  var btn = key(sbtn(s, 32, code.bottom + 16, 200, 'Запустить'), 'btn');
  editorBtn(s, 252, code.bottom + 22, 200, lines.join('\n') + '\n');
  var lp = key(panel(s, 496, 96, 432, 130, '', 'Список a'), 'list');
  at(H('div', 'xind', 'a =', lp), 18, 58);
  var cells = range(0, 4).map(function (i) { return at(H('div', 'lcell', '', lp), 66 + i * 64, 48, 56, 48); });
  var xi = at(H('div', 'xind', '', lp), 330, 14);
  var cp = key(panel(s, 496, 250, 432, 142, '', 'Шаг'), 'calc'), sb = at(H('div', 'sub', '', cp), 14, 26);
  var con = conBox(s, [496, 416, 432, 64], 1);
  var nt = NOTE(s, 'appear', 'Итог', '', [32, code.bottom + 88, 440, 104]);
  function lst(a) { return '[' + a.join(', ') + ']'; }
  function calcRows(a, x, phase) {
    sb.innerHTML = '<div class="sr"><span class="lbl">Шаблон</span><span class="ex">' + py('a + [') + '<b class="pv">x</b>' + py(']') + '</span></div>' +
      '<div class="sr"><span class="lbl">Подставили</span><span class="ex">' + py(lst(a) + ' + [') + '<span class="ph' + (phase > 0 ? ' on' : '') + '" data-s="x">' + (phase > 0 ? x : '') + '</span>' + py(']') + '</span></div>' +
      '<div class="sr' + (phase > 1 ? '' : ' off') + '"><span class="lbl">Получили</span><span class="ex" data-e="r">' + (phase > 1 ? '<span class="got">' + py(lst(a.concat([x]))) + '</span>' : '') + '</span></div>';
  }
  function start() { cells.forEach(function (e) { e.className = 'lcell'; e.textContent = ''; }); xi.textContent = ''; sb.innerHTML = ''; con.clear(); nt.p.classList.remove('in'); }
  start();
  return { btn: btn, play: async function (c) {
    start(); var a = [];
    code.cb.mark(1); calcRows(a, null, -1); await wait(c, 700);
    for (var x = 1; x <= 5; x++) {
      var slow = x <= 2;
      code.cb.mark(2); xi.innerHTML = 'x = <b>' + x + '</b>'; await wait(c, slow ? 600 : 250);
      code.cb.mark(3); calcRows(a, x, 0);
      if (slow) await drag(c, s, xi, sb.querySelector('[data-s="x"]'), String(x), 'flyv', 450);
      calcRows(a, x, 1); await wait(c, slow ? 500 : 150);
      calcRows(a, x, 2); await wait(c, slow ? 600 : 200);
      if (slow) await drag(c, s, sb.querySelector('[data-e="r"]'), cells[x - 1], String(x), 'flyv', 450);
      a.push(x); cells[x - 1].className = 'lcell on'; cells[x - 1].textContent = x;
      await wait(c, slow ? 400 : 200);
    }
    code.cb.mark(4); con.print(lst(a)); await wait(c, 500);
    code.cb.mark(null);
    nt.set('good', 'Итог', 'Готово! Если нужен список до 100, меняем 6 на 101. Никакой ручной работы ✅');
  } };
}
function u6(s) {
  hd(s, 'Тот же цикл - в одну строку', 'Перенесём части цикла в одну строку: сначала что кладём в список, потом для каких x.');
  var cp = key(panel(s, 32, 96, 440, 132, '', 'Цикл'), 'code');
  var src = at(H('div', 'code sm fit', '<div class="ln">' + py('a = []') + '</div><div class="ln"><span data-g="for">' + py('for x in range(1, 6)') + '</span>' + py(':') + '</div><div class="ln">' + py('    a = a + [') + '<span data-g="what">' + py('x') + '</span>' + py(']') + '</div>', cp), 16, 24, 396);
  var gp = key(panel(s, 496, 96, 432, 132, '', 'Генератор'), 'calc');
  var tgt = at(H('div', 'code1 big mid', py('a = [') + '<span data-g="what">' + py('x') + '</span> <span data-g="for">' + py('for x in range(1, 6)') + '</span>' + py(']'), gp), 14, 34);
  var btn = key(sbtn(s, 32, 248, 200, 'Собрать'), 'btn');
  var rp = key(panel(s, 32, 322, 896, 104, '', 'Получился список'), 'list');
  at(H('div', 'xind', 'a =', rp), 18, 44);
  var cells = range(0, 4).map(function (i) { return at(H('div', 'lcell', '', rp), 66 + i * 76, 34, 68, 48); });
  var nt = NOTE(s, '', 'Читаем', '', [32, 450, 896, 70]);
  var g = function (root, k) { return root.querySelector('[data-g="' + k + '"]'); };
  function start() {
    ['what', 'for'].forEach(function (k) { g(src, k).className = ''; g(tgt, k).className = 'ghost'; });
    g(tgt, 'what').innerHTML = py('x'); tgt.classList.remove('pop');
    cells.forEach(function (e) { e.className = 'lcell'; e.textContent = ''; });
    nt.set('', 'Читаем', 'Квадратные скобки означают, что получится список.');
  }
  start();
  return { btn: btn, play: async function (c) {
    start(); await wait(c, 300);
    g(src, 'what').className = 'hlY'; await wait(c, 600);
    await drag(c, s, g(src, 'what'), g(tgt, 'what'), py('x'), 'code1', 900);
    g(tgt, 'what').className = 'hlY'; await wait(c, 400);
    g(src, 'for').className = 'hlB'; await wait(c, 600);
    await drag(c, s, g(src, 'for'), g(tgt, 'for'), py('for x in range(1, 6)'), 'code1', 900);
    g(tgt, 'for').className = 'hlB';
    nt.set('key', 'Читаем', 'Читаем так: «положить <b>x</b> для каждого x из range(1, 6)». Это тот же цикл, только записанный в одну строку.');
    await wait(c, 1200);
    for (var x = 1; x <= 5; x++) { await drag(c, s, g(tgt, 'for'), cells[x - 1], String(x), 'flyv', x <= 2 ? 450 : 250); cells[x - 1].className = 'lcell on'; cells[x - 1].textContent = x; }
    await wait(c, 1400);
    g(tgt, 'what').innerHTML = py('x % 2 == 0'); if (!c.instant) { g(tgt, 'what').classList.remove('pop'); void tgt.offsetWidth; g(tgt, 'what').classList.add('pop'); }
    nt.set('key', 'Читаем', 'Вместо x можно вычислять что угодно. Например, <span class="m">x % 2 == 0</span> проверяет, чётное ли x.');
    await wait(c, 1000);
    for (var y = 1; y <= 5; y++) { var v = y % 2 === 0; cells[y - 1].className = 'lcell ' + (v ? 't' : 'f'); cells[y - 1].textContent = v ? 'True' : 'False'; await wait(c, 300); }
    nt.set('good', 'Читаем', 'Получился список из True и False. Именно такой список нужен для all().');
  } };
}
function u7(s) {
  hd(s, 'Генератор внутри all()', 'Вернёмся к задаче: при A = 8 проверим все x одной строкой.');
  var p1 = key(panel(s, 32, 96, 896, 84, '', 'Одна строка'), 'calc');
  at(H('div', 'code1 big', py('all(') + '<span class="hlY">' + py(COND.replace('A', '8')) + '</span> <span class="hlB">' + py('for x in range(1, 13)') + '</span>' + py(')'), p1), 14, 24);
  var lp = key(panel(s, 32, 204, 680, 100, '', 'Строка для A = 8'), 'line');
  var row = rowsView(lp, { w: 672, x0: 120, cw: 44, h: 64 }).add(0, 8);
  var btn = BTN(s, 'Проверить', 736, 204, 192);
  var sp = key(panel(s, 32, 328, 464, 192, '', 'Считаем при каждом x'), 'out');
  var sub = subst(sp, 12, 30, true); sub.setA(8);
  var ap = NOTE(s, '', 'all()', '', [520, 328, 408, 192]);
  return { btn: btn, play: async function (c) {
    row.setA(8); sub.clear(); ap.set('', 'all()', 'Генератор отдаёт значения по одному, all() смотрит каждое.');
    for (var x = 1; x <= XN; x++) {
      var slow = x <= 2 || x === 5;
      var v = await sub.run(c, s, { row: row, x: x, srcX: row.num[x], slow: slow, known: x > 1 });
      if (slow) await cellFly(c, s, sub.result(), row.cells[x], v, false);
      row.cell(x, v);
      if (slow) await drag(c, s, row.cells[x], ap.p, v ? 'True' : 'False', 'flyv ' + (v ? 't' : 'f'), 450);
      ap.set('', 'all()', 'Получено значений: <b>' + x + '</b>, все True.');
      if (!v) {
        for (var k = x + 1; k <= XN; k++) row.cell(k, 'sk');
        ap.set('bad', 'all()', 'При x = ' + x + ' получилось False, и all() сразу отвечает ' + boolTxt(false) + '. Остальные x даже не вычисляются.<br><span class="dim">Без квадратных скобок значения идут прямо в all(), по одному.</span>');
        break;
      }
      await wait(c, slow ? 500 : 250);
    }
  } };
}
function u8(s) {
  return progSlide(s, { title: 'Программа целиком', lead: 'Соберём всё вместе: цикл по A и одна строка с all() внутри.', fresh: [1], tab: 'Как читать', skip: true,
    notes: ['Снаружи стоит цикл по A, как в уроке 3.', 'Внутри одна строка: all() с генератором проверяет, все ли x дают True. На первом False он сразу останавливается.', 'Первое A, при котором all() дал True, и есть ответ. Печатаем его и выходим через break ✅'] });
}
function u9(s) {
  return review(s, L4, [
    { q: 'Зачем all(), если есть and?', opts: ['all() считает быстрее', 'Когда значений много или неизвестно сколько', 'and не работает с числами'], ok: 1, why: { 0: 'Дело не в скорости: результат тот же, что у and.', 2: 'and прекрасно работает со сравнениями чисел.' },
      title: 'all() - это and для многих', learned: 'True, только если все значения True - сколько бы их ни было.', ig: IG4.and },
    { q: 'Как получить список чисел 1 … 100?', opts: ['Выписать руками', 'Пустой список и цикл: в конец добавляем каждое x', 'Взять range(1, 100) как есть'], ok: 1, why: { 0: 'Долго и легко ошибиться.', 2: 'range(1, 100) заканчивается на 99, и это ещё не список.' },
      title: 'Список циклом', learned: 'a = [], потом в цикле a = a + [x].', ig: IG4.list },
    { q: 'Как читается [x * 2 for x in range(1, 4)]?', opts: ['Умножить список на 2', 'Для каждого x из 1, 2, 3 положить x * 2', 'x от 1 до 4 включительно'], ok: 1, why: { 0: 'Сначала что кладём (x * 2), потом для каких x.', 2: 'range(1, 4) - это 1, 2, 3.' },
      title: 'Генератор', learned: 'Сначала что кладём, потом для каких x: [2, 4, 6].', ig: IG4.gen }
  ]);
}
LESSONS[3].steps = [
  { name: 'Обзор', build: u1 },
  { name: 'and', build: u2 },
  { name: 'Много частей', build: u3 },
  { name: 'Угадайте', build: g4a, done: function () { return L4.ga.done; } },
  { name: 'Список руками', build: u4 },
  { name: 'Список циклом', build: u5 },
  { name: 'Генератор', build: u6 },
  { name: 'Угадайте', build: g4b, done: function () { return L4.gb.done; } },
  { name: 'В all()', build: u7 },
  { name: 'Угадайте', build: g4c, done: function () { return L4.gc.done; } },
  { name: 'Программа', build: u8 },
  { name: 'Определения', build: u8d },
  { name: 'Итоги', build: u9, done: function () { return LESSONS[3].fin; } }
];

// Состояние каждого урока сохраняется на сервере; init() даёт его начальный вид.
LESSONS[0].state = L1S; LESSONS[1].state = L2; LESSONS[2].state = L3; LESSONS[3].state = L4;
LESSONS.forEach(function (l) { var snap = JSON.stringify(l.state); l.init = function () { return JSON.parse(snap); }; });
export var lessons = {};
LESSONS.forEach(function (l) { lessons[l.key] = l; });
