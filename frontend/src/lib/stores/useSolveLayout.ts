import { create } from 'zustand';
import { persist } from 'zustand/middleware';

// Как ученик расставил панели страницы решения: запоминается в браузере.
export interface SolveLayout {
    split: number;
    topicsHeight: number | null;
    topicsOpen: boolean;
    answerHeight: number | null;
    answerOpen: boolean;
    codeFontSize: number;
    codeWrap: boolean;
    outputShare: number;
    set: (patch: Partial<Omit<SolveLayout, 'set'>>) => void;
}

export const CODE_FONT_MIN = 10;
export const CODE_FONT_MAX = 24;

export const useSolveLayout = create<SolveLayout>()(
    persist(
        (set) => ({
            split: 0.5,
            topicsHeight: null,
            topicsOpen: true,
            answerHeight: null,
            answerOpen: true,
            codeFontSize: 14,
            codeWrap: false,
            outputShare: 0.35,
            set: (patch) => set(patch),
        }),
        {
            name: 'solve-layout',
            skipHydration: true,
            partialize: ({ set: _set, ...rest }) => rest,
        },
    ),
);

let hydrated = false;

export function hydrateSolveLayout() {
    if (hydrated) return;
    hydrated = true;
    try {
        useSolveLayout.persist.rehydrate();
    } catch {
        /* без хранилища остаются значения по умолчанию */
    }
}
