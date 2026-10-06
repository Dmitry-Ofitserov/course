import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import {
    calculateAllTasksProgress, calculateOverallProgress, computeLevelState,
} from '@/lib/utils/progressCalculator';
import type { CompletionData, VariationCompletion } from '@/lib/stores/useProgressStore';

const FIXTURES_DIR = process.env.TEST_FIXTURES_DIR ?? resolve(__dirname, '../../../tests/fixtures');

type Level = { problems: number[]; controls: number[] };
type ScoreCase = {
    name: string;
    tasks: Record<string, Record<string, Record<string, Level>>>;
    primary: number;
    secondary: number;
    taskProgress: Record<string, number>;
};
type LevelCase = {
    name: string;
    levels: Record<string, { controls: number[]; hidden?: number[] }>;
    stored: number;
    realLevel: number;
    curlvl: number;
    pendingControls: { level: number; count: number }[];
};

function load<T>(name: string): T[] {
    return JSON.parse(readFileSync(join(FIXTURES_DIR, 'scoring', name), 'utf-8'));
}

const entry = (solvedAttempt: number, hidden = false) => ({
    id: 0, progress: 0, solvedAttempt, lastAttempts: 0, is_hidden: hidden,
});

function variation(levels: Record<string, { problems?: number[]; controls: number[]; hidden?: number[] }>): VariationCompletion {
    return {
        title: '',
        curlvl: '0',
        levels: Object.fromEntries(Object.entries(levels).map(([key, level]) => [key, {
            problems: (level.problems ?? []).map((s) => entry(s)),
            controls: level.controls.map((s, i) => entry(s, level.hidden?.includes(i))),
            topics: {},
        }])),
    };
}

beforeAll(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
});

describe('scores match scoring.py', () => {
    it.each(load<ScoreCase>('scores.json').map((c) => [c.name, c] as const))('%s', (_name, c) => {
        const data: CompletionData = {
            tasks: Object.fromEntries(Object.entries(c.tasks).map(([task, variations]) => [task, {
                title: '',
                variations: Object.fromEntries(Object.entries(variations).map(([key, levels]) => [key, variation(levels)])),
            }])),
        };
        const result = calculateOverallProgress(calculateAllTasksProgress(data));
        expect(result.primaryScore).toBeCloseTo(c.primary, 9);
        expect(result.secondaryScore).toBeCloseTo(c.secondary, 9);
        for (const [task, expected] of Object.entries(c.taskProgress)) {
            expect(result.tasksProgress[task].progress).toBeCloseTo(expected, 9);
        }
    });
});

describe('levels match levels.py', () => {
    it.each(load<LevelCase>('levels.json').map((c) => [c.name, c] as const))('%s', (_name, c) => {
        expect(computeLevelState(variation(c.levels), c.stored)).toEqual({
            realLevel: c.realLevel,
            curlvl: c.curlvl,
            pendingControls: c.pendingControls,
        });
    });
});
