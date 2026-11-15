import { escapeAttribute } from '@/lib/utils/richPage';
import { escapeHtml } from '@/lib/utils/richText';
import type { Rect, ShapeObj, VectorObj, VectorPath } from '@/lib/utils/slideBoard';

export const INK = '#141a2a';
export const DEFAULT_FAMILY = 'Arial, Helvetica, sans-serif';
export const BOARD_FONTS: Record<string, string> = {
    golos: "'Golos Text', Arial, sans-serif",
    display: "'Unbounded', Arial, sans-serif",
    mono: "'JetBrains Mono', ui-monospace, Consolas, monospace",
};
export const FONT_LABELS: [string, string][] = [['', 'Обычный'], ['golos', 'Golos'], ['display', 'Акцентный'], ['mono', 'Моно']];
export const SHAPE_FONT_PX = 16;
export const TITLE_FONT_PX = 13;
export const TITLE_HEIGHT = 24;
export const TITLE_LEFT = 16;
export const TITLE_PAD = 10;
export const LINE_HEIGHT = 1.25;
const TITLE_RADIUS = 8;
const MAX_PATH = 20000;

export const fontFamily = (font?: string): string => (font && Object.hasOwn(BOARD_FONTS, font) ? BOARD_FONTS[font] : DEFAULT_FAMILY);

export function safeColor(value: unknown, fallback: string): string {
    return typeof value === 'string' && /^[#\w(),.%\s-]{1,64}$/.test(value) ? value : fallback;
}

const finite = (value: unknown, fallback: number): number => (typeof value === 'number' && Number.isFinite(value) ? value : fallback);

export function validPathData(d: unknown): d is string {
    return typeof d === 'string' && d.length <= MAX_PATH && /^[MmLlHhVvCcSsQqTtAaZz0-9eE\s,.+-]*$/.test(d);
}

export function rotatedBox(o: { x: number; y: number; w: number; h: number; rotation?: number }): Rect {
    const turn = (finite(o.rotation, 0) * Math.PI) / 180;
    if (!turn) return { x: o.x, y: o.y, w: o.w, h: o.h };
    const cos = Math.abs(Math.cos(turn)), sin = Math.abs(Math.sin(turn));
    const w = o.w * cos + o.h * sin;
    const h = o.w * sin + o.h * cos;
    return { x: o.x + o.w / 2 - w / 2, y: o.y + o.h / 2 - h / 2, w, h };
}

export interface ShapeLook {
    fill: string; stroke: string; sw: number; radius: number; opacity: number; rotation: number;
    shadow: number; shadowColor: string;
    lines: string[]; textColor: string; family: string; fontSize: number; weight: number;
    title: string; titleFill: string; titleColor: string;
}

export function shapeLook(o: ShapeObj): ShapeLook {
    const stroke = safeColor(o.stroke, '');
    const sw = stroke ? Math.max(0, Math.min(40, finite(o.strokeWidth, 2))) : 0;
    const text = typeof o.text === 'string' ? o.text.slice(0, 2000) : '';
    return {
        fill: safeColor(o.fill, ''),
        stroke,
        sw,
        radius: Math.max(0, Math.min(finite(o.radius, 0), Math.min(o.w, o.h) / 2)),
        opacity: Math.max(0.05, Math.min(1, finite(o.opacity, 1))),
        rotation: finite(o.rotation, 0),
        shadow: Math.max(0, Math.min(60, finite(o.shadow, 0))),
        shadowColor: safeColor(o.shadowColor, INK),
        lines: text ? text.split('\n') : [],
        textColor: safeColor(o.textColor, INK),
        family: fontFamily(o.font),
        fontSize: Math.max(4, Math.min(300, finite(o.fontSize, SHAPE_FONT_PX))),
        weight: o.bold === false ? 500 : 700,
        title: typeof o.title === 'string' ? o.title.slice(0, 80).toUpperCase() : '',
        titleFill: safeColor(o.titleFill, INK),
        titleColor: safeColor(o.titleColor, '#ffffff'),
    };
}

type Segment = ['M' | 'L', number, number] | ['Q', number, number, number, number];

export function braceSegments(w: number, h: number, sw: number): Segment[] {
    const pad = sw / 2;
    const top = pad, tip = h - pad, mid = h / 2;
    const left = pad, right = w - pad, centre = w / 2;
    const r = Math.max(1, Math.min(mid - pad, (right - left) / 4));
    return [
        ['M', left, top],
        ['Q', left, mid, left + r, mid],
        ['L', centre - r, mid],
        ['Q', centre, mid, centre, tip],
        ['Q', centre, mid, centre + r, mid],
        ['L', right - r, mid],
        ['Q', right, mid, right, top],
    ];
}

const num = (value: number) => String(Math.round(value * 100) / 100);

function roundedPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
    const radius = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
}

