// Задание 15а, уровень 3: три переменные, тождественно ложно, своя функция, A больше 1000, количество A, хотя бы при одном x.
// Примеры проверены перебором: (x + y + z > 3) ∨ (x < A) → 4; (x > A) ∧ (x < 10) ложно всегда → 9, истинно хоть раз → 8;
// (МАКС(x, 4) < 8) → (x < A) → 8; (x ≥ 15) → (x > A) → 14 (а перебор с 10 даёт 10); (ДЕЛ(x, 2) ∧ ДЕЛ(x, 3)) → ДЕЛ(x, A) - 4 значения A.
/* eslint-disable */
import { BTN, H, NOTE, S, T, aSlider, at, boolTxt, cellsIg, chipRow, codeP, conBox, ctx, defSlide, drag, ease, fitTexts, glow, hd, ig, key, panel, py, range, renderBar, review, sbtn, setRole, stepper, swallow, tween, txt, wait } from './engine';
import { boundPick, calc, codeIg, dnd, fixCode, lessonsOf, logNote, ovw, progRun, rowsG, rowsPic, sliderQuiz, stripG } from './kit15';

var LESSONS = [
  { key: '15a3-xyz', title: 'Как перебрать все тройки x, y и z, если переменных три?', tags: ['Три переменные'] },
  { key: '15a3-false', title: 'Как найти A, при котором выражение тождественно ложно?', tags: ['Тождественно ложно'] },
  { key: '15a3-own', title: 'Как перевести в Python функции из условия: МАКС, МИН и mod?', tags: ['Своя функция'] },
  { key: '15a3-big', title: 'Что делать, если ответ совпал с границей перебора?', tags: ['Наибольшее A больше 1000'] },
  { key: '15a3-count', title: 'Как посчитать, сколько существует подходящих A?', tags: ['Количество A'] },
  { key: '15a3-any', title: 'Как найти A, при котором выражение истинно хотя бы при одном x?', tags: ['Хотя бы при одном x'] }
];
var ARROW = '<path d="M89 46v16M82 55l7 8 7-8" fill="none" stroke="#141a2a" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>';
// читаем состояние при вызове: при загрузке прогресса объекты состояния подменяются
function pending(S, k) { return function () { return !!S[k].done; }; }
function mark(t) { return '<mark>' + t + '</mark>'; }
var X12 = range(1, 12);
// строки, появляющиеся по очереди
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

/* ================= Урок 1: три переменные ================= */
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
LESSONS[0].state = T1;
LESSONS[0].steps = [
  { name: 'Обзор', build: a1 }, { name: 'Тройка', build: a2 }, { name: 'Третий for', build: a3 },
  { name: 'До 60', build: a4, done: pending(T1, 'lim') }, { name: 'Программа', build: a6 },
  { name: 'Итоги', build: a7, done: function () { return LESSONS[0].fin; } }
];

/* ================= Урок 2: тождественно ложно ================= */
var FL = function (x, A) { return x > A && x < 10; };
var FL_SPEC = { names: ['Левая скобка', 'Правая скобка'], parts: [
  { b: [{ v: 'x' }, ' &gt; ', { v: 'A' }], f: function (e) { return e.x > e.A; } }, '∧', { b: [{ v: 'x' }, ' &lt; 10'], f: function (e) { return e.x < 10; } }],
  total: function (v) { return v[0] && v[1]; }, why: function (v, r) { return r ? 'Обе скобки истинны, выражение истинно. А нам нужна ложь.' : 'Хотя бы одна скобка ложна, выражение ложно. Это то, что нужно.'; } };
