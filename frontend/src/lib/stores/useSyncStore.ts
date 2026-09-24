import { create } from 'zustand';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import { useViewStore } from '@/lib/stores/useViewStore';

type Scope = 'progress' | 'solution' | 'homework' | 'test';

interface SyncState {
    progress: number;
    solution: number;
    homework: number;
    test: number;
    receive: (message: Record<string, unknown>) => void;
    bump: (scopes: Scope[]) => void;
}

function viewedUserId(): number | null {
    const { user } = useAuthStore.getState();
    if (!user) return null;
    return user.role === 'teacher' ? useViewStore.getState().viewedUserId : user.id;
}

export const useSyncStore = create<SyncState>((set) => ({
    progress: 0,
    solution: 0,
    homework: 0,
    test: 0,

    receive: (message) => {
        const owner = message.userId as number | undefined;
        if (owner == null || owner !== viewedUserId()) return;
        const scope = message.scope as Scope;
        if (scope === 'progress') set((s) => ({ progress: s.progress + 1, solution: s.solution + 1 }));
        else if (scope === 'solution') set((s) => ({ solution: s.solution + 1 }));
        else if (scope === 'homework') set((s) => ({ homework: s.homework + 1 }));
        else if (scope === 'test') set((s) => ({ test: s.test + 1 }));
    },

    bump: (scopes) =>
        set((s) => ({
            progress: s.progress + (scopes.includes('progress') ? 1 : 0),
            solution: s.solution + (scopes.includes('solution') ? 1 : 0),
            homework: s.homework + (scopes.includes('homework') ? 1 : 0),
            test: s.test + (scopes.includes('test') ? 1 : 0),
        })),
}));
