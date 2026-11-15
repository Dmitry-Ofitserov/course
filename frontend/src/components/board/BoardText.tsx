'use client'

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { ChevronDown } from 'lucide-react';
import MathHtml from '@/components/MathHtml';
import SymbolPanel from '@/components/editor/SymbolPanel';
import { sanitizeRichHtml } from '@/lib/utils/richText';
import type { TextObj } from '@/lib/utils/slideBoard';
import { fontFamily } from '@/lib/utils/boardShapes';

type View = { x: number; y: number; scale: number };

export const TEXT_FONT = { fontSize: 16, lineHeight: 1.5 };
export const TEXT_MIN_WIDTH = 40;
const FONT_MIN = 6;
const FONT_MAX = 200;

export const fontPx = (text: TextObj) => Math.round(TEXT_FONT.fontSize * text.scale);
export const scaleForFont = (px: number) => px / TEXT_FONT.fontSize;

const FONT_PRESETS = [8, 9, 10, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 32, 36, 40, 48, 56, 64, 72, 96];

export function FontSizePicker({ value, onChange, onInputPress }: {
    value: number;
    onChange: (px: number, final: boolean) => void;
    onInputPress?: () => void;
}) {
    const [draft, setDraft] = useState(String(value));
    const [open, setOpen] = useState(false);
    const input = useRef<HTMLInputElement>(null);
    const root = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (document.activeElement !== input.current) setDraft(String(value));
    }, [value]);

    useEffect(() => {
        if (!open) return;
        const close = (e: PointerEvent) => {
            if (!root.current?.contains(e.target as Node)) setOpen(false);
        };
        document.addEventListener('pointerdown', close);
        return () => document.removeEventListener('pointerdown', close);
    }, [open]);

    const apply = (raw: string, final: boolean) => {
        const px = Number(raw);
        if (raw.trim() && px >= FONT_MIN && px <= FONT_MAX) onChange(Math.round(px), final);
        else if (final) setDraft(String(value));
    };

    const choose = (px: number) => {
        setOpen(false);
        setDraft(String(px));
        onChange(px, true);
    };

    const step = (direction: 1 | -1) => {
        const next = direction > 0
            ? FONT_PRESETS.find((px) => px > value) ?? FONT_MAX
            : [...FONT_PRESETS].reverse().find((px) => px < value) ?? FONT_MIN;
        choose(next);
    };

    const keepFocus = (e: React.MouseEvent) => e.preventDefault();
    const stepButton = 'h-7 w-7 flex items-center justify-center rounded-md border border-gray-300 bg-white text-gray-700 hover:bg-gray-100 leading-none';

    return (
        <div ref={root} className="relative flex items-center gap-1" data-e2e="font-size-picker">
            <div
                className="flex items-center h-7 rounded-md border border-gray-300 bg-white"
                title={`Размер шрифта при масштабе 100% (от ${FONT_MIN} до ${FONT_MAX}). Выделенная часть текста меняется отдельно, иначе — весь блок`}
            >
                <input
                    ref={input}
                    type="number"
                    aria-label="Размер шрифта"
                    min={FONT_MIN}
                    max={FONT_MAX}
                    value={draft}
                    onPointerDown={onInputPress}
                    onChange={(e) => { setDraft(e.target.value); apply(e.target.value, false); }}
                    onBlur={(e) => apply(e.target.value, true)}
                    onKeyDown={(e) => {
                        if (e.key !== 'Enter') return;
                        e.preventDefault();
                        apply(e.currentTarget.value, true);
                    }}
                    className="w-9 h-full rounded-l-md bg-transparent pl-1.5 text-sm text-black tabular-nums focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                />
                <button
                    type="button"
                    aria-label="Список размеров"
                    aria-expanded={open}
                    onMouseDown={keepFocus}
                    onClick={() => setOpen((shown) => !shown)}
                    className="h-full px-0.5 rounded-r-md text-gray-500 hover:bg-gray-100"
                >
                    <ChevronDown size={14} />
                </button>
            </div>
            <button type="button" title="Увеличить шрифт" aria-label="Увеличить шрифт" onMouseDown={keepFocus} onClick={() => step(1)} className={stepButton}>
                <span className="text-[15px]">A</span><span className="text-[9px]">▲</span>
            </button>
            <button type="button" title="Уменьшить шрифт" aria-label="Уменьшить шрифт" onMouseDown={keepFocus} onClick={() => step(-1)} className={stepButton}>
                <span className="text-[12px]">A</span><span className="text-[9px]">▼</span>
            </button>
            {open && (
                <div role="listbox" className="absolute left-0 top-full z-50 mt-1 w-16 max-h-56 overflow-y-auto rounded-md border border-gray-200 bg-white py-1 shadow-lg thin-scroll">
                    {FONT_PRESETS.map((px) => (
                        <button
                            key={px}
                            type="button"
                            role="option"
                            aria-selected={px === value}
                            onMouseDown={keepFocus}
                            onClick={() => choose(px)}
                            className={`block w-full px-2 py-0.5 text-left text-sm tabular-nums hover:bg-gray-100 ${px === value ? 'bg-gray-100 font-semibold text-black' : 'text-gray-700'}`}
                        >
                            {px}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}

function EditingFontPicker({ text, editorRef, onFont, onInputPress }: {
    text: TextObj;
    editorRef: RefObject<HTMLDivElement | null>;
    onFont: (px: number, final: boolean) => void;
    onInputPress: () => void;
}) {
    const [part, setPart] = useState<number | null>(null);

    useEffect(() => {
        const update = () => {
            const editor = editorRef.current;
            if (!editor || document.activeElement !== editor) return;
            const selection = window.getSelection();
            if (!selection || selection.isCollapsed || !editor.contains(selection.anchorNode)) {
                setPart(null);
                return;
            }
            const node = selection.anchorNode;
            const element = node instanceof Element ? node : node?.parentElement;
            setPart(element ? Math.round(parseFloat(getComputedStyle(element).fontSize) * text.scale) : null);
        };
        document.addEventListener('selectionchange', update);
        return () => document.removeEventListener('selectionchange', update);
    }, [editorRef, text.scale]);

    return <FontSizePicker value={part ?? fontPx(text)} onChange={onFont} onInputPress={onInputPress} />;
}

function EdgeHandle({ edge, text, view, zoom, onFrame }: {
    edge: 'left' | 'right';
    text: TextObj;
    view: View;
    zoom: number;
    onFrame: (id: string, x: number, w: number) => void;
}) {
    const drag = useRef<{ startX: number; x: number; w: number } | null>(null);
    return (
        <div
            title="Потяните, чтобы изменить ширину рамки"
            onMouseDown={(e) => e.preventDefault()}
            onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                e.currentTarget.setPointerCapture(e.pointerId);
                drag.current = { startX: e.clientX, x: text.x, w: text.w };
            }}
            onPointerMove={(e) => {
                const start = drag.current;
                if (!start) return;
                const dx = (e.clientX - start.startX) / view.scale;
                if (edge === 'right') onFrame(text.id, start.x, Math.max(TEXT_MIN_WIDTH, start.w + dx));
                else {
                    const width = Math.max(TEXT_MIN_WIDTH, start.w - dx);
                    onFrame(text.id, start.x + start.w - width, width);
                }
            }}
            onPointerUp={() => { drag.current = null; }}
            className="absolute top-0 bottom-0 flex items-center justify-center cursor-ew-resize"
            style={{ width: 12 / zoom, [edge]: -10 / zoom }}
        >
            <div className="rounded-full bg-blue-600" style={{ width: 4 / zoom, height: 24 / zoom }} />
        </div>
    );
}

export type TextLayerUpdate = (texts: TextObj[], view: View, layers: Record<string, number>) => void;

export const BOARD_CHROME_Z = 1_000_000;

function TextBox({ text, view, layer, editing, editorRef, sanitize, onMeasure, onCommit, onFrame }: {
    text: TextObj;
    view: View;
    layer: number;
    editing: boolean;
    editorRef: RefObject<HTMLDivElement | null>;
    sanitize: boolean;
    onMeasure: (id: string, height: number) => void;
    onCommit: () => void;
    onFrame: (id: string, x: number, w: number) => void;
}) {
    const box = useRef<HTMLDivElement>(null);
    const zoom = view.scale * text.scale;

    useLayoutEffect(() => {
        const node = box.current;
        if (!node) return;
        const measure = () => onMeasure(text.id, node.offsetHeight * text.scale);
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(node);
        return () => observer.disconnect();
    }, [text.id, text.scale, onMeasure, editing]);

    useEffect(() => {
        if (!editing || !editorRef.current) return;
        const editor = editorRef.current;
        editor.innerHTML = text.html;
        editor.focus();
        const range = document.createRange();
        range.selectNodeContents(editor);
        range.collapse(false);
        const selection = window.getSelection();
        selection?.removeAllRanges();
        selection?.addRange(range);
    }, [editing]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        const editor = editorRef.current;
        if (!editing || !editor) return;
        let stopped = false;
        let stop = () => { stopped = true; };
        import('@/lib/utils/codeHighlight').then(({ paintEditor, clearEditorPaint }) => {
            if (stopped) return;
            paintEditor(editor);
            const observer = new MutationObserver(() => paintEditor(editor));
            observer.observe(editor, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['style'] });
            stop = () => {
                observer.disconnect();
                clearEditorPaint();
            };
        });
        return () => stop();
    }, [editing]); // eslint-disable-line react-hooks/exhaustive-deps

    return (
        <div
            ref={box}
            data-board-text-box
            className="absolute"
            style={{
                left: text.x * view.scale + view.x,
                top: text.y * view.scale + view.y,
                width: text.w / text.scale,
                transform: `scale(${zoom})`,
                transformOrigin: '0 0',
                color: text.color,
                ...TEXT_FONT,
                ...(text.font ? { fontFamily: fontFamily(text.font) } : {}),
                pointerEvents: editing ? 'auto' : 'none',
                zIndex: editing ? BOARD_CHROME_Z + 1 : layer * 2 + 1,
            }}
        >
            {editing && (['left', 'right'] as const).map((edge) => (
                <EdgeHandle key={edge} edge={edge} text={text} view={view} zoom={zoom} onFrame={onFrame} />
            ))}
            {editing ? (
                <div
                    ref={editorRef}
                    contentEditable
                    suppressContentEditableWarning
                    onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); onCommit(); } }}
                    className="kege-content rich-page min-h-[1.5em] cursor-text focus:outline-none"
                    style={{ outline: `${2 / zoom}px dashed #2563eb`, outlineOffset: 4 / zoom }}
                />
            ) : (
                <MathHtml html={sanitize ? sanitizeRichHtml(text.html) : text.html} className="rich-page" pairImages highlightCode />
            )}
        </div>
    );
}

