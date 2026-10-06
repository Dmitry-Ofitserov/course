'use client';

import { useEffect } from 'react';
import { create } from 'zustand';
import { fetchAnswerCooldown } from '@/lib/utils/api';

export const DEFAULT_ANSWER_COOLDOWN = 60;

interface AnswerCooldownStore {
    seconds: number;
    loaded: boolean;
    set: (seconds: number) => void;
    ensure: () => Promise<void>;
}

let inflight = false;

export const useAnswerCooldownStore = create<AnswerCooldownStore>((set, get) => ({
    seconds: DEFAULT_ANSWER_COOLDOWN,
    loaded: false,
    set: (seconds) => set({ seconds, loaded: true }),
    ensure: async () => {
        if (get().loaded || inflight) return;
        inflight = true;
        const seconds = await fetchAnswerCooldown();
        inflight = false;
        if (seconds != null) set({ seconds, loaded: true });
    },
}));

export function useAnswerCooldown(): number {
    const seconds = useAnswerCooldownStore((s) => s.seconds);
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
