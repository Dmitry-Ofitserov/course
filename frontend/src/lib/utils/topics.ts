import { create } from 'zustand';
import type { TagInfo, TopicInfo, VariationCompletion } from '@/lib/stores/useProgressStore';
import { firstUnsolvedPosition } from '@/lib/utils/level';

export const LEVELS = [1, 2, 3] as const;
export const FRESH_MS = 6000;

type Problem = { id: number; progress: number; solvedAttempt: number; reopened?: number[] };

function variationProblems(variation: VariationCompletion | undefined): Problem[] {
    return Object.values(variation?.levels ?? {}).flatMap((level) => [...(level?.problems ?? []), ...(level?.controls ?? [])]);
}

export function solvedSet(variation: VariationCompletion | undefined): Set<number> {
    return new Set(variationProblems(variation).filter((problem) => problem.solvedAttempt > 0).map((problem) => problem.id));
}

export function problemClosed(problem: Problem | undefined): boolean {
    if (!problem) return false;
    if (problem.solvedAttempt > 0) return true;
    const frontier = problem.progress % 1 >= 0.8 ? Math.round(problem.progress) : Math.floor(problem.progress);
    const reopened = new Set(problem.reopened ?? []);
    for (let position = 1; position < frontier; position++) {
        if (!reopened.has(position)) return true;
    }
    return false;
}

// Ученик получает только закрытые задачи темы/условия, поэтому без них ведём на первую нерешённую задачу уровня.
export function markedPosition(variation: VariationCompletion | undefined, level: number | null, ids: number[]): { level: number; position: number } {
    const shown = level ?? 1;
    const data = variation?.levels?.[`lvl${shown}`];
    const items = [...(data?.problems ?? []), ...(data?.controls ?? [])];
    const marked = items.map((item, index) => ({ item, index })).filter(({ item }) => ids.includes(item.id));
    if (marked.length === 0) return { level: shown, position: firstUnsolvedPosition(data) };
    const open = marked.find(({ item }) => !(item.solvedAttempt > 0));
    return { level: shown, position: (open ?? marked[0]).index + 1 };
}

// Задачи уровня, которые остаются доступными в виджете, открытом по теме или условию.
// Ученику известны только закрытые задачи темы, поэтому все незакрытые для него остаются доступными.
export function markedFilter(
    variation: VariationCompletion | undefined,
    level: number,
    ids: number[],
    knowsAll: boolean,
): { problems: number[]; position: number } {
    const data = variation?.levels?.[`lvl${level}`];
    const items = [...(data?.problems ?? []), ...(data?.controls ?? [])];
    const allowed = items.filter((item) => ids.includes(item.id) || (!knowsAll && !problemClosed(item)));
    const first = allowed.find((item) => !(item.solvedAttempt > 0)) ?? allowed[0];
    return {
        problems: allowed.map((item) => item.id),
        position: first ? items.indexOf(first) + 1 : firstUnsolvedPosition(data),
    };
}

export function tagLearned(tag: TagInfo, solved: Set<number>): boolean {
    return tag.problems.some((id) => solved.has(id));
}

export function activeTags(topic: TopicInfo): TagInfo[] {
    return topic.tags.filter((tag) => tag.level != null);
}

export function topicActive(topic: TopicInfo): boolean {
    return activeTags(topic).length > 0 || topic.level != null;
}

export function topicSolvedCount(topic: TopicInfo, solved: Set<number>): number {
    return topic.problems.filter((id) => solved.has(id)).length;
}

export function topicComplete(topic: TopicInfo, solved: Set<number>): boolean {
    const tags = activeTags(topic);
    if (tags.length > 0) return tags.every((tag) => tagLearned(tag, solved));
    return topic.total > 0 && topicSolvedCount(topic, solved) === topic.total;
}

export interface TopicCell {
    level: number;
    tags: TagInfo[];
    count: { solved: number; total: number } | null;
    complete: boolean;
}

export function topicCells(topic: TopicInfo, solved: Set<number>): TopicCell[] {
    const tags = activeTags(topic);
    return LEVELS.map((level) => {
        if (tags.length === 0) {
            const here = topic.level === level;
            const count = here ? { solved: topicSolvedCount(topic, solved), total: topic.total } : null;
            return { level, tags: [], count, complete: here && topicComplete(topic, solved) };
        }
        const own = tags.filter((tag) => tag.level === level);
        return { level, tags: own, count: null, complete: own.length > 0 && own.every((tag) => tagLearned(tag, solved)) };
    });
}

export function problemMarks(variation: VariationCompletion | undefined, problemId: number): { topic: TopicInfo; tags: TagInfo[] }[] {
    return (variation?.topics ?? [])
        .map((topic) => ({ topic, tags: topic.tags.filter((tag) => tag.problems.includes(problemId)) }))
        .filter(({ topic, tags }) => tags.length > 0 || topic.problems.includes(problemId));
}

export function markKeys(variation: VariationCompletion | undefined): Set<string> {
    const solved = solvedSet(variation);
    const keys = new Set<string>();
    for (const topic of variation?.topics ?? []) {
        for (const tag of activeTags(topic)) {
            if (tagLearned(tag, solved)) keys.add(`tag:${tag.id}`);
        }
        if (topicComplete(topic, solved)) keys.add(`topic:${topic.id}`);
        for (const cell of topicCells(topic, solved)) {
            if (cell.complete) keys.add(`cell:${topic.id}:${cell.level}`);
        }
    }
    return keys;
}

interface FreshStore {
    since: Record<string, number>;
    mark: (keys: string[]) => void;
}

export const useFreshMarks = create<FreshStore>((set) => ({
    since: {},
    mark: (keys) => {
        if (keys.length === 0) return;
        const now = Date.now();
        set((state) => {
            const since: Record<string, number> = {};
            for (const [key, at] of Object.entries(state.since)) {
                if (now - at < FRESH_MS) since[key] = at;
            }
            keys.forEach((key) => { since[key] = now; });
            return { since };
        });
    },
}));

export function useFreshStyle(key: string): { className: string; style: { animationDelay?: string } } {
    const at = useFreshMarks((state) => state.since[key]);
    if (at == null) return { className: '', style: {} };
    const elapsed = Date.now() - at;
    if (elapsed >= FRESH_MS) return { className: '', style: {} };
    return { className: 'mark-fresh', style: { animationDelay: `-${elapsed}ms` } };
}