export default function TextLayer({ register, editingId, editorRef, sanitize, onMeasure, onCommit, onFrame, onFont, onFontPress }: {
    register: (update: TextLayerUpdate | null) => void;
    editingId: string | null;
    editorRef: RefObject<HTMLDivElement | null>;
    sanitize: boolean;
    onMeasure: (id: string, height: number) => void;
    onCommit: () => void;
    onFrame: (id: string, x: number, w: number) => void;
    onFont: (px: number, final: boolean) => void;
    onFontPress: () => void;
}) {
    const [state, setState] = useState<{ texts: TextObj[]; view: View; layers: Record<string, number> }>({ texts: [], view: { x: 0, y: 0, scale: 1 }, layers: {} });

    useEffect(() => {
        register((texts, view, layers) => setState({ texts, view, layers }));
        return () => register(null);
    }, [register]);

    const editing = state.texts.find((t) => t.id === editingId);

    return (
        <>
            {state.texts.map((text) => (
                <TextBox
                    key={text.id}
                    text={text}
                    view={state.view}
                    layer={state.layers[text.id] ?? 0}
                    editing={text.id === editingId}
                    editorRef={editorRef}
                    sanitize={sanitize}
                    onMeasure={onMeasure}
                    onCommit={onCommit}
                    onFrame={onFrame}
                />
            ))}
            {editing && (
                <div
                    className="absolute pointer-events-auto max-w-[min(720px,90%)] rounded-lg border border-gray-200 bg-white p-1.5 shadow-lg"
                    style={{
                        left: Math.max(8, editing.x * state.view.scale + state.view.x),
                        top: editing.y * state.view.scale + state.view.y,
                        transform: 'translateY(calc(-100% - 12px))',
                        zIndex: BOARD_CHROME_Z + 2,
                    }}
                    onPointerDown={(e) => e.stopPropagation()}
                >
                    <SymbolPanel editorRef={editorRef} />
                    <div className="mt-1 flex items-center gap-3">
                        <EditingFontPicker key={editing.id} text={editing} editorRef={editorRef} onFont={onFont} onInputPress={onFontPress} />
                        <span className="text-[11px] text-gray-500">
                            Формулы — между знаками $…$. Цвет части текста: выделите её и выберите цвет на панели сверху. Ширину рамки меняют синие ручки по бокам. Esc или щелчок по доске — закончить.
                        </span>
                    </div>
                </div>
            )}
        </>
    );
}
