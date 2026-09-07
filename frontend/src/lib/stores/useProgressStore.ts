import { create } from 'zustand';
import { fetchUserProgress } from '@/lib/utils/api';
import { 
    calculateAllTasksProgress, 
    calculateAllTopicsCompletion, 
    calculateOverallProgress,
    calculateTaskProgress,
    calculateVariationProgress,
    checkTopicCompletion,
} from '@/lib/utils/progressCalculator';
import { produce } from 'immer';

export interface TaskCompletion {
    title: string;
    variations: {
        [variationOrder: string]: VariationCompletion;
    };
}

export interface VariationCompletion {
    id?: number;
    is_hidden?: boolean;
    title: string;
    curlvl: string;
    levels: {
        [level: string]: {
            problems: { id: number; progress: number; solvedAttempt: number, lastAttempts: number, is_hidden?: boolean }[];
            controls: { id: number; progress: number; solvedAttempt: number, lastAttempts: number, is_hidden?: boolean }[];
            topics: {
                [topicId: string]: {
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
    initializeProgress: (userId: number) => Promise<void>;
    updateProgressAfterSubmit: (
        taskId: string | number,
        variationOrder: string | number,
        levelKey: string,
        problemId: number,
        isCorrect: number,
    ) => void;
}

export const useProgressStore = create<ProgressStore>((set) => ({
    completionData: null,
    progressData: null,
    initializeProgress: async (userId: number) => {
        const data = await fetchUserProgress(userId);
        const userProgress = data.userProgress;
        console.log("User progress loaded: ", userProgress);
        const withTopics = calculateAllTopicsCompletion(userProgress);
        console.log("Added topics completion:", withTopics);
        const progress = calculateAllTasksProgress(withTopics);
        console.log("Calculated progress for each task:", progress);
        const finalProgress = calculateOverallProgress(progress);
        console.log("Added overall progress", finalProgress);
        
        set({ 
            completionData: withTopics,
            progressData: finalProgress
        });
    },
    updateProgressAfterSubmit: (taskId, variationOrder, levelKey, problemId, isCorrect) => {
        console.log("isCorrect:", isCorrect);
        const state = useProgressStore.getState();
        const { completionData, progressData } = state;
        if (!completionData || !progressData) return;

        const updatedCompletion = produce(completionData, (draft: CompletionData) => {
            const task = draft.tasks[taskId];
            const variation = task.variations[variationOrder];
            const level = variation.levels[levelKey];

            const problem = level.problems.find(p => p.id === problemId) || level.controls.find(p => p.id === problemId);

            if (problem) {
                if (isCorrect !== 2) problem.progress += 1;
                if (isCorrect === 1 && problem.solvedAttempt === 0) problem.solvedAttempt = problem.progress - 1;
                if (isCorrect === 2) problem.lastAttempts += 1;
            }

            for (const [topicId, topic] of Object.entries(level.topics)) {
                topic.completion = checkTopicCompletion(topic.problems, level.problems);
            }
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