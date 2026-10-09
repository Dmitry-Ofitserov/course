import { beforeAll, describe, expect, it, vi } from 'vitest';
import {
    calculateAllTasksProgress, calculateOverallProgress, calculateVariationProgress, checkTopicCompletion,
    computeLevelState, convertScore, levelComplete, levelProgress, openLevel, primaryForSecondary, secondaryForPrimary,
} from '@/lib/utils/progressCalculator';
import { useConversionStore } from '@/lib/stores/useConversionStore';
import { CONVERSION_TABLE, LEVELS_WEIGHT } from '@/lib/constants';
import type { CompletionData, VariationCompletion } from '@/lib/stores/useProgressStore';

beforeAll(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
});

let nextId = 1;

function items(solved: number[], hiddenFrom = Infinity) {
    return solved.map((solvedAttempt, index) => ({
        id: nextId++, progress: 1, solvedAttempt, lastAttempts: 0, is_hidden: index >= hiddenFrom,
    }));
}

function variation(levels: Record<string, [number[], number[]] | [number[], number[], number]>, curlvl = '0'): VariationCompletion {
    return {
        title: '',
        curlvl,
        levels: Object.fromEntries(Object.entries(levels).map(([key, [problems, controls, hiddenFrom]]) => [
            key,
            { problems: items(problems), controls: items(controls, hiddenFrom), topics: {} },
        ])),
    };
}

describe('conversion table', () => {
    it('matches the level weights and table shape', () => {
        expect(LEVELS_WEIGHT.lvl1 + LEVELS_WEIGHT.lvl2 + LEVELS_WEIGHT.lvl3).toBeCloseTo(1);
        expect(CONVERSION_TABLE).toHaveLength(30);
        CONVERSION_TABLE.forEach(([x], index) => expect(x).toBe(index));
    });

    it.each([[-1, 0], [0, 0], [1, 7], [6.25, 40.75], [28.5, 99], [29, 100], [40, 100]])(
        'convertScore(%s) = %s', (primary, secondary) => {
            expect(convertScore(primary)).toBeCloseTo(secondary);
        },
    );

    it('primaryForSecondary inverts convertScore', () => {
        for (const primary of [0.5, 3, 6.25, 12.8, 20, 28.9]) {
            expect(primaryForSecondary(convertScore(primary))).toBeCloseTo(primary);
        }
        expect(primaryForSecondary(0)).toBe(0);
        expect(primaryForSecondary(150)).toBe(29);
    });
});

describe('calculateVariationProgress', () => {
    it('weights levels by the solved fraction', () => {
        const v = variation({ lvl1: [[1, 0, 0, 0], []], lvl2: [[1, 1], []], lvl3: [[0], []] });
        expect(calculateVariationProgress(v)).toBeCloseTo(0.4 * 0.25 + 0.35);
    });

    it('counts a level as full when all its controls are solved', () => {
        const v = variation({ lvl1: [[0, 0, 0], [1, 2]] });
        expect(calculateVariationProgress(v)).toBeCloseTo(0.4);
    });

    it('mixes problems and controls when a control is unsolved', () => {
        const v = variation({ lvl1: [[1, 1], [1, 0]] });
        expect(calculateVariationProgress(v)).toBeCloseTo(0.4 * 0.75);
    });

    it('treats an empty level as zero', () => {
        expect(calculateVariationProgress(variation({ lvl1: [[], []] }))).toBe(0);
    });
});

describe('overall progress', () => {
    it('averages variations and applies task weights 19×3, 26/27×2', () => {
        const full = () => variation({ lvl1: [[1], []], lvl2: [[1], []], lvl3: [[1], []] });
        const empty = () => variation({ lvl1: [[0], []] });
        const data: CompletionData = {
            tasks: {
                '1': { title: '', variations: { '1': full(), '2': empty() } },
                '19': { title: '', variations: { '1': full() } },
                '27': { title: '', variations: { '1': full() } },
                '5': { title: '', variations: {} },
            },
        };
        const progress = calculateOverallProgress(calculateAllTasksProgress(data));
        expect(progress.tasksProgress['1'].progress).toBeCloseTo(0.5);
        expect(progress.tasksProgress['5'].progress).toBe(0);
        expect(progress.primaryScore).toBeCloseTo(0.5 + 3 + 2);
        expect(progress.secondaryScore).toBeCloseTo(convertScore(5.5));
    });
});

describe('checkTopicCompletion', () => {
    const problems = [
        { id: 1, progress: 0, solvedAttempt: 1, lastAttempts: 0 },
        { id: 2, progress: 0, solvedAttempt: 0, lastAttempts: 0 },
    ];

    it('is complete only when every listed problem of the level is solved', () => {
        expect(checkTopicCompletion([1], problems)).toBe(1);
        expect(checkTopicCompletion([1, 2], problems)).toBe(0);
    });

    it('ignores problems from other levels', () => {
        expect(checkTopicCompletion([1, 99], problems)).toBe(1);
    });
});