function outline(ctx: CanvasRenderingContext2D, kind: ShapeObj['kind'], x: number, y: number, w: number, h: number, r: number) {
    if (w <= 0 || h <= 0) { ctx.beginPath(); return; }
    if (kind === 'ellipse') {
        ctx.beginPath();
        ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
        return;
    }
    roundedPath(ctx, x, y, w, h, r);
}

function enter(ctx: CanvasRenderingContext2D, o: { x: number; y: number; w: number; h: number }, rotation: number) {
    ctx.save();
    ctx.translate(o.x + o.w / 2, o.y + o.h / 2);
    if (rotation) ctx.rotate((rotation * Math.PI) / 180);
    ctx.translate(-o.w / 2, -o.h / 2);
}

export function drawShape(ctx: CanvasRenderingContext2D, o: ShapeObj) {
    const look = shapeLook(o);
    enter(ctx, o, look.rotation);
    ctx.globalAlpha *= look.opacity;
    if (o.kind === 'brace') {
        const sw = look.sw || 2;
        ctx.beginPath();
        for (const s of braceSegments(o.w, o.h, sw)) {
            if (s[0] === 'Q') ctx.quadraticCurveTo(s[1], s[2], s[3], s[4]);
            else if (s[0] === 'M') ctx.moveTo(s[1], s[2]);
            else ctx.lineTo(s[1], s[2]);
        }
        ctx.strokeStyle = look.stroke || INK;
        ctx.lineWidth = sw;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();
        ctx.restore();
        return;
    }
    if (look.shadow) {
        outline(ctx, o.kind, look.shadow, look.shadow, o.w, o.h, look.radius);
        ctx.fillStyle = look.shadowColor;
        ctx.fill();
    }
    if (look.fill) {
        outline(ctx, o.kind, 0, 0, o.w, o.h, look.radius);
        ctx.fillStyle = look.fill;
        ctx.fill();
    }
    if (look.sw) {
        outline(ctx, o.kind, look.sw / 2, look.sw / 2, o.w - look.sw, o.h - look.sw, look.radius - look.sw / 2);
        ctx.strokeStyle = look.stroke;
        ctx.lineWidth = look.sw;
        ctx.stroke();
    }
    if ('textRendering' in ctx) ctx.textRendering = 'optimizeSpeed';
    if (look.lines.length) {
        ctx.font = `${look.weight} ${look.fontSize}px ${look.family}`;
        ctx.fillStyle = look.textColor;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const step = look.fontSize * LINE_HEIGHT;
        const first = o.h / 2 - ((look.lines.length - 1) * step) / 2;
        look.lines.forEach((line, i) => ctx.fillText(line, o.w / 2, first + i * step));
    }
    if (look.title) {
        ctx.font = `700 ${TITLE_FONT_PX}px ${BOARD_FONTS.mono}`;
        const width = ctx.measureText(look.title).width + 2 * TITLE_PAD;
        const border = look.sw || 2;
        roundedPath(ctx, TITLE_LEFT, -TITLE_HEIGHT / 2, width, TITLE_HEIGHT, TITLE_RADIUS);
        ctx.fillStyle = look.titleFill;
        ctx.fill();
        roundedPath(ctx, TITLE_LEFT + border / 2, -TITLE_HEIGHT / 2 + border / 2, width - border, TITLE_HEIGHT - border, TITLE_RADIUS - border / 2);
        ctx.strokeStyle = look.stroke || INK;
        ctx.lineWidth = border;
        ctx.stroke();
        ctx.fillStyle = look.titleColor;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(look.title, TITLE_LEFT + width / 2, 0.5);
    }
    ctx.restore();
}

