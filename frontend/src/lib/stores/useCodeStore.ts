import { create } from 'zustand';
import { saveCode } from '@/lib/utils/api';

interface CodeStore {
    problemId: number | null;
    attemptPosition: number | null;
    studentId: number | null;
    code: string;
    savedCode: string;
    setContext: (problemId: number, attemptPosition: number, initialCode: string, studentId?: number | null) => void;
    setCode: (code: string) => void;
    save: () => Promise<void>;
}

export const useCodeStore = create<CodeStore>((set, get) => ({
    problemId: null,
    attemptPosition: null,
    studentId: null,
    code: '',
    savedCode: '',
    setContext: (problemId, attemptPosition, initialCode, studentId = null) =>
        set((s) => {
            const sameContext = s.problemId === problemId && s.attemptPosition === attemptPosition && s.studentId === studentId;
            if (sameContext && s.code !== s.savedCode) return {};
            return {
                problemId,
                attemptPosition,
                studentId,
                code: initialCode ?? '',
                savedCode: initialCode ?? '',
            };
        }),
    setCode: (code) => set({ code }),
    save: async () => {
        const { problemId, attemptPosition, studentId, code, savedCode } = get();
        if (problemId == null || attemptPosition == null || code === savedCode) return;
        const ok = await saveCode(problemId, attemptPosition, code, studentId);
        if (ok) set({ savedCode: code });
    },
}));
