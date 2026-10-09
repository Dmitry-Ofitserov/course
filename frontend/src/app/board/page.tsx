'use client'

import { useEffect, useState } from 'react';
import { useViewedUserId } from '@/lib/stores/useViewStore';
import { fetchLessons } from '@/lib/utils/api';
import { lessonLabel } from '@/lib/utils/lessons';
import Whiteboard from '@/components/board/Whiteboard';

export default function BoardPage() {
    const studentId = useViewedUserId();
    const [title, setTitle] = useState<string | null>(null);
    const [lessonId, setLessonId] = useState<number | null>(null);
    const [hasLesson, setHasLesson] = useState<boolean | null>(null);

    useEffect(() => {
        if (studentId == null) { setHasLesson(false); return; }
        fetchLessons(studentId).then(({ lessons: ls, currentId }) => {
            const lesson = ls.find((l) => l.id === currentId) ?? ls[ls.length - 1] ?? null;
            setTitle(lesson ? lessonLabel(lesson) : null);
            setLessonId(lesson?.id ?? null);
            setHasLesson(!!lesson);
        });
    }, [studentId]);

    return (
        <div className="h-full flex flex-col p-4">
            <h1 className="text-xl font-bold mb-3">
                Доска{title ? <span className="text-gray-500 font-normal"> · {title}</span> : null}
            </h1>
            {hasLesson === false ? (
                <div className="text-gray-400">Урок ещё не назначен — доска появится вместе с уроком.</div>
            ) : lessonId != null ? (
                <div className="flex-1 min-h-0 rounded-xl border border-gray-200 overflow-hidden bg-white">
                    <Whiteboard lessonId={lessonId} />
                </div>
            ) : null}
        </div>
    );
}
