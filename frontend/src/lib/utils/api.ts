import type { AttemptData, ConditionFile } from '@/lib/utils/level';

const API_BASE_URL =
    process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8000';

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
}

export interface Student {
    id: number;
    login: string;
}

export async function fetchUserProgress(userId: number) {
    const res = await fetch(`${API_BASE_URL}/users/${userId}/progress`, {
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
    primaryScore: number;
    secondaryScore: number;
    lastSubmission: string | null;
}

export async function fetchLeaderboard(): Promise<LeaderboardEntry[]> {
    const res = await fetch(`${API_BASE_URL}/users/leaderboard`, {
        credentials: 'include',
    });
    if (!res.ok) return [];
    const data = await res.json();
    return data.leaderboard ?? [];
}

export async function fetchStudents(): Promise<Student[]> {
    const res = await fetch(`${API_BASE_URL}/users/students`, {
        credentials: 'include',
    });
    if (!res.ok) return [];
    const data = await res.json();
    return data.students ?? [];
}

export async function fetchMe(): Promise<AuthUser | null> {
    const res = await fetch(`${API_BASE_URL}/users/me`, {
        credentials: 'include',
    });
    if (!res.ok) return null;
    return res.json();
}

export async function loginRequest(login: string, password: string): Promise<boolean> {
    const body = new URLSearchParams({ username: login, password });
    const res = await fetch(`${API_BASE_URL}/auth/login`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
    });
    return res.ok;
}

export async function logoutRequest(): Promise<void> {
    await fetch(`${API_BASE_URL}/auth/logout`, {
        method: 'POST',
        credentials: 'include',
    });
}

export async function saveCode(
    problemId: number,
    attemptPosition: number,
    code: string,
    studentId?: number | null,
): Promise<boolean> {
    const res = await fetch(`${API_BASE_URL}/api/problems/${problemId}/code${asStudent(studentId)}`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ attempt_position: attemptPosition, code }),
    });
    return res.ok;
}

