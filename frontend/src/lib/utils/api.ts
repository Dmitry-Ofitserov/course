import type { AnalyticalPage } from '@/lib/utils/richPage';
import type { AttemptData, ConditionFile } from '@/lib/utils/level';
import type { CompletionData } from '@/lib/stores/useProgressStore';
import type { SlideBoard } from '@/lib/utils/slideBoard';

const API_BASE_URL =
    process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8000';

export type ContentView = 'live' | 'draft';

let contentView: ContentView = 'live';
let versionListener: ((version: number) => void) | null = null;
let pendingListener: ((count: number) => void) | null = null;
let stagedListener: (() => void) | null = null;

export function setContentView(view: ContentView): void {
    contentView = view;
}

export function getContentView(): ContentView {
    return contentView;
}

export function onContentVersion(listener: ((version: number) => void) | null): void {
    versionListener = listener;
}

export function onDraftStaged(listener: (() => void) | null): void {
    stagedListener = listener;
}

export function onPendingCount(listener: ((count: number) => void) | null): void {
    pendingListener = listener;
}

export async function apiFetch(
    input: string,
    init: RequestInit & { view?: ContentView } = {},
): Promise<Response> {
    const { view, ...rest } = init;
    const headers = new Headers(rest.headers as HeadersInit | undefined);
    if ((view ?? contentView) === 'draft') headers.set('X-Content-View', 'draft');
    const res = await fetch(input, { ...rest, credentials: 'include', headers });
    const version = res.headers.get('X-Content-Version');
    if (version && versionListener) versionListener(Number(version));
    const pending = res.headers.get('X-Pending-Changes');
    if (pending !== null && pendingListener) pendingListener(Number(pending));
    if (res.headers.get('X-Draft-Staged') && stagedListener) stagedListener();
    return res;
}

function asStudent(studentId?: number | null, separator = '?'): string {
    return studentId != null ? `${separator}student_id=${studentId}` : '';
}

export interface AuthUser {
    id: number;
    login: string;
    role: string;
    is_active: boolean;
    is_superuser: boolean;
    is_verified: boolean;
    last_location?: (number | null)[] | null;
    is_anonymous?: boolean;
}

export interface Student {
    id: number;
    login: string;
}

export async function fetchUserProgress(userId: number) {
    const res = await apiFetch(`${API_BASE_URL}/users/${userId}/progress`, {
        credentials: 'include',
    });
    if (!res.ok) {
        throw new Error(`Не удалось загрузить прогресс (${res.status})`);
    }
    return res.json();
}

export interface LeaderboardEntry {
    id: number;
    login: string;
    anonymous: boolean;
    redacted: boolean;
    primaryScore: number;
    secondaryScore: number;
    lastSubmission: string | null;
    startedAt: string | null;
    mock?: boolean;
}

export async function startGuest(): Promise<{ ok: true } | { ok: false; error: string }> {
    const res = await apiFetch(`${API_BASE_URL}/api/guest/start`, { method: 'POST', credentials: 'include' });
    if (res.ok) return { ok: true };
    const { error } = await parseResult(res);
    return { ok: false, error: error ?? 'Не удалось войти' };
}

export async function restartGuest(): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/api/guest/restart`, { method: 'POST', credentials: 'include' });
    return res.ok;
}

export async function leaveGuest(): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/api/guest/leave`, { method: 'POST', credentials: 'include' });
    return res.ok;
}

export interface GuestSolutions {
    code: string[];
    analytical: { html: string; board?: SlideBoard | null }[];
    spreadsheet: string[];
}

export async function fetchGuestSolutions(): Promise<GuestSolutions | null> {
    const res = await apiFetch(`${API_BASE_URL}/api/guest/solutions`, { credentials: 'include' });
    return res.ok ? res.json() : null;
}

export async function saveGuestSolutions(value: GuestSolutions): Promise<Result<GuestSolutions>> {
    const res = await apiFetch(`${API_BASE_URL}/api/guest/solutions`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(value),
    });
    return jsonResult<GuestSolutions>(res);
}

export async function uploadGuestSolutionImage(file: File): Promise<string | null> {
    const formData = new FormData();
    formData.append('file', file);
    const res = await apiFetch(`${API_BASE_URL}/api/guest/solutions/image`, {
        method: 'POST',
        credentials: 'include',
        body: formData,
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.filename ? `${API_BASE_URL}/uploads/guest-solutions/${data.filename}` : null;
}

export async function uploadGuestSolutionSpreadsheet(file: File): Promise<Result<string>> {
    const formData = new FormData();
    formData.append('file', file);
    const res = await apiFetch(`${API_BASE_URL}/api/guest/solutions/spreadsheet`, {
        method: 'POST',
        credentials: 'include',
        body: formData,
    });
    const result = await jsonResult<{ filename: string }>(res);
    return result.ok ? { ok: true, data: result.data.filename } : result;
}

export interface UsageMeasures {
    visits: number;
    seconds: number;
    answers: number;
    teacherAnswers: number;
    solved: number;
    lessons: number;
    homework: number;
    boardSeconds: number;
    answered?: number;
}

export interface UsagePeriods {
    week: UsageMeasures;
    total: UsageMeasures;
}

export interface UsageSummary {
    students: (UsagePeriods & { id: number; login: string; lastSeen: string | null })[];
    total: UsagePeriods;
    guests: UsagePeriods;
}

export interface UsageSession {
    guestNumber: number | null;
    startedAt: string;
    lastSeenAt: string;
    activeSeconds: number;
    boardSeconds: number;
    answers: number;
    solved: number;
}

export interface UsageActivity {
    sessions: UsageSession[];
    grid: number[][];
    gridDays: number;
}

export async function fetchUsageSummary(): Promise<UsageSummary | null> {
    const res = await apiFetch(`${API_BASE_URL}/api/stats`, { credentials: 'include' });
    return res.ok ? res.json() : null;
}

export async function fetchUsageActivity(userId: number | null): Promise<UsageActivity | null> {
    const query = userId == null ? '' : `?user_id=${userId}`;
    const res = await apiFetch(`${API_BASE_URL}/api/stats/activity${query}`, { credentials: 'include' });
    return res.ok ? res.json() : null;
}

export async function fetchLeaderboard(): Promise<LeaderboardEntry[]> {
    const res = await apiFetch(`${API_BASE_URL}/users/leaderboard`, {
        credentials: 'include',
    });
    if (!res.ok) return [];
    const data = await res.json();
    return data.leaderboard ?? [];
}

export async function fetchStudents(): Promise<Student[]> {
    const res = await apiFetch(`${API_BASE_URL}/users/students`, {
        credentials: 'include',
    });
    if (!res.ok) return [];
    const data = await res.json();
    return data.students ?? [];
}

export async function renameStudent(studentId: number, login: string): Promise<string | null> {
    const res = await apiFetch(`${API_BASE_URL}/users/students/${studentId}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ login }),
    });
    if (res.ok) return null;
    const data = await res.json().catch(() => null);
    return (data?.detail as string) || 'Не удалось переименовать';
}

export async function renameMe(login: string): Promise<{ ok: boolean; error?: string }> {
    const res = await apiFetch(`${API_BASE_URL}/users/me/login`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ login }),
    });
    return parseResult(res);
}

export async function setPrivacy(
    isAnonymous: boolean,
    studentId?: number | null,
): Promise<{ ok: boolean; error?: string }> {
    const res = await apiFetch(`${API_BASE_URL}/users/me/privacy${asStudent(studentId)}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_anonymous: isAnonymous }),
    });
    return parseResult(res);
}

export async function fetchDeactivatedStudents(): Promise<Student[]> {
    const res = await apiFetch(`${API_BASE_URL}/users/students/deactivated`, {
        credentials: 'include',
    });
    if (!res.ok) return [];
    const data = await res.json();
    return data.students ?? [];
}

