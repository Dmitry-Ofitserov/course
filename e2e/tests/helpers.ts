import { expect, type Locator, type Page } from '@playwright/test';

export const TEACHER = { login: 'Учитель', password: 'teacher-e2e' };
export const ANYA = { login: 'Аня', password: 'student-e2e' };
export const BORIS = { login: 'Борис', password: 'student-e2e' };
export const VERA = { login: 'Вера', password: 'student-e2e' };
export const ANSWER = '7';

export async function signIn(page: Page, user: { login: string; password: string }) {
    const response = await page.request.post('/backend/auth/login', {
        form: { username: user.login, password: user.password },
    });
    expect(response.status()).toBe(204);
}

export async function open(page: Page, path: string) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
}

export function dateDependent(page: Page): Locator[] {
    return [page.locator('aside .mt-auto'), page.locator('[data-e2e="lessons-panel"]')];
}

export async function api(page: Page, method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, data?: unknown) {
    const response = await page.request.fetch(`/backend${path}`, {
        method,
        data,
        headers: { Origin: 'http://site' },
    });
    expect(response.status(), `${method} ${path}`).toBeLessThan(300);
    const text = await response.text();
    return text ? JSON.parse(text) : null;
}

export async function discardAllDrafts(page: Page) {
    const pending = await api(page, 'GET', '/api/staging/pending');
    const ids: number[] = (pending.groups ?? []).flatMap((group: { changes: { ids: number[] }[] }) =>
        group.changes.flatMap((change) => change.ids),
    );
    if (ids.length) await api(page, 'POST', '/api/staging/discard', { revision_ids: ids });
}
