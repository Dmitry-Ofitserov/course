import { LEVELS_WEIGHT } from '@/lib/constants';
import { useConversionStore } from '@/lib/stores/useConversionStore';
import { produce } from 'immer';
import { CompletionData, TaskCompletion, VariationCompletion, TaskProgress, ProgressData } from '../stores/useProgressStore';


export function calculateAllTasksProgress(completionData: CompletionData): ProgressData {
    const taskIds = Object.keys(completionData.tasks);
    const tasksProgress = taskIds.reduce<Record<string, TaskProgress>>(
        (acc, taskId) => {
            const task = completionData.tasks[taskId];

            const variationsProgress: Record<string, number> = {};
            for (const [variationOrder, variation] of Object.entries(task.variations)) {
                variationsProgress[variationOrder] = calculateVariationProgress(variation);
            }

            const taskProgress = {
                progress: 0,
                variationsProgress: variationsProgress,
            }

            acc[taskId] = calculateTaskProgress(taskProgress);
            return acc;
        },
        {}
    );

    console.log("final tasksProgress:", tasksProgress);

    return {
        primaryScore: 0,
        secondaryScore: 0,
        tasksProgress: tasksProgress
    };
}

export function calculateAllTopicsCompletion(completionData: CompletionData): CompletionData {
    return produce(completionData, draft => {
        for (const [taskId, task] of Object.entries(draft.tasks)) {
            for (const [variationOrder, variation] of Object.entries(task.variations)) {
                for (const [levelOrder, level] of Object.entries(variation.levels)) {
                    for (const [topicOrder, topic] of Object.entries(level.topics)) {
                        topic.completion = checkTopicCompletion([...topic.problems], level.problems);

                    }
                }
            }
        }
    });
}

export function checkTopicCompletion(
    topicProblems: number[],
    problemsArray: { id: number; progress: number; solvedAttempt: number; lastAttempts: number }[],
): number {
    const solvedMap = Object.fromEntries(problemsArray.map(problem => [problem.id, problem.solvedAttempt > 0]))
    for (const problemId of topicProblems) {
        if (problemId in solvedMap && !solvedMap[problemId]) {
            return 0;
        }
    }
    return 1;
}

type LevelItems = { problems: { solvedAttempt: number }[]; controls: { solvedAttempt: number }[] };

export function levelProgress(level: LevelItems | undefined): number {
    if (!level) return 0;
    if (level.controls.length > 0 && level.controls.every((control) => control.solvedAttempt > 0)) return 1;
    const all = [...level.problems, ...level.controls];
    if (all.length === 0) return 0;
    return all.filter((item) => item.solvedAttempt > 0).length / all.length;
}

export function levelComplete(level: LevelItems | undefined): boolean {
    return levelProgress(level) >= 1;
}

export function calculateVariationProgress(variation: VariationCompletion): number {
    let variationProgress = 0;
    for (const [levelKey, level] of Object.entries(variation.levels)) {
        variationProgress += LEVELS_WEIGHT[levelKey as keyof typeof LEVELS_WEIGHT] * levelProgress(level);
    }
    return variationProgress;
}

export function calculateTaskProgress(task: TaskProgress): TaskProgress {
    const variationValues = Object.values(task.variationsProgress);
    const taskProgress = variationValues.length > 0 
        ? variationValues.reduce((acc, progress) => acc + progress, 0) / variationValues.length
        : 0;    const newTaskProgress = produce(task, (draft) => {
        draft.progress = taskProgress;
    });
    return newTaskProgress;
}

export function convertScore(primaryScore: number): number {
    const table = useConversionStore.getState().table;
    const last = table.length - 1;
    if (primaryScore <= 0) return table[0][1];
    if (primaryScore >= last) return table[last][1];

    const lowerBound = Math.floor(primaryScore);
    const difference = primaryScore - lowerBound;

    const [, y0] = table[lowerBound];
    const [, y1] = table[lowerBound + 1];

    return y0 + difference * (y1 - y0);
}

export function secondaryForPrimary(primaryScore: number): number {
    return Math.round(convertScore(primaryScore));
}

export function calculateOverallProgress(progressData: ProgressData): ProgressData {
    let primaryScore = 0;

    for (const taskId of Object.keys(progressData.tasksProgress)) {
        if (progressData.tasksProgress[taskId]) {
            if (taskId == "19") {primaryScore += progressData.tasksProgress[taskId].progress*3}
            else if (taskId == "26" || taskId == "27") {primaryScore += progressData.tasksProgress[taskId].progress*2}
            else primaryScore += progressData.tasksProgress[taskId].progress;
        }
    }

    const secondaryScore = convertScore(primaryScore);
    return produce(progressData, draft => {
        draft.primaryScore = primaryScore;
        draft.secondaryScore = secondaryScore;
    });
}
export function computeLevelState(variation: VariationCompletion, storedLevel: number) {
    const controls = ['lvl1', 'lvl2', 'lvl3'].map((key) =>
        (variation.levels[key]?.controls || [])
            .filter((control) => !control.is_hidden)
            .map((control) => control.solvedAttempt),
    );
    let realLevel = 0;
    for (const solved of controls) {
        if (solved.length === 0 || solved.some((attempt) => !(attempt > 0))) break;
        realLevel += 1;
    }
    let earned = 0;
    for (const [index, solved] of controls.entries()) {
        if (solved.length === 0) break;
        if (solved.every((attempt) => attempt > 0)) earned = index + 1;
    }
    const curlvl = Math.max(storedLevel, earned);
    const pendingControls = controls.slice(0, curlvl).flatMap((solved, index) => {
        const unsolved = solved.filter((attempt) => !(attempt > 0)).length;
        return unsolved > 0 || solved.length === 0 ? [{ level: index + 1, count: unsolved }] : [];
    });
    return { realLevel, curlvl, pendingControls };
}

export function primaryForSecondary(secondary: number): number {
    const table = useConversionStore.getState().table;
    for (let i = 0; i < table.length - 1; i++) {
        const [x0, y0] = table[i];
        const [x1, y1] = table[i + 1];
        if (secondary <= y1) return x0 + (y1 === y0 ? 0 : ((secondary - y0) / (y1 - y0)) * (x1 - x0));
    }
    return table[table.length - 1][0];
}

const LEVEL_KEYS = ['lvl1', 'lvl2', 'lvl3'];

export function openLevel(variation: VariationCompletion): number {
    const controls = LEVEL_KEYS.map((key) =>
        (variation.levels[key]?.controls || [])
            .filter((control) => !control.is_hidden)
            .map((control) => control.solvedAttempt),
    );
    let level = 1;
    for (const solved of controls.slice(0, -1)) {
        if (solved.length > 0 && solved.some((attempt) => !(attempt > 0))) break;
        level += 1;
    }
    const touched = LEVEL_KEYS.flatMap((key, index) => {
        const entry = variation.levels[key];
        const items = [...(entry?.problems || []), ...(entry?.controls || [])];
        return items.some((item) => item.progress > 1 || item.solvedAttempt > 0 || item.lastAttempts > 0) ? [index + 1] : [];
    });
    const stored = parseInt(String(variation.curlvl)) || 0;
    return Math.min(LEVEL_KEYS.length, Math.max(level, stored + 1, ...touched));
}
