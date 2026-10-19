import { describe, expect, it } from 'vitest';
import { isBoardHtml, renderBoardHtml, type DrawObj } from '@/lib/utils/slideBoard';

const stage = { x: 100, y: 100, w: 360, h: 270 };

describe('renderBoardHtml', () => {
    it('keeps only what touches the frame and maps it onto a 720 px slide', () => {
        const objects: DrawObj[] = [
            { id: 't', type: 'text', x: 110, y: 120, w: 100, h: 20, scale: 1, html: '<p>a</p>' },
            { id: 'i', type: 'image', src: 'http://x/in.png', x: 100, y: 100, w: 180, h: 90 },
            { id: 'o', type: 'image', src: 'http://x/out.png', x: 900, y: 100, w: 50, h: 50 },
            { id: 'l', type: 'line', points: [[100, 100], [460, 370]], color: '#111', width: 2 },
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
