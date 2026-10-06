'use client';

import { useEffect, useState } from 'react';
import { fetchLessonTarget, type LessonTarget } from '@/lib/utils/api';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import { useGoalStore } from '@/lib/stores/useGoalStore';
import { usePresenceStore } from '@/lib/stores/usePresenceStore';
import { useProgressStore } from '@/lib/stores/useProgressStore';
import { useViewedUserId } from '@/lib/stores/useViewStore';

export function useLessonTarget(): LessonTarget | null {
    const isTeacher = useAuthStore((s) => s.user?.role === 'teacher');
    const viewedUserId = useViewedUserId();
    const score = useProgressStore((s) => s.progressData?.primaryScore ?? 0);
    const goalRevision = useGoalStore((s) => s.revision);
    const lessonPulse = usePresenceStore((s) => s.lessonPulse);
    const [target, setTarget] = useState<LessonTarget | null>(null);

    useEffect(() => {
        if (viewedUserId == null) {
            setTarget(null);
            return;
        }
        let cancelled = false;
        fetchLessonTarget(isTeacher ? viewedUserId : null).then((next) => {
            if (!cancelled) setTarget(next);
        });
        return () => { cancelled = true; };
    }, [isTeacher, viewedUserId, score, goalRevision, lessonPulse]);

    return target;
}
