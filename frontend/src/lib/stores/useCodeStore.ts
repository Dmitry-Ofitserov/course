import { create } from 'zustand';
import { saveCode } from '@/lib/utils/api';

interface CodeStore {
    problemId: number | null;
    attemptPosition: number | null;
    studentId: number | null;
    code: string;
    savedCode: string;
    baseUpdatedAt: string | null;
    conflict: { code: string; codeUpdatedAt: string } | null;
    setContext: (
        problemId: number,
        attemptPosition: number,
        initialCode: string,
        studentId?: number | null,
        baseUpdatedAt?: string | null,
    ) => void;
    setCode: (code: string) => void;
    save: () => Promise<void>;
    takeRemote: () => void;
    keepMine: () => Promise<void>;
}

export const useCodeStore = create<CodeStore>((set, get) => ({
    problemId: null,
    attemptPosition: null,
    studentId: null,
    code: '',
    savedCode: '',
    baseUpdatedAt: null,
    conflict: null,
    setContext: (problemId, attemptPosition, initialCode, studentId = null, baseUpdatedAt = null) =>
        set((s) => {
            const sameContext = s.problemId === problemId && s.attemptPosition === attemptPosition && s.studentId === studentId;
            if (sameContext && s.code !== s.savedCode) return { baseUpdatedAt: s.baseUpdatedAt };
            return {
                problemId,
                attemptPosition,
                studentId,
                code: initialCode ?? '',
                savedCode: initialCode ?? '',
                baseUpdatedAt,
                conflict: null,
            };
        }),
    setCode: (code) => set({ code }),
    save: async () => {
        const { problemId, attemptPosition, studentId, code, savedCode, baseUpdatedAt } = get();
        if (problemId == null || attemptPosition == null || code === savedCode) return;
        const result = await saveCode(problemId, attemptPosition, code, studentId, baseUpdatedAt);
        if (result.ok) {
            set({ savedCode: code, baseUpdatedAt: result.codeUpdatedAt ?? null, conflict: null });
        } else if (result.conflict) {
            set({ conflict: result.conflict });
        }
    },
    takeRemote: () => {
        const { conflict } = get();
        if (!conflict) return;
        set({
            code: conflict.code,
            savedCode: conflict.code,
            baseUpdatedAt: conflict.codeUpdatedAt,
            conflict: null,
        });
    },
    keepMine: async () => {
        const { conflict } = get();
        if (!conflict) return;
        set({ baseUpdatedAt: conflict.codeUpdatedAt, conflict: null });
        await get().save();
    },
}));
