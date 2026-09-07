import { create } from 'zustand';
import { Student, fetchStudents } from '@/lib/utils/api';
import { useAuthStore } from '@/lib/stores/useAuthStore';

interface ViewStore {
    students: Student[];
    viewedUserId: number | null;
    viewedLogin: string | null;
    loadStudents: () => Promise<void>;
    setViewedStudent: (id: number, login: string) => void;
}

export const useViewStore = create<ViewStore>((set) => ({
    students: [],
    viewedUserId: null,
    viewedLogin: null,
    loadStudents: async () => {
        const students = await fetchStudents();
        set((s) => ({
            students,
            viewedUserId: s.viewedUserId ?? students[0]?.id ?? null,
            viewedLogin: s.viewedLogin ?? students[0]?.login ?? null,
        }));
    },
    setViewedStudent: (id, login) => set({ viewedUserId: id, viewedLogin: login }),
}));

export function useViewedUserId(): number | null {
    const role = useAuthStore((s) => s.user?.role);
    const ownId = useAuthStore((s) => s.user?.id ?? null);
    const viewedUserId = useViewStore((s) => s.viewedUserId);
    return role === 'teacher' ? viewedUserId : ownId;
}
