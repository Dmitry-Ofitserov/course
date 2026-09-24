'use client';

import { useEffect, useRef } from 'react';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import { useSyncStore } from '@/lib/stores/useSyncStore';
import { useViewStore } from '@/lib/stores/useViewStore';

const AWAY_LIMIT_MS = 30_000;

export default function SyncRefresher() {
    const userId = useAuthStore((s) => s.user?.id);
    const role = useAuthStore((s) => s.user?.role);
    const hiddenSince = useRef<number | null>(null);

    useEffect(() => {
        if (userId == null) return;
        const onVisibility = () => {
            if (document.visibilityState === 'hidden') {
                hiddenSince.current = Date.now();
                return;
            }
            const since = hiddenSince.current;
            hiddenSince.current = null;
            if (since == null || Date.now() - since < AWAY_LIMIT_MS) return;
            useSyncStore.getState().bump(['progress', 'solution', 'homework', 'test']);
            if (role === 'teacher') useViewStore.getState().loadStudents();
        };
        document.addEventListener('visibilitychange', onVisibility);
        return () => document.removeEventListener('visibilitychange', onVisibility);
    }, [userId, role]);

    return null;
}
