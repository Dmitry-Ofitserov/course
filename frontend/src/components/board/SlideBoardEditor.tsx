'use client'

import { useEffect, useRef, useState } from 'react';
import { Lock, LockOpen, Save, X } from 'lucide-react';
import Whiteboard, { type BoardView, type LocalBoard } from './Whiteboard';
import { SLIDE_RATIO, boardFromPage, renderBoardHtml, type DrawObj, type Rect, type SlideBoard } from '@/lib/utils/slideBoard';

const STAGE_MIN = 40;
const LABEL_HEIGHT = 26;
const BANDS = 'repeating-linear-gradient(45deg, rgba(148,163,184,0.45) 0 6px, rgba(255,255,255,0.25) 6px 12px)';

type Corner = 'nw' | 'ne' | 'sw' | 'se';
type Drag = { mode: 'move' | Corner; sx: number; sy: number; origin: Rect };

function lockedRect(stage: Rect): Rect {
    const cx = stage.x + stage.w / 2;
    const cy = stage.y + stage.h / 2;
    const h = stage.w / SLIDE_RATIO;
    return { x: cx - stage.w / 2, y: cy - h / 2, w: stage.w, h };
}

export function slideFrame(stage: Rect): Rect {
    const ratio = stage.w / stage.h;
    if (ratio > SLIDE_RATIO) {
        const h = stage.w / SLIDE_RATIO;
        return { x: stage.x, y: stage.y - (h - stage.h) / 2, w: stage.w, h };
    }
    const w = stage.h * SLIDE_RATIO;
    return { x: stage.x - (w - stage.w) / 2, y: stage.y, w, h: stage.h };
}

function StageFrame({ view, stage, free, onStage }: {
    view: BoardView;
    stage: Rect;
    free: boolean;
    onStage: (rect: Rect) => void;
}) {
    const drag = useRef<Drag | null>(null);
    const screen = (r: Rect) => ({
        left: r.x * view.scale + view.x,
        top: r.y * view.scale + view.y,
        width: r.w * view.scale,
        height: r.h * view.scale,
    });
    const box = screen(stage);
    const frame = slideFrame(stage);
    const showBands = free && Math.abs(stage.w / stage.h - SLIDE_RATIO) > 0.01;
    const frameBox = screen(frame);
    const bands = !showBands ? [] : stage.w / stage.h > SLIDE_RATIO
        ? [
            { ...frameBox, height: box.top - frameBox.top },
            { ...frameBox, top: box.top + box.height, height: frameBox.top + frameBox.height - box.top - box.height },
        ]
        : [
            { ...frameBox, width: box.left - frameBox.left },
            { ...frameBox, left: box.left + box.width, width: frameBox.left + frameBox.width - box.left - box.width },
        ];

    const start = (mode: Drag['mode']) => (e: React.PointerEvent) => {
        if (e.button !== 0) return;
        e.stopPropagation();
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        drag.current = { mode, sx: e.clientX, sy: e.clientY, origin: stage };
    };

    const move = (e: React.PointerEvent) => {
        const current = drag.current;
        if (!current) return;
        const dx = (e.clientX - current.sx) / view.scale;
        const dy = (e.clientY - current.sy) / view.scale;
        const o = current.origin;
        if (current.mode === 'move') {
            onStage({ ...o, x: o.x + dx, y: o.y + dy });
            return;
        }
        const west = current.mode.includes('w');
        const north = current.mode.includes('n');
        const ax = west ? o.x + o.w : o.x;
        const ay = north ? o.y + o.h : o.y;
        const px = (west ? o.x : o.x + o.w) + dx;
        const py = (north ? o.y : o.y + o.h) + dy;
        let w = Math.max(STAGE_MIN, west ? ax - px : px - ax);
        let h = Math.max(STAGE_MIN, north ? ay - py : py - ay);
        if (!free) {
            if (w / h > SLIDE_RATIO) h = w / SLIDE_RATIO;
            else w = h * SLIDE_RATIO;
        }
        onStage({ x: west ? ax - w : ax, y: north ? ay - h : ay, w, h });
    };

    const end = () => { drag.current = null; };
    const handlers = { onPointerMove: move, onPointerUp: end, onPointerCancel: end };
    const corner = (c: Corner) => (
        <div
            key={c}
            onPointerDown={start(c)}
            {...handlers}
            title={free ? 'Изменить размер слайда' : 'Изменить размер слайда (4:3)'}
            className={`absolute pointer-events-auto h-3.5 w-3.5 rounded-sm border-2 border-violet-600 bg-white ${c === 'nw' || c === 'se' ? 'cursor-nwse-resize' : 'cursor-nesw-resize'}`}
            style={{
                left: (c.includes('w') ? box.left : box.left + box.width) - 7,
                top: (c.includes('n') ? box.top : box.top + box.height) - 7,
            }}
        />
    );

    return (
        <>
            <div
                data-e2e="slide-stage"
                className="absolute rounded-[2px] border-2 border-violet-600"
                style={{ ...box, boxShadow: '0 0 0 100000px rgba(15, 23, 42, 0.16)' }}
            />
            {showBands && (
                <>
                    <div className="absolute border border-dashed border-violet-400" style={frameBox} />
                    {bands.map((band, i) => (
                        <div key={i} data-e2e="slide-band" className="absolute" style={{ ...band, background: BANDS }} />
                    ))}
                </>
            )}
            <div
                onPointerDown={start('move')}
                {...handlers}
                title="Перетащите, чтобы сдвинуть слайд. Всё за рамкой ученики не видят"
                className="absolute pointer-events-auto flex items-center gap-1.5 rounded-t-md bg-violet-600 px-2 text-[12px] font-medium text-white cursor-move select-none"
                style={{ left: box.left - 2, top: box.top - LABEL_HEIGHT, height: LABEL_HEIGHT }}
            >
                Слайд {free ? '· свой размер' : '· 4:3'}
            </div>
            {(['nw', 'ne', 'sw', 'se'] as Corner[]).map(corner)}
        </>
    );
}

