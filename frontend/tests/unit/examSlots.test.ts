import { describe, expect, it } from 'vitest';
import { formatExamPoints, slotLabels } from '@/lib/utils/examSlots';

describe('slotLabels', () => {
    it('numbers only the copies of a repeated task', () => {
        const slots = [
            { taskNumber: 1, examNumber: 1 },
            { taskNumber: 2, examNumber: 7 },
            { taskNumber: 3, examNumber: 7 },
            { taskNumber: 4, examNumber: 8 },
        ];
        expect(slotLabels(slots)).toEqual({ 1: '1', 2: '7.1', 3: '7.2', 4: '8' });
    });
});

describe('formatExamPoints', () => {
    it.each([[1, '1'], [0.5, '0,5'], [2 / 3, '0,67'], [13.5, '13,5'], [0, '0']])('%s → %s', (value, text) => {
        expect(formatExamPoints(value)).toBe(text);
    });
});
