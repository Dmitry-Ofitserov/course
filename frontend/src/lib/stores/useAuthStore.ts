import { create } from 'zustand';
import {
    AuthUser,
    fetchMe,
    loginRequest,
    logoutRequest,
} from '@/lib/utils/api';

type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated';

interface AuthStore {
    user: AuthUser | null;
    status: AuthStatus;
    loadMe: () => Promise<AuthUser | null>;
    login: (login: string, password: string) => Promise<boolean>;
    logout: () => Promise<void>;
    isTeacher: () => boolean;
    setLastLocation: (partial: { task_id?: number; level?: number[] }) => void;
}

export const useAuthStore = create<AuthStore>((set, get) => ({
    user: null,
    status: 'loading',
    loadMe: async () => {
        const user = await fetchMe();
        set({ user, status: user ? 'authenticated' : 'unauthenticated' });
        return user;
    },
    login: async (login: string, password: string) => {
        const ok = await loginRequest(login, password);
        if (!ok) return false;
        const user = await fetchMe();
        set({ user, status: user ? 'authenticated' : 'unauthenticated' });
        return !!user;
    },
    logout: async () => {
        await logoutRequest();
        set({ user: null, status: 'unauthenticated' });
    },
    isTeacher: () => get().user?.role === 'teacher',
    setLastLocation: (partial) =>
        set((s) => {
            if (!s.user) return {};
            const loc = s.user.last_location ? [...s.user.last_location] : [];
            while (loc.length < 5) loc.push(null);
            if (partial.task_id !== undefined) loc[0] = partial.task_id;
            if (partial.level) {
                loc[1] = partial.level[0];
                loc[2] = partial.level[1];
                loc[3] = partial.level[2];
                loc[4] = partial.level[3];
            }
            return { user: { ...s.user, last_location: loc } };
        }),
}));
