'use client'

import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { ChevronLeft, ChevronRight, LayoutGrid } from 'lucide-react';
import { useProgressStore } from '@/lib/stores/useProgressStore';
import { BASIC_THEORY_TASK, SlideGroup, TheorySlide, fetchTheory } from '@/lib/utils/api';
import { FrameGrid, FRAME_STRIPES } from '@/components/FrameViewer';
import ScaledSlide, { SlidePreview } from '@/components/theory/ScaledSlide';
import { groupOf, slideOutlineStyle, sortSlides } from '@/lib/utils/slideGroups';
import { WidgetEmpty } from './WidgetParts';
import { taskIdOf } from '@/lib/utils/tasks';
import { WIDGET_SELECT, type WidgetProps } from './widgetTypes';

const GRID_STYLE = { '--frame-max-h': '22rem' } as CSSProperties;
const OPEN_FRAME_STYLE: CSSProperties = { width: 'min(100cqw, 100cqh * 4 / 3)', aspectRatio: '4 / 3' };
const OVERLAY = 'z-10 opacity-0 transition-opacity duration-150 group-hover/slide:opacity-100 focus-within:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100';
const OVERLAY_SURFACE = 'bg-white/90 border border-gray-300 shadow-sm';

export default function TheoryWidget({ state, onState }: WidgetProps<'theory'>) {
    const completionData = useProgressStore((s) => s.completionData);
    const [slides, setSlides] = useState<TheorySlide[] | null>(null);
    const [groups, setGroups] = useState<SlideGroup[]>([]);

    useEffect(() => {
        fetchTheory().then((data) => {
            setGroups(data.groups);
            setSlides(sortSlides(data.slides));
        });
    }, []);

    const taskIds = useMemo(
        () => Array.from(new Set((slides ?? []).map((s) => s.task_id))).sort((a, b) => a - b),
        [slides],
    );
    const shown = (slides ?? []).filter((s) => state.taskId == null || s.task_id === state.taskId);
    const sequence = shown.filter((s, i) => shown.findIndex((other) => other.id === s.id) === i);
    const openIndex = sequence.findIndex((s) => s.id === state.slide);
    const open = openIndex >= 0 ? sequence[openIndex] : null;
    const taskTitle = (taskId: number) => completionData?.tasks?.[taskId]?.title || '';
    const sectionName = (taskId: number) => (taskId === BASIC_THEORY_TASK
        ? 'Базовая теория'
        : `Задание ${taskIdOf(taskId)}${taskTitle(taskId) ? ` — ${taskTitle(taskId)}` : ''}`);
    const openSlide = (id: number | null) => onState({ ...state, slide: id });
    const step = (delta: number) => openSlide(sequence[(openIndex + delta + sequence.length) % sequence.length].id);

    const tile = (slide: TheorySlide) => (
        <div
            key={`${slide.id}:${slide.task_id}`}
            role="button"
            onClick={() => openSlide(slide.id)}
            className="relative aspect-[4/3] rounded-[10px] border border-gray-200 overflow-hidden cursor-zoom-in"
            style={{ opacity: slide.is_hidden ? 0.55 : 1, ...slideOutlineStyle(groupOf(groups, slide)) }}
        >
            <SlidePreview html={slide.content?.text || ''} />
        </div>
    );

    const renderGrid = () => {
        if (slides == null) return <WidgetEmpty text="Загрузка..." />;
        if (shown.length === 0) return <WidgetEmpty text="Пока нет теоретических материалов." />;
        if (state.taskId != null) return <FrameGrid>{shown.map(tile)}</FrameGrid>;
        return taskIds.map((taskId) => (
            <section key={taskId} className="mb-5">
                <h3 className="text-base font-semibold mb-2">
                    {taskId === BASIC_THEORY_TASK ? 'Базовая теория' : <>
                        Задание {taskIdOf(taskId)}
                        {taskTitle(taskId) ? <span className="text-gray-500 font-normal"> — {taskTitle(taskId)}</span> : null}
                    </>}
                </h3>
                <FrameGrid>{shown.filter((s) => s.task_id === taskId).map(tile)}</FrameGrid>
            </section>
        ));
    };

    const taskSelect = (
        <select
            className={WIDGET_SELECT}
            value={state.taskId ?? ''}
            onChange={(e) => onState({ taskId: e.target.value ? Number(e.target.value) : null, slide: null })}
        >
            <option value="">Вся теория</option>
            {taskIds.map((taskId) => (
                <option key={taskId} value={taskId}>{sectionName(taskId)}</option>
            ))}
        </select>
    );

    if (open) {
        return (
            <div className="group/slide h-full relative bg-white text-black" style={{ containerType: 'size' }} data-e2e="theory-open">
                <div className="absolute inset-0 flex items-center justify-center bg-gray-50" style={FRAME_STRIPES}>
                    <div className="relative bg-white overflow-hidden flex items-center justify-center" style={OPEN_FRAME_STYLE}>
                        {open.content?.text?.trim() ? <ScaledSlide html={open.content.text} /> : <WidgetEmpty text="Пустой слайд" />}
                    </div>
                </div>
                <div className={`absolute left-2 top-2 flex items-center gap-2 ${OVERLAY}`}>
                    <button onClick={() => openSlide(null)} className={`h-7 px-2 rounded-md text-sm text-gray-700 flex items-center gap-1 hover:bg-gray-100 ${OVERLAY_SURFACE}`}>
                        <LayoutGrid size={14} /> Все слайды
                    </button>
                    {taskSelect}
                </div>
                {sequence.length > 1 && <>
                    <button
                        onClick={() => step(-1)}
                        aria-label="Предыдущий слайд"
                        className={`absolute left-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full flex items-center justify-center text-gray-700 hover:bg-gray-100 ${OVERLAY_SURFACE} ${OVERLAY}`}
                    >
                        <ChevronLeft size={20} />
                    </button>
                    <button
                        onClick={() => step(1)}
                        aria-label="Следующий слайд"
                        className={`absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full flex items-center justify-center text-gray-700 hover:bg-gray-100 ${OVERLAY_SURFACE} ${OVERLAY}`}
                    >
                        <ChevronRight size={20} />
                    </button>
                </>}
                <span className={`absolute left-1/2 bottom-2 -translate-x-1/2 px-2 py-0.5 rounded-md text-sm text-gray-700 tabular-nums ${OVERLAY_SURFACE} ${OVERLAY}`}>
                    {openIndex + 1}/{sequence.length}
                </span>
            </div>
        );
    }

    return (
        <div className="h-full flex flex-col bg-white text-black">
            <div className="shrink-0 flex flex-wrap items-center gap-2 px-2 py-1.5 border-b border-gray-200">
                {taskSelect}
            </div>
            <div className="flex-1 min-h-0 overflow-auto [scrollbar-gutter:stable] p-3" style={GRID_STYLE}>
                {renderGrid()}
            </div>
        </div>
    );
}
