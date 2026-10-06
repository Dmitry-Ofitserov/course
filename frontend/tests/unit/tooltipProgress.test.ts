import { describe, expect, it } from 'vitest';
import { subjectProgress } from '@/lib/utils/tooltips';
import type { CompletionData, ProgressData } from '@/lib/stores/useProgressStore';
import type { TooltipSubject } from '@/lib/stores/useTooltipStore';

const problem = (id: number, solvedAttempt: number, is_hidden = false) =>
    ({ id, progress: 1, solvedAttempt, lastAttempts: 0, is_hidden });

const completion: CompletionData = {
    tasks: {
        '17': {
            title: 'Пары',
            variations: {
                '1': {
                    id: 50,
                    title: '',
                    curlvl: '0',
                    levels: {
                        lvl1: {
                            problems: [problem(1, 1), problem(2, 0), problem(3, 2, true)],
                            controls: [problem(4, 1)],
                            topics: { '9': { id: 9, title: 'Тема', problems: [1, 2, 3, 4], completion: 0 } },
                        },
                        lvl2: {
                            problems: [problem(5, 1)],
                            controls: [],
                            topics: { '9': { id: 9, title: 'Тема', problems: [5], completion: 1 } },
                        },
                    },
                },
            },
        },
    },
};

const progress: ProgressData = {
    primaryScore: 0,
    secondaryScore: 0,
    tasksProgress: { '17': { progress: 0.42, variationsProgress: { '1': 0.61 } } },
};

const subject = (type: TooltipSubject['type'], key: string): TooltipSubject =>
    ({ type, key, label: '', title: '', taskType: 'code' });

describe('subjectProgress', () => {
    it('gives tasks and variations their fraction', () => {
        expect(subjectProgress(subject('task', '17'), completion, progress)).toEqual({ kind: 'fraction', value: 0.42 });
        expect(subjectProgress(subject('variation', '50'), completion, progress)).toEqual({
            kind: 'fraction',
            value: 0.61,
            medal: 0,
            levels: [
                { level: 1, passed: false, problems: [2, 3], controls: [1, 1] },
                { level: 2, passed: false, problems: [1, 1], controls: [0, 0] },
                { level: 3, passed: false, problems: [0, 0], controls: [0, 0] },
            ],
        });
    });

    it('counts a topic by its visible non-control problems across levels', () => {
        expect(subjectProgress(subject('topic', '9'), completion, progress)).toEqual({ kind: 'count', solved: 2, total: 3 });
    });

    it('has nothing for groups or unknown subjects', () => {
        expect(subjectProgress(subject('group', 'code'), completion, progress)).toBeUndefined();
        expect(subjectProgress(subject('variation', '999'), completion, progress)).toBeUndefined();
    });
});
