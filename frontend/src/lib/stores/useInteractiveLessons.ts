import { create } from 'zustand';
import { useEffect } from 'react';
import { apiFetch } from '@/lib/utils/api';
import { useViewedUserId } from '@/lib/stores/useViewStore';
import { useContentKey } from '@/lib/stores/useStagingStore';
import { taskIdOf, taskNumberOf } from '@/lib/utils/tasks';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8000';

// То, что сохраняет проигрыватель урока (frontend/src/lessons/engine.js), лежит на сервере как есть.
export interface LessonSnapshot {
    pos: number;
    done: Record<string, boolean>;
    fin: boolean;
    state: Record<string, unknown>;
    rating: string | null;
    comment: string | null;
}

export interface InteractiveLesson {
    id: number;
    key: string;
    title: string;
    variationId: number;
    level: number;
    beforeId: number | null;
    position: number;
    hidden: boolean;
    tags: { id: number; title: string }[];
    progress: { state: Partial<LessonSnapshot>; finished: boolean; rating: string | null; comment: string | null } | null;
}

interface Store {
    lists: Record<string, InteractiveLesson[]>;
    load: (task: number, userId: number) => Promise<void>;
    save: (task: number, userId: number, lessonId: number, snapshot: LessonSnapshot) => Promise<void>;
}

const keyOf = (task: number, userId: number) => `${task}:${userId}`;

export const useInteractiveLessons = create<Store>((set) => ({
    lists: {},
    load: async (task, userId) => {
        const response = await apiFetch(`${API_BASE_URL}/api/interactive-lessons?task=${taskNumberOf(taskIdOf(task))}&student_id=${userId}`);
        if (!response.ok) return;
        const data = await response.json();
        set((s) => ({ lists: { ...s.lists, [keyOf(task, userId)]: data.lessons ?? [] } }));
    },
    save: async (task, userId, lessonId, snapshot) => {
        const k = keyOf(task, userId);
        set((s) => ({
            lists: {
                ...s.lists,
                [k]: (s.lists[k] ?? []).map((lesson) => lesson.id !== lessonId ? lesson : {
                    ...lesson,
                    progress: {
                        state: snapshot,
                        finished: (lesson.progress?.finished ?? false) || snapshot.fin,
                        rating: snapshot.rating,
                        comment: snapshot.comment,
                    },
                }),
            },
        }));
        await apiFetch(`${API_BASE_URL}/api/interactive-lessons/${lessonId}/progress`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ state: snapshot, finished: snapshot.fin, rating: snapshot.rating, comment: snapshot.comment }),
        }).catch(() => undefined);
    },
}));

// Уроки задания для того ученика, которого сейчас смотрят.
export function useTaskLessons(task: number): InteractiveLesson[] {
    const userId = useViewedUserId();
    const contentKey = useContentKey();
    const list = useInteractiveLessons((s) => (userId == null ? undefined : s.lists[keyOf(task, userId)]));
    const load = useInteractiveLessons((s) => s.load);
    useEffect(() => {
        if (userId != null) load(task, userId).catch(() => undefined);
    }, [task, userId, contentKey, load]);
    return list ?? EMPTY;
}

const EMPTY: InteractiveLesson[] = [];

// Условия, которые ученик уже прошёл на уроках этой вариации.
export function lessonTagIds(lessons: InteractiveLesson[], variationId: number | undefined): Set<number> {
    const ids = new Set<number>();
    lessons.forEach((lesson) => {
        if (lesson.variationId === variationId && lesson.progress?.finished) lesson.tags.forEach((tag) => ids.add(tag.id));
    });
    return ids;
}
