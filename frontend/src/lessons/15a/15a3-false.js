// Урок 15a3-false: Как найти A, при котором выражение тождественно ложно?
/* eslint-disable */
import { BTN, H, NOTE, S, T, aSlider, at, boolTxt, cellsIg, chipRow, codeP, conBox, ctx, defSlide, drag, ease, fitTexts, glow, hd, ig, key, panel, py, range, renderBar, review, sbtn, setRole, stepper, swallow, tween, txt, wait } from '../engine';
import { boundPick, calc, codeIg, dnd, fixCode, lessonOf, logNote, ovw, progRun, rowsG, rowsPic, sliderQuiz, stripG } from '../kit15';

var LESSON = { key: '15a3-false', title: 'Как найти A, при котором выражение тождественно ложно?', tags: ['Тождественно ложно'] };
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
// из соседних уроков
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
var T3 = { pick: { A: 5, seen: {}, tried: {}, done: false }, map: { at: {}, done: false }, mx: { x: 1, seen: {}, done: false }, rev: 0 };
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
LESSON.state = T2;
LESSON.steps = [
  { name: 'Обзор', build: b1 }, { name: 'Нужна ложь', build: b2 }, { name: 'Наименьшее A', build: b3, done: pending(T2, 'pick') },
  { name: 'not', build: b4 }, { name: 'Куда not', build: b5, done: pending(T2, 'not') }, { name: 'Программа', build: b6 },
  { name: 'Итоги', build: b7, done: function () { return LESSON.fin; } }
];

export var lesson = lessonOf(LESSON);
