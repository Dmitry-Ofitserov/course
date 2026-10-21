import { cache } from 'react';
import {
    serverFetchAnswerCounts,
    serverFetchScoreConversion,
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
    conversion: null,
};

export const loadViewer = cache(async () => {
    const user = await serverFetchMe();
    if (!user) return { user: null, students: [], effectiveUserId: null };
    const students = user.role === 'teacher' ? await serverFetchStudents() : [];
    const effectiveUserId: number | null = user.role === 'teacher' ? students[0]?.id ?? null : user.id;
    return { user, students, effectiveUserId };
});

export const loadBootstrap = cache(async (): Promise<BootstrapData> => {
    const { user, students, effectiveUserId } = await loadViewer();
    if (!user) return EMPTY;

    const [userProgress, homework, tooltips, taskGroups, answerCounts, conversion] = await Promise.all([
        effectiveUserId != null ? serverFetchUserProgress(effectiveUserId) : null,
        effectiveUserId != null ? serverFetchHomework(effectiveUserId) : null,
        serverFetchTooltips(),
        serverFetchTaskGroups(),
        serverFetchAnswerCounts(),
        serverFetchScoreConversion(),
    ]);

    return { user, students, userProgress, effectiveUserId, homework, tooltips, taskGroups, answerCounts, conversion };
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
