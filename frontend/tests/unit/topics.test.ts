import { describe, expect, it } from 'vitest';
import { markKeys, problemClosed, problemMarks, solvedSet, topicCells, topicComplete } from '@/lib/utils/topics';
import type { TopicInfo, VariationCompletion } from '@/lib/stores/useProgressStore';

const problem = (id: number, solvedAttempt: number, progress = 1, reopened: number[] = []) =>
    ({ id, progress, solvedAttempt, lastAttempts: 0, reopened });

const digits: TopicInfo = {
    id: 1, title: 'Разряды', level: 2, total: 3, problems: [11, 21, 31],
    tags: [
        { id: 10, title: 'Замена', level: 2, total: 2, problems: [21] },
        { id: 11, title: 'Центр', level: 3, total: 1, problems: [] },
        { id: 12, title: 'Не используется', level: null, total: 0, problems: [] },
    ],
};
const basics: TopicInfo = { id: 2, title: 'Основы', level: 1, total: 2, problems: [11, 12], tags: [] };

const variation = (solved: number[]): VariationCompletion => ({
    title: '', curlvl: '0',
    levels: {
        lvl1: { problems: [problem(11, solved.includes(11) ? 1 : 0), problem(12, solved.includes(12) ? 1 : 0)], controls: [] },
        lvl2: { problems: [problem(21, solved.includes(21) ? 1 : 0)], controls: [] },
        lvl3: { problems: [problem(31, 0)], controls: [] },
    },
    topics: [digits, basics],
});

describe('problemClosed', () => {
    it('is closed when solved or when an earlier attempt was revealed', () => {
        expect(problemClosed(problem(1, 0, 1))).toBe(false);
        expect(problemClosed(problem(1, 1, 2))).toBe(true);
        expect(problemClosed(problem(1, 0, 2))).toBe(true);
        expect(problemClosed(problem(1, 0, 2, [1]))).toBe(false);
        expect(problemClosed(undefined)).toBe(false);
    });
});

describe('topicCells', () => {
    it('puts each used tag on its home level, green only when all of them are learned', () => {
        const cells = topicCells(digits, solvedSet(variation([21])));
        expect(cells.map((cell) => cell.tags.map((tag) => tag.id))).toEqual([[], [10], [11]]);
        expect(cells.map((cell) => cell.complete)).toEqual([false, true, false]);
        expect(topicComplete(digits, solvedSet(variation([21])))).toBe(false);
    });

    it('shows a tagless topic as a problem count on its own level', () => {
        const cells = topicCells(basics, solvedSet(variation([11])));
        expect(cells.map((cell) => cell.count)).toEqual([{ solved: 1, total: 2 }, null, null]);
        expect(topicCells(basics, solvedSet(variation([11, 12])))[0].complete).toBe(true);
    });
});

describe('problemMarks', () => {
    it('lists the topics of a problem with only its own tags', () => {
        expect(problemMarks(variation([]), 21).map(({ topic, tags }) => [topic.id, tags.map((tag) => tag.id)])).toEqual([[1, [10]]]);
        expect(problemMarks(variation([]), 12).map(({ topic }) => topic.id)).toEqual([2]);
        expect(problemMarks(variation([]), 99)).toEqual([]);
    });
});

describe('markKeys', () => {
    it('names what a solve newly completes', () => {
        const before = markKeys(variation([]));
        const after = markKeys(variation([21]));
        expect([...after].filter((key) => !before.has(key))).toEqual(['tag:10', 'cell:1:2']);
    });
});
