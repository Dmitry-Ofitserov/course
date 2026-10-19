'use client'

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import MathHtml from '@/components/MathHtml';
import SymbolPanel from '@/components/editor/SymbolPanel';
import { sanitizeRichHtml } from '@/lib/utils/richText';
import type { TextObj } from '@/lib/utils/slideBoard';

type View = { x: number; y: number; scale: number };

export const TEXT_FONT = { fontSize: 16, lineHeight: 1.5 };

export type TextLayerUpdate = (texts: TextObj[], view: View) => void;

function TextBox({ text, view, editing, editorRef, sanitize, onMeasure, onCommit }: {
    text: TextObj;
    view: View;
    editing: boolean;
    editorRef: RefObject<HTMLDivElement | null>;
    sanitize: boolean;
    onMeasure: (id: string, height: number) => void;
    onCommit: () => void;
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
                pointerEvents: editing ? 'auto' : 'none',
            }}
        >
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
                <MathHtml html={sanitize ? sanitizeRichHtml(text.html) : text.html} className="rich-page" pairImages />
            )}
        </div>
    );
}

export default function TextLayer({ register, editingId, editorRef, sanitize, onMeasure, onCommit }: {
    register: (update: TextLayerUpdate | null) => void;
    editingId: string | null;
    editorRef: RefObject<HTMLDivElement | null>;
    sanitize: boolean;
    onMeasure: (id: string, height: number) => void;
    onCommit: () => void;
}) {
    const [state, setState] = useState<{ texts: TextObj[]; view: View }>({ texts: [], view: { x: 0, y: 0, scale: 1 } });

    useEffect(() => {
        register((texts, view) => setState({ texts, view }));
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
                    editing={text.id === editingId}
                    editorRef={editorRef}
                    sanitize={sanitize}
                    onMeasure={onMeasure}
                    onCommit={onCommit}
                />
            ))}
            {editing && (
                <div
                    className="absolute z-20 pointer-events-auto max-w-[min(720px,90%)] rounded-lg border border-gray-200 bg-white p-1.5 shadow-lg"
                    style={{
                        left: Math.max(8, editing.x * state.view.scale + state.view.x),
                        top: editing.y * state.view.scale + state.view.y,
                        transform: 'translateY(calc(-100% - 12px))',
                    }}
                    onPointerDown={(e) => e.stopPropagation()}
                >
                    <SymbolPanel editorRef={editorRef} />
                    <div className="mt-1 text-[11px] text-gray-500">
                        Формулы — между знаками $…$. Esc или щелчок по доске — закончить.
                    </div>
                </div>
            )}
        </>
    );
}
