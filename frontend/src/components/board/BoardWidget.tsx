'use client'

import { memo, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { Eye, EyeOff, X } from 'lucide-react';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import ProblemWidget from './ProblemWidget';
import TheoryWidget from './TheoryWidget';
import TestWidget from './TestWidget';
import PythonWidget from './PythonWidget';
import { SECRET_KINDS, WIDGET_ICONS, WIDGET_LABELS, WIDGET_MIN, type WidgetObj, type WidgetPatch, type WidgetRect } from './widgetTypes';

type View = { x: number; y: number; scale: number };
type PatchFn = (id: string, fields: WidgetPatch, publish?: boolean) => void;
export type SpawnFn = (sourceId: string, state: WidgetObj['state']) => void;

type Edges = { x: -1 | 0 | 1; y: -1 | 0 | 1 };

const RESIZE_HANDLES: { edges: Edges; className: string }[] = [
    { edges: { x: 0, y: -1 }, className: 'left-3 right-3 top-0 h-1.5 cursor-ns-resize' },
    { edges: { x: 0, y: 1 }, className: 'left-3 right-4 bottom-0 h-1.5 cursor-ns-resize' },
    { edges: { x: -1, y: 0 }, className: 'left-0 top-3 bottom-3 w-1.5 cursor-ew-resize' },
    { edges: { x: 1, y: 0 }, className: 'right-0 top-3 bottom-4 w-1.5 cursor-ew-resize' },
    { edges: { x: -1, y: -1 }, className: 'left-0 top-0 w-3 h-3 cursor-nwse-resize' },
    { edges: { x: 1, y: -1 }, className: 'right-0 top-0 w-3 h-1.5 cursor-nesw-resize' },
    { edges: { x: -1, y: 1 }, className: 'left-0 bottom-0 w-3 h-3 cursor-nesw-resize' },
];

const WidgetBody = memo(
    function WidgetBody({ widget, onPatch, onSpawn }: { widget: WidgetObj; onPatch: PatchFn; onSpawn: SpawnFn }) {
        if (widget.kind === 'python') return <PythonWidget widgetId={widget.id} />;
        const secret = !!widget.secret;
        if (widget.kind === 'problem') {
            return (
                <ProblemWidget
                    widgetId={widget.id}
                    state={widget.state}
                    onState={(state) => onPatch(widget.id, { state })}
                    secret={secret}
                    onSpawn={(state) => onSpawn(widget.id, state)}
                />
            );
        }
        if (widget.kind === 'theory') {
            return <TheoryWidget state={widget.state} onState={(state) => onPatch(widget.id, { state })} />;
        }
        return (
            <TestWidget
                state={widget.state}
                onState={(state) => onPatch(widget.id, { state })}
                secret={secret}
                onSpawn={(state) => onSpawn(widget.id, state)}
            />
        );
    },
    (a, b) => a.widget.id === b.widget.id && a.widget.state === b.widget.state && a.widget.secret === b.widget.secret
        && a.onPatch === b.onPatch && a.onSpawn === b.onSpawn,
);

function BoardWidget({
    widget,
    view,
    zIndex,
    interactive,
    onPress,
    onPatch,
    onSpawn,
    onDelete,
    onRaise,
}: {
    widget: WidgetObj;
    view: View;
    zIndex: number;
    interactive: boolean;
    onPress: (id: string, e: ReactPointerEvent<HTMLElement>) => boolean;
    onPatch: PatchFn;
    onSpawn: SpawnFn;
    onDelete: (id: string) => void;
    onRaise: (id: string) => void;
}) {
    const Icon = WIDGET_ICONS[widget.kind];
    const isTeacher = useAuthStore((s) => s.user?.role === 'teacher');
    const canBeSecret = isTeacher && SECRET_KINDS.includes(widget.kind);
    const pressedBoard = useRef(false);

    const startDrag = (e: ReactPointerEvent<HTMLElement>, edges: Edges | null) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        const handle = e.currentTarget;
        handle.setPointerCapture(e.pointerId);
        const start: WidgetRect = { x: widget.x, y: widget.y, w: widget.w, h: widget.h };
        const { clientX: sx, clientY: sy } = e;
        const scale = view.scale;
        let last = start;
        const userSelect = document.body.style.userSelect;
        document.body.style.userSelect = 'none';
        const move = (ev: PointerEvent) => {
            const dx = (ev.clientX - sx) / scale;
            const dy = (ev.clientY - sy) / scale;
            if (!edges) {
                last = { ...start, x: start.x + dx, y: start.y + dy };
            } else {
                const w = Math.max(WIDGET_MIN.w, start.w + edges.x * dx);
                const h = Math.max(WIDGET_MIN.h, start.h + edges.y * dy);
                last = {
                    w,
                    h,
                    x: edges.x < 0 ? start.x + start.w - w : start.x,
                    y: edges.y < 0 ? start.y + start.h - h : start.y,
                };
            }
            onPatch(widget.id, last, false);
        };
        const up = () => {
            handle.removeEventListener('pointermove', move);
            handle.removeEventListener('pointerup', up);
            handle.removeEventListener('pointercancel', up);
            document.body.style.userSelect = userSelect;
            if (last !== start) onPatch(widget.id, last);
        };
        handle.addEventListener('pointermove', move);
        handle.addEventListener('pointerup', up);
        handle.addEventListener('pointercancel', up);
    };

    return (
        <div
            data-widget
            onPointerDownCapture={(e) => {
                pressedBoard.current = onPress(widget.id, e);
                if (pressedBoard.current) {
                    e.stopPropagation();
                    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
                } else {
                    onRaise(widget.id);
                }
            }}
            onMouseDownCapture={(e) => {
                if (!pressedBoard.current) return;
                e.preventDefault();
                e.stopPropagation();
            }}
            className={`absolute left-0 top-0 flex flex-col rounded-xl border border-gray-300 bg-white shadow-lg overflow-hidden ${interactive ? 'pointer-events-auto' : 'pointer-events-none'}`}
            style={{
                zIndex,
                width: widget.w,
                height: widget.h,
                transform: `translate(${view.x + widget.x * view.scale}px, ${view.y + widget.y * view.scale}px) scale(${view.scale})`,
                transformOrigin: '0 0',
            }}
        >
            <div
                onPointerDown={(e) => startDrag(e, null)}
                className="h-8 shrink-0 flex items-center gap-2 pl-3 pr-1 bg-gray-100 border-b border-gray-200 text-sm text-gray-600 cursor-grab active:cursor-grabbing select-none touch-none"
            >
                <Icon size={15} />
                <span className="font-medium">{WIDGET_LABELS[widget.kind]}</span>
                {canBeSecret && widget.secret && <span className="text-xs text-violet-700">секретно</span>}
                {canBeSecret && (
                    <button
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={() => onPatch(widget.id, { secret: !widget.secret })}
                        aria-pressed={!!widget.secret}
                        aria-label="Секретный режим"
                        title={widget.secret
                            ? 'Секретный режим: ученик не видит, что это за задание. Нажмите, чтобы показать'
                            : 'Скрыть от ученика, что это за задание: номер, вариацию, уровень, попытку'}
                        className={`ml-auto p-1 rounded hover:bg-gray-200 ${widget.secret ? 'text-violet-700' : ''}`}
                    >
                        {widget.secret ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                )}
                <button
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => onDelete(widget.id)}
                    title="Удалить виджет"
                    className={`${canBeSecret ? '' : 'ml-auto '}p-1 rounded hover:bg-gray-200 hover:text-red-600`}
                >
                    <X size={15} />
                </button>
            </div>
            <div data-widget-body className="flex-1 min-h-0 relative">
                <WidgetBody widget={widget} onPatch={onPatch} onSpawn={onSpawn} />
            </div>
            {RESIZE_HANDLES.map(({ edges, className }) => (
                <div
                    key={className}
                    onPointerDown={(e) => startDrag(e, edges)}
                    className={`absolute z-20 touch-none ${className}`}
                />
            ))}
            <div
                onPointerDown={(e) => startDrag(e, { x: 1, y: 1 })}
                title="Изменить размер"
                className="absolute right-0 bottom-0 z-20 w-4 h-4 cursor-nwse-resize touch-none text-gray-400"
            >
                <svg viewBox="0 0 16 16" className="w-full h-full" fill="none" stroke="currentColor" strokeWidth="1.5">
                    <path d="M15 6L6 15M15 11L11 15" />
                </svg>
            </div>
        </div>
    );
}

export default memo(BoardWidget);
