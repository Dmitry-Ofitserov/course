import { create } from 'zustand';
import { ExamDate, fetchExamDates, saveExamDates } from '@/lib/utils/api';

interface ExamDatesStore {
    dates: ExamDate[];
    loaded: boolean;
    revision: number;
    load: () => Promise<void>;
    save: (dates: ExamDate[]) => Promise<string | null>;
}

export const useExamDatesStore = create<ExamDatesStore>((set) => ({
    dates: [],
    loaded: false,
    revision: 0,
    load: async () => {
        const dates = await fetchExamDates();
        if (dates) set({ dates, loaded: true });
    },
    save: async (dates) => {
        const result = await saveExamDates(dates);
        if (result.error) return result.error;
        set((s) => ({ dates: result.dates ?? [], loaded: true, revision: s.revision + 1 }));
        return null;
    },
}));
