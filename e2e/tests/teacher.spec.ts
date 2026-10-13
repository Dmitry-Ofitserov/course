import { expect, test, type Page } from '@playwright/test';
import { ANYA, TEACHER, api, discardAllDrafts, open, signIn } from './helpers';

test.beforeEach(async ({ page }) => {
    await signIn(page, TEACHER);
});

test.afterEach(async ({ page }) => {
    await discardAllDrafts(page);
});

const SEEDED_SOLUTIONS = { code: ['print(2 ** 3 - 1)'], analytical: [], spreadsheet: [] };

async function attemptId(page: Page, problem: number): Promise<number> {
    const { problems } = await api(page, 'POST', '/api/problems/batch', { task: 1, variation: 1, level: 1 });
    return (Object.values(problems) as { id: number }[][])[problem - 1][0].id;
}

async function storedCode(page: Page, problem: number): Promise<string[]> {
    const { problems } = await api(page, 'POST', '/api/problems/batch', { task: 1, variation: 1, level: 1 });
    return (Object.values(problems) as { content: { correctSolutions: { code: { content: string[] } } } }[][])[problem - 1][0]
        .content.correctSolutions.code.content;
}

async function restoreSolutions(page: Page, problem: number) {
    await api(page, 'PUT', `/api/problems/variations/${await attemptId(page, problem)}/solutions`, SEEDED_SOLUTIONS);
}

const panel = (page: Page) => page.locator('[data-e2e="problem-content"]');
const codeEditor = (page: Page) => panel(page).locator('.cm-content');

test('saving a problem without changes sends nothing and creates no draft', async ({ page }) => {
    await open(page, '/tasks/1/variations/1/levels/1?problem=1');
    const saves: string[] = [];
    page.on('request', (request) => {
        if (request.method() === 'PUT') saves.push(request.url());
    });
    await panel(page).getByRole('button', { name: 'Условие', exact: true }).click();
    await panel(page).getByRole('button', { name: 'Сохранить', exact: true }).click();
    await expect(panel(page).getByRole('button', { name: 'Условие', exact: true })).toBeVisible();
    await panel(page).getByRole('button', { name: 'Решение кодом', exact: true }).click();
    await expect(panel(page).getByRole('button', { name: 'Сохранено' })).toBeDisabled();
    expect(saves).toEqual([]);
    expect((await api(page, 'GET', '/api/staging/pending')).count).toBe(0);
});

test('every solution tab is there for the tutor, and there is no solutions mode any more', async ({ page }) => {
    await open(page, '/tasks/1/variations/1/levels/1?problem=1');
    for (const name of ['Описание', 'Решение кодом', 'Аналитическое решение', 'Решение в электронных таблицах']) {
        await expect(panel(page).getByRole('button', { name, exact: true })).toBeVisible();
    }
    await expect(panel(page).getByRole('button', { name: 'Решения', exact: true })).toHaveCount(0);
    await expect(panel(page).getByRole('button', { name: 'Аналитическое решение', exact: true })).toHaveAttribute('title', /не видно ученикам/);
});

test('a code solution is edited in place, saved live with the button and can be reverted', async ({ page }) => {
    await open(page, '/tasks/1/variations/1/levels/1?problem=2');
    try {
        await panel(page).getByRole('button', { name: 'Решение кодом', exact: true }).click();
        await expect(codeEditor(page)).toContainText('print(2 ** 3 - 1)');
        await codeEditor(page).click();
        await page.keyboard.press('Control+End');
        await page.keyboard.type('\npri');
        await expect(page.locator('.cm-tooltip-autocomplete')).toHaveCount(0);
        await page.keyboard.type('nt("правка")');
        await page.waitForTimeout(11_000);
        expect(await storedCode(page, 2)).toEqual(SEEDED_SOLUTIONS.code);

        await panel(page).getByRole('button', { name: 'Вернуть' }).click();
        await expect(codeEditor(page)).not.toContainText('правка');
        await expect(panel(page).getByRole('button', { name: 'Сохранено' })).toBeDisabled();

        await codeEditor(page).click();
        await page.keyboard.press('Control+End');
        await page.keyboard.type('\nprint("правка")');
        await panel(page).getByRole('button', { name: 'Сохранить', exact: true }).click();
        await expect(panel(page).getByRole('button', { name: 'Сохранено' })).toBeDisabled();
        expect((await api(page, 'GET', '/api/staging/pending')).count).toBe(0);
        await page.reload();
        await panel(page).getByRole('button', { name: 'Решение кодом', exact: true }).click();
        await expect(codeEditor(page)).toContainText('print("правка")');
    } finally {
        await restoreSolutions(page, 2);
    }
});

