import { describe, expect, it } from 'vitest';
import { shapePoints, snapDirection, type Point } from '@/components/board/shapes';

const close = (a: Point, b: Point) => {
    expect(a[0]).toBeCloseTo(b[0], 6);
    expect(a[1]).toBeCloseTo(b[1], 6);
};

describe('snapDirection', () => {
    it('snaps a nearly flat stroke to horizontal, keeping its reach along the axis', () => {
        close(snapDirection([0, 0], [100, 15]), [100, 0]);
        close(snapDirection([0, 0], [-80, 10]), [-80, 0]);
    });

    it('snaps to vertical and to the diagonals', () => {
        close(snapDirection([0, 0], [8, -90]), [0, -90]);
        close(snapDirection([0, 0], [100, 90]), [95, 95]);
        close(snapDirection([10, 10], [-40, 60]), [-40, 60]);
    });
});

describe('shapePoints', () => {
    it('draws a rectangle from any corner and a square with shift', () => {
        expect(shapePoints('rect', [100, 100], [40, 60], false, 3)).toEqual([[40, 60], [100, 60], [100, 100], [40, 100], [40, 60]]);
        expect(shapePoints('rect', [0, 0], [100, 40], true, 3)).toEqual([[0, 0], [100, 0], [100, 100], [0, 100], [0, 0]]);
    });

    it('draws an ellipse inside the box and a circle with shift', () => {
        const ellipse = shapePoints('ellipse', [0, 0], [200, 100], false, 3);
        close(ellipse[0], [200, 50]);
        close(ellipse[18], [100, 100]);
        close(ellipse[ellipse.length - 1], ellipse[0]);
        const circle = shapePoints('ellipse', [0, 0], [200, 100], true, 3);
        for (const [x, y] of circle) expect(Math.hypot(x - 100, y - 100)).toBeCloseTo(100, 6);
    });

    it('puts the triangle apex at the top middle', () => {
        expect(shapePoints('triangle', [0, 0], [100, 80], false, 3)).toEqual([[50, 0], [100, 80], [0, 80], [50, 0]]);
    });

    it('gives an arrow two head wings that end at its tip', () => {
        const arrow = shapePoints('arrow', [0, 0], [100, 4], true, 3);
        close(arrow[1], [100, 0]);
        close(arrow[3], [100, 0]);
        expect(arrow[2][0]).toBeLessThan(100);
        expect(arrow[2][1]).toBeCloseTo(-arrow[4][1], 6);
    });
});
