'use client';

import { create } from 'zustand';
import type { EditablePage } from '@/components/theory/SolutionPages';

interface AttemptDrafts {
    code: Record<number, string>;
    pages: EditablePage[] | null;
    uploads: string[];
}

interface SolutionDraftsState {
    drafts: Record<number, AttemptDrafts>;
    setCode: (attemptId: number, index: number, value: string, saved: string) => void;
    dropCode: (attemptId: number, index: number) => void;
    removeCodeTab: (attemptId: number, index: number) => void;
    setPages: (attemptId: number, pages: EditablePage[] | null) => void;
    addUpload: (attemptId: number, filename: string) => void;
    dropPages: (attemptId: number) => string[];
}

const EMPTY: AttemptDrafts = { code: {}, pages: null, uploads: [] };

export const useSolutionDrafts = create<SolutionDraftsState>((set, get) => {
    const update = (attemptId: number, change: (drafts: AttemptDrafts) => AttemptDrafts) =>
        set((state) => ({ drafts: { ...state.drafts, [attemptId]: change(state.drafts[attemptId] ?? EMPTY) } }));

    return {
        drafts: {},
        setCode: (attemptId, index, value, saved) =>
            update(attemptId, (drafts) => {
                const code = { ...drafts.code };
                if (value === saved) delete code[index];
                else code[index] = value;
                return { ...drafts, code };
            }),
        dropCode: (attemptId, index) =>
            update(attemptId, (drafts) => {
                const code = { ...drafts.code };
                delete code[index];
                return { ...drafts, code };
            }),
        removeCodeTab: (attemptId, index) =>
            update(attemptId, (drafts) => {
                const code: Record<number, string> = {};
                for (const [key, value] of Object.entries(drafts.code)) {
                    const position = Number(key);
                    if (position < index) code[position] = value;
                    else if (position > index) code[position - 1] = value;
                }
                return { ...drafts, code };
            }),
        setPages: (attemptId, pages) => update(attemptId, (drafts) => ({ ...drafts, pages })),
        addUpload: (attemptId, filename) =>
            update(attemptId, (drafts) => ({ ...drafts, uploads: [...drafts.uploads, filename] })),
        dropPages: (attemptId) => {
            const uploads = get().drafts[attemptId]?.uploads ?? [];
            update(attemptId, (drafts) => ({ ...drafts, pages: null, uploads: [] }));
            return uploads;
        },
    };
});

function hasUnsaved(): boolean {
    return Object.values(useSolutionDrafts.getState().drafts).some(
        (drafts) => Object.keys(drafts.code).length > 0 || drafts.pages !== null,
    );
}

if (typeof window !== 'undefined') {
    window.addEventListener('beforeunload', (event) => {
        if (!hasUnsaved()) return;
        event.preventDefault();
        event.returnValue = '';
    });
}
