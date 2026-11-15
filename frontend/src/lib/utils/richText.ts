import { TooltipBlock } from '@/lib/utils/api';

const ALLOWED_TAGS = new Set([
    'P', 'DIV', 'BR', 'B', 'STRONG', 'I', 'EM', 'U', 'S', 'UL', 'OL', 'LI',
    'PRE', 'CODE', 'IMG', 'A', 'SPAN', 'BLOCKQUOTE', 'H3',
    'SUP', 'SUB', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TD', 'TH', 'CAPTION', 'MARK',
]);

const DROPPED_TAGS = new Set([
    'SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'LINK', 'META', 'SVG', 'MATH',
    'TEMPLATE', 'NOSCRIPT', 'FORM', 'INPUT', 'BUTTON', 'TEXTAREA', 'SELECT', 'VIDEO', 'AUDIO',
]);

const CELL_ALIGNS = ['cell-left', 'cell-right'];
export const CELL_FILLS = ['cell-fill-green', 'cell-fill-red', 'cell-fill-yellow', 'cell-fill-blue', 'cell-fill-dark'];

export type RichSegment = { kind: 'html'; html: string } | { kind: 'code'; code: string };

export function escapeHtml(text: string): string {
    return text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function cleanChildren(node: Node) {
    for (const child of Array.from(node.childNodes)) {
        if (child.nodeType === Node.COMMENT_NODE) {
            child.parentNode?.removeChild(child);
            continue;
        }
        if (child.nodeType !== Node.ELEMENT_NODE) continue;
        const element = child as HTMLElement;
        const tag = element.tagName.toUpperCase();
        if (DROPPED_TAGS.has(tag)) {
            element.remove();
            continue;
        }
        cleanChildren(element);
        if (!ALLOWED_TAGS.has(tag)) {
            element.replaceWith(...Array.from(element.childNodes));
            continue;
        }
        const width = tag === 'IMG' ? parseInt(element.style.width) : NaN;
        const src = element.getAttribute('src');
        const href = element.getAttribute('href');
        const columns = tag === 'DIV' && element.classList.contains('rich-columns');
        const span = tag === 'TD' || tag === 'TH'
            ? { colspan: element.getAttribute('colspan'), rowspan: element.getAttribute('rowspan') }
            : null;
        const align = span && [CELL_ALIGNS, CELL_FILLS].map((names) => names.find((name) => element.classList.contains(name))).filter(Boolean).join(' ');
        const tint = tag === 'SPAN' ? element.style.color : '';
        const size = tag === 'SPAN' ? /^\d+(\.\d+)?px$/.exec(element.style.fontSize)?.[0] : undefined;
        for (const attribute of Array.from(element.attributes)) element.removeAttribute(attribute.name);
        const look = [tint && `color:${tint}`, size && `font-size:${size}`].filter(Boolean).join(';');
        if (look) element.setAttribute('style', look);
        if (align) element.setAttribute('class', align);
        if (span?.colspan) element.setAttribute('colspan', span.colspan);
        if (span?.rowspan) element.setAttribute('rowspan', span.rowspan);
        if (columns) element.setAttribute('class', 'rich-columns');
        if (tag === 'IMG') {
            if (!src || !/^https?:\/\//i.test(src)) {
                element.remove();
                continue;
            }
            element.setAttribute('src', src);
            if (width > 0) element.setAttribute('style', `width:${Math.min(width, 2000)}px`);
        }
        if (tag === 'A' && href && /^(https?:|mailto:)/i.test(href)) {
            element.setAttribute('href', href);
            element.setAttribute('target', '_blank');
            element.setAttribute('rel', 'noreferrer');
        }
    }
}

function parse(html: string): HTMLElement | null {
    if (typeof window === 'undefined') return null;
    const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
    cleanChildren(doc.body);
    return doc.body;
}

export function sanitizeRichHtml(html: string): string {
    return parse(html)?.innerHTML ?? '';
}

export function preText(pre: Element): string {
    const clone = pre.cloneNode(true) as Element;
    clone.querySelectorAll('br').forEach((br) => br.replaceWith('\n'));
    clone.querySelectorAll('div, p').forEach((line) => line.before('\n'));
    return (clone.textContent ?? '').replace(/^\n/, '').replace(/\n$/, '');
}

export function splitRichHtml(html: string): RichSegment[] {
    const body = parse(html);
    if (!body) return [];
    const segments: RichSegment[] = [];
    let buffer = '';
    const flush = () => {
        if (buffer) segments.push({ kind: 'html', html: buffer });
        buffer = '';
    };
    const walk = (parent: Node) => {
        for (const child of Array.from(parent.childNodes)) {
            if (child.nodeType === Node.ELEMENT_NODE) {
                const element = child as Element;
                if (element.tagName === 'PRE') {
                    flush();
                    segments.push({ kind: 'code', code: preText(element) });
                } else if ((element.tagName === 'DIV' || element.tagName === 'P') && element.querySelector('pre')) {
                    walk(element);
                } else {
                    buffer += element.outerHTML;
                }
            } else if (child.nodeType === Node.TEXT_NODE) {
                buffer += escapeHtml(child.textContent ?? '');
            }
        }
    };
    walk(body);
    flush();
    return segments;
}

export function markdownTextToHtml(text: string): string {
    if (!text.trim()) return '';
    return text
        .split(/\n{2,}/)
        .map((paragraph) => `<p>${escapeHtml(paragraph).replace(/\n/g, '<br>')}</p>`)
        .join('');
}

export function isRichEmpty(html: string): boolean {
    if (/<img/i.test(html)) return false;
    return html.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim() === '';
}

export function isBlockBodyEmpty(block: TooltipBlock): boolean {
    if (block.format === 'board') return !block.board?.objects?.length;
    return block.format === 'html' ? isRichEmpty(block.body) : block.body.trim() === '';
}
