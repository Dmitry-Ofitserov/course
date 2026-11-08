'use client'

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Plus } from 'lucide-react';
import { useContentKey } from '@/lib/stores/useStagingStore';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import { useProgressStore } from '@/lib/stores/useProgressStore';
import {
    SlideGroup,
    TheorySlide,
    fetchTheory,
    createTheorySlide,
    moveTheorySlide,
    deleteTheorySlide,
    setTheorySlideHidden,
    setTheorySlideGroup,
    setTheorySlideTasks,
    BASIC_THEORY_TASK,
} from '@/lib/utils/api';
import { sortSlides } from '@/lib/utils/slideGroups';
import SlideGroupsEditor from '@/components/theory/SlideGroupsEditor';
import TheorySlideCard from '@/components/theory/TheorySlideCard';
import { SlideViewer } from '@/components/theory/ScaledSlide';
import { FrameGrid } from '@/components/FrameViewer';
import TooltipManager from '@/components/tooltips/TooltipManager';
import { taskIdOf } from '@/lib/utils/tasks';
import type { BootstrapTask } from '@/lib/server/bootstrap';

const FALLBACK_TASKS: BootstrapTask[] = Array.from({ length: 27 }, (_, i) => ({ id: i + 1, title: '' }));

export default function TheoryPageClient({
    initialSlides,
    initialGroups,
    initialTasks,
    initialIsTeacher,
}: {
    initialSlides: TheorySlide[];
    initialGroups: SlideGroup[];
    initialTasks: BootstrapTask[];
    initialIsTeacher: boolean;
}) {
    const storedRole = useAuthStore((s) => s.user?.role);
    const isTeacher = storedRole === undefined ? initialIsTeacher : storedRole === 'teacher';
    const completionData = useProgressStore((s) => s.completionData);
    const [slides, setSlides] = useState<TheorySlide[]>(initialSlides);
    const [groups, setGroups] = useState<SlideGroup[]>(initialGroups);
    const [tab, setTab] = useState<'theory' | 'tooltips'>('theory');
    const [viewed, setViewed] = useState<{ taskId: number; index: number } | null>(null);
    const contentKey = useContentKey();
    const initialKey = useRef(contentKey);

    const reload = useCallback(async () => {
        const data = await fetchTheory();
        setSlides(data.slides);
        setGroups(data.groups);
    }, []);

    useEffect(() => {
        if (contentKey === initialKey.current) return;
        initialKey.current = contentKey;
        reload();
    }, [contentKey, reload]);

    const handleAdd = async (taskId: number, neighbor?: { id: number; side: 'left' | 'right' }) => {
        await createTheorySlide(taskId, neighbor);
        reload();
    };

    const handleMove = async (slideId: number, direction: 'up' | 'down', taskId: number) => {
        await moveTheorySlide(slideId, direction, taskId);
        reload();
    };

    const handleSetTasks = async (slideId: number, taskIds: number[]) => {
        await setTheorySlideTasks(slideId, taskIds);
        reload();
    };

    const handleDelete = async (slideId: number) => {
        await deleteTheorySlide(slideId);
        reload();
    };

    const handleToggleHidden = async (slide: TheorySlide) => {
        const next = slide.is_hidden && slide.pendingReveal ? true : !slide.is_hidden;
        await setTheorySlideHidden(slide.id, next);
        reload();
    };

    const handleSetGroup = async (slideId: number, groupId: number | null) => {
        await setTheorySlideGroup(slideId, groupId);
        reload();
    };

    const knownTasks = completionData?.tasks
        ? Object.keys(completionData.tasks)
              .map((key) => ({ id: Number(key), title: completionData.tasks[key]?.title || '' }))
        : initialTasks.length > 0
          ? initialTasks
          : FALLBACK_TASKS;
    const slideTasks = slides
        .map((s) => s.task_id)
        .filter((id) => id !== BASIC_THEORY_TASK && !knownTasks.some((t) => t.id === id));
    const tasks = [
        ...knownTasks,
        ...Array.from(new Set(slideTasks)).map((id) => ({ id, title: '' })),
    ].sort((a, b) => a.id - b.id);

    const slidesForTask = (taskId: number) => sortSlides(slides.filter((s) => s.task_id === taskId));

    const tasksToShow = isTeacher
        ? tasks
        : tasks.filter((t) => slides.some((s) => s.task_id === t.id));
    const basicSlides = slidesForTask(BASIC_THEORY_TASK);
    const showBasic = isTeacher || basicSlides.length > 0;

    const section = (taskId: number, heading: ReactNode, hint?: string) => {
        const taskSlides = slidesForTask(taskId);
        return (
            <section key={taskId} className="mb-8">
                <div className="flex items-center justify-between mb-3">
                    <div>
                        <h2 className="text-lg font-semibold">{heading}</h2>
                        {hint && <div className="text-sm text-gray-500">{hint}</div>}
                    </div>
                    {isTeacher && (
                        <button
                            onClick={() => handleAdd(taskId)}
                            className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-sm text-gray-700"
                        >
                            <Plus size={16} /> Слайд
                        </button>
                    )}
                </div>

                <FrameGrid>
                    {taskSlides.map((slide, idx) => (
                        <TheorySlideCard
                            key={`${slide.id}:${taskId}`}
                            slide={slide}
                            isTeacher={isTeacher}
                            groups={groups}
                            showGroupLabel
                            canMoveUp={idx > 0 && slide.link_id != null}
                            canMoveDown={idx < taskSlides.length - 1 && slide.link_id != null}
                            onReload={reload}
                            onMove={(direction) => handleMove(slide.id, direction, taskId)}
                            onDelete={() => handleDelete(slide.id)}
                            onToggleHidden={() => handleToggleHidden(slide)}
                            onSetGroup={(groupId) => handleSetGroup(slide.id, groupId)}
                            onSetTasks={(taskIds) => handleSetTasks(slide.id, taskIds)}
                            onInsert={(side) => handleAdd(taskId, { id: slide.id, side })}
                            onOpen={() => setViewed({ taskId, index: idx })}
                        />
                    ))}
                    {taskSlides.length === 0 && isTeacher && (
                        <div className="text-gray-400 text-sm italic col-span-full">Нет слайдов</div>
                    )}
                </FrameGrid>
                {viewed?.taskId === taskId && viewed.index < taskSlides.length && (
                    <SlideViewer
                        slides={taskSlides.map((s) => s.content?.text || '')}
                        index={viewed.index}
                        onSelect={(index) => setViewed({ taskId, index })}
                        onClose={() => setViewed(null)}
                    />
                )}
            </section>
        );
    };

    const tabButton = (value: 'theory' | 'tooltips', label: string) => (
        <button
            onClick={() => setTab(value)}
            className={`font-content px-[14px] py-[6px] rounded-[10px] ${
                tab === value ? 'bg-gray-800 text-white' : 'bg-gray-100 hover:bg-gray-200'
            }`}
        >
            {label}
        </button>
    );

    return (
        <div className="p-6 w-full">
            <div className="flex items-center gap-[12px] mb-6">
                <h1 className="text-2xl font-bold">{tab === 'theory' ? 'Теория' : 'Подсказки'}</h1>
                <div className="flex gap-[6px]">
                    {tabButton('theory', 'Теория')}
                    {tabButton('tooltips', 'Подсказки')}
                </div>
            </div>

            {tab === 'theory' && isTeacher && (
                <SlideGroupsEditor groups={groups} onReload={reload} />
            )}

            {tab === 'tooltips' ? (
                <TooltipManager />
            ) : tasksToShow.length === 0 && !showBasic ? (
                <div className="text-gray-400">Пока нет теоретических материалов.</div>
            ) : (
                <>
                    {showBasic && section(BASIC_THEORY_TASK, 'Базовая теория', 'Общие темы, не привязанные к заданиям. Видны на этой странице и в виджете «Теория» на доске.')}
                    {tasksToShow.map(({ id: taskId, title }) =>
                        section(
                            taskId,
                            <>
                                Задание {taskIdOf(taskId)}
                                {title ? <span className="text-gray-500 font-normal"> — {title}</span> : null}
                            </>,
                        ),
                    )}
                </>
            )}
        </div>
    );
}
