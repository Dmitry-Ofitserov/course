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
    await open(page, '/');
    await page.getByRole('link', { name: /^Задание 1, вариация 1,/ }).hover();
}

test('the only variation of a task goes by the task and shows its tooltip until it gets one of its own', async ({ page }) => {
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
        await expect(page.getByText('1. Дороги', { exact: true })).toBeVisible();
        await expect(page.getByText('а) Длины дорог')).toHaveCount(0);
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

test('a tooltip wraps long code instead of scrolling, and a drawing fills its frame edge to edge', async ({ page }) => {
    await signIn(page, TEACHER);
    const drawing = '<div data-board-page style="position:relative;width:424px;height:212px;overflow:hidden;background:#fff" data-e2e="drawn"><p>Рисунок</p></div>';
    await api(page, 'PUT', '/api/tooltips', {
        subject_type: 'task',
        subject_key: '1',
        blocks: [
            { title: '', body: `<pre>${'value = value + 1; '.repeat(20)}</pre>`, format: 'html' },
            { title: 'Как решать', body: drawing, format: 'board', board: { v: 1, objects: [], stage: { x: 0, y: 0, w: 424, h: 212 }, free: true } },
        ],
    });
    await publishAll(page);
    try {
        await showVariationTooltip(page);
        const scroller = page.locator('.cm-scroller');
        await expect(scroller).toBeVisible();
        const code = await scroller.evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth, height: el.clientHeight }));
        expect(code.scroll).toBeLessThanOrEqual(code.client);
        expect(code.height).toBeGreaterThan(60);

        const shown = page.getByText('Рисунок').locator('xpath=ancestor::div[contains(@style, "width:") or contains(@style, "width: ")][1]');
        const frame = page.getByText('Как решать').locator('xpath=ancestor::div[contains(@class, "border-dashed")][1]');
        const box = (await shown.boundingBox())!;
        const outer = (await frame.boundingBox())!;
        expect(Math.abs(box.x - (outer.x + 2))).toBeLessThanOrEqual(1);
        expect(Math.abs(box.x + box.width - (outer.x + outer.width - 2))).toBeLessThanOrEqual(1);
        expect(Math.abs(box.y + box.height - (outer.y + outer.height - 2))).toBeLessThanOrEqual(1);
        expect(Math.abs(box.height / box.width - 212 / 424)).toBeLessThan(0.01);
    } finally {
        await api(page, 'POST', '/api/tooltips/delete', { subject_type: 'task', subject_key: '1' });
        await publishAll(page);
    }
});
