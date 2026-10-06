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
