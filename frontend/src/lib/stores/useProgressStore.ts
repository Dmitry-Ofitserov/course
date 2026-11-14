import { create } from 'zustand';
import { fetchUserProgress, SubmitResult } from '@/lib/utils/api';
import { 
    calculateAllTasksProgress, 
    calculateOverallProgress,
    calculateTaskProgress,
    calculateVariationProgress,
} from '@/lib/utils/progressCalculator';
import { markKeys, useFreshMarks } from '@/lib/utils/topics';
import { computeLevelState } from '@/lib/utils/progressCalculator';
import { produce } from 'immer';

export interface TaskCompletion {
    title: string;
    variations: {
        [variationOrder: string]: VariationCompletion;
    };
}

export interface PendingControl {
    level: number;
    count: number;
}

export interface VariationCompletion {
    id?: number;
    is_hidden?: boolean;
    title: string;
    curlvl: string;
    realLevel?: number;
    pendingControls?: PendingControl[];
    levels: {
        [level: string]: {
            problems: { id: number; progress: number; solvedAttempt: number, lastAttempts: number, reopened?: number[], is_hidden?: boolean }[];
            controls: { id: number; progress: number; solvedAttempt: number, lastAttempts: number, reopened?: number[], is_hidden?: boolean }[];
        };
    };
    topics?: TopicInfo[];
}

export interface TagInfo {
    id: number;
    title: string;
    level: number | null;
    total: number;
    problems: number[];
}

export interface TopicInfo {
    id: number;
    title: string;
    basic?: boolean;
    level: number | null;
    total: number;
    problems: number[];
    tags: TagInfo[];
}
export interface CompletionData {
    tasks: {
        [taskId: string]: TaskCompletion;
    };
}

export interface ProgressData {
    primaryScore: number;
    secondaryScore: number;
    tasksProgress: {
        [taskId: string]: TaskProgress;
    };
}

export interface TaskProgress {
    progress: number;
    variationsProgress: {
        [variationPosition: string]: number;
    };
};

interface ProgressStore {
    completionData: CompletionData | null;
    progressData: ProgressData | null;
    loadedUserId: number | null;
    hydrateProgress: (userId: number, userProgress: CompletionData) => void;
    initializeProgress: (userId: number) => Promise<void>;
    updateProgressAfterSubmit: (
        taskId: string | number,
        variationOrder: string | number,
        levelKey: string,
        problemId: number,
        isCorrect: number,
        server?: Pick<SubmitResult, 'progress' | 'solvedAttempt' | 'lastAttempts' | 'reopened' | 'topicIds' | 'tagIds'>,
    ) => void;
}

export const useProgressStore = create<ProgressStore>((set) => ({
    completionData: null,
    progressData: null,
    loadedUserId: null,
    hydrateProgress: (userId: number, userProgress: CompletionData) => {
        const progress = calculateAllTasksProgress(userProgress);
        const finalProgress = calculateOverallProgress(progress);

        set({
            completionData: userProgress,
            progressData: finalProgress,
            loadedUserId: userId
        });
    },
    initializeProgress: async (userId: number) => {
        const data = await fetchUserProgress(userId);
        useProgressStore.getState().hydrateProgress(userId, data.userProgress);
    },
    updateProgressAfterSubmit: (taskId, variationOrder, levelKey, problemId, isCorrect, server) => {
        const state = useProgressStore.getState();
        const { completionData, progressData } = state;
        if (!completionData || !progressData) return;

        const updatedCompletion = produce(completionData, (draft: CompletionData) => {
            const task = draft.tasks[taskId];
            const variation = task.variations[variationOrder];
            const level = variation.levels[levelKey];

            const problem = level.problems.find(p => p.id === problemId) || level.controls.find(p => p.id === problemId);

            if (problem && server?.progress != null) {
                problem.progress = server.progress;
                problem.solvedAttempt = server.solvedAttempt ?? 0;
                problem.lastAttempts = server.lastAttempts ?? 0;
                problem.reopened = server.reopened ?? [];
            } else if (problem) {
                if (isCorrect !== 2) problem.progress += 1;
                if (isCorrect === 1 && problem.solvedAttempt === 0) problem.solvedAttempt = problem.progress - 1;
                if (isCorrect === 2) problem.lastAttempts += 1;
            }

            const topicIds = new Set(server?.topicIds ?? []);
            const tagIds = new Set(server?.tagIds ?? []);
            for (const topic of variation.topics ?? []) {
                if (topicIds.has(topic.id) && !topic.problems.includes(problemId)) topic.problems.push(problemId);
                for (const tag of topic.tags) {
                    if (tagIds.has(tag.id) && !tag.problems.includes(problemId)) tag.problems.push(problemId);
                }
            }

            const levelState = computeLevelState(variation, parseInt(String(variation.curlvl)) || 0);
            variation.curlvl = String(levelState.curlvl);
            variation.realLevel = levelState.realLevel;
            variation.pendingControls = levelState.pendingControls;
        });

        const updatedTask = updatedCompletion.tasks[taskId];
        const updatedVariation = updatedTask.variations[variationOrder];
        const learnedBefore = markKeys(completionData.tasks[taskId]?.variations[variationOrder]);
        useFreshMarks.getState().mark([...markKeys(updatedVariation)].filter((key) => !learnedBefore.has(key)));
        const updatedVariationProgress = calculateVariationProgress(updatedVariation);

        const updatedTaskProgress = {
            ...progressData.tasksProgress[taskId],
            variationsProgress: {
                ...progressData.tasksProgress[taskId].variationsProgress,
                [variationOrder]: updatedVariationProgress
            }
        };

        const finalTaskProgress = calculateTaskProgress(updatedTaskProgress);

        const updatedTasksProgress = {
            ...progressData.tasksProgress,
            [taskId]: finalTaskProgress,
        };

        const updatedProgressData = {
            ...progressData,
            tasksProgress: updatedTasksProgress
        };

        const finalProgressData = calculateOverallProgress(updatedProgressData);
        
        set({
            completionData: updatedCompletion,
            progressData: finalProgressData
        })

    }
}));