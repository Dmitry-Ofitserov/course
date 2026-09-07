import { create } from 'zustand';
import { saveCode } from '@/lib/utils/api';

interface CodeStore {
    problemId: number | null;
    attemptPosition: number | null;
    code: string;
    savedCode: string;
    setContext: (problemId: number, attemptPosition: number, initialCode: string) => void;
    setCode: (code: string) => void;
    save: () => Promise<void>;
}

export const useCodeStore = create<CodeStore>((set, get) => ({
    problemId: null,
    attemptPosition: null,
    code: '',
    savedCode: '',
    setContext: (problemId, attemptPosition, initialCode) =>
        set((s) => {
            const sameContext = s.problemId === problemId && s.attemptPosition === attemptPosition;
            if (sameContext && s.code !== s.savedCode) return {};
            return {
                problemId,
                attemptPosition,
                code: initialCode ?? '',
                savedCode: initialCode ?? '',
            };
        }),
    setCode: (code) => set({ code }),
    save: async () => {
        const { problemId, attemptPosition, code, savedCode } = get();
        if (problemId == null || attemptPosition == null || code === savedCode) return;
        const ok = await saveCode(problemId, attemptPosition, code);
        if (ok) set({ savedCode: code });
    },
}));
