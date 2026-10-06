import { create } from 'zustand';
import { fetchUserProgress, SubmitResult } from '@/lib/utils/api';
import { 
    calculateAllTasksProgress, 
    calculateAllTopicsCompletion, 
    calculateOverallProgress,
    calculateTaskProgress,
    calculateVariationProgress,
    checkTopicCompletion,
} from '@/lib/utils/progressCalculator';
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
            topics: {
                [topicId: string]: {
                    id: number;
                    title: string;
                    problems: number[];
                    completion: number;
                }
            }
        };
    };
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
        server?: Pick<SubmitResult, 'progress' | 'solvedAttempt' | 'lastAttempts' | 'reopened'>,
    ) => void;
}

export const useProgressStore = create<ProgressStore>((set) => ({
    completionData: null,
    progressData: null,
    loadedUserId: null,
    hydrateProgress: (userId: number, userProgress: CompletionData) => {
        const withTopics = calculateAllTopicsCompletion(userProgress);
        const progress = calculateAllTasksProgress(withTopics);
        const finalProgress = calculateOverallProgress(progress);

        set({
            completionData: withTopics,
            progressData: finalProgress,
            loadedUserId: userId
        });
    },
    initializeProgress: async (userId: number) => {
        const data = await fetchUserProgress(userId);
        useProgressStore.getState().hydrateProgress(userId, data.userProgress);
    },
    updateProgressAfterSubmit: (taskId, variationOrder, levelKey, problemId, isCorrect, server) => {
        console.log("isCorrect:", isCorrect);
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

            for (const [topicId, topic] of Object.entries(level.topics)) {
                topic.completion = checkTopicCompletion(topic.problems, level.problems);
            }

            const levelState = computeLevelState(variation, parseInt(String(variation.curlvl)) || 0);
            variation.curlvl = String(levelState.curlvl);
            variation.realLevel = levelState.realLevel;
            variation.pendingControls = levelState.pendingControls;
        });

        const updatedTask = updatedCompletion.tasks[taskId];
        const updatedVariation = updatedTask.variations[variationOrder];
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