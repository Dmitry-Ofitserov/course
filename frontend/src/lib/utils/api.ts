const API_BASE_URL =
    process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8000';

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
): Promise<boolean> {
    const res = await fetch(`${API_BASE_URL}/api/problems/${problemId}/code`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ attempt_position: attemptPosition, code }),
    });
    return res.ok;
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
): Promise<{ ok: boolean; files?: string[]; error?: string }> {
    const form = new FormData();
    form.append('solution_type', params.solutionType);
    form.append('attempt_position', String(params.attemptPosition));
    form.append('task', String(params.task));
    form.append('variation', String(params.variation));
    form.append('level', String(params.level));
    form.append('position', String(params.position));
    form.append('file', file);
    const res = await fetch(`${API_BASE_URL}/api/problems/${problemId}/files`, {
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
): Promise<string[] | null> {
    const res = await fetch(`${API_BASE_URL}/api/problems/${problemId}/files`, {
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
    session_uploads?: { analytical: string[]; spreadsheet: string[] };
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
    files: { analytical: string[]; spreadsheet: string[] },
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

export async function setNodeHidden(nodeId: number, isHidden: boolean): Promise<boolean> {
    const res = await fetch(`${API_BASE_URL}/tasks/nodes/${nodeId}/hidden`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_hidden: isHidden }),
    });
    return res.ok;
}

export async function createVariation(taskId: number, title?: string): Promise<boolean> {
    const res = await fetch(`${API_BASE_URL}/tasks/${taskId}/variations`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: title ?? null }),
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

export async function fetchTestSolve(testId: number): Promise<TestSolveData | null> {
    const res = await fetch(`${API_BASE_URL}/api/tests/${testId}/solve`, { credentials: 'include' });
    if (!res.ok) return null;
    return res.json();
}

export async function submitTest(testId: number): Promise<boolean> {
    const res = await fetch(`${API_BASE_URL}/api/tests/${testId}/submit`, {
        method: 'POST',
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
}

export interface Lesson {
    id: number;
    student_id: number;
    title: string;
    grade: string | null;
    position: number;
    tasks: LessonTask[];
    tests: LessonTest[];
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
    patch: { title?: string; grade?: string },
): Promise<boolean> {
    const res = await fetch(`${API_BASE_URL}/api/lessons/${lessonId}`, {
        method: 'PUT', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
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

export async function fetchTestResults(testId: number): Promise<TestResults | null> {
    const res = await fetch(`${API_BASE_URL}/api/tests/${testId}/results`, { credentials: 'include' });
    if (!res.ok) return null;
    return res.json();
}

export async function saveTestAnswer(testId: number, taskNumber: number, answer: string[]): Promise<boolean> {
    const res = await fetch(`${API_BASE_URL}/api/tests/${testId}/tasks/${taskNumber}/answer`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answer }),
    });
    return res.ok;
}

export async function saveTestSolutionCode(testId: number, taskNumber: number, code: string): Promise<boolean> {
    const res = await fetch(`${API_BASE_URL}/api/tests/${testId}/tasks/${taskNumber}/solution/code`, {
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
): Promise<{ ok: boolean; files?: string[]; error?: string }> {
    const form = new FormData();
    form.append('solution_type', solutionType);
    form.append('file', file);
    const res = await fetch(`${API_BASE_URL}/api/tests/${testId}/tasks/${taskNumber}/solution/files`, {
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
): Promise<string[] | null> {
    const res = await fetch(`${API_BASE_URL}/api/tests/${testId}/tasks/${taskNumber}/solution/files`, {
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
