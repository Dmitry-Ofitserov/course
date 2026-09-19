export interface SymbolGroup {
    label: string;
    symbols: string[];
}

export const KEGE_SYMBOLS: SymbolGroup[] = [
    { label: 'Логика', symbols: ['¬', '∧', '∨', '→', '≡', '⊕', '&', '|', '↔'] },
    { label: 'Сравнения', symbols: ['≤', '≥', '≠', '≈', '±', '<', '>', '=', '≪', '≫'] },
    { label: 'Множества', symbols: ['∈', '∉', '⊂', '⊄', '⊆', '⊇', '∪', '∩', '∅', '{', '}', '…'] },
    { label: 'Арифметика', symbols: ['×', '÷', '·', '−', '√', '∑', '∏', '⌈', '⌉', '⌊', '⌋', '∞', '%', '‰'] },
    { label: 'Стрелки', symbols: ['→', '←', '↔', '⇒', '⇔', '↑', '↓', '↦'] },
    { label: 'Степени', symbols: ['⁰', '¹', '²', '³', '⁴', '⁵', '⁶', '⁷', '⁸', '⁹', 'ⁿ', '⁻'] },
    { label: 'Индексы', symbols: ['₀', '₁', '₂', '₃', '₄', '₅', '₆', '₇', '₈', '₉', 'ₙ', 'ᵢ', 'ₖ'] },
    { label: 'Греческие', symbols: ['α', 'β', 'γ', 'δ', 'ε', 'θ', 'λ', 'μ', 'π', 'σ', 'φ', 'ω', 'Δ', 'Σ', 'Ω'] },
    { label: 'Прочее', symbols: ['«', '»', '—', '–', '№', '°', ' '] },
];

const SKIP_TAGS = new Set(['PRE', 'CODE', 'SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT']);
const DISPLAY_MATH = /\$\$([^$]{1,600})\$\$/;
const INLINE_MATH = /\$([^$\n]{1,300})\$/;

type KatexModule = { renderToString: (tex: string, options: Record<string, unknown>) => string };
let katexPromise: Promise<KatexModule> | null = null;

function loadKatex(): Promise<KatexModule> {
    if (!katexPromise) katexPromise = import('katex').then((module) => (module.default ?? module) as KatexModule);
    return katexPromise;
}

export async function renderTex(tex: string, displayMode = false): Promise<string> {
    const katex = await loadKatex();
    return katex.renderToString(tex, {
        displayMode,
        throwOnError: false,
        strict: false,
        errorColor: '#dc2626',
        trust: false,
    });
}

function mathNodes(container: HTMLElement): Text[] {
    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
            if (!node.nodeValue || !node.nodeValue.includes('$')) return NodeFilter.FILTER_REJECT;
            for (let parent = node.parentElement; parent; parent = parent.parentElement) {
                if (SKIP_TAGS.has(parent.tagName) || parent.classList.contains('katex')) return NodeFilter.FILTER_REJECT;
                if (parent === container) break;
            }
            return NodeFilter.FILTER_ACCEPT;
        },
    });
    const found: Text[] = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) found.push(node as Text);
    return found;
}

export async function renderMath(container: HTMLElement | null): Promise<void> {
    if (!container) return;
    const nodes = mathNodes(container);
    if (!nodes.length) return;
    await loadKatex();

    for (const node of nodes) {
        let text = node.nodeValue ?? '';
        const fragment = document.createDocumentFragment();
        let guard = 0;
        while (guard++ < 50) {
            const display = DISPLAY_MATH.exec(text);
            const inline = INLINE_MATH.exec(text);
            const match = display && (!inline || display.index <= inline.index) ? display : inline;
            if (!match) break;
            const [whole, tex] = match;
            if (match.index > 0) fragment.append(text.slice(0, match.index));
            const holder = document.createElement('span');
            holder.className = 'kege-math';
            holder.innerHTML = await renderTex(tex.trim(), match === display);
            fragment.append(holder);
            text = text.slice(match.index + whole.length);
        }
        if (fragment.childNodes.length) {
            if (text) fragment.append(text);
            node.replaceWith(fragment);
        }
    }
}
