'use client'

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useViewedUserId } from '@/lib/stores/useViewStore';
import { fetchLessons } from '@/lib/utils/api';
import { lessonLabel } from '@/lib/utils/lessons';
import Whiteboard from '@/components/board/Whiteboard';

function numberParam(value: string | null): number | null {
    const parsed = value ? Number(value) : NaN;
    return Number.isInteger(parsed) ? parsed : null;
}

export default function BoardPage() {
    const studentId = useViewedUserId();
    const params = useSearchParams();
    const wantedLesson = numberParam(params.get('lesson'));
    const focusRegion = numberParam(params.get('region'));
    const [title, setTitle] = useState<string | null>(null);
    const [lessonId, setLessonId] = useState<number | null>(null);
    const [isCurrent, setIsCurrent] = useState(true);
    const [hasLesson, setHasLesson] = useState<boolean | null>(null);

    useEffect(() => {
        if (studentId == null) { setHasLesson(false); return; }
        fetchLessons(studentId).then(({ lessons: ls, currentId }) => {
            const current = ls.find((l) => l.id === currentId) ?? ls[ls.length - 1] ?? null;
            const lesson = ls.find((l) => l.id === wantedLesson) ?? current;
            setTitle(lesson ? lessonLabel(lesson) : null);
            setLessonId(lesson?.id ?? null);
            setIsCurrent(!lesson || lesson.id === current?.id);
            setHasLesson(!!lesson);
        });
    }, [studentId, wantedLesson]);

    return (
        <div className="h-full flex flex-col p-4">
            <h1 className="text-xl font-bold mb-3">
                Доска{title ? <span className="text-gray-500 font-normal"> · {title}</span> : null}
                {!isCurrent && <span className="ml-2 text-sm font-normal text-amber-700">доска прошлого урока</span>}
            </h1>
            {hasLesson === false ? (
                <div className="text-gray-400">Урок ещё не назначен — доска появится вместе с уроком.</div>
            ) : lessonId != null ? (
                <div className="flex-1 min-h-0 rounded-xl border border-gray-200 overflow-hidden bg-white">
                    <Whiteboard key={lessonId} lessonId={lessonId} focusRegion={focusRegion} />
                </div>
            ) : null}
        </div>
    );
}