test('a new code tab and a new spreadsheet stay hidden from students until the tutor fills or shows them', async ({ page }) => {
    await open(page, '/tasks/1/variations/1/levels/1?problem=2');
    try {
        await panel(page).getByRole('button', { name: 'Добавить решение кодом' }).click();
        const second = panel(page).getByRole('button', { name: 'Решение кодом 2', exact: true });
        await expect(second).toHaveAttribute('title', /не видно ученикам/);
        await codeEditor(page).click();
        await page.keyboard.type('print(7)');
        await panel(page).getByRole('button', { name: 'Сохранить', exact: true }).click();
        await expect(second).not.toHaveAttribute('title', /не видно ученикам/);
        page.once('dialog', (dialog) => dialog.accept());
        await panel(page).getByRole('button', { name: 'Удалить решение кодом' }).click();
        await expect(second).toHaveCount(0);

        await panel(page).getByRole('button', { name: 'Решение в электронных таблицах', exact: true }).click();
        await panel(page).locator('input[type="file"]').setInputFiles({
            name: 'разбор.csv', mimeType: 'text/csv', buffer: Buffer.from('a;b\n1;2\n'),
        });
        const tile = panel(page).getByTitle('разбор.csv — скрыт от учеников');
        await expect(tile).toBeVisible();
        const tab = panel(page).getByRole('button', { name: 'Решение в электронных таблицах', exact: true });
        await expect(tab).toHaveAttribute('title', /не видно ученикам/);
        await tile.hover();
        await tile.getByRole('button', { name: 'Показать ученикам' }).click();
        await expect(panel(page).getByTitle('разбор.csv', { exact: true })).toBeVisible();
        await expect(tab).not.toHaveAttribute('title', /не видно ученикам/);
    } finally {
        await restoreSolutions(page, 2);
    }
});

test('coming back to the tab after a while keeps the condition editor and its edits', async ({ page }) => {
    await page.clock.install();
    await open(page, '/tasks/1/variations/1/levels/1?problem=1');
    await panel(page).getByRole('button', { name: 'Условие', exact: true }).click();
    const editor = panel(page).locator('[contenteditable="true"]').first();
    await editor.click();
    await page.keyboard.press('End');
    await page.keyboard.type(' (не потерять)');
    const refetch = page.waitForResponse((response) => response.url().includes('/api/problems/batch'));
    const visibility = (state: string) => page.evaluate((value) => {
        Object.defineProperty(document, 'visibilityState', { value, configurable: true });
        document.dispatchEvent(new Event('visibilitychange'));
    }, state);
    await visibility('hidden');
    await page.clock.fastForward(60_000);
    await visibility('visible');
    await refetch;
    await page.waitForLoadState('networkidle');
    await expect(editor).toContainText('(не потерять)');
    await expect(panel(page).getByRole('button', { name: 'Отмена' })).toBeVisible();
    await panel(page).getByRole('button', { name: 'Отмена' }).click();
});

