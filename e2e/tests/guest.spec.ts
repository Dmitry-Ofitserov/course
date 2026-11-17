import { expect, test, type Page } from '@playwright/test';
import { TEACHER, api, open, signIn } from './helpers';

const MOCK_CODE_LINE = 'Это пробный аккаунт: здесь будет эталонное решение.';

async function freeProblem(page: Page): Promise<string> {
    const progress = await api(page, 'GET', '/users/me/progress');
    for (const task of ['1', '2']) {
        const variation = progress.userProgress.tasks[task].variations['1'];
        for (const level of [1, 2, 3]) {
            const group = variation.levels[`lvl${level}`];
            const items = [...group.problems, ...group.controls];
            for (const [index, problem] of items.entries()) {
                if (problem.solvedAttempt > 0 || problem.progress > 1) continue;
                const path = `/tasks/${task}/variations/1/levels/${level}?problem=${index + 1}`;
                await open(page, path);
                if (await page.getByRole('button', { name: 'Отправить ответ' }).count()) return path;
            }
        }
    }
    throw new Error('у гостя не нашлось открытой нерешённой задачи');
}

test('a visitor tries the site as a guest: any answer counts and only sample solutions are shown', async ({ page }) => {
    await open(page, '/login');
    await page.getByRole('button', { name: 'Попробовать без регистрации' }).click();
    await page.waitForURL((url) => url.pathname === '/');
    await expect(page.locator('[data-e2e="guest-banner"]')).toBeVisible();

    await freeProblem(page);
    await page.getByPlaceholder('Введите ответ').fill('12345');
    await page.getByRole('button', { name: 'Отправить ответ' }).click();
    await expect(page.getByRole('button', { name: 'Правильно' })).toBeVisible();
    await expect(page.locator('[data-e2e="answer-panel"]').getByText('12345').first()).toBeVisible();
    await page.locator('[data-e2e="problem-content"]').getByRole('button', { name: 'Решение кодом' }).click();
    await expect(page.getByText(MOCK_CODE_LINE).first()).toBeVisible();
    await page.screenshot({ path: 'results/guest-solve.png' });

    await open(page, '/account');
    await expect(page.getByText('Это вымышленные ученики')).toBeVisible();
    await expect(page.getByText('Алина')).toBeVisible();
    await page.screenshot({ path: 'results/guest-account.png' });

    await page.getByRole('button', { name: 'Выйти из пробного аккаунта' }).click();
    await page.waitForURL((url) => url.pathname === '/login');

    await signIn(page, TEACHER);
    await open(page, '/stats');
    const guests = page.getByRole('row', { name: /Гости/ });
    await expect(guests).toBeVisible();
    await guests.getByRole('button', { name: 'Гости' }).click();
    await expect(page.getByText('Последние гости')).toBeVisible();
    await page.screenshot({ path: 'results/stats.png', fullPage: true });
});

test('the tutor edits the sample solutions on the drafts page and a guest gets them', async ({ page }) => {
    await signIn(page, TEACHER);
    const before = await api(page, 'GET', '/api/guest/solutions');
    try {
        await open(page, '/staging');
        await page.getByRole('button', { name: 'Пробный аккаунт' }).click();
        await expect(page.getByRole('heading', { name: 'Решения для пробного аккаунта' })).toBeVisible();
        const editor = page.locator('[data-e2e="guest-code"] .cm-content').first();
        await editor.click();
        await page.keyboard.press('Control+A');
        await page.keyboard.type("print('пример от репетитора')");
        await page.locator('[data-e2e="guest-spreadsheets"] input[type="file"]').setInputFiles({
            name: 'пример-таблица.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from('xlsx'),
        });
        await expect(page.locator('[data-e2e="guest-spreadsheets"]').getByText('пример-таблица.xlsx')).toBeVisible();
        await page.getByRole('button', { name: 'Сохранить' }).click();
        await expect(page.getByText('Сохранено')).toBeVisible();
        await page.screenshot({ path: 'results/guest-solutions-tab.png', fullPage: true });

        await page.context().clearCookies();
        await open(page, '/login');
        await page.getByRole('button', { name: 'Попробовать без регистрации' }).click();
        await page.waitForURL((url) => url.pathname === '/');
        await freeProblem(page);
        await page.getByPlaceholder('Введите ответ').fill('1');
        await page.getByRole('button', { name: 'Отправить ответ' }).click();
        await page.locator('[data-e2e="problem-content"]').getByRole('button', { name: 'Решение кодом' }).click();
        await expect(page.getByText('пример от репетитора').first()).toBeVisible();
        await page.locator('[data-e2e="problem-content"]').getByRole('button', { name: 'Решение в электронных таблицах' }).click();
        const sheet = page.getByRole('link', { name: /пример-таблица\.xlsx/ });
        await expect(sheet).toHaveAttribute('href', /\/uploads\/guest-solutions\//);
        expect((await page.request.get(await sheet.getAttribute('href') as string)).status()).toBe(200);
        await page.getByRole('button', { name: 'Выйти из пробного аккаунта' }).click();
        await page.waitForURL((url) => url.pathname === '/login');
    } finally {
        await page.context().clearCookies();
        await signIn(page, TEACHER);
        await api(page, 'PUT', '/api/guest/solutions', before);
    }
});
