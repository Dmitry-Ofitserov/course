'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import 'katex/dist/katex.min.css';
import { AlignCenter, AlignLeft, AlignRight, Columns2, Highlighter, Sigma, Table2, Terminal } from 'lucide-react';
import { KEGE_SYMBOLS, renderTex } from '@/lib/utils/richMath';
import { CELL_FILLS } from '@/lib/utils/richText';

const BUTTON = 'h-7 min-w-[28px] px-1.5 rounded-md border border-gray-200 bg-white text-sm text-black hover:bg-gray-100';
const ACTIVE_BUTTON = 'h-7 min-w-[28px] px-1.5 rounded-md border border-gray-800 bg-gray-800 text-sm text-white hover:bg-gray-700';

const STYLES = ['superscript', 'subscript', 'bold', 'italic'] as const;
type Style = (typeof STYLES)[number];
const NO_STYLES: Record<Style, boolean> = { superscript: false, subscript: false, bold: false, italic: false };

function activeStyles(editor: HTMLElement | null): Record<Style, boolean> {
    const selection = window.getSelection();
    if (!editor || !selection?.rangeCount || !editor.contains(selection.anchorNode)) return NO_STYLES;
    return Object.fromEntries(STYLES.map((style) => [style, document.queryCommandState(style)])) as Record<Style, boolean>;
}
const TAB = 'h-6 px-2 rounded-md text-xs';

function cellAt(editor: HTMLElement | null): HTMLTableCellElement | null {
    const anchor = window.getSelection()?.anchorNode ?? null;
    const element = anchor && (anchor.nodeType === Node.ELEMENT_NODE ? (anchor as Element) : anchor.parentElement);
    if (!element || !editor?.contains(element)) return null;
    return element.closest('td, th');
}

function selectedElement(editor: HTMLElement | null): Element | null {
    if (!editor) return null;
    const anchor = window.getSelection()?.anchorNode ?? null;
    const element = anchor && (anchor.nodeType === Node.ELEMENT_NODE ? (anchor as Element) : anchor.parentElement);
    if (element && editor.contains(element) && element !== editor) return element;
    return editor.querySelector('img.rich-selected');
}

type Align = 'left' | 'center' | 'right';
type AlignScope = 'cell' | 'row' | 'column';
const ALIGNS: { align: Align; title: string; Icon: typeof AlignLeft }[] = [
    { align: 'left', title: 'По левому краю', Icon: AlignLeft },
    { align: 'center', title: 'По центру', Icon: AlignCenter },
    { align: 'right', title: 'По правому краю', Icon: AlignRight },
];
const SCOPES: { scope: AlignScope; label: string }[] = [
    { scope: 'cell', label: 'Ячейка' },
    { scope: 'row', label: 'Строка' },
    { scope: 'column', label: 'Столбец' },
];

const FILL_TITLES: Record<string, string> = {
    'cell-fill-green': 'Зелёная', 'cell-fill-red': 'Красная', 'cell-fill-yellow': 'Жёлтая', 'cell-fill-blue': 'Синяя', 'cell-fill-dark': 'Инверсия: белый текст на тёмном —',
};

function alignOf(cell: HTMLTableCellElement | null): Align {
    if (cell?.classList.contains('cell-left')) return 'left';
    if (cell?.classList.contains('cell-right')) return 'right';
    return 'center';
}

function setAlign(cell: HTMLTableCellElement, align: Align) {
    cell.classList.remove('cell-left', 'cell-right');
    if (align !== 'center') cell.classList.add(`cell-${align}`);
    if (!cell.classList.length) cell.removeAttribute('class');
}

function columnsAt(editor: HTMLElement | null): HTMLElement | null {
    return selectedElement(editor)?.closest<HTMLElement>('.rich-columns') ?? null;
}

function isBlankBlock(node: Element): boolean {
    return !node.textContent?.replace(/\u00a0/g, ' ').trim() && !node.querySelector('img, table, pre');
}

