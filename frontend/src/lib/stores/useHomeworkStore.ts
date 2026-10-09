import { create } from 'zustand';
import { HomeworkItem, fetchHomework, addHomeworkProblem, deleteLessonTask } from '@/lib/utils/api';

interface HomeworkStore {
    studentId: number | null;
    lessonId: number | null;
    tasks: HomeworkItem[];
    hydrate: (studentId: number, lessonId: number | null, tasks: HomeworkItem[]) => void;
    load: (studentId: number) => Promise<void>;
    toggle: (studentId: number, coords: Coords) => Promise<void>;
}

export interface Coords {
    task: number;
    variation: number;
    level: number;
    problem: number;
}

export const useHomeworkStore = create<HomeworkStore>((set, get) => ({
    studentId: null,
    lessonId: null,
    tasks: [],
    hydrate: (studentId, lessonId, tasks) => set({ studentId, lessonId, tasks }),
    load: async (studentId) => {
        const { lessonId, tasks } = await fetchHomework(studentId);
        set({ studentId, lessonId, tasks });
    },
    toggle: async (studentId, coords) => {
        const existing = get().tasks.find((t) => matches(t, coords) && !t.carried);
        if (existing) await deleteLessonTask(existing.id);
        else await addHomeworkProblem(studentId, coords);
        await get().load(studentId);
    },
}));

function matches(item: HomeworkItem, coords: Coords): boolean {
    return item.task === coords.task && item.variation === coords.variation
        && item.level === coords.level && item.problem === coords.problem;
}

export function useHomeworkFlags(studentId: number | null) {
    const tasks = useHomeworkStore((s) => s.tasks);
    const loaded = useHomeworkStore((s) => s.studentId) === studentId;
    const active = loaded ? tasks.filter((t) => !t.closed) : [];

    return {
        tasks: loaded ? tasks : [],
        hasInVariation: (task: number, variation: number) =>
            active.some((t) => t.task === task && t.variation === variation),
        hasInLevel: (task: number, variation: number, level: number) =>
            active.some((t) => t.task === task && t.variation === variation && t.level === level),
        find: (coords: Coords) => (loaded ? tasks.find((t) => matches(t, coords)) : undefined),
    };
}
