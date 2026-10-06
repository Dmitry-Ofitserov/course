'use client';

import { useAuthStore } from '@/lib/stores/useAuthStore';
import { useProgressStore } from '@/lib/stores/useProgressStore';
import { openLevel } from '@/lib/utils/progressCalculator';

export interface LevelLock {
    locked: boolean;
    openLevel: number;
    message: string;
    controls: { solved: number; total: number };
}

export function useLevelLock(taskId: string | number, variationOrder: string | number, levelNum: number): LevelLock {
    const isTeacher = useAuthStore((s) => s.user?.role === 'teacher');
    const variation = useProgressStore((s) => s.completionData?.tasks?.[taskId]?.variations?.[variationOrder]);
    const highest = variation ? openLevel(variation) : levelNum;
    const locked = !isTeacher && levelNum > highest;
    const blocking = (variation?.levels[`lvl${highest}`]?.controls || []).filter((control) => !control.is_hidden);
    return {
        locked,
        openLevel: highest,
        message: locked ? `Уровень ${levelNum} откроется, когда будут решены контрольные уровня ${highest}` : '',
        controls: {
            solved: blocking.filter((control) => control.solvedAttempt > 0).length,
            total: blocking.length,
        },
    };
}
