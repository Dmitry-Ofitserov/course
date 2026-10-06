import { afterEach, describe, expect, it } from 'vitest';
import {
    TASK_IDS, adjacentTaskId, taskAnswersCount, taskIdOf, taskNumberOf, taskRangeOf, taskTitleOf, taskTypeOf,
} from '@/lib/utils/tasks';
import { TASKS_TYPES } from '@/lib/constants';
import { useTaskConfigStore } from '@/lib/stores/useTaskConfigStore';

afterEach(() => useTaskConfigStore.setState({ groups: [] }));

describe('TASK_IDS', () => {
    it('covers exam tasks 1–27 exactly once with 19–21 merged', () => {
        const covered = TASK_IDS.flatMap((id) => {
            const [from, to] = taskRangeOf(id);
            return Array.from({ length: to - from + 1 }, (_, i) => from + i);
        });
        expect(covered).toEqual(Array.from({ length: 27 }, (_, i) => i + 1));
        expect(TASK_IDS).toHaveLength(25);
    });

    it('has a type for every card', () => {
        for (const id of TASK_IDS) expect(TASKS_TYPES[id]).toBeDefined();
    });
});

describe('taskIdOf', () => {
    it.each([
        [19, '19-21'], ['19', '19-21'], [20, '19-21'], ['21', '19-21'], ['19-21', '19-21'],
        [1, '1'], ['17', '17'], [22, '22'], [27, '27'],
    ])('%s → %s', (input, expected) => {
        expect(taskIdOf(input)).toBe(expected);
    });

    it('returns unknown input unchanged', () => {
        expect(taskIdOf('99')).toBe('99');
        expect(taskIdOf('abc')).toBe('abc');
    });
});

describe('taskNumberOf', () => {
    it('maps a card id to its stored position', () => {
        expect(taskNumberOf('19-21')).toBe(19);
        expect(taskNumberOf('17')).toBe(17);
        expect(taskNumberOf(5)).toBe(5);
    });

    it('returns 0 for garbage', () => {
        expect(taskNumberOf('abc')).toBe(0);
    });

    it('never mixes card id and position for the merged card', () => {
        expect(taskNumberOf(taskIdOf(21))).toBe(19);
    });
});

describe('taskRangeOf', () => {
    it('splits ranges and repeats single numbers', () => {
        expect(taskRangeOf('19-21')).toEqual([19, 21]);
        expect(taskRangeOf('7')).toEqual([7, 7]);
    });
});

describe('adjacentTaskId', () => {
    it('steps over the merged card instead of using id ± 1', () => {
        expect(adjacentTaskId('18', 1)).toBe('19-21');
        expect(adjacentTaskId('19-21', 1)).toBe('22');
        expect(adjacentTaskId('22', -1)).toBe('19-21');
        expect(adjacentTaskId(20, -1)).toBe('18');
    });

    it('returns null at the ends and for unknown ids', () => {
        expect(adjacentTaskId('1', -1)).toBeNull();
        expect(adjacentTaskId('27', 1)).toBeNull();
        expect(adjacentTaskId('99', 1)).toBeNull();
    });
});

describe('taskAnswersCount', () => {
    it('keys counts by exam number', () => {
        expect(taskAnswersCount('25', { 25: 14 })).toBe(14);
        expect(taskAnswersCount(17, { 17: 2 })).toBe(2);
    });

    it('lets the merged card override its count', () => {
        expect(taskAnswersCount('19-21', { 19: 1 })).toBe(6);
        expect(taskAnswersCount(20, {})).toBe(6);
    });

    it('defaults to a single field', () => {
        expect(taskAnswersCount('5', {})).toBe(1);
    });
});

describe('taskTypeOf / taskTitleOf', () => {
    it('falls back to constants before the config loads', () => {
        expect(taskTypeOf('1')).toBe('analytical');
        expect(taskTypeOf(20)).toBe(TASKS_TYPES['19-21']);
        expect(taskTitleOf('1')).toBe('Дороги');
    });

    it('follows the configured group once loaded', () => {
        useTaskConfigStore.setState({
            groups: [{
                id: 1, slug: 'x', title: 'X', type: 'spreadsheet', icon: null, x: 0, y: 0,
                tasks: [{ id: '1', title: 'Новое имя' }, { id: '19-21', title: 'Игры' }],
            }],
        });
        expect(taskTypeOf('1')).toBe('spreadsheet');
        expect(taskTitleOf('1')).toBe('Новое имя');
        expect(taskTitleOf(21)).toBe('Игры');
    });

    it('defaults to code for an unknown card', () => {
        expect(taskTypeOf('99')).toBe('code');
        expect(taskTitleOf('99')).toBe('');
    });
});
