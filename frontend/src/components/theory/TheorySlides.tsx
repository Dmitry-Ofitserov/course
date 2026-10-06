'use client'

import { useCallback, useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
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
} from '@/lib/utils/api';
import { sortSlides } from '@/lib/utils/slideGroups';
import { FrameGrid } from '@/components/FrameViewer';
import TheorySlideCard from './TheorySlideCard';
import { SlideViewer } from './ScaledSlide';

export default function TheorySlides({
    taskId,
    isTeacher,
    className = '',
    heading = 'Теория',
}: {
    taskId: number;
    isTeacher: boolean;
    className?: string;
    heading?: string;
}) {
    const [slides, setSlides] = useState<TheorySlide[]>([]);
    const [groups, setGroups] = useState<SlideGroup[]>([]);
    const [loading, setLoading] = useState(true);
    const [viewed, setViewed] = useState<number | null>(null);

    const reload = useCallback(async () => {
        const data = await fetchTheory();
        setGroups(data.groups);
        setSlides(sortSlides(data.slides.filter((s) => s.task_id === taskId)));
        setLoading(false);
    }, [taskId]);

    useEffect(() => {
        reload();
    }, [reload]);

    const handleAdd = async (neighbor?: { id: number; side: 'left' | 'right' }) => {
        await createTheorySlide(taskId, neighbor);
        reload();
    };

    const handleMove = async (slideId: number, direction: 'up' | 'down') => {
        await moveTheorySlide(slideId, direction, taskId);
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

    const handleSetTasks = async (slideId: number, taskIds: number[]) => {
        await setTheorySlideTasks(slideId, taskIds);
        reload();
    };

    const handleSetGroup = async (slideId: number, groupId: number | null) => {
        await setTheorySlideGroup(slideId, groupId);
        reload();
    };

    if (loading) return null;
    if (!isTeacher && slides.length === 0) return null;

    return (
        <div className={className}>
            <div className="flex items-center justify-between mb-3">
                <h2 className="text-lg font-semibold">{heading}</h2>
                {isTeacher && (
                    <button
                        onClick={() => handleAdd()}
                        className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-sm text-gray-700"
                    >
                        <Plus size={16} /> Слайд
                    </button>
                )}
            </div>

            <FrameGrid>
                {slides.map((slide, idx) => (
                    <TheorySlideCard
                        key={`${slide.id}:${slide.task_id}`}
                        slide={slide}
                        isTeacher={isTeacher}
                        groups={groups}
                        canMoveUp={idx > 0}
                        canMoveDown={idx < slides.length - 1}
                        onReload={reload}
                        onMove={(direction) => handleMove(slide.id, direction)}
                        onDelete={() => handleDelete(slide.id)}
                        onToggleHidden={() => handleToggleHidden(slide)}
                        onSetGroup={(groupId) => handleSetGroup(slide.id, groupId)}
                        onSetTasks={(taskIds) => handleSetTasks(slide.id, taskIds)}
                        onInsert={(side) => handleAdd({ id: slide.id, side })}
                        onOpen={() => setViewed(idx)}
                    />
                ))}
                {slides.length === 0 && isTeacher && (
                    <div className="text-gray-400 text-sm italic col-span-full">Нет слайдов</div>
                )}
            </FrameGrid>

            {viewed !== null && viewed < slides.length && (
                <SlideViewer
                    slides={slides.map((s) => s.content?.text || '')}
                    index={viewed}
                    onSelect={setViewed}
                    onClose={() => setViewed(null)}
                />
            )}
        </div>
    );
}
