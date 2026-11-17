import { expect, test } from '@playwright/test';
import { BORIS, TEACHER, api, open, signIn } from './helpers';

const TITLE = 'Из школы №5';

test('a custom problem is marked out on the board, goes to homework, gets ticked and its box leads back to it', async ({ page }) => {
    await signIn(page, TEACHER);
    const { students } = await api(page, 'GET', '/users/students');
    const boris = students.find((s: { login: string }) => s.login === BORIS.login);
    const { id: lessonId } = await api(page, 'POST', '/api/lessons', { student_id: boris.id });
    const customOf = async () =>
        (await api(page, 'GET', `/api/lessons?student_id=${boris.id}`)).lessons.flatMap((l: { custom: unknown[] }) => l.custom);

    try {
        await open(page, '/');
        await page.getByTitle('Выбрать ученика').click();
        await page.getByRole('button', { name: BORIS.login, exact: true }).click();
        await page.locator('aside a[href="/board"]').click();
        await expect(page.locator('[data-board-online]')).toBeVisible();

        await page.getByRole('button', { name: 'Своя задача' }).click();
        const canvas = (await page.locator('canvas').first().boundingBox())!;
        await page.mouse.move(canvas.x + 300, canvas.y + 250);
        await page.mouse.down();
        await page.mouse.move(canvas.x + 500, canvas.y + 380, { steps: 4 });
        await page.mouse.move(canvas.x + 700, canvas.y + 500, { steps: 4 });
        await page.mouse.up();
        await page.getByPlaceholder('Название задачи').fill(TITLE);
        await page.getByRole('button', { name: 'Создать' }).click();

        const region = page.locator('[data-e2e="custom-region"]');
        await expect(region).toHaveCount(1);
        await expect(region).toContainText(TITLE);
        await expect(region).toContainText('урок');
        await expect.poll(async () => (await customOf()).map((c: { zone: string }) => c.zone)).toEqual(['lesson']);

        await region.getByRole('button', { name: 'В дз' }).click();
        await expect(region.getByRole('button', { name: 'В урок' })).toBeVisible();
        await region.getByTitle('Отметить решённой').click();
        await expect(region.getByTitle('Снять отметку о решении')).toBeVisible();
        await expect.poll(async () => (await customOf()).map((c: { zone: string; solved: boolean }) => [c.zone, c.solved]))
            .toEqual([['homework', true]]);
        const widthBefore = (await region.locator('div').first().boundingBox())!.width;

        await page.locator('aside a[href="/"]').first().click();
        const box = page.locator('a[href^="/board?lesson="]', { hasText: TITLE });
        await expect(box).toBeVisible();
        await box.click();
        await expect(page).toHaveURL(new RegExp(`/board\\?lesson=${lessonId}&region=\\d+`));
        await expect(page.locator('[data-board-online]')).toBeVisible();
        await expect.poll(async () => (await region.locator('div').first().boundingBox())!.width,
            'the board zooms onto the region').toBeGreaterThan(widthBefore * 1.3);

        await page.context().clearCookies();
        await signIn(page, BORIS);
        await open(page, page.url());
        await expect(region).toContainText(TITLE);
        await expect(region.getByRole('button')).toHaveCount(0);
        await expect(page.getByRole('button', { name: 'Своя задача' })).toHaveCount(0);
    } finally {
        await page.context().clearCookies();
        await signIn(page, TEACHER);
        await api(page, 'DELETE', `/api/lessons/${lessonId}`);
    }
});
