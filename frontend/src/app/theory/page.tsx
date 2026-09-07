'use client'

import { useCallback, useEffect, useState } from 'react';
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

const FALLBACK_TASK_IDS = Array.from({ length: 27 }, (_, i) => i + 1);

export default function TheoryPage() {
    const isTeacher = useAuthStore((s) => s.user?.role === 'teacher');
    const completionData = useProgressStore((s) => s.completionData);
    const [slides, setSlides] = useState<TheorySlide[]>([]);
    const [loading, setLoading] = useState(true);

    const reload = useCallback(async () => {
        const data = await fetchTheorySlides();
        setSlides(data);
        setLoading(false);
    }, []);

    useEffect(() => {
        reload();
    }, [reload]);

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

    const allTaskIds = completionData?.tasks
        ? Object.keys(completionData.tasks).map(Number).sort((a, b) => a - b)
        : FALLBACK_TASK_IDS;

    const taskTitle = (taskId: number) =>
        completionData?.tasks?.[taskId]?.title || '';

    const slidesForTask = (taskId: number) =>
        slides
            .filter((s) => s.task_id === taskId)
            .sort((a, b) => a.position - b.position);

    const tasksToShow = isTeacher
        ? allTaskIds
        : allTaskIds.filter((t) => slides.some((s) => s.task_id === t));

    return (
        <div className="p-6 w-full">
            <h1 className="text-2xl font-bold mb-6">Теория</h1>

            {loading ? (
                <div className="text-gray-400">Загрузка...</div>
            ) : tasksToShow.length === 0 ? (
                <div className="text-gray-400">Пока нет теоретических материалов.</div>
            ) : (
                tasksToShow.map((taskId) => {
                    const taskSlides = slidesForTask(taskId);
                    const title = taskTitle(taskId);
                    return (
                        <section key={taskId} className="mb-8">
                            <div className="flex items-center justify-between mb-3">
                                <h2 className="text-lg font-semibold">
                                    Задание {taskId}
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

                            <div className="grid grid-cols-2 gap-4 items-start">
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
                                    />
                                ))}
                                {taskSlides.length === 0 && isTeacher && (
                                    <div className="text-gray-400 text-sm italic col-span-2">Нет слайдов</div>
                                )}
                            </div>
                        </section>
                    );
                })
            )}
        </div>
    );
}
