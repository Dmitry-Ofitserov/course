'use client';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import { useViewStore } from '@/lib/stores/useViewStore';
import { useProgressStore, type CompletionData } from '@/lib/stores/useProgressStore';
import { useHomeworkStore } from '@/lib/stores/useHomeworkStore';
import { useTooltipStore } from '@/lib/stores/useTooltipStore';
import { useTaskConfigStore } from '@/lib/stores/useTaskConfigStore';
import { useAnswerCountsStore } from '@/lib/stores/useAnswerCountsStore';
import { useConversionStore } from '@/lib/stores/useConversionStore';
import type { AuthUser, HomeworkItem, HomeworkLesson, Student, TaskGroupConfig, TooltipRecord } from '@/lib/utils/api';

export interface BootstrapData {
    user: AuthUser | null;
    students: Student[];
    userProgress: unknown;
    effectiveUserId: number | null;
    homework: { lessonId: number | null; tasks: HomeworkItem[]; lessons?: HomeworkLesson[] } | null;
    tooltips: TooltipRecord[] | null;
    taskGroups: TaskGroupConfig[] | null;
    answerCounts: Record<number, number> | null;
    conversion: number[] | null;
}

const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export default function StoreHydrator({ data }: { data: BootstrapData }) {
    const done = useRef(false);

    useBeforePaint(() => {
        if (done.current) return;
        done.current = true;

        if (data.user) {
            useAuthStore.setState({ user: data.user, status: 'authenticated' });
        }
        if (data.students.length > 0) {
            useViewStore.getState().hydrateStudents(data.students);
        }
        if (data.conversion) {
            useConversionStore.getState().hydrate(data.conversion);
        }
        if (data.userProgress && data.effectiveUserId != null) {
            useProgressStore
                .getState()
                .hydrateProgress(data.effectiveUserId, data.userProgress as CompletionData);
        }
        if (data.homework && data.effectiveUserId != null) {
            useHomeworkStore
                .getState()
                .hydrate(data.effectiveUserId, data.homework.lessonId, data.homework.tasks, data.homework.lessons ?? []);
        }
        if (data.tooltips) {
            useTooltipStore.getState().hydrate(data.tooltips);
        }
        if (data.taskGroups) {
            useTaskConfigStore.getState().hydrate(data.taskGroups);
        }
        if (data.answerCounts) {
            useAnswerCountsStore.getState().hydrate(data.answerCounts);
        }
    }, [data]);

    return null;
}
