import { expect, test } from '@playwright/test';
import { ANYA, TEACHER, api, discardAllDrafts, open, signIn } from './helpers';

test.beforeEach(async ({ page }) => {
    await signIn(page, TEACHER);
});

test.afterEach(async ({ page }) => {
    await discardAllDrafts(page);
});

test('saving a problem without changes sends nothing and creates no draft', async ({ page }) => {
    await open(page, '/tasks/1/variations/1/levels/1?problem=1');
    const saves: string[] = [];
    page.on('request', (request) => {
        if (request.method() === 'PUT' && request.url().includes('/content')) saves.push(request.url());
    });
    await page.getByRole('button', { name: 'Условие', exact: true }).click();
    await page.getByRole('button', { name: 'Сохранить', exact: true }).click();
    await page.getByRole('button', { name: 'Решения', exact: true }).click();
    await page.getByRole('button', { name: 'Сохранить', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Условие', exact: true })).toBeVisible();
    expect(saves).toEqual([]);
    expect((await api(page, 'GET', '/api/staging/pending')).count).toBe(0);
});

test('the condition and the solutions are edited separately', async ({ page }) => {
    await open(page, '/tasks/1/variations/1/levels/1?problem=1');
    await page.getByRole('button', { name: 'Решения', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Решение — код' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Ответ', exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Отмена' }).click();
    await page.getByRole('button', { name: 'Условие', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Ответ', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Решение — код' })).toHaveCount(0);
});

test('an edit is staged and switches the teacher to draft view', async ({ page }) => {
    await open(page, '/tasks/1/variations/1/levels/1?problem=1');
    await expect(page.getByRole('button', { name: 'Как ученик' })).toBeVisible();
    await page.getByRole('button', { name: 'Условие', exact: true }).click();
    const editor = page.locator('[contenteditable="true"]').first();
    await editor.click();
    await page.keyboard.press('End');
    await page.keyboard.type(' (правка)');
    await page.getByRole('button', { name: 'Сохранить', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Черновик' })).toBeVisible();
    await expect(page.getByText('(правка)')).toBeVisible();
    expect((await api(page, 'GET', '/api/staging/pending')).count).toBe(1);
});

test('the topics menu looks right', async ({ page }) => {
    await open(page, '/tasks/1/variations/1/levels/1?problem=1');
    await page.getByRole('button', { name: /Темы/ }).click();
    const menu = page.locator('div.w-\\[560px\\]');
    await expect(menu.getByText('Графы')).toBeVisible();
    await expect(menu).toHaveScreenshot('topics-menu.png');
});

test('a failed night update shows a red mark beside the draft count, with the reason on hover', async ({ page }) => {
    await open(page, '/');
    await expect(page.getByTitle('Изменения, ожидающие публикации')).toBeVisible();
    await expect(page.locator('[data-e2e="deploy-alert"]')).toHaveCount(0);

    await page.route('**/api/deploy/status', (route) =>
        route.fulfill({
            json: {
                status: {
                    state: 'rolled_back',
                    at: '2026-10-07T05:06:00+03:00',
                    release: 'c6820cf',
                    subject: 'Новые слайды к заданию 1',
                    step: 'Проверка сайта',
                    message: 'Новая версия не запустилась, поэтому вернули прежнюю, и сайт работает.',
                    tail: 'backend-1  | Обновление базы остановлено',
                    log: 'deploy/state/logs/20261007-050000.log',
                },
            },
        }),
    );
    await page.reload();
    const mark = page.locator('[data-e2e="deploy-alert"]');
    await expect(mark).toBeVisible();
    const box = (await mark.locator('..').boundingBox())!;
    await expect(page).toHaveScreenshot('deploy-alert-mark.png', {
        clip: { x: box.x - 12, y: box.y - 10, width: box.width + 24, height: box.height + 20 },
    });
    await mark.hover();
    const card = page.getByText('Обновление отменено, работает прежняя версия').locator('..');
    await expect(card).toContainText('Новая версия не запустилась');
    await expect(card).toContainText('7 октября');
    await expect(card).toHaveScreenshot('deploy-alert-card.png');
});

test('the draft toggle and the draft count live in the sidebar, the toggle as an icon only', async ({ page }) => {
    await open(page, '/');
    const controls = page.locator('aside [data-e2e="staging-controls"]');
    await expect(controls).toBeVisible();
    const toggle = controls.getByRole('button', { name: 'Как ученик' });
    await expect(toggle).toHaveText('');
    await expect(controls.getByRole('link', { name: 'Изменения, ожидающие публикации' })).toHaveText('0');
    await expect(page.locator('header [data-e2e="staging-controls"]')).toHaveCount(0);
    await toggle.click();
    await expect(controls.getByRole('button', { name: 'Черновик' })).toHaveAttribute('aria-pressed', 'true');
    await controls.getByRole('button', { name: 'Черновик' }).click();
});

test('a teacher shifts the week from the lesson-number row', async ({ page }) => {
    await open(page, '/');
    await page.getByTitle('Все уроки').click();
    const column = page.locator('[data-e2e="lesson-column"]').first();
    await expect(column.locator('[data-e2e="lesson-number"]')).toHaveText('урок 1');
    await expect(column.getByRole('button', { name: 'Отнести к предыдущей неделе' })).toBeVisible();
    await expect(column.getByRole('button', { name: 'Отнести к следующей неделе' })).toBeVisible();
});

test('the sidebar forecasts what the next lesson homework would bring, for the teacher only', async ({ page }) => {
    await open(page, '/');
    const box = page.locator('aside [data-e2e="next-homework"]');
    await expect(box).toContainText('след. дз');
    await expect(box).toContainText(/^след\. дз\d+\+[\d.]+(\/[\d.]+|без цели)$/);
    await box.hover();
    await expect(page.getByText(/^К следующему уроку \d+ задач/)).toBeVisible();
    await expect(page.getByText(/^Если решить все: \+/)).toBeVisible();

    await page.context().clearCookies();
    await signIn(page, ANYA);
    await open(page, '/');
    await expect(page.locator('aside')).toBeVisible();
    await expect(page.locator('[data-e2e="next-homework"]')).toHaveCount(0);
    await page.context().clearCookies();
    await signIn(page, TEACHER);
});
