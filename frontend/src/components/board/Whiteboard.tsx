'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Eraser, Pen, Hand, MousePointer2, Image as ImageIcon, LayoutGrid, Slash, MoveUpRight, Square, SquareDashed, Circle, Triangle, Type, BringToFront, SendToBack, ArrowUp, ArrowDown, Shapes, Group, Ungroup, Magnet, Lock, LockOpen, type LucideIcon } from 'lucide-react';
import {
    uploadBoardImage, fetchCustomProblems, createCustomProblem, updateCustomProblem, moveCustomProblem, deleteCustomProblem,
    fetchBoardElements, saveBoardElements,
    type BoardElement, type CustomProblem, type CustomRect,
} from '@/lib/utils/api';
import { useSyncStore } from '@/lib/stores/useSyncStore';
import CustomRegions, { RegionNamer } from './CustomRegions';
import { useProgressStore } from '@/lib/stores/useProgressStore';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import BoardWidget, { placement, type PlaceFn, type SpawnFn } from './BoardWidget';
import { BoardChannel, BoardChannelContext } from './boardChannel';
import { SECRET_KINDS, WIDGET_ICONS, WIDGET_KINDS, WIDGET_LABELS, WIDGET_SIZES, newWidget, type ProblemWidgetState, type WidgetKind, type WidgetObj, type WidgetPatch } from './widgetTypes';
import { useBoardSpawn } from '@/lib/stores/useBoardSpawn';
import { useHomeworkFlags, type Coords } from '@/lib/stores/useHomeworkStore';
import { useViewedUserId } from '@/lib/stores/useViewStore';
import { unsolvedHomework } from '@/components/home-page/HomeworkPopover';
import { newId } from '@/lib/utils/newId';
import { shapePoints, snapDirection, type Point, type ShapeKind } from './shapes';
import TextLayer, { BOARD_CHROME_Z, FontSizePicker, TEXT_FONT, TEXT_MIN_WIDTH, fontPx, scaleForFont, type TextLayerUpdate } from './BoardText';
import { editorHtml } from '@/components/editor/RichPageEditor';
import { sanitizeRichHtml } from '@/lib/utils/richText';
import { TEXT_DEFAULT_WIDTH, TEXT_MIN_HEIGHT, drawBBox, intersects, layoutLayers, moveBefore, textIsEmpty, tracePath, type DrawObj, type LineObj, type ImageObj, type TextObj, type ShapeObj, type VectorObj, type Rect } from '@/lib/utils/slideBoard';
import { drawShape, drawVector, parseSvg, rotatedBox } from '@/lib/utils/boardShapes';
import { BOARD_PRESETS } from '@/lib/utils/boardPresets';
import BoardProps from './BoardProps';
import { BOARD_CLIP_TYPE, clipText, dropInlineColors, parseClip, recreateAt, touchesRect, withoutInlineColors, type BoardClip } from '@/lib/utils/boardClipboard';

const API_URL = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8000';
const WS_URL = API_URL.replace(/^http/, 'ws');
const PEN_FOLLOW = 0.6;
const PEN_STEP_PX = 1.5;
const COLORS = ['#111827', '#ef4444', '#2563eb', '#16a34a', '#f59e0b'];

type Obj = DrawObj | WidgetObj;

export type BoardView = { x: number; y: number; scale: number };

export interface LocalBoard {
    objects: DrawObj[];
    uploadImage: (file: File) => Promise<string | null>;
    onChange: (objects: DrawObj[]) => void;
    fitRect?: Rect;
    overlay?: (view: BoardView) => React.ReactNode;
    toolbar?: React.ReactNode;
    flushRef?: React.MutableRefObject<(() => void) | null>;
}

function bbox(o: Obj): { x: number; y: number; w: number; h: number } | null {
    if (o.type === 'widget') return null;
    if (o.type === 'image') return { x: o.x, y: o.y, w: o.w, h: o.h };
    if (o.type === 'text') return { x: o.x, y: o.y, w: o.w, h: Math.max(o.h, TEXT_MIN_HEIGHT) };
    if (o.type === 'shape' || o.type === 'vector') return rotatedBox(o);
    if (o.points.length === 0) return null;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const [px, py] of o.points) {
        minX = Math.min(minX, px); minY = Math.min(minY, py);
        maxX = Math.max(maxX, px); maxY = Math.max(maxY, py);
    }
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

function distToSeg(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy;
    let t = len2 === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    const cx = ax + t * dx, cy = ay + t * dy;
    return Math.hypot(px - cx, py - cy);
}

const NOT_TYPED_INPUTS = ['color', 'range', 'checkbox', 'radio', 'file', 'button'];

function isTyping(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    if (target instanceof HTMLInputElement) return !NOT_TYPED_INPUTS.includes(target.type);
    return target.isContentEditable || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT';
}

function isEditable(target: EventTarget | null): boolean {
    return isTyping(target) || (target instanceof HTMLElement && !!target.closest('[data-widget], [data-widget-tip]'));
}

function textPickedInWidget(): boolean {
    const picked = window.getSelection();
    if (!picked || picked.isCollapsed || !picked.anchorNode) return false;
    const node = picked.anchorNode;
    return !!(node instanceof Element ? node : node.parentElement)?.closest('[data-widget], [data-widget-tip]');
}

function widgetZ(widget: WidgetObj, widgets: WidgetObj[], layers: Record<string, number>, raised: string | null): number {
    const own = layers[widget.id] ?? 0;
    if (widget.id !== raised) return own * 2 + 1;
    const covering = widgets
        .filter((other) => other.id !== widget.id && intersects(other, widget))
        .map((other) => layers[other.id] ?? 0);
    const top = Math.max(-1, ...covering);
    return top >= own ? top * 2 + 2 : own * 2 + 1;
}

function canScrollWithin(target: EventTarget | null, container: Element, dx: number, dy: number): boolean {
    for (let node = target instanceof Element ? target : null; node; node = node.parentElement) {
        if (node instanceof HTMLElement) {
            const style = getComputedStyle(node);
            if (dy && /auto|scroll/.test(style.overflowY)
                && (dy < 0 ? node.scrollTop > 0 : node.scrollTop + node.clientHeight < node.scrollHeight - 1)) return true;
            if (dx && /auto|scroll/.test(style.overflowX)
                && (dx < 0 ? node.scrollLeft > 0 : node.scrollLeft + node.clientWidth < node.scrollWidth - 1)) return true;
        }
        if (node === container) break;
    }
    return false;
}

type Tool = 'pen' | 'select' | 'pan' | 'region' | 'text' | ShapeKind;

const SHAPE_TOOLS: { kind: ShapeKind; title: string; icon: LucideIcon }[] = [
    { kind: 'line', title: 'Линия (с Shift — по горизонтали, вертикали или диагонали)', icon: Slash },
    { kind: 'arrow', title: 'Стрелка (с Shift — по горизонтали, вертикали или диагонали)', icon: MoveUpRight },
    { kind: 'rect', title: 'Прямоугольник (с Shift — квадрат): заливку, тень, надпись и заголовок можно задать после выбора', icon: Square },
    { kind: 'ellipse', title: 'Эллипс (с Shift — круг): заливку, тень и надпись можно задать после выбора', icon: Circle },
    { kind: 'triangle', title: 'Треугольник (с Shift — равные ширина и высота)', icon: Triangle },
];

const isShape = (tool: Tool): tool is ShapeKind => SHAPE_TOOLS.some((shape) => shape.kind === tool);
const isBox = (tool: Tool): tool is 'rect' | 'ellipse' => tool === 'rect' || tool === 'ellipse';
const draws = (tool: Tool) => tool === 'pen' || (isShape(tool) && !isBox(tool));
type HistoryEntry =
    | { kind: 'add'; objects: Obj[] }
    | { kind: 'delete'; objects: Obj[] }
    | { kind: 'update'; before: Obj[]; after: Obj[] }
    | { kind: 'layer'; ids: string[]; before: string | null; back: { id: string; before: string | null }[] };

type LayerMove = 'front' | 'forward' | 'backward' | 'back';

const HISTORY_LIMIT = 100;
const copy = <T,>(value: T): T => JSON.parse(JSON.stringify(value));
type View = { x: number; y: number; scale: number };
type Cursor = { x: number; y: number; name: string; color: string };
type Viewport = { x: number; y: number; w: number; h: number; color: string };
type ViewRect = { x: number; y: number; w: number; h: number };

const EDGE_MARGIN = 22;

// Курсор за краем экрана: метка на краю по лучу из центра, стрелка смотрит на курсор.
function edgeMarker(sx: number, sy: number, w: number, h: number): { x: number; y: number; angle: number } | null {
    if (sx >= 0 && sy >= 0 && sx <= w && sy <= h) return null;
    const cx = w / 2;
    const cy = h / 2;
    const dx = sx - cx;
    const dy = sy - cy;
    const t = Math.min(
        dx ? Math.max(0, cx - EDGE_MARGIN) / Math.abs(dx) : Infinity,
        dy ? Math.max(0, cy - EDGE_MARGIN) / Math.abs(dy) : Infinity,
    );
    return { x: cx + dx * t, y: cy + dy * t, angle: Math.atan2(dy, dx) };
}

const SECRET_NEW_KEY = 'board-secret-new-widgets';
const SPAWN_GAP = 40;
const REGION_MIN = 20;
const FOCUS_PAD = 60;
const HIGHLIGHT_MS = 2500;
const PASTE_STEP = 24;
const VECTOR_PX = 160;
const VIEWPORT_MS = 80;

function normalRect(m: { x0: number; y0: number; x1: number; y1: number }): CustomRect {
    return { x: Math.min(m.x0, m.x1), y: Math.min(m.y0, m.y1), w: Math.abs(m.x1 - m.x0), h: Math.abs(m.y1 - m.y0) };
}