export async function fetchProblemsBatch(
    problemIds: number[],
    userId: number,
): Promise<Record<number, AttemptData[]> | null> {
    const res = await fetch(`${API_BASE_URL}/api/problems/batch`, {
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
    isCorrect: number;
    answer: string[];
    solutions: AttemptData['content']['correctSolutions'];
    submissionTime: string;
}

export async function submitProblemAnswer(
    problemId: number,
    answer: string[],
    attemptPosition: number,
    studentId?: number | null,
): Promise<SubmitResult | null> {
    const res = await fetch(`${API_BASE_URL}/api/problems/${problemId}/submit${asStudent(studentId)}`, {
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
    const res = await fetch(`${API_BASE_URL}/api/problems/${problemId}/reset`, {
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
    const res = await fetch(`${API_BASE_URL}/api/problems/${problemId}/files${asStudent(studentId)}`, {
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
    const res = await fetch(`${API_BASE_URL}/api/problems/${problemId}/files${asStudent(studentId)}`, {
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
    text: string;
    answer: (string | number)[];
    solutions: { analytical: string[]; spreadsheet: string[]; code: string[] };
    files: string[];
    session_uploads?: { analytical: string[]; spreadsheet: string[]; condition: string[] };
}

export async function saveVariationContent(
    variationId: number,
    content: VariationContent,
): Promise<boolean> {
    const res = await fetch(`${API_BASE_URL}/api/problems/variations/${variationId}/content`, {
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
    const res = await fetch(`${API_BASE_URL}/api/problems/variations/${variationId}/content-files/cleanup`, {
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
    const res = await fetch(`${API_BASE_URL}/api/problems/variations/${variationId}/content-file`, {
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
    const res = await fetch(`${API_BASE_URL}/api/problems/variations/${variationId}/content-file`, {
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
    const res = await fetch(`${API_BASE_URL}/api/problems/condition-files/resolve`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ names }),
    });
    if (!res.ok) return { files: [], missing: [] };
    return res.json();
}

export async function fetchConditionFileNames(): Promise<string[]> {
    const res = await fetch(`${API_BASE_URL}/api/problems/condition-files`, { credentials: 'include' });
    if (!res.ok) return [];
    const data = await res.json();
    return data.names ?? [];
}

export function conditionFileUrl(file: { filename: string; name: string }): string {
    return `${API_BASE_URL}/uploads/problem-files/${encodeURIComponent(file.filename)}?name=${encodeURIComponent(file.name)}`;
}

export async function createAttempt(problemId: number): Promise<boolean> {
    const res = await fetch(`${API_BASE_URL}/api/problems/${problemId}/attempts`, {
        method: 'POST',
        credentials: 'include',
    });
    return res.ok;
}

export async function createProblem(nodeId: number, before = false): Promise<boolean> {
    const res = await fetch(`${API_BASE_URL}/tasks/nodes/${nodeId}/insert-problem?before=${before}`, {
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

export async function moveProblem(nodeId: number, direction: 'up' | 'down') {
    const res = await fetch(`${API_BASE_URL}/tasks/nodes/${nodeId}/move?direction=${direction}`, {
        method: 'POST',
        credentials: 'include',
    });
    return parseData<{ level: number; problem: number }>(res);
}

export async function deleteProblem(nodeId: number) {
    const res = await fetch(`${API_BASE_URL}/tasks/nodes/${nodeId}`, {
        method: 'DELETE',
        credentials: 'include',
    });
    return parseData<{ status: string }>(res);
}

export async function moveAttempt(attemptId: number, direction: 'up' | 'down') {
    const res = await fetch(`${API_BASE_URL}/api/problems/variations/${attemptId}/move?direction=${direction}`, {
        method: 'POST',
        credentials: 'include',
    });
    return parseData<{ position: number }>(res);
}

export async function deleteAttempt(attemptId: number) {
    const res = await fetch(`${API_BASE_URL}/api/problems/variations/${attemptId}`, {
        method: 'DELETE',
        credentials: 'include',
    });
    return parseData<{ status: string }>(res);
}

export async function setNodeHidden(nodeId: number, isHidden: boolean): Promise<boolean> {
    const res = await fetch(`${API_BASE_URL}/tasks/nodes/${nodeId}/hidden`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_hidden: isHidden }),
    });
    return res.ok;
}

export async function createVariation(taskId: number, title?: string, taskTitle?: string): Promise<boolean> {
    const res = await fetch(`${API_BASE_URL}/tasks/${taskId}/variations`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: title ?? null, task_title: taskTitle ?? null }),
    });
    return res.ok;
}

export async function deleteVariation(variationId: number): Promise<boolean> {
    const res = await fetch(`${API_BASE_URL}/tasks/variations/${variationId}`, {
        method: 'DELETE',
        credentials: 'include',
    });
    return res.ok;
}

export async function setVariationHidden(variationId: number, isHidden: boolean): Promise<boolean> {
    const res = await fetch(`${API_BASE_URL}/api/problems/variations/${variationId}/hidden`, {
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
        await fetch(`${API_BASE_URL}/users/me/last-location`, {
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
    const res = await fetch(`${API_BASE_URL}/users`, {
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
    const res = await fetch(`${API_BASE_URL}/users/me/password`, {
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
    const res = await fetch(`${API_BASE_URL}/users/${userId}/password`, {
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
    const res = await fetch(`${API_BASE_URL}/api/tests/board${q}`, { credentials: 'include' });
    if (!res.ok) return { panels: [], solvedTests: [] };
    const data = await res.json();
    return { panels: data.panels ?? [], solvedTests: data.solvedTests ?? [] };
}

export async function createTestPanel(title: string, zone: 'yearly' | 'custom'): Promise<boolean> {
    const res = await fetch(`${API_BASE_URL}/api/tests/panels`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, zone }),
    });
    return res.ok;
}

export async function renameTestPanel(panelId: number, title: string): Promise<boolean> {
    const res = await fetch(`${API_BASE_URL}/api/tests/panels/${panelId}`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title }),
    });
    return res.ok;
}

export async function deleteTestPanel(panelId: number): Promise<boolean> {
    const res = await fetch(`${API_BASE_URL}/api/tests/panels/${panelId}`, {
        method: 'DELETE',
        credentials: 'include',
    });
    return res.ok;
}

export async function createTest(panelId: number, title: string): Promise<boolean> {
    const res = await fetch(`${API_BASE_URL}/api/tests/panels/${panelId}/tests`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title }),
    });
    return res.ok;
}

export async function renameTest(testId: number, title: string): Promise<boolean> {
    const res = await fetch(`${API_BASE_URL}/api/tests/tests/${testId}`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title }),
    });
    return res.ok;
}

export async function deleteTest(testId: number): Promise<boolean> {
    const res = await fetch(`${API_BASE_URL}/api/tests/tests/${testId}`, {
        method: 'DELETE',
        credentials: 'include',
    });
    return res.ok;
}

export async function setTestHidden(testId: number, isHidden: boolean): Promise<boolean> {
    const res = await fetch(`${API_BASE_URL}/api/tests/tests/${testId}/hidden`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_hidden: isHidden }),
    });
    return res.ok;
}

export async function moveTest(testId: number, direction: 'up' | 'down'): Promise<boolean> {
    const res = await fetch(`${API_BASE_URL}/api/tests/tests/${testId}/move?direction=${direction}`, {
        method: 'POST',
        credentials: 'include',
    });
    return res.ok;
}

export interface TestUserSolutions {
    code: string;
    analytical: string[];
    spreadsheet: string[];
}

export interface TestCorrectSolutions {
    analytical: string[];
    spreadsheet: string[];
    code: string[];
}

export interface TestSolveTask {
    taskNumber: number;
    content: { text: string };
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
    const res = await fetch(`${API_BASE_URL}/api/tests/${testId}/solve${q}`, { credentials: 'include' });
    if (!res.ok) return null;
    return res.json();
}

export async function submitTest(testId: number, studentId?: number | null): Promise<boolean> {
    const res = await fetch(`${API_BASE_URL}/api/tests/${testId}/submit${asStudent(studentId)}`, {
        method: 'POST',
        credentials: 'include',
    });
    return res.ok;
}

export async function reopenTest(testId: number, studentId: number): Promise<boolean> {
    const res = await fetch(`${API_BASE_URL}/api/tests/${testId}/submission?student_id=${studentId}`, {
        method: 'DELETE',
        credentials: 'include',
    });
    return res.ok;
}

export async function uploadBoardImage(lessonId: number, file: File): Promise<string | null> {
    const form = new FormData();
    form.append('file', file);
    const res = await fetch(`${API_BASE_URL}/api/board/${lessonId}/image`, {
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

export interface Lesson {
    id: number;
    student_id: number;
    title: string;
    grade: string | null;
    grade_lesson: string | null;
    description: string | null;
    lesson_date: string | null;
    started_at: string | null;
    ended_at: string | null;
    position: number;
    tasks: LessonTask[];
    tests: LessonTest[];
    homework: ActivityBox[];
    homeworkExtra: ActivityBox[];
    lesson: ActivityBox[];
}

export async function fetchLessons(studentId?: number | null): Promise<Lesson[]> {
    const q = studentId != null ? `?student_id=${studentId}` : '';
    const res = await fetch(`${API_BASE_URL}/api/lessons${q}`, { credentials: 'include' });
    if (!res.ok) return [];
    const data = await res.json();
    return data.lessons ?? [];
}

export async function createLesson(studentId: number, title: string): Promise<boolean> {
    const res = await fetch(`${API_BASE_URL}/api/lessons`, {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ student_id: studentId, title }),
    });
    return res.ok;
}

export async function updateLesson(
    lessonId: number,
    patch: {
        title?: string;
        grade?: string;
        grade_lesson?: string;
        description?: string;
        lesson_date?: string;
    },
): Promise<boolean> {
    const res = await fetch(`${API_BASE_URL}/api/lessons/${lessonId}`, {
        method: 'PUT', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
    });
    return res.ok;
}

export async function startLesson(lessonId: number): Promise<boolean> {
    const res = await fetch(`${API_BASE_URL}/api/lessons/${lessonId}/start`, {
        method: 'POST', credentials: 'include',
    });
    return res.ok;
}

export async function finishLesson(lessonId: number): Promise<boolean> {
    const res = await fetch(`${API_BASE_URL}/api/lessons/${lessonId}/finish`, {
        method: 'POST', credentials: 'include',
    });
    return res.ok;
}

export async function deleteLesson(lessonId: number): Promise<boolean> {
    const res = await fetch(`${API_BASE_URL}/api/lessons/${lessonId}`, { method: 'DELETE', credentials: 'include' });
    return res.ok;
}

export async function addLessonTask(
    lessonId: number,
    coords: { task: number; variation: number; level: number; problem: number },
): Promise<boolean> {
    const res = await fetch(`${API_BASE_URL}/api/lessons/${lessonId}/tasks`, {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(coords),
    });
    return res.ok;
}

export async function deleteLessonTask(taskId: number): Promise<boolean> {
    const res = await fetch(`${API_BASE_URL}/api/lessons/tasks/${taskId}`, { method: 'DELETE', credentials: 'include' });
    return res.ok;
}

export async function addLessonTest(lessonId: number, testId: number): Promise<boolean> {
    const res = await fetch(`${API_BASE_URL}/api/lessons/${lessonId}/tests`, {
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
    carried: boolean;
}

export async function fetchHomework(studentId?: number): Promise<{ lessonId: number | null; tasks: HomeworkItem[] }> {
    const query = studentId != null ? `?student_id=${studentId}` : '';
    const res = await fetch(`${API_BASE_URL}/api/lessons/homework${query}`, { credentials: 'include' });
    if (!res.ok) return { lessonId: null, tasks: [] };
    return res.json();
}

export async function addHomeworkProblem(
    studentId: number,
    coords: { task: number; variation: number; level: number; problem: number },
): Promise<boolean> {
    const res = await fetch(`${API_BASE_URL}/api/lessons/homework`, {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ student_id: studentId, ...coords }),
    });
    return res.ok;
}

export async function deleteLessonTest(relId: number): Promise<boolean> {
    const res = await fetch(`${API_BASE_URL}/api/lessons/tests/${relId}`, { method: 'DELETE', credentials: 'include' });
    return res.ok;
}

export interface MockResult {
    testId: number;
    title: string;
    panelTitle: string;
    primaryScore: number;
    maxPrimary: number;
    answeredCount: number;
}

export async function fetchMockResults(studentId?: number | null): Promise<MockResult[]> {
    const q = studentId != null ? `?student_id=${studentId}` : '';
    const res = await fetch(`${API_BASE_URL}/api/tests/my-results${q}`, { credentials: 'include' });
    if (!res.ok) return [];
    const data = await res.json();
    return data.results ?? [];
}

export interface TestTaskContent {
    text: string;
    answer: (string | number)[];
    solutions: { analytical: string[]; spreadsheet: string[]; code: string[] };
}

export async function getTestTaskContent(testId: number, taskNumber: number): Promise<TestTaskContent | null> {
    const res = await fetch(`${API_BASE_URL}/api/tests/${testId}/tasks/${taskNumber}/content`, { credentials: 'include' });
    if (!res.ok) return null;
    return res.json();
}

export async function saveTestTaskContent(testId: number, taskNumber: number, content: TestTaskContent): Promise<boolean> {
    const res = await fetch(`${API_BASE_URL}/api/tests/${testId}/tasks/${taskNumber}/content`, {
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
    const res = await fetch(`${API_BASE_URL}/api/tests/${testId}/tasks/${taskNumber}/content-file`, {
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
    const res = await fetch(`${API_BASE_URL}/api/tests/${testId}/results${q}`, { credentials: 'include' });
    if (!res.ok) return null;
    return res.json();
}

export async function saveTestAnswer(testId: number, taskNumber: number, answer: string[], studentId?: number | null): Promise<boolean> {
    const res = await fetch(`${API_BASE_URL}/api/tests/${testId}/tasks/${taskNumber}/answer${asStudent(studentId)}`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answer }),
    });
    return res.ok;
}

export async function saveTestSolutionCode(testId: number, taskNumber: number, code: string, studentId?: number | null): Promise<boolean> {
    const res = await fetch(`${API_BASE_URL}/api/tests/${testId}/tasks/${taskNumber}/solution/code${asStudent(studentId)}`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
    });
    return res.ok;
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
    const res = await fetch(`${API_BASE_URL}/api/tests/${testId}/tasks/${taskNumber}/solution/files${asStudent(studentId)}`, {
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
    const res = await fetch(`${API_BASE_URL}/api/tests/${testId}/tasks/${taskNumber}/solution/files${asStudent(studentId)}`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ solution_type: solutionType, files }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.files ?? [];
}

export interface TheorySlide {
    id: number;
    task_id: number;
    position: number;
    content: { text: string };
    is_hidden: boolean;
}

export async function fetchTheorySlides(): Promise<TheorySlide[]> {
    const res = await fetch(`${API_BASE_URL}/api/theory/slides`, { credentials: 'include' });
    if (!res.ok) return [];
    const data = await res.json();
    return data.slides ?? [];
}

export async function createTheorySlide(taskId: number): Promise<TheorySlide | null> {
    const res = await fetch(`${API_BASE_URL}/api/theory/slides`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ task_id: taskId }),
    });
    if (!res.ok) return null;
    return res.json();
}

export async function updateTheorySlide(slideId: number, text: string): Promise<boolean> {
    const res = await fetch(`${API_BASE_URL}/api/theory/slides/${slideId}`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
    });
    return res.ok;
}

export async function deleteTheorySlide(slideId: number): Promise<boolean> {
    const res = await fetch(`${API_BASE_URL}/api/theory/slides/${slideId}`, {
        method: 'DELETE',
        credentials: 'include',
    });
    return res.ok;
}

export async function moveTheorySlide(slideId: number, direction: 'up' | 'down'): Promise<boolean> {
    const res = await fetch(`${API_BASE_URL}/api/theory/slides/${slideId}/move?direction=${direction}`, {
        method: 'POST',
        credentials: 'include',
    });
    return res.ok;
}

export async function setTheorySlideHidden(slideId: number, isHidden: boolean): Promise<boolean> {
    const res = await fetch(`${API_BASE_URL}/api/theory/slides/${slideId}/hidden`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_hidden: isHidden }),
    });
    return res.ok;
}

export async function uploadTheoryImage(slideId: number, file: File): Promise<string | null> {
    const form = new FormData();
    form.append('file', file);
    const res = await fetch(`${API_BASE_URL}/api/theory/slides/${slideId}/image`, {
        method: 'POST',
        credentials: 'include',
        body: form,
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.filename ?? null;
}

export interface CategorizedTopics {
    orphaned: Array<{ id: number; title: string }>;
    current_level: Array<{ id: number; title: string }>;
    same_variation: Array<{ id: number; title: string }>;
    same_task: Array<{ id: number; title: string }>;
    other: Array<{ id: number; title: string }>;
}

export async function getCategorizedTopics(
    taskId: number,
    variationOrder: number,
    level: number,
): Promise<CategorizedTopics | null> {
    const res = await fetch(
        `${API_BASE_URL}/tasks/${taskId}/variations/${variationOrder}/levels/${level}/topics`,
        { credentials: 'include' }
    );
    if (!res.ok) return null;
    return res.json();
}

export async function getProblemTopics(problemId: number): Promise<number[]> {
    const res = await fetch(`${API_BASE_URL}/api/problems/${problemId}/topics`, {
        credentials: 'include',
    });
    if (!res.ok) return [];
    const data = await res.json();
    return data.topic_ids ?? [];
}

export async function updateProblemTopics(problemId: number, topicIds: number[]): Promise<boolean> {
    const res = await fetch(`${API_BASE_URL}/api/problems/${problemId}/topics`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic_ids: topicIds }),
    });
    return res.ok;
}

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
    const res = await fetch(`${API_BASE_URL}/api/task-groups`, { credentials: 'include' });
    if (!res.ok) return [];
    const data = await res.json();
    return data.groups ?? [];
}

export async function createTaskGroup(title: string, type: string): Promise<boolean> {
    const res = await fetch(`${API_BASE_URL}/api/task-groups`, {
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
    const res = await fetch(`${API_BASE_URL}/api/task-groups/${groupId}`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
    });
    return res.ok;
}

export async function deleteTaskGroup(groupId: number): Promise<{ ok: boolean; error?: string }> {
    const res = await fetch(`${API_BASE_URL}/api/task-groups/${groupId}`, {
        method: 'DELETE',
        credentials: 'include',
    });
    return parseResult(res);
}

export async function moveTaskCard(taskId: string, groupId: number, position: number): Promise<boolean> {
    const res = await fetch(`${API_BASE_URL}/api/task-groups/tasks/${encodeURIComponent(taskId)}/move`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ group_id: groupId, position }),
    });
    return res.ok;
}

export async function renameTaskCard(taskId: string, title: string): Promise<boolean> {
    const res = await fetch(`${API_BASE_URL}/api/task-groups/tasks/${encodeURIComponent(taskId)}/title`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title }),
    });
    return res.ok;
}

export type TooltipSubjectType = 'group' | 'task' | 'variation' | 'topic';

export interface TooltipBlock {
    title: string;
    body: string;
    format?: 'markdown' | 'html';
}

export interface TooltipRecord {
    subject_type: TooltipSubjectType;
    subject_key: string;
    blocks: TooltipBlock[];
    is_hidden: boolean;
}

export async function fetchTooltips(): Promise<TooltipRecord[]> {
    const res = await fetch(`${API_BASE_URL}/api/tooltips`, {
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
    const res = await fetch(`${API_BASE_URL}/api/tooltips`, {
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
    const res = await fetch(`${API_BASE_URL}/api/tooltips/hidden`, {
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
    const res = await fetch(`${API_BASE_URL}/api/tooltips/delete`, {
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
    const res = await fetch(`${API_BASE_URL}/api/tooltips/image`, {
        method: 'POST',
        credentials: 'include',
        body: formData,
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.filename ?? null;
}
