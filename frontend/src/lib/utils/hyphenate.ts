import { hyphenateSync } from 'hyphen/ru';

export const SOFT_HYPHEN = '­';

export function hyphenate(text: string): string {
    return hyphenateSync(text, { hyphenChar: SOFT_HYPHEN, minWordLength: 5 });
}
