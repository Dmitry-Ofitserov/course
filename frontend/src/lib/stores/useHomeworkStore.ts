import { create } from 'zustand';
import {
    HomeworkItem, HomeworkLesson, fetchHomework, addHomeworkProblem, deleteLessonTask, addHomeworkLesson, removeHomeworkLesson,
} from '@/lib/utils/api';

interface HomeworkStore {
    studentId: number | null;
    lessonId: number | null;
    tasks: HomeworkItem[];
    lessons: HomeworkLesson[];
    hydrate: (studentId: number, lessonId: number | null, tasks: HomeworkItem[], lessons?: HomeworkLesson[]) => void;
    load: (studentId: number) => Promise<void>;
    toggle: (studentId: number, coords: Coords) => Promise<void>;
    toggleLesson: (studentId: number, interactiveLessonId: number) => Promise<void>;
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
    lessons: [],
    hydrate: (studentId, lessonId, tasks, lessons = []) => set({ studentId, lessonId, tasks, lessons }),
    load: async (studentId) => {
        const { lessonId, tasks, lessons } = await fetchHomework(studentId);
        set({ studentId, lessonId, tasks, lessons: lessons ?? [] });
    },
    toggle: async (studentId, coords) => {
        const existing = get().tasks.find((t) => matches(t, coords) && !t.carried);
        if (existing) await deleteLessonTask(existing.id);
        else await addHomeworkProblem(studentId, coords);
        await get().load(studentId);
    },
    toggleLesson: async (studentId, interactiveLessonId) => {
        const existing = get().lessons.find((l) => l.lessonId === interactiveLessonId && !l.carried && !l.next)
            ?? get().lessons.find((l) => l.lessonId === interactiveLessonId && l.next);
        if (existing) await removeHomeworkLesson(existing.id);
        else await addHomeworkLesson(studentId, interactiveLessonId);
        await get().load(studentId);
    },
}));

function matches(item: HomeworkItem, coords: Coords): boolean {
    return item.task === coords.task && item.variation === coords.variation
        && item.level === coords.level && item.problem === coords.problem;
}

export function useHomeworkFlags(studentId: number | null) {
    const tasks = useHomeworkStore((s) => s.tasks);
    const lessons = useHomeworkStore((s) => s.lessons);
    const loaded = useHomeworkStore((s) => s.studentId) === studentId;
    const active = loaded ? tasks.filter((t) => !t.closed) : [];
    const activeLessons = loaded ? lessons.filter((l) => !l.closed) : [];

    return {
        tasks: loaded ? tasks : [],
        lessons: loaded ? lessons : [],
        hasInVariation: (task: number, variation: number) =>
            active.some((t) => t.task === task && t.variation === variation)
            || activeLessons.some((l) => l.task === task && l.variation === variation),
        hasInLevel: (task: number, variation: number, level: number) =>
            active.some((t) => t.task === task && t.variation === variation && t.level === level)
            || activeLessons.some((l) => l.task === task && l.variation === variation && l.level === level),
        find: (coords: Coords) => (loaded ? tasks.find((t) => matches(t, coords)) : undefined),
        findLesson: (interactiveLessonId: number) => (loaded ? lessons.find((l) => l.lessonId === interactiveLessonId) : undefined),
    };
}
