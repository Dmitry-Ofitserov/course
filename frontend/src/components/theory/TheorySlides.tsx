'use client'

import { useCallback, useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import {
    TheorySlide,
    fetchTheorySlides,
    createTheorySlide,
    moveTheorySlide,
    deleteTheorySlide,
    setTheorySlideHidden,
} from '@/lib/utils/api';
import TheorySlideCard from './TheorySlideCard';

export default function TheorySlides({
    taskId,
    isTeacher,
    columns = 1,
    className = '',
    heading = 'Теория',
}: {
    taskId: number;
    isTeacher: boolean;
    columns?: 1 | 2;
    className?: string;
    heading?: string;
}) {
    const [slides, setSlides] = useState<TheorySlide[]>([]);
    const [loading, setLoading] = useState(true);

    const reload = useCallback(async () => {
        const data = await fetchTheorySlides();
        setSlides(
            data
                .filter((s) => s.task_id === taskId)
                .sort((a, b) => a.position - b.position)
        );
        setLoading(false);
    }, [taskId]);

    useEffect(() => {
        reload();
    }, [reload]);

    const handleAdd = async () => {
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

    if (loading) return null;
    if (!isTeacher && slides.length === 0) return null;

    const grid = columns === 2 ? 'grid-cols-2' : 'grid-cols-1';

    return (
        <div className={className}>
            <div className="flex items-center justify-between mb-3">
                <h2 className="text-lg font-semibold">{heading}</h2>
                {isTeacher && (
                    <button
                        onClick={handleAdd}
                        className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-sm text-gray-700"
                    >
                        <Plus size={16} /> Слайд
                    </button>
                )}
            </div>

            <div className={`grid ${grid} gap-4 items-start`}>
                {slides.map((slide, idx) => (
                    <TheorySlideCard
                        key={slide.id}
                        slide={slide}
                        isTeacher={isTeacher}
                        canMoveUp={idx > 0}
                        canMoveDown={idx < slides.length - 1}
                        onReload={reload}
                        onMove={(direction) => handleMove(slide.id, direction)}
                        onDelete={() => handleDelete(slide.id)}
                        onToggleHidden={() => handleToggleHidden(slide)}
                    />
                ))}
                {slides.length === 0 && isTeacher && (
                    <div className="text-gray-400 text-sm italic">Нет слайдов</div>
                )}
            </div>
        </div>
    );
}
