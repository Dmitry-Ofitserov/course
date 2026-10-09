import type { Lesson } from '@/lib/utils/api';

export function lessonLabel(lesson: Pick<Lesson, 'weekNumber' | 'weekIndex' | 'weekCount' | 'weekTotal'> & { undated?: boolean }): string {
    if (lesson.undated) return 'следующий урок';
    const index = lesson.weekCount > 1 ? `.${lesson.weekIndex}` : '';
    return `Неделя ${lesson.weekNumber}${index} / ${lesson.weekTotal}`;
}

export function formatPoints(value: number, digits: number): string {
    const rounded = Number(value.toFixed(digits));
    return String(Object.is(rounded, -0) ? 0 : rounded);
}

export function formatWeekRange(mondayIso: string): string {
    const [y, m, d] = mondayIso.split('-').map(Number);
    const start = new Date(Date.UTC(y, m - 1, d));
    const end = new Date(Date.UTC(y, m - 1, d + 6));
    const pad = (n: number) => String(n).padStart(2, '0');
    const fmt = (date: Date) => `${pad(date.getUTCDate())}.${pad(date.getUTCMonth() + 1)}`;
    return `${fmt(start)}–${fmt(end)}`;
}

function isoToUtc(iso: string): Date {
    const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d));
}

export function mondayOf(iso: string): string {
    const date = isoToUtc(iso);
    date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
    return date.toISOString().slice(0, 10);
}
