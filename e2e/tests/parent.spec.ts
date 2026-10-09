import { expect, test, type Locator, type Page } from '@playwright/test';
import { ANYA, TEACHER, api, open, signIn } from './helpers';

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

async function studentId(page: Page, login: string): Promise<number> {
    const { students } = await api(page, 'GET', '/users/students');
    return students.find((s: { login: string }) => s.login === login).id;
}

async function linkOf(page: Page, id: number): Promise<string> {
    return (await api(page, 'GET', `/api/parent-link?student_id=${id}`)).token;
}

async function plainText(locator: Locator): Promise<string> {
    return locator.evaluate((el) => el.textContent!.replaceAll('\u00AD', ''));
}

async function openAsGuest(page: Page, token: string) {
    await page.context().clearCookies();
    await open(page, `/p/${token}`);
}

test('a student copies the link from the account page and a guest opens it', async ({ page }) => {
    await signIn(page, ANYA);
    await open(page, '/account');
    const url = await page.locator('[data-e2e="parent-link"] input').inputValue();
    expect(url).toMatch(/\/p\/[A-Za-z0-9]{8}$/);
    await expect(page.locator('[data-e2e="parent-link"] button[title^="Выдать новую"]')).toHaveCount(0);

    await page.context().clearCookies();
    await open(page, new URL(url).pathname);
    await expect(page).toHaveURL(/\/p\//);
    await expect(page.getByRole('heading', { name: 'Аня' })).toBeVisible();
    const rows = page.locator('[data-e2e="parent-lesson"]');
    await expect(rows).toHaveCount(2);
    await expect(rows.first()).toContainText('без даты');
    await expect(rows.first()).toContainText('следующий урок');
    await expect(rows.nth(1)).toContainText(/Неделя \d+ \/ \d+/);
    const row = rows.first();
    await expect(row).toContainText('2/2');
    const fill = await row.locator('[data-e2e="goal-progress-bar"] .progress-fill').evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(fill).toMatch(/^rgb\(\d+, \d+, \d+\)$/);
    expect(fill).not.toBe('rgb(245, 191, 3)');
    await expect(row.locator('[data-e2e="goal-progress-bar"] .progress-shine')).toHaveCount(1);
    for (const width of [390, 360]) {
        await page.setViewportSize({ width, height: 800 });
        const clipped = await row.locator('[data-e2e="parent-lesson-stats"] > div').evaluateAll((boxes) =>
            boxes.filter((box) => [...box.children].some((child) => child.scrollWidth > box.clientWidth)).length,
        );
        expect(clipped, `ширина ${width}`).toBe(0);
    }
    await expect(page.locator('aside')).toHaveCount(0);
    await expect(page.locator('a[href]')).toHaveCount(0);
});

test('the tabs show tasks stacked, tests and the rating, with the total bar always visible', async ({ page }) => {
    await signIn(page, TEACHER);
    const token = await linkOf(page, await studentId(page, 'Аня'));
    await openAsGuest(page, token);

    await page.getByRole('button', { name: 'Задания' }).click();
    const groups = page.locator('[data-e2e="parent-group"]');
    expect(await groups.count()).toBeGreaterThan(1);
    const boxes = await groups.evaluateAll((nodes) => nodes.map((n) => n.getBoundingClientRect().toJSON()));
    for (let i = 1; i < boxes.length; i++) expect(boxes[i].top).toBeGreaterThanOrEqual(boxes[i - 1].bottom);
    for (const box of boxes) {
        expect(box.left).toBeGreaterThanOrEqual(0);
        expect(box.right).toBeLessThanOrEqual(390);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await expect(page.locator('a[href]')).toHaveCount(0);
    await expect(page.locator('[data-e2e="parent-total"]')).toBeInViewport();
    await expect(page.locator('[data-e2e="parent-goal"]')).toContainText(/Цель: [\d.]+ балл/);
    await expect(page.locator('[data-e2e="parent-goal"]')).toContainText(/ещё \d+ недел/);
    await expect(page.locator('[data-e2e="parent-goal-mark"]')).toHaveCount(1);
    await expect(page).toHaveScreenshot('parent-tasks.png');

    await page.getByRole('button', { name: 'Пробники' }).click();
    await expect(page.getByText('Пробников пока не было')).toBeVisible();

    await page.getByRole('button', { name: 'Рейтинг' }).click();
    const ranks = page.locator('[data-e2e="parent-rank"]');
    await expect(ranks).toHaveCount(3);
    const rank = (name: string) => ranks.filter({ has: page.getByText(name, { exact: true }) });
    await expect(rank('Аня')).toHaveClass(/bg-green-50/);
    await expect(rank('Аня')).toContainText('занимается с');
    await expect(rank('Борис')).toContainText('занятий ещё не было');
});

test('a lesson opens as one read-only card with its full description', async ({ page }) => {
    await signIn(page, TEACHER);
    const boris = await studentId(page, 'Борис');
    const description = 'Разобрали графы и перебор путей, научились строить таблицу смежности по рисунку. Дома — задачи 1.а, к следующему уроку повторить таблицы истинности, решить две задачи на дороги и пройти пробник до пятницы.';
    const lesson = (await api(page, 'POST', '/api/lessons', { student_id: boris })).id;
    try {
        await api(page, 'PUT', `/api/lessons/${lesson}`, { description, grade: '5', grade_lesson: '4+' });
        const token = await linkOf(page, boris);
        await openAsGuest(page, token);

        const row = page.locator('[data-e2e="parent-lesson"]');
        await expect(row).toHaveCount(1);
        await expect(row).toContainText('4+');
        const shown = row.locator('[data-e2e="parent-lesson-description"]');
        expect(await shown.evaluate((el) => el.textContent!.replaceAll('\u00AD', ''))).toBe(description);
        expect(await shown.textContent()).toContain('\u00AD');
        await expect(row.locator('[data-e2e="parent-lesson-more"]')).toBeVisible();
        await expect(row.locator('[data-e2e="parent-lesson-description"]')).toHaveCSS('text-align', 'justify');
        await row.click();
        const sheet = page.locator('[data-e2e="parent-lesson-sheet"]');
        await expect(sheet).toBeVisible();
        expect(await sheet.evaluate((el) => el.textContent!.replaceAll('\u00AD', ''))).toContain(description);
        await expect(sheet.locator('[data-e2e="lesson-number"]')).toHaveText('урок 1');
        await expect(sheet.getByText('ещё')).toHaveCount(0);
        await expect(sheet.locator('a[href], input, textarea')).toHaveCount(0);
        await expect(sheet.getByRole('button', { name: 'Изменить оценку' })).toHaveCount(0);
        await sheet.getByRole('button', { name: 'Закрыть' }).click();
        await expect(sheet).toHaveCount(0);
    } finally {
        await page.context().clearCookies();
        await signIn(page, TEACHER);
        await api(page, 'DELETE', `/api/lessons/${lesson}`);
    }
});

test('a new link from the teacher kills the old one', async ({ page }) => {
    await signIn(page, TEACHER);
    const boris = await studentId(page, 'Борис');
    const old = await linkOf(page, boris);
    const fresh = (await api(page, 'POST', `/api/parent-link/reset?student_id=${boris}`)).token;
    expect(fresh).not.toBe(old);
    await openAsGuest(page, old);
    await expect(page.getByText('Ссылка не найдена')).toBeVisible();
    await open(page, `/p/${fresh}`);
    await expect(page.getByRole('heading', { name: 'Борис' })).toBeVisible();
    await expect(page.locator('[data-e2e="parent-goal"]')).toHaveCount(0);
});

test('only the last eight lessons are listed until the parent asks for more', async ({ page }) => {
    await signIn(page, TEACHER);
    const boris = await studentId(page, 'Борис');
    const lessons: number[] = [];
    try {
        for (let i = 0; i < 9; i++) {
            const id = (await api(page, 'POST', '/api/lessons', { student_id: boris })).id;
            await api(page, 'PUT', `/api/lessons/${id}`, { description: `Урок номер ${i + 1}` });
            lessons.push(id);
        }
        await openAsGuest(page, await linkOf(page, boris));
        const rows = page.locator('[data-e2e="parent-lesson"]');
        await expect(rows).toHaveCount(8);
        expect(await plainText(rows.first())).toContain('Урок номер 9');
        await page.getByRole('button', { name: 'Показать более ранние уроки (1)' }).click();
        await expect(rows).toHaveCount(9);
        expect(await plainText(rows.last())).toContain('Урок номер 1');
        await expect(rows.first().locator('[data-e2e="parent-lesson-more"]')).toHaveCount(0);
        await expect(rows.first().locator('[data-e2e="parent-lesson-description"]')).toHaveCSS('text-align', 'justify');

        await rows.first().click();
        const sheet = page.locator('[data-e2e="parent-lesson-sheet"]');
        const heights: number[] = [];
        for (let i = 0; i < 3; i++) {
            heights.push((await sheet.boundingBox())!.height);
            await sheet.getByRole('button', { name: 'Предыдущий урок' }).click();
        }
        expect(new Set(heights).size).toBe(1);
    } finally {
        await page.context().clearCookies();
        await signIn(page, TEACHER);
        for (const id of lessons) await api(page, 'DELETE', `/api/lessons/${id}`);
    }
});

test('tapping a task, a medal or a group opens its tooltip as a window', async ({ page }) => {
    await signIn(page, TEACHER);
    const token = await linkOf(page, await studentId(page, 'Аня'));
    await openAsGuest(page, token);
    await page.getByRole('button', { name: 'Задания' }).click();

    const tooltip = page.locator('[data-e2e="parent-tooltip"]');
    const firstGroup = page.locator('[data-e2e="parent-group"]').first();
    await firstGroup.getByText('Дороги', { exact: true }).click();
    await expect(tooltip).toBeVisible();
    await expect(tooltip).toContainText('Дороги');
    await expect(tooltip).toContainText('%');
    const top = (await tooltip.boundingBox())!.y;
    const close = (await tooltip.getByRole('button', { name: 'Закрыть' }).boundingBox())!;
    const label = (await tooltip.getByText('Задание', { exact: true }).boundingBox())!;
    expect(Math.abs(close.y + close.height / 2 - (label.y + label.height / 2))).toBeLessThan(6);
    await tooltip.getByRole('button', { name: 'Закрыть' }).click();
    await expect(tooltip).toHaveCount(0);

    await firstGroup.locator('img[src^="/medals/"]').first().click();
    await expect(tooltip).toBeVisible();
    await expect(tooltip.locator('img[src^="/medals/"]')).not.toHaveCount(0);
    const medalBox = (await tooltip.boundingBox())!;
    expect(medalBox.y).toBe(top);
    const content = await tooltip.evaluate((el) => (el.firstElementChild as HTMLElement).offsetHeight);
    expect(medalBox.height).toBeLessThanOrEqual(content + 1);
    expect(medalBox.height).toBeLessThan(400);
    await page.mouse.click(195, 30);
    await expect(tooltip).toHaveCount(0);
    await expect(page.locator('a[href]')).toHaveCount(0);
});