export async function setStudentDeactivated(studentId: number, deactivated: boolean): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/users/students/${studentId}/deactivated`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deactivated }),
    });
    return res.ok;
}

export async function reorderStudents(ids: number[]): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/users/students/order`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids }),
    });
    return res.ok;
}

export async function fetchMe(): Promise<AuthUser | null> {
    const res = await apiFetch(`${API_BASE_URL}/users/me`, {
        credentials: 'include',
    });
    if (!res.ok) return null;
    return res.json();
}

export async function loginRequest(login: string, password: string): Promise<boolean> {
    const body = new URLSearchParams({ username: login, password });
    const res = await apiFetch(`${API_BASE_URL}/auth/login`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
    });
    if (res.status === 429) {
        const data = await res.json().catch(() => null);
        throw new LoginThrottled(data?.detail ?? 'Слишком много попыток входа. Попробуйте позже.');
    }
    return res.ok;
}

export class LoginThrottled extends Error {}

export async function logoutRequest(): Promise<void> {
    await apiFetch(`${API_BASE_URL}/auth/logout`, {
        method: 'POST',
        credentials: 'include',
    });
}

export interface CodeSaveResult {
    ok: boolean;
    codeUpdatedAt?: string | null;
    conflict?: { code: string; codeUpdatedAt: string };
}

async function readCodeSave(res: Response): Promise<CodeSaveResult> {
    if (res.ok) {
        const data = await res.json().catch(() => null);
        return { ok: true, codeUpdatedAt: data?.codeUpdatedAt ?? null };
    }
    if (res.status === 409) {
        const data = await res.json().catch(() => null);
        const detail = data?.detail;
        return {
            ok: false,
            conflict: {
                code: typeof detail?.code === 'string' ? detail.code : '',
                codeUpdatedAt: detail?.codeUpdatedAt ?? '',
            },
        };
    }
    return { ok: false };
}

export async function saveCode(
    problemId: number,
    attemptPosition: number,
    code: string,
    studentId?: number | null,
    baseUpdatedAt?: string | null,
): Promise<CodeSaveResult> {
    const res = await apiFetch(`${API_BASE_URL}/api/problems/${problemId}/code${asStudent(studentId)}`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            attempt_position: attemptPosition,
            code,
            base_updated_at: baseUpdatedAt ?? null,
        }),
    });
    return readCodeSave(res);
}

export async function fetchProblemsBatch(
    problemIds: number[],
    userId: number,
): Promise<Record<number, AttemptData[]> | null> {
    const res = await apiFetch(`${API_BASE_URL}/api/problems/batch`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ problem_ids: problemIds, user_id: userId }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.problems ?? {};
}

export interface SubmitResult {
    status?: string;
    isCorrect: number;
    answer?: string[];
    solutions?: AttemptData['content']['correctSolutions'];
    submissionTime: string;
    cooldown?: number;
    homeworkAttempt?: number;
    progress?: number;
    solvedAttempt?: number;
    lastAttempts?: number | null;
    reopened?: number[];
    topicIds?: number[];
    tagIds?: number[];
}

export async function submitProblemAnswer(
    problemId: number,
    answer: string[],
    attemptPosition: number,
    studentId?: number | null,
): Promise<SubmitResult | null> {
    const res = await apiFetch(`${API_BASE_URL}/api/problems/${problemId}/submit${asStudent(studentId)}`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answer, attempt_position: attemptPosition }),
    });
    if (!res.ok) return null;
    return res.json();
}

export async function resetProblemAttempt(
    problemId: number,
    attemptPosition: number,
    studentId: number,
): Promise<{ ok: boolean; error?: string }> {
    const res = await apiFetch(`${API_BASE_URL}/api/problems/${problemId}/reset`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ attempt_position: attemptPosition, student_id: studentId }),
    });
    return parseResult(res);
}

export interface SolutionFileParams {
    solutionType: 'analytical' | 'spreadsheet';
    attemptPosition: number;
    task: number;
    variation: number;
    level: number;
    position: number;
}

export async function uploadSolutionFile(
    problemId: number,
    params: SolutionFileParams,
    file: File,
    studentId?: number | null,
): Promise<{ ok: boolean; files?: string[]; error?: string }> {
    const form = new FormData();
    form.append('solution_type', params.solutionType);
    form.append('attempt_position', String(params.attemptPosition));
    form.append('task', String(params.task));
    form.append('variation', String(params.variation));
    form.append('level', String(params.level));
    form.append('position', String(params.position));
    form.append('file', file);
    const res = await apiFetch(`${API_BASE_URL}/api/problems/${problemId}/files${asStudent(studentId)}`, {
        method: 'POST',
        credentials: 'include',
        body: form,
    });
    if (!res.ok) {
        let detail = `Не удалось загрузить файл (${res.status})`;
        try {
            const data = await res.json();
            if (typeof data?.detail === 'string') detail = data.detail;
        } catch {}
        return { ok: false, error: detail };
    }
    const data = await res.json();
    return { ok: true, files: data.files ?? [] };
}

export async function updateSolutionFiles(
    problemId: number,
    solutionType: 'analytical' | 'spreadsheet',
    attemptPosition: number,
    files: string[],
    studentId?: number | null,
): Promise<string[] | null> {
    const res = await apiFetch(`${API_BASE_URL}/api/problems/${problemId}/files${asStudent(studentId)}`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            solution_type: solutionType,
            attempt_position: attemptPosition,
            files,
        }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.files ?? [];
}

export interface VariationContent {
    text?: string;
    answer?: (string | number)[];
    files?: string[];
    session_uploads?: { analytical: string[]; spreadsheet: string[]; condition: string[] };
}

export type SpreadsheetEntry = string | { name: string; hidden?: boolean; guest?: boolean };

export interface CorrectSolutions {
    code: string[];
    analytical: AnalyticalPage[];
    spreadsheet: SpreadsheetEntry[];
}

export async function saveSolutions(
    variationId: number,
    patch: Partial<CorrectSolutions> & { session_uploads?: { analytical?: string[]; spreadsheet?: string[] } },
): Promise<CorrectSolutions | null> {
    const res = await apiFetch(`${API_BASE_URL}/api/problems/variations/${variationId}/solutions`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
    });
    if (!res.ok) return null;
    return (await res.json()).solutions ?? null;
}

export async function saveVariationContent(
    variationId: number,
    content: VariationContent,
): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/api/problems/variations/${variationId}/content`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(content),
    });
    return res.ok;
}

export async function cleanupContentFiles(
    variationId: number,
    files: { analytical: string[]; spreadsheet: string[]; condition: string[] },
): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/api/problems/variations/${variationId}/content-files/cleanup`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(files),
    });
    return res.ok;
}

export async function uploadContentFile(
    variationId: number,
    solutionType: 'analytical' | 'spreadsheet',
    file: File,
): Promise<string | null> {
    const form = new FormData();
    form.append('solution_type', solutionType);
    form.append('file', file);
    const res = await apiFetch(`${API_BASE_URL}/api/problems/variations/${variationId}/content-file`, {
        method: 'POST',
        credentials: 'include',
        body: form,
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.filename ?? null;
}

export async function uploadConditionFile(
    variationId: number,
    file: File,
): Promise<ConditionFile | null> {
    const form = new FormData();
    form.append('solution_type', 'condition');
    form.append('file', file);
    const res = await apiFetch(`${API_BASE_URL}/api/problems/variations/${variationId}/content-file`, {
        method: 'POST',
        credentials: 'include',
        body: form,
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data.filename) return null;
    return { filename: data.filename, name: data.filename, base: data.base ?? null, ext: data.ext ?? '' };
}

export interface ResolvedConditionFile {
    requested: string;
    name: string;
    filename: string;
}

export interface MissingConditionFile {
    requested: string;
    suggestions: string[];
}

export async function resolveConditionFiles(
    names: string[],
): Promise<{ files: ResolvedConditionFile[]; missing: MissingConditionFile[] }> {
    const res = await apiFetch(`${API_BASE_URL}/api/problems/condition-files/resolve`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ names }),
    });
    if (!res.ok) return { files: [], missing: [] };
    return res.json();
}

