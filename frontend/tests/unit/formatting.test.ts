import { describe, expect, it } from 'vitest';
import { formatPoints, formatWeekRange, lessonLabel, mondayOf } from '@/lib/utils/lessons';
import { remaining } from '@/lib/utils/countdown';
import { describeRoute, isAppRoute } from '@/lib/utils/presence';

describe('lessonLabel', () => {
    it('shows the week and weeks left', () => {
        expect(lessonLabel({ weekNumber: 11, weekIndex: 1, weekCount: 1, weekTotal: 25 })).toBe('Неделя 11 / 25');
    });

    it('adds the index when a week holds several lessons', () => {
        expect(lessonLabel({ weekNumber: 11, weekIndex: 2, weekCount: 3, weekTotal: 25 })).toBe('Неделя 11.2 / 25');
        expect(lessonLabel({ weekNumber: 12, weekIndex: 1, weekCount: 1, weekTotal: 25, undated: true })).toBe('следующий урок');
    });
});

describe('formatPoints', () => {
    it('rounds and drops trailing zeros', () => {
        expect(formatPoints(1.2345, 2)).toBe('1.23');
        expect(formatPoints(2.5, 2)).toBe('2.5');
        expect(formatPoints(3, 1)).toBe('3');
    });

    it('never prints -0', () => {
        expect(formatPoints(-0.001, 2)).toBe('0');
    });
});

describe('week helpers', () => {
    it('mondayOf finds the Monday of any day', () => {
        expect(mondayOf('2026-09-25')).toBe('2026-09-21');
        expect(mondayOf('2026-09-21')).toBe('2026-09-21');
        expect(mondayOf('2026-09-27T23:00:00Z')).toBe('2026-09-21');
        expect(mondayOf('2027-01-01')).toBe('2026-12-28');
    });

    it('formatWeekRange spans Monday to Sunday across months', () => {
        expect(formatWeekRange('2026-09-28')).toBe('28.09–04.10');
    });
});

describe('remaining', () => {
    const now = Date.UTC(2026, 8, 25, 12, 0);
    const later = (minutes: number) => now + minutes * 60_000;

    it.each([
        [later(17.9), '17м'],
        [later(0.5), '0м'],
        [later(21 * 60 + 17), '21ч 17м'],
        [later(45 * 60 + 30), '1д 21ч'],
        [later(3 * 1440), '3д 0ч'],
    ])('%s → %s', (at, expected) => {
        expect(remaining(at, now)).toBe(expected);
    });

    it('says скоро when the moment passed or is invalid', () => {
        expect(remaining(now, now)).toBe('скоро');
        expect(remaining(now - 1, now)).toBe('скоро');
        expect(remaining('garbage', now)).toBe('скоро');
    });

    it('accepts ISO strings and dates', () => {
        expect(remaining(new Date(later(90)).toISOString(), now)).toBe('1ч 30м');
        expect(remaining(new Date(later(5)), now)).toBe('5м');
    });
});

describe('describeRoute', () => {
    it.each([
        ['/tasks/17/variations/1/levels/2?problem=3&attempt=2', '17.а.2.3.2'],
        ['/tasks/17/variations/2/levels/1?problem=4', '17.б.1.4'],
        ['/tasks/17/variations/1/levels/1?problem=4&attempt=1000', '17.а.1.4'],
        ['/tasks/20/variations/1/levels/1', '19-21.а.1'],
        ['/tasks/19-21', 'Задание 19-21'],
        ['/tasks/5', 'Задание 5'],
        ['/', 'Главная'],
        ['/theory?task=3', 'Теория'],
        ['/exams', 'Варианты'],
        ['/exams/12', 'Вариант'],
        ['/exams/12/results', 'Результаты варианта'],
        ['/staging?tab=backups', 'Изменения'],
        ['/account', 'Профиль'],
        ['/unknown/path', '/unknown/path'],
    ])('%s → %s', (route, label) => {
        expect(describeRoute(route)).toBe(label);
    });

    it('is empty without a route', () => {
        expect(describeRoute(null)).toBe('');
        expect(describeRoute(undefined)).toBe('');
        expect(describeRoute('')).toBe('');
    });
});

describe('isAppRoute', () => {
    it.each([
        ['/tasks/17/variations/1/levels/2?problem=3', true],
        ['/', true],
        ['//evil.example/login', false],
        ['/\\evil.example', false],
        ['https://evil.example', false],
        ['javascript:alert(1)', false],
        ['/ok\nnext', false],
        [42, false],
        [null, false],
    ])('%s → %s', (route, expected) => {
        expect(isAppRoute(route)).toBe(expected);
    });
});
