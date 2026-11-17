'use client'

import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Eye, EyeOff, Info, X } from 'lucide-react';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import type { TooltipSubject } from '@/lib/stores/useTooltipStore';
import { TooltipSinkContext, type TooltipSink } from '@/components/tooltips/useInfoTooltip';
import TooltipCard from '@/components/tooltips/TooltipCard';
import { TOOLTIP_WIDTH } from '@/lib/utils/tooltips';
import TaskWidget from './TaskWidget';
import { useBoardChannel } from './boardChannel';
import { BOARD_CHROME_Z } from './BoardText';
import ProblemWidget from './ProblemWidget';
import TheoryWidget from './TheoryWidget';
import TestWidget from './TestWidget';
import PythonWidget from './PythonWidget';
import { SECRET_KINDS, TIP_GAP, WIDGET_ICONS, WIDGET_LABELS, WIDGET_MIN, type ProblemWidgetState, type WidgetKind, type WidgetObj, type WidgetPatch, type WidgetRect } from './widgetTypes';

type PatchFn = (id: string, fields: WidgetPatch, publish?: boolean) => void;
export type SpawnFn = (sourceId: string, state: WidgetObj['state'], kind?: WidgetKind) => void;
export type OpenProblemFn = (sourceId: string, state: ProblemWidgetState, height: number) => void;

export type PlaceFn = (element: HTMLElement, x: number, y: number) => () => void;

export function placement(x: number, y: number, view: { x: number; y: number; scale: number }): string {
    return `translate(${view.x + x * view.scale}px, ${view.y + y * view.scale}px) scale(${view.scale})`;
}

const TIP_CLOSE_MS = 200;
const TIP_TYPES = new Set(['task', 'variation', 'topic', 'tag']);

function tipFromPeer(value: unknown): TooltipSubject | null {
    if (!value || typeof value !== 'object') return null;
    const subject = value as TooltipSubject;
    return TIP_TYPES.has(subject.type) && typeof subject.key === 'string' && typeof subject.title === 'string'
        && typeof subject.label === 'string' && typeof subject.taskType === 'string'
        ? subject
        : null;
}

// Подсказка виджета задания — соседний виджет справа; её видят все на доске, пока курсор на цели или на ней.
function useWidgetTip(widgetId: string, enabled: boolean) {
    const { channel } = useBoardChannel();
    const [own, setOwn] = useState<TooltipSubject | null>(null);
    const [peer, setPeer] = useState<TooltipSubject | null>(null);
    const [editing, setEditingState] = useState(false);
    const editingRef = useRef(false);
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

    const sink = useMemo(() => {
        const publish = (tip: TooltipSubject | null) =>
            channel?.send({ type: 'widget_event', id: widgetId, event: { tip } });
        const keep = () => {
            if (timer.current) clearTimeout(timer.current);
            timer.current = null;
        };
        const close = () => {
            timer.current = null;
            if (editingRef.current) return;
            setOwn(null);
            publish(null);
        };
        const value: TooltipSink & { keep: () => void } = {
            request: (subject) => {
                keep();
                setOwn(subject);
                publish(subject);
            },
            release: () => {
                keep();
                timer.current = setTimeout(close, TIP_CLOSE_MS);
            },
            keep,
        };
        return value;
    }, [channel, widgetId]);

    useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

    useEffect(() => {
        if (!channel || !enabled) return;
        return channel.subscribe(widgetId, (message) => {
            if (message.type !== 'widget_event' || !message.event || typeof message.event !== 'object' || !('tip' in message.event)) return;
            setPeer(tipFromPeer(message.event.tip));
        });
    }, [channel, widgetId, enabled]);

    const setEditing = (value: boolean) => {
        editingRef.current = value;
        setEditingState(value);
        if (!value) sink.release();
    };

    return { tip: own ?? peer, editing: editing && !!own, setEditing, sink };
}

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
    function WidgetBody({ widget, onPatch, onSpawn, onOpen }: {
        widget: WidgetObj;
        onPatch: PatchFn;
        onSpawn: SpawnFn;
        onOpen: (state: ProblemWidgetState) => void;
    }) {
        if (widget.kind === 'python') return <PythonWidget widgetId={widget.id} />;
        if (widget.kind === 'task') {
            return (
                <TaskWidget
                    state={widget.state}
                    onState={(state) => onPatch(widget.id, { state })}
                    onOpen={onOpen}
                />
            );
        }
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
        && a.onPatch === b.onPatch && a.onSpawn === b.onSpawn && a.onOpen === b.onOpen,
);

