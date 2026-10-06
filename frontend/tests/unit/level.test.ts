import { describe, expect, it } from 'vitest';
import {
    attemptLabels, firstUnsolvedPosition, getLevelMedal, medalTarget, nextLevel, varLetter, variationLetter,
} from '@/lib/utils/level';

const visible = { is_hidden: false };
const hidden = { is_hidden: true };
const item = (solvedAttempt: number) => ({ solvedAttempt });

describe('attemptLabels', () => {
    it('numbers visible attempts over the visible total', () => {
        expect(attemptLabels([visible, visible, {}])).toEqual(['1/3', '2/3', '3/3']);
    });

    it('renders hidden attempts as x.y/z.w', () => {
        expect(attemptLabels([visible, hidden, hidden, visible])).toEqual(['1/2.2', '1.1/2.2', '1.2/2.2', '2/2.2']);
    });

    it('numbers a leading hidden attempt from zero', () => {
        expect(attemptLabels([hidden, visible])).toEqual(['0.1/1.1', '1/1.1']);
    });

    it('restarts the hidden run after each visible attempt', () => {
        expect(attemptLabels([visible, hidden, visible, hidden])).toEqual(['1/2.2', '1.1/2.2', '2/2.2', '2.1/2.2']);
    });

    it('handles no attempts', () => {
        expect(attemptLabels([])).toEqual([]);
    });
});

describe('varLetter / variationLetter', () => {
    it('uses the Cyrillic sequence without ё, з, й, о', () => {
        expect([1, 2, 7, 8, 9, 13].map(varLetter)).toEqual(['а', 'б', 'ж', 'и', 'к', 'п']);
        expect(varLetter(99)).toBe('99');
    });

    it('letters only visible variations, sorted numerically', () => {
        const variations = { '10': {}, '2': {}, '5': { is_hidden: true }, '1': {} };
        expect(variationLetter(variations, 1)).toBe('а');
        expect(variationLetter(variations, 2)).toBe('б');
        expect(variationLetter(variations, '10')).toBe('в');
    });

    it('returns null for a hidden or missing variation', () => {
        const variations = { '1': {}, '2': { is_hidden: true } };
        expect(variationLetter(variations, 2)).toBeNull();
        expect(variationLetter(variations, 7)).toBeNull();
    });

    it('falls back to the raw position without variation data', () => {
        expect(variationLetter(undefined, 3)).toBe('в');
    });
});

describe('medals', () => {
    it('maps levels to medals', () => {
        expect([1, 2, 3].map(getLevelMedal)).toEqual(['bronze', 'silver', 'gold']);
    });

    it.each([
        [undefined, 1], [0, 1], ['0', 1], [1, 2], ['2', 3], [3, 3], [7, 3], [-2, 1], ['x', 1],
    ])('nextLevel(%s) = %s', (curlvl, expected) => {
        expect(nextLevel(curlvl as string | number | undefined)).toBe(expected);
    });

    it('firstUnsolvedPosition walks problems then controls', () => {
        expect(firstUnsolvedPosition({ problems: [item(1), item(0)], controls: [item(0)] })).toBe(2);
        expect(firstUnsolvedPosition({ problems: [item(1)], controls: [item(0)] })).toBe(2);
        expect(firstUnsolvedPosition({ problems: [item(1)], controls: [item(2)] })).toBe(2);
        expect(firstUnsolvedPosition({ problems: [] })).toBe(1);
        expect(firstUnsolvedPosition(undefined)).toBe(1);
    });

    it('medalTarget points at the first unsolved problem of the next level', () => {
        const variation = {
            curlvl: '1',
            levels: {
                lvl1: { problems: [item(1)], controls: [item(1)] },
                lvl2: { problems: [item(1), item(1), item(0)], controls: [item(0)] },
            },
        };
        expect(medalTarget(variation)).toEqual({ level: 2, position: 3 });
        expect(medalTarget({ curlvl: 2, levels: {} })).toEqual({ level: 3, position: 1 });
    });
});
