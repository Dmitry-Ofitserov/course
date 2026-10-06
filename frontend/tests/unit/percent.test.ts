import { describe, expect, it } from 'vitest';
import { formatPercent } from '@/lib/utils/percent';

describe('formatPercent', () => {
    it('drops the decimals at exactly 100%', () => {
        expect(formatPercent(1, 1)).toBe('100%');
        expect(formatPercent(1, 0)).toBe('100%');
        expect(formatPercent(1.2, 1)).toBe('100%');
    });

    it('keeps the requested decimals below 100%', () => {
        expect(formatPercent(0.688, 1)).toBe('68.8%');
        expect(formatPercent(0, 1)).toBe('0.0%');
        expect(formatPercent(0.5, 0)).toBe('50%');
    });

    it('reaches 100% on the way to a full bar', () => {
        expect(formatPercent(0.9996, 1, true)).toBe('100%');
        expect(formatPercent(0.9, 1, true)).toBe('90.0%');
    });

    it('never rounds an unfinished value up to 100', () => {
        expect(formatPercent(0.9996, 1)).toBe('99.9%');
        expect(formatPercent(0.996, 0)).toBe('99%');
    });
});
