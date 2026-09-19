import { TASK_GROUPS } from '@/lib/constants';
import { taskIdOf, taskNumberOf, taskTitleOf, taskTypeOf } from '@/lib/utils/tasks';
import { useTaskConfigStore } from '@/lib/stores/useTaskConfigStore';
import { CompletionData, PendingControl } from '@/lib/stores/useProgressStore';
import { TooltipSubject, TooltipTaskType } from '@/lib/stores/useTooltipStore';
import { TooltipSubjectType } from '@/lib/utils/api';
import { LetteredVariations, variationLetter } from '@/lib/utils/level';

export const SUBJECT_LABELS: Record<TooltipSubjectType, string> = {
    group: 'Группа заданий',
    task: 'Задание',
    variation: 'Вариация',
    topic: 'Тема',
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
    const letter = variationLetter(variations, variationOrder);
    return {
        type: 'topic',
        key: String(topicId),
        label: SUBJECT_LABELS.topic,
        title: `${taskIdOf(taskId)} ${letter ? `${letter}) ` : ''}${title || ''}`.trim(),
        taskType: taskTypeOf(taskId),
    };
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

    if (type === 'topic' && completionData) {
        for (const [taskId, task] of Object.entries(completionData.tasks || {})) {
            for (const [variationOrder, variation] of Object.entries(task.variations || {})) {
                for (const level of Object.values(variation.levels || {})) {
                    for (const topic of Object.values(level.topics || {})) {
                        if (String(topic.id) === key) {
                            return {
                                subject: topicSubject(Number(key), taskId, variationOrder, topic.title, task.variations),
                                exists: true,
                            };
                        }
                    }
                }
            }
        }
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