var T2 = { pick: { A: 5, seen: {}, tried: {}, done: false }, not: { at: {}, done: false }, rev: 0 };
var IG2 = {
  red: ig(cellsIg(40, 'rrrrrrrrrrrr', 7, 12, 2, 24) + '<text x="89" y="96" text-anchor="middle" style="font-size:12px">вся строка красная ✓</text>'),
  not: ig('<text x="89" y="30" text-anchor="middle" style="font-size:13px">False → not → True</text>' + ARROW.replace(/46/g, '50') + '<text x="89" y="90" text-anchor="middle" style="font-size:13px;fill:#2f5bd3">all(not …)</text>'),
  code: ig(codeIg(['all(not (…)', '  for x in …)']))
};
var TILES2 = [
  { title: 'Нужна вся ложь', text: 'Теперь A подходит, если вся строка красная.', ig: IG2.red, go: 1 },
  { title: 'not', text: 'Переворачиваем каждое значение и отдаём all().', ig: IG2.not, go: 3 },
  { title: 'Программа', text: 'all(not (…) for x in …).', ig: IG2.code, go: 5 }
];
function b1(s) { return ovw(s, 'Для какого наименьшего целого неотрицательного числа A выражение <span class="m">(x &gt; A) ∧ (x &lt; 10)</span> ' + mark('тождественно ложно (т. е. принимает значение 0)') + ' при любом натуральном x?', TILES2); }
function falsePic(s) {
  return rowsPic(s, { xs: X12, ex: FL, spec: FL_SPEC, A: T2.pick.A, isBad: function (x, A) { return FL(x, A); }, probe: function () { return 9; },
    badText: function (A, b) { return b.length ? 'При A = ' + A + ' выражение истинно, когда x = ' + b.join(', ') + '. А нужна ложь при любом x.' : ''; } });
}
function b2(s) {
  hd(s, 'Теперь нужна ложь', 'До сих пор мы искали A, при котором вся строка зелёная. Здесь наоборот: выражение должно быть ложным при любом x.');
  var pic = falsePic(s), row = pic.row, sub = pic.sub;
  var btn = BTN(s, 'Проверить A = 5');
  var nt = NOTE(s, '', 'Правило', 'Хорошая строка теперь вся красная.');
  return { btn: btn, play: async function (c) {
    row.setA(5); sub.setA(5); nt.set('', 'Правило', 'Хорошая строка теперь вся красная.');
    for (var i = 0; i < X12.length; i++) {
      var x = X12[i], slow = i === 0 || x === 6;
      row.focusX(x);
      var v = await sub.run(c, s, { env: { A: 5, x: x }, src: { x: row.num[x], A: i === 0 ? row.lab : null }, slow: slow, known: i > 0 });
      if (slow) await glow(c, [sub.result(), row.cells[x]]);
      row.cell(x, v); await wait(c, slow ? 400 : 160);
    }
    row.focusX(null); row.done(false);
    nt.set('bad', 'Вывод', 'При x = 6, 7, 8, 9 выражение истинно. Нам нужна ложь при любом x, поэтому A = 5 не подходит.');
  } };
}
function b3(s) {
  hd(s, 'Наименьшее A', 'Двигайте A, пока зелёные клетки не исчезнут совсем.');
  sliderQuiz(s, { st: T2.pick, min: 0, max: 12, kind: 'min', opts: [8, 9, 10], ok: 9,
    q: 'Поставьте ползунком наименьшее A, при котором вся строка красная, и нажмите «Это ответ».', right: 'При A = 9 не найти x, который больше 9 и меньше 10. Выражение ложно при любом x ✅',
    good: function (A) { return X12.every(function (x) { return !FL(x, A); }); }, pic: falsePic });
  return {};
}
function b4(s) {
  hd(s, 'Как это проверить программой?', 'all() отвечает True, когда все значения True. А у нас все значения должны быть False. Перевернём каждое через not.');
  var lp = key(panel(s, 32, 96, 896, 110, '', 'Строка для A = 9'), 'line');
  var row = rowsG(lp, { xs: X12, ex: FL, w: 880, x0: 120, cw: 56, h: 70 }).add(0, 9); row.full();
  var op = key(panel(s, 32, 226, 896, 190, '', 'Что получит all()'), 'out');
  at(H('div', 'txt2', 'значения:', op), 22, 34); at(H('div', 'txt2', 'после not:', op), 22, 108);
  var c1 = chipRow(op, 126, 30, 56, 12), c2 = chipRow(op, 126, 104, 56, 12);
  var btn = key(sbtn(s, 32, 438, 220, 'Показать'), 'btn');
  var log = logNote(s, '', 'Идея', [276, 438, 652, 82]);
  function start() { c1.clear(); c2.clear(); log.clear('', 'Идея'); }
  start();
  return { btn: btn, play: async function (c) {
    start();
    for (var i = 0; i < 12; i++) { var v = FL(X12[i], 9); if (i < 2) await drag(c, s, row.cells[X12[i]], c1.items[i], 'False', 'flyv f', 400); c1.set(i, v); await wait(c, 60); }
    log.add('Все значения False, и это хорошо. Но all() вернул бы False. Перевернём каждое значение через not.');
    await wait(c, 2500);
    for (var j = 0; j < 12; j++) { if (j < 2) await drag(c, s, c1.items[j], c2.items[j], 'True', 'flyv t', 400); c2.set(j, !FL(X12[j], 9)); await wait(c, 60); }
    log.add('Теперь все True, и all(not …) вернёт ' + boolTxt(true) + ': выражение ложно при любом x.', 'good');
  } };
}
function b5(s) {
  hd(s, 'Куда поставить not?', 'Перетащите not в одно из трёх гнёзд. Ниже сразу видно, что ответит проверка при A = 5 (оно не подходит) и при A = 9 (подходит).');
  var st = T2.not;
  var cp = key(panel(s, 32, 96, 760, 96, '', 'Проверка'), 'code');
  var line = at(H('div', 'code1 big wline', '<span data-s="s0"></span> ' + py('all(') + '<span data-s="s1"></span>' + py(' (x > A and ') + '<span data-s="s2"></span>' + py(' x < 10) for x in range(1, 13))'), cp), 16, 26);
  key(panel(s, 816, 96, 112, 96, '', 'Фишка'), 'parts');
  var rp = key(panel(s, 32, 216, 896, 170, '', 'Что ответит проверка'), 'line');
  var res = at(H('div', 'nres', '', rp), 20, 34); res.style.right = '20px';
  var log = logNote(s, '', 'Что получилось', [32, 410, 896, 110]);
  function check(slot, A) {
    if (slot === 's0') return !X12.every(function (x) { return FL(x, A); });
    if (slot === 's1') return X12.every(function (x) { return !FL(x, A); });
    return X12.every(function (x) { return x > A && !(x < 10); });
  }
  var WHY = { s0: 'not перед all() переворачивает ответ all(), а не каждое значение. Получилось «хотя бы при одном x ложно»: при A = 5 это так (x = 1), хотя при x = 7 выражение истинно.',
    s2: 'Так not перевернул только x &lt; 10, и выражение стало другим. При A = 9 проверка дала False, хотя A = 9 подходит.' };
  dnd(s, { st: st, free: true, chips: [{ id: 'not', html: py('not'), x: 846, y: 136 }],
    slots: ['s0', 's1', 's2'].map(function (k) { return { id: k, el: line.querySelector('[data-s="' + k + '"]') }; }),
    change: function (a) {
      var slot = a.not;
      if (!slot) { res.innerHTML = '<div class="dim">Поставьте not в одно из гнёзд.</div>'; log.clear('', 'Что получилось'); log.add('Нужно, чтобы проверка дала False при A = 5 и True при A = 9.'); return false; }
      res.innerHTML = [[5, false], [9, true]].map(function (q) {
        var got = check(slot, q[0]), ok = got === q[1];
        return '<div class="nrow ' + (ok ? 't' : 'f') + '"><b>A = ' + q[0] + '</b><span>проверка даёт ' + boolTxt(got) + '</span><span>' + (ok ? 'верно ✅' : 'неверно: A = ' + q[0] + (q[1] ? ' подходит' : ' не подходит')) + '</span></div>';
      }).join('');
      var good = slot === 's1';
      log.clear(good ? 'good' : 'bad', good ? 'Верно' : 'Пока не то');
      log.add(good ? 'not стоит внутри: переворачиваем каждое значение, и all() проверяет, что все они были ложными. Так и записываем: all(not (…) for x in …).' : WHY[slot]);
      return good;
    } });
  return {};
}
var PROG_FL = ['for A in range(0, 13):', '    if all(not (x > A and x < 10) for x in range(1, 13)):', '        print(A)', '        break'];
function b6(s) {
  return progRun(s, { title: 'Программа целиком', lead: 'Внутри all() стоит not: all() даст True, только если выражение ложно при всех x.', lines: PROG_FL, fresh: [1],
    As: range(0, 12), pic: 'row', xs: X12, ex: FL, agg: 'all',
    cells: function (A) { return X12.map(function (x) { var v = FL(x, A); return { k: x, v: v, ok: !v }; }); },
    editor: PROG_FL.join('\n').replace('range(0, 13):', 'range(0, 1000):').replace('range(1, 13))', 'range(1, 10000))') + '\n',
    notes: ['Зелёная клетка - выражение истинно, после not это False, и all() сразу отвечает False.', 'При A = 9 все клетки красные: печатаем 9.', 'Ответ: <b>9</b> ✅'] });
}
function b7(s) {
  return review(s, T2, [
    { q: '«Тождественно ложно» - какая строка хорошая?', opts: ['Вся зелёная', 'Вся красная', 'Хотя бы одна красная'], ok: 1, why: { 0: 'Зелёная - это истина, а нужна ложь.', 2: 'Ложно должно быть при любом x.' },
      title: 'Нужна вся ложь', learned: 'A подходит, если выражение ложно при всех x.', ig: IG2.red },
    { q: 'Как проверить, что все значения False?', opts: ['all(not …)', 'not all(…)', 'all(…) == False'], ok: 0, why: { 1: 'Это «хотя бы одно False».', 2: 'all(…) == False тоже значит «хотя бы одно False».' },
      title: 'not', learned: 'Переворачиваем каждое значение и отдаём all().', ig: IG2.not },
    { q: 'Где ставить not?', opts: ['Перед all', 'Внутри all, перед выражением', 'После for'], ok: 1, why: { 0: 'Так перевернётся ответ all(), а не каждое значение.', 2: 'После for not не ставят.' },
      title: 'Программа', learned: 'all(not (выражение) for x in range(…)).', ig: IG2.code }
  ]);
}
LESSONS[1].state = T2;
LESSONS[1].steps = [
  { name: 'Обзор', build: b1 }, { name: 'Нужна ложь', build: b2 }, { name: 'Наименьшее A', build: b3, done: pending(T2, 'pick') },
  { name: 'not', build: b4 }, { name: 'Куда not', build: b5, done: pending(T2, 'not') }, { name: 'Программа', build: b6 },
  { name: 'Итоги', build: b7, done: function () { return LESSONS[1].fin; } }
];

