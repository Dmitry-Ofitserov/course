import { taskIdOf } from '@/lib/utils/tasks';
import { varLetter } from '@/lib/utils/level';

const STATIC_LABELS: Array<[RegExp, string]> = [
    [/^\/$/, 'Главная'],
    [/^\/theory/, 'Теория'],
    [/^\/exams\/[^/]+\/results/, 'Результаты варианта'],
    [/^\/exams\/[^/]+/, 'Вариант'],
    [/^\/exams$/, 'Варианты'],
    [/^\/board/, 'Доска'],
    [/^\/account/, 'Профиль'],
    [/^\/staging/, 'Изменения'],
    [/^\/login/, 'Вход'],
];

export function describeRoute(route: string | null | undefined): string {
    if (!route) return '';
    const [path, query] = route.split('?');
    const params = new URLSearchParams(query || '');

    const level = path.match(/^\/tasks\/([^/]+)\/variations\/(\d+)\/levels\/(\d+)/);
    if (level) {
        const [, id, variation, lvl] = level;
        const letter = varLetter(parseInt(variation, 10));
        const problem = params.get('problem');
        const attempt = params.get('attempt');
        const parts = [taskIdOf(id), letter, lvl];
        if (problem) parts.push(problem);
        if (attempt && attempt !== '1000') parts.push(attempt);
        return parts.join('.');
    }

    const task = path.match(/^\/tasks\/([^/]+)/);
    if (task) return `Задание ${taskIdOf(task[1])}`;

    for (const [pattern, label] of STATIC_LABELS) {
        if (pattern.test(path)) return label;
    }
    return path;
}
