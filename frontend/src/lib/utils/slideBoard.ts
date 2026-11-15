import { escapeAttribute, pairImages, soleImageSrc } from '@/lib/utils/richPage';
import { renderMath } from '@/lib/utils/richMath';
import { newId } from '@/lib/utils/newId';
import { fontFamily, rotatedBox, shapeHtml, vectorHtml } from '@/lib/utils/boardShapes';

export type Rect = { x: number; y: number; w: number; h: number };

export type LineObj = { id: string; type: 'line'; points: number[][]; color: string; width: number; dash?: boolean; group?: string };
export type ImageObj = { id: string; type: 'image'; src: string; x: number; y: number; w: number; h: number; group?: string };
export type TextObj = { id: string; type: 'text'; x: number; y: number; w: number; h: number; scale: number; html: string; color?: string; font?: string; group?: string };
export type ShapeObj = {
    id: string; type: 'shape'; kind: 'rect' | 'ellipse' | 'brace'; x: number; y: number; w: number; h: number;
    fill?: string; stroke?: string; strokeWidth?: number; radius?: number; opacity?: number; rotation?: number;
    shadow?: number; shadowColor?: string;
    text?: string; textColor?: string; font?: string; fontSize?: number; bold?: boolean;
    title?: string; titleFill?: string; titleColor?: string;
    group?: string;
};
export type VectorPath = { d: string; stroke?: string; fill?: string; width?: number; m?: number[] };
export type VectorObj = {
    id: string; type: 'vector'; x: number; y: number; w: number; h: number; vw: number; vh: number;
    paths: VectorPath[]; rotation?: number; group?: string;
};
export type DrawObj = LineObj | ImageObj | TextObj | ShapeObj | VectorObj;

export interface SlideBoard {
    v: 1;
    objects: DrawObj[];
    stage: Rect;
    free: boolean;
}

export const SLIDE_PX = 720;
export const SLIDE_RATIO = 4 / 3;
export const TEXT_DEFAULT_WIDTH = 320;
export const TEXT_MIN_HEIGHT = 24;
const PAGE_PADDING = 24;
const BOARD_MARK = 'data-board-slide';

export function drawBBox(o: DrawObj): Rect | null {
    if (o.type === 'image') return { x: o.x, y: o.y, w: o.w, h: o.h };
    if (o.type === 'text') return { x: o.x, y: o.y, w: o.w, h: Math.max(o.h, TEXT_MIN_HEIGHT) };
    if (o.type === 'shape' || o.type === 'vector') return rotatedBox(o);
    if (o.points.length === 0) return null;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const [px, py] of o.points) {
        minX = Math.min(minX, px); minY = Math.min(minY, py);
        maxX = Math.max(maxX, px); maxY = Math.max(maxY, py);
    }
    const pad = o.width / 2;
    return { x: minX - pad, y: minY - pad, w: maxX - minX + 2 * pad, h: maxY - minY + 2 * pad };
}

const SMOOTH_FROM = 6;

export interface PathSink {
    move(x: number, y: number): void;
    line(x: number, y: number): void;
    quad(cx: number, cy: number, x: number, y: number): void;
}

export function tracePath(points: number[][], sink: PathSink) {
    if (!points.length) return;
    const [first, ...rest] = points;
    sink.move(first[0], first[1]);
    if (points.length < SMOOTH_FROM) {
        for (const [x, y] of rest.length ? rest : [first]) sink.line(x, y);
        return;
    }
    for (let i = 1; i < points.length - 1; i++) {
        const [cx, cy] = points[i];
        const [nx, ny] = points[i + 1];
        sink.quad(cx, cy, (cx + nx) / 2, (cy + ny) / 2);
    }
    const last = points[points.length - 1];
    sink.line(last[0], last[1]);
}

