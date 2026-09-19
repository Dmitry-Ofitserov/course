'use client'

import { useCallback, useState } from 'react';
import { Plus } from 'lucide-react';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import { useProgressStore } from '@/lib/stores/useProgressStore';
import {
    TheorySlide,
    fetchTheorySlides,
    createTheorySlide,
    moveTheorySlide,
    deleteTheorySlide,
    setTheorySlideHidden,
} from '@/lib/utils/api';
import TheorySlideCard from '@/components/theory/TheorySlideCard';
import { SlideViewer } from '@/components/theory/ScaledSlide';
import { FrameGrid } from '@/components/FrameViewer';
import TooltipManager from '@/components/tooltips/TooltipManager';
import { taskIdOf } from '@/lib/utils/tasks';
import type { BootstrapTask } from '@/lib/server/bootstrap';

const FALLBACK_TASKS: BootstrapTask[] = Array.from({ length: 27 }, (_, i) => ({ id: i + 1, title: '' }));

export default function TheoryPageClient({
    initialSlides,
    initialTasks,
    initialIsTeacher,
}: {
    initialSlides: TheorySlide[];
    initialTasks: BootstrapTask[];
    initialIsTeacher: boolean;
}) {
    const storedRole = useAuthStore((s) => s.user?.role);
    const isTeacher = storedRole === undefined ? initialIsTeacher : storedRole === 'teacher';
    const completionData = useProgressStore((s) => s.completionData);
    const [slides, setSlides] = useState<TheorySlide[]>(initialSlides);
    const [tab, setTab] = useState<'theory' | 'tooltips'>('theory');
    const [viewed, setViewed] = useState<{ taskId: number; index: number } | null>(null);

    const reload = useCallback(async () => {
        setSlides(await fetchTheorySlides());
    }, []);

    const handleAdd = async (taskId: number) => {
        await createTheorySlide(taskId);
        reload();
    };

    const handleMove = async (slideId: number, direction: 'up' | 'down') => {
        await moveTheorySlide(slideId, direction);
        reload();
    };

    const handleDelete = async (slideId: number) => {
        await deleteTheorySlide(slideId);
        reload();
    };

    const handleToggleHidden = async (slide: TheorySlide) => {
        await setTheorySlideHidden(slide.id, !slide.is_hidden);
        reload();
    };

    const tasks = completionData?.tasks
        ? Object.keys(completionData.tasks)
              .map((key) => ({ id: Number(key), title: completionData.tasks[key]?.title || '' }))
              .sort((a, b) => a.id - b.id)
        : initialTasks.length > 0
          ? initialTasks
          : FALLBACK_TASKS;

    const slidesForTask = (taskId: number) =>
        slides
            .filter((s) => s.task_id === taskId)
            .sort((a, b) => a.position - b.position);

    const tasksToShow = isTeacher
        ? tasks
        : tasks.filter((t) => slides.some((s) => s.task_id === t.id));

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

            {tab === 'tooltips' ? (
                <TooltipManager />
            ) : tasksToShow.length === 0 ? (
                <div className="text-gray-400">Пока нет теоретических материалов.</div>
            ) : (
                tasksToShow.map(({ id: taskId, title }) => {
                    const taskSlides = slidesForTask(taskId);
                    return (
                        <section key={taskId} className="mb-8">
                            <div className="flex items-center justify-between mb-3">
                                <h2 className="text-lg font-semibold">
                                    Задание {taskIdOf(taskId)}
                                    {title ? <span className="text-gray-500 font-normal"> — {title}</span> : null}
                                </h2>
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
                                        key={slide.id}
                                        slide={slide}
                                        isTeacher={isTeacher}
                                        canMoveUp={idx > 0}
                                        canMoveDown={idx < taskSlides.length - 1}
                                        onReload={reload}
                                        onMove={(direction) => handleMove(slide.id, direction)}
                                        onDelete={() => handleDelete(slide.id)}
                                        onToggleHidden={() => handleToggleHidden(slide)}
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
                })
            )}
        </div>
    );
}
