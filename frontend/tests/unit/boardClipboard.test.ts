// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { dropInlineColors, parseClip, recreateAt, touchesRect, withoutInlineColors } from '@/lib/utils/boardClipboard';
import type { DrawObj } from '@/lib/utils/slideBoard';

const line: DrawObj = { id: 'l', type: 'line', points: [[0, 0], [100, 100]], color: '#111', width: 2 };

describe('touchesRect', () => {
    it('sees the stroke itself, not its bounding box', () => {
        const points = [[0, 0], [100, 100]];
        expect(touchesRect(points, 2, { x0: 60, y0: 5, x1: 90, y1: 30 })).toBe(false);
        expect(touchesRect(points, 2, { x0: 40, y0: 40, x1: 60, y1: 60 })).toBe(true);
        expect(touchesRect(points, 2, { x0: 45, y0: 0, x1: 55, y1: 100 })).toBe(true);
    });

    it('counts the width of the stroke', () => {
        expect(touchesRect([[0, 0], [100, 0]], 20, { x0: 40, y0: 8, x1: 60, y1: 30 })).toBe(true);
        expect(touchesRect([[0, 0], [100, 0]], 2, { x0: 40, y0: 8, x1: 60, y1: 30 })).toBe(false);
    });
});

describe('parseClip', () => {
    const pack = (objects: unknown[]) => JSON.stringify({ origin: 'lesson:1', objects });

    it('sanitizes pasted text and drops what is not a board object', () => {
        const clip = parseClip(pack([
            { id: 't', type: 'text', x: 0, y: 0, w: 10, h: 10, scale: 1, html: '<p onclick="x">a<script>b</script></p>' },
            { id: 'w', type: 'widget', kind: 'python' },
            { id: 'l', type: 'line', points: [['x', 1]], color: '#111', width: 2 },
        ]));
        expect(clip?.objects).toHaveLength(1);
        expect((clip!.objects[0] as { html: string }).html).toBe('<p>a</p>');
    });

    it('refuses an image from a foreign site and rubbish', () => {
        expect(parseClip(pack([{ id: 'i', type: 'image', src: 'https://evil.example/x.png', x: 0, y: 0, w: 1, h: 1 }]))).toBeNull();
        expect(parseClip('not json')).toBeNull();
    });
});

describe('recreateAt', () => {
    it('gives new ids and centres the group on the point', () => {
        const [copy] = recreateAt([line], 500, 500);
        expect(copy.id).not.toBe('l');
        expect((copy as { points: number[][] }).points).toEqual([[450, 450], [550, 550]]);
    });
});

describe('inline colours', () => {
    it('are dropped without touching other styling', () => {
        expect(withoutInlineColors('<p>a <span style="color: red">b</span> <span style="color: red; font-size: 24px">c</span></p>'))
            .toBe('<p>a b <span style="font-size: 24px;">c</span></p>');
    });

    it('leave a tree alone when there are none', () => {
        const root = document.createElement('div');
        root.innerHTML = '<p>a</p>';
        dropInlineColors(root);
        expect(root.innerHTML).toBe('<p>a</p>');
    });
});
