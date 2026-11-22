// Урок 15a3-big: Что делать, если ответ совпал с границей перебора?
/* eslint-disable */
import { BTN, H, NOTE, S, T, aSlider, at, boolTxt, cellsIg, chipRow, codeP, conBox, ctx, defSlide, drag, ease, fitTexts, glow, hd, ig, key, panel, py, range, renderBar, review, sbtn, setRole, stepper, swallow, tween, txt, wait } from '../engine';
import { boundPick, calc, codeIg, dnd, fixCode, lessonOf, logNote, ovw, progRun, rowsG, rowsPic, sliderQuiz, stripG } from '../kit15';

var LESSON = { key: '15a3-big', title: 'Что делать, если ответ совпал с границей перебора?', tags: ['Наибольшее A больше 1000'] };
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

var BIG = function (x, A) { return !(x >= 15) || x > A; };
var BIG_OK = function (A) { for (var x = 1; x <= 40; x++) if (!BIG(x, A)) return false; return true; };
var T4 = { fix: { runs: {}, done: false }, rev: 0 };
var IG4 = {
  trap: ig('<text x="10" y="30" style="font-size:12px">range(10, 0, -1)</text><text x="10" y="60" style="font-size:12px">→ 10 ✅ ?</text><text x="10" y="96" style="font-size:12px;fill:#e11d48">а 11 … 14 не проверили</text>'),
  check: ig(codeIg(['10   → 10', '100  → 14', '1000 → 14 ✓']))
};
var TILES4 = [
  { title: 'Ловушка', text: 'Ответ равен границе перебора - подозрительно.', ig: IG4.trap, go: 1 },
  { title: 'Проверка', text: 'Расширяем перебор, пока ответ не перестанет меняться.', ig: IG4.check, go: 2 }
];
function d1(s) { return ovw(s, 'Для какого ' + mark('наибольшего') + ' натурального числа A выражение <span class="m">(x ≥ 15) → (x &gt; A)</span> истинно при любом натуральном x?', TILES4); }
function d2(s) {
  hd(s, 'Что, если ответ больше, чем мы перебираем?', 'Пусть мы по привычке начали перебор A с 10 и пошли вниз.');
  var cd = codeP(s, ['for A in range(10, 0, -1):', '    if all((x >= 15) <= (x > A) for x in range(1, 100)):', '        print(A)', '        break'], null, [32, 96, 896]);
  var p = key(panel(s, 32, cd.bottom + 20, 896, 120, '', 'Какие A проверили'), 'line');
  var As = range(1, 20), strip = stripG(p, 8, 40, 880, As, { x0: 40, cw: 42 });
  var br = at(H('div', 'txt2', '', p), 48, 86);
  var btn = key(sbtn(s, 32, cd.bottom + 160, 220, 'Запустить'), 'btn');
  var con = conBox(s, [276, cd.bottom + 160, 260, 520 - cd.bottom - 160], 2);
  var log = logNote(s, '', 'Что видно', [560, cd.bottom + 160, 368, 520 - cd.bottom - 160]);
  function start() { strip.reset(); con.clear(); br.textContent = ''; log.clear('', 'Что видно'); }
  start();
  return { btn: btn, play: async function (c) {
    start();
    cd.cb.mark(1); strip.cur(10); await wait(c, 600); cd.cb.mark(2); await wait(c, 500);
    strip.mark(10, true); cd.cb.mark(3); con.print('10   ✅'); await wait(c, 500); cd.cb.mark(4); strip.cur(null); cd.cb.mark(null);
    log.add('Программа напечатала 10 - ровно верхнюю границу. Но A больше 10 она вообще не проверяла!');
    await wait(c, 2500);
    for (var A = 20; A >= 11; A--) { strip.cur(A); strip.mark(A, BIG_OK(A)); await wait(c, 350); }
    strip.cur(null);
    log.add('A = 11, 12, 13, 14 тоже подходят. Настоящий ответ <b>14</b>.', 'bad', 'Итог');
  } };
}
function d3(s) {
  hd(s, 'Расширяйте, пока ответ не перестанет меняться', 'Нажмите на начало перебора A, чтобы поменять его, и запускайте. Найдите настоящий ответ и убедитесь, что ему можно верить.');
  var st = T4.fix;
  var con = conBox(s, [32, 350, 300, 66], 1);
  var log = logNote(s, '', 'Запуски', [356, 290, 572, 230]);
  function verdict(start, ans) { return ans === start ? 'совпал с границей - подозрительно, расширяем' : st.runs[100] != null && st.runs[1000] != null ? 'не меняется - ответу можно верить ✅' : 'меньше границы, но проверим ещё шире'; }
  function show() {
    log.clear(st.done ? 'good' : '', st.done ? 'Правило' : 'Запуски');
    ['10', '100', '1000'].forEach(function (k) { if (st.runs[k] != null) log.add('<span class="code1">' + py('range(' + k + ', 0, -1)') + '</span> → <b>' + st.runs[k] + '</b>: ' + verdict(+k, st.runs[k])); });
    if (st.done) log.add('Для наибольшего A: если ответ равен верхней границе, расширяем перебор. В конце запускаем с большим диапазоном и сверяем.');
  }
  var fc = fixCode(s, { st: st, g: [32, 96, 896], opts: [['10', '100', '1000']],
    lines: ['for A in range(⟦0⟧, 0, -1):', '    if all((x >= 15) <= (x > A) for x in range(1, 100)):', '        print(A)', '        break'],
    onToggle: function () { con.clear(); },
    run: async function (c, v) {
      con.clear(); var start = +v[0], ans = Math.min(start, 14);
      fc.mark(1); await wait(c, 400); fc.mark(2); await wait(c, 500); fc.mark(3); con.print(String(ans)); await wait(c, 400); fc.mark(null);
      st.runs[v[0]] = ans;
      var ok = st.runs[100] != null && st.runs[1000] != null;
      if (ok) st.done = true;
      show();
      return ok;
    } });
  show();
  return { btn: fc.btn, play: fc.play };
}
function d5(s) {
  return review(s, T4, [
    { q: 'Программа напечатала ровно верхнюю границу перебора. Что делать?', opts: ['Записать ответ', 'Расширить перебор и запустить снова', 'Уменьшить границу'], ok: 1, why: { 0: 'Большие A не проверялись, ответ может быть больше.', 2: 'Тогда ответ станет ещё меньше и тоже неверным.' },
      title: 'Ловушка', learned: 'Ответ на границе перебора - знак, что границу нужно поднять.', ig: IG4.trap },
    { q: 'Когда ответу можно верить?', opts: ['Когда он не меняется при большем диапазоне', 'Когда он меньше 1000', 'Когда программа отработала быстро'], ok: 0, why: { 1: 'Ответ может быть и больше 1000.', 2: 'Скорость о верности ничего не говорит.' },
      title: 'Проверка', learned: 'Запускаем с большим диапазоном: ответ должен совпасть.', ig: IG4.check }
  ]);
}
LESSON.state = T4;
LESSON.steps = [
  { name: 'Обзор', build: d1 }, { name: 'Ловушка', build: d2 }, { name: 'Расширяем', build: d3, done: pending(T4, 'fix') },
  { name: 'Итоги', build: d5, done: function () { return LESSON.fin; } }
];

export var lesson = lessonOf(LESSON);