function frame(mark: string, o: { w: number; h: number }, left: string, top: string, k: number, rotation: number, opacity: number, inner: string): string {
    const turn = rotation ? `transform:rotate(${num(rotation)}deg);` : '';
    const fade = opacity < 1 ? `opacity:${num(opacity)};` : '';
    return `<div ${mark} style="position:absolute;left:${left}px;top:${top}px;width:${num(o.w)}px;height:${num(o.h)}px;transform:scale(${Math.round(k * 10000) / 10000});transform-origin:0 0">`
        + `<div style="position:absolute;left:0;top:0;width:100%;height:100%;${turn}${fade}">${inner}</div></div>`;
}

export function shapeHtml(o: ShapeObj, left: string, top: string, k: number): string {
    const look = shapeLook(o);
    let inner = '';
    if (o.kind === 'brace') {
        const sw = look.sw || 2;
        const d = braceSegments(o.w, o.h, sw)
            .map((s) => (s[0] === 'Q' ? `Q${num(s[1])} ${num(s[2])} ${num(s[3])} ${num(s[4])}` : `${s[0]}${num(s[1])} ${num(s[2])}`))
            .join('');
        inner = `<svg width="${num(o.w)}" height="${num(o.h)}" viewBox="0 0 ${num(o.w)} ${num(o.h)}" style="position:absolute;left:0;top:0;overflow:visible">`
            + `<path d="${d}" fill="none" stroke="${escapeAttribute(look.stroke || INK)}" stroke-width="${num(sw)}" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
        return frame('data-board-shape', o, left, top, k, look.rotation, look.opacity, inner);
    }
    const round = o.kind === 'ellipse' ? '50%' : `${num(look.radius)}px`;
    if (look.shadow) {
        inner += `<div style="position:absolute;left:${num(look.shadow)}px;top:${num(look.shadow)}px;width:100%;height:100%;border-radius:${round};background:${escapeAttribute(look.shadowColor)}"></div>`;
    }
    const border = look.sw ? `border:${num(look.sw)}px solid ${escapeAttribute(look.stroke)};` : '';
    const fill = look.fill ? `background:${escapeAttribute(look.fill)};` : '';
    const font = `font-family:${escapeAttribute(look.family)};font-size:${num(look.fontSize)}px;font-weight:${look.weight};line-height:${LINE_HEIGHT};font-variant-ligatures:none;color:${escapeAttribute(look.textColor)};`;
    inner += `<div style="position:absolute;left:0;top:0;width:100%;height:100%;box-sizing:border-box;border-radius:${round};${fill}${border}`
        + `display:flex;align-items:center;justify-content:center;text-align:center;white-space:pre;${font}">${escapeHtml(look.lines.join('\n'))}</div>`;
    if (look.title) {
        inner += `<div style="position:absolute;left:${TITLE_LEFT}px;top:${-TITLE_HEIGHT / 2}px;height:${TITLE_HEIGHT}px;box-sizing:border-box;padding:0 ${TITLE_PAD - (look.sw || 2)}px;`
            + `border-radius:${TITLE_RADIUS}px;background:${escapeAttribute(look.titleFill)};border:${num(look.sw || 2)}px solid ${escapeAttribute(look.stroke || INK)};`
            + `display:flex;align-items:center;white-space:nowrap;font-family:${escapeAttribute(BOARD_FONTS.mono)};font-size:${TITLE_FONT_PX}px;font-weight:700;line-height:1;font-variant-ligatures:none;color:${escapeAttribute(look.titleColor)}">${escapeHtml(look.title)}</div>`;
    }
    return frame('data-board-shape', o, left, top, k, look.rotation, look.opacity, inner);
}

const usablePaths = (o: VectorObj): VectorPath[] => (Array.isArray(o.paths) ? o.paths.slice(0, 400).filter((path) => path && validPathData(path.d)) : []);
const matrix = (m: unknown): number[] | null => (Array.isArray(m) && m.length === 6 && m.every((value) => typeof value === 'number' && Number.isFinite(value)) ? m : null);

const pathCache = new Map<string, Path2D>();

function cachedPath(d: string): Path2D {
    let path = pathCache.get(d);
    if (!path) {
        if (pathCache.size > 2000) pathCache.clear();
        path = new Path2D(d);
        pathCache.set(d, path);
    }
    return path;
}

export function drawVector(ctx: CanvasRenderingContext2D, o: VectorObj) {
    if (!(o.vw > 0) || !(o.vh > 0)) return;
    enter(ctx, o, finite(o.rotation, 0));
    ctx.scale(o.w / o.vw, o.h / o.vh);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const path of usablePaths(o)) {
        ctx.save();
        const m = matrix(path.m);
        if (m) ctx.transform(m[0], m[1], m[2], m[3], m[4], m[5]);
        const shape = cachedPath(path.d);
        const fill = safeColor(path.fill, '');
        const stroke = safeColor(path.stroke, '');
        if (fill) { ctx.fillStyle = fill; ctx.fill(shape); }
        if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = Math.max(0, finite(path.width, 1)); ctx.stroke(shape); }
        ctx.restore();
    }
    ctx.restore();
}

