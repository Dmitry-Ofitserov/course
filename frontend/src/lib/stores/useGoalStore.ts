import { create } from 'zustand';
import { StudentGoal, fetchGoal, saveGoal, deleteGoal } from '@/lib/utils/api';

interface GoalStore {
    studentId: number | null;
    goal: StudentGoal | null;
    revision: number;
    load: (studentId: number | null) => Promise<void>;
    save: (studentId: number, targetPrimary: number, deadline: string) => Promise<string | null>;
    remove: (studentId: number) => Promise<void>;
}

export const useGoalStore = create<GoalStore>((set, get) => ({
    studentId: null,
    goal: null,
    revision: 0,
    load: async (studentId) => {
        set({ studentId, goal: studentId === get().studentId ? get().goal : null });
        const goal = await fetchGoal(studentId);
        if (get().studentId === studentId) set({ goal });
    },
    save: async (studentId, targetPrimary, deadline) => {
        const failure = await saveGoal(studentId, targetPrimary, deadline);
        if (failure) return failure;
        await get().load(studentId);
        set((s) => ({ revision: s.revision + 1 }));
        return null;
    },
    remove: async (studentId) => {
        await deleteGoal(studentId);
        await get().load(studentId);
        set((s) => ({ revision: s.revision + 1 }));
    },
}));
