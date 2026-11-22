// Урок 15a2-and: Что такое поразрядная конъюнкция & и как её считать?
/* eslint-disable */
import { BTN, H, NOTE, S, T, at, boolTxt, cellsIg, codeP, conBox, ctx, defSlide, drag, ease, fitTexts, glow, guessSlide, hd, ig, key, panel, py, range, renderBar, review, sbtn, setRole, stepper, swallow, tween, txt, wait } from '../engine';
import { boundPick, calc, codeIg, dnd, fixCode, grid2, gridIg, lessonOf, logNote, ovw, progRun, rowsG, rowsPic, sliderQuiz, stripG } from '../kit15';

var LESSON = { key: '15a2-and', title: 'Что такое поразрядная конъюнкция & и как её считать?', tags: ['Поразрядная конъюнкция (&)'] };
var ARROW = '<path d="M89 46v16M82 55l7 8 7-8" fill="none" stroke="#141a2a" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>';
function pending(S, k) { return function () { return !!S[k].done; }; }
function mark(t) { return '<mark>' + t + '</mark>'; }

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
LESSON.state = S5;
LESSON.steps = [
  { name: 'Обзор', build: e1 },
  { name: 'Вспомним and', build: e2, done: pending(S5, 'and') },
  { name: 'Двоичная запись', build: e3a, done: pending(S5, 'binw') },
  { name: 'Разряды', build: e3, done: pending(S5, 'pad') },
  { name: 'x & 5 ≠ 0', build: e4 },
  { name: 'Скобки', build: e5 },
  { name: 'Наименьшее A', build: e6, done: pending(S5, 'pick') },
  { name: 'Программа', build: e7 },
  { name: 'Определения', build: e8 },
  { name: 'Итоги', build: e9, done: function () { return LESSON.fin; } }
];

export var lesson = lessonOf(LESSON);
