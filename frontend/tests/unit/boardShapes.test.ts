// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { renderBoardHtml, drawBBox, type DrawObj, type ShapeObj } from '@/lib/utils/slideBoard';
import { braceSegments, rotatedBox, shapeLook, validPathData } from '@/lib/utils/boardShapes';
import { parseClip, recreateAt } from '@/lib/utils/boardClipboard';
import { BOARD_PRESETS, BOARD_ROLES, applyRole } from '@/lib/utils/boardPresets';
import { sanitizeRichHtml } from '@/lib/utils/richText';
import { highlightBlocks } from '@/lib/utils/codeHighlight';

const stage = { x: 0, y: 0, w: 360, h: 270 };
const card: ShapeObj = {
    id: 'c', type: 'shape', kind: 'rect', x: 10, y: 20, w: 100, h: 50,
    fill: '#fff', stroke: '#141a2a', strokeWidth: 2, radius: 8, shadow: 4, text: 'a<b', title: 'Задача',
};

describe('shapes in slide HTML', () => {
    it('draws a card with its shadow, text and title, scaled with the slide', () => {
        const html = renderBoardHtml({ objects: [card], stage });
        expect(html).toContain('left:20px;top:40px;width:100px;height:50px;transform:scale(2)');
        expect(html).toContain('left:4px;top:4px;width:100%;height:100%;border-radius:8px;background:#141a2a');
        expect(html).toContain('border:2px solid #141a2a');
        expect(html).toContain('>a&lt;b</div>');
        expect(html).toContain('>ЗАДАЧА</div>');
    });

    it('marks every piece so the stylesheet can switch off code ligatures', () => {
        const html = renderBoardHtml({ objects: [card, { id: 't', type: 'text', x: 0, y: 0, w: 50, h: 20, scale: 1, html: '<p>x &lt;= y</p>', font: 'mono' }], stage });
        expect(html).toContain('data-board-shape');
        expect(html).toContain('data-board-text');
        expect(html).toContain('x &lt;= y');
    });

    it('keeps the order of shapes, lines and text', () => {
        const objects: DrawObj[] = [
            card,
            { id: 'l', type: 'line', points: [[0, 0], [10, 10]], color: '#111', width: 2, dash: true },
            { id: 't', type: 'text', x: 0, y: 0, w: 50, h: 20, scale: 1, html: '<p>a</p>', font: 'display' },
        ];
        const html = renderBoardHtml({ objects, stage });
        expect(html.indexOf('data-board-shape')).toBeLessThan(html.indexOf('<svg'));
        expect(html.indexOf('<svg')).toBeLessThan(html.indexOf('data-board-text'));
        expect(html).toContain('stroke-dasharray');
        expect(html).toContain("font-family:'Unbounded'");
    });

    it('never lets a colour or a path break out of its attribute', () => {
        const html = renderBoardHtml({
            stage,
            objects: [
                { ...card, fill: 'red" onmouseover="x', stroke: 'url(javascript:1)' },
                { id: 'v', type: 'vector', x: 0, y: 0, w: 10, h: 10, vw: 10, vh: 10, paths: [{ d: 'M0 0"><script>', stroke: '#000' }, { d: 'M0 0L5 5', stroke: '#000', width: 2 }] },
            ],
        });
        expect(html).not.toContain('onmouseover');
        expect(html).not.toContain('javascript');
        expect(html).not.toContain('<script');
        expect(html).toContain('d="M0 0L5 5"');
    });

    it('measures a rotated shape by the box it really covers', () => {
        expect(rotatedBox({ x: 0, y: 0, w: 100, h: 20, rotation: 90 })).toMatchObject({ x: 40, y: -40 });
        const box = drawBBox({ ...card, rotation: 90 })!;
        expect(Math.round(box.w)).toBe(50);
        expect(Math.round(box.h)).toBe(100);
    });

    it('clamps what a shape may ask for', () => {
        const look = shapeLook({ ...card, radius: 500, opacity: 7, shadow: 900, strokeWidth: 999 });
        expect(look.radius).toBe(25);
        expect(look.opacity).toBe(1);
        expect(look.shadow).toBe(60);
        expect(look.sw).toBe(40);
    });

    it('draws a brace from one edge to the other with its tip in the middle', () => {
        const segments = braceSegments(100, 18, 2);
        expect(segments[0]).toEqual(['M', 1, 1]);
        expect(segments[3]).toEqual(['Q', 50, 9, 50, 17]);
        expect(segments[segments.length - 1].slice(-2)).toEqual([99, 1]);
    });

    it('accepts only path commands as path data', () => {
        expect(validPathData('M0 0L5 5q1-2 3 4Z')).toBe(true);
        expect(validPathData('M0 0"/><script>')).toBe(false);
        expect(validPathData(5)).toBe(false);
    });
});

