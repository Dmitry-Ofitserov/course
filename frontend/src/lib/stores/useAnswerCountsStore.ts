import { create } from 'zustand';
import { TASKS_ANSWERS_COUNT } from '@/lib/constants';
import { fetchAnswerCounts } from '@/lib/utils/api';

interface AnswerCountsStore {
    counts: Record<number, number>;
    key: string | null;
    hydrate: (counts: Record<number, number>) => void;
    ensure: (key: string) => Promise<void>;
}

let inflight: string | null = null;

export const useAnswerCountsStore = create<AnswerCountsStore>((set, get) => ({
    counts: TASKS_ANSWERS_COUNT,
    key: null,
    hydrate: (counts) => set({ counts }),
    ensure: async (key) => {
        if (get().key === key || inflight === key) return;
        inflight = key;
        const data = await fetchAnswerCounts();
        if (inflight === key) inflight = null;
        if (data) set({ counts: data.counts, key });
    },
}));
