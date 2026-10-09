import { describe, expect, it } from 'vitest';
import { SOFT_HYPHEN, hyphenate } from '@/lib/utils/hyphenate';

describe('hyphenating lesson descriptions', () => {
    it('marks where Russian words may break, the last word included', () => {
        expect(hyphenate('Разобрали графы и таблицы смежности.')).toBe(
            ['Разо', 'бра', 'ли гра', 'фы и таб', 'ли', 'цы смеж', 'но', 'сти.'].join(SOFT_HYPHEN),
        );
    });

    it('leaves short words, numbers and the visible text unchanged', () => {
        expect(hyphenate('и в 17.а.1')).toBe('и в 17.а.1');
        expect(hyphenate('Повторение задач').split(SOFT_HYPHEN).join('')).toBe('Повторение задач');
    });
});
