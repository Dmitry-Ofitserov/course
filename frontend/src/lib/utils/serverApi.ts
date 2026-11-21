import { cookies } from 'next/headers';
import type { AttemptData } from '@/lib/utils/level';
import type {
    AuthUser,
    HomeworkItem,
    HomeworkLesson,
    MockResult,
    SolvedTest,
    Student,
    TaskGroupConfig,
    TestPanel,
    SlideGroup,
    TheoryData,
    TheorySlide,
    TooltipRecord,
} from '@/lib/utils/api';

const AUTH_COOKIE = 'course_auth';

const INTERNAL_API_URL =
    process.env.INTERNAL_API_URL ||
    process.env.NEXT_PUBLIC_API_BASE_URL ||
    'http://localhost:8000';

export async function serverFetch(
    path: string,
    init?: RequestInit,
): Promise<Response | null> {
    const token = (await cookies()).get(AUTH_COOKIE)?.value;
    if (!token) return null;
    try {
        return await fetch(`${INTERNAL_API_URL}${path}`, {
            ...init,
            cache: 'no-store',
            headers: {
                ...(init?.headers || {}),
                Cookie: `${AUTH_COOKIE}=${token}`,
            },
        });
    } catch {
        return null;
    }
}

async function serverJson<T>(path: string, fallback: T, init?: RequestInit): Promise<T> {
    const res = await serverFetch(path, init);
    if (!res || !res.ok) return fallback;
    try {
        return (await res.json()) as T;
    } catch {
        return fallback;
    }
}

export async function serverFetchMe(): Promise<AuthUser | null> {
    return serverJson<AuthUser | null>('/users/me', null);
}

export async function serverFetchStudents(): Promise<Student[]> {
    const data = await serverJson<{ students?: Student[] }>('/users/students', {});
    return data.students ?? [];
}

export async function serverFetchUserProgress(userId: number): Promise<unknown> {
    const data = await serverJson<{ userProgress?: unknown }>(`/users/${userId}/progress`, {});
    return data.userProgress ?? null;
}

export async function serverFetchTheory(): Promise<TheoryData> {
    const data = await serverJson<{ slides?: TheorySlide[]; groups?: SlideGroup[] }>(
        '/api/theory/slides',
        {},
    );
    return { slides: data.slides ?? [], groups: data.groups ?? [] };
}

export async function serverFetchTestBoard(
    studentId?: number | null,
): Promise<{ panels: TestPanel[]; solvedTests: SolvedTest[] }> {
    const q = studentId != null ? `?student_id=${studentId}` : '';
    const data = await serverJson<{ panels?: TestPanel[]; solvedTests?: SolvedTest[] }>(
        `/api/tests/board${q}`,
        {},
    );
    return { panels: data.panels ?? [], solvedTests: data.solvedTests ?? [] };
}

export async function serverFetchMockResults(
    studentId?: number | null,
): Promise<MockResult[]> {
    const q = studentId != null ? `?student_id=${studentId}` : '';
    const data = await serverJson<{ results?: MockResult[] }>(`/api/tests/my-results${q}`, {});
    return data.results ?? [];
}

export async function serverFetchHomework(
    studentId?: number | null,
): Promise<{ lessonId: number | null; tasks: HomeworkItem[]; lessons?: HomeworkLesson[] }> {
    const q = studentId != null ? `?student_id=${studentId}` : '';
    return serverJson<{ lessonId: number | null; tasks: HomeworkItem[]; lessons?: HomeworkLesson[] }>(
        `/api/lessons/homework${q}`,
        { lessonId: null, tasks: [], lessons: [] },
    );
}

export async function serverFetchProblemsByLevel(
    task: number,
    variation: number,
    level: number,
    userId: number | null,
): Promise<Record<number, AttemptData[]>> {
    const data = await serverJson<{ problems?: Record<number, AttemptData[]> }>(
        '/api/problems/batch',
        {},
        {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ task, variation, level, user_id: userId }),
        },
    );
    return data.problems ?? {};
}

export async function serverFetchTooltips(): Promise<TooltipRecord[]> {
    const data = await serverJson<{ tooltips?: TooltipRecord[] }>('/api/tooltips', {});
    return data.tooltips ?? [];
}

export async function serverFetchAnswerCounts(): Promise<Record<number, number> | null> {
    const data = await serverJson<{ counts?: Record<string, number> } | null>('/api/answer-counts', null);
    if (!data?.counts) return null;
    const counts: Record<number, number> = {};
    for (const [key, value] of Object.entries(data.counts)) counts[Number(key)] = value;
    return counts;
}

export async function serverFetchScoreConversion(): Promise<number[] | null> {
    const data = await serverJson<{ values?: number[] } | null>('/api/score-conversion', null);
    return data?.values ?? null;
}

export async function serverFetchTaskGroups(): Promise<TaskGroupConfig[]> {
    const data = await serverJson<{ groups?: TaskGroupConfig[] }>('/api/task-groups', {});
    return data.groups ?? [];
}
