// Урок 15a2-start: Как понять, когда перебирать x и y с 0, а когда с 1?
/* eslint-disable */
import { BTN, H, NOTE, S, T, at, boolTxt, cellsIg, codeP, conBox, ctx, defSlide, drag, ease, fitTexts, glow, guessSlide, hd, ig, key, panel, py, range, renderBar, review, sbtn, setRole, stepper, swallow, tween, txt, wait } from '../engine';
import { boundPick, calc, codeIg, dnd, fixCode, grid2, gridIg, lessonOf, logNote, ovw, progRun, rowsG, rowsPic, sliderQuiz, stripG } from '../kit15';

var LESSON = { key: '15a2-start', title: 'Как понять, когда перебирать x и y с 0, а когда с 1?', tags: ['Перебор с 0 или с 1'] };
var ARROW = '<path d="M89 46v16M82 55l7 8 7-8" fill="none" stroke="#141a2a" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>';
function pending(S, k) { return function () { return !!S[k].done; }; }
function mark(t) { return '<mark>' + t + '</mark>'; }
// из соседних уроков
var XS = range(0, 6), XY = function (x, y, A) { return x + y >= 5 || x < A; };
var XY_SPEC = { names: ['Левая скобка', 'Правая скобка'], parts: [
  { b: [{ c: [{ v: 'x' }, ' + ', { v: 'y' }], f: function (e) { return e.x + e.y; } }, ' ≥ ', '5'], f: function (e) { return e.x + e.y >= 5; } }, '∨',
  { b: [{ v: 'x' }, ' &lt; ', { v: 'A' }], f: function (e) { return e.x < e.A; } }], total: function (v) { return v[0] || v[1]; },
  why: function (v, r) { return r ? 'Хотя бы одна скобка истинна, значит, всё выражение истинно.' : 'Обе скобки ложны, значит, всё выражение ложно.'; } };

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
LESSON.state = S2;
LESSON.steps = [
  { name: 'Обзор', build: b1 },
  { name: 'Слова условия', build: b2, done: pending(S2, 'words') },
  { name: 'Ноль меняет ответ', build: b3, done: pending(S2, 'zero') },
  { name: 'Исправьте программу', build: b4, done: pending(S2, 'fix') },
  { name: 'Начало A', build: b5, done: pending(S2, 'fixA') },
  { name: 'Итоги', build: b6, done: function () { return LESSON.fin; } }
];

export var lesson = lessonOf(LESSON);
