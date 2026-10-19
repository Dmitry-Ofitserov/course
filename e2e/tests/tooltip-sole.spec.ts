import { expect, test, type Page } from '@playwright/test';
import { ANYA, TEACHER, api, open, signIn } from './helpers';

const block = (body: string) => [{ title: '', body: `<p>${body}</p>`, format: 'html' }];

async function publishAll(page: Page) {
    const pending = await api(page, 'GET', '/api/staging/pending');
    const ids: number[] = (pending.groups ?? []).flatMap((group: { changes: { ids: number[] }[] }) =>
        group.changes.flatMap((change) => change.ids),
    );
    if (ids.length) await api(page, 'POST', '/api/staging/publish', { revision_ids: ids });
}

async function showVariationTooltip(page: Page) {
    await open(page, '/tasks/1');
    await page.getByText('а) Длины дорог', { exact: true }).hover();
}

test('the only variation of a task shows the task tooltip under its own title until it gets one of its own', async ({ page }) => {
    await signIn(page, TEACHER);
    const { students } = await api(page, 'GET', '/users/students');
    const anya = students.find((s: { login: string }) => s.login === ANYA.login);
    const progress = await api(page, 'GET', `/users/${anya.id}/progress`);
    const variationId = String(progress.userProgress.tasks['1'].variations['1'].id);
    await api(page, 'PUT', '/api/tooltips', { subject_type: 'task', subject_key: '1', blocks: block('Текст подсказки задания') });
    await publishAll(page);
    try {
        await page.context().clearCookies();
        await signIn(page, ANYA);
        await showVariationTooltip(page);
        await expect(page.getByText('Текст подсказки задания')).toBeVisible();
        await expect(page.getByText('Вариация', { exact: true })).toBeVisible();
        await expect(page.getByText('1 а) Длины дорог', { exact: true })).toBeVisible();
        await page.screenshot({ path: 'results/tooltip-sole.png' });

        await page.context().clearCookies();
        await signIn(page, TEACHER);
        await api(page, 'PUT', '/api/tooltips', { subject_type: 'variation', subject_key: variationId, blocks: block('Своя подсказка вариации') });
        await publishAll(page);
        await page.context().clearCookies();
        await signIn(page, ANYA);
        await showVariationTooltip(page);
        await expect(page.getByText('Своя подсказка вариации')).toBeVisible();
        await expect(page.getByText('Текст подсказки задания')).toHaveCount(0);
    } finally {
        await page.context().clearCookies();
        await signIn(page, TEACHER);
        await api(page, 'POST', '/api/tooltips/delete', { subject_type: 'task', subject_key: '1' });
        await api(page, 'POST', '/api/tooltips/delete', { subject_type: 'variation', subject_key: variationId }).catch(() => null);
        await publishAll(page);
    }
});
