import type { NextHomeworkForecast } from '@/lib/utils/api';
import { formatPoints } from '@/lib/utils/lessons';
import { pluralRu } from '@/lib/utils/tooltips';

const PROBLEMS: [string, string, string] = ['задача', 'задачи', 'задач'];
const POINTS: [string, string, string] = ['балл', 'балла', 'баллов'];

function points(value: number): string {
    const shown = formatPoints(value, 1);
    const n = Number(shown);
    return `${shown} ${Number.isInteger(n) ? pluralRu(n, POINTS) : 'балла'}`;
}

export function forecastNote(forecast: NextHomeworkForecast): string[] {
    const { count, carried, solved, gainSecondary, targetSecondary } = forecast;
    const parts = [`К следующему уроку ${count} ${pluralRu(count, PROBLEMS)} в дз`];
    const details = [carried ? `${carried} перенесено` : '', solved ? `${solved} уже решено` : ''].filter(Boolean);
    if (details.length) parts[0] += ` (${details.join(', ')})`;
    parts[0] += '.';
    parts.push(`Если решить все: +${points(gainSecondary)}.`);
    if (targetSecondary === null) {
        parts.push('Цели на эту неделю нет.');
    } else {
        parts.push(`Цель урока: +${points(targetSecondary)}.`);
        const missing = targetSecondary - gainSecondary;
        parts.push(missing > 0.05 ? `Не хватает ещё ≈ ${points(missing)} — можно добавить задач.` : 'Этого хватит, чтобы достичь цели.');
    }
    return parts;
}