export function conditionFileUrl(file: { filename: string; name: string }): string {
    return `${API_BASE_URL}/uploads/problem-files/${encodeURIComponent(file.filename)}?name=${encodeURIComponent(file.name)}`;
}

export async function createAttempt(problemId: number): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/api/problems/${problemId}/attempts`, {
        method: 'POST',
        credentials: 'include',
    });
    return res.ok;
}

export async function createProblem(nodeId: number, before = false): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/tasks/nodes/${nodeId}/insert-problem?before=${before}`, {
        method: 'POST',
        credentials: 'include',
    });
    return res.ok;
}

type ActionResult<T> = { ok: true; data: T } | { ok: false; error: string };

async function parseData<T>(res: Response): Promise<ActionResult<T>> {
    if (res.ok) return { ok: true, data: await res.json() };
    const { error } = await parseResult(res);
    return { ok: false, error: error ?? '' };
}

export async function moveProblem(nodeId: number, direction: 'up' | 'down', confirm = false) {
    const res = await apiFetch(`${API_BASE_URL}/tasks/nodes/${nodeId}/move?direction=${direction}${confirm ? '&confirm=true' : ''}`, {
        method: 'POST',
        credentials: 'include',
    });
    const result = await parseData<{ level: number; problem: number }>(res);
    return { ...result, needsConfirm: res.status === 409 };
}

export async function deleteProblem(nodeId: number) {
    const res = await apiFetch(`${API_BASE_URL}/tasks/nodes/${nodeId}`, {
        method: 'DELETE',
        credentials: 'include',
    });
    return parseData<{ status: string }>(res);
}

export async function moveAttempt(attemptId: number, direction: 'up' | 'down') {
    const res = await apiFetch(`${API_BASE_URL}/api/problems/variations/${attemptId}/move?direction=${direction}`, {
        method: 'POST',
        credentials: 'include',
    });
    return parseData<{ position: number }>(res);
}

export async function deleteAttempt(attemptId: number) {
    const res = await apiFetch(`${API_BASE_URL}/api/problems/variations/${attemptId}`, {
        method: 'DELETE',
        credentials: 'include',
    });
    return parseData<{ status: string }>(res);
}

export async function setNodeHidden(nodeId: number, isHidden: boolean): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/tasks/nodes/${nodeId}/hidden`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_hidden: isHidden }),
    });
    return res.ok;
}

export async function renameVariation(variationId: number, title: string): Promise<{ ok: boolean; error?: string }> {
    const res = await apiFetch(`${API_BASE_URL}/tasks/variations/${variationId}/title`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title }),
    });
    if (res.ok) return { ok: true };
    const data = await res.json().catch(() => null);
    return { ok: false, error: typeof data?.detail === 'string' ? data.detail : 'Не удалось переименовать вариацию' };
}

export async function createVariation(taskId: number, title?: string, taskTitle?: string): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/tasks/${taskId}/variations`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: title ?? null, task_title: taskTitle ?? null }),
    });
    return res.ok;
}

export async function deleteVariation(variationId: number): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/tasks/variations/${variationId}`, {
        method: 'DELETE',
        credentials: 'include',
    });
    return res.ok;
}

export async function setVariationHidden(variationId: number, isHidden: boolean): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/api/problems/variations/${variationId}/hidden`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_hidden: isHidden }),
    });
    return res.ok;
}

export async function updateLastLocation(payload: {
    task_id?: number;
    level?: number[];
}): Promise<void> {
    try {
        await apiFetch(`${API_BASE_URL}/users/me/last-location`, {
            method: 'PATCH',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
        });
    } catch {}
}

export async function createStudent(
    login: string,
    password: string,
): Promise<{ ok: boolean; error?: string }> {
    const res = await apiFetch(`${API_BASE_URL}/users`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ login, password, role: 'student' }),
    });
    return parseResult(res);
}

export async function changePassword(
    currentPassword: string,
    newPassword: string,
): Promise<{ ok: boolean; error?: string }> {
    const res = await apiFetch(`${API_BASE_URL}/users/me/password`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
    });
    return parseResult(res);
}

export async function resetStudentPassword(
    userId: number,
    newPassword: string,
): Promise<{ ok: boolean; error?: string }> {
    const res = await apiFetch(`${API_BASE_URL}/users/${userId}/password`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ new_password: newPassword }),
    });
    return parseResult(res);
}

async function parseResult(res: Response): Promise<{ ok: boolean; error?: string }> {
    if (res.ok) return { ok: true };
    let detail = `Не удалось выполнить запрос (${res.status})`;
    try {
        const data = await res.json();
        if (data?.detail) detail = typeof data.detail === 'string' ? data.detail : detail;
    } catch {}
    return { ok: false, error: detail };
}

export interface TestRow {
    id: number;
    title: string;
    position: number;
    is_hidden: boolean;
    solvedCount: number;
    averageScore: number | null;
    yourScore: number | null;
}

export interface TestPanel {
    id: number;
    title: string;
    position: number;
    zone: 'yearly' | 'custom';
    tests: TestRow[];
}

export interface SolvedTest {
    id: number;
    title: string;
    yourScore: number | null;
}

export async function fetchTestBoard(studentId?: number | null): Promise<{ panels: TestPanel[]; solvedTests: SolvedTest[] }> {
    const q = studentId != null ? `?student_id=${studentId}` : '';
    const res = await apiFetch(`${API_BASE_URL}/api/tests/board${q}`, { credentials: 'include' });
    if (!res.ok) return { panels: [], solvedTests: [] };
    const data = await res.json();
    return { panels: data.panels ?? [], solvedTests: data.solvedTests ?? [] };
}

export async function createTestPanel(title: string, zone: 'yearly' | 'custom'): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/api/tests/panels`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, zone }),
    });
    return res.ok;
}

export async function renameTestPanel(panelId: number, title: string): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/api/tests/panels/${panelId}`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title }),
    });
    return res.ok;
}

export async function deleteTestPanel(panelId: number): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/api/tests/panels/${panelId}`, {
        method: 'DELETE',
        credentials: 'include',
    });
    return res.ok;
}

export async function createTest(panelId: number, title: string): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/api/tests/panels/${panelId}/tests`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title }),
    });
    return res.ok;
}

export async function renameTest(testId: number, title: string): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/api/tests/tests/${testId}`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title }),
    });
    return res.ok;
}

export async function deleteTest(testId: number): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/api/tests/tests/${testId}`, {
        method: 'DELETE',
        credentials: 'include',
    });
    return res.ok;
}

export async function setTestHidden(testId: number, isHidden: boolean): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/api/tests/tests/${testId}/hidden`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_hidden: isHidden }),
    });
    return res.ok;
}

export async function moveTest(testId: number, direction: 'up' | 'down'): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/api/tests/tests/${testId}/move?direction=${direction}`, {
        method: 'POST',
        credentials: 'include',
    });
    return res.ok;
}

export interface TestUserSolutions {
    code: string;
    analytical: string[];
    spreadsheet: string[];
    codeUpdatedAt?: string | null;
}

export interface TestCorrectSolutions {
    analytical: AnalyticalPage[];
    spreadsheet: SpreadsheetEntry[];
    code: string[];
}

export interface TestSolveTask {
    taskNumber: number;
    examNumber: number;
    content: { text: string; files?: ConditionFile[] };
    answer: string[];
    userSolutions: TestUserSolutions;
    correctAnswer?: string[];
    correctSolutions?: TestCorrectSolutions;
}

