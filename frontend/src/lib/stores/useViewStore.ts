import { create } from 'zustand';
import { Student, fetchStudents } from '@/lib/utils/api';
import { useAuthStore } from '@/lib/stores/useAuthStore';

interface ViewStore {
    students: Student[];
    viewedUserId: number | null;
    viewedLogin: string | null;
    revision: number;
    hydrateStudents: (students: Student[]) => void;
    setStudents: (students: Student[]) => void;
    loadStudents: () => Promise<void>;
    setViewedStudent: (id: number, login: string) => void;
}

export const useViewStore = create<ViewStore>((set) => ({
    students: [],
    viewedUserId: null,
    viewedLogin: null,
    revision: 0,
    hydrateStudents: (students) =>
        set((s) => ({
            students,
            viewedUserId: s.viewedUserId ?? students[0]?.id ?? null,
            viewedLogin: s.viewedLogin ?? students[0]?.login ?? null,
        })),
    setStudents: (students) =>
        set((s) => ({
            students,
            revision: s.revision + 1,
            viewedLogin:
                students.find((student) => student.id === s.viewedUserId)?.login ?? s.viewedLogin,
        })),
    loadStudents: async () => {
        useViewStore.getState().hydrateStudents(await fetchStudents());
    },
    setViewedStudent: (id, login) => set({ viewedUserId: id, viewedLogin: login }),
}));

export function useViewedUserId(): number | null {
    const role = useAuthStore((s) => s.user?.role);
    const ownId = useAuthStore((s) => s.user?.id ?? null);
    const viewedUserId = useViewStore((s) => s.viewedUserId);
    return role === 'teacher' ? viewedUserId : ownId;
}
