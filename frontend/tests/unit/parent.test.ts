import { describe, expect, it } from 'vitest';
import { formatDay, formatMoment, isParentPage } from '@/lib/utils/parent';

const TODAY = new Date(2026, 9, 7);

describe('parent page helpers', () => {
    it('recognises only /p/ paths', () => {
        expect(isParentPage('/p/Ab3dEf7h')).toBe(true);
        expect(isParentPage('/profile')).toBe(false);
        expect(isParentPage('/')).toBe(false);
        expect(isParentPage(null)).toBe(false);
    });

    it('drops the year of the current year only', () => {
        expect(formatDay('2026-09-01', TODAY)).toBe('1 сен');
        expect(formatDay('2025-05-12', TODAY)).toBe('12 мая 2025');
        expect(formatDay(null, TODAY)).toBe('');
        expect(formatDay('вчера', TODAY)).toBe('');
    });

    it('reads a lesson date as a calendar day, never shifting it by time zone', () => {
        expect(formatDay('2026-10-01', TODAY)).toBe('1 окт');
    });

    it('shows a moment in local time', () => {
        const local = new Date(2026, 9, 5, 18, 7);
        expect(formatMoment(local.toISOString(), TODAY)).toBe('5 окт, 18:07');
    });
});