describe('presets and roles', () => {
    it('builds every preset out of board objects the clipboard accepts', () => {
        for (const preset of BOARD_PRESETS) {
            const objects = preset.build().map((o, i) => ({ ...o, id: `p${i}` }));
            const clip = parseClip(JSON.stringify({ origin: 'preset', objects }));
            expect(clip?.objects, preset.key).toHaveLength(objects.length);
        }
    });

    it('recolours a panel by role without touching its size or text', () => {
        const next = applyRole(card, BOARD_ROLES[2]);
        expect(next).toMatchObject({ fill: '#e3f7ea', shadowColor: '#1eb861', titleFill: '#147b40', w: 100, text: 'a<b' });
    });
});

describe('clipboard with shapes and groups', () => {
    const pack = (objects: unknown[]) => JSON.stringify({ origin: 'lesson:1', objects });

    it('refuses a shape or a drawing with rubbish inside', () => {
        expect(parseClip(pack([{ ...card, kind: 'star' }]))).toBeNull();
        expect(parseClip(pack([{ ...card, text: 5 }]))).toBeNull();
        expect(parseClip(pack([{ id: 'v', type: 'vector', x: 0, y: 0, w: 1, h: 1, vw: 1, vh: 1, paths: [{ d: '<x>' }] }]))).toBeNull();
        expect(parseClip(pack([card]))?.objects).toHaveLength(1);
    });

    it('gives pasted groups new ids and keeps their members together', () => {
        const objects: DrawObj[] = [
            { ...card, id: 'a', group: 'g1' },
            { ...card, id: 'b', group: 'g1' },
            { ...card, id: 'c', group: 'g2' },
            { ...card, id: 'd' },
        ];
        const fresh = recreateAt(objects, 0, 0);
        expect(fresh[0].group).toBe(fresh[1].group);
        expect(fresh[0].group).not.toBe('g1');
        expect(fresh[2].group).not.toBe(fresh[0].group);
        expect(fresh[3].group).toBeUndefined();
    });
});

describe('marker and cell fills in rich text', () => {
    it('keeps a marker and a cell fill, drops other classes', () => {
        expect(sanitizeRichHtml('<p>a <mark class="x" style="color:red">b</mark></p>')).toBe('<p>a <mark>b</mark></p>');
        expect(sanitizeRichHtml('<table><tbody><tr><td class="cell-left cell-fill-green evil">1</td></tr></tbody></table>'))
            .toBe('<table><tbody><tr><td class="cell-left cell-fill-green">1</td></tr></tbody></table>');
    });

    it('keeps a marked code line highlighted after colouring the code', () => {
        const host = document.createElement('div');
        host.innerHTML = '<pre>x = 5\n<mark>y = x + 1</mark>\nprint(y)</pre>';
        highlightBlocks(host);
        const marks = host.querySelectorAll('.code-mark');
        expect(marks).toHaveLength(1);
        expect(marks[0].textContent).toBe('y = x + 1');
        expect(host.querySelector('pre')!.textContent).toBe('x = 5\ny = x + 1\nprint(y)');
    });
});
