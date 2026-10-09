import { describe, expect, it } from 'vitest';
import { forecastNote } from '@/lib/utils/forecast';

const base = { lessonId: 1, count: 5, carried: 2, solved: 1, gainSecondary: 3.2, targetSecondary: 4.1 };

describe('the next homework forecast', () => {
    it('says how much is given, what it would bring and what is missing', () => {
        expect(forecastNote(base)).toEqual([
            'К следующему уроку 5 задач в дз (2 перенесено, 1 уже решено).',
            'Если решить все: +3.2 балла.',
            'Цель урока: +4.1 балла.',
            'Не хватает ещё ≈ 0.9 балла — можно добавить задач.',
        ]);
    });

    it('says when it is enough and when there is no goal', () => {
        expect(forecastNote({ ...base, carried: 0, solved: 0, count: 1, gainSecondary: 5 }).slice(0, 1)).toEqual([
            'К следующему уроку 1 задача в дз.',
        ]);
        expect(forecastNote({ ...base, gainSecondary: 5 }).at(-1)).toBe('Этого хватит, чтобы достичь цели.');
        expect(forecastNote({ ...base, targetSecondary: null }).at(-1)).toBe('Цели на эту неделю нет.');
        expect(forecastNote({ ...base, gainSecondary: 2, targetSecondary: 4 }).slice(1, 3)).toEqual([
            'Если решить все: +2 балла.',
            'Цель урока: +4 балла.',
        ]);
    });
});
