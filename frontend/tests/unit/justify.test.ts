import { describe, expect, it } from 'vitest';
import { JUSTIFY_MIN_LINES, linesOf } from '@/lib/utils/useJustify';

describe('justifying lesson descriptions', () => {
    it('counts lines from the height and the line height', () => {
        expect(linesOf(16, 16)).toBe(1);
        expect(linesOf(33, 16.5)).toBe(2);
        expect(linesOf(53.6, 17.875)).toBe(3);
        expect(linesOf(20, 0)).toBe(1);
    });

    it('justifies only from three lines up, so a short note is never stretched', () => {
        expect(JUSTIFY_MIN_LINES).toBe(3);
    });
});