function BoardWidget({
    widget,
    getScale,
    place,
    zIndex,
    interactive,
    onPress,
    onPatch,
    onSpawn,
    onOpenProblem,
    onDelete,
    onRaise,
}: {
    widget: WidgetObj;
    getScale: () => number;
    place: PlaceFn;
    onOpenProblem: OpenProblemFn;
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
    const isTask = widget.kind === 'task';
    const { tip, editing: tipEditing, setEditing: setTipEditing, sink } = useWidgetTip(widget.id, isTask);
    const frameRef = useRef<HTMLDivElement>(null);
    const storedH = useRef(widget.h);
    storedH.current = widget.h;
    const [contentH, setContentH] = useState<number | null>(null);

    // Высота виджета задания — по содержимому; в объект доски её записывает учитель.
    useEffect(() => {
        const frame = frameRef.current;
        if (!isTask || !frame) return;
        const measure = () => {
            const h = frame.offsetHeight;
            setContentH(h);
            if (isTeacher && Math.abs(h - storedH.current) > 2) onPatch(widget.id, { h });
        };
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(frame);
        return () => observer.disconnect();
    }, [isTask, isTeacher, onPatch, widget.id]);

    const openProblem = useCallback(
        (state: ProblemWidgetState) => onOpenProblem(widget.id, state, frameRef.current?.offsetHeight ?? storedH.current),
        [onOpenProblem, widget.id],
    );
    const shownH = isTask ? (contentH ?? widget.h) : widget.h;

    // Положение задаёт доска: она двигает transform при перерисовке холста, React его не трогает.
    useLayoutEffect(() => {
        const frame = frameRef.current;
        return frame ? place(frame, widget.x, widget.y) : undefined;
    }, [place, widget.x, widget.y]);
    const tipRef = useRef<HTMLDivElement>(null);
    const tipShown = isTask && !!tip;
    useLayoutEffect(() => {
        const element = tipRef.current;
        return tipShown && element ? place(element, widget.x + widget.w + TIP_GAP, widget.y) : undefined;
    }, [place, tipShown, widget.x, widget.y, widget.w]);

    const startDrag = (e: ReactPointerEvent<HTMLElement>, edges: Edges | null) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        const handle = e.currentTarget;
        handle.setPointerCapture(e.pointerId);
        const start: WidgetRect = { x: widget.x, y: widget.y, w: widget.w, h: widget.h };
        const { clientX: sx, clientY: sy } = e;
        const scale = getScale();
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
                const h = isTask ? start.h : Math.max(WIDGET_MIN.h, start.h + edges.y * dy);
                last = {
                    w,
                    h,
                    x: edges.x < 0 ? start.x + start.w - w : start.x,
                    y: edges.y < 0 && !isTask ? start.y + start.h - h : start.y,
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

    const frame = (
        <div
            ref={frameRef}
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
                height: isTask ? 'auto' : widget.h,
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
            <div data-widget-body className={isTask ? 'relative' : 'flex-1 min-h-0 relative'}>
                {isTask ? (
                    <TooltipSinkContext.Provider value={sink}>
                        <WidgetBody widget={widget} onPatch={onPatch} onSpawn={onSpawn} onOpen={openProblem} />
                    </TooltipSinkContext.Provider>
                ) : (
                    <WidgetBody widget={widget} onPatch={onPatch} onSpawn={onSpawn} onOpen={openProblem} />
                )}
            </div>
            {RESIZE_HANDLES.filter(({ edges }) => !isTask || edges.x !== 0).map(({ edges, className }) => (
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

    if (!isTask || !tip) return frame;
    return (
        <>
            {frame}
            <div
                ref={tipRef}
                data-widget-tip
                onPointerEnter={sink.keep}
                onPointerLeave={sink.release}
                className={`absolute left-0 top-0 flex flex-col rounded-xl border border-gray-300 bg-gray-100 shadow-lg overflow-hidden ${interactive ? 'pointer-events-auto' : 'pointer-events-none'}`}
                style={{
                    zIndex: BOARD_CHROME_Z - 1,
                    width: TOOLTIP_WIDTH + 24,
                    maxHeight: Math.max(shownH, 420),
                    transformOrigin: '0 0',
                }}
            >
                <div className="h-8 shrink-0 flex items-center gap-2 pl-3 pr-1 bg-gray-100 border-b border-gray-200 text-sm text-gray-600 select-none">
                    <Info size={15} />
                    <span className="font-medium">Подсказка</span>
                </div>
                <div data-widget-body className="min-h-0 overflow-y-auto thin-scroll p-3">
                    <TooltipCard subject={tip} editing={tipEditing} onEditingChange={setTipEditing} />
                </div>
            </div>
        </>
    );
}

export default memo(BoardWidget);