export interface TestSolveData {
    id: number;
    title: string;
    kim: number;
    br: number;
    tasks: TestSolveTask[];
    answeredCount: number;
    total: number;
    submitted: boolean;
}

export async function fetchTestSolve(testId: number, studentId?: number | null): Promise<TestSolveData | null> {
    const q = studentId != null ? `?student_id=${studentId}` : '';
    const res = await apiFetch(`${API_BASE_URL}/api/tests/${testId}/solve${q}`, { credentials: 'include' });
    if (!res.ok) return null;
    return res.json();
}

export async function submitTest(testId: number, studentId?: number | null): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/api/tests/${testId}/submit${asStudent(studentId)}`, {
        method: 'POST',
        credentials: 'include',
    });
    return res.ok;
}

export async function reopenTest(testId: number, studentId: number): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/api/tests/${testId}/submission?student_id=${studentId}`, {
        method: 'DELETE',
        credentials: 'include',
    });
    return res.ok;
}

export async function uploadBoardImage(lessonId: number, file: File): Promise<string | null> {
    const form = new FormData();
    form.append('file', file);
    const res = await apiFetch(`${API_BASE_URL}/api/board/${lessonId}/image`, {
        method: 'POST',
        credentials: 'include',
        body: form,
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.filename ?? null;
}

export interface LessonTask {
    id: number;
    task: number;
    variation: number;
    level: number;
    problem: number;
    position: number;
}

export interface LessonTest {
    id: number;
    test_id: number;
    title: string;
    position: number;
    finished: boolean;
    finishedAt: string | null;
    lastAnswerAt: string | null;
    answeredCount: number;
    totalCount: number;
    secondaryScore: number | null;
    sends: string[];
    carried: boolean;
}

export type ActivityState = 'unsolved' | 'solved' | 'failed' | 'exhausted';

export interface ActivityBox {
    problemId: number | null;
    attemptId: number | null;
    task: number;
    variation: number;
    level: number;
    problem: number;
    attempt: number | null;
    attemptTotal: number;
    state: ActivityState;
    repeats: number;
    extra: boolean;
    submittedAt: string | null;
    sends: string[];
    lessonTaskId: number | null;
    carried: boolean;
}

export interface CustomProblem {
    id: number;
    title: string;
    zone: 'lesson' | 'homework';
    lessonId: number;
    boardLessonId: number;
    solved: boolean;
    solvedAt: string | null;
    createdAt: string;
    x: number;
    y: number;
    w: number;
    h: number;
}

export type CustomRect = Pick<CustomProblem, 'x' | 'y' | 'w' | 'h'>;

async function customCall(url: string, method: string, body?: object): Promise<CustomProblem | string> {
    const res = await apiFetch(url, {
        method, credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) return (data?.detail as string) || 'Не удалось изменить задачу';
    return data as CustomProblem;
}

export async function fetchCustomProblems(lessonId: number): Promise<CustomProblem[]> {
    const res = await apiFetch(`${API_BASE_URL}/api/lessons/${lessonId}/custom-problems`, { credentials: 'include' });
    if (!res.ok) return [];
    return (await res.json()).problems ?? [];
}

export function createCustomProblem(lessonId: number, title: string, rect: CustomRect): Promise<CustomProblem | string> {
    return customCall(`${API_BASE_URL}/api/lessons/${lessonId}/custom-problems`, 'POST', { title, ...rect });
}

export function updateCustomProblem(
    id: number, patch: Partial<CustomRect> & { title?: string; solved?: boolean },
): Promise<CustomProblem | string> {
    return customCall(`${API_BASE_URL}/api/lessons/custom-problems/${id}`, 'PATCH', patch);
}

export function moveCustomProblem(
    id: number, toColumn: 'homework' | 'lesson', toLessonId?: number,
): Promise<CustomProblem | string> {
    return customCall(`${API_BASE_URL}/api/lessons/custom-problems/${id}/move`, 'POST', {
        to_column: toColumn, ...(toLessonId != null ? { to_lesson_id: toLessonId } : {}),
    });
}

export async function deleteCustomProblem(id: number): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/api/lessons/custom-problems/${id}`, { method: 'DELETE', credentials: 'include' });
    return res.ok;
}

export function customProblemHref(problem: Pick<CustomProblem, 'id' | 'boardLessonId'>): string {
    return `/board?lesson=${problem.boardLessonId}&region=${problem.id}`;
}

export interface LessonPoints {
    before: number;
    after: number;
    gained: number;
    gainedSecondary: number;
    target: number | null;
    targetSecondary: number | null;
    goalId: number | null;
    frozen: boolean;
}

export interface Lesson {
    id: number;
    student_id: number;
    grade: string | null;
    grade_lesson: string | null;
    description: string | null;
    lesson_date: string | null;
    started_at: string | null;
    ended_at: string | null;
    position: number;
    week_offset: number;
    undated: boolean;
    week: string;
    weekNumber: number;
    weekIndex: number;
    weekCount: number;
    weekTotal: number;
    points: LessonPoints;
    tasks: LessonTask[];
    tests: LessonTest[];
    custom: CustomProblem[];
    interactive?: JournalLesson[];
    homework: ActivityBox[];
    homeworkExtra: ActivityBox[];
    lesson: ActivityBox[];
}

export interface JournalLesson {
    id: number;
    lessonId: number;
    key: string;
    title: string;
    task: number;
    variation: number;
    level: number;
    solved: boolean;
    carried: boolean;
}

export interface NextHomeworkForecast {
    lessonId: number;
    count: number;
    carried: number;
    solved: number;
    gainSecondary: number;
    targetSecondary: number | null;
}

export async function fetchNextHomework(studentId: number): Promise<NextHomeworkForecast | null> {
    const res = await apiFetch(`${API_BASE_URL}/api/lessons/next-homework?student_id=${studentId}`);
    if (!res.ok) return null;
    return (await res.json()).forecast ?? null;
}

export interface LessonTarget {
    lessonId: number;
    before: number;
    gainedSecondary: number;
    targetSecondary: number | null;
    end: number | null;
    endSecondary: number | null;
}

export async function fetchLessonTarget(studentId?: number | null): Promise<LessonTarget | null> {
    const q = studentId != null ? `?student_id=${studentId}` : '';
    const res = await apiFetch(`${API_BASE_URL}/api/lessons/current-target${q}`, { credentials: 'include' });
    if (!res.ok) return null;
    const data = await res.json();
    return data.target ?? null;
}

export interface LessonList {
    lessons: Lesson[];
    currentId: number | null;
}

export async function fetchLessons(studentId?: number | null): Promise<LessonList> {
    const q = studentId != null ? `?student_id=${studentId}` : '';
    const res = await apiFetch(`${API_BASE_URL}/api/lessons${q}`, { credentials: 'include' });
    if (!res.ok) return { lessons: [], currentId: null };
    const data = await res.json();
    return { lessons: data.lessons ?? [], currentId: data.currentId ?? null };
}

export async function createLesson(studentId: number): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/api/lessons`, {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ student_id: studentId }),
    });
    return res.ok;
}

export async function updateLesson(
    lessonId: number,
    patch: {
        grade?: string;
        grade_lesson?: string;
        description?: string;
        lesson_date?: string;
        week_offset?: number;
    },
): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/api/lessons/${lessonId}`, {
        method: 'PUT', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
    });
    return res.ok;
}

export async function startLesson(lessonId: number): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/api/lessons/${lessonId}/start`, {
        method: 'POST', credentials: 'include',
    });
    return res.ok;
}