export default function SlideBoardEditor({ title, initial, uploadImage, onSave, onClose, pageWidth }: {
    title: string;
    initial: SlideBoard;
    uploadImage: (file: File) => Promise<string | null>;
    onSave: (html: string, board: SlideBoard) => Promise<boolean> | boolean;
    onClose: () => void;
    pageWidth?: number;
}) {
    const [stage, setStage] = useState<Rect>(initial.stage);
    const [free, setFree] = useState(initial.free);
    const [saving, setSaving] = useState(false);
    const [dirty, setDirty] = useState(false);
    const objectsRef = useRef<DrawObj[]>(initial.objects);
    const flushRef = useRef<(() => void) | null>(null);
    const [initialObjects] = useState(initial.objects);
    const [fitRect] = useState(() => slideFrame(initial.stage));

    useEffect(() => {
        if (!dirty) return;
        const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, [dirty]);

    useEffect(() => {
        const previous = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => { document.body.style.overflow = previous; };
    }, []);

    const changeStage = (rect: Rect) => { setStage(rect); setDirty(true); };

    const toggleFree = () => {
        if (free) changeStage(lockedRect(stage));
        setFree(!free);
        setDirty(true);
    };

    const save = async () => {
        flushRef.current?.();
        await Promise.resolve();
        const board: SlideBoard = { v: 1, objects: objectsRef.current, stage, free };
        setSaving(true);
        const ok = await onSave(renderBoardHtml(board, pageWidth), board);
        setSaving(false);
        if (ok) onClose();
    };

    const cancel = () => {
        flushRef.current?.();
        if (dirty && !confirm('Закрыть без сохранения? Изменения на доске пропадут.')) return;
        onClose();
    };

    const local: LocalBoard = {
        objects: initialObjects,
        uploadImage,
        fitRect,
        flushRef,
        onChange: (objects) => { objectsRef.current = objects; setDirty(true); },
        overlay: (view) => <StageFrame view={view} stage={stage} free={free} onStage={changeStage} />,
        toolbar: (
            <button
                onClick={toggleFree}
                aria-pressed={!free}
                title={free ? 'Свой размер слайда — нажмите, чтобы вернуть 4:3' : 'Слайд всегда 4:3 — нажмите, чтобы задать свой размер'}
                className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg border text-sm ${free ? 'border-gray-300 bg-white text-gray-600' : 'border-violet-300 bg-violet-50 text-violet-800'}`}
            >
                {free ? <LockOpen size={15} /> : <Lock size={15} />}
                {free ? 'Свой размер' : '4:3'}
            </button>
        ),
    };

    return (
        <div data-e2e="slide-board-editor" className="fixed inset-0 z-[90] flex flex-col bg-white">
            <div className="flex items-center gap-3 px-4 py-2 border-b border-gray-200">
                <h2 className="font-semibold text-gray-800">{title}</h2>
                <span className="text-xs text-gray-500">Ученики видят только то, что внутри фиолетовой рамки. Всё вокруг сохраняется для правок.</span>
                <div className="ml-auto flex items-center gap-2">
                    <button
                        onClick={cancel}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-sm text-gray-800"
                    >
                        <X size={15} /> Отмена
                    </button>
                    <button
                        onClick={save}
                        disabled={saving}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium text-white disabled:opacity-60"
                        style={{ backgroundColor: 'var(--success)' }}
                    >
                        <Save size={15} /> {saving ? 'Сохранение…' : 'Сохранить'}
                    </button>
                </div>
            </div>
            <div className="flex-1 min-h-0">
                <Whiteboard local={local} />
            </div>
        </div>
    );
}

export function PageBoardEditor({ title, html, board, uploadImage, onSave, onClose, pageWidth, blank }: {
    title: string;
    html: string;
    board?: SlideBoard | null;
    uploadImage: (file: File) => Promise<string | null>;
    onSave: (html: string, board: SlideBoard) => Promise<boolean> | boolean;
    onClose: () => void;
    pageWidth?: number;
    blank?: () => SlideBoard;
}) {
    const [initial, setInitial] = useState<SlideBoard | null>(null);

    useEffect(() => {
        let alive = true;
        const ready = !board && !html.trim() && blank ? Promise.resolve(blank()) : boardFromPage(html, board);
        ready.then((value) => { if (alive) setInitial(value); });
        return () => { alive = false; };
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    if (!initial) {
        return (
            <div className="fixed inset-0 z-[90] flex items-center justify-center bg-white/90 text-gray-500">
                Готовим доску…
            </div>
        );
    }
    return <SlideBoardEditor title={title} initial={initial} uploadImage={uploadImage} onSave={onSave} onClose={onClose} pageWidth={pageWidth} />;
}
