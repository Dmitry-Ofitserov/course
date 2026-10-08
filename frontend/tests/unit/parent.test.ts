import { describe, expect, it } from 'vitest';
import { formatDay, formatLongDay, formatMoment, goalHue, isParentPage } from '@/lib/utils/parent';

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

    it('writes a lesson date in full, with the year only when it is not this one', () => {
        expect(formatLongDay('2026-10-05', TODAY)).toBe('5 октября');
        expect(formatLongDay('2026-05-12', TODAY)).toBe('12 мая');
        expect(formatLongDay('2025-09-01', TODAY)).toBe('1 сентября 2025');
        expect(formatLongDay(null, TODAY)).toBe('');
    });

    it('reads a lesson date as a calendar day, never shifting it by time zone', () => {
        expect(formatDay('2026-10-01', TODAY)).toBe('1 окт');
    });

    it('shows a moment in local time', () => {
        const local = new Date(2026, 9, 5, 18, 7);
        expect(formatMoment(local.toISOString(), TODAY)).toBe('5 окт, 18:07');
    });

    it('colours the goal bar red below 45 %, yellow at 75 % and green at the goal, changing gradually', () => {
        expect(goalHue(0)).toBe(2);
        expect(goalHue(0.45)).toBe(8);
        expect(goalHue(0.6)).toBeCloseTo(28);
        expect(goalHue(0.75)).toBe(48);
        expect(goalHue(1)).toBe(146);
        expect(goalHue(-1)).toBe(2);
        expect(goalHue(3)).toBe(146);
        for (let r = 0; r < 1; r += 0.05) expect(goalHue(r + 0.05)).toBeGreaterThanOrEqual(goalHue(r));
    });
});