export async function finishLesson(lessonId: number): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/api/lessons/${lessonId}/finish`, {
        method: 'POST', credentials: 'include',
    });
    return res.ok;
}

export async function toggleLesson(studentId: number): Promise<{ active: boolean } | string> {
    const res = await apiFetch(`${API_BASE_URL}/api/lessons/toggle?student_id=${studentId}`, {
        method: 'POST', credentials: 'include',
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) return (data?.detail as string) || 'Не удалось переключить урок';
    return { active: !!data.active };
}

export interface StudentGoal {
    targetPrimary: number;
    targetSecondary: number;
    deadline: string;
    deadlineEnd: string;
    weekNumber: number;
    weeksLeft: number;
}

export async function fetchGoal(studentId?: number | null): Promise<StudentGoal | null> {
    const q = studentId != null ? `?student_id=${studentId}` : '';
    const res = await apiFetch(`${API_BASE_URL}/api/goals${q}`, { credentials: 'include' });
    if (!res.ok) return null;
    return (await res.json()).goal ?? null;
}

export async function saveGoal(studentId: number, targetPrimary: number, deadline: string): Promise<string | null> {
    const res = await apiFetch(`${API_BASE_URL}/api/goals`, {
        method: 'PUT', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ student_id: studentId, target_primary: targetPrimary, deadline }),
    });
    if (res.ok) return null;
    const data = await res.json().catch(() => null);
    return (data?.detail as string) || 'Не удалось сохранить цель';
}

export async function deleteGoal(studentId: number): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/api/goals?student_id=${studentId}`, { method: 'DELETE', credentials: 'include' });
    return res.ok;
}

export type ActivityZone = 'homework' | 'extra' | 'lesson';

export interface ActivityItem {
    attempt_ids: number[];
    lesson_task_id: number | null;
}

async function activityCall(url: string, body: object): Promise<string | null> {
    const res = await apiFetch(url, {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    });
    if (res.ok) return null;
    const data = await res.json().catch(() => null);
    return (data?.detail as string) || 'Не удалось изменить урок';
}

export function moveLessonActivity(
    lessonId: number, item: ActivityItem, toLessonId: number, toColumn: ActivityZone,
): Promise<string | null> {
    return activityCall(`${API_BASE_URL}/api/lessons/${lessonId}/activity/move`, {
        ...item, to_lesson_id: toLessonId, to_column: toColumn,
    });
}

export function removeLessonActivity(lessonId: number, item: ActivityItem): Promise<string | null> {
    return activityCall(`${API_BASE_URL}/api/lessons/${lessonId}/activity/remove`, item);
}

export async function deleteLesson(lessonId: number): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/api/lessons/${lessonId}`, { method: 'DELETE', credentials: 'include' });
    return res.ok;
}

export async function addLessonTask(
    lessonId: number,
    coords: { task: number; variation: number; level: number; problem: number },
): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/api/lessons/${lessonId}/tasks`, {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(coords),
    });
    return res.ok;
}

export async function deleteLessonTask(taskId: number): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/api/lessons/tasks/${taskId}`, { method: 'DELETE', credentials: 'include' });
    return res.ok;
}

export async function addLessonTest(lessonId: number, testId: number): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/api/lessons/${lessonId}/tests`, {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ test_id: testId }),
    });
    return res.ok;
}

export interface HomeworkItem {
    id: number;
    task: number;
    variation: number;
    level: number;
    problem: number;
    solved: boolean;
    closed: boolean;
    carried: boolean;
    next: boolean;
}

// Интерактивный урок в домашнем задании: выполнен, когда ученик прошёл его до конца.
export interface HomeworkLesson {
    id: number;
    lessonId: number;
    key: string;
    title: string;
    task: number;
    variation: number;
    level: number;
    solved: boolean;
    closed: boolean;
    carried: boolean;
    next: boolean;
}

export interface HomeworkData {
    lessonId: number | null;
    tasks: HomeworkItem[];
    lessons?: HomeworkLesson[];
}

export async function fetchHomework(studentId?: number): Promise<HomeworkData> {
    const query = studentId != null ? `?student_id=${studentId}` : '';
    const res = await apiFetch(`${API_BASE_URL}/api/lessons/homework${query}`, { credentials: 'include' });
    if (!res.ok) return { lessonId: null, tasks: [], lessons: [] };
    return res.json();
}

export async function addHomeworkLesson(studentId: number, lessonId: number): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/api/interactive-lessons/homework`, {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ student_id: studentId, lesson_id: lessonId }),
    });
    return res.ok;
}

export async function removeHomeworkLesson(homeworkId: number): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/api/interactive-lessons/homework/${homeworkId}`, { method: 'DELETE', credentials: 'include' });
    return res.ok;
}

export async function patchInteractiveLesson(
    lessonId: number,
    fields: { is_hidden?: boolean; before_id?: number | null; position?: number },
): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/api/interactive-lessons/${lessonId}`, {
        method: 'PATCH', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(fields),
    });
    return res.ok;
}

export async function addHomeworkProblem(
    studentId: number,
    coords: { task: number; variation: number; level: number; problem: number },
): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/api/lessons/homework`, {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ student_id: studentId, ...coords }),
    });
    return res.ok;
}

