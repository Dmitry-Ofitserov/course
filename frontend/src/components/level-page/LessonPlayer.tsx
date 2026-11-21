'use client'
import '@/lessons/lessons.css';
import { useEffect, useRef, useState } from 'react';
import { loadLesson } from '@/lessons';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import { useViewedUserId } from '@/lib/stores/useViewStore';
import { useInteractiveLessons, type InteractiveLesson, type LessonSnapshot } from '@/lib/stores/useInteractiveLessons';

// Урок занимает всю рабочую область страницы задачи. Сам урок рисует движок (frontend/src/lessons/engine.js);
// здесь — откуда взять сохранённый прогресс и куда его отправить.
export default function LessonPlayer({ taskId, lesson, onAfter }: {
    taskId: number;
    lesson: InteractiveLesson;
    onAfter: () => void;
}) {
    const host = useRef<HTMLDivElement>(null);
    const [missing, setMissing] = useState(false);
    const user = useAuthStore((s) => s.user);
    const viewedUserId = useViewedUserId();
    const save = useInteractiveLessons((s) => s.save);
    const afterRef = useRef(onAfter);
    afterRef.current = onAfter;
    const progressRef = useRef(lesson.progress);
    progressRef.current = lesson.progress;

    const isTeacher = user?.role === 'teacher';
    const ownRecord = !isTeacher && user != null && viewedUserId === user.id;

    useEffect(() => {
        let cancelled = false;
        let handle: { unmount: () => void } | null = null;
        setMissing(false);
        loadLesson(lesson.key).then((loaded) => {
            if (cancelled || !host.current) return;
            if (!loaded) { setMissing(true); return; }
            handle = loaded.mount(host.current, loaded.lesson, {
                saved: progressRef.current?.state ?? null,
                tags: lesson.tags.map((tag) => tag.title),
                free: isTeacher,
                afterLabel: 'К задачам →',
                onAfter: () => afterRef.current(),
                onSave: ownRecord && viewedUserId != null
                    ? (snapshot: LessonSnapshot) => { void save(taskId, viewedUserId, lesson.id, snapshot); }
                    : undefined,
            });
        });
        return () => {
            cancelled = true;
            handle?.unmount();
        };
        // Прогресс читается один раз при открытии: перерисовка на каждое сохранение сбросила бы анимацию.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [lesson.key, lesson.id, viewedUserId, isTeacher, ownRecord]);

    if (missing) {
        return (
            <div className="flex-1 min-h-0 grid place-items-center rounded-xl border border-gray-300 bg-white text-gray-600">
                Этот урок ещё не готов.
            </div>
        );
    }
    return <div ref={host} data-e2e="interactive-lesson" className="flex-1 min-h-0 flex flex-col" />;
}