/* ================= Урок 3: своя функция ================= */
var OWN = function (x, A) { return !(Math.max(x, 4) < 8) || x < A; };
var OWN_SPEC = { size: 14, names: ['Левая часть', 'Правая часть'], parts: [
  { b: [{ c: ['МАКС(', { v: 'x' }, ', 4)'], f: function (e) { return Math.max(e.x, 4); } }, ' &lt; 8'], f: function (e) { return Math.max(e.x, 4) < 8; } }, '→',
  { b: [{ v: 'x' }, ' &lt; ', { v: 'A' }], f: function (e) { return e.x < e.A; } }], total: function (v) { return !v[0] || v[1]; },
  why: function (v, r) { return v[0] ? (r ? 'Обе части истинны: импликация истинна.' : 'Левая часть истинна, а правая ложна: импликация ложна.') : 'Левая часть ложна, поэтому импликация истинна.'; } };
var T3 = { pick: { A: 5, seen: {}, tried: {}, done: false }, map: { at: {}, done: false }, mx: { x: 1, seen: {}, done: false }, rev: 0 };
var IG3 = {
  mm: ig('<text x="89" y="30" text-anchor="middle" style="font-size:13px">МАКС(3, 7) = 7</text><text x="89" y="62" text-anchor="middle" style="font-size:13px">МИН(3, 7) = 3</text><text x="89" y="100" text-anchor="middle" style="font-size:12px;fill:#2f5bd3">max(3, 7), min(3, 7)</text>'),
  mod: ig('<text x="89" y="40" text-anchor="middle" style="font-size:13px">mod(17, 5) = 2</text>' + ARROW.replace(/46/g, '54') + '<text x="89" y="96" text-anchor="middle" style="font-size:13px;fill:#2f5bd3">17 % 5</text>'),
  pick: ig(cellsIg(40, 'ggggggggggggg'.slice(0, 12), 7, 12, 2, 24) + '<text x="89" y="96" text-anchor="middle" style="font-size:12px">наименьшее A = 8</text>')
};
var TILES3 = [
  { title: 'МИН и МАКС', text: 'В Python это min() и max().', ig: IG3.mm, go: 1 },
  { title: 'Остаток', text: 'mod(m, n) - это m % n.', ig: IG3.mod, go: 1 },
  { title: 'Подбираем A', text: 'Дальше всё как обычно.', ig: IG3.pick, go: 3 }
];
function c1(s) { return ovw(s, mark('Обозначим через МАКС(a, b) наибольшее из чисел a и b.') + ' Для какого наименьшего натурального числа A выражение <span class="m">(МАКС(x, 4) &lt; 8) → (x &lt; A)</span> тождественно истинно при любом натуральном x?', TILES3); }
function c2(s) {
  hd(s, 'Функции из условия в Python', 'Иногда условие вводит свою функцию. Для самых частых в Python уже есть готовые. Перетащите каждую запись Python к её функции.');
  var st = T3.map;
  var p = key(panel(s, 32, 96, 896, 250, '', 'Переводим'), 'calc');
  var t = table3(p, ['В условии', 'Что значит', 'В Python'], [
    ['<b class="m">МАКС(a, b)</b>', 'наибольшее из a и b', '<span data-s="max"></span>'],
    ['<b class="m">МИН(a, b)</b>', 'наименьшее из a и b', '<span data-s="min"></span>'],
    ['<b class="m">mod(m, n)</b>', 'остаток от деления m на n', '<span data-s="mod"></span>']], '200px 280px 1fr');
  [0, 1, 2].forEach(function (i) { t.row(i).forEach(function (e) { e.classList.add('in'); }); });
  key(panel(s, 32, 366, 896, 70, '', 'Записи Python'), 'parts');
  var log = logNote(s, '', 'Перевод', [32, 456, 896, 64]);
  var WHY = { max: 'max выбирает наибольшее - это МАКС.', min: 'min выбирает наименьшее - это МИН.', mod: '% - это остаток от деления, как mod.', div: '// - это целая часть от деления, а не остаток. Остаток - это %.' };
  dnd(s, { st: st, chips: [
      { id: 'mod', html: py('m % n'), x: 60, y: 396 }, { id: 'div', html: py('m // n'), x: 230, y: 396 },
      { id: 'max', html: py('max(a, b)'), x: 420, y: 396 }, { id: 'min', html: py('min(a, b)'), x: 640, y: 396 }],
    slots: ['max', 'min', 'mod'].map(function (k) { return { id: k, el: t.el.querySelector('[data-s="' + k + '"]') }; }),
    fits: function (slot, chip) { return slot === chip ? true : WHY[chip]; },
    say: function (h) { log.clear('bad', 'Не туда'); log.add(h); },
    change: function (a) {
      if (['max', 'min', 'mod'].every(function (k) { return a[k] === k; })) { log.clear('good', 'Перевод'); log.add('max(3, 7) = 7, min(3, 7) = 3, 17 % 5 = 2. Если готовой функции нет, пишем свою через def, как d(n, m) для ДЕЛ.'); return true; }
      return false;
    } });
  return {};
}
function c3(s) {
  hd(s, 'Как считается МАКС(x, 4)?', 'Двигайте x ползунком: столбики показывают x и 4, а МАКС берёт больший из них. Пройдите все x от 1 до 12 и посмотрите, когда МАКС(x, 4) &lt; 8.');
  var st = T3.mx;
  var p = key(panel(s, 32, 96, 560, 300, '', 'МАКС(x, 4)'), 'calc');
  var svg = S('svg', { width: 540, height: 230, viewBox: '0 0 540 230', class: 'gr' }, p); svg.style.left = '10px'; svg.style.top = '24px';
  var base = 200, U = 14;
  S('line', { x1: 20, x2: 300, y1: base, y2: base, class: 'ax' }, svg);
  S('line', { x1: 20, x2: 300, y1: base - 8 * U, y2: base - 8 * U, class: 'bnd' }, svg); T(svg, 304, base - 8 * U, '8', { class: 'bndt' });
  var bx = S('rect', { x: 60, width: 70, rx: 6, fill: '#dbe5ff', stroke: '#141a2a', 'stroke-width': 2 }, svg), b4 = S('rect', { x: 190, width: 70, rx: 6, y: base - 4 * U, height: 4 * U, fill: '#dbe5ff', stroke: '#141a2a', 'stroke-width': 2 }, svg);
  var lx = T(svg, 95, base + 18, 'x', { 'text-anchor': 'middle', style: 'font-size:15px' }); T(svg, 225, base + 18, '4', { 'text-anchor': 'middle', style: 'font-size:15px' });
  var vx = T(svg, 95, 0, '', { 'text-anchor': 'middle', style: 'font-size:15px;font-weight:700' }); T(svg, 225, base - 4 * U - 10, '4', { 'text-anchor': 'middle', style: 'font-size:15px;font-weight:700' });
  var out = T(svg, 330, 70, '', { style: 'font-size:18px;font-weight:700;fill:#141a2a' }), cmp = T(svg, 330, 110, '', { style: 'font-size:17px' });
  var sp = key(panel(s, 616, 96, 312, 150, '', 'x'), 'sl');
  var holder = at(H('div', 'sl-holder', null, sp), 16, 18, 280, 116);
  var log = logNote(s, '', 'Что видно', [616, 270, 312, 126]);
  var lp = key(panel(s, 32, 416, 896, 104, '', 'МАКС(x, 4) < 8'), 'line');
  var row = rowsG(lp, { xs: X12, ex: function (x) { return Math.max(x, 4) < 8; }, cw: 56, h: 64, x0: 120, label: function () { return ''; } }).add(0, 0);
  var left = function (x) { return Math.max(x, 4) < 8; };
  var sl = aSlider(holder, 1, 12, { name: 'x', get: function () { return st.x; }, set: function (v, u) { st.x = v; if (u) st.seen[v] = true; draw(); }, seen: st.seen, good: left });
  function draw() {
    var x = st.x, m = Math.max(x, 4);
    bx.setAttribute('y', base - x * U); bx.setAttribute('height', x * U); vx.setAttribute('y', base - x * U - 10); vx.textContent = x;
    bx.setAttribute('fill', x >= 4 ? '#7fdca4' : '#dbe5ff'); b4.setAttribute('fill', x <= 4 ? '#7fdca4' : '#dbe5ff');
    out.textContent = 'МАКС(' + x + ', 4) = ' + m;
    cmp.textContent = m + ' < 8 → ' + (m < 8 ? 'истина' : 'ложь'); cmp.style.fill = m < 8 ? '#147b40' : '#e11d48';
    X12.forEach(function (v) { row.cell(v, st.seen[v] ? left(v) : null); }); row.focusX(x);
    sl.draw();
    var n = X12.filter(function (v) { return st.seen[v]; }).length;
    if (n < 12) log.put('Пройдено x: ' + n + ' из 12.', '', 'Что видно');
    else {
      log.put('Пока x меньше 4, МАКС равен 4. Дальше МАКС равен самому x. Поэтому МАКС(x, 4) &lt; 8 при x от 1 до 7, а с x = 8 уже ложь.', 'good', 'Что видно');
      if (!st.done) { st.done = true; renderBar(); }
    }
  }
  st.seen[st.x] = true;
  draw();
  return {};
}
function ownPic(s) { return rowsPic(s, { xs: X12, ex: OWN, spec: OWN_SPEC, A: T3.pick.A, cpw: 600, probe: function () { return 7; } }); }
function c4(s) {
  hd(s, 'Наименьшее A', 'МАКС(x, 4) считаем прямо в шаблоне. Двигайте A ползунком.');
  sliderQuiz(s, { st: T3.pick, min: 1, max: 12, kind: 'min', opts: [7, 8, 9], ok: 8, qg: [656, 96, 272, 190],
    q: 'Поставьте ползунком наименьшее A, при котором красных клеток нет, и нажмите «Это ответ».', right: 'МАКС(x, 4) &lt; 8 при x до 7. Для них нужно x &lt; A, а самое большое такое x - 7. Значит, A = 8.',
    good: function (A) { return X12.every(function (x) { return OWN(x, A); }); }, pic: ownPic });
  return {};
}
var PROG_OWN = ['for A in range(1, 13):', '    if all((max(x, 4) < 8) <= (x < A) for x in range(1, 13)):', '        print(A)', '        break'];
function c5(s) {
  return progRun(s, { title: 'Программа целиком', lead: 'МАКС из условия стал max() из Python. Остальное как обычно.', lines: PROG_OWN, fresh: [1],
    As: range(1, 12), pic: 'row', xs: X12, ex: OWN, agg: 'all',
    cells: function (A) { return X12.map(function (x) { var v = OWN(x, A); return { k: x, v: v, ok: v }; }); },
    editor: PROG_OWN.join('\n').replace('range(1, 13):', 'range(1, 1000):').replace('range(1, 13))', 'range(1, 10000))') + '\n',
    notes: ['max(x, 4) - наибольшее из x и 4.', 'При A = 8 все x дают True: печатаем 8.', 'Ответ: <b>8</b> ✅'] });
}
function c6(s) {
  return defSlide(s, { title: 'Определения: max() и min()', cards: [
    { name: 'max()', head: 'max(a, b)', rows: [['Принимает', 'Два числа или больше.'], ['Возвращает', 'Наибольшее из них.'], ['В условии', 'МАКС(a, b).']], ex: ['max(3, 7)', '7'] },
    { name: 'min()', head: 'min(a, b)', rows: [['Принимает', 'Два числа или больше.'], ['Возвращает', 'Наименьшее из них.'], ['В условии', 'МИН(a, b).']], ex: ['min(3 * 3, 3 * 2)', '6'] }
  ] });
}
function c7(s) {
  return review(s, T3, [
    { q: 'Как записать МИН(x, 2y) в Python?', opts: ['min(x, 2 * y)', 'max(x, 2 * y)', 'x < 2 * y'], ok: 0, why: { 1: 'max - это наибольшее.', 2: 'Это сравнение, а нужно число.' },
      title: 'МИН и МАКС', learned: 'МИН → min(), МАКС → max().', ig: IG3.mm },
    { q: 'Что такое mod(m, n)?', opts: ['m % n', 'm // n', 'm - n'], ok: 0, why: { 1: '// - целая часть, а нужен остаток.', 2: 'Это разность.' },
      title: 'Остаток', learned: 'mod(m, n) - это m % n.', ig: IG3.mod },
    { q: 'Что делать, если готовой функции в Python нет?', opts: ['Написать свою через def', 'Пропустить задачу', 'Заменить на max()'], ok: 0, why: { 1: 'Задача решается, просто нужна своя функция.', 2: 'max() делает другое.' },
      title: 'Подбираем A', learned: 'Своя функция через def, дальше перебор как обычно.', ig: IG3.pick }
  ]);
}
LESSONS[2].state = T3;
LESSONS[2].steps = [
  { name: 'Обзор', build: c1 }, { name: 'В Python', build: c2, done: pending(T3, 'map') }, { name: 'МАКС(x, 4)', build: c3, done: pending(T3, 'mx') },
  { name: 'Наименьшее A', build: c4, done: pending(T3, 'pick') }, { name: 'Программа', build: c5 }, { name: 'Определения', build: c6 },
  { name: 'Итоги', build: c7, done: function () { return LESSONS[2].fin; } }
];

