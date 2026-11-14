import { levelComplete } from '@/lib/utils/progressCalculator';
import { TASK_GROUPS } from '@/lib/constants';
import { taskIdOf, taskNumberOf, taskTitleOf, taskTypeOf } from '@/lib/utils/tasks';
import { useTaskConfigStore } from '@/lib/stores/useTaskConfigStore';
import { CompletionData, PendingControl, ProgressData } from '@/lib/stores/useProgressStore';
import { TooltipProgress, TooltipSubject, TooltipTaskType } from '@/lib/stores/useTooltipStore';
import { TooltipSubjectType } from '@/lib/utils/api';
import { LetteredVariations, variationLayerShown, variationLetter } from '@/lib/utils/level';
import { activeTags, solvedSet, tagLearned, topicSolvedCount } from '@/lib/utils/topics';

export const SUBJECT_LABELS: Record<TooltipSubjectType, string> = {
    group: 'Группа заданий',
    task: 'Задание',
    variation: 'Вариация',
    topic: 'Тема',
    tag: 'Условие',
};

export function groupSubject(slug: string, title: string, type: TooltipTaskType): TooltipSubject {
    return { type: 'group', key: slug, label: SUBJECT_LABELS.group, title, taskType: type };
}

export function taskSubject(taskId: string | number, title: string): TooltipSubject {
    const id = taskIdOf(taskId);
    return {
        type: 'task',
        key: id,
        label: SUBJECT_LABELS.task,
        title: title ? `${id}. ${title}` : `Задание ${id}`,
        taskType: taskTypeOf(id),
    };
}

export function variationSubject(
    variationId: number,
    taskId: string | number,
    variationOrder: string | number,
    title: string,
    variations: LetteredVariations,
): TooltipSubject {
    if (!variationLayerShown(variations, variationOrder)) {
        const task = taskSubject(taskId, taskTitleOf(taskId));
        return { ...task, type: 'variation', key: String(variationId) };
    }
    const letter = variationLetter(variations, variationOrder);
    return {
        type: 'variation',
        key: String(variationId),
        label: SUBJECT_LABELS.variation,
        title: `${taskIdOf(taskId)} ${letter ? `${letter}) ` : ''}${title || ''}`.trim(),
        taskType: taskTypeOf(taskId),
    };
}

export function topicSubject(
    topicId: number,
    taskId: string | number,
    variationOrder: string | number,
    title: string,
    variations: LetteredVariations,
): TooltipSubject {
    const letter = variationLayerShown(variations, variationOrder) ? variationLetter(variations, variationOrder) : null;
    return {
        type: 'topic',
        key: String(topicId),
        label: SUBJECT_LABELS.topic,
        title: `${taskIdOf(taskId)} ${letter ? `${letter}) ` : ''}${title || ''}`.trim(),
        taskType: taskTypeOf(taskId),
    };
}

export function tagSubject(
    tagId: number,
    taskId: string | number,
    variationOrder: string | number,
    title: string,
    variations: LetteredVariations,
): TooltipSubject {
    return { ...topicSubject(tagId, taskId, variationOrder, title, variations), type: 'tag', label: SUBJECT_LABELS.tag };
}

export function forEachMark(
    completionData: CompletionData | null,
    visit: (kind: 'topic' | 'tag', id: number, title: string, taskId: string, variationOrder: string, variations: LetteredVariations) => void,
) {
    for (const [taskId, task] of Object.entries(completionData?.tasks || {})) {
        for (const [variationOrder, variation] of Object.entries(task.variations || {})) {
            for (const topic of variation.topics ?? []) {
                visit('topic', topic.id, topic.title, taskId, variationOrder, task.variations);
                for (const tag of topic.tags) visit('tag', tag.id, tag.title, taskId, variationOrder, task.variations);
            }
        }
    }
}

export interface SubjectDescriptor {
    subject: TooltipSubject;
    exists: boolean;
}

export function resolveSubject(
    type: TooltipSubjectType,
    key: string,
    completionData: CompletionData | null,
): SubjectDescriptor {
    if (type === 'group') {
        const configured = useTaskConfigStore.getState().groups.find((candidate) => candidate.slug === key);
        const group = configured ?? TASK_GROUPS.find((candidate) => candidate.slug === key);
        if (group) return { subject: groupSubject(group.slug, group.title, group.type), exists: true };
    }

    if (type === 'task') {
        const stored = completionData?.tasks?.[taskNumberOf(key)];
        const title = taskTitleOf(key) || stored?.title || '';
        if (title || stored) {
            return { subject: taskSubject(key, title), exists: true };
        }
    }

    if (type === 'variation' && completionData) {
        for (const [taskId, task] of Object.entries(completionData.tasks || {})) {
            for (const [variationOrder, variation] of Object.entries(task.variations || {})) {
                if (String(variation.id) === key) {
                    return {
                        subject: variationSubject(Number(key), taskId, variationOrder, variation.title, task.variations),
                        exists: true,
                    };
                }
            }
        }
    }

    if (type === 'topic' || type === 'tag') {
        let found: SubjectDescriptor | null = null;
        forEachMark(completionData, (kind, id, title, taskId, variationOrder, variations) => {
            if (found || kind !== type || String(id) !== key) return;
            const make = kind === 'topic' ? topicSubject : tagSubject;
            found = { subject: make(id, taskId, variationOrder, title, variations), exists: true };
        });
        if (found) return found;
    }

    return {
        subject: {
            type,
            key,
            label: SUBJECT_LABELS[type],
            title: `#${key}`,
            taskType: 'analytical',
        },
        exists: false,
    };
}

