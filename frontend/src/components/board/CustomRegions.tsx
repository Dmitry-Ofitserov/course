'use client'

import { useEffect, useRef, useState } from 'react';
import { Check, Pencil, Square, Trash2 } from 'lucide-react';
import type { CustomProblem, CustomRect } from '@/lib/utils/api';

type View = { x: number; y: number; scale: number };

const LABEL_HEIGHT = 28;
const MIN_SIZE = 20;

export function regionScreenRect(rect: CustomRect, view: View) {
    return {
        left: rect.x * view.scale + view.x,
        top: rect.y * view.scale + view.y,
        width: rect.w * view.scale,
        height: rect.h * view.scale,
    };
}

export function RegionNamer({ rect, view, onSubmit, onCancel }: {
    rect: CustomRect;
    view: View;
    onSubmit: (title: string) => void;
    onCancel: () => void;
}) {
    const [title, setTitle] = useState('');
    const box = regionScreenRect(rect, view);
    const submit = () => (title.trim() ? onSubmit(title.trim()) : onCancel());

    return (
        <>
            <div
                className="absolute pointer-events-none rounded border-2 border-dashed border-amber-500 bg-amber-50/30"
                style={box}
            />
            <form
                onSubmit={(e) => { e.preventDefault(); submit(); }}
                className="absolute z-20 pointer-events-auto flex items-center gap-1 rounded-md border border-amber-400 bg-white p-1 shadow-lg"
                style={{ left: box.left, top: Math.max(0, box.top - 40) }}
            >
                <input
                    autoFocus
                    value={title}
                    maxLength={200}
                    onChange={(e) => setTitle(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Escape') onCancel(); }}
                    placeholder="Название задачи"
                    className="w-56 rounded border border-gray-300 px-2 py-1 text-sm"
                />
                <button type="submit" className="rounded bg-amber-500 px-2 py-1 text-sm font-medium text-white hover:bg-amber-600">
                    Создать
                </button>
                <button type="button" onClick={onCancel} className="rounded px-2 py-1 text-sm text-gray-500 hover:bg-gray-100">
                    Отмена
                </button>
            </form>
        </>
    );
}

type Drag = { id: number; mode: 'move' | 'resize'; sx: number; sy: number; origin: CustomRect; rect: CustomRect };

export default function CustomRegions({ regions, view, editable, highlightId, onGeometry, onRename, onToggle, onMove, onDelete }: {
    regions: CustomProblem[];
    view: View;
    editable: boolean;
    highlightId: number | null;
    onGeometry: (id: number, rect: CustomRect) => void;
    onRename: (id: number, title: string) => void;
    onToggle: (region: CustomProblem) => void;
    onMove: (region: CustomProblem) => void;
    onDelete: (region: CustomProblem) => void;
}) {
    const [drag, setDrag] = useState<Drag | null>(null);
    const [renaming, setRenaming] = useState<{ id: number; title: string } | null>(null);
    const dragRef = useRef<Drag | null>(null);

    const startDrag = (e: React.PointerEvent, region: CustomProblem, mode: Drag['mode']) => {
        if (!editable || e.button !== 0) return;
        e.stopPropagation();
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        const origin = { x: region.x, y: region.y, w: region.w, h: region.h };
        const next = { id: region.id, mode, sx: e.clientX, sy: e.clientY, origin, rect: origin };
        dragRef.current = next;
        setDrag(next);
    };

    const moveDrag = (e: React.PointerEvent) => {
        const current = dragRef.current;
        if (!current) return;
        const dx = (e.clientX - current.sx) / view.scale;
        const dy = (e.clientY - current.sy) / view.scale;
        const { origin } = current;
        const rect = current.mode === 'move'
            ? { ...origin, x: origin.x + dx, y: origin.y + dy }
            : { ...origin, w: Math.max(MIN_SIZE, origin.w + dx), h: Math.max(MIN_SIZE, origin.h + dy) };
        const next = { ...current, rect };
        dragRef.current = next;
        setDrag(next);
    };

    const endDrag = () => {
        const current = dragRef.current;
        dragRef.current = null;
        setDrag(null);
        if (!current) return;
        const { origin, rect } = current;
        if (rect.x !== origin.x || rect.y !== origin.y || rect.w !== origin.w || rect.h !== origin.h) onGeometry(current.id, rect);
    };

    useEffect(() => {
        if (renaming && !regions.some((r) => r.id === renaming.id)) setRenaming(null);
    }, [regions, renaming]);

    const commitRename = () => {
        if (!renaming) return;
        const title = renaming.title.trim();
        const region = regions.find((r) => r.id === renaming.id);
        setRenaming(null);
        if (region && title && title !== region.title) onRename(region.id, title);
    };

    const iconButton = 'shrink-0 p-0.5 rounded text-amber-800 hover:bg-amber-200';

    return (
        <>
            {regions.map((region) => {
                const rect = drag?.id === region.id ? drag.rect : region;
                const box = regionScreenRect(rect, view);
                const highlighted = region.id === highlightId;
                const homework = region.zone === 'homework';
                return (
                    <div key={region.id} data-e2e="custom-region">
                        <div
                            className={`absolute pointer-events-none rounded border-2 transition-shadow ${highlighted ? 'border-amber-600 shadow-[0_0_0_6px_rgba(245,158,11,0.35)]' : 'border-dashed border-amber-400'}`}
                            style={box}
                        />
                        <div
                            className="absolute pointer-events-auto flex items-center gap-1 max-w-[460px] rounded-t-md border border-b-0 border-amber-400 bg-amber-100 px-1.5 text-[13px] text-amber-950 shadow-sm"
                            style={{ left: box.left, top: box.top - LABEL_HEIGHT, height: LABEL_HEIGHT }}
                        >
                            {editable ? (
                                <button
                                    onClick={() => onToggle(region)}
                                    title={region.solved ? 'Снять отметку о решении' : 'Отметить решённой'}
                                    className="shrink-0 rounded hover:bg-amber-200"
                                >
                                    {region.solved ? <Check size={17} className="text-green-600" /> : <Square size={17} className="text-gray-500" />}
                                </button>
                            ) : region.solved ? (
                                <Check size={17} className="shrink-0 text-green-600" />
                            ) : (
                                <Square size={17} className="shrink-0 text-gray-500" />
                            )}
                            {renaming?.id === region.id ? (
                                <input
                                    autoFocus
                                    value={renaming.title}
                                    maxLength={200}
                                    onChange={(e) => setRenaming({ id: region.id, title: e.target.value })}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') commitRename();
                                        if (e.key === 'Escape') setRenaming(null);
                                    }}
                                    onBlur={commitRename}
                                    className="w-48 rounded border border-amber-300 bg-white px-1 text-[13px]"
                                />
                            ) : (
                                <span
                                    onPointerDown={(e) => startDrag(e, region, 'move')}
                                    onPointerMove={moveDrag}
                                    onPointerUp={endDrag}
                                    onPointerCancel={endDrag}
                                    title={editable ? `${region.title} — перетащите, чтобы сдвинуть область` : region.title}
                                    className={`min-w-0 truncate font-medium select-none ${editable ? 'cursor-move' : ''}`}
                                >
                                    {region.title}
                                </span>
                            )}
                            <span className="shrink-0 rounded bg-white/70 px-1 text-[11px] text-amber-800">
                                {homework ? 'дз' : 'урок'}
                            </span>
                            {editable && (
                                <>
                                    <button
                                        onClick={() => onMove(region)}
                                        title={homework ? 'Вернуть в колонку «урок» этого урока' : 'Перенести в домашнее задание'}
                                        className="shrink-0 rounded border border-amber-400 bg-white px-1.5 text-[12px] leading-5 text-amber-900 hover:bg-amber-50"
                                    >
                                        {homework ? 'В урок' : 'В дз'}
                                    </button>
                                    <button onClick={() => setRenaming({ id: region.id, title: region.title })} title="Переименовать" className={iconButton}>
                                        <Pencil size={13} />
                                    </button>
                                    <button onClick={() => onDelete(region)} title="Удалить задачу" className={`${iconButton} text-red-600`}>
                                        <Trash2 size={13} />
                                    </button>
                                </>
                            )}
                        </div>
                        {editable && (
                            <div
                                onPointerDown={(e) => startDrag(e, region, 'resize')}
                                onPointerMove={moveDrag}
                                onPointerUp={endDrag}
                                onPointerCancel={endDrag}
                                title="Изменить размер области"
                                className="absolute pointer-events-auto h-3 w-3 cursor-nwse-resize rounded-sm border border-amber-500 bg-white"
                                style={{ left: box.left + box.width - 6, top: box.top + box.height - 6 }}
                            />
                        )}
                    </div>
                );
            })}
        </>
    );
}
