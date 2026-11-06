import { describe, expect, it } from 'vitest';
import { isBoardHtml, layoutLayers, moveBefore, renderBoardHtml, type DrawObj } from '@/lib/utils/slideBoard';

const stage = { x: 100, y: 100, w: 360, h: 270 };

describe('renderBoardHtml', () => {
    it('keeps only what touches the frame and maps it onto a 720 px slide', () => {
        const objects: DrawObj[] = [
            { id: 'i', type: 'image', src: 'http://x/in.png', x: 100, y: 100, w: 180, h: 90 },
            { id: 'o', type: 'image', src: 'http://x/out.png', x: 900, y: 100, w: 50, h: 50 },
            { id: 'l', type: 'line', points: [[100, 100], [460, 370]], color: '#111', width: 2 },
            { id: 't', type: 'text', x: 110, y: 120, w: 100, h: 20, scale: 1, html: '<p>a</p>' },
        ];
        const html = renderBoardHtml({ objects, stage });
        expect(isBoardHtml(html)).toBe(true);
        expect(html).toContain('height:540px');
        expect(html).toContain('in.png');
        expect(html).not.toContain('out.png');
        expect(html).toContain('left:0px;top:0px;width:360px;height:180px');
        expect(html).toContain('M0 0L720 540');
        expect(html).toContain('stroke-width="4"');
        expect(html.indexOf('data-board-text')).toBeGreaterThan(html.indexOf('<svg'));
        expect(html).toContain('left:20px;top:40px;width:100px;transform:scale(2)');
    });

    it('gives a custom frame its own proportions and skips empty text', () => {
        const html = renderBoardHtml({
            stage: { x: 0, y: 0, w: 300, h: 300 },
            objects: [{ id: 't', type: 'text', x: 0, y: 0, w: 50, h: 20, scale: 1, html: '<br>' }],
        });
        expect(html).toContain('height:720px');
        expect(html).not.toContain('data-board-text');
    });
});

const line = (id: string, x: number): DrawObj => ({ id, type: 'line', points: [[x, 0], [x + 10, 10]], color: '#111', width: 2 });
const text = (id: string, x: number): DrawObj => ({ id, type: 'text', x, y: 0, w: 50, h: 20, scale: 1, html: '<p>a</p>' });

describe('board layers', () => {
    it('renders objects into slide HTML in their layer order', () => {
        const html = renderBoardHtml({ stage, objects: [
            { id: 't', type: 'text', x: 110, y: 120, w: 100, h: 20, scale: 1, html: '<p>a</p>' },
            { id: 'l', type: 'line', points: [[100, 100], [460, 370]], color: '#111', width: 2 },
        ] });
        expect(html.indexOf('<svg')).toBeGreaterThan(html.indexOf('data-board-text'));
    });

    it('moves objects before an anchor, or to the top without one, keeping their own order', () => {
        const ids = (list: { id: string }[]) => list.map((o) => o.id).join('');
        const list = ['a', 'b', 'c', 'd'].map((id) => ({ id }));
        expect(ids(moveBefore(list, ['a', 'c'], null))).toBe('bdac');
        expect(ids(moveBefore(list, ['c', 'd'], 'a'))).toBe('cdab');
        expect(ids(moveBefore(list, ['a'], 'gone'))).toBe('bcda');
    });

    const viewport = { x: 0, y: 0, w: 1000, h: 1000 };

    it('adds a canvas only for a drawing that really lies on a text below it', () => {
        const apart = layoutLayers([text('t', 0), line('far', 500)], viewport);
        expect(apart.layers).toHaveLength(1);
        const over = layoutLayers([line('under', 500), text('t', 0), line('over', 5), text('u', 400)], viewport);
        expect(over.layers.map((layer) => layer.map((o) => o.id))).toEqual([['under'], ['over']]);
        expect(over.htmlLayer).toEqual({ t: 0, u: 1 });
    });

    it('treats a widget like a text: ink added after it goes on a canvas above it, earlier ink stays under it', () => {
        const widget = { id: 'w', type: 'widget' as const, x: 0, y: 0, w: 100, h: 100 };
        const { layers, htmlLayer } = layoutLayers([line('under', 5), widget, line('over', 5), line('far', 500)], viewport);
        expect(layers.map((layer) => layer.map((o) => o.id))).toEqual([['under'], ['over', 'far']]);
        expect(htmlLayer).toEqual({ w: 0 });
    });

    it('ignores a text outside the view', () => {
        const hidden = layoutLayers([text('t', 5000), line('over', 5005)], viewport);
        expect(hidden.layers).toHaveLength(1);
    });
});