export function tooltipSide(clientX: number): 'left' | 'right' {
    if (typeof window === 'undefined') return 'right';
    return clientX < window.innerWidth / 2 ? 'right' : 'left';
}

export const TOOLTIP_WIDTH = 480;
export const TOOLTIP_TOP = 80;
export const TOOLTIP_BOTTOM_GAP = 24;
export const TOOLTIP_SIDE_MARGIN = 56;
export const TOOLTIP_LINE_HEIGHT = 19;

export function pluralRu(n: number, [one, few, many]: [string, string, string]): string {
    const mod10 = n % 10;
    const mod100 = n % 100;
    if (mod10 === 1 && mod100 !== 11) return one;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
    return many;
}

export function variationPending(completionData: CompletionData | null, variationId: string): PendingControl[] {
    for (const task of Object.values(completionData?.tasks || {})) {
        for (const variation of Object.values(task.variations || {})) {
            if (String(variation.id) === variationId) return variation.pendingControls ?? [];
        }
    }
    return [];
}

export function pendingNoticeLine({ level, count }: PendingControl): string {
    if (count === 0) return `Уровень ${level}: сейчас нет открытых контрольных.`;
    const added = pluralRu(count, ['добавлена', 'добавлены', 'добавлено']);
    const noun = pluralRu(count, ['новая контрольная', 'новые контрольные', 'новых контрольных']);
    return `Уровень ${level}: ${added} ${count} ${noun}.`;
}

export function subjectProgress(
    subject: TooltipSubject,
    completionData: CompletionData | null,
    progressData: ProgressData | null,
): TooltipProgress | undefined {
    if (!completionData || !progressData) return undefined;

    if (subject.type === 'task') {
        const task = progressData.tasksProgress[taskNumberOf(subject.key)];
        return task ? { kind: 'fraction', value: task.progress } : undefined;
    }

    if (subject.type === 'variation') {
        for (const [taskId, task] of Object.entries(completionData.tasks || {})) {
            for (const [variationOrder, variation] of Object.entries(task.variations || {})) {
                if (String(variation.id) !== subject.key) continue;
                const value = progressData.tasksProgress[taskId]?.variationsProgress[variationOrder];
                if (value == null) return undefined;
                const medal = parseInt(String(variation.curlvl)) || 0;
                const solved = (items: { solvedAttempt: number }[]): [number, number] =>
                    [items.filter((item) => item.solvedAttempt > 0).length, items.length];
                const levels = [1, 2, 3].map((level) => {
                    const entry = variation.levels[`lvl${level}`];
                    return {
                        level,
                        passed: levelComplete(entry),
                        problems: solved(entry?.problems || []),
                        controls: solved(entry?.controls || []),
                    };
                });
                return { kind: 'fraction', value, medal, levels };
            }
        }
        return undefined;
    }

    if (subject.type === 'topic' || subject.type === 'tag') {
        for (const task of Object.values(completionData.tasks || {})) {
            for (const variation of Object.values(task.variations || {})) {
                const solved = solvedSet(variation);
                for (const topic of variation.topics ?? []) {
                    if (subject.type === 'topic' && String(topic.id) === subject.key) {
                        const tags = activeTags(topic);
                        if (tags.length > 0) {
                            const learned = tags.filter((tag) => tagLearned(tag, solved)).length;
                            return {
                                kind: 'count', solved: learned, total: tags.length,
                                caption: `Освоено ${learned} из ${tags.length} ${pluralRu(tags.length, ['условия', 'условий', 'условий'])}`,
                            };
                        }
                        if (topic.total === 0) return undefined;
                        return { kind: 'count', solved: topicSolvedCount(topic, solved), total: topic.total };
                    }
                    const tag = subject.type === 'tag' ? topic.tags.find((item) => String(item.id) === subject.key) : undefined;
                    if (tag) {
                        if (tag.total === 0) return undefined;
                        return { kind: 'binary', done: tagLearned(tag, solved) };
                    }
                }
            }
        }
        return undefined;
    }

    return undefined;
}

export function subjectBasic(subject: TooltipSubject, completionData: CompletionData | null): boolean {
    if (subject.type !== 'topic' && subject.type !== 'tag') return false;
    for (const task of Object.values(completionData?.tasks || {})) {
        for (const variation of Object.values(task.variations || {})) {
            for (const topic of variation.topics ?? []) {
                const found = subject.type === 'topic'
                    ? String(topic.id) === subject.key
                    : topic.tags.some((tag) => String(tag.id) === subject.key);
                if (found) return Boolean(topic.basic);
            }
        }
    }
    return false;
}

export function soleVariationTaskKey(completionData: CompletionData | null, variationId: string): string | null {
    for (const [taskId, task] of Object.entries(completionData?.tasks || {})) {
        const variations = Object.values(task.variations || {});
        if (!variations.some((variation) => String(variation.id) === variationId)) continue;
        const visible = variations.filter((variation) => !variation.is_hidden);
        return visible.length === 1 && String(visible[0].id) === variationId ? taskIdOf(taskId) : null;
    }
    return null;
}
