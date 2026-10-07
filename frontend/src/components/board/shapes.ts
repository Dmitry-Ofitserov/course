export type ShapeKind = 'line' | 'arrow' | 'rect' | 'ellipse' | 'triangle';
export type Point = [number, number];

const ELLIPSE_SEGMENTS = 72;
const ARROW_ANGLE = Math.PI / 7;

export function snapDirection(start: Point, end: Point): Point {
    const [sx, sy] = start;
    const dx = end[0] - sx;
    const dy = end[1] - sy;
    if (dx === 0 && dy === 0) return [sx, sy];
    const step = Math.PI / 4;
    const angle = Math.round(Math.atan2(dy, dx) / step) * step;
    const ux = Math.round(Math.cos(angle) * 1e9) / 1e9;
    const uy = Math.round(Math.sin(angle) * 1e9) / 1e9;
    const length = Math.max(0, dx * ux + dy * uy);
    return [sx + ux * length, sy + uy * length];
}

function squareCorner(start: Point, end: Point): Point {
    const dx = end[0] - start[0];
    const dy = end[1] - start[1];
    const side = Math.max(Math.abs(dx), Math.abs(dy));
    return [start[0] + (dx < 0 ? -side : side), start[1] + (dy < 0 ? -side : side)];
}

export function shapePoints(kind: ShapeKind, start: Point, current: Point, constrain: boolean, width: number): Point[] {
    if (kind === 'line' || kind === 'arrow') {
        const end = constrain ? snapDirection(start, current) : current;
        if (kind === 'line') return [start, end];
        const length = Math.hypot(end[0] - start[0], end[1] - start[1]);
        if (length === 0) return [start, end];
        const head = Math.min(length * 0.4, Math.max(12, width * 4));
        const back = Math.atan2(start[1] - end[1], start[0] - end[0]);
        const wing = (turn: number): Point => [
            end[0] + head * Math.cos(back + turn),
            end[1] + head * Math.sin(back + turn),
        ];
        return [start, end, wing(ARROW_ANGLE), end, wing(-ARROW_ANGLE)];
    }

    const corner = constrain ? squareCorner(start, current) : current;
    const x0 = Math.min(start[0], corner[0]);
    const y0 = Math.min(start[1], corner[1]);
    const x1 = Math.max(start[0], corner[0]);
    const y1 = Math.max(start[1], corner[1]);

    if (kind === 'rect') return [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]];
    if (kind === 'triangle') {
        const apex: Point = [(x0 + x1) / 2, y0];
        return [apex, [x1, y1], [x0, y1], apex];
    }
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    const rx = (x1 - x0) / 2;
    const ry = (y1 - y0) / 2;
    return Array.from({ length: ELLIPSE_SEGMENTS + 1 }, (_, i): Point => {
        const t = (i / ELLIPSE_SEGMENTS) * Math.PI * 2;
        return [cx + rx * Math.cos(t), cy + ry * Math.sin(t)];
    });
}
