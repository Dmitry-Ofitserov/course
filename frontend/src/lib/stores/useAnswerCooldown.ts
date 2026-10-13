'use client';

import { useEffect } from 'react';
import { create } from 'zustand';
import { fetchAnswerCooldown, type AnswerCooldown } from '@/lib/utils/api';
import { usePresenceStore } from '@/lib/stores/usePresenceStore';

export const DEFAULT_ANSWER_COOLDOWN = 60;

interface AnswerCooldownStore {
    seconds: number;
    lessonSeconds: number;
    loaded: boolean;
    set: (value: AnswerCooldown) => void;
    ensure: () => Promise<void>;
}

let inflight = false;

export const useAnswerCooldownStore = create<AnswerCooldownStore>((set, get) => ({
    seconds: DEFAULT_ANSWER_COOLDOWN,
    lessonSeconds: DEFAULT_ANSWER_COOLDOWN,
    loaded: false,
    set: (value) => set({ ...value, loaded: true }),
    ensure: async () => {
        if (get().loaded || inflight) return;
        inflight = true;
        const value = await fetchAnswerCooldown();
        inflight = false;
        if (value) set({ ...value, loaded: true });
    },
}));

export function useAnswerCooldown(): number {
    const inLesson = usePresenceStore((s) => s.lessonActive);
    const seconds = useAnswerCooldownStore((s) => (inLesson ? s.lessonSeconds : s.seconds));
    const ensure = useAnswerCooldownStore((s) => s.ensure);
    useEffect(() => {
        ensure();
    }, [ensure]);
    return seconds;
}

export function waitText(seconds: number): string {
    if (seconds % 60 === 0 && seconds >= 60) {
        const minutes = seconds / 60;
        return minutes === 1 ? 'раз в минуту' : `раз в ${minutes} мин`;
    }
    return `раз в ${seconds} с`;
}
