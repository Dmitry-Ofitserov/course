import { TASKS_TYPES, TASK_ANSWERS_COUNT_BY_ID, TASK_GROUPS, TaskType } from '@/lib/constants';
import { useTaskConfigStore } from '@/lib/stores/useTaskConfigStore';
import { useAnswerCountsStore } from '@/lib/stores/useAnswerCountsStore';

export function taskNumberOf(task: string | number): number {
    const number = typeof task === 'number' ? task : parseInt(task);
    return Number.isNaN(number) ? 0 : number;
}

export function taskRangeOf(task: string | number): [number, number] {
    const [from, to] = String(task).split('-').map(Number);
    return [from, to === undefined || Number.isNaN(to) ? from : to];
}

export const TASK_IDS: string[] = [
    '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14',
    '15', '16', '17', '18', '19-21', '22', '23', '24', '25', '26', '27',
];

function configuredCard(id: string) {
    for (const group of useTaskConfigStore.getState().groups) {
        const card = group.tasks.find((task) => task.id === id);
        if (card) return { card, group };
    }
    return null;
}

export function taskIdOf(task: string | number): string {
    const key = String(task);
    if (TASK_IDS.includes(key)) return key;
    const number = taskNumberOf(task);
    const found = TASK_IDS.find((id) => {
        const [from, to] = taskRangeOf(id);
        return number >= from && number <= to;
    });
    return found ?? key;
}

export function taskTypeOf(task: string | number): TaskType {
    const id = taskIdOf(task);
    return configuredCard(id)?.group.type ?? TASKS_TYPES[id] ?? 'code';
}

export function taskTitleOf(task: string | number): string {
    const id = taskIdOf(task);
    const configured = configuredCard(id);
    if (configured) return configured.card.title;
    return TASK_GROUPS.flatMap((group) => group.tasks).find((entry) => entry.id === id)?.title ?? '';
}

export function taskAnswersCount(
    task: string | number,
    counts: Record<number, number> = useAnswerCountsStore.getState().counts,
): number {
    const id = taskIdOf(task);
    return TASK_ANSWERS_COUNT_BY_ID[id] ?? counts[taskRangeOf(id)[0]] ?? 1;
}

export function requiredAnswerCells(task: string | number, count: number): number[] {
    if (taskIdOf(task) === '25') return Array.from({ length: Math.min(2, count) }, (_, i) => i);
    if (taskIdOf(task) === '19-21' && count === 6) return [0, 2, 3, 4];
    return Array.from({ length: count }, (_, i) => i);
}

export function adjacentTaskId(task: string | number, offset: 1 | -1): string | null {
    const index = TASK_IDS.indexOf(taskIdOf(task));
    if (index === -1) return null;
    return TASK_IDS[index + offset] ?? null;
}