function blankCell(): HTMLTableCellElement {
    const cell = document.createElement('td');
    cell.innerHTML = '&nbsp;';
    return cell;
}

function escapeHtml(text: string): string {
    return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export default function SymbolPanel({
    editorRef,
    onInsert,
}: {
    editorRef: RefObject<HTMLDivElement | null>;
    onInsert?: () => void;
}) {
    const [group, setGroup] = useState(0);
    const [formula, setFormula] = useState<string | null>(null);
    const [inTable, setInTable] = useState(false);
    const [cellAlign, setCellAlign] = useState<Align>('center');
    const [alignScope, setAlignScope] = useState<AlignScope>('cell');
    const [inColumns, setInColumns] = useState(false);
    const [styles, setStyles] = useState<Record<Style, boolean>>(NO_STYLES);
    const [preview, setPreview] = useState('');
    const savedRange = useRef<Range | null>(null);

    useEffect(() => {
        if (formula == null) return;
        let cancelled = false;
        renderTex(formula.trim() || '\;', false).then((html) => { if (!cancelled) setPreview(html); });
        return () => { cancelled = true; };
    }, [formula]);

    useEffect(() => {
        const onSelectionChange = () => {
            const cell = cellAt(editorRef.current);
            setInTable(Boolean(cell));
            setCellAlign(alignOf(cell));
            setInColumns(Boolean(columnsAt(editorRef.current)));
            setStyles(activeStyles(editorRef.current));
        };
        document.addEventListener('selectionchange', onSelectionChange);
        return () => document.removeEventListener('selectionchange', onSelectionChange);
    }, [editorRef]);

    const focusCell = (cell?: Element | null) => {
        if (!cell) return;
        const range = document.createRange();
        range.selectNodeContents(cell);
        range.collapse(true);
        const selection = window.getSelection();
        selection?.removeAllRanges();
        selection?.addRange(range);
        editorRef.current?.focus();
    };

    const changed = () => {
        editorRef.current?.dispatchEvent(new InputEvent('input', { bubbles: true }));
        onInsert?.();
    };

    const addRow = (below: boolean) => {
        const row = cellAt(editorRef.current)?.closest('tr');
        if (!row) return;
        const fresh = document.createElement('tr');
        for (let i = 0; i < row.cells.length; i += 1) fresh.append(blankCell());
        row.parentElement?.insertBefore(fresh, below ? row.nextSibling : row);
        focusCell(fresh.cells[0]);
        changed();
    };

    const removeRow = () => {
        const row = cellAt(editorRef.current)?.closest('tr');
        const table = row?.closest('table');
        if (!row || !table) return;
        const rows = Array.from(table.querySelectorAll('tr'));
        if (rows.length <= 1) {
            table.remove();
        } else {
            const neighbour = (row.nextElementSibling ?? row.previousElementSibling) as HTMLTableRowElement | null;
            row.remove();
            focusCell(neighbour?.cells[0]);
        }
        changed();
    };

    const addColumn = (after: boolean) => {
        const cell = cellAt(editorRef.current);
        const table = cell?.closest('table');
        if (!cell || !table) return;
        const index = cell.cellIndex;
        table.querySelectorAll('tr').forEach((row) => {
            const reference = (row as HTMLTableRowElement).cells[index];
            const fresh = blankCell();
            if (reference) row.insertBefore(fresh, after ? reference.nextSibling : reference);
            else row.append(fresh);
        });
        focusCell((cell.parentElement as HTMLTableRowElement | null)?.cells[after ? index + 1 : index]);
        changed();
    };

    const removeColumn = () => {
        const cell = cellAt(editorRef.current);
        const table = cell?.closest('table');
        if (!cell || !table) return;
        const index = cell.cellIndex;
        const rows = Array.from(table.querySelectorAll('tr')) as HTMLTableRowElement[];
        if ((rows[0]?.cells.length ?? 0) <= 1) {
            table.remove();
        } else {
            rows.forEach((row) => row.cells[index]?.remove());
            focusCell(rows[0]?.cells[Math.max(0, index - 1)]);
        }
        changed();
    };

    const removeTable = () => {
        const table = cellAt(editorRef.current)?.closest('table');
        if (!table) return;
        table.remove();
        changed();
    };

    const scopedCells = (): HTMLTableCellElement[] => {
        const cell = cellAt(editorRef.current);
        const table = cell?.closest('table');
        if (!cell || !table) return [];
        const rows = Array.from(table.querySelectorAll('tr')) as HTMLTableRowElement[];
        return alignScope === 'cell' ? [cell]
            : alignScope === 'row' ? Array.from((cell.parentElement as HTMLTableRowElement).cells)
            : rows.map((row) => row.cells[cell.cellIndex]).filter(Boolean);
    };

    const alignCells = (align: Align) => {
        const cells = scopedCells();
        if (!cells.length) return;
        cells.forEach((target) => setAlign(target, align));
        setCellAlign(align);
        changed();
    };

    const fillCells = (fill: string | null) => {
        const cells = scopedCells();
        if (!cells.length) return;
        cells.forEach((target) => {
            target.classList.remove(...CELL_FILLS);
            if (fill) target.classList.add(fill);
            if (!target.classList.length) target.removeAttribute('class');
        });
        changed();
    };

    const toggleMarker = () => {
        const editor = editorRef.current;
        if (!editor) return;
        editor.focus();
        const selection = window.getSelection();
        const kept = savedRange.current;
        if (kept && editor.contains(kept.commonAncestorContainer)) {
            selection?.removeAllRanges();
            selection?.addRange(kept);
        }
        savedRange.current = null;
        if (!selection?.rangeCount) return;
        const range = selection.getRangeAt(0);
        const node = range.commonAncestorContainer;
        const inside = (node instanceof Element ? node : node.parentElement)?.closest('mark');
        if (inside && editor.contains(inside)) {
            inside.replaceWith(...Array.from(inside.childNodes));
            changed();
            return;
        }
        if (range.collapsed) return;
        const holder = document.createElement('div');
        holder.append(range.cloneContents());
        holder.querySelectorAll('mark').forEach((mark) => mark.replaceWith(...Array.from(mark.childNodes)));
        document.execCommand('insertHTML', false, `<mark>${holder.innerHTML}</mark>`);
        onInsert?.();
    };

    const placeSideBySide = () => {
        const editor = editorRef.current;
        const start = selectedElement(editor);
        let block = start;
        if (!editor || !block || block.closest('.rich-columns')) return;
        while (block.parentElement && block.parentElement !== editor) block = block.parentElement;
        let next = block.nextElementSibling;
        while (next && isBlankBlock(next)) {
            const following = next.nextElementSibling;
            next.remove();
            next = following;
        }
        if (!next) return;
        const wrapper = document.createElement('div');
        wrapper.className = 'rich-columns';
        block.before(wrapper);
        for (const part of [block, next]) {
            const column = document.createElement('div');
            column.append(part);
            wrapper.append(column);
        }
        focusCell(start);
        setInColumns(true);
        changed();
    };

    const swapColumns = () => {
        const start = selectedElement(editorRef.current);
        const wrapper = start?.closest('.rich-columns');
        const first = wrapper?.firstElementChild;
        if (!wrapper || !first) return;
        wrapper.append(first);
        focusCell(start);
        changed();
    };

    const splitColumns = () => {
        const wrapper = columnsAt(editorRef.current);
        if (!wrapper) return;
        wrapper.replaceWith(...Array.from(wrapper.children).flatMap((column) => Array.from(column.childNodes)));
        setInColumns(false);
        changed();
    };

    useEffect(() => {
        const editor = editorRef.current;
        if (!editor) return;
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Tab') {
                const cell = cellAt(editor);
                const table = cell?.closest('table');
                if (!cell || !table) return;
                event.preventDefault();
                const cells = Array.from(table.querySelectorAll('td, th')) as HTMLTableCellElement[];
                const index = cells.indexOf(cell);
                if (event.shiftKey) {
                    focusCell(cells[index - 1]);
                } else if (index === cells.length - 1) {
                    addRow(true);
                } else {
                    focusCell(cells[index + 1]);
                }
                return;
            }
            if (event.key !== 'Enter' || event.shiftKey) return;
            const anchor = window.getSelection()?.anchorNode ?? null;
            const element = anchor && (anchor.nodeType === Node.ELEMENT_NODE ? (anchor as Element) : anchor.parentElement);
            if (!element?.closest('pre') || !editor.contains(element)) return;
            event.preventDefault();
            const selection = window.getSelection();
            if (!selection?.rangeCount) return;
            const range = selection.getRangeAt(0);
            range.deleteContents();
            const line = document.createTextNode('\n');
            range.insertNode(line);
            const block = element.closest('pre');
            if (block) {
                const rest = document.createRange();
                rest.setStartAfter(line);
                rest.setEnd(block, block.childNodes.length);
                if (!rest.toString()) block.appendChild(document.createTextNode('\n'));
            }
            range.setStartAfter(line);
            range.collapse(true);
            selection.removeAllRanges();
            selection.addRange(range);
            editor.dispatchEvent(new InputEvent('input', { bubbles: true }));
        };
        editor.addEventListener('keydown', onKeyDown);
        return () => editor.removeEventListener('keydown', onKeyDown);
    }, [editorRef]);

    const saveSelection = () => {
        const selection = window.getSelection();
        if (selection?.rangeCount && editorRef.current?.contains(selection.anchorNode)) {
            savedRange.current = selection.getRangeAt(0).cloneRange();
        }
    };

    const exec = (command: string, value?: string) => {
        const editor = editorRef.current;
        if (!editor) return;
        editor.focus();
        const range = savedRange.current;
        if (range && editor.contains(range.commonAncestorContainer)) {
            const selection = window.getSelection();
            selection?.removeAllRanges();
            selection?.addRange(range);
        }
        document.execCommand(command, false, value);
        savedRange.current = null;
        setStyles(activeStyles(editor));
        onInsert?.();
    };

    const insertFormula = () => {
        const tex = (formula ?? '').trim();
        setFormula(null);
        if (tex) exec('insertText', `$${tex}$`);
    };

    const insertMonospace = () => {
        const selected = window.getSelection()?.toString() ?? '';
        exec('insertHTML', `<pre>${selected ? escapeHtml(selected) : '<br>'}</pre><p><br></p>`);
        if (selected) return;
        const blocks = editorRef.current?.querySelectorAll('pre');
        const block = blocks?.[blocks.length - 1];
        if (!block) return;
        const range = document.createRange();
        range.selectNodeContents(block);
        range.collapse(true);
        const selection = window.getSelection();
        selection?.removeAllRanges();
        selection?.addRange(range);
    };

    const insertTable = () => {
        const row = `<tr>${'<td>&nbsp;</td>'.repeat(3)}</tr>`;
        exec('insertHTML', `<table><tbody>${row.repeat(3)}</tbody></table><p><br></p>`);
    };

    const action = (label: string, title: string, onClick: () => void) => (
        <button
            type="button"
            title={title}
            onMouseDown={(event) => { event.preventDefault(); saveSelection(); }}
            onClick={onClick}
            className={BUTTON}
        >
            {label}
        </button>
    );

    const styleButton = (style: Style, label: string, title: string, extra = '') => (
        <button
            type="button"
            title={styles[style] ? `${title} — включён, нажмите, чтобы выключить` : title}
            aria-label={title}
            aria-pressed={styles[style]}
            onMouseDown={(event) => { event.preventDefault(); saveSelection(); }}
            onClick={() => exec(style)}
            className={`${styles[style] ? ACTIVE_BUTTON : BUTTON} ${extra}`}
        >
            {label}
        </button>
    );

    return (
        <div className="flex flex-col gap-1.5 rounded-lg border-2 border-gray-200 bg-gray-50 p-2">
            <div className="flex flex-wrap items-center gap-1">
                <button
                    type="button"
                    title="Формула (KaTeX)"
                    onMouseDown={(event) => { event.preventDefault(); saveSelection(); }}
                    onClick={() => setFormula(formula == null ? '' : null)}
                    className={`${BUTTON} flex items-center gap-1`}
                >
                    <Sigma size={14} /> Формула
                </button>
                {styleButton('superscript', 'x²', 'Надстрочный (степень)')}
                {styleButton('subscript', 'x₂', 'Подстрочный (индекс)')}
                {styleButton('bold', 'Ж', 'Полужирный', 'font-bold')}
                {styleButton('italic', 'К', 'Курсив', 'italic')}
                <button
                    type="button"
                    title="Маркер: выделить фрагмент цветом; в блоке кода — подсветить строку. Повторное нажатие внутри выделенного снимает его"
                    aria-label="Маркер"
                    onMouseDown={(event) => { event.preventDefault(); saveSelection(); }}
                    onClick={toggleMarker}
                    className={`${BUTTON} flex items-center justify-center`}
                >
                    <Highlighter size={14} />
                </button>
                <button
                    type="button"
                    title="Блок данных: моноширинный шрифт, пробелы и столбцы сохраняются — для таблиц чисел из условия"
                    onMouseDown={(event) => { event.preventDefault(); saveSelection(); }}
                    onClick={insertMonospace}
                    className={`${BUTTON} flex items-center gap-1`}
                >
                    <Terminal size={14} /> Данные
                </button>
                <button
                    type="button"
                    title="Вставить таблицу 3×3. Встаньте в ячейку — появятся кнопки для строк и столбцов, Tab переходит к следующей ячейке"
                    onMouseDown={(event) => { event.preventDefault(); saveSelection(); }}
                    onClick={insertTable}
                    className={`${BUTTON} flex items-center gap-1`}
                >
                    <Table2 size={14} /> Таблица
                </button>
                <button
                    type="button"
                    title="Поставить рядом: блок, где стоит курсор (таблица, рисунок, абзац), и следующий за ним — например, таблицу и схему"
                    onMouseDown={(event) => { event.preventDefault(); saveSelection(); }}
                    onClick={placeSideBySide}
                    className={`${BUTTON} flex items-center gap-1`}
                >
                    <Columns2 size={14} /> Рядом
                </button>
            </div>

            {inColumns && (
                <div className="flex flex-wrap items-center gap-1 rounded-md border border-gray-200 bg-white p-1">
                    <span className="px-1 text-xs text-gray-500">Рядом:</span>
                    {action('⇄ Поменять местами', 'Поменять левую и правую части местами', swapColumns)}
                    {action('Разъединить', 'Вернуть части одну под другой', splitColumns)}
                </div>
            )}

            {inTable && (
                <div className="flex flex-wrap items-center gap-1 rounded-md border border-gray-200 bg-white p-1">
                    <span className="px-1 text-xs text-gray-500">Таблица:</span>
                    {action('+ строка', 'Добавить строку ниже', () => addRow(true))}
                    {action('+ строка ↑', 'Добавить строку выше', () => addRow(false))}
                    {action('− строка', 'Удалить текущую строку', () => removeRow())}
                    {action('+ столбец', 'Добавить столбец справа', () => addColumn(true))}
                    {action('+ столбец ←', 'Добавить столбец слева', () => addColumn(false))}
                    {action('− столбец', 'Удалить текущий столбец', () => removeColumn())}
                    {action('Удалить таблицу', 'Удалить таблицу целиком', () => removeTable())}
                    <span className="ml-1 px-1 text-xs text-gray-500">Выровнять:</span>
                    {SCOPES.map(({ scope, label }) => (
                        <button
                            key={scope}
                            type="button"
                            aria-pressed={alignScope === scope}
                            onMouseDown={(event) => event.preventDefault()}
                            onClick={() => setAlignScope(scope)}
                            className={`${TAB} ${alignScope === scope ? 'bg-gray-800 text-white' : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-100'}`}
                        >
                            {label}
                        </button>
                    ))}
                    {ALIGNS.map(({ align, title, Icon }) => (
                        <button
                            key={align}
                            type="button"
                            title={`${SCOPES.find((item) => item.scope === alignScope)?.label}: ${title.toLowerCase()}`}
                            aria-label={title}
                            aria-pressed={cellAlign === align}
                            onMouseDown={(event) => event.preventDefault()}
                            onClick={() => alignCells(align)}
                            className={`${cellAlign === align ? ACTIVE_BUTTON : BUTTON} flex items-center justify-center`}
                        >
                            <Icon size={14} />
                        </button>
                    ))}
                    <span className="ml-1 px-1 text-xs text-gray-500">Заливка:</span>
                    {action('нет', 'Убрать заливку', () => fillCells(null))}
                    {CELL_FILLS.map((fill) => (
                        <button
                            key={fill}
                            type="button"
                            title={`${SCOPES.find((item) => item.scope === alignScope)?.label}: ${FILL_TITLES[fill].toLowerCase()} заливка`}
                            aria-label={`${FILL_TITLES[fill]} заливка`}
                            onMouseDown={(event) => event.preventDefault()}
                            onClick={() => fillCells(fill)}
                            className={`h-7 w-7 rounded-md border border-gray-300 ${fill}`}
                        />
                    ))}
                </div>
            )}

            {formula != null && (
                <div className="flex flex-col gap-1 rounded-md border border-gray-200 bg-white p-2">
                    <div className="flex items-center gap-2">
                        <input
                            autoFocus
                            value={formula}
                            onChange={(event) => setFormula(event.target.value)}
                            onKeyDown={(event) => {
                                if (event.key === 'Enter') { event.preventDefault(); insertFormula(); }
                                if (event.key === 'Escape') setFormula(null);
                            }}
                            placeholder="F(n) = n \times F(n-1)"
                            className="min-w-0 flex-1 rounded-md border border-gray-300 px-2 py-1 font-mono text-sm"
                        />
                        <button type="button" onClick={insertFormula} className="h-7 shrink-0 rounded-md bg-green-600 px-3 text-sm text-white hover:bg-green-700">
                            Вставить
                        </button>
                        <button type="button" onClick={() => setFormula(null)} className={BUTTON}>Отмена</button>
                    </div>
                    <div className="flex items-center gap-2 text-sm">
                        <span className="text-xs text-gray-500">Предпросмотр:</span>
                        <span dangerouslySetInnerHTML={{ __html: preview }} />
                    </div>
                    <span className="text-xs text-gray-500">
                        Формула хранится как <code>$…$</code> прямо в тексте. Кириллицу пишите как <code>{'\\text{ДЕЛ}'}</code>.
                    </span>
                </div>
            )}

            <div className="flex flex-wrap items-center gap-1">
                {KEGE_SYMBOLS.map((item, index) => (
                    <button
                        key={item.label}
                        type="button"
                        onClick={() => setGroup(index)}
                        className={`${TAB} ${group === index ? 'bg-gray-800 text-white' : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-100'}`}
                    >
                        {item.label}
                    </button>
                ))}
            </div>

            <div className="flex flex-wrap items-center gap-1">
                {KEGE_SYMBOLS[group].symbols.map((symbol) => (
                    <button
                        key={symbol}
                        type="button"
                        title={symbol === '\u00a0' ? 'Неразрывный пробел' : symbol}
                        onMouseDown={(event) => { event.preventDefault(); saveSelection(); }}
                        onClick={() => exec('insertText', symbol)}
                        className={`${BUTTON} font-serif`}
                    >
                        {symbol === '\u00a0' ? '␣' : symbol}
                    </button>
                ))}
            </div>
        </div>
    );
}