export function vectorHtml(o: VectorObj, left: string, top: string, k: number): string {
    if (!(o.vw > 0) || !(o.vh > 0)) return '';
    const paths = usablePaths(o).map((path) => {
        const m = matrix(path.m);
        const fill = safeColor(path.fill, '') || 'none';
        const stroke = safeColor(path.stroke, '');
        const line = stroke ? ` stroke="${escapeAttribute(stroke)}" stroke-width="${num(Math.max(0, finite(path.width, 1)))}" stroke-linecap="round" stroke-linejoin="round"` : '';
        return `<path d="${path.d}" fill="${escapeAttribute(fill)}"${line}${m ? ` transform="matrix(${m.map(num).join(' ')})"` : ''}/>`;
    }).join('');
    const svg = `<svg width="${num(o.w)}" height="${num(o.h)}" viewBox="0 0 ${num(o.vw)} ${num(o.vh)}" preserveAspectRatio="none" style="position:absolute;left:0;top:0;overflow:visible">${paths}</svg>`;
    return frame('data-board-vector', o, left, top, k, finite(o.rotation, 0), 1, svg);
}

function toPath(element: Element): string | null {
    const value = (name: string) => parseFloat(element.getAttribute(name) ?? '0') || 0;
    switch (element.tagName.toLowerCase()) {
        case 'path': return element.getAttribute('d');
        case 'line': return `M${value('x1')} ${value('y1')}L${value('x2')} ${value('y2')}`;
        case 'rect': {
            const x = value('x'), y = value('y'), w = value('width'), h = value('height');
            const r = Math.min(value('rx') || value('ry'), w / 2, h / 2);
            if (!r) return `M${x} ${y}h${w}v${h}h${-w}Z`;
            return `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}Z`;
        }
        case 'circle':
        case 'ellipse': {
            const cx = value('cx'), cy = value('cy');
            const rx = element.tagName.toLowerCase() === 'circle' ? value('r') : value('rx');
            const ry = element.tagName.toLowerCase() === 'circle' ? value('r') : value('ry');
            return `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0Z`;
        }
        case 'polyline':
        case 'polygon': {
            const points = (element.getAttribute('points') ?? '').trim().split(/[\s,]+/).map(Number).filter(Number.isFinite);
            if (points.length < 4) return null;
            let d = `M${points[0]} ${points[1]}`;
            for (let i = 2; i + 1 < points.length; i += 2) d += `L${points[i]} ${points[i + 1]}`;
            return element.tagName.toLowerCase() === 'polygon' ? `${d}Z` : d;
        }
        default: return null;
    }
}

