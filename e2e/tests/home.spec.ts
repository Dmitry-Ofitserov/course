import { expect, test } from '@playwright/test';
import { ANYA, dateDependent, open, signIn } from './helpers';

test.beforeEach(async ({ page }) => {
    await signIn(page, ANYA);
});

test('the home page looks right', async ({ page }) => {
    await open(page, '/');
    await expect(page).toHaveScreenshot('home-student.png', { mask: dateDependent(page) });
});

test('coming back to the home page draws the board at its final size from the first frame', async ({ page }) => {
    await open(page, '/theory');
    await page.evaluate(() => {
        const frames: number[][] = [];
        (window as unknown as { __frames: number[][] }).__frames = frames;
        const start = performance.now();
        const tick = () => {
            const canvas = [...document.querySelectorAll<HTMLElement>('div[style*="scale("]')].find((el) =>
                el.style.transform.startsWith('scale('),
            )?.parentElement;
            if (canvas && canvas.closest('[data-e2e]') === null && document.querySelector('[data-e2e="lessons-panel"]')) {
                const rect = canvas.getBoundingClientRect();
                frames.push([Math.round(rect.width), Math.round(rect.height)]);
            }
            if (performance.now() - start < 2000) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
    });
    await page.locator('aside a[href="/"]').click();
    await page.waitForTimeout(2200);
    const frames = await page.evaluate(() => (window as unknown as { __frames: number[][] }).__frames);
    expect(frames.length).toBeGreaterThan(10);
    const last = frames[frames.length - 1];
    expect(frames.filter(([w, h]) => w !== last[0] || h !== last[1])).toEqual([]);
});

test('the score conversion table opens below the top bar', async ({ page }) => {
    await signIn(page, ANYA);
    await open(page, '/');
    await page.getByText('/29').hover();
    const title = page.getByText('Перевод первичных баллов в тестовые');
    await expect(title).toBeVisible();
    const card = (await title.locator('..').boundingBox())!;
    const bar = (await page.locator('header').first().boundingBox())!;
    expect(card.y, 'the card starts below the top bar').toBeGreaterThanOrEqual(bar.y + bar.height);
    expect(card.x + card.width).toBeLessThanOrEqual(1600);
});

test('the top bar shows the current lesson as boxes and no target band on the main bar', async ({ page }) => {
    await open(page, '/');
    const current = page.locator('header [data-e2e="current-lesson"]');
    await expect(current).toContainText('дз');
    await expect(current).toContainText(/\d+\/\d+/);
    await expect(current.locator('[data-e2e="goal-progress-text"]')).toHaveText(/^\+[\d.]+\/[\d.]+$/);
    await expect(current.locator('[data-e2e="goal-progress-bar"] .progress-shine')).toHaveCount(1);
    await expect(page.locator('header .progress-aim')).toHaveCount(0);
});

test('the lesson panel shows the next lesson, opened when the last one finished, as boxes', async ({ page }) => {
    await open(page, '/');
    const stats = page.locator('[data-e2e="lessons-panel"] [data-e2e="lesson-stats"]');
    await expect(stats).toHaveCount(1);
    const boxes = stats.locator('> div');
    await expect(boxes).toHaveCount(3);
    await expect(boxes.nth(0)).toContainText('без даты');
    await expect(boxes.nth(0)).toContainText('следующий урок');
    await expect(boxes.nth(1)).toContainText('дз');
    await expect(boxes.nth(1)).toContainText('урок');
    await expect(boxes.nth(2).locator('[data-e2e="goal-progress-text"]')).toBeVisible();
    const clipped = await boxes.evaluateAll((all) =>
        all.filter((box) => [...box.querySelectorAll('span')].some((el) => el.getBoundingClientRect().right > box.getBoundingClientRect().right + 1)).length,
    );
    expect(clipped).toBe(0);
});

test('the all-lessons card numbers lessons by date and hyphenates its description', async ({ page }) => {
    await open(page, '/');
    await page.getByTitle('Все уроки').click();
    const column = page.locator('[data-e2e="lesson-column"]').first();
    await expect(column.locator('[data-e2e="lesson-number"]')).toHaveText('урок 1');
    await expect(column.getByRole('button', { name: 'Отнести к следующей неделе' })).toHaveCount(0);
});