/* ================= Урок 4: ответ больше границы ================= */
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
LESSONS[3].state = T4;
LESSONS[3].steps = [
  { name: 'Обзор', build: d1 }, { name: 'Ловушка', build: d2 }, { name: 'Расширяем', build: d3, done: pending(T4, 'fix') },
  { name: 'Итоги', build: d5, done: function () { return LESSONS[3].fin; } }
];

/* ================= Урок 5: количество A ================= */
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
LESSONS[4].state = T5;
LESSONS[4].steps = [
  { name: 'Обзор', build: e1 }, { name: 'Все A', build: e2 }, { name: 'Счётчик', build: e3, done: pending(T5, 'cnt') },
  { name: 'Программа', build: e5 },
  { name: 'Итоги', build: e6, done: function () { return LESSONS[4].fin; } }
];

/* ================= Урок 6: хотя бы при одном x ================= */
var ANY_SPEC = FL_SPEC;
var T6 = { pick: { A: 10, seen: {}, tried: {}, done: false }, vals: { v: [1, 1, 1, 1, 1], t1: false, done: false }, rev: 0 };
var IG6 = {
  one: ig(cellsIg(40, 'rrrrrgrrrrrr', 7, 12, 2, 24) + '<text x="89" y="96" text-anchor="middle" style="font-size:12px">одной зелёной хватит ✓</text>'),
  any: ig('<text x="89" y="30" text-anchor="middle" style="font-size:12px">False or False or True</text>' + ARROW.replace(/46/g, '50') + '<text x="89" y="90" text-anchor="middle" style="font-size:13px;fill:#2f5bd3">any(…) → True</text>'),
  code: ig(codeIg(['for A in …:', '  if any(…):']))
};
var TILES6 = [
  { title: 'Одной клетки хватит', text: 'A подходит, если в строке есть хоть одна зелёная клетка.', ig: IG6.one, go: 1 },
  { title: 'any()', text: 'any() - это or для многих значений.', ig: IG6.any, go: 3 },
  { title: 'Программа', text: 'Та же программа, только any вместо all.', ig: IG6.code, go: 5 }
];
function f1(s) { return ovw(s, 'Для какого наибольшего целого неотрицательного числа A выражение <span class="m">(x &gt; A) ∧ (x &lt; 10)</span> истинно ' + mark('хотя бы при одном натуральном x') + '?', TILES6); }
function anyPic(s) {
  return rowsPic(s, { xs: X12, ex: FL, spec: ANY_SPEC, A: T6.pick.A, isBad: function () { return false; }, rowOk: function (A) { return X12.some(function (x) { return FL(x, A); }); },
    probe: function () { return 9; }, badText: function (A) { return 'При A = ' + A + ' зелёных клеток нет: нет x, который больше ' + A + ' и меньше 10.'; } });
}
function f2(s) {
  hd(s, 'Хватит одного x', 'Раньше выражение должно было быть истинным при любом x. Здесь достаточно одного x.');
  var pic = anyPic(s), row = pic.row, sub = pic.sub;
  var btn = BTN(s, 'Проверить A = 5');
  var nt = NOTE(s, '', 'Правило', 'Хорошая строка - та, где есть хотя бы одна зелёная клетка.');
  return { btn: btn, play: async function (c) {
    row.setA(5); sub.setA(5); nt.set('', 'Правило', 'Хорошая строка - та, где есть хотя бы одна зелёная клетка.');
    for (var i = 0; i < X12.length; i++) {
      var x = X12[i], slow = i === 0 || x === 6;
      row.focusX(x);
      var v = await sub.run(c, s, { env: { A: 5, x: x }, src: { x: row.num[x], A: i === 0 ? row.lab : null }, slow: slow, known: i > 0 });
      if (slow) await glow(c, [sub.result(), row.cells[x]]);
      row.cell(x, v); await wait(c, slow ? 400 : 160);
    }
    row.focusX(null); row.done(true);
    nt.set('good', 'Вывод', 'При x = 6, 7, 8, 9 выражение истинно. Одного такого x уже достаточно, поэтому A = 5 подходит. Но вдруг подойдёт и большее A?');
  } };
}
function f3(s) {
  hd(s, 'Наибольшее A', 'Двигайте A ползунком: пока в строке есть хоть одна зелёная клетка, A подходит.');
  sliderQuiz(s, { st: T6.pick, min: 0, max: 12, kind: 'max', opts: [8, 9, 12], ok: 8,
    q: 'Поставьте ползунком наибольшее A, при котором в строке есть зелёная клетка, и нажмите «Это ответ».', right: 'При A = 8 остаётся x = 9: 9 &gt; 8 и 9 &lt; 10. При A = 9 такого x уже нет.',
    good: function (A) { return X12.some(function (x) { return FL(x, A); }); }, pic: anyPic });
  return {};
}
function f4(s) {
  hd(s, 'Как это проверить программой?', 'all() - это and для многих значений. Нам нужно «хотя бы одно True», то есть or.');
  var lp = key(panel(s, 32, 96, 680, 104, '', 'Строка для A = 8'), 'line');
  var row = rowsG(lp, { xs: X12, ex: FL, w: 672, x0: 120, cw: 44, h: 64 }).add(0, 8); row.full();
  var op = key(panel(s, 32, 224, 896, 160, '', 'Что получит функция'), 'out');
  at(H('div', 'txt2', 'значения:', op), 22, 34);
  var chips = chipRow(op, 126, 30, 44, 12);
  var qb = at(H('div', 'qbox appear', '???', op), 712, 18, 160, 54);
  var res = at(H('div', 'qres', '', op), 712, 84, 160);
  var btn = BTN(s, 'Показать', 736, 96, 192);
  var log = logNote(s, '', 'Идея', [32, 408, 896, 112]);
  var nt = { set: function (r, tb, h) { log.add(h, r, tb); } };
  return { btn: btn, play: async function (c) {
    chips.clear(); qb.className = 'qbox appear'; qb.textContent = '???'; res.innerHTML = '';
    log.clear('', 'Идея'); log.add('Выпишем значения для A = 8.');
    for (var i = 0; i < 12; i++) { chips.set(i, FL(X12[i], 8)); await wait(c, 90); }
    await wait(c, 500);
    nt.set('key', 'Идея', 'Почти все False, но при x = 9 есть True. Нужна функция, которая ответит True, если True есть хоть одно.');
    qb.classList.add('in'); await wait(c, 2200);
    for (var j = 0; j < 12; j++) {
      chips.look(j);
      var v = FL(X12[j], 8);
      await drag(c, s, chips.items[j], qb, v ? 'True' : 'False', 'flyv ' + (v ? 't' : 'f'), j < 2 || v ? 380 : 120);
      if (v) { for (var k = j + 1; k < 12; k++) chips.set(k, 'skip'); break; }
    }
    chips.look(-1); qb.classList.add('think'); await wait(c, 700);
    res.innerHTML = '<b class="tv xl t' + (c.instant ? '' : ' pop') + '">True</b>';
    await wait(c, 600);
    qb.textContent = 'any( )'; qb.classList.add('named');
    nt.set('good', 'Это any()', 'В Python она называется <b>any()</b> («хоть один»): True, если True есть хотя бы одно. Останавливается на первом True. Это or для целого набора.');
  } };
}
function f5(s) {
  hd(s, 'all() и any() на своих значениях', 'Нажимайте на значения, чтобы менять True и False. Справа сразу видно, что ответят all() и any(). Выполните оба задания.');
  var st = T6.vals;
  var p = key(panel(s, 32, 96, 560, 200, '', 'Набор значений'), 'calc');
  var row = at(H('div', 'vrow', '', p), 24, 50);
  var rp = key(panel(s, 616, 96, 312, 200, '', 'Ответы'), 'out');
  var rs = at(H('div', 'vres', '', rp), 20, 40); rs.style.right = '20px';
  var q = logNote(s, 'warn', 'Задания', [32, 320, 896, 200]);
  function draw() {
    row.innerHTML = st.v.map(function (v, i) { return '<button type="button" class="abit sm ' + (v ? 't' : 'f') + '" data-i="' + i + '"><b>' + (v ? 'True' : 'False') + '</b></button>'; }).join('');
    var all = st.v.every(Boolean), any = st.v.some(Boolean);
    rs.innerHTML = '<div><span class="code1">' + py('all(…)') + '</span> → ' + boolTxt(all) + '</div><div><span class="code1">' + py('any(…)') + '</span> → ' + boolTxt(any) + '</div>';
    row.querySelectorAll('button').forEach(function (b) { b.onclick = function () { st.v[+b.dataset.i] = st.v[+b.dataset.i] ? 0 : 1; check(); draw(); }; });
    var lines = [(st.t1 ? '✅ ' : '1. ') + 'Сделайте так, чтобы all() дал False, а any() дал True.'];
    if (st.t1) lines.push((st.done ? '✅ ' : '2. ') + 'Теперь сделайте так, чтобы и any() дал False.');
    if (st.done) lines.push('all() нужны все True: хватает одного False, чтобы он ответил False. any() нужен хоть один True: он отвечает False, только когда все значения False.');
    q.put(lines, st.done ? 'good' : 'warn', st.done ? 'Готово' : 'Задания');
  }
  function check() {
    var all = st.v.every(Boolean), any = st.v.some(Boolean);
    if (!st.t1 && !all && any) st.t1 = true;
    if (st.t1 && !any && !st.done) { st.done = true; renderBar(); }
  }
  draw();
  return {};
}
var PROG_ANY = ['for A in range(12, -1, -1):', '    if any(x > A and x < 10 for x in range(1, 13)):', '        print(A)', '        break'];
function f6(s) {
  return progRun(s, { title: 'Программа целиком', lead: 'Ищем наибольшее A: идём сверху вниз. Вместо all() стоит any().', lines: PROG_ANY, fresh: [1],
    As: range(0, 12).reverse(), pic: 'row', xs: X12, ex: FL, agg: 'any',
    cells: function (A) { return X12.map(function (x) { var v = FL(x, A); return { k: x, v: v, ok: v }; }); },
    editor: PROG_ANY.join('\n').replace('range(12, -1, -1):', 'range(1000, -1, -1):').replace('range(1, 13))', 'range(1, 10000))') + '\n',
    notes: ['any() останавливается на первом True: дальше смотреть незачем.', 'При A = 8 нашлось x = 9: печатаем 8 и выходим.', 'Ответ: <b>8</b> ✅'] });
}
function f7(s) {
  return defSlide(s, { title: 'Определение: any()', cards: [
    { name: 'any(набор)', head: 'any(набор)', rows: [['Принимает', 'Один набор значений: список или генератор.'], ['Возвращает', 'True или False.'], ['Что делает', 'Проверяет, есть ли в наборе хотя бы одно истинное значение. Останавливается на первом True. Аналог or для целого набора.']], ex: ['any([False, True, False])', 'True'] },
    { name: 'all() и any()', head: 'all - «все», any - «хоть один»', rows: [['all()', 'True, если истинны все значения. Аналог and.'], ['any()', 'True, если истинно хотя бы одно. Аналог or.'], ['В условии', '«при любом x» → all(), «хотя бы при одном x» → any().']], ex: ['all([False, True])', 'False'] }
  ] });
}
function f8(s) {
  return review(s, T6, [
    { q: '«Хотя бы при одном x» - какая строка хорошая?', opts: ['Вся зелёная', 'Есть хотя бы одна зелёная клетка', 'Вся красная'], ok: 1, why: { 0: 'Так было бы для «при любом x».', 2: 'Красные - это ложь.' },
      title: 'Одной клетки хватит', learned: 'A подходит, если хотя бы при одном x выражение истинно.', ig: IG6.one },
    { q: 'Чем any() отличается от all()?', opts: ['any() - True, если истинно хоть одно', 'any() быстрее', 'Ничем'], ok: 0, why: { 1: 'Дело не в скорости, а в смысле.', 2: 'all() требует, чтобы были истинны все.' },
      title: 'any()', learned: 'any() - это or для многих значений.', ig: IG6.any },
    { q: 'Что меняется в программе?', opts: ['all() на any()', 'Убираем break', 'Перебираем x сверху вниз'], ok: 0, why: { 1: 'break остаётся: ищем одно A.', 2: 'Порядок x не важен.' },
      title: 'Программа', learned: 'Та же программа, только any() вместо all().', ig: IG6.code }
  ]);
}
LESSONS[5].state = T6;
LESSONS[5].steps = [
  { name: 'Обзор', build: f1 }, { name: 'Одно x', build: f2 }, { name: 'Наибольшее A', build: f3, done: pending(T6, 'pick') },
  { name: 'any()', build: f4 }, { name: 'all и any', build: f5, done: pending(T6, 'vals') }, { name: 'Программа', build: f6 },
  { name: 'Определения', build: f7 }, { name: 'Итоги', build: f8, done: function () { return LESSONS[5].fin; } }
];

export var lessons = lessonsOf(LESSONS);