test('leaving a problem with unsaved condition edits asks first', async ({ page }) => {
    await open(page, '/tasks/1/variations/1/levels/1?problem=1');
    const toSecond = page.locator('a[href$="?problem=2"]').first();
    const dialogs: string[] = [];
    page.on('dialog', (dialog) => dialogs.push(dialog.message()));

    await panel(page).getByRole('button', { name: 'Условие', exact: true }).click();
    const editor = panel(page).locator('[contenteditable="true"]').first();
    await editor.click();
    await page.keyboard.press('End');
    await page.keyboard.type(' (черновик)');

    page.once('dialog', (dialog) => dialog.dismiss());
    await toSecond.click();
    await expect(editor).toContainText('(черновик)');
    expect(page.url()).toContain('problem=1');

    page.once('dialog', (dialog) => dialog.accept());
    await toSecond.click();
    await page.waitForURL(/problem=2/);
    await expect(panel(page).getByRole('button', { name: 'Условие', exact: true })).toBeVisible();
    expect(dialogs).toEqual(['Есть несохранённые изменения. Уйти и потерять их?', 'Есть несохранённые изменения. Уйти и потерять их?']);

    await panel(page).getByRole('button', { name: 'Условие', exact: true }).click();
    await page.locator('a[href$="?problem=1"]').first().click();
    await page.waitForURL(/problem=1/);
    expect(dialogs).toHaveLength(2);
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

test('a backup downloads as a file through the browser itself, not a page fetch', async ({ page }) => {
    const created = await api(page, 'POST', '/api/backups', {});
    try {
        await open(page, '/staging?tab=backups');
        const fetched: string[] = [];
        page.on('request', (request) => {
            if (request.url().includes('/download') && request.resourceType() === 'fetch') fetched.push(request.url());
        });
        const download = page.waitForEvent('download');
        await page.getByRole('button', { name: 'Скачать файлом' }).first().click();
        const file = await download;
        expect(file.suggestedFilename()).toMatch(/^backup-.+\.tar\.gz$/);
        const path = await file.path();
        const { statSync } = await import('node:fs');
        expect(statSync(path!).size).toBeGreaterThan(1000);
        expect(fetched).toEqual([]);
    } finally {
        await api(page, 'DELETE', `/api/backups/${created.id}`);
    }
});

test('a variation is renamed in place on the task page, as a draft', async ({ page }) => {
    await open(page, '/tasks/1');
    await page.getByRole('button', { name: 'Переименовать вариацию' }).first().click();
    const field = page.getByLabel('Название вариации');
    await expect(field).toHaveValue('Длины дорог');
    expect((await field.boundingBox())!.width).toBeGreaterThan(400);
    await field.fill('Длины дорог (правка)');
    await field.press('Escape');
    await expect(page.getByText('а) Длины дорог', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Переименовать вариацию' }).first().click();
    await field.fill('Длины дорог (правка)');
    await field.press('Enter');
    await expect(page.getByText('а) Длины дорог (правка)')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Черновик' })).toBeVisible();
    expect((await api(page, 'GET', '/api/staging/pending')).count).toBe(1);
});

test('a problem bar too long for the page scrolls inside its own strip and moves nothing', async ({ page }) => {
    const layout = async () => page.evaluate(() => {
        const strip = document.querySelector('[data-e2e="problem-strip"]')!;
        const aside = document.querySelector('aside.common-container')!;
        return {
            stripRight: strip.getBoundingClientRect().right,
            panelLeft: aside.getBoundingClientRect().left,
            contentTop: document.querySelector('[data-e2e="problem-content"]')!.getBoundingClientRect().top,
            overflows: strip.scrollWidth > strip.clientWidth,
        };
    });
    await open(page, '/tasks/1/variations/1/levels/1?problem=1');
    const wide = await layout();
    expect(wide.overflows).toBe(false);

    await page.setViewportSize({ width: 760, height: 720 });
    await page.waitForTimeout(300);
    const narrow = await layout();
    expect(narrow.overflows).toBe(true);
    expect(narrow.stripRight).toBeLessThanOrEqual(narrow.panelLeft);
    expect(narrow.contentTop).toBe(wide.contentTop);

    await page.locator('[data-e2e="problem-strip"]').evaluate((strip) => { strip.scrollLeft = strip.scrollWidth; });
    await expect.poll(() => page.locator('[data-e2e="problem-strip"]').evaluate((strip) => strip.scrollLeft)).toBeGreaterThan(0);
    await expect(page.locator('[data-e2e="problem-strip"] svg').first()).toBeVisible();
});

test('the style buttons light up while their style is on, and a second click turns it off', async ({ page }) => {
    await open(page, '/tasks/1/variations/1/levels/1?problem=2');
    await panel(page).getByRole('button', { name: 'Условие', exact: true }).click();
    const editor = panel(page).locator('[contenteditable="true"]').first();
    const power = panel(page).getByRole('button', { name: 'Надстрочный (степень)' });
    const bold = panel(page).getByRole('button', { name: 'Полужирный' });
    await editor.click();
    await page.keyboard.press('Control+End');
    await page.keyboard.type(' 6');
    await expect(power).toHaveAttribute('aria-pressed', 'false');

    await power.click();
    await expect(power).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.type('200');
    await power.click();
    await expect(power).toHaveAttribute('aria-pressed', 'false');
    await page.keyboard.type(' и ');

    await bold.click();
    await expect(bold).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.type('жирно');
    await bold.click();
    await page.keyboard.type(' тонко');
    await expect(bold).toHaveAttribute('aria-pressed', 'false');

    await page.keyboard.press('Home');
    await page.keyboard.press('End');
    const html = await editor.innerHTML();
    expect(html).toContain('6<sup>200</sup>');
    expect(html).toMatch(/<b>жирно<\/b>(&nbsp;| )тонко/);

    await editor.locator('sup').click();
    await expect(power).toHaveAttribute('aria-pressed', 'true');
    await panel(page).getByRole('button', { name: 'Отмена' }).click();
});