export function intersects(a: Rect, b: Rect): boolean {
    return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

// Порядок в массиве — порядок слоёв: последний объект лежит сверху.
export function moveBefore<T extends { id: string }>(objects: T[], ids: string[], before: string | null): T[] {
    const moved = new Set(ids);
    const picked = objects.filter((o) => moved.has(o.id));
    const rest = objects.filter((o) => !moved.has(o.id));
    const found = before == null ? -1 : rest.findIndex((o) => o.id === before);
    const at = found < 0 ? rest.length : found;
    return [...rest.slice(0, at), ...picked, ...rest.slice(at)];
}

export interface BoardLayers {
    layers: Exclude<DrawObj, TextObj>[][];
    htmlLayer: Record<string, number>;
}

export type BoardHtmlBox = Rect & { id: string; type: 'widget' };

// Текст и виджеты — HTML над холстом, поэтому рисунок поверх них требует отдельного холста. Новый заводится, только
// когда объект действительно ложится на видимый HTML ниже него; иначе на длинной доске холстов стало бы сотни.
export function layoutLayers(objects: (DrawObj | BoardHtmlBox)[], viewport: Rect): BoardLayers {
    const layers: BoardLayers['layers'] = [[]];
    const htmlLayer: Record<string, number> = {};
    let html: Rect[] = [];
    for (const o of objects) {
        if (o.type === 'text' || o.type === 'widget') {
            htmlLayer[o.id] = layers.length - 1;
            const box = o.type === 'widget' ? o : drawBBox(o);
            if (box && intersects(box, viewport)) html.push(box);
            continue;
        }
        if (html.length) {
            const box = drawBBox(o);
            if (box && html.some((below) => intersects(below, box))) {
                layers.push([]);
                html = [];
            }
        }
        layers[layers.length - 1].push(o);
    }
    return { layers, htmlLayer };
}

export function isBoardHtml(html: string): boolean {
    return html.trimStart().startsWith(`<div ${BOARD_MARK}`);
}

export function textIsEmpty(html: string): boolean {
    return !/<(img|table|pre|hr)\b/i.test(html) && !html.replace(/<[^>]*>/g, '').replace(/&nbsp;| /g, '').trim();
}

const n = (value: number) => String(Math.round(value * 100) / 100);

export function stageHeightPx(stage: Rect, width: number = SLIDE_PX): number {
    return Math.round((stage.h * width) / stage.w);
}

export function renderBoardHtml(board: Pick<SlideBoard, 'objects' | 'stage'>, width: number = SLIDE_PX): string {
    const { stage } = board;
    const k = width / stage.w;
    const height = stageHeightPx(stage, width);
    const px = (x: number) => n((x - stage.x) * k);
    const py = (y: number) => n((y - stage.y) * k);
    const shown = board.objects.filter((o) => {
        const box = drawBBox(o);
        return box && intersects(box, stage);
    });

    const parts: string[] = [];
    let lines: string[] = [];
    const flushLines = () => {
        if (!lines.length) return;
        parts.push(
            `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" style="position:absolute;left:0;top:0;pointer-events:none">${lines.join('')}</svg>`,
        );
        lines = [];
    };

    for (const o of shown) {
        if (o.type === 'line') {
            let d = '';
            tracePath(o.points, {
                move: (x, y) => { d += `M${px(x)} ${py(y)}`; },
                line: (x, y) => { d += `L${px(x)} ${py(y)}`; },
                quad: (cx, cy, x, y) => { d += `Q${px(cx)} ${py(cy)} ${px(x)} ${py(y)}`; },
            });
            const dash = o.dash ? ` stroke-dasharray="${n(o.width * k * 2)} ${n(o.width * k * 2.5)}"` : '';
            lines.push(`<path d="${d}" fill="none" stroke="${escapeAttribute(o.color)}" stroke-width="${n(o.width * k)}" stroke-linecap="round" stroke-linejoin="round"${dash}/>`);
        } else if (o.type === 'image') {
            flushLines();
            parts.push(
                `<img src="${escapeAttribute(o.src)}" style="position:absolute;left:${px(o.x)}px;top:${py(o.y)}px;width:${n(o.w * k)}px;height:${n(o.h * k)}px;max-width:none" />`,
            );
        } else if (o.type === 'shape') {
            flushLines();
            parts.push(shapeHtml(o, px(o.x), py(o.y), k));
        } else if (o.type === 'vector') {
            flushLines();
            parts.push(vectorHtml(o, px(o.x), py(o.y), k));
        } else if (!textIsEmpty(o.html)) {
            flushLines();
            const color = (o.color ? `color:${escapeAttribute(o.color)};` : '') + (o.font ? `font-family:${fontFamily(o.font)};font-variant-ligatures:none;` : '');
            parts.push(
                `<div data-board-text class="rich-page" style="position:absolute;left:${px(o.x)}px;top:${py(o.y)}px;width:${n(o.w / o.scale)}px;transform:scale(${Math.round(o.scale * k * 10000) / 10000});transform-origin:0 0;${color}">${o.html}</div>`,
            );
        }
    }
    flushLines();
    return `<div ${BOARD_MARK} style="position:relative;width:${width}px;height:${height}px;overflow:hidden;background:#fff">${parts.join('')}</div>`;
}

export const TOOLTIP_BOARD_PX = 444;

export function blankTooltipBoard(): SlideBoard {
    return { v: 1, objects: [], stage: { x: 0, y: 0, w: TOOLTIP_BOARD_PX, h: 240 }, free: true };
}

export function blankBoard(): SlideBoard {
    return { v: 1, objects: [], stage: { x: 0, y: 0, w: SLIDE_PX, h: SLIDE_PX / SLIDE_RATIO }, free: false };
}

export function isSlideRatio(stage: Rect): boolean {
    return Math.abs(stage.w / stage.h - SLIDE_RATIO) < 0.01;
}

function loadImage(src: string): Promise<{ w: number; h: number }> {
    return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => resolve({ w: img.naturalWidth || SLIDE_PX, h: img.naturalHeight || SLIDE_PX / SLIDE_RATIO });
        img.onerror = () => resolve({ w: SLIDE_PX, h: SLIDE_PX / SLIDE_RATIO });
        img.src = src;
    });
}

