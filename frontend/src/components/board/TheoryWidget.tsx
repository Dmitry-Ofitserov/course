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
import { WIDGET_NAV_BUTTON, WIDGET_SELECT, type WidgetProps } from './widgetTypes';

const GRID_STYLE = { '--frame-max-h': '22rem' } as CSSProperties;
const OPEN_FRAME_STYLE: CSSProperties = { width: 'min(100cqw, 100cqh * 4 / 3)', aspectRatio: '4 / 3' };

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

    return (
        <div className="h-full flex flex-col bg-white text-black">
            <div className="shrink-0 flex flex-wrap items-center gap-2 px-2 py-1.5 border-b border-gray-200">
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
                {open && (
                    <>
                        <button
                            onClick={() => openSlide(null)}
                            className="h-7 px-2 rounded-md border border-gray-300 bg-white text-sm text-gray-700 flex items-center gap-1 hover:bg-gray-100"
                        >
                            <LayoutGrid size={14} /> Все слайды
                        </button>
                        <div className="ml-auto flex items-center gap-1 text-sm text-gray-700">
                            <button onClick={() => step(-1)} disabled={sequence.length < 2} className={WIDGET_NAV_BUTTON}>
                                <ChevronLeft size={16} />
                            </button>
                            <span className="tabular-nums min-w-[3rem] text-center">{openIndex + 1}/{sequence.length}</span>
                            <button onClick={() => step(1)} disabled={sequence.length < 2} className={WIDGET_NAV_BUTTON}>
                                <ChevronRight size={16} />
                            </button>
                        </div>
                    </>
                )}
            </div>
            {open ? (
                <div className="flex-1 min-h-0 p-3 flex items-center justify-center" style={{ containerType: 'size' }}>
                    <div
                        className="relative rounded-[10px] border border-gray-200 bg-gray-50 overflow-hidden flex items-center justify-center"
                        style={{ ...OPEN_FRAME_STYLE, ...FRAME_STRIPES }}
                    >
                        {open.content?.text?.trim() ? <ScaledSlide html={open.content.text} /> : <WidgetEmpty text="Пустой слайд" />}
                    </div>
                </div>
            ) : (
                <div className="flex-1 min-h-0 overflow-auto [scrollbar-gutter:stable] p-3" style={GRID_STYLE}>
                    {renderGrid()}
                </div>
            )}
        </div>
    );
}
