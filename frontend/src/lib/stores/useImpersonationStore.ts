import { create } from 'zustand';
import { fetchImpersonation, impersonateStudent, stopImpersonation } from '@/lib/utils/api';

interface ImpersonationState {
    active: boolean;
    actorLogin: string | null;
    targetLogin: string | null;
    loaded: boolean;
    busy: boolean;
    load: () => Promise<void>;
    start: (studentId: number) => Promise<void>;
    stop: () => Promise<void>;
}

export const useImpersonationStore = create<ImpersonationState>((set, get) => ({
    active: false,
    actorLogin: null,
    targetLogin: null,
    loaded: false,
    busy: false,

    load: async () => {
        const status = await fetchImpersonation();
        set({
            active: status.active,
            actorLogin: status.actorLogin,
            targetLogin: status.targetLogin,
            loaded: true,
        });
    },

    start: async (studentId) => {
        if (get().busy) return;
        set({ busy: true });
        const ok = await impersonateStudent(studentId);
        if (ok) window.location.href = '/';
        else set({ busy: false });
    },

    stop: async () => {
        if (get().busy) return;
        set({ busy: true });
        const ok = await stopImpersonation();
        if (ok) window.location.href = '/account';
        else set({ busy: false });
    },
}));