export async function deleteLessonTest(relId: number): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/api/lessons/tests/${relId}`, { method: 'DELETE', credentials: 'include' });
    return res.ok;
}

export interface MockResult {
    testId: number;
    title: string;
    panelTitle: string;
    primaryScore: number;
    maxPrimary: number;
    answeredCount: number;
    correctCount: number;
    taskCount: number;
    submittedAt: string | null;
}

export async function fetchMockResults(studentId?: number | null): Promise<MockResult[]> {
    const q = studentId != null ? `?student_id=${studentId}` : '';
    const res = await apiFetch(`${API_BASE_URL}/api/tests/my-results${q}`, { credentials: 'include' });
    if (!res.ok) return [];
    const data = await res.json();
    return data.results ?? [];
}

export interface StudentOverview {
    id: number;
    login: string;
    redacted: boolean;
    userProgress: CompletionData;
    mockResults: MockResult[];
}

export async function fetchStudentOverview(studentId: number): Promise<StudentOverview> {
    const res = await apiFetch(`${API_BASE_URL}/users/students/${studentId}/overview`, { view: 'live' });
    if (!res.ok) throw new Error(`Не удалось загрузить прогресс ученика (${res.status})`);
    return res.json();
}

export interface ParentView {
    id: number;
    login: string;
    userProgress: CompletionData;
    lessons: Lesson[];
    mockResults: MockResult[];
    leaderboard: LeaderboardEntry[];
    taskGroups: TaskGroupConfig[];
    conversion: number[];
    tooltips: TooltipRecord[];
    goal: StudentGoal | null;
}

export async function fetchParentView(token: string): Promise<ParentView | { error: string }> {
    try {
        const res = await fetch(`${API_BASE_URL}/api/parent/${encodeURIComponent(token)}`, {
            credentials: 'omit',
            cache: 'no-store',
        });
        const data = await res.json().catch(() => null);
        if (res.status === 404) return { error: 'Ссылка не найдена. Попросите преподавателя прислать новую.' };
        if (!res.ok || !data) return { error: data?.detail ?? `Не удалось загрузить (${res.status})` };
        return data;
    } catch {
        return { error: 'Нет связи с сервером' };
    }
}

export async function fetchParentLink(studentId?: number | null): Promise<string | null> {
    const res = await apiFetch(`${API_BASE_URL}/api/parent-link${asStudent(studentId)}`);
    if (!res.ok) return null;
    return (await res.json()).token ?? null;
}

export async function resetParentLink(studentId: number): Promise<string | null> {
    const res = await apiFetch(`${API_BASE_URL}/api/parent-link/reset${asStudent(studentId)}`, { method: 'POST' });
    if (!res.ok) return null;
    return (await res.json()).token ?? null;
}

export interface TestTaskContent {
    text: string;
    answer: (string | number)[];
    solutions: { analytical: AnalyticalPage[]; spreadsheet: string[]; code: string[] };
    files?: ConditionFile[];
}

export function testFileUrl(file: { filename: string; name: string }): string {
    return `${API_BASE_URL}/uploads/test-files/${encodeURIComponent(file.filename)}?name=${encodeURIComponent(file.name)}`;
}

export async function uploadTestConditionFile(testId: number, taskNumber: number, file: File): Promise<ConditionFile | null> {
    const form = new FormData();
    form.append('solution_type', 'condition');
    form.append('file', file);
    const res = await apiFetch(`${API_BASE_URL}/api/tests/${testId}/tasks/${taskNumber}/content-file`, {
        method: 'POST',
        body: form,
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.filename ? { filename: data.filename, name: data.name ?? data.filename } : null;
}

export interface AnswerCounts {
    counts: Record<number, number>;
    drafts: number[];
}

function parseAnswerCounts(data: { counts?: Record<string, number>; drafts?: number[] }): AnswerCounts {
    const counts: Record<number, number> = {};
    for (const [key, value] of Object.entries(data.counts ?? {})) counts[Number(key)] = value;
    return { counts, drafts: data.drafts ?? [] };
}

export async function fetchAnswerCounts(view?: ContentView): Promise<AnswerCounts | null> {
    const res = await apiFetch(`${API_BASE_URL}/api/answer-counts`, { view });
    if (!res.ok) return null;
    return parseAnswerCounts(await res.json());
}

export async function saveAnswerCounts(counts: Record<number, number>): Promise<Result<AnswerCounts>> {
    const res = await apiFetch(`${API_BASE_URL}/api/answer-counts`, {
        method: 'PUT',
        view: 'live',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ counts }),
    });
    const result = await jsonResult<{ counts?: Record<string, number>; drafts?: number[] }>(res);
    return result.ok ? { ok: true, data: parseAnswerCounts(result.data) } : result;
}

export interface ScoreConversion {
    values: number[];
    drafts: number[];
}

export async function fetchScoreConversion(view?: ContentView): Promise<ScoreConversion | null> {
    const res = await apiFetch(`${API_BASE_URL}/api/score-conversion`, { view });
    if (!res.ok) return null;
    const data = await res.json();
    return { values: data.values ?? [], drafts: data.drafts ?? [] };
}

export async function saveScoreConversion(values: Record<number, number>): Promise<Result<ScoreConversion>> {
    const res = await apiFetch(`${API_BASE_URL}/api/score-conversion`, {
        method: 'PUT',
        view: 'live',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ values }),
    });
    const result = await jsonResult<ScoreConversion>(res);
    return result.ok ? { ok: true, data: { values: result.data.values ?? [], drafts: result.data.drafts ?? [] } } : result;
}

export interface KompegeImported {
    id: number;
    title: string;
}

export interface KompegeArchiveVariant {
    kim: number;
    title: string;
    year: string;
    group: string;
    imported: KompegeImported | null;
}

export interface KompegePreviewTask {
    index: number;
    kompegeNumber: number | string | null;
    number: number | null;
    snippet: string;
    answer: string[];
    files: string[];
    images: number;
}

export interface KompegePreview {
    kim: number;
    title: string;
    description: string;
    group: string;
    year: string;
    imported: KompegeImported | null;
    tasks: KompegePreviewTask[];
}

export interface KompegeImportRequest {
    kim: number;
    title: string;
    numbers: (number | null)[];
    panel_id?: number;
    new_panel?: { title: string; zone: 'yearly' | 'custom' };
}

export interface KompegeImportResult {
    id: number;
    title: string;
    panelId: number;
    warnings: string[];
}

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

async function jsonResult<T>(res: Response): Promise<Result<T>> {
    if (res.ok) return { ok: true, data: await res.json() };
    const failed = await parseResult(res);
    return { ok: false, error: failed.error ?? 'Ошибка' };
}

export async function fetchKompegeArchive(): Promise<Result<{ variants: KompegeArchiveVariant[] }>> {
    const res = await apiFetch(`${API_BASE_URL}/api/tests/import/kompege/archive`, { view: 'live' });
    return jsonResult(res);
}

export async function previewKompegeVariant(source: string): Promise<Result<KompegePreview>> {
    const res = await apiFetch(`${API_BASE_URL}/api/tests/import/kompege/variant?source=${encodeURIComponent(source)}`, { view: 'live' });
    return jsonResult(res);
}

export async function importKompegeVariant(request: KompegeImportRequest): Promise<Result<KompegeImportResult>> {
    const res = await apiFetch(`${API_BASE_URL}/api/tests/import/kompege`, {
        method: 'POST',
        view: 'live',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...request, api_base: API_BASE_URL }),
    });
    return jsonResult(res);
}

export async function getTestTaskContent(testId: number, taskNumber: number): Promise<TestTaskContent | null> {
    const res = await apiFetch(`${API_BASE_URL}/api/tests/${testId}/tasks/${taskNumber}/content`, { credentials: 'include' });
    if (!res.ok) return null;
    return res.json();
}

export async function saveTestTaskContent(testId: number, taskNumber: number, content: TestTaskContent): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/api/tests/${testId}/tasks/${taskNumber}/content`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(content),
    });
    return res.ok;
}

export async function uploadTestTaskFile(
    testId: number,
    taskNumber: number,
    solutionType: 'analytical' | 'spreadsheet',
    file: File,
): Promise<string | null> {
    const form = new FormData();
    form.append('solution_type', solutionType);
    form.append('file', file);
    const res = await apiFetch(`${API_BASE_URL}/api/tests/${testId}/tasks/${taskNumber}/content-file`, {
        method: 'POST',
        credentials: 'include',
        body: form,
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.filename ?? null;
}

export interface TestResultTask {
    taskNumber: number;
    examNumber: number;
    maxPoints: number;
    points: number;
    yourAnswer: string[];
    correctAnswer: string[];
}

export interface TestResults {
    id: number;
    title: string;
    kim: number;
    br: number;
    total: number;
    answeredCount: number;
    primaryScore: number;
    maxPrimary: number;
    tasks: TestResultTask[];
}

export async function fetchTestResults(testId: number, studentId?: number | null): Promise<TestResults | null> {
    const q = studentId != null ? `?student_id=${studentId}` : '';
    const res = await apiFetch(`${API_BASE_URL}/api/tests/${testId}/results${q}`, { credentials: 'include' });
    if (!res.ok) return null;
    return res.json();
}

export async function saveTestAnswer(testId: number, taskNumber: number, answer: string[], studentId?: number | null): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/api/tests/${testId}/tasks/${taskNumber}/answer${asStudent(studentId)}`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answer }),
    });
    return res.ok;
}

export async function saveTestSolutionCode(
    testId: number,
    taskNumber: number,
    code: string,
    studentId?: number | null,
    baseUpdatedAt?: string | null,
): Promise<CodeSaveResult> {
    const res = await apiFetch(`${API_BASE_URL}/api/tests/${testId}/tasks/${taskNumber}/solution/code${asStudent(studentId)}`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, base_updated_at: baseUpdatedAt ?? null }),
    });
    return readCodeSave(res);
}

export async function uploadTestSolutionFile(
    testId: number,
    taskNumber: number,
    solutionType: 'analytical' | 'spreadsheet',
    file: File,
    studentId?: number | null,
): Promise<{ ok: boolean; files?: string[]; error?: string }> {
    const form = new FormData();
    form.append('solution_type', solutionType);
    form.append('file', file);
    const res = await apiFetch(`${API_BASE_URL}/api/tests/${testId}/tasks/${taskNumber}/solution/files${asStudent(studentId)}`, {
        method: 'POST',
        credentials: 'include',
        body: form,
    });
    if (!res.ok) {
        let detail = `Не удалось загрузить файл (${res.status})`;
        try {
            const data = await res.json();
            if (typeof data?.detail === 'string') detail = data.detail;
        } catch {}
        return { ok: false, error: detail };
    }
    const data = await res.json();
    return { ok: true, files: data.files ?? [] };
}

export async function updateTestSolutionFiles(
    testId: number,
    taskNumber: number,
    solutionType: 'analytical' | 'spreadsheet',
    files: string[],
    studentId?: number | null,
): Promise<string[] | null> {
    const res = await apiFetch(`${API_BASE_URL}/api/tests/${testId}/tasks/${taskNumber}/solution/files${asStudent(studentId)}`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ solution_type: solutionType, files }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.files ?? [];
}

export const BASIC_THEORY_TASK = 0;

export interface TheorySlide {
    id: number;
    task_id: number;
    group_id: number | null;
    position: number;
    link_id: number | null;
    tasks: number[];
    content: { text: string; board?: SlideBoard | null };
    is_hidden: boolean;
    hasDraft?: boolean;
    pendingCreate?: boolean;
    pendingReveal?: boolean;
}

export interface SlideGroup {
    id: number;
    title: string;
    color: string;
    position: number;
}

export interface TheoryData {
    slides: TheorySlide[];
    groups: SlideGroup[];
}

export async function fetchTheory(): Promise<TheoryData> {
    const res = await apiFetch(`${API_BASE_URL}/api/theory/slides`, { credentials: 'include' });
    if (!res.ok) return { slides: [], groups: [] };
    const data = await res.json();
    return { slides: data.slides ?? [], groups: data.groups ?? [] };
}

export async function createTheorySlide(
    taskId: number,
    neighbor?: { id: number; side: 'left' | 'right' },
): Promise<TheorySlide | null> {
    const res = await apiFetch(`${API_BASE_URL}/api/theory/slides`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            task_id: taskId,
            neighbor_id: neighbor?.id ?? null,
            side: neighbor?.side ?? 'right',
        }),
    });
    if (!res.ok) return null;
    return res.json();
}

export async function updateTheorySlide(slideId: number, text: string, board?: SlideBoard | null): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/api/theory/slides/${slideId}`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(board ? { text, board } : { text }),
    });
    return res.ok;
}

