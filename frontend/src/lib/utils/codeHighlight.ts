import { pythonLanguage } from '@codemirror/lang-python';
import { highlightTree, tagHighlighter, tags } from '@lezer/highlight';
import { preText } from '@/lib/utils/richText';

// Те же группы, что у defaultHighlightStyle в редакторах кода; цвета — .code-* в globals.css.
const highlighter = tagHighlighter([
    { tag: tags.meta, class: 'code-meta' },
    { tag: tags.keyword, class: 'code-keyword' },
    { tag: [tags.controlKeyword, tags.moduleKeyword], class: 'code-control' },
    { tag: [tags.variableName, tags.propertyName], class: 'code-variable' },
    { tag: [tags.function(tags.variableName), tags.function(tags.propertyName)], class: 'code-call' },
    { tag: [tags.atom, tags.bool, tags.labelName], class: 'code-atom' },
    { tag: tags.literal, class: 'code-literal' },
    { tag: tags.string, class: 'code-string' },
    { tag: [tags.regexp, tags.escape, tags.special(tags.string)], class: 'code-escape' },
    { tag: tags.definition(tags.variableName), class: 'code-definition' },
    { tag: tags.local(tags.variableName), class: 'code-local' },
    { tag: [tags.typeName, tags.namespace], class: 'code-type' },
    { tag: tags.className, class: 'code-class' },
    { tag: [tags.special(tags.variableName), tags.macroName], class: 'code-special' },
    { tag: tags.definition(tags.propertyName), class: 'code-property' },
    { tag: tags.comment, class: 'code-comment' },
    { tag: tags.invalid, class: 'code-invalid' },
]);

export const CODE_CLASSES = [
    'code-meta', 'code-keyword', 'code-atom', 'code-literal', 'code-string', 'code-escape', 'code-definition',
    'code-local', 'code-type', 'code-class', 'code-special', 'code-property', 'code-comment', 'code-invalid',
    'code-control', 'code-variable', 'code-call',
];

export type CodeToken = { from: number; to: number; name: string };

export function codeTokens(code: string): CodeToken[] {
    const tokens: CodeToken[] = [];
    highlightTree(pythonLanguage.parser.parse(code), highlighter, (from, to, classes) => {
        tokens.push({ from, to, name: classes.split(' ')[0] });
    });
    return tokens;
}

const ownColors = (pre: Element) => pre.querySelector('[style], font, img') !== null;

function markedLines(pre: Element): Set<number> {
    const lines = new Set<number>();
    if (!pre.querySelector('mark')) return lines;
    const { pieces, code } = editorPieces(pre);
    const shift = code.startsWith('\n') ? 1 : 0;
    for (const { node, start } of pieces) {
        if (!node.parentElement?.closest('mark')) continue;
        const first = code.slice(0, start).split('\n').length - 1 - shift;
        const span = (node.nodeValue ?? '').replace(/\n$/, '').split('\n').length;
        for (let i = 0; i < span; i++) lines.add(first + i);
    }
    return lines;
}

function wrapMarkedLines(parts: Node[], marked: Set<number>): Node[] {
    const lines: Node[][] = [[]];
    for (const part of parts) {
        const chunks = (part.textContent ?? '').split('\n');
        chunks.forEach((chunk, i) => {
            if (i > 0) lines.push([]);
            if (!chunk) return;
            const piece = part.cloneNode(false);
            piece.textContent = chunk;
            lines[lines.length - 1].push(piece);
        });
    }
    return lines.flatMap((line, i) => {
        const tail = i < lines.length - 1 ? [document.createTextNode('\n')] : [];
        if (!marked.has(i)) return [...line, ...tail];
        const wrap = document.createElement('span');
        wrap.className = 'code-mark';
        wrap.append(...(line.length ? line : [document.createTextNode('\u200b')]));
        return [wrap, ...tail];
    });
}

export function highlightBlocks(container: HTMLElement) {
    container.querySelectorAll('pre').forEach((pre) => {
        if (ownColors(pre)) return;
        const marked = markedLines(pre);
        const code = preText(pre);
        const parts: Node[] = [];
        let at = 0;
        for (const { from, to, name } of codeTokens(code)) {
            if (from > at) parts.push(document.createTextNode(code.slice(at, from)));
            const span = document.createElement('span');
            span.className = name;
            span.textContent = code.slice(from, to);
            parts.push(span);
            at = to;
        }
        if (at < code.length) parts.push(document.createTextNode(code.slice(at)));
        pre.replaceChildren(...(marked.size ? wrapMarkedLines(parts, marked) : parts));
    });
}

function editorPieces(pre: Element): { pieces: { node: Text; start: number }[]; code: string } {
    const pieces: { node: Text; start: number }[] = [];
    let code = '';
    const walk = (parent: Node) => {
        parent.childNodes.forEach((child) => {
            if (child.nodeType === Node.TEXT_NODE) {
                pieces.push({ node: child as Text, start: code.length });
                code += child.nodeValue ?? '';
            } else if (child.nodeName === 'BR') {
                code += '\n';
            } else {
                if ((child.nodeName === 'DIV' || child.nodeName === 'P') && code) code += '\n';
                walk(child);
            }
        });
    };
    walk(pre);
    return { pieces, code };
}

// Правка идёт в contentEditable: подсветка через CSS Highlight API не трогает DOM, а значит ни каретку, ни отмену.
export function paintEditor(editor: HTMLElement) {
    if (typeof Highlight === 'undefined' || !CSS.highlights) return;
    const groups = new Map<string, Range[]>();
    editor.querySelectorAll('pre').forEach((pre) => {
        if (ownColors(pre)) return;
        const { pieces, code } = editorPieces(pre);
        for (const { from, to, name } of codeTokens(code)) {
            for (const { node, start } of pieces) {
                const length = node.length;
                const begin = Math.max(from, start);
                const end = Math.min(to, start + length);
                if (begin >= end) continue;
                const range = new Range();
                range.setStart(node, begin - start);
                range.setEnd(node, end - start);
                if (!groups.has(name)) groups.set(name, []);
                groups.get(name)!.push(range);
            }
        }
    });
    for (const name of CODE_CLASSES) {
        const ranges = groups.get(name);
        if (ranges) CSS.highlights.set(name, new Highlight(...ranges));
        else CSS.highlights.delete(name);
    }
}

export function clearEditorPaint() {
    if (typeof Highlight === 'undefined' || !CSS.highlights) return;
    for (const name of CODE_CLASSES) CSS.highlights.delete(name);
}