export default function Whiteboard({ lessonId, focusRegion, local, header }: { lessonId?: number; focusRegion?: number | null; local?: LocalBoard; header?: React.ReactNode }) {
    const localRef = useRef(local);
    localRef.current = local;
    const isLocal = !!local;
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    const imageInputRef = useRef<HTMLInputElement>(null);
    const wsRef = useRef<WebSocket | null>(null);

    const objectsRef = useRef<Obj[]>([]);
    const viewRef = useRef<View>({ x: 0, y: 0, scale: 1 });
    const drawingRef = useRef<LineObj | null>(null);
    const strokeRef = useRef<{ tool: 'pen' | ShapeKind; start: Point; last: Point; shift: boolean; follow: Point } | null>(null);
    const dragRef = useRef<{ ids: string[]; lastX: number; lastY: number; originals: Obj[] } | null>(null);
    const panRef = useRef<{ sx: number; sy: number; ox: number; oy: number } | null>(null);
    const marqueeRef = useRef<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
    const regionDragRef = useRef<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
    const textDragRef = useRef<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
    const textLayerRef = useRef<TextLayerUpdate | null>(null);
    const textEditorRef = useRef<HTMLDivElement>(null);
    const editingRef = useRef<{ id: string; before: TextObj | null } | null>(null);
    const toolBeforeRegion = useRef<Tool>('pen');
    const focusedRef = useRef<number | null>(null);
    const selectedRef = useRef<Set<string>>(new Set());
    const resizeRef = useRef<{ ax: number; ay: number; bw: number; bh: number; free: boolean; originals: Record<string, Obj> } | null>(null);
    const boxDraftRef = useRef<{ kind: 'rect' | 'ellipse'; x0: number; y0: number; x1: number; y1: number; shift: boolean } | null>(null);
    const propEditRef = useRef<DrawObj[] | null>(null);
    const propTextRef = useRef<HTMLTextAreaElement>(null);
    const svgInputRef = useRef<HTMLInputElement>(null);
    const frameRef = useRef<{ id: string; edge: 'left' | 'right'; startX: number; original: TextObj } | null>(null);
    const fontEditRef = useRef<TextObj[] | null>(null);
    const imgCache = useRef<Map<string, HTMLImageElement>>(new Map());
    const lastCursor = useRef(0);
    const undoRef = useRef<HistoryEntry[]>([]);
    const redoRef = useRef<HistoryEntry[]>([]);
    const chromeRef = useRef<HTMLCanvasElement>(null);
    const layerHostRef = useRef<HTMLDivElement>(null);
    const layerCanvases = useRef<HTMLCanvasElement[]>([]);
    const fontRangeRef = useRef<Range | null>(null);
    const colorInputRef = useRef<HTMLInputElement>(null);
    const colorRangeRef = useRef<Range | null>(null);
    const pointerRef = useRef<{ x: number; y: number } | null>(null);
    const pasteRef = useRef<{ x: number; y: number; times: number } | null>(null);
    const originRef = useRef(lessonId != null ? `lesson:${lessonId}` : `local:${newId()}`);

    const [view, setViewState] = useState<View>({ x: 0, y: 0, scale: 1 });
    const [tool, setTool] = useState<Tool>('pen');
    const [color, setColor] = useState('#111827');
    const [size, setSize] = useState(3);
    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
    const [cursors, setCursors] = useState<Record<string, Cursor>>({});
    const [viewports, setViewports] = useState<Record<string, Viewport>>({});
    const viewportTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const lastViewport = useRef(0);
    const [boxSize, setBoxSize] = useState({ w: 0, h: 0 });
    const viewFrameRef = useRef<number | null>(null);
    const placedRef = useRef(new Map<HTMLElement, [number, number]>());
    const placeWidget = useCallback<PlaceFn>((element, x, y) => {
        placedRef.current.set(element, [x, y]);
        element.style.transform = placement(x, y, viewRef.current);
        return () => { placedRef.current.delete(element); };
    }, []);
    useEffect(() => () => { if (viewFrameRef.current != null) cancelAnimationFrame(viewFrameRef.current); }, []);
    const lockRef = useRef<ViewRect | null>(null);
    const [viewLocked, setViewLocked] = useState(false);
    const holdingRef = useRef(false);
    const [holding, setHolding] = useState(false);
    const [connected, setConnected] = useState(false);
    const [widgets, setWidgets] = useState<WidgetObj[]>([]);
    const [raisedWidget, setRaisedWidget] = useState<string | null>(null);
    const [widgetLayers, setWidgetLayers] = useState<Record<string, number>>({});
    const toolSettledRef = useRef(false);
    const redrawRef = useRef<() => void>(() => {});
    const widgetPressRef = useRef<(id: string, e: React.PointerEvent<HTMLElement>) => boolean>(() => false);
    const [lessonActive, setLessonActive] = useState(false);
    const isTeacher = useAuthStore((s) => s.user?.role === 'teacher');
    const [secretNew, setSecretNewState] = useState(false);
    const secretNewRef = useRef(false);
    const [regions, setRegions] = useState<CustomProblem[]>([]);
    const [pendingRegion, setPendingRegion] = useState<CustomRect | null>(null);
    const [highlight, setHighlight] = useState<number | null>(null);
    const homeworkPulse = useSyncStore((s) => s.homework);
    const homework = useHomeworkFlags(useViewedUserId());
    const [editingText, setEditingText] = useState<string | null>(null);
    const [elementMenu, setElementMenu] = useState(false);
    const [savedElements, setSavedElements] = useState<BoardElement[]>([]);
    const [, setPropsTick] = useState(0);

    useEffect(() => {
        if (isTeacher) fetchBoardElements().then(setSavedElements);
    }, [isTeacher]);

    const loadRegions = useCallback(() => {
        if (lessonId != null) fetchCustomProblems(lessonId).then(setRegions);
    }, [lessonId]);

    useEffect(() => { loadRegions(); }, [loadRegions, homeworkPulse]);

    const adoptRegion = (result: CustomProblem | string) => {
        if (typeof result === 'string') {
            alert(result);
            loadRegions();
            return;
        }
        setRegions((list) => list.some((r) => r.id === result.id)
            ? list.map((r) => (r.id === result.id ? result : r))
            : [...list, result]);
    };

    const patchRegion = (id: number, patch: Parameters<typeof updateCustomProblem>[1]) => {
        setRegions((list) => list.map((r) => (r.id === id ? { ...r, ...patch } : r)));
        updateCustomProblem(id, patch).then(adoptRegion);
    };

    const createRegion = async (title: string) => {
        const rect = pendingRegion;
        setPendingRegion(null);
        setTool(toolBeforeRegion.current);
        if (rect && lessonId != null) adoptRegion(await createCustomProblem(lessonId, title, rect));
    };

    const moveRegion = async (region: CustomProblem) => {
        adoptRegion(await moveCustomProblem(region.id, region.zone === 'homework' ? 'lesson' : 'homework'));
    };

    const removeRegion = async (region: CustomProblem) => {
        if (!confirm(`Удалить свою задачу «${region.title}»? Она исчезнет и из панели уроков, а нарисованное в области останется на доске.`)) return;
        if (await deleteCustomProblem(region.id)) setRegions((list) => list.filter((r) => r.id !== region.id));
        else loadRegions();
    };

    const chooseTool = (next: Tool) => {
        commitText();
        if (next === 'region' && tool !== 'region') toolBeforeRegion.current = tool;
        setPendingRegion(null);
        toolSettledRef.current = true;
        setTool(next);
    };

    useEffect(() => {
        try {
            const stored = localStorage.getItem(SECRET_NEW_KEY) === '1';
            secretNewRef.current = stored;
            setSecretNewState(stored);
        } catch {
            /* без хранилища галочка просто не запоминается */
        }
    }, []);

    const setSecretNew = (value: boolean) => {
        secretNewRef.current = value;
        setSecretNewState(value);
        try {
            localStorage.setItem(SECRET_NEW_KEY, value ? '1' : '0');
        } catch {
            /* без хранилища галочка просто не запоминается */
        }
    };

    // Пока учитель держит вид ученика, сам ученик вид не меняет.
    // Вид меняется сколько угодно раз за кадр (колесо, жесты), а холст и React обновляются один раз — перед отрисовкой кадра.
    const setView = (v: View, force = false) => {
        if (lockRef.current && !force) return;
        viewRef.current = v;
        if (viewFrameRef.current != null) return;
        viewFrameRef.current = requestAnimationFrame(() => {
            viewFrameRef.current = null;
            redrawRef.current();
            flushSync(() => setViewState(viewRef.current));
        });
    };

    const fitView = (rect: ViewRect) => {
        const container = containerRef.current;
        if (!container || !container.clientWidth || !container.clientHeight) return;
        const scale = Math.min(8, Math.max(0.1, Math.min(container.clientWidth / rect.w, container.clientHeight / rect.h)));
        setView({
            scale,
            x: container.clientWidth / 2 - (rect.x + rect.w / 2) * scale,
            y: container.clientHeight / 2 - (rect.y + rect.h / 2) * scale,
        }, true);
    };
    const fitViewRef = useRef(fitView);
    fitViewRef.current = fitView;

    const applyLock = (rect: ViewRect | null) => {
        lockRef.current = rect;
        setViewLocked(!!rect);
        if (rect) fitViewRef.current(rect);
    };
    const applyLockRef = useRef(applyLock);
    applyLockRef.current = applyLock;
    const setSel = (s: Set<string>) => { flushPropEdit(); selectedRef.current = s; setSelectedIds(s); };

    const syncWidgets = useCallback(() => {
        const next = objectsRef.current.filter((o): o is WidgetObj => o.type === 'widget');
        setWidgets((prev) => (prev.length === next.length && prev.every((w, i) => w === next[i]) ? prev : next));
    }, []);

    const send = useCallback((msg: unknown) => {
        const board = localRef.current;
        if (board) {
            const type = (msg as { type?: string }).type;
            if (type && ['add', 'update', 'patch', 'delete', 'clear', 'move_layer'].includes(type)) {
                queueMicrotask(() => board.onChange(
                    objectsRef.current.filter((o): o is DrawObj => o.type !== 'widget'),
                ));
            }
            return;
        }
        const ws = wsRef.current;
        if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
    }, []);

    const ownRect = useCallback((): ViewRect | null => {
        const container = containerRef.current;
        if (!container || !container.clientWidth || !container.clientHeight) return null;
        const { x, y, scale } = viewRef.current;
        return { x: -x / scale, y: -y / scale, w: container.clientWidth / scale, h: container.clientHeight / scale };
    }, []);

    const sendViewport = useCallback(() => {
        const container = containerRef.current;
        const teacher = useAuthStore.getState().user?.role === 'teacher';
        if (localRef.current || !container || (teacher && !holdingRef.current)) return;
        const flush = () => {
            viewportTimer.current = null;
            lastViewport.current = performance.now();
            const rect = ownRect();
            if (!rect) return;
            if (!teacher) send({ type: 'viewport', ...rect });
            else if (holdingRef.current) send({ type: 'view_lock', active: true, ...rect });
        };
        if (viewportTimer.current) return;
        const wait = VIEWPORT_MS - (performance.now() - lastViewport.current);
        if (wait <= 0) flush();
        else viewportTimer.current = setTimeout(flush, wait);
    }, [send]);

    useEffect(() => { sendViewport(); }, [view, sendViewport]);

    const bringStudent = () => {
        const rect = ownRect();
        if (rect) send({ type: 'view_bring', ...rect });
    };

    const toggleHolding = () => {
        const next = !holdingRef.current;
        holdingRef.current = next;
        setHolding(next);
        const rect = ownRect();
        if (next && rect) send({ type: 'view_lock', active: true, ...rect });
        else send({ type: 'view_lock', active: false });
    };
    useEffect(() => () => { if (viewportTimer.current) clearTimeout(viewportTimer.current); }, []);

    const channel = useMemo(() => new BoardChannel(send), [send]);
    const channelValue = useMemo(() => ({ channel, connected, lessonActive }), [channel, connected, lessonActive]);

    const patchWidget = useCallback((id: string, fields: WidgetPatch, publish = true) => {
        objectsRef.current = objectsRef.current.map((o) => (o.id === id ? { ...o, ...fields } as Obj : o));
        syncWidgets();
        if ('x' in fields || 'y' in fields || 'w' in fields || 'h' in fields) redrawRef.current();
        if (publish) send({ type: 'patch', id, fields });
    }, [send, syncWidgets]);

    const record = useCallback((entry: HistoryEntry) => {
        undoRef.current = [...undoRef.current.slice(1 - HISTORY_LIMIT), entry];
        redoRef.current = [];
    }, []);

    const snapshot = useCallback((o: Obj): Obj => {
        if (o.type !== 'widget') return copy(o);
        const code = channel.codeOf(o.id);
        return copy(code === undefined ? o : { ...o, code } as Obj);
    }, [channel]);

    const spawnWidget = useCallback<SpawnFn>((sourceId, state, spawnKind) => {
        const source = objectsRef.current.find((o): o is WidgetObj => o.id === sourceId && o.type === 'widget');
        if (!source) return;
        const kind = spawnKind ?? source.kind;
        const { w, h } = kind === source.kind ? source : WIDGET_SIZES[kind];
        const others = objectsRef.current.filter((o): o is WidgetObj => o.type === 'widget');
        const overlaps = (x: number) => others.some((o) =>
            x < o.x + o.w && o.x < x + w && source.y < o.y + o.h && o.y < source.y + h);
        let x = source.x + source.w + SPAWN_GAP;
        for (let i = 0; i < 20 && overlaps(x); i++) x += w + SPAWN_GAP;
        const widget = {
            id: newId(),
            type: 'widget',
            kind,
            x,
            y: source.y,
            w,
            h,
            state: { ...state, rev: undefined },
            ...(secretNewRef.current && SECRET_KINDS.includes(kind) ? { secret: true } : {}),
        } as WidgetObj;
        objectsRef.current = [...objectsRef.current, widget];
        syncWidgets();
        setRaisedWidget(widget.id);
        toolSettledRef.current = true;
        setTool('select');
        send({ type: 'add', object: widget });
        record({ kind: 'add', objects: [copy(widget)] });
        if (kind !== source.kind) revealRectRef.current(widget);
        redrawRef.current();
    }, [send, syncWidgets, record]);

    const getScale = useCallback(() => viewRef.current.scale, []);

    // Виджет задания ведёт один свой виджет задачи: он стоит прямо под ним, следующий выбор открывается в нём же.
    const openFromTask = useCallback((sourceId: string, state: ProblemWidgetState, height: number) => {
        const source = objectsRef.current.find((o): o is WidgetObj => o.id === sourceId && o.type === 'widget' && o.kind === 'task');
        if (!source || source.kind !== 'task') return;
        const linked = source.state.linked
            ? objectsRef.current.find((o): o is WidgetObj => o.id === source.state.linked && o.type === 'widget' && o.kind === 'problem')
            : undefined;
        if (linked && linked.kind === 'problem') {
            const next: ProblemWidgetState = { ...linked.state, ...state };
            if (!state.filter) delete next.filter;
            patchWidget(linked.id, { state: next });
            setRaisedWidget(linked.id);
            return;
        }
        const { w, h } = WIDGET_SIZES.problem;
        const widget = {
            id: newId(),
            type: 'widget',
            kind: 'problem',
            x: source.x,
            y: source.y + height + SPAWN_GAP / 2,
            w,
            h,
            state,
            ...(secretNewRef.current ? { secret: true } : {}),
        } as WidgetObj;
        objectsRef.current = [...objectsRef.current, widget];
        setRaisedWidget(widget.id);
        send({ type: 'add', object: widget });
        record({ kind: 'add', objects: [copy(widget)] });
        patchWidget(source.id, { state: { ...source.state, linked: widget.id } });
        redrawRef.current();
    }, [send, record, patchWidget]);

    const deleteWidget = useCallback((id: string) => {
        const widget = objectsRef.current.find((o) => o.id === id);
        if (widget) record({ kind: 'delete', objects: [snapshot(widget)] });
        objectsRef.current = objectsRef.current.filter((o) => o.id !== id);
        syncWidgets();
        redrawRef.current();
        send({ type: 'delete', id });
    }, [send, syncWidgets, record, snapshot]);

    const getImg = (src: string): HTMLImageElement | null => {
        const cached = imgCache.current.get(src);
        if (cached) return cached.complete ? cached : null;
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => redraw();
        img.src = src;
        imgCache.current.set(src, img);
        return null;
    };

    const selectionBBox = (): { x: number; y: number; w: number; h: number } | null => {
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, any = false;
        for (const o of objectsRef.current) {
            if (!selectedRef.current.has(o.id)) continue;
            const b = bbox(o);
            if (!b) continue;
            any = true;
            x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y);
            x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h);
        }
        return any ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
    };

    const soleSelectedText = (): TextObj | null => {
        if (selectedRef.current.size !== 1) return null;
        const [id] = selectedRef.current;
        return objectsRef.current.find((o): o is TextObj => o.id === id && o.type === 'text') ?? null;
    };

    const redraw = () => {
        const canvas = canvasRef.current;
        const base = canvas?.getContext('2d');
        const chrome = chromeRef.current;
        const ctx = chrome?.getContext('2d');
        const host = layerHostRef.current;
        if (!canvas || !base || !chrome || !ctx || !host) return;
        const { x, y, scale } = viewRef.current;
        // Виджеты двигаются вместе с холстом в том же кадре. Меняется только transform самого виджета:
        // переменная на общем слое пересчитывала бы стили всего, что внутри виджетов.
        placedRef.current.forEach(([px, py], element) => {
            element.style.transform = placement(px, py, viewRef.current);
        });
        const prepare = (target: HTMLCanvasElement, context: CanvasRenderingContext2D) => {
            if (target.width !== canvas.width) target.width = canvas.width;
            if (target.height !== canvas.height) target.height = canvas.height;
            context.setTransform(1, 0, 0, 1, 0, 0);
            context.clearRect(0, 0, canvas.width, canvas.height);
            context.setTransform(scale, 0, 0, scale, x, y);
        };
        prepare(canvas, base);

        // grid background
        const grid = 40;
        const x0 = -x / scale, y0 = -y / scale;
        const x1 = (canvas.width - x) / scale, y1 = (canvas.height - y) / scale;
        base.strokeStyle = '#eef0f3';
        base.lineWidth = 1 / scale;
        base.beginPath();
        for (let gx = Math.floor(x0 / grid) * grid; gx <= x1; gx += grid) { base.moveTo(gx, y0); base.lineTo(gx, y1); }
        for (let gy = Math.floor(y0 / grid) * grid; gy <= y1; gy += grid) { base.moveTo(x0, gy); base.lineTo(x1, gy); }
        base.stroke();

        const drawLine = (c: CanvasRenderingContext2D, o: LineObj) => {
            if (o.points.length === 0) return;
            c.strokeStyle = o.color;
            c.lineWidth = o.width;
            c.lineCap = 'round';
            c.lineJoin = 'round';
            c.setLineDash(o.dash ? [o.width * 2, o.width * 2.5] : []);
            c.beginPath();
            tracePath(o.points, {
                move: (px, py) => c.moveTo(px, py),
                line: (px, py) => c.lineTo(px, py),
                quad: (cx, cy, px, py) => c.quadraticCurveTo(cx, cy, px, py),
            });
            c.stroke();
            c.setLineDash([]);
        };

        const { layers, htmlLayer } = layoutLayers(objectsRef.current, {
            x: -x / scale, y: -y / scale, w: canvas.width / scale, h: canvas.height / scale,
        });
        layers.forEach((objects, index) => {
            let context = base;
            if (index > 0) {
                let layer = layerCanvases.current[index - 1];
                if (!layer) {
                    layer = document.createElement('canvas');
                    layer.className = 'absolute inset-0 pointer-events-none';
                    layer.style.zIndex = String(index * 2);
                    host.appendChild(layer);
                    layerCanvases.current[index - 1] = layer;
                }
                context = layer.getContext('2d')!;
                prepare(layer, context);
            }
            for (const o of objects) {
                if (o.type === 'line') drawLine(context, o);
                else if (o.type === 'shape') drawShape(context, o);
                else if (o.type === 'vector') drawVector(context, o);
                else {
                    const img = getImg(o.src);
                    if (img) context.drawImage(img, o.x, o.y, o.w, o.h);
                }
            }
        });
        layerCanvases.current.splice(layers.length - 1).forEach((layer) => layer.remove());

        prepare(chrome, ctx);
        if (drawingRef.current) drawLine(ctx, drawingRef.current);
        const draft = draftBox();
        if (draft) drawShape(ctx, draft);

        if (selectedRef.current.size) {
            ctx.strokeStyle = '#2563eb';
            ctx.lineWidth = 1.5 / scale;
            ctx.setLineDash([6 / scale, 4 / scale]);
            for (const o of objectsRef.current) {
                if (!selectedRef.current.has(o.id)) continue;
                const b = bbox(o);
                if (b) ctx.strokeRect(b.x - 4 / scale, b.y - 4 / scale, b.w + 8 / scale, b.h + 8 / scale);
            }
            ctx.setLineDash([]);
        }

        if (selectedRef.current.size >= 1) {
            const gb = selectionBBox();
            if (gb) {
                const hs = 7 / scale;
                const corners = [[gb.x, gb.y], [gb.x + gb.w, gb.y], [gb.x, gb.y + gb.h], [gb.x + gb.w, gb.y + gb.h]];
                ctx.fillStyle = '#fff';
                ctx.strokeStyle = '#2563eb';
                ctx.lineWidth = 1.5 / scale;
                for (const [cx, cy] of corners) {
                    ctx.fillRect(cx - hs, cy - hs, hs * 2, hs * 2);
                    ctx.strokeRect(cx - hs, cy - hs, hs * 2, hs * 2);
                }
                const text = soleSelectedText();
                if (text) {
                    const bh = Math.min(gb.h / 2, 18 / scale);
                    for (const ex of [gb.x, gb.x + gb.w]) {
                        ctx.fillRect(ex - hs / 2, gb.y + gb.h / 2 - bh / 2, hs, bh);
                        ctx.strokeRect(ex - hs / 2, gb.y + gb.h / 2 - bh / 2, hs, bh);
                    }
                }
            }
        }

        if (marqueeRef.current) {
            const m = marqueeRef.current;
            const rx = Math.min(m.x0, m.x1), ry = Math.min(m.y0, m.y1);
            const rw = Math.abs(m.x1 - m.x0), rh = Math.abs(m.y1 - m.y0);
            ctx.fillStyle = 'rgba(37,99,235,0.10)';
            ctx.fillRect(rx, ry, rw, rh);
            ctx.strokeStyle = '#2563eb';
            ctx.lineWidth = 1 / scale;
            ctx.strokeRect(rx, ry, rw, rh);
        }

        textLayerRef.current?.(
            objectsRef.current.filter((o): o is TextObj => o.type === 'text'),
            viewRef.current,
            htmlLayer,
        );
        const placed = objectsRef.current.filter((o) => o.type === 'widget').map((o) => [o.id, htmlLayer[o.id] ?? 0] as const);
        setWidgetLayers((previous) => (
            placed.length === Object.keys(previous).length && placed.every(([id, layer]) => previous[id] === layer)
                ? previous
                : Object.fromEntries(placed)
        ));

        if (textDragRef.current) {
            const r = normalRect(textDragRef.current);
            ctx.strokeStyle = '#2563eb';
            ctx.lineWidth = 1.5 / scale;
            ctx.setLineDash([6 / scale, 4 / scale]);
            ctx.strokeRect(r.x, r.y, r.w, r.h);
            ctx.setLineDash([]);
        }

        if (regionDragRef.current) {
            const r = normalRect(regionDragRef.current);
            ctx.fillStyle = 'rgba(245,158,11,0.10)';
            ctx.fillRect(r.x, r.y, r.w, r.h);
            ctx.strokeStyle = '#f59e0b';
            ctx.lineWidth = 2 / scale;
            ctx.setLineDash([8 / scale, 5 / scale]);
            ctx.strokeRect(r.x, r.y, r.w, r.h);
            ctx.setLineDash([]);
        }
    };

    redrawRef.current = redraw;

    // Canvas sizing
    useEffect(() => {
        const canvas = canvasRef.current;
        const container = containerRef.current;
        if (!canvas || !container) return;
        const resize = () => {
            canvas.width = container.clientWidth;
            canvas.height = container.clientHeight;
            setBoxSize({ w: container.clientWidth, h: container.clientHeight });
            if (lockRef.current) fitViewRef.current(lockRef.current);
            redraw();
            sendViewport();
        };
        resize();
        const ro = new ResizeObserver(resize);
        ro.observe(container);
        const repaint = () => redrawRef.current();
        document.fonts?.addEventListener?.('loadingdone', repaint);
        return () => {
            ro.disconnect();
            document.fonts?.removeEventListener?.('loadingdone', repaint);
        };
    }, []);

    // WebSocket
    useEffect(() => {
        const board = localRef.current;
        if (board) {
            objectsRef.current = copy(board.objects);
            setConnected(true);
            setLessonActive(true);
            redraw();
            return;
        }
        const ws = new WebSocket(`${WS_URL}/ws/board/${lessonId}`);
        wsRef.current = ws;
        ws.onclose = () => {
            setConnected(false);
            if (lockRef.current) applyLockRef.current(null);
        };
        ws.onmessage = (e) => {
            const m = JSON.parse(e.data);
            switch (m.type) {
                case 'state':
                    objectsRef.current = m.objects ?? [];
                    if (!toolSettledRef.current && objectsRef.current.some((o) => o.type === 'widget')) setTool('select');
                    toolSettledRef.current = true;
                    setLessonActive(!!m.lessonActive);
                    setConnected(true);
                    if (useAuthStore.getState().user?.role === 'teacher') {
                        if (holdingRef.current) sendViewport();
                    } else {
                        applyLockRef.current(m.viewLock ?? null);
                    }
                    sendViewport();
                    break;
                case 'add':
                    objectsRef.current = [...objectsRef.current, m.object];
                    if (m.object.type === 'widget' && useAuthStore.getState().user?.role !== 'teacher' && !drawingRef.current) {
                        setTool('select');
                        revealRectRef.current(m.object);
                    }
                    break;
                case 'update':
                    objectsRef.current = objectsRef.current.map((o) => (o.id === m.object.id ? m.object : o));
                    break;
                case 'patch':
                    objectsRef.current = objectsRef.current.map((o) => (o.id === m.id ? { ...o, ...m.fields } : o));
                    break;
                case 'delete':
                    objectsRef.current = objectsRef.current.filter((o) => o.id !== m.id);
                    break;
                case 'clear':
                    objectsRef.current = [];
                    break;
                case 'move_layer':
                    objectsRef.current = moveBefore(objectsRef.current, m.ids, m.before ?? null);
                    break;
                case 'code_doc':
                case 'code_updates':
                case 'widget_event':
                    channel.dispatch(m);
                    return;
                case 'lesson_state':
                    setLessonActive(!!m.active);
                    return;
                case 'view_bring':
                    fitViewRef.current(m);
                    return;
                case 'view_lock':
                    applyLockRef.current(m.active ? { x: m.x, y: m.y, w: m.w, h: m.h } : null);
                    return;
                case 'cursor':
                    setCursors((p) => ({ ...p, [m.clientId]: { x: m.x, y: m.y, name: m.name, color: m.color } }));
                    return;
                case 'viewport':
                    setViewports((p) => ({ ...p, [m.clientId]: { x: m.x, y: m.y, w: m.w, h: m.h, color: m.color } }));
                    return;
                case 'peer_join':
                    sendViewport();
                    return;
                case 'peer_leave':
                    setCursors((p) => { const n = { ...p }; delete n[m.clientId]; return n; });
                    setViewports((p) => { const n = { ...p }; delete n[m.clientId]; return n; });
                    return;
                default:
                    return;
            }
            syncWidgets();
            redraw();
        };
        return () => ws.close();
    }, [lessonId, syncWidgets, channel]);

    useEffect(() => {
        const rect = localRef.current?.fitRect;
        const canvas = canvasRef.current;
        if (!rect || !canvas || !canvas.width) return;
        const fit = Math.min((canvas.width - 2 * FOCUS_PAD) / rect.w, (canvas.height - 2 * FOCUS_PAD) / rect.h);
        const scale = Math.min(4, Math.max(0.1, fit));
        setView({ x: canvas.width / 2 - (rect.x + rect.w / 2) * scale, y: canvas.height / 2 - (rect.y + rect.h / 2) * scale, scale });
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    const startEditText = (id: string) => {
        const text = objectsRef.current.find((o): o is TextObj => o.id === id && o.type === 'text');
        if (!text) return;
        editingRef.current = { id, before: copy(text) };
        setSel(new Set());
        setEditingText(id);
        redraw();
    };

    function commitText() {
        const editing = editingRef.current;
        if (!editing) return;
        editingRef.current = null;
        setEditingText(null);
        const current = objectsRef.current.find((o): o is TextObj => o.id === editing.id && o.type === 'text');
        if (!current) return;
        const raw = textEditorRef.current ? editorHtml(textEditorRef.current) : current.html;
        const html = isLocal ? raw : sanitizeRichHtml(raw);
        if (textIsEmpty(html)) {
            objectsRef.current = objectsRef.current.filter((o) => o.id !== editing.id);
            if (editing.before) {
                send({ type: 'delete', id: editing.id });
                record({ kind: 'delete', objects: [editing.before] });
            }
            redraw();
            return;
        }
        const next: TextObj = { ...current, html };
        objectsRef.current = objectsRef.current.map((o) => (o.id === next.id ? next : o));
        if (!editing.before) {
            send({ type: 'add', object: next });
            record({ kind: 'add', objects: [copy(next)] });
        } else if (['html', 'color', 'x', 'w', 'scale'].some((key) => editing.before![key as keyof TextObj] !== next[key as keyof TextObj])) {
            send({ type: 'update', object: next });
            record({ kind: 'update', before: [editing.before], after: [copy(next)] });
        }
        redraw();
    }

    if (local?.flushRef) local.flushRef.current = commitText;

    const measureText = useCallback((id: string, height: number) => {
        const text = objectsRef.current.find((o): o is TextObj => o.id === id && o.type === 'text');
        if (!text || Math.abs(text.h - height) < 0.5) return;
        text.h = height;
        redraw();
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    const frameText = useCallback((id: string, x: number, w: number) => {
        objectsRef.current = objectsRef.current.map((o) => (o.id === id && o.type === 'text' ? { ...o, x, w } : o));
        redraw();
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    const textFontPx = (): number | null => {
        const editing = editingRef.current;
        const text = editing
            ? objectsRef.current.find((o): o is TextObj => o.id === editing.id && o.type === 'text')
            : objectsRef.current.find((o): o is TextObj => o.type === 'text' && selectedRef.current.has(o.id));
        return text ? fontPx(text) : null;
    };

    const keepSelectionForFont = useCallback(() => {
        fontRangeRef.current = editorSelection()?.cloneRange() ?? null;
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    const sizeSelection = (range: Range, px: number) => {
        const editor = textEditorRef.current;
        const editing = editingRef.current;
        const text = editing && objectsRef.current.find((o): o is TextObj => o.id === editing.id && o.type === 'text');
        if (!editor || !text || !editor.contains(range.commonAncestorContainer)) return;
        const start = range.startContainer;
        const startElement = start instanceof Element ? start : start.parentElement;
        const unchanged = startElement && Math.round(parseFloat(getComputedStyle(startElement).fontSize) * text.scale) === px;
        if (unchanged && !editorSelection()) return;
        editor.focus();
        const selection = window.getSelection();
        selection?.removeAllRanges();
        selection?.addRange(range);
        document.execCommand('styleWithCSS', false, 'false');
        document.execCommand('fontSize', false, '7');
        const size = `${Math.round((px / text.scale) * 100) / 100}px`;
        const spans = Array.from(editor.querySelectorAll('font[size="7"]')).map((font) => {
            const span = document.createElement('span');
            span.style.fontSize = size;
            span.append(...Array.from(font.childNodes));
            span.querySelectorAll<HTMLElement>('[style]').forEach((inner) => {
                inner.style.fontSize = '';
                if (!inner.getAttribute('style')?.trim()) inner.removeAttribute('style');
            });
            font.replaceWith(span);
            return span;
        });
        if (!spans.length) return;
        const next = document.createRange();
        const lastSpan = spans[spans.length - 1];
        next.setStart(spans[0], 0);
        next.setEnd(lastSpan, lastSpan.childNodes.length);
        selection?.removeAllRanges();
        selection?.addRange(next);
    };

    const setTextFont = useCallback((px: number, final: boolean) => {
        const scale = scaleForFont(px);
        const editing = editingRef.current;
        if (editing) {
            const range = editorSelection() ?? fontRangeRef.current;
            if (range) {
                if (!final) return;
                fontRangeRef.current = null;
                sizeSelection(range, px);
                return;
            }
            objectsRef.current = objectsRef.current.map((o) => (o.id === editing.id && o.type === 'text' ? { ...o, scale } : o));
            redraw();
            return;
        }
        const texts = objectsRef.current.filter((o): o is TextObj => o.type === 'text' && selectedRef.current.has(o.id));
        if (!texts.length) return;
        if (!fontEditRef.current) fontEditRef.current = texts.map(copy);
        if (texts.some((t) => t.scale !== scale)) {
            const after = texts.map((t) => ({ ...t, scale }));
            objectsRef.current = objectsRef.current.map((o) => after.find((t) => t.id === o.id) ?? o);
            after.forEach((t) => send({ type: 'update', object: t }));
            redraw();
        }
        if (!final) return;
        const before = fontEditRef.current;
        fontEditRef.current = null;
        const after = objectsRef.current.filter((o): o is TextObj => before.some((t) => t.id === o.id)).map(copy);
        if (JSON.stringify(before) !== JSON.stringify(after)) record({ kind: 'update', before, after });
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    const textEdgeAt = (wx: number, wy: number): 'left' | 'right' | null => {
        const text = soleSelectedText();
        if (!text) return null;
        const b = bbox(text)!;
        const hs = 9 / viewRef.current.scale;
        const corner = Math.min(hs, b.h / 3);
        if (wy < b.y + corner || wy > b.y + b.h - corner) return null;
        if (Math.abs(wx - b.x) <= hs) return 'left';
        if (Math.abs(wx - (b.x + b.w)) <= hs) return 'right';
        return null;
    };

    const registerTextLayer = useCallback((update: TextLayerUpdate | null) => {
        textLayerRef.current = update;
        if (update) redraw();
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    const editorSelection = (): Range | null => {
        const editor = textEditorRef.current;
        const selection = window.getSelection();
        if (!editor || !selection?.rangeCount || selection.isCollapsed) return null;
        if (!editor.contains(selection.anchorNode) || !editor.contains(selection.focusNode)) return null;
        return selection.getRangeAt(0);
    };

    const tintSelection = (next: string) => {
        document.execCommand('styleWithCSS', false, 'true');
        document.execCommand('foreColor', false, next);
    };

    const pickColor = (next: string) => {
        setColor(next);
        const editing = editingRef.current;
        if (editing) {
            if (editorSelection()) {
                tintSelection(next);
                return;
            }
            if (textEditorRef.current) dropInlineColors(textEditorRef.current);
            objectsRef.current = objectsRef.current.map((o) => (o.id === editing.id && o.type === 'text' ? { ...o, color: next } : o));
            redraw();
            return;
        }
        const texts = objectsRef.current.filter((o): o is TextObj => o.type === 'text' && selectedRef.current.has(o.id));
        if (texts.length) {
            const before = texts.map(copy);
            const after = texts.map((t) => ({ ...t, color: next, html: withoutInlineColors(t.html) }));
            objectsRef.current = objectsRef.current.map((o) => after.find((t) => t.id === o.id) ?? o);
            after.forEach((t) => send({ type: 'update', object: t }));
            record({ kind: 'update', before, after: after.map(copy) });
            redraw();
            return;
        }
        if (selectedDraw().some((o) => o.type === 'line' || o.type === 'shape')) {
            editSelected((o) => (o.type === 'line' ? { ...o, color: next } : o.type === 'shape' ? { ...o, stroke: next } : o), true);
            return;
        }
        if (!draws(tool) && !isBox(tool)) chooseTool('pen');
    };

    // Системная палитра забирает фокус: выделение запоминается заранее, а цвет ложится на него при её закрытии.
    const keepSelectionForPalette = () => {
        colorRangeRef.current = editorSelection()?.cloneRange() ?? null;
    };

    const pickColorRef = useRef(pickColor);
    pickColorRef.current = pickColor;

    useEffect(() => {
        const input = colorInputRef.current;
        if (!input) return;
        const onPicked = () => {
            const range = colorRangeRef.current;
            colorRangeRef.current = null;
            const editor = textEditorRef.current;
            if (!range || !editor || !editor.contains(range.commonAncestorContainer)) return;
            editor.focus();
            const selection = window.getSelection();
            selection?.removeAllRanges();
            selection?.addRange(range);
            pickColorRef.current(input.value);
        };
        input.addEventListener('change', onPicked);
        return () => input.removeEventListener('change', onPicked);
    }, []);

    useEffect(() => {
        if (focusRegion == null || focusedRef.current === focusRegion) return;
        const region = regions.find((r) => r.id === focusRegion);
        const canvas = canvasRef.current;
        if (!region || !canvas || !canvas.width) return;
        focusedRef.current = focusRegion;
        const labelRoom = 30;
        const fit = Math.min((canvas.width - 2 * FOCUS_PAD) / region.w, (canvas.height - 2 * FOCUS_PAD - labelRoom) / region.h);
        const scale = Math.min(2, Math.max(0.1, fit));
        setView({
            x: canvas.width / 2 - (region.x + region.w / 2) * scale,
            y: (canvas.height + labelRoom) / 2 - (region.y + region.h / 2) * scale,
            scale,
        });
        setHighlight(region.id);
    }, [focusRegion, regions]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        if (highlight == null) return;
        const timer = setTimeout(() => setHighlight(null), HIGHLIGHT_MS);
        return () => clearTimeout(timer);
    }, [highlight]);

    const toWorld = (clientX: number, clientY: number) => {
        const r = canvasRef.current!.getBoundingClientRect();
        const { x, y, scale } = viewRef.current;
        return { x: (clientX - r.left - x) / scale, y: (clientY - r.top - y) / scale };
    };

    const handleAnchorAtBox = (wx: number, wy: number, b: { x: number; y: number; w: number; h: number }): { ax: number; ay: number } | null => {
        const hs = 9 / viewRef.current.scale;
        const map = [
            { cx: b.x, cy: b.y, ax: b.x + b.w, ay: b.y + b.h },
            { cx: b.x + b.w, cy: b.y, ax: b.x, ay: b.y + b.h },
            { cx: b.x, cy: b.y + b.h, ax: b.x + b.w, ay: b.y },
            { cx: b.x + b.w, cy: b.y + b.h, ax: b.x, ay: b.y },
        ];
        for (const m of map) {
            if (Math.abs(wx - m.cx) <= hs && Math.abs(wy - m.cy) <= hs) return { ax: m.ax, ay: m.ay };
        }
        return null;
    };

    const hitText = (wx: number, wy: number): TextObj | null => {
        for (let i = objectsRef.current.length - 1; i >= 0; i--) {
            const o = objectsRef.current[i];
            if (o.type !== 'text') continue;
            const b = bbox(o)!;
            if (wx >= b.x && wx <= b.x + b.w && wy >= b.y && wy <= b.y + b.h) return o;
        }
        return null;
    };

    const hitObject = (wx: number, wy: number): Obj | null => {
        const thresh = 6 / viewRef.current.scale;
        for (let i = objectsRef.current.length - 1; i >= 0; i--) {
            const o = objectsRef.current[i];
            if (o.type === 'widget') continue;
            if (o.type !== 'line') {
                const b = bbox(o)!;
                if (!(wx >= b.x - thresh && wx <= b.x + b.w + thresh && wy >= b.y - thresh && wy <= b.y + b.h + thresh)) continue;
                if (o.type !== 'shape' || o.kind === 'brace' || o.fill || o.text || o.title) return o;
                const edge = Math.max(thresh * 1.5, (o.strokeWidth ?? 2) + thresh);
                if (o.kind === 'ellipse') {
                    const rx = Math.max(b.w / 2, 1), ry = Math.max(b.h / 2, 1);
                    const d = Math.hypot((wx - b.x - b.w / 2) / rx, (wy - b.y - b.h / 2) / ry);
                    if (Math.abs(d - 1) <= edge / Math.min(rx, ry)) return o;
                } else if (!(wx > b.x + edge && wx < b.x + b.w - edge && wy > b.y + edge && wy < b.y + b.h - edge)) return o;
                continue;
            }
            const tol = Math.max(thresh, o.width / 2 + thresh);
            for (let j = 1; j < o.points.length; j++) {
                const [ax, ay] = o.points[j - 1];
                const [bx, by] = o.points[j];
                if (distToSeg(wx, wy, ax, ay, bx, by) <= tol) return o;
            }
        }
        return null;
    };

    const penSample = (line: LineObj, stroke: { follow: Point }, x: number, y: number, final: boolean) => {
        const [fx, fy] = stroke.follow;
        const k = final ? 1 : PEN_FOLLOW;
        const point: Point = [fx + (x - fx) * k, fy + (y - fy) * k];
        stroke.follow = point;
        const [lx, ly] = line.points[line.points.length - 1];
        if (Math.hypot(point[0] - lx, point[1] - ly) * viewRef.current.scale < (final ? 0.5 : PEN_STEP_PX)) return;
        line.points.push([Math.round(point[0] * 100) / 100, Math.round(point[1] * 100) / 100]);
    };

    const reshape = () => {
        const line = drawingRef.current;
        const stroke = strokeRef.current;
        if (!line || !stroke) return;
        if (stroke.tool === 'pen') {
            if (stroke.shift) {
                line.points = [stroke.start, snapDirection(stroke.start, stroke.last)];
                stroke.follow = line.points[1] as Point;
            }
        } else {
            line.points = shapePoints(stroke.tool, stroke.start, stroke.last, stroke.shift, line.width);
        }
        redraw();
    };

    function draftBox(): ShapeObj | null {
        const m = boxDraftRef.current;
        if (!m) return null;
        let w = Math.abs(m.x1 - m.x0), h = Math.abs(m.y1 - m.y0);
        if (m.shift) w = h = Math.max(w, h);
        return {
            id: newId(), type: 'shape', kind: m.kind,
            x: m.x1 < m.x0 ? m.x0 - w : m.x0, y: m.y1 < m.y0 ? m.y0 - h : m.y0, w, h,
            stroke: color, strokeWidth: size,
        };
    }

    function withGroups(ids: Iterable<string>): Set<string> {
        const picked = new Set(ids);
        const groups = new Set<string>();
        for (const o of objectsRef.current) {
            if (o.type !== 'widget' && o.group && picked.has(o.id)) groups.add(o.group);
        }
        if (groups.size) {
            for (const o of objectsRef.current) {
                if (o.type !== 'widget' && o.group && groups.has(o.group)) picked.add(o.id);
            }
        }
        return picked;
    }

    function flushPropEdit() {
        const before = propEditRef.current;
        if (!before) return;
        propEditRef.current = null;
        const after = objectsRef.current.filter((o) => before.some((b) => b.id === o.id)).map(copy);
        if (JSON.stringify(before) !== JSON.stringify(after)) record({ kind: 'update', before, after });
    }

    const selectedDraw = (): DrawObj[] => objectsRef.current.filter((o): o is DrawObj => o.type !== 'widget' && selectedRef.current.has(o.id));

    const editSelected = (change: (o: DrawObj) => DrawObj, final: boolean) => {
        const picked = selectedDraw();
        if (!picked.length) return;
        if (!propEditRef.current) propEditRef.current = picked.map(copy);
        const after = picked.map(change);
        objectsRef.current = objectsRef.current.map((o) => after.find((next) => next.id === o.id) ?? o);
        after.forEach((object) => send({ type: 'update', object }));
        setPropsTick((tick) => tick + 1);
        redraw();
        if (final) flushPropEdit();
    };

    const setGroup = (grouped: boolean) => {
        const picked = selectedDraw();
        if (grouped ? picked.length < 2 : !picked.some((o) => o.group)) return;
        const group = newId();
        editSelected((o) => {
            const { group: _old, ...rest } = o;
            return (grouped ? { ...rest, group } : rest) as DrawObj;
        }, true);
    };

    const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
        flushPropEdit();
        if (editingRef.current) {
            commitText();
            if (tool === 'text') return;
        }
        canvasRef.current?.setPointerCapture(e.pointerId);
        const isPan = tool === 'pan' || e.button === 1 || e.button === 2;
        if (isPan) {
            const v = viewRef.current;
            panRef.current = { sx: e.clientX, sy: e.clientY, ox: v.x, oy: v.y };
            return;
        }
        const w = toWorld(e.clientX, e.clientY);
        if (tool === 'text') {
            const hit = hitText(w.x, w.y);
            if (hit) startEditText(hit.id);
            else textDragRef.current = { x0: w.x, y0: w.y, x1: w.x, y1: w.y };
        } else if (tool === 'region') {
            setPendingRegion(null);
            regionDragRef.current = { x0: w.x, y0: w.y, x1: w.x, y1: w.y };
        } else if (isBox(tool)) {
            boxDraftRef.current = { kind: tool, x0: w.x, y0: w.y, x1: w.x, y1: w.y, shift: e.shiftKey };
        } else if (draws(tool)) {
            drawingRef.current = { id: newId(), type: 'line', points: [[w.x, w.y]], color, width: size };
            strokeRef.current = { tool: tool as 'pen' | ShapeKind, start: [w.x, w.y], last: [w.x, w.y], shift: e.shiftKey, follow: [w.x, w.y] };
        } else if (tool === 'select') {
            const edge = textEdgeAt(w.x, w.y);
            const framed = soleSelectedText();
            if (edge && framed) {
                frameRef.current = { id: framed.id, edge, startX: w.x, original: copy(framed) };
                return;
            }
            const gb = selectionBBox();
            if (gb) {
                const anchor = handleAnchorAtBox(w.x, w.y, gb);
                if (anchor) {
                    const originals: Record<string, Obj> = {};
                    for (const o of objectsRef.current) {
                        if (selectedRef.current.has(o.id)) originals[o.id] = JSON.parse(JSON.stringify(o));
                    }
                    const free = Object.values(originals).every((o) => o.type === 'shape' || o.type === 'vector');
                    resizeRef.current = { ax: anchor.ax, ay: anchor.ay, bw: gb.w, bh: gb.h, free, originals };
                    return;
                }
            }
            const hit = hitObject(w.x, w.y);
            if (hit) {
                if (!selectedRef.current.has(hit.id)) setSel(e.altKey ? new Set([hit.id]) : withGroups([hit.id]));
                const ids = [...selectedRef.current];
                dragRef.current = {
                    ids,
                    lastX: w.x,
                    lastY: w.y,
                    originals: objectsRef.current.filter((o) => ids.includes(o.id)).map(copy),
                };
            } else {
                setSel(new Set());
                marqueeRef.current = { x0: w.x, y0: w.y, x1: w.x, y1: w.y };
            }
            redraw();
        }
    };

    // Виджет перехватывает нажатие сам, поэтому то, что лежит над ним, выбирается отсюда.
    widgetPressRef.current = (id, e) => {
        if (e.button !== 0) return false;
        const w = toWorld(e.clientX, e.clientY);
        const box = selectionBBox();
        const onHandle = !!textEdgeAt(w.x, w.y) || (!!box && !!handleAnchorAtBox(w.x, w.y, box));
        const hit = hitObject(w.x, w.y);
        const order = objectsRef.current;
        if (!onHandle && !(hit && order.indexOf(hit) > order.findIndex((o) => o.id === id))) return false;
        onPointerDown(e as unknown as React.PointerEvent<HTMLCanvasElement>);
        return true;
    };
    const pressWidget = useCallback((id: string, e: React.PointerEvent<HTMLElement>) => widgetPressRef.current(id, e), []);

    const broadcastCursor = (e: React.PointerEvent) => {
        const now = performance.now();
        if (now - lastCursor.current <= 40) return;
        lastCursor.current = now;
        const w = toWorld(e.clientX, e.clientY);
        send({ type: 'cursor', x: w.x, y: w.y });
    };

    const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
        if (panRef.current) {
            const p = panRef.current;
            setView({ x: p.ox + (e.clientX - p.sx), y: p.oy + (e.clientY - p.sy), scale: viewRef.current.scale });
            return;
        }
        const w = toWorld(e.clientX, e.clientY);

        if (frameRef.current) {
            const { id, edge, startX, original } = frameRef.current;
            const dx = w.x - startX;
            if (edge === 'right') frameText(id, original.x, Math.max(TEXT_MIN_WIDTH, original.w + dx));
            else {
                const width = Math.max(TEXT_MIN_WIDTH, original.w - dx);
                frameText(id, original.x + original.w - width, width);
            }
            return;
        }
        if (canvasRef.current && !dragRef.current && !resizeRef.current && !marqueeRef.current) {
            canvasRef.current.style.cursor = tool === 'select' && textEdgeAt(w.x, w.y) ? 'ew-resize' : '';
        }

        if (resizeRef.current) {
            const r = resizeRef.current;
            let s = Math.max(Math.abs(w.x - r.ax) / r.bw, Math.abs(w.y - r.ay) / r.bh);
            const minS = Math.max(10 / r.bw, 10 / r.bh, 0.02);
            if (s < minS) s = minS;
            const stretch = r.free && !e.shiftKey && r.bw > 0 && r.bh > 0;
            const sx = stretch ? Math.max(Math.abs(w.x - r.ax) / r.bw, 4 / r.bw) : s;
            const sy = stretch ? Math.max(Math.abs(w.y - r.ay) / r.bh, 4 / r.bh) : s;
            for (const id of Object.keys(r.originals)) {
                const obj = objectsRef.current.find((o) => o.id === id);
                const orig = r.originals[id];
                if (!obj) continue;
                if (obj.type === 'image' && orig.type === 'image') {
                    obj.x = r.ax + (orig.x - r.ax) * s;
                    obj.y = r.ay + (orig.y - r.ay) * s;
                    obj.w = orig.w * s;
                    obj.h = orig.h * s;
                } else if (obj.type === 'line' && orig.type === 'line') {
                    obj.points = orig.points.map(([px, py]) => [r.ax + (px - r.ax) * s, r.ay + (py - r.ay) * s]);
                    obj.width = Math.max(1, orig.width * s);
                } else if (obj.type === 'text' && orig.type === 'text') {
                    obj.x = r.ax + (orig.x - r.ax) * s;
                    obj.y = r.ay + (orig.y - r.ay) * s;
                    obj.w = orig.w * s;
                    obj.h = orig.h * s;
                    obj.scale = orig.scale * s;
                } else if ((obj.type === 'shape' || obj.type === 'vector') && (orig.type === 'shape' || orig.type === 'vector')) {
                    // Меняются только место и размер: толщина контура, скругление, тень и шрифт остаются прежними.
                    obj.x = r.ax + (orig.x - r.ax) * sx;
                    obj.y = r.ay + (orig.y - r.ay) * sy;
                    obj.w = orig.w * sx;
                    obj.h = orig.h * sy;
                }
            }
            redraw();
            return;
        }

        if (boxDraftRef.current) {
            boxDraftRef.current.x1 = w.x;
            boxDraftRef.current.y1 = w.y;
            boxDraftRef.current.shift = e.shiftKey;
            redraw();
        } else if (textDragRef.current) {
            textDragRef.current.x1 = w.x;
            textDragRef.current.y1 = w.y;
            redraw();
        } else if (regionDragRef.current) {
            regionDragRef.current.x1 = w.x;
            regionDragRef.current.y1 = w.y;
            redraw();
        } else if (drawingRef.current && strokeRef.current) {
            const stroke = strokeRef.current;
            stroke.last = [w.x, w.y];
            stroke.shift = e.shiftKey;
            if (stroke.tool === 'pen' && !stroke.shift) {
                const samples = e.nativeEvent.getCoalescedEvents?.() ?? [];
                for (const sample of samples.length ? samples : [e.nativeEvent]) {
                    const p = toWorld(sample.clientX, sample.clientY);
                    penSample(drawingRef.current, stroke, p.x, p.y, false);
                }
            }
            reshape();
        } else if (dragRef.current) {
            const d = dragRef.current;
            const dx = w.x - d.lastX, dy = w.y - d.lastY;
            for (const id of d.ids) {
                const obj = objectsRef.current.find((o) => o.id === id);
                if (!obj) continue;
                if (obj.type === 'line') obj.points = obj.points.map(([px, py]) => [px + dx, py + dy]);
                else if (obj.type !== 'widget') { obj.x += dx; obj.y += dy; }
            }
            d.lastX = w.x; d.lastY = w.y;
            redraw();
        } else if (marqueeRef.current) {
            marqueeRef.current.x1 = w.x;
            marqueeRef.current.y1 = w.y;
            redraw();
        }
    };

    const onPointerUp = () => {
        if (boxDraftRef.current) {
            const shape = draftBox();
            boxDraftRef.current = null;
            if (shape && shape.w + shape.h > 6) {
                objectsRef.current = [...objectsRef.current, shape];
                send({ type: 'add', object: shape });
                record({ kind: 'add', objects: [copy(shape)] });
                setSel(new Set([shape.id]));
            }
            redraw();
        }
        if (textDragRef.current) {
            const rect = normalRect(textDragRef.current);
            textDragRef.current = null;
            const text: TextObj = {
                id: newId(),
                type: 'text',
                x: rect.x,
                y: rect.y,
                w: rect.w >= 40 ? rect.w : TEXT_DEFAULT_WIDTH,
                h: TEXT_MIN_HEIGHT,
                scale: 1,
                html: '',
                color,
            };
            objectsRef.current = [...objectsRef.current, text];
            editingRef.current = { id: text.id, before: null };
            setEditingText(text.id);
            redraw();
        }
        if (regionDragRef.current) {
            const rect = normalRect(regionDragRef.current);
            regionDragRef.current = null;
            if (rect.w >= REGION_MIN && rect.h >= REGION_MIN) setPendingRegion(rect);
            redraw();
        }
        if (drawingRef.current) {
            const line = drawingRef.current;
            const stroke = strokeRef.current;
            const shape = stroke?.tool !== 'pen';
            if (stroke && !shape && !stroke.shift) penSample(line, stroke, stroke.last[0], stroke.last[1], true);
            drawingRef.current = null;
            strokeRef.current = null;
            const box = bbox(line);
            if (line.points.length > 1 && (!shape || (box && box.w + box.h > 2))) {
                objectsRef.current = [...objectsRef.current, line];
                send({ type: 'add', object: line });
                record({ kind: 'add', objects: [copy(line)] });
            }
            redraw();
        }
        if (frameRef.current) {
            const { id, original } = frameRef.current;
            frameRef.current = null;
            const obj = objectsRef.current.find((o) => o.id === id);
            if (obj && JSON.stringify(original) !== JSON.stringify(obj)) {
                send({ type: 'update', object: obj });
                record({ kind: 'update', before: [original], after: [copy(obj)] });
            }
        }
        if (resizeRef.current) {
            const before = Object.values(resizeRef.current.originals);
            const after: Obj[] = [];
            for (const id of Object.keys(resizeRef.current.originals)) {
                const obj = objectsRef.current.find((o) => o.id === id);
                if (obj) { send({ type: 'update', object: obj }); after.push(copy(obj)); }
            }
            if (JSON.stringify(before) !== JSON.stringify(after)) record({ kind: 'update', before, after });
            resizeRef.current = null;
        }
        if (dragRef.current) {
            const after: Obj[] = [];
            for (const id of dragRef.current.ids) {
                const obj = objectsRef.current.find((o) => o.id === id);
                if (obj) { send({ type: 'update', object: obj }); after.push(copy(obj)); }
            }
            const before = dragRef.current.originals;
            if (JSON.stringify(before) !== JSON.stringify(after)) record({ kind: 'update', before, after });
            dragRef.current = null;
        }
        if (marqueeRef.current) {
            const m = marqueeRef.current;
            marqueeRef.current = null;
            const rx0 = Math.min(m.x0, m.x1), ry0 = Math.min(m.y0, m.y1);
            const rx1 = Math.max(m.x0, m.x1), ry1 = Math.max(m.y0, m.y1);
            if (rx1 - rx0 > 2 || ry1 - ry0 > 2) {
                const ids = objectsRef.current
                    .filter((o) => {
                        if (o.type === 'line') return touchesRect(o.points, o.width, { x0: rx0, y0: ry0, x1: rx1, y1: ry1 });
                        const b = bbox(o);
                        return b && rx0 <= b.x + b.w && rx1 >= b.x && ry0 <= b.y + b.h && ry1 >= b.y;
                    })
                    .map((o) => o.id);
                setSel(withGroups(ids));
            }
            redraw();
        }
        panRef.current = null;
    };

    // Non-passive wheel handler so we can preventDefault (stops the browser/page from zooming on touchpad pinch).
    useEffect(() => {
        const container = containerRef.current;
        const canvas = canvasRef.current;
        if (!container || !canvas) return;
        const onWheelNative = (e: WheelEvent) => {
            const body = e.target instanceof Element ? e.target.closest('[data-widget-body]') : null;
            if (body && !e.ctrlKey && canScrollWithin(e.target, body, e.deltaX, e.deltaY)) return;
            e.preventDefault();
            const r = canvas.getBoundingClientRect();
            const v = viewRef.current;
            if (e.ctrlKey) {
                // pinch-to-zoom (touchpad) or ctrl+wheel
                const mx = e.clientX - r.left;
                const my = e.clientY - r.top;
                const factor = Math.exp(-e.deltaY * 0.01);
                const scale = Math.min(8, Math.max(0.1, v.scale * factor));
                const wx = (mx - v.x) / v.scale;
                const wy = (my - v.y) / v.scale;
                setView({ x: mx - wx * scale, y: my - wy * scale, scale });
            } else {
                // two-finger scroll => pan
                setView({ x: v.x - e.deltaX, y: v.y - e.deltaY, scale: v.scale });
            }
        };
        container.addEventListener('wheel', onWheelNative, { passive: false });
        return () => container.removeEventListener('wheel', onWheelNative);
    }, []);

    const uploadImage = async (file: File): Promise<string | null> => {
        if (localRef.current) return localRef.current.uploadImage(file);
        if (lessonId == null) return null;
        const filename = await uploadBoardImage(lessonId, file);
        return filename ? `${API_URL}/uploads/board/${filename}` : null;
    };

    const pastePoint = () => {
        const canvas = canvasRef.current!;
        const v = viewRef.current;
        const pointer = pointerRef.current;
        const center = pointer
            ? toWorld(pointer.x, pointer.y)
            : { x: (canvas.width / 2 - v.x) / v.scale, y: (canvas.height / 2 - v.y) / v.scale };
        const previous = pasteRef.current;
        const times = previous && previous.x === center.x && previous.y === center.y ? previous.times + 1 : 0;
        pasteRef.current = { ...center, times };
        const step = (PASTE_STEP * times) / v.scale;
        return { x: center.x + step, y: center.y + step };
    };

    const showPasted = (objects: DrawObj[]) => {
        setPendingRegion(null);
        toolSettledRef.current = true;
        setTool('select');
        setSel(new Set(objects.map((o) => o.id)));
    };

    const addImageFile = async (file: File, pasted = false) => {
        const failed = () => alert('Не удалось добавить изображение на доску.');
        const place = pasted ? pastePoint() : null;
        const src = await uploadImage(file);
        if (!src) { failed(); return; }
        const img = new Image();
        img.onerror = failed;
        img.onload = () => {
            const max = 320;
            const scaleDown = Math.min(1, max / img.width, max / img.height);
            const w = img.width * scaleDown;
            const h = img.height * scaleDown;
            const canvas = canvasRef.current!;
            const v = viewRef.current;
            const cx = place ? place.x : (canvas.width / 2 - v.x) / v.scale;
            const cy = place ? place.y : (canvas.height / 2 - v.y) / v.scale;
            const obj: ImageObj = { id: newId(), type: 'image', src, x: cx - w / 2, y: cy - h / 2, w, h };
            imgCache.current.set(src, img);
            objectsRef.current = [...objectsRef.current, obj];
            send({ type: 'add', object: obj });
            record({ kind: 'add', objects: [copy(obj)] });
            if (pasted) showPasted([obj]);
            redraw();
        };
        img.src = src;
    };

    const revealRectRef = useRef<(rect: Rect) => void>(() => {});
    const revealRect = (rect: Rect) => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const v = viewRef.current;
        const margin = 40;
        const inside = rect.x * v.scale + v.x >= 0 && rect.y * v.scale + v.y >= 0
            && (rect.x + rect.w) * v.scale + v.x <= canvas.width && (rect.y + rect.h) * v.scale + v.y <= canvas.height;
        if (inside) return;
        const scale = Math.min(v.scale, (canvas.width - 2 * margin) / rect.w, (canvas.height - 2 * margin) / rect.h);
        setView({ scale, x: canvas.width / 2 - (rect.x + rect.w / 2) * scale, y: canvas.height / 2 - (rect.y + rect.h / 2) * scale });
    };
    revealRectRef.current = revealRect;

    const insertObjects = (objects: DrawObj[]) => {
        setElementMenu(false);
        commitText();
        const canvas = canvasRef.current;
        if (!canvas || !objects.length) return;
        const v = viewRef.current;
        const fresh = recreateAt(objects, (canvas.width / 2 - v.x) / v.scale, (canvas.height / 2 - v.y) / v.scale);
        if (!fresh.length) return;
        objectsRef.current = [...objectsRef.current, ...fresh];
        fresh.forEach((object) => send({ type: 'add', object }));
        record({ kind: 'add', objects: fresh.map(copy) });
        showPasted(fresh);
        redraw();
    };

    const addSvgFile = async (file: File) => {
        const parsed = parseSvg(await file.text());
        if (!parsed) { alert('Не удалось прочитать рисунок: нужен файл SVG с фигурами.'); return; }
        const fit = VECTOR_PX / Math.max(parsed.vw, parsed.vh);
        const vector: VectorObj = { id: newId(), type: 'vector', x: 0, y: 0, w: parsed.vw * fit, h: parsed.vh * fit, ...parsed };
        insertObjects([vector]);
    };

    const insertSaved = (element: BoardElement) => {
        setElementMenu(false);
        const clip = parseClip(JSON.stringify({ origin: `saved:${element.id}`, objects: element.objects }));
        if (clip) pasteClip(clip);
    };

    const storeElements = async (next: BoardElement[]) => {
        const result = await saveBoardElements(next);
        if (result.ok) setSavedElements(result.data.elements);
        else alert(result.error);
    };

    const saveSelectionAsElement = () => {
        const objects = selectedDraw().map(copy);
        if (!objects.length) return;
        const name = prompt('Название элемента')?.trim();
        if (!name) return;
        setElementMenu(false);
        storeElements([...savedElements, { id: newId(), name: name.slice(0, 80), objects: objects as unknown as Record<string, unknown>[] }]);
    };

    const removeSaved = (element: BoardElement) => {
        if (confirm(`Удалить сохранённый элемент «${element.name}»? На досках, где он уже стоит, ничего не изменится.`)) {
            storeElements(savedElements.filter((item) => item.id !== element.id));
        }
    };

    const addWidget = (kind: WidgetKind) => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const v = viewRef.current;
        const widget = newWidget(
            kind,
            (canvas.width / 2 - v.x) / v.scale,
            (canvas.height / 2 - v.y) / v.scale,
            useProgressStore.getState().completionData,
            secretNewRef.current,
        );
        objectsRef.current = [...objectsRef.current, widget];
        syncWidgets();
        toolSettledRef.current = true;
        setTool('select');
        send({ type: 'add', object: widget });
        record({ kind: 'add', objects: [copy(widget)] });
        revealRect(widget);
        redraw();
    };

    const spawnProblems = (problems: Coords[]) => {
        const canvas = canvasRef.current;
        if (!canvas || !problems.length) return;
        const v = viewRef.current;
        const completion = useProgressStore.getState().completionData;
        const { w, h } = WIDGET_SIZES.problem;
        const others = objectsRef.current.filter((o): o is WidgetObj => o.type === 'widget');
        const rowWidth = problems.length * w + (problems.length - 1) * SPAWN_GAP;
        const y = (canvas.height / 2 - v.y) / v.scale - h / 2;
        const overlaps = (x: number) => others.some((o) => x < o.x + o.w && o.x < x + rowWidth && y < o.y + o.h && o.y < y + h);
        let x = (canvas.width / 2 - v.x) / v.scale - (problems.length === 1 ? w / 2 : 0);
        for (let i = 0; i < 40 && overlaps(x); i++) x += w + SPAWN_GAP;
        const widgets = problems.map((coords, i) => {
            const widget = newWidget('problem', x + i * (w + SPAWN_GAP) + w / 2, y + h / 2, completion, secretNewRef.current);
            return {
                ...widget,
                state: { task: coords.task, variation: coords.variation, level: coords.level, problem: coords.problem, attempt: null },
            } as WidgetObj;
        });
        objectsRef.current = [...objectsRef.current, ...widgets];
        syncWidgets();
        toolSettledRef.current = true;
        setTool('select');
        widgets.forEach((widget) => send({ type: 'add', object: widget }));
        record({ kind: 'add', objects: widgets.map((widget) => copy(widget)) });
        revealRect({ x, y, w: rowWidth, h });
        redraw();
    };
    const spawnProblemsRef = useRef(spawnProblems);
    spawnProblemsRef.current = spawnProblems;

    useEffect(() => {
        if (isLocal || !isTeacher) return;
        const spawn = (problems: Coords[]) => spawnProblemsRef.current(problems);
        useBoardSpawn.setState({ spawn });
        return () => {
            if (useBoardSpawn.getState().spawn === spawn) useBoardSpawn.setState({ spawn: null });
        };
    }, [isLocal, isTeacher]);

    const deleteSelected = () => {
        flushPropEdit();
        const ids = [...selectedRef.current];
        if (!ids.length) return;
        record({ kind: 'delete', objects: objectsRef.current.filter((o) => selectedRef.current.has(o.id)).map(snapshot) });
        objectsRef.current = objectsRef.current.filter((o) => !selectedRef.current.has(o.id));
        ids.forEach((id) => send({ type: 'delete', id }));
        setSel(new Set());
        redraw();
    };

    const moveLayer = (ids: string[], before: string | null) => {
        objectsRef.current = moveBefore(objectsRef.current, ids, before);
        send({ type: 'move_layer', ids, before });
    };

    const shiftLayer = (where: LayerMove) => {
        if (drawingRef.current || dragRef.current || resizeRef.current || frameRef.current) return;
        const selected = selectedRef.current;
        const list = objectsRef.current;
        const picked = list.filter((o): o is DrawObj => o.type !== 'widget' && selected.has(o.id));
        if (!picked.length) return;
        const first = list.indexOf(picked[0]);
        const last = list.indexOf(picked[picked.length - 1]);
        const boxes = picked.map(drawBBox);
        const covers = (o: Obj) => {
            const box = o.type === 'widget' ? o : drawBBox(o);
            return !!box && boxes.some((b) => b && intersects(b, box));
        };
        let before: string | null;
        if (where === 'front') {
            if (!list.slice(first).some((o) => !selected.has(o.id))) return;
            before = null;
        } else if (where === 'back') {
            const lowest = list.slice(0, last + 1).find((o) => !selected.has(o.id));
            if (!lowest) return;
            before = lowest.id;
        } else if (where === 'forward') {
            const above = list.slice(last + 1);
            const passed = above.find(covers) ?? above[0];
            if (!passed) return;
            before = above[above.indexOf(passed) + 1]?.id ?? null;
        } else {
            const below = list.slice(0, first);
            const passed = [...below].reverse().find(covers) ?? below[below.length - 1];
            if (!passed) return;
            before = passed.id;
        }
        const back = picked.map((o) => {
            const next = objectsRef.current.slice(objectsRef.current.indexOf(o) + 1).find((later) => !selected.has(later.id));
            return { id: o.id, before: next?.id ?? null };
        });
        const ids = picked.map((o) => o.id);
        moveLayer(ids, before);
        record({ kind: 'layer', ids, before, back });
        redraw();
    };

    const copySelection = (e: ClipboardEvent, cut: boolean) => {
        if (isTyping(e.target) || textPickedInWidget() || !e.clipboardData) return;
        const objects = objectsRef.current
            .filter((o): o is DrawObj => o.type !== 'widget' && selectedRef.current.has(o.id))
            .map(copy);
        if (!objects.length) return;
        e.preventDefault();
        const clip: BoardClip = { origin: originRef.current, objects };
        e.clipboardData.setData(BOARD_CLIP_TYPE, JSON.stringify(clip));
        const text = clipText(objects);
        if (text) e.clipboardData.setData('text/plain', text);
        pasteRef.current = null;
        if (cut) deleteSelected();
    };

    // Картинка чужой доски недоступна здешним ученикам (и не пройдёт сервер доски), поэтому загружается заново.
    const rehost = async (src: string): Promise<string | null> => {
        try {
            const response = await fetch(src, { credentials: 'include' });
            if (!response.ok) return null;
            const blob = await response.blob();
            const name = decodeURIComponent(new URL(src, window.location.href).pathname.split('/').pop() || 'image');
            return await uploadImage(new File([blob], name, { type: blob.type }));
        } catch {
            return null;
        }
    };

    const rehostImages = async (objects: DrawObj[]): Promise<{ objects: DrawObj[]; lost: boolean }> => {
        const moved = new Map<string, string | null>();
        const place = async (src: string) => {
            if (!moved.has(src)) moved.set(src, await rehost(src));
            return moved.get(src) ?? null;
        };
        const result: DrawObj[] = [];
        let lost = false;
        for (const o of objects) {
            if (o.type === 'image') {
                const src = await place(o.src);
                if (src) result.push({ ...o, src });
                else lost = true;
            } else if (o.type === 'text' && /<img\b/i.test(o.html)) {
                const template = document.createElement('template');
                template.innerHTML = o.html;
                for (const img of Array.from(template.content.querySelectorAll('img'))) {
                    const src = await place(img.getAttribute('src') ?? '');
                    if (src) img.setAttribute('src', src);
                    else { img.remove(); lost = true; }
                }
                result.push({ ...o, html: template.innerHTML });
            } else {
                result.push(o);
            }
        }
        return { objects: result, lost };
    };

    const pasteClip = async (clip: BoardClip) => {
        commitText();
        if (!canvasRef.current) return;
        const place = pastePoint();

        let source = clip.objects;
        if (clip.origin !== originRef.current) {
            const { objects, lost } = await rehostImages(source);
            source = objects;
            if (lost) alert('Не удалось перенести часть изображений на эту доску.');
        }
        const fresh = recreateAt(source, place.x, place.y);
        if (!fresh.length) return;
        objectsRef.current = [...objectsRef.current, ...fresh];
        fresh.forEach((object) => send({ type: 'add', object }));
        record({ kind: 'add', objects: fresh.map(copy) });
        showPasted(fresh);
        redraw();
    };

    const restore = (objects: Obj[]) => {
        const present = new Set(objectsRef.current.map((o) => o.id));
        for (const o of objects) {
            if (present.has(o.id)) continue;
            const fresh = copy(o);
            objectsRef.current = [...objectsRef.current, fresh];
            send({ type: 'add', object: fresh });
        }
    };

    const remove = (objects: Obj[]) => {
        const ids = new Set(objects.map((o) => o.id));
        const present = objectsRef.current.filter((o) => ids.has(o.id));
        objectsRef.current = objectsRef.current.filter((o) => !ids.has(o.id));
        present.forEach((o) => send({ type: 'delete', id: o.id }));
        if ([...selectedRef.current].some((id) => ids.has(id))) {
            setSel(new Set([...selectedRef.current].filter((id) => !ids.has(id))));
        }
    };

    const replace = (objects: Obj[]) => {
        for (const o of objects) {
            if (!objectsRef.current.some((current) => current.id === o.id)) continue;
            const fresh = copy(o);
            objectsRef.current = objectsRef.current.map((current) => (current.id === o.id ? fresh : current));
            send({ type: 'update', object: fresh });
        }
    };

    const travel = (direction: 'undo' | 'redo') => {
        if (drawingRef.current || dragRef.current || resizeRef.current || frameRef.current) return;
        flushPropEdit();
        const from = direction === 'undo' ? undoRef : redoRef;
        const to = direction === 'undo' ? redoRef : undoRef;
        const entry = from.current[from.current.length - 1];
        if (!entry) return;
        from.current = from.current.slice(0, -1);
        if (entry.kind === 'add') {
            if (direction === 'undo') {
                const current = objectsRef.current.filter((o) => entry.objects.some((e) => e.id === o.id)).map(snapshot);
                remove(entry.objects);
                to.current = [...to.current, { kind: 'add', objects: current.length ? current : entry.objects }];
            } else {
                restore(entry.objects);
                to.current = [...to.current, entry];
            }
        } else if (entry.kind === 'delete') {
            if (direction === 'undo') restore(entry.objects);
            else remove(entry.objects);
            to.current = [...to.current, entry];
        } else if (entry.kind === 'layer') {
            if (direction === 'undo') entry.back.forEach((move) => moveLayer([move.id], move.before));
            else moveLayer(entry.ids, entry.before);
            to.current = [...to.current, entry];
        } else {
            replace(direction === 'undo' ? entry.before : entry.after);
            to.current = [...to.current, entry];
        }
        syncWidgets();
        setPropsTick((tick) => tick + 1);
        redraw();
    };

    useEffect(() => {
        const onShift = (e: KeyboardEvent) => {
            const stroke = strokeRef.current;
            if (e.key !== 'Shift' || !stroke || stroke.shift === (e.type === 'keydown')) return;
            stroke.shift = e.type === 'keydown';
            if (stroke.tool !== 'pen') reshape();
        };
        const onKey = (e: KeyboardEvent) => {
            onShift(e);
            if (isEditable(e.target)) return;
            if ((e.key === 'Delete' || e.key === 'Backspace') && selectedRef.current.size) deleteSelected();
            if (selectedRef.current.size && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key === 'PageUp' || e.key === 'PageDown')) {
                e.preventDefault();
                shiftLayer(e.key === 'PageUp' ? 'front' : 'back');
            }
            if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
            if (e.code === 'KeyZ') {
                e.preventDefault();
                travel(e.shiftKey ? 'redo' : 'undo');
            } else if (e.code === 'KeyY') {
                e.preventDefault();
                travel('redo');
            } else if (e.code === 'KeyG' && selectedRef.current.size) {
                e.preventDefault();
                setGroup(!e.shiftKey);
            } else if ((e.code === 'BracketRight' || e.code === 'BracketLeft') && selectedRef.current.size) {
                e.preventDefault();
                shiftLayer(e.code === 'BracketRight' ? 'forward' : 'backward');
            }
        };
        const onPaste = (e: ClipboardEvent) => {
            if (isTyping(e.target)) return;
            const raw = e.clipboardData?.getData(BOARD_CLIP_TYPE);
            const clip = raw ? parseClip(raw) : null;
            if (clip) {
                e.preventDefault();
                pasteClip(clip);
                return;
            }
            const items = e.clipboardData?.items;
            if (!items) return;
            for (const it of items) {
                if (it.type.startsWith('image/')) {
                    const f = it.getAsFile();
                    if (f) { e.preventDefault(); addImageFile(/\.\w+$/.test(f.name) ? f : new File([f], `image.${it.type.split('/')[1]}`, { type: it.type }), true); }
                    break;
                }
            }
        };
        window.addEventListener('keydown', onKey);
        window.addEventListener('keyup', onShift);
        window.addEventListener('paste', onPaste);
        const onCopy = (e: ClipboardEvent) => copySelection(e, false);
        const onCut = (e: ClipboardEvent) => copySelection(e, true);
        window.addEventListener('copy', onCopy);
        window.addEventListener('cut', onCut);
        return () => {
            window.removeEventListener('copy', onCopy);
            window.removeEventListener('cut', onCut);
            window.removeEventListener('keydown', onKey);
            window.removeEventListener('keyup', onShift);
            window.removeEventListener('paste', onPaste);
        };
    }, [lessonId]); // eslint-disable-line react-hooks/exhaustive-deps

    const selectedFont = selectedIds.size > 0 && !editingText ? textFontPx() : null;
    const picked = selectedIds.size > 0 && !editingText ? selectedDraw() : [];
    const menuItem = 'w-full flex items-center gap-2 px-3 py-1.5 text-left text-sm text-gray-700 hover:bg-gray-100';

    const toolBtn = (active: boolean) => `p-2 rounded-lg ${active ? 'bg-gray-800 text-white' : 'bg-white border border-gray-300 text-gray-600'}`;

    return (
        <div className="h-full flex flex-col" data-board-online={!isLocal && connected ? '' : undefined}>
            <div className="flex flex-wrap items-center gap-3 px-3 py-2 border-b border-gray-200 bg-gray-50">
                <button onClick={() => chooseTool('pen')} title="Перо (с Shift — прямая по горизонтали, вертикали или диагонали; Ctrl+Z — отменить, Ctrl+Shift+Z — вернуть)" className={toolBtn(tool === 'pen')}><Pen size={16} /></button>
                <div className="flex items-center gap-1">
                    {SHAPE_TOOLS.map(({ kind, title, icon: Icon }) => (
                        <button key={kind} onClick={() => chooseTool(kind)} title={title} aria-label={title} className={toolBtn(tool === kind)}>
                            <Icon size={16} />
                        </button>
                    ))}
                </div>
                <button onClick={() => chooseTool('select')} title="Выбор / перемещение" className={toolBtn(tool === 'select')}><MousePointer2 size={16} /></button>
                <button onClick={() => chooseTool('pan')} title="Перемещение холста" className={toolBtn(tool === 'pan')}><Hand size={16} /></button>
                <button
                    onClick={() => chooseTool('text')}
                    title="Текст: щёлкните или растяните рамку; формулы — между знаками $…$. Двойной щелчок по тексту — изменить"
                    aria-label="Текст"
                    className={toolBtn(tool === 'text')}
                >
                    <Type size={16} />
                </button>

                <div className="flex items-center gap-1.5 ml-1">
                    {COLORS.map((c) => (
                        <button key={c} onMouseDown={(e) => e.preventDefault()} onClick={() => pickColor(c)} className="w-6 h-6 rounded-full border-2"
                            aria-label={`Цвет ${c}`}
                            style={{ backgroundColor: c, borderColor: color === c ? '#111827' : 'transparent' }} />
                    ))}
                    <input ref={colorInputRef} type="color" value={color} onPointerDown={keepSelectionForPalette}
                        onChange={(e) => { if (colorRangeRef.current) setColor(e.target.value); else pickColor(e.target.value); }}
                        className="w-6 h-6 rounded cursor-pointer border border-gray-300 bg-white" title="Свой цвет" />
                </div>

                <div className="flex items-center gap-2 ml-1">
                    <span className="text-xs text-gray-500">Толщина</span>
                    <input type="range" min={1} max={20} value={size} onChange={(e) => setSize(parseInt(e.target.value))} />
                </div>

                <button onClick={() => imageInputRef.current?.click()} title="Добавить изображение" className="p-2 rounded-lg bg-white border border-gray-300 text-gray-600">
                    <ImageIcon size={16} />
                </button>
                <input ref={imageInputRef} type="file" accept="image/*" className="hidden" onChange={(e) => { if (e.target.files?.[0]) addImageFile(e.target.files[0]); }} />

                <div className="relative">
                    <button onClick={() => setElementMenu((open) => !open)} title="Готовые элементы: карточки, метки, скобка, таблица, код, рисунки и свои сохранённые" aria-label="Элементы" className={toolBtn(elementMenu)}>
                        <Shapes size={16} />
                    </button>
                    <input ref={svgInputRef} type="file" accept=".svg,image/svg+xml" className="hidden" onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) addSvgFile(file); }} />
                    {elementMenu && (
                        <>
                            <div className="fixed inset-0 z-20" onClick={() => setElementMenu(false)} />
                            <div data-e2e="board-elements" className="absolute left-0 top-full mt-1 z-30 w-64 max-h-[70vh] overflow-y-auto py-1 rounded-lg border border-gray-200 bg-white shadow-lg thin-scroll">
                                {BOARD_PRESETS.map((preset) => (
                                    <button key={preset.key} onClick={() => insertObjects(preset.build())} title={preset.hint} className={menuItem}>
                                        {preset.title}
                                    </button>
                                ))}
                                <button onClick={() => { setElementMenu(false); svgInputRef.current?.click(); }} title="Загрузить рисунок из файла SVG: его линии и заливки можно перекрашивать" className={menuItem}>
                                    Рисунок из файла SVG…
                                </button>
                                {isTeacher && (
                                    <>
                                        <div className="mt-1 border-t border-gray-200 px-3 pt-2 pb-1 text-xs text-gray-500">Свои элементы</div>
                                        {savedElements.map((element) => (
                                            <div key={element.id} className="flex items-center">
                                                <button onClick={() => insertSaved(element)} className={`${menuItem} min-w-0`}>
                                                    <span className="truncate">{element.name}</span>
                                                </button>
                                                <button onClick={() => removeSaved(element)} title="Удалить сохранённый элемент" aria-label={`Удалить элемент ${element.name}`} className="px-2 py-1.5 text-gray-400 hover:text-red-600">
                                                    ×
                                                </button>
                                            </div>
                                        ))}
                                        <button
                                            onClick={saveSelectionAsElement}
                                            disabled={!picked.length}
                                            title="Выделенные объекты сохранятся как элемент: его можно будет поставить на любую доску"
                                            className={`${menuItem} disabled:opacity-40 disabled:pointer-events-none`}
                                        >
                                            + Сохранить выделенное…
                                        </button>
                                    </>
                                )}
                            </div>
                        </>
                    )}
                </div>


                {isTeacher && !isLocal && (
                    <button
                        onClick={() => spawnProblems(unsolvedHomework(homework.tasks))}
                        disabled={!unsolvedHomework(homework.tasks).length}
                        title="Поставить на доску все нерешённые задачи домашнего задания рядом друг с другом"
                        className="h-[34px] px-2 flex items-center gap-1 rounded-lg bg-white border border-gray-300 text-sm text-gray-600 hover:bg-gray-100 disabled:opacity-40 disabled:pointer-events-none"
                    >
                        <LayoutGrid size={14} /> Дз · {unsolvedHomework(homework.tasks).length}
                    </button>
                )}

                {isTeacher && !isLocal && (
                    <button
                        onClick={() => chooseTool(tool === 'region' ? toolBeforeRegion.current : 'region')}
                        title="Своя задача: выделите область доски и дайте ей название — задача появится в панели урока"
                        aria-label="Своя задача"
                        className={toolBtn(tool === 'region')}
                    >
                        <SquareDashed size={16} />
                    </button>
                )}

                {isTeacher && !isLocal && (
                    <label
                        title="Новые задачи и варианты появятся в секретном режиме: ученик не увидит номер, вариацию, уровень и попытку"
                        className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg border text-sm cursor-pointer select-none ${secretNew ? 'border-violet-300 bg-violet-50 text-violet-800' : 'border-gray-300 bg-white text-gray-600'}`}
                    >
                        <input type="checkbox" checked={secretNew} onChange={(e) => setSecretNew(e.target.checked)} className="accent-violet-700" />
                        Секретно
                    </label>
                )}

                {local?.toolbar}

                <span className="ml-auto text-xs text-gray-400" title="Текущий масштаб (зум) холста">
                    {Math.round(view.scale * 100)}%
                </span>
                {!isLocal && !connected && (
                    <span className="text-xs text-red-600" title="Нет связи с сервером доски — изменения не синхронизируются">нет связи</span>
                )}
                {header}
            </div>

            <div
                ref={containerRef}
                onPointerMove={(e) => { pointerRef.current = { x: e.clientX, y: e.clientY }; broadcastCursor(e); }}
                onPointerLeave={() => { pointerRef.current = null; }}
                className="flex-1 min-h-0 relative bg-white overflow-hidden"
            >
                <canvas
                    ref={canvasRef}
                    onPointerDown={onPointerDown}
                    onPointerMove={onPointerMove}
                    onPointerUp={onPointerUp}
                    onPointerLeave={onPointerUp}
                    onDoubleClick={(e) => {
                        if (draws(tool)) return;
                        const w = toWorld(e.clientX, e.clientY);
                        const hit = hitText(w.x, w.y);
                        if (hit) startEditText(hit.id);
                        else if (hitObject(w.x, w.y)?.type === 'shape') propTextRef.current?.focus();
                    }}
                    onContextMenu={(e) => e.preventDefault()}
                    className={`absolute inset-0 touch-none ${tool === 'pan' ? 'cursor-grab' : tool === 'select' ? 'cursor-default' : tool === 'text' ? 'cursor-text' : 'cursor-crosshair'}`}
                />
                <div ref={layerHostRef} className="absolute inset-0 pointer-events-none overflow-hidden isolate">
                    <canvas ref={chromeRef} className="absolute inset-0 pointer-events-none" style={{ zIndex: BOARD_CHROME_Z }} />
                    <div className="contents" style={TEXT_FONT}>
                        <TextLayer
                            register={registerTextLayer}
                            editingId={editingText}
                            editorRef={textEditorRef}
                            sanitize={!isLocal}
                            onMeasure={measureText}
                            onCommit={commitText}
                            onFrame={frameText}
                            onFont={setTextFont}
                            onFontPress={keepSelectionForFont}
                        />
                    </div>
                    <BoardChannelContext.Provider value={channelValue}>
                        {widgets.map((w) => (
                            <BoardWidget
                                key={w.id}
                                widget={w}
                                getScale={getScale}
                                place={placeWidget}
                                zIndex={widgetZ(w, widgets, widgetLayers, raisedWidget)}
                                interactive={tool === 'select'}
                                onPress={pressWidget}
                                onPatch={patchWidget}
                                onSpawn={spawnWidget}
                                onOpenProblem={openFromTask}
                                onDelete={deleteWidget}
                                onRaise={setRaisedWidget}
                            />
                        ))}
                    </BoardChannelContext.Provider>
                </div>
                {local?.overlay && <div className="absolute inset-0 pointer-events-none">{local.overlay(view)}</div>}
                {(selectedFont != null || selectedIds.size > 0) && (
                    <div className={`absolute top-2 ${isLocal ? 'left-2' : 'left-[76px]'} z-20 flex items-center gap-3 p-1 rounded-lg bg-white/90 border border-gray-200 shadow-sm`}>
                    {selectedFont != null && (
                        <FontSizePicker key={[...selectedIds].join()} value={selectedFont} onChange={setTextFont} />
                    )}

                    {selectedIds.size > 0 && (
                        <div className="flex items-center gap-1">
                            {([
                                ['front', 'На передний план (PageUp)', BringToFront],
                                ['forward', 'На слой выше (Ctrl+])', ArrowUp],
                                ['backward', 'На слой ниже (Ctrl+[)', ArrowDown],
                                ['back', 'На задний план (PageDown)', SendToBack],
                            ] as const).map(([where, title, Icon]) => (
                                <button key={where} onClick={() => shiftLayer(where)} title={title} aria-label={title} className="p-2 rounded-lg bg-white border border-gray-300 text-gray-600 hover:bg-gray-100">
                                    <Icon size={16} />
                                </button>
                            ))}
                        </div>
                    )}

                    {picked.length > 1 && (
                        <div className="flex items-center gap-1">
                            <button onClick={() => setGroup(true)} title="Сгруппировать (Ctrl+G): объекты выбираются и двигаются вместе; Alt+щелчок выбирает один" aria-label="Сгруппировать" className="p-2 rounded-lg bg-white border border-gray-300 text-gray-600 hover:bg-gray-100">
                                <Group size={16} />
                            </button>
                            {picked.some((o) => o.group) && (
                                <button onClick={() => setGroup(false)} title="Разгруппировать (Ctrl+Shift+G)" aria-label="Разгруппировать" className="p-2 rounded-lg bg-white border border-gray-300 text-gray-600 hover:bg-gray-100">
                                    <Ungroup size={16} />
                                </button>
                            )}
                        </div>
                    )}

                    {selectedIds.size > 0 && (
                        <button onClick={deleteSelected} title="Удалить выбранное" className="p-2 rounded-lg bg-red-50 hover:bg-red-100 text-red-600"><Eraser size={16} /></button>
                    )}
                    </div>
                )}
                {!isLocal && (
                    <div data-e2e="widget-bar" className="absolute left-0 top-2 z-20 flex flex-col gap-0.5 p-1 rounded-r-xl bg-white border border-l-0 border-gray-200 shadow-sm">
                        {WIDGET_KINDS.map((kind) => {
                            const Icon = WIDGET_ICONS[kind];
                            return (
                                <button
                                    key={kind}
                                    onClick={() => addWidget(kind)}
                                    title={`Добавить виджет «${WIDGET_LABELS[kind]}»`}
                                    aria-label={WIDGET_LABELS[kind]}
                                    className="w-[60px] py-1.5 flex flex-col items-center gap-0.5 rounded-lg text-gray-600 hover:bg-gray-100 hover:text-gray-900"
                                >
                                    <Icon size={18} />
                                    <span className="text-[10px] leading-none">{WIDGET_LABELS[kind]}</span>
                                </button>
                            );
                        })}
                    </div>
                )}

                {picked.length > 0 && (
                    <div className="absolute left-2 right-2 bottom-2 z-20 pointer-events-none flex">
                        <div className="pointer-events-auto max-w-full rounded-lg shadow-md overflow-hidden">
                            <BoardProps selected={picked} onEdit={editSelected} textRef={propTextRef} />
                        </div>
                    </div>
                )}
                <div className="absolute inset-0 pointer-events-none">
                    <CustomRegions
                        regions={regions}
                        view={view}
                        editable={isTeacher}
                        highlightId={highlight}
                        onGeometry={(id, rect) => patchRegion(id, rect)}
                        onRename={(id, title) => patchRegion(id, { title })}
                        onToggle={(region) => patchRegion(region.id, { solved: !region.solved })}
                        onMove={moveRegion}
                        onDelete={removeRegion}
                    />
                    {pendingRegion && (
                        <RegionNamer
                            rect={pendingRegion}
                            view={view}
                            onSubmit={createRegion}
                            onCancel={() => setPendingRegion(null)}
                        />
                    )}
                </div>
                {Object.entries(viewports).map(([id, r]) => (
                    <div
                        key={id}
                        data-e2e="peer-viewport"
                        className="absolute pointer-events-none z-10 rounded-sm"
                        style={{
                            left: r.x * view.scale + view.x,
                            top: r.y * view.scale + view.y,
                            width: r.w * view.scale,
                            height: r.h * view.scale,
                            border: `1.5px solid ${r.color}`,
                            opacity: 0.45,
                        }}
                    />
                ))}
                {Object.entries(cursors).map(([id, c]) => {
                    const sx = c.x * view.scale + view.x;
                    const sy = c.y * view.scale + view.y;
                    const edge = boxSize.w && boxSize.h ? edgeMarker(sx, sy, boxSize.w, boxSize.h) : null;
                    if (!edge) {
                        return (
                            <div
                                key={id}
                                data-e2e="peer-cursor"
                                className="absolute pointer-events-none z-10 flex flex-col items-start"
                                style={{ left: sx, top: sy }}
                            >
                                <svg width="16" height="16" viewBox="0 0 16 16" fill={c.color}><path d="M0 0l5 12 2-5 5-2z" /></svg>
                                <span className="text-[10px] text-white px-1 rounded" style={{ backgroundColor: c.color }}>{c.name}</span>
                            </div>
                        );
                    }
                    const right = edge.x > boxSize.w / 2;
                    return (
                        <button
                            key={id}
                            type="button"
                            data-e2e="peer-cursor-edge"
                            disabled={viewLocked}
                            onClick={() => setView({ ...viewRef.current, x: boxSize.w / 2 - c.x * view.scale, y: boxSize.h / 2 - c.y * view.scale })}
                            title={viewLocked ? `Курсор: ${c.name}` : `Курсор: ${c.name}. Нажмите, чтобы перейти к нему`}
                            className="absolute z-30 -ml-3 -mt-3 w-6 h-6 flex items-center justify-center rounded-full shadow-md ring-2 ring-white disabled:cursor-default"
                            style={{ left: edge.x, top: edge.y, backgroundColor: c.color }}
                        >
                            <svg width="12" height="12" viewBox="0 0 12 12" style={{ transform: `rotate(${edge.angle}rad)` }}>
                                <path d="M2 2l9 4-9 4 2-4z" fill="white" />
                            </svg>
                            <span
                                className="absolute whitespace-nowrap text-[11px] font-medium text-white px-1.5 py-px rounded shadow"
                                style={{
                                    backgroundColor: c.color,
                                    top: 3,
                                    [right ? 'right' : 'left']: 28,
                                }}
                            >
                                {c.name}
                            </span>
                        </button>
                    );
                })}
                {isTeacher && !isLocal && (
                    <div className="absolute top-2 right-2 z-30 flex items-center gap-1 p-1 rounded-lg bg-white/90 border border-gray-200 shadow-sm">
                        <button
                            onClick={bringStudent}
                            disabled={holding}
                            title="Перенести ученика к себе: его доска сразу покажет то же, что видите вы, в том же масштабе"
                            aria-label="Перенести ученика к себе"
                            className="h-7 px-2 flex items-center gap-1 rounded-md bg-white border border-gray-300 text-sm text-gray-600 hover:bg-gray-100 disabled:opacity-40 disabled:pointer-events-none"
                        >
                            <Magnet size={14} /> Ко мне
                        </button>
                        <button
                            onClick={toggleHolding}
                            aria-pressed={holding}
                            data-e2e="hold-view"
                            title={holding
                                ? 'Ученик следует за вашим видом и сам двигать и масштабировать доску не может. Нажмите, чтобы отпустить'
                                : 'Держать ученика рядом: его вид всё время повторяет ваш, а сам он двигать и масштабировать доску не может'}
                            className={`h-7 px-2 flex items-center gap-1 rounded-md border text-sm ${holding ? 'border-amber-400 bg-amber-50 text-amber-800' : 'border-gray-300 bg-white text-gray-600 hover:bg-gray-100'}`}
                        >
                            {holding ? <Lock size={14} /> : <LockOpen size={14} />} {holding ? 'Держу вид' : 'Держать'}
                        </button>
                    </div>
                )}

                {viewLocked && (
                    <div data-e2e="view-held" className="absolute top-2 left-1/2 -translate-x-1/2 z-30 pointer-events-none px-3 py-1 rounded-full bg-amber-100 border border-amber-300 text-amber-900 text-xs shadow-sm">
                        Учитель ведёт доску: вид следует за ним
                    </div>
                )}
            </div>
        </div>
    );
}
