// Заготовка урока: скопировать в frontend/src/lessons/<задание>/<ключ>.js, добавить строку в LESSON_FILES (index.js).
// Рамки - только через grid(): строки и доли ширины, без координат. Готовые слайды - в kit15.js (ovw, review, sliderQuiz,
// dnd, fixCode, boundPick, progRun, defSlide, logNote). Состояние урока - простой JSON; done() читает его при вызове.
/* eslint-disable */
import { grid, hd } from '../engine';
import { lessonOf, logNote, ovw, review } from '../kit15';

var LESSON = { key: '15b1-example', title: 'Полный вопрос, на который отвечает урок?', tags: ['Условие урока'] };
var S = { act: { done: false }, rev: 0 };
function pending(k) { return function () { return !!S[k].done; }; }

function s1(s) { return ovw(s, 'Формулировка ЕГЭ с <mark>частью, которую объясняет урок</mark>.', [/* плитки: { title, text, ig, go } */]); }

// слайд с действием ученика: сначала проблема (в описании), потом рамки сеткой
function s2(s) {
  hd(s, 'Что выясняем на этом слайде', 'Какая проблема и что нужно сделать ученику: что нажимать или тащить.');
  var g = grid(s, [
    { h: 120, cells: [{ k: 'calc', tab: '1 · Пример', w: 2 }, { k: 'note', tab: '2 · Задание', role: 'warn' }] },
    { cells: [{ k: 'line', tab: '3 · Картинка' }] }
  ]);
  var log = logNote(s, 'warn', '2 · Задание', g.note); // заметка, которая только дописывается, в рамке сетки
  log.add('Что сделать.');
  return {};
}

function s9(s) { return review(s, S, [/* { q, opts, ok, why, title, learned, ig } */]); }

LESSON.state = S;
LESSON.steps = [
  { name: 'Обзор', build: s1 },
  { name: 'Действие', build: s2, done: pending('act') },
  { name: 'Итоги', build: s9, done: function () { return LESSON.fin; } }
];
export var lesson = lessonOf(LESSON);
