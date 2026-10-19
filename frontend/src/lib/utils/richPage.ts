import type { SlideBoard } from '@/lib/utils/slideBoard';

export type AnalyticalPage = string | { html: string; hidden?: boolean; board?: SlideBoard | null };

export function escapeAttribute(value: string): string {
    return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

export function pageHtml(page: AnalyticalPage, urlBase: string): string {
    if (typeof page === 'string') return `<img src="${escapeAttribute(`${urlBase}/${page}`)}" />`;
    return page && typeof page.html === 'string' ? page.html : '';
}

export function pagesHtml(pages: AnalyticalPage[] | undefined, urlBase: string): string[] {
    return (pages ?? []).map((page) => pageHtml(page, urlBase));
}

function decodeEntities(value: string): string {
    return value
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&amp;/g, '&');
}

export function soleImageSrc(html: string): string | null {
    if (html.trimStart().startsWith('<div data-board-slide')) return null;
    const images = html.match(/<img\b[^>]*>/gi) ?? [];
    if (images.length !== 1) return null;
    const text = html
        .replace(/<[^>]*>/g, '')
        .replace(/&nbsp;|&#160;| /g, '')
        .trim();
    if (text) return null;
    const src = images[0].match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    const value = src?.[1] ?? src?.[2];
    return value ? decodeEntities(value) : null;
}

const SKIPPABLE_TAGS = new Set(['BR']);

function isBlank(node: Node): boolean {
    if (node.nodeType === Node.TEXT_NODE) return !(node.textContent ?? '').replace(/ /g, ' ').trim();
    if (node.nodeType === Node.COMMENT_NODE) return true;
    if (node.nodeType !== Node.ELEMENT_NODE) return false;
    const element = node as Element;
    if (SKIPPABLE_TAGS.has(element.tagName)) return true;
    if (element.tagName === 'IMG') return false;
    return Array.from(element.childNodes).every(isBlank) && !element.querySelector('img, table, pre, hr');
}

function unitOf(image: HTMLImageElement, root: HTMLElement): Node {
    let unit: Node = image;
    let parent = image.parentElement;
    while (parent && parent !== root && (parent.tagName === 'P' || parent.tagName === 'DIV' || parent.tagName === 'SPAN')) {
        const others = Array.from(parent.childNodes).filter((child) => child !== unit);
        if (!others.every(isBlank)) break;
        unit = parent;
        parent = parent.parentElement;
    }
    return unit;
}

function followsDirectly(previous: Node, next: Node): boolean {
    let node = previous.nextSibling;
    while (node) {
        if (node === next) return true;
        if (!isBlank(node)) return false;
        node = node.nextSibling;
    }
    return false;
}

export const IMAGES_PER_ROW = 2;

export function pairImages(root: HTMLElement | null): void {
    if (!root) return;
    if (root.querySelector('[data-board-slide]')) {
        root.querySelectorAll<HTMLElement>('[data-board-text]').forEach((text) => pairImages(text));
        return;
    }
    const images = Array.from(root.querySelectorAll('img')).filter((image) => !image.closest('.rich-images'));
    const runs: { image: HTMLImageElement; unit: Node }[][] = [];
    for (const image of images) {
        const entry = { image, unit: unitOf(image, root) };
        const run = runs[runs.length - 1];
        const last = run?.[run.length - 1];
        if (last && last.unit.parentNode === entry.unit.parentNode && followsDirectly(last.unit, entry.unit)) run.push(entry);
        else runs.push([entry]);
    }
    for (const run of runs) {
        for (let start = 0; start < run.length; start += IMAGES_PER_ROW) {
            const row = run.slice(start, start + IMAGES_PER_ROW);
            const wrapper = document.createElement('div');
            wrapper.className = 'rich-images';
            const first = row[0].unit;
            first.parentNode?.insertBefore(wrapper, first);
            for (const { image, unit } of row) {
                let between = wrapper.nextSibling;
                while (between && between !== unit) {
                    const following = between.nextSibling;
                    if (isBlank(between)) between.parentNode?.removeChild(between);
                    between = following;
                }
                wrapper.appendChild(image);
                if (unit !== image) unit.parentNode?.removeChild(unit);
            }
        }
    }
}