export async function imageBoard(src: string): Promise<SlideBoard> {
    const natural = await loadImage(src);
    const fit = Math.min(1, SLIDE_PX / natural.w, (SLIDE_PX / SLIDE_RATIO) / natural.h);
    const image: ImageObj = { id: newId(), type: 'image', src, x: 0, y: 0, w: natural.w * fit, h: natural.h * fit };
    const stage = { x: 0, y: 0, w: image.w, h: image.h };
    return { v: 1, objects: [image], stage, free: !isSlideRatio(stage) };
}

async function measureHtml(html: string, width: number): Promise<number> {
    const host = document.createElement('div');
    host.className = 'kege-content rich-page';
    host.style.cssText = `position:fixed;left:-20000px;top:0;width:${width}px;`;
    host.innerHTML = html;
    document.body.appendChild(host);
    try {
        pairImages(host);
        await renderMath(host);
        await Promise.all(Array.from(host.querySelectorAll('img')).map((img) => (img.complete
            ? Promise.resolve()
            : new Promise<void>((resolve) => {
                img.addEventListener('load', () => resolve(), { once: true });
                img.addEventListener('error', () => resolve(), { once: true });
                setTimeout(resolve, 5000);
            }))));
        return host.offsetHeight;
    } finally {
        host.remove();
    }
}

export async function boardFromPage(html: string, board?: SlideBoard | null): Promise<SlideBoard> {
    if (board && Array.isArray(board.objects) && board.stage) return { ...board, v: 1 };
    if (!html.trim() || isBoardHtml(html)) return blankBoard();
    const sole = soleImageSrc(html);
    if (sole) return imageBoard(sole);
    const width = SLIDE_PX - 2 * PAGE_PADDING;
    const height = await measureHtml(html, width);
    const text: TextObj = { id: newId(), type: 'text', x: PAGE_PADDING, y: PAGE_PADDING, w: width, h: height, scale: 1, html };
    const stageHeight = Math.max(SLIDE_PX / SLIDE_RATIO, height + 2 * PAGE_PADDING);
    const stage = { x: 0, y: 0, w: SLIDE_PX, h: stageHeight };
    return { v: 1, objects: [text], stage, free: !isSlideRatio(stage) };
}
