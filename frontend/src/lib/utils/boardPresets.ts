import { INK } from '@/lib/utils/boardShapes';
import type { DrawObj, ShapeObj, TextObj, VectorObj } from '@/lib/utils/slideBoard';

export type BoardRole = { key: string; title: string; fill: string; shadow: string; chip: string; chipText: string };

export const BOARD_ROLES: BoardRole[] = [
    { key: 'plain', title: 'Нейтральный', fill: '#ffffff', shadow: INK, chip: INK, chipText: '#ffffff' },
    { key: 'bad', title: 'Задача', fill: '#ffe6eb', shadow: '#ee2b54', chip: '#e11d48', chipText: '#ffffff' },
    { key: 'good', title: 'Решение', fill: '#e3f7ea', shadow: '#1eb861', chip: '#147b40', chipText: '#ffffff' },
    { key: 'key', title: 'Правило', fill: '#e4ebfd', shadow: '#2f5bd3', chip: '#2f5bd3', chipText: '#ffffff' },
    { key: 'warn', title: 'Важно', fill: '#fff3c9', shadow: '#e0a800', chip: '#f5bf03', chipText: INK },
];

export function applyRole(shape: ShapeObj, role: BoardRole): ShapeObj {
    return { ...shape, fill: role.fill, shadowColor: role.shadow, titleFill: role.chip, titleColor: role.chipText };
}

const shape = (fields: Omit<ShapeObj, 'id' | 'type' | 'x' | 'y'> & { x?: number; y?: number }): ShapeObj => ({ id: '', type: 'shape', x: 0, y: 0, ...fields });
const text = (w: number, h: number, html: string): TextObj => ({ id: '', type: 'text', x: 0, y: 0, w, h, scale: 1, html });

const mark = (label: string, fill: string, color = '#ffffff'): ShapeObj => shape({
    kind: 'ellipse', w: 30, h: 30, fill, stroke: INK, strokeWidth: 2, text: label, textColor: color, fontSize: 16,
});

export const KETTLE: VectorObj = {
    id: '', type: 'vector', x: 0, y: 0, w: 80, h: 80, vw: 100, vh: 100,
    paths: [
        { d: 'M30 30L24 88H76L70 30Z', fill: '#ffffff', stroke: INK, width: 5 },
        { d: 'M34 30Q50 16 66 30', stroke: INK, width: 5 },
        { d: 'M46 15a4 4 0 1 0 8 0a4 4 0 1 0 -8 0Z', fill: '#ffffff', stroke: INK, width: 5 },
        { d: 'M71 38C97 38 97 76 75 78', stroke: INK, width: 5 },
        { d: 'M29 46L11 34L14 29L30 37', fill: '#ffffff', stroke: INK, width: 5 },
        { d: 'M33 58q6-6 12 0t12 0t11 0M32 70q6-6 12 0t12 0t12 0', stroke: '#2f5bd3', width: 5 },
    ],
};

const TABLE = `<table><tbody>${`<tr>${'<td>&nbsp;</td>'.repeat(3)}</tr>`.repeat(3)}</tbody></table>`;

export type BoardPreset = { key: string; title: string; hint: string; build: () => DrawObj[] };

export const BOARD_PRESETS: BoardPreset[] = [
    {
        key: 'card', title: 'Карточка', hint: 'Прямоугольник с тенью',
        build: () => [shape({ kind: 'rect', w: 180, h: 90, fill: '#ffffff', stroke: INK, strokeWidth: 2, radius: 12, shadow: 4, shadowColor: INK })],
    },
    {
        key: 'panel', title: 'Панель с заголовком', hint: 'Карточка с подписью на верхнем крае; цвет меняют роли',
        build: () => [applyRole(shape({ kind: 'rect', w: 300, h: 140, stroke: INK, strokeWidth: 2, radius: 16, shadow: 6, title: 'Задача' }), BOARD_ROLES[1])],
    },
    {
        key: 'cell', title: 'Ячейка', hint: 'Маленькая карточка с цифрой внутри',
        build: () => [shape({ kind: 'rect', w: 40, h: 44, fill: '#ffffff', stroke: INK, strokeWidth: 2, radius: 10, shadow: 3, shadowColor: INK, text: '5', font: 'mono', fontSize: 22 })],
    },
    {
        key: 'label', title: 'Подпись', hint: 'Тёмная плашка с текстом',
        build: () => [shape({ kind: 'rect', w: 110, h: 24, fill: INK, stroke: INK, strokeWidth: 2, radius: 8, text: 'ПОДПИСЬ', textColor: '#ffffff', font: 'mono', fontSize: 13 })],
    },
    {
        key: 'marker', title: 'Маркер', hint: 'Полупрозрачная жёлтая полоса: кладётся на текст',
        build: () => [shape({ kind: 'rect', w: 120, h: 26, fill: '#f5bf03', radius: 5, opacity: 0.45 })],
    },
    {
        key: 'ring', title: 'Обводка', hint: 'Красный овал вокруг фрагмента',
        build: () => [shape({ kind: 'ellipse', w: 110, h: 44, stroke: '#e11d48', strokeWidth: 2.5 })],
    },
    {
        key: 'brace', title: 'Фигурная скобка', hint: 'Поворот задаёт сторону, в которую она смотрит',
        build: () => [shape({ kind: 'brace', w: 140, h: 18, stroke: '#2f5bd3', strokeWidth: 3 })],
    },
    { key: 'ok', title: 'Метка «верно»', hint: 'Зелёная галочка', build: () => [mark('✓', '#1eb861')] },
    { key: 'no', title: 'Метка «неверно»', hint: 'Красный крестик', build: () => [mark('✗', '#e11d48')] },
    { key: 'ask', title: 'Метка «вопрос»', hint: 'Жёлтый вопрос', build: () => [mark('?', '#f5bf03', INK)] },
    { key: 'note', title: 'Метка «внимание»', hint: 'Синий восклицательный знак', build: () => [mark('!', '#2f5bd3')] },
    { key: 'table', title: 'Таблица', hint: 'Текст с таблицей 3×3; ячейки закрашиваются в редакторе текста', build: () => [text(160, 90, TABLE)] },
    { key: 'code', title: 'Код', hint: 'Блок кода с подсветкой Python; строку выделяет «Маркер» в редакторе текста', build: () => [text(260, 60, '<pre>print(x)</pre>')] },
    { key: 'kettle', title: 'Рисунок: чайник', hint: 'Пример векторного рисунка', build: () => [{ ...KETTLE, paths: KETTLE.paths.map((path) => ({ ...path })) }] },
];