describe('computeLevelState', () => {
    it('counts consecutive levels live, and lets a passed upper level carry the medal over a lower one', () => {
        const v = variation({ lvl1: [[0], [1]], lvl2: [[1], [1, 0]], lvl3: [[1], [1]] });
        expect(computeLevelState(v, 0)).toEqual({ realLevel: 1, curlvl: 3, pendingControls: [{ level: 2, count: 1 }] });
    });

    it('never counts a level without visible controls', () => {
        const v = variation({ lvl1: [[1], []], lvl2: [[1], [1]] });
        expect(computeLevelState(v, 0).realLevel).toBe(0);
    });

    it('ignores hidden controls', () => {
        const v = variation({ lvl1: [[0], [1, 0], 1] });
        expect(computeLevelState(v, 0).realLevel).toBe(1);
    });

    it('keeps a stored medal and reports controls added after it', () => {
        const v = variation({ lvl1: [[1], [1, 0, 0]], lvl2: [[1], []] });
        expect(computeLevelState(v, 2)).toEqual({
            realLevel: 0,
            curlvl: 2,
            pendingControls: [{ level: 1, count: 2 }, { level: 2, count: 0 }],
        });
    });
});

describe('openLevel', () => {
    it.each([
        [{ lvl1: [[0], [0]], lvl2: [[0], [0]], lvl3: [[0], [0]] }, '0', 1],
        [{ lvl1: [[0], [1]], lvl2: [[0], [0]], lvl3: [[0], [0]] }, '0', 2],
        [{ lvl1: [[0], [1]], lvl2: [[0], [1]], lvl3: [[0], [0]] }, '0', 3],
        [{ lvl1: [[0], []], lvl2: [[0], []], lvl3: [[0], []] }, '0', 3],
        [{ lvl1: [[0], []], lvl2: [[0], [0]], lvl3: [[0], []] }, '0', 2],
        [{ lvl1: [[0], [1, 0]], lvl2: [[0], [0]], lvl3: [[0], [0]] }, '1', 2],
        [{ lvl1: [[0], [0]], lvl2: [[0], [0]], lvl3: [[0], [0]] }, '5', 3],
    ] as const)('case %#', (levels, curlvl, expected) => {
        expect(openLevel(variation(levels as unknown as Record<string, [number[], number[]]>, curlvl))).toBe(expected);
    });

    it('keeps a level open once the student worked in it', () => {
        const v = variation({ lvl1: [[0], [0]], lvl2: [[0], [0]], lvl3: [[0], [0]] });
        v.levels.lvl3.problems[0].lastAttempts = 1;
        expect(openLevel(v)).toBe(3);
        const w = variation({ lvl1: [[0], [0]], lvl2: [[0], [0]], lvl3: [[0], [0]] });
        w.levels.lvl2.problems[0].progress = 2;
        expect(openLevel(w)).toBe(2);
    });
});

describe('editable conversion table', () => {
    it('convertScore and its inverse follow the loaded table', () => {
        const values = CONVERSION_TABLE.map(([, secondary]) => secondary);
        values[1] = 10;
        values[2] = 15;
        useConversionStore.getState().hydrate(values);
        try {
            expect(convertScore(1.5)).toBeCloseTo(12.5);
            expect(primaryForSecondary(12.5)).toBeCloseTo(1.5);
            expect(secondaryForPrimary(1.5)).toBe(13);
        } finally {
            useConversionStore.getState().hydrate(CONVERSION_TABLE.map(([, secondary]) => secondary));
        }
        expect(convertScore(1.5)).toBeCloseTo(10.5);
    });

    it('ignores a table of the wrong length', () => {
        useConversionStore.getState().hydrate([0, 1, 2]);
        expect(useConversionStore.getState().table).toEqual(CONVERSION_TABLE);
    });
});

describe('levelComplete', () => {
    const items = (solved: number[]) => solved.map((s) => ({ solvedAttempt: s }));

    it('marks a level complete once all its controls are solved, whatever the levels before it', () => {
        expect(levelComplete({ problems: items([0]), controls: items([1]) })).toBe(true);
        expect(levelComplete({ problems: items([1, 1]), controls: items([1, 0]) })).toBe(false);
    });

    it('needs every problem of a level without controls', () => {
        expect(levelComplete({ problems: items([1, 1]), controls: [] })).toBe(true);
        expect(levelComplete({ problems: items([1, 0]), controls: [] })).toBe(false);
        expect(levelComplete({ problems: [], controls: [] })).toBe(false);
        expect(levelComplete(undefined)).toBe(false);
    });

    it('agrees with the level progress the score uses', () => {
        expect(levelProgress({ problems: items([0]), controls: items([1]) })).toBe(1);
        expect(levelProgress({ problems: items([1, 1]), controls: items([1, 0]) })).toBe(0.75);
    });
});
