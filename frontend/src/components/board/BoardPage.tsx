'use client'

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useViewedUserId } from '@/lib/stores/useViewStore';
import { fetchLessons, type Lesson } from '@/lib/utils/api';
import { lessonLabel } from '@/lib/utils/lessons';
import QueryLink from '@/components/QueryLink';
import Whiteboard from '@/components/board/Whiteboard';

function numberParam(value: string | null): number | null {
    const parsed = value ? Number(value) : NaN;
    return Number.isInteger(parsed) ? parsed : null;
}

function LessonArrow({ lesson, label, children }: { lesson: Lesson | null; label: string; children: string }) {
    const className = 'w-7 h-7 flex items-center justify-center rounded-lg border text-base leading-none';
    if (!lesson) {
        return <span aria-disabled="true" className={`${className} border-gray-200 text-gray-300`}>{children}</span>;
    }
    return (
        <QueryLink
            href={`/board?lesson=${lesson.id}`}
            title={label}
            aria-label={label}
            className={`${className} border-gray-300 text-gray-600 bg-white hover:bg-gray-100`}
        >
            {children}
        </QueryLink>
    );
}

export default function BoardPage() {
    const studentId = useViewedUserId();
    const params = useSearchParams();
    const wantedLesson = numberParam(params.get('lesson'));
    const focusRegion = numberParam(params.get('region'));
    const [list, setList] = useState<{ lessons: Lesson[]; currentId: number | null } | null>(null);

    useEffect(() => {
        setList(null);
        if (studentId == null) { setList({ lessons: [], currentId: null }); return; }
        let alive = true;
        fetchLessons(studentId).then(({ lessons, currentId }) => {
            if (alive) setList({ lessons: [...lessons].sort((a, b) => a.position - b.position), currentId });
        });
        return () => { alive = false; };
    }, [studentId]);

    const lessons = list?.lessons ?? [];
    const current = lessons.find((l) => l.id === list?.currentId) ?? lessons[lessons.length - 1] ?? null;
    const lesson = lessons.find((l) => l.id === wantedLesson) ?? current;
    const index = lesson ? lessons.indexOf(lesson) : -1;
    const currentIndex = current ? lessons.indexOf(current) : -1;

    return (
        <div className="h-full flex flex-col p-4">
            <div className="flex items-center gap-2 mb-3 flex-wrap">
                <h1 className="text-xl font-bold">Доска</h1>
                {lesson && (
                    <div className="flex items-center gap-1.5" data-e2e="board-lesson-nav">
                        <LessonArrow lesson={lessons[index - 1] ?? null} label="Доска предыдущего урока">‹</LessonArrow>
                        <span className="text-xl font-bold tabular-nums">Урок {index + 1}</span>
                        <LessonArrow lesson={lessons[index + 1] ?? null} label="Доска следующего урока">›</LessonArrow>
                        <span className="text-gray-500">· {lessonLabel(lesson)}</span>
                    </div>
                )}
                {lesson && index !== currentIndex && (
                    <span className="text-sm text-amber-700">{index < currentIndex ? 'доска прошлого урока' : 'доска следующего урока'}</span>
                )}
            </div>
            {list && !lesson ? (
                <div className="text-gray-400">Урок ещё не назначен — доска появится вместе с уроком.</div>
            ) : lesson ? (
                <div className="flex-1 min-h-0 rounded-xl border border-gray-200 overflow-hidden bg-white">
                    <Whiteboard key={lesson.id} lessonId={lesson.id} focusRegion={focusRegion} />
                </div>
            ) : null}
        </div>
    );
}