export async function deleteTheorySlide(slideId: number): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/api/theory/slides/${slideId}`, {
        method: 'DELETE',
        credentials: 'include',
    });
    return res.ok;
}

export async function moveTheorySlide(slideId: number, direction: 'up' | 'down', taskId: number): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/api/theory/slides/${slideId}/move?direction=${direction}&task_id=${taskId}`, {
        method: 'POST',
        credentials: 'include',
    });
    return res.ok;
}

export async function setTheorySlideTasks(slideId: number, taskIds: number[]): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/api/theory/slides/${slideId}/tasks`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ task_ids: taskIds }),
    });
    return res.ok;
}

export async function setTheorySlideHidden(slideId: number, isHidden: boolean): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/api/theory/slides/${slideId}/hidden`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_hidden: isHidden }),
    });
    return res.ok;
}

export async function setTheorySlideGroup(slideId: number, groupId: number | null): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/api/theory/slides/${slideId}/group`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ group_id: groupId }),
    });
    return res.ok;
}

export async function createSlideGroup(title: string, color: string): Promise<SlideGroup | null> {
    const res = await apiFetch(`${API_BASE_URL}/api/theory/groups`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, color }),
    });
    if (!res.ok) return null;
    return res.json();
}

export async function updateSlideGroup(
    groupId: number,
    patch: { title?: string; color?: string },
): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/api/theory/groups/${groupId}`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
    });
    return res.ok;
}

export async function moveSlideGroup(groupId: number, direction: 'up' | 'down'): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/api/theory/groups/${groupId}/move?direction=${direction}`, {
        method: 'POST',
        credentials: 'include',
    });
    return res.ok;
}

export async function deleteSlideGroup(groupId: number): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/api/theory/groups/${groupId}`, {
        method: 'DELETE',
        credentials: 'include',
    });
    return res.ok;
}

export async function uploadTheoryImage(slideId: number, file: File): Promise<string | null> {
    const form = new FormData();
    form.append('file', file);
    const res = await apiFetch(`${API_BASE_URL}/api/theory/slides/${slideId}/image`, {
        method: 'POST',
        credentials: 'include',
        body: form,
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.filename ?? null;
}

export interface EditableTag {
    id: number;
    title: string;
    problems: number[];
}

export interface EditableTopic {
    id: number;
    title: string;
    basic: boolean;
    problems: number[];
    tags: EditableTag[];
}

export interface TopicProblem {
    id: number;
    level: number;
    number: number;
    control: boolean;
    hidden: boolean;
}

export interface VariationTopics {
    topics: EditableTopic[];
    problems: TopicProblem[];
}

async function topicCall<T>(path: string, method = 'GET', body?: unknown): Promise<ActionResult<T>> {
    const res = await apiFetch(`${API_BASE_URL}/api/topics${path}`, {
        method,
        credentials: 'include',
        headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    return parseData<T>(res);
}

export const fetchVariationTopics = (variationId: number) =>
    topicCall<VariationTopics>(`/variations/${variationId}`);
export const createTopic = (variationId: number, title: string) =>
    topicCall<{ id: number; title: string }>(`/variations/${variationId}`, 'POST', { title });
export const renameTopic = (topicId: number, title: string) =>
    topicCall<{ id: number; title: string }>(`/${topicId}`, 'PATCH', { title });
export const setTopicBasic = (topicId: number, basic: boolean) =>
    topicCall<{ id: number; title: string; basic: boolean }>(`/${topicId}`, 'PATCH', { is_basic: basic });
export const deleteTopic = (topicId: number) => topicCall<{ status: string }>(`/${topicId}`, 'DELETE');
export const moveTopic = (topicId: number, direction: 'up' | 'down') =>
    topicCall<{ status: string }>(`/${topicId}/move?direction=${direction}`, 'POST');
export const createTag = (topicId: number, title: string) =>
    topicCall<{ id: number; title: string }>(`/${topicId}/tags`, 'POST', { title });
export const updateTag = (tagId: number, patch: { title?: string; topic_id?: number }) =>
    topicCall<{ id: number; title: string; topic_id: number }>(`/tags/${tagId}`, 'PATCH', patch);
export const deleteTag = (tagId: number) => topicCall<{ status: string }>(`/tags/${tagId}`, 'DELETE');
export const moveTag = (tagId: number, direction: 'up' | 'down') =>
    topicCall<{ status: string }>(`/tags/${tagId}/move?direction=${direction}`, 'POST');
export const setProblemMarks = (problemId: number, topicIds: number[], tagIds: number[]) =>
    topicCall<{ topicIds: number[]; tagIds: number[] }>(`/problems/${problemId}`, 'PUT', { topic_ids: topicIds, tag_ids: tagIds });

export interface TaskCardConfig {
    id: string;
    title: string;
}

export interface TaskGroupConfig {
    id: number;
    slug: string;
    title: string;
    type: 'analytical' | 'spreadsheet' | 'code';
    icon: string | null;
    x: number;
    y: number;
    tasks: TaskCardConfig[];
}

export async function fetchTaskGroups(): Promise<TaskGroupConfig[]> {
    const res = await apiFetch(`${API_BASE_URL}/api/task-groups`, { credentials: 'include' });
    if (!res.ok) return [];
    const data = await res.json();
    return data.groups ?? [];
}

export async function createTaskGroup(title: string, type: string): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/api/task-groups`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, type }),
    });
    return res.ok;
}

export async function updateTaskGroup(
    groupId: number,
    patch: { title?: string; x?: number; y?: number },
): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/api/task-groups/${groupId}`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
    });
    return res.ok;
}

export async function deleteTaskGroup(groupId: number): Promise<{ ok: boolean; error?: string }> {
    const res = await apiFetch(`${API_BASE_URL}/api/task-groups/${groupId}`, {
        method: 'DELETE',
        credentials: 'include',
    });
    return parseResult(res);
}

export async function moveTaskCard(taskId: string, groupId: number, position: number): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/api/task-groups/tasks/${encodeURIComponent(taskId)}/move`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ group_id: groupId, position }),
    });
    return res.ok;
}

export async function renameTaskCard(taskId: string, title: string): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/api/task-groups/tasks/${encodeURIComponent(taskId)}/title`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title }),
    });
    return res.ok;
}

