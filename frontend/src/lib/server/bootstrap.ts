import { cache } from 'react';
import {
    serverFetchAnswerCounts,
    serverFetchHomework,
    serverFetchMe,
    serverFetchStudents,
    serverFetchTaskGroups,
    serverFetchTooltips,
    serverFetchUserProgress,
} from '@/lib/utils/serverApi';
import type { BootstrapData } from '@/components/StoreHydrator';

const EMPTY: BootstrapData = {
    user: null,
    students: [],
    userProgress: null,
    effectiveUserId: null,
    homework: null,
    tooltips: null,
    taskGroups: null,
    answerCounts: null,
};

export const loadBootstrap = cache(async (): Promise<BootstrapData> => {
    const user = await serverFetchMe();
    if (!user) return EMPTY;

    const students = user.role === 'teacher' ? await serverFetchStudents() : [];
    const effectiveUserId = user.role === 'teacher' ? students[0]?.id ?? null : user.id;

    const [userProgress, homework, tooltips, taskGroups, answerCounts] = await Promise.all([
        effectiveUserId != null ? serverFetchUserProgress(effectiveUserId) : null,
        effectiveUserId != null ? serverFetchHomework(effectiveUserId) : null,
        serverFetchTooltips(),
        serverFetchTaskGroups(),
        serverFetchAnswerCounts(),
    ]);

    return { user, students, userProgress, effectiveUserId, homework, tooltips, taskGroups, answerCounts };
});

export interface BootstrapTask {
    id: number;
    title: string;
}

export function bootstrapTasks(userProgress: unknown): BootstrapTask[] {
    const tasks = (userProgress as { tasks?: Record<string, { title?: string }> } | null)?.tasks;
    if (!tasks) return [];
    return Object.keys(tasks)
        .map((key) => ({ id: Number(key), title: tasks[key]?.title || '' }))
        .sort((a, b) => a.id - b.id);
}
