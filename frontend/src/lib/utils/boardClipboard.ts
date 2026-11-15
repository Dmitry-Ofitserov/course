import { newId } from '@/lib/utils/newId';
import { sanitizeRichHtml } from '@/lib/utils/richText';
import { drawBBox, type DrawObj, type Rect } from '@/lib/utils/slideBoard';
import { validPathData } from '@/lib/utils/boardShapes';

export const BOARD_CLIP_TYPE = 'application/x-course-board';

export type BoardClip = { origin: string; objects: DrawObj[] };

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const isColor = (value: unknown) => typeof value === 'string' && value.length <= 64;

function sameSite(src: unknown): src is string {
    if (typeof src !== 'string') return false;
    try {
        const url = new URL(src, window.location.href);
        return url.origin === window.location.origin || url.origin === new URL(process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8000').origin;
    } catch {
        return false;
    }
}

const isLabel = (value: unknown) => value === undefined || (typeof value === 'string' && value.length <= 64);
const isOptionalNumber = (value: unknown) => value === undefined || isNumber(value);
const isOptionalColor = (value: unknown) => value === undefined || isColor(value);

function acceptableShape(o: Record<string, unknown>): boolean {
    return ['rect', 'ellipse', 'brace'].includes(o.kind as string)
        && ['fill', 'stroke', 'shadowColor', 'textColor', 'titleFill', 'titleColor'].every((key) => isOptionalColor(o[key]))
        && ['strokeWidth', 'radius', 'opacity', 'rotation', 'shadow', 'fontSize'].every((key) => isOptionalNumber(o[key]))
        && (o.text === undefined || (typeof o.text === 'string' && o.text.length <= 2000))
        && (o.title === undefined || (typeof o.title === 'string' && o.title.length <= 80))
        && isLabel(o.font) && (o.bold === undefined || typeof o.bold === 'boolean');
}

function acceptableVector(o: Record<string, unknown>): boolean {
    return isNumber(o.vw) && o.vw > 0 && isNumber(o.vh) && o.vh > 0 && isOptionalNumber(o.rotation)
        && Array.isArray(o.paths) && o.paths.length <= 400
        && o.paths.every((path) => path && validPathData(path.d) && isOptionalColor(path.stroke) && isOptionalColor(path.fill)
            && isOptionalNumber(path.width) && (path.m === undefined || (Array.isArray(path.m) && path.m.length === 6 && path.m.every(isNumber))));
}

function acceptable(o: Record<string, unknown>): boolean {
    if (!isLabel(o.group)) return false;
    if (o.type === 'line') {
        return isColor(o.color) && isNumber(o.width) && Array.isArray(o.points)
            && o.points.every((p) => Array.isArray(p) && p.length === 2 && p.every(isNumber));
    }
    const box = isNumber(o.x) && isNumber(o.y) && isNumber(o.w) && isNumber(o.h);
    if (o.type === 'image') return box && sameSite(o.src);
    if (o.type === 'text') return box && isNumber(o.scale) && o.scale > 0 && typeof o.html === 'string' && (o.color === undefined || isColor(o.color)) && isLabel(o.font);
    if (o.type === 'shape') return box && acceptableShape(o);
    if (o.type === 'vector') return box && acceptableVector(o);
    return false;
}

// Буфер обмена может заполнить любая страница, поэтому на доску из него попадает только проверенное.
export function parseClip(raw: string): BoardClip | null {
    try {
        const clip = JSON.parse(raw);
        if (typeof clip?.origin !== 'string' || !Array.isArray(clip.objects)) return null;
        const objects = (clip.objects as Record<string, unknown>[]).filter((o) => o && acceptable(o)) as unknown as DrawObj[];
        if (!objects.length) return null;
        return {
            origin: clip.origin,
            objects: objects.map((o) => (o.type === 'text' ? { ...o, html: sanitizeRichHtml(o.html) } : o)),
        };
    } catch {
        return null;
    }
}

export function clipText(objects: DrawObj[]): string {
    const template = document.createElement('template');
    return objects
        .filter((o) => o.type === 'text')
        .map((o) => {
            template.innerHTML = (o as { html: string }).html;
            return template.content.textContent ?? '';
        })
        .join('\n');
}

export function groupBox(objects: DrawObj[]): Rect | null {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const o of objects) {
        const b = drawBBox(o);
        if (!b) continue;
        x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y);
        x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h);
    }
    return x0 === Infinity ? null : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

export function recreateAt(objects: DrawObj[], cx: number, cy: number): DrawObj[] {
    const box = groupBox(objects);
    if (!box) return [];
    const dx = cx - (box.x + box.w / 2);
    const dy = cy - (box.y + box.h / 2);
    const groups = new Map<string, string>();
    const regroup = (group?: string) => {
        if (!group) return {};
        if (!groups.has(group)) groups.set(group, newId());
        return { group: groups.get(group) };
    };
    return objects.map((o) => (o.type === 'line'
        ? { ...o, id: newId(), ...regroup(o.group), points: o.points.map(([x, y]) => [x + dx, y + dy]) }
        : { ...o, id: newId(), ...regroup(o.group), x: o.x + dx, y: o.y + dy }));
}

export function dropInlineColors(root: ParentNode) {
    root.querySelectorAll<HTMLElement>('[style], font[color]').forEach((element) => {
        if (element.tagName === 'FONT') {
            element.replaceWith(...Array.from(element.childNodes));
            return;
        }
        element.style.color = '';
        if (element.getAttribute('style')?.trim()) return;
        element.removeAttribute('style');
        if (element.tagName === 'SPAN' && !element.attributes.length) element.replaceWith(...Array.from(element.childNodes));
    });
}

export function withoutInlineColors(html: string): string {
    if (!/color/i.test(html)) return html;
    const template = document.createElement('template');
    template.innerHTML = html;
    dropInlineColors(template.content);
    return template.innerHTML;
}

export function touchesRect(points: number[][], width: number, rect: { x0: number; y0: number; x1: number; y1: number }): boolean {
    const pad = width / 2;
    const left = rect.x0 - pad, right = rect.x1 + pad, top = rect.y0 - pad, bottom = rect.y1 + pad;
    const inside = ([x, y]: number[]) => x >= left && x <= right && y >= top && y <= bottom;
    if (points.length === 1) return inside(points[0]);
    for (let i = 1; i < points.length; i++) {
        const [ax, ay] = points[i - 1];
        const [bx, by] = points[i];
        const dx = bx - ax, dy = by - ay;
        let from = 0, to = 1;
        const clips: [number, number][] = [[-dx, ax - left], [dx, right - ax], [-dy, ay - top], [dy, bottom - ay]];
        let hit = true;
        for (const [p, q] of clips) {
            if (p === 0) {
                if (q < 0) { hit = false; break; }
                continue;
            }
            const t = q / p;
            if (p < 0) from = Math.max(from, t);
            else to = Math.min(to, t);
            if (from > to) { hit = false; break; }
        }
        if (hit) return true;
    }
    return false;
}