function paint(value: string): string | undefined {
    if (!value || value === 'none' || value.startsWith('url')) return undefined;
    const rgb = /^rgb\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)\s*\)$/.exec(value);
    if (rgb) return `#${rgb.slice(1).map((part) => Number(part).toString(16).padStart(2, '0')).join('')}`;
    return safeColor(value, '') || undefined;
}

// Рисунок читает браузер: так наследование, классы и вложенные преобразования уже применены.
export function parseSvg(source: string): Pick<VectorObj, 'vw' | 'vh' | 'paths'> | null {
    const parsed = new DOMParser().parseFromString(source, 'image/svg+xml');
    const root = parsed.documentElement;
    if (!root || root.tagName.toLowerCase() !== 'svg' || parsed.querySelector('parsererror')) return null;
    root.querySelectorAll('script, foreignObject, image, use, style[type="text/javascript"]').forEach((node) => node.remove());
    const viewBox = (root.getAttribute('viewBox') ?? '').trim().split(/[\s,]+/).map(Number);
    const sized = viewBox.length === 4 && viewBox.every(Number.isFinite) && viewBox[2] > 0 && viewBox[3] > 0;
    const vx = sized ? viewBox[0] : 0, vy = sized ? viewBox[1] : 0;
    const vw = sized ? viewBox[2] : parseFloat(root.getAttribute('width') ?? '') || 100;
    const vh = sized ? viewBox[3] : parseFloat(root.getAttribute('height') ?? '') || 100;
    root.setAttribute('viewBox', `${vx} ${vy} ${vw} ${vh}`);
    root.setAttribute('width', String(vw));
    root.setAttribute('height', String(vh));
    root.removeAttribute('preserveAspectRatio');

    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:-20000px;top:0;visibility:hidden;';
    document.body.appendChild(host);
    try {
        const shadow = host.attachShadow({ mode: 'open' });
        const live = shadow.appendChild(document.importNode(root, true)) as unknown as SVGSVGElement;
        const paths: VectorPath[] = [];
        live.querySelectorAll('path, line, rect, circle, ellipse, polyline, polygon').forEach((node) => {
            if (paths.length >= 400 || node.closest('defs, clipPath, mask, symbol, pattern, marker')) return;
            const d = toPath(node);
            if (!validPathData(d) || !d) return;
            const style = getComputedStyle(node);
            if (style.display === 'none' || style.visibility === 'hidden') return;
            const open = ['line', 'polyline'].includes(node.tagName.toLowerCase());
            const fill = open ? undefined : paint(style.fill);
            const stroke = paint(style.stroke);
            if (!fill && !stroke) return;
            const ctm = (node as SVGGraphicsElement).getCTM?.();
            const m = ctm ? [ctm.a, ctm.b, ctm.c, ctm.d, ctm.e, ctm.f] : null;
            const plain = !m || (m[0] === 1 && m[1] === 0 && m[2] === 0 && m[3] === 1 && m[4] === 0 && m[5] === 0);
            paths.push({
                d,
                ...(fill ? { fill } : {}),
                ...(stroke ? { stroke, width: parseFloat(style.strokeWidth) || 1 } : {}),
                ...(plain || !m ? {} : { m: m.map((value) => Math.round(value * 10000) / 10000) }),
            });
        });
        return paths.length ? { vw, vh, paths } : null;
    } finally {
        host.remove();
    }
}