export type TooltipSubjectType = 'group' | 'task' | 'variation' | 'topic' | 'tag';

export interface TooltipBlock {
    title: string;
    body: string;
    format?: 'markdown' | 'html' | 'board';
    locked?: boolean;
    sealed?: boolean;
    guest?: boolean;
    board?: SlideBoard;
}

export interface TooltipRecord {
    subject_type: TooltipSubjectType;
    subject_key: string;
    blocks: TooltipBlock[];
    is_hidden: boolean;
}

export async function fetchTooltips(): Promise<TooltipRecord[]> {
    const res = await apiFetch(`${API_BASE_URL}/api/tooltips`, {
        credentials: 'include',
    });
    if (!res.ok) return [];
    const data = await res.json();
    return data.tooltips ?? [];
}

export async function saveTooltip(
    subjectType: TooltipSubjectType,
    subjectKey: string,
    blocks: TooltipBlock[],
): Promise<TooltipRecord | null> {
    const res = await apiFetch(`${API_BASE_URL}/api/tooltips`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subject_type: subjectType, subject_key: subjectKey, blocks }),
    });
    if (!res.ok) return null;
    return res.json();
}

export async function setTooltipHidden(
    subjectType: TooltipSubjectType,
    subjectKey: string,
    isHidden: boolean,
): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/api/tooltips/hidden`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subject_type: subjectType, subject_key: subjectKey, is_hidden: isHidden }),
    });
    return res.ok;
}

export async function deleteTooltip(
    subjectType: TooltipSubjectType,
    subjectKey: string,
): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/api/tooltips/delete`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subject_type: subjectType, subject_key: subjectKey }),
    });
    return res.ok;
}

export async function uploadTooltipImage(file: File): Promise<string | null> {
    const formData = new FormData();
    formData.append('file', file);
    const res = await apiFetch(`${API_BASE_URL}/api/tooltips/image`, {
        method: 'POST',
        credentials: 'include',
        body: formData,
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.filename ?? null;
}

export interface ChangeTarget {
    kind: string;
    task?: number | null;
    variation?: number | null;
    level?: number | null;
    number?: number | null;
    attempt?: number | null;
    taskId?: string;
    testId?: number;
    subjectType?: string;
    subjectKey?: string;
}

export interface PendingChange {
    id: number;
    ids: number[];
    target: ChangeTarget | null;
    kind: string;
    entityId: number;
    op: string;
    opTitle: string;
    label: string;
    group: string;
    groupKey: string | null;
    sort: number[];
    createdAt: string | null;
    updatedAt: string | null;
}

export interface PendingGroup {
    title: string;
    changes: PendingChange[];
}

export interface PendingChanges {
    count: number;
    version: number;
    groups: PendingGroup[];
}

export async function fetchPendingChanges(): Promise<PendingChanges> {
    const res = await apiFetch(`${API_BASE_URL}/api/staging/pending`);
    if (!res.ok) return { count: 0, version: 0, groups: [] };
    return res.json();
}

export async function publishChanges(revisionIds: number[], title?: string): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/api/staging/publish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ revision_ids: revisionIds, title: title || null }),
    });
    return res.ok;
}

export async function discardChanges(revisionIds: number[]): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/api/staging/discard`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ revision_ids: revisionIds }),
    });
    return res.ok;
}


export interface ScheduledBundle {
    id: number;
    title: string | null;
    at: string | null;
    changes: PendingChange[];
}

export async function fetchScheduled(): Promise<ScheduledBundle[]> {
    const res = await apiFetch(`${API_BASE_URL}/api/staging/scheduled`);
    if (!res.ok) return [];
    return (await res.json()).scheduled ?? [];
}

export async function scheduleChanges(revisionIds: number[], at: string): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/api/staging/schedule`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ revision_ids: revisionIds, at }),
    });
    return res.ok;
}

export async function cancelScheduled(changesetId: number): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/api/staging/scheduled/${changesetId}`, {
        method: 'DELETE',
    });
    return res.ok;
}

export async function fetchUpcomingPublish(): Promise<string | null> {
    const res = await apiFetch(`${API_BASE_URL}/api/staging/upcoming`);
    if (!res.ok) return null;
    return (await res.json()).at ?? null;
}


export interface ExamDate {
    date: string;
    title: string;
}

export async function fetchExamDates(): Promise<ExamDate[] | null> {
    const res = await apiFetch(`${API_BASE_URL}/api/exam-dates`);
    if (!res.ok) return null;
    return (await res.json()).dates ?? [];
}

export async function saveExamDates(dates: ExamDate[]): Promise<{ dates?: ExamDate[]; error?: string }> {
    const res = await apiFetch(`${API_BASE_URL}/api/exam-dates`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dates }),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok) {
        const detail = body?.detail;
        return { error: typeof detail === 'string' ? detail : 'Не удалось сохранить даты' };
    }
    return { dates: body?.dates ?? [] };
}


export interface ImpersonationStatus {
    active: boolean;
    actorLogin: string | null;
    targetLogin: string | null;
}

export async function fetchImpersonation(): Promise<ImpersonationStatus> {
    const res = await apiFetch(`${API_BASE_URL}/api/impersonate/status`);
    if (!res.ok) return { active: false, actorLogin: null, targetLogin: null };
    return res.json();
}

export async function impersonateStudent(studentId: number): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/api/impersonate/${studentId}`, { method: 'POST' });
    return res.ok;
}

export async function stopImpersonation(): Promise<boolean> {
    const res = await apiFetch(`${API_BASE_URL}/api/impersonate/stop/return`, { method: 'POST' });
    return res.ok;
}


export interface DeployStatus {
    state: 'ok' | 'failed' | 'rolled_back';
    at: string | null;
    release: string | null;
    subject: string | null;
    step: string | null;
    message: string | null;
    tail: string | null;
    log: string | null;
}

export async function fetchDeployStatus(): Promise<DeployStatus | null> {
    const res = await apiFetch(`${API_BASE_URL}/api/deploy/status`);
    if (!res.ok) return null;
    return (await res.json()).status ?? null;
}


export interface AnswerCooldown {
    seconds: number;
    lessonSeconds: number;
}

export async function fetchAnswerCooldown(): Promise<AnswerCooldown | null> {
    const res = await apiFetch(`${API_BASE_URL}/api/answer-cooldown`);
    if (!res.ok) return null;
    const data = await res.json();
    if (typeof data.seconds !== 'number') return null;
    return { seconds: data.seconds, lessonSeconds: typeof data.lessonSeconds === 'number' ? data.lessonSeconds : data.seconds };
}

export async function saveAnswerCooldown(value: AnswerCooldown): Promise<Result<AnswerCooldown>> {
    const res = await apiFetch(`${API_BASE_URL}/api/answer-cooldown`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(value),
    });
    return jsonResult<AnswerCooldown>(res);
}

export type BoardElement = { id: string; name: string; objects: Record<string, unknown>[] };

export async function fetchBoardElements(): Promise<BoardElement[]> {
    const res = await apiFetch(`${API_BASE_URL}/api/board-elements`);
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data.elements) ? data.elements : [];
}

export async function saveBoardElements(elements: BoardElement[]): Promise<Result<{ elements: BoardElement[] }>> {
    const res = await apiFetch(`${API_BASE_URL}/api/board-elements`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ elements }),
    });
    return jsonResult<{ elements: BoardElement[] }>(res);
}
