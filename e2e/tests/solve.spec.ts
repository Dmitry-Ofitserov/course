import { expect, test, type Page } from '@playwright/test';
import { ANSWER, ANYA, BORIS, api, open, signIn } from './helpers';

const submit = (page: Page) => page.getByRole('button', { name: 'Отправить ответ' }).click();

async function problemIds(page: Page, task: number): Promise<number[]> {
    const progress = await api(page, 'GET', '/users/me/progress');
    const variation = progress.userProgress.tasks[String(task)].variations['1'];
    return [1, 2, 3].flatMap((level) => {
        const group = variation.levels[`lvl${level}`];
        return [...group.problems, ...group.controls].map((p: { id: number }) => p.id);
    });
}

test('a solved problem looks right', async ({ page }) => {
    await signIn(page, ANYA);
    await open(page, '/tasks/1/variations/1/levels/1?problem=1');
    await expect(page.getByText('1.а.1.1: задача')).toBeVisible();
    await expect(page).toHaveScreenshot('solve-solved.png', { mask: [page.locator('aside .mt-auto')] });
});

test('a problem keeps its topics and answer hidden until it is answered', async ({ page }) => {
    await signIn(page, BORIS);
    await open(page, '/tasks/1/variations/1/levels/1?problem=1');
    await expect(page.getByText('Темы задачи и ответы скрыты')).toBeVisible();
    await expect(page.getByText('Сумма дорог')).toHaveCount(0);
});

test('the task page lays topics out by level', async ({ page }) => {
    await signIn(page, ANYA);
    await open(page, '/tasks/1');
    await expect(page.getByText('Сумма дорог')).toBeVisible();
    await expect(page.getByText('Таблицы')).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Задание' })).toHaveScreenshot('task-matrix.png');
});

test('a tag and a topic on the task page lead to the problem that carries them', async ({ page }) => {
    await signIn(page, ANYA);
    await open(page, '/tasks/1');
    const target = '/tasks/1/variations/1/levels/1?problem=1';
    await expect(page.getByRole('link', { name: 'Графы' })).toHaveAttribute('href', target);
    await page.getByRole('link', { name: 'Сумма дорог' }).click();
    await expect(page).toHaveURL(target);
    await expect(page.getByText('1.а.1.1: задача')).toBeVisible();
});

function serverRenders(page: Page): string[] {
    const urls: string[] = [];
    page.on('request', (request) => {
        if (request.headers()['rsc'] === '1' || request.url().includes('_rsc=')) urls.push(request.url());
    });
    return urls;
}

test('switching problems inside a level never goes back to the server', async ({ page }) => {
    await signIn(page, ANYA);
    await open(page, '/tasks/1/variations/1/levels/1?problem=1');
    await expect(page.getByText('1.а.1.1: задача')).toBeVisible();
    const renders = serverRenders(page);
    await page.locator('[data-e2e="problem-strip"] a[href$="?problem=2"]').click();
    await expect(page).toHaveURL('/tasks/1/variations/1/levels/1?problem=2');
    await expect(page.getByText('1.а.1.2: задача')).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL('/tasks/1/variations/1/levels/1?problem=1');
    await expect(page.getByText('1.а.1.1: задача')).toBeVisible();
    expect(renders).toEqual([]);
});

test('the next task is loaded in advance, so the arrow opens it at once', async ({ page }) => {
    await signIn(page, ANYA);
    const prefetched = page.waitForRequest((request) => request.url().includes('/tasks/2') && request.headers()['rsc'] === '1');
    await open(page, '/tasks/1');
    await prefetched;
    await page.waitForLoadState('networkidle');
    const renders = serverRenders(page);
    await page.getByRole('link', { name: 'Next task 2' }).click();
    await expect(page).toHaveURL('/tasks/2');
    await expect(page.getByText('Таблица истинности')).toBeVisible();
    expect(renders.filter((url) => new URL(url).pathname === '/tasks/2')).toEqual([]);
});

test('a wrong answer shakes the answer table and leaves progress alone', async ({ page }) => {
    await signIn(page, BORIS);
    await open(page, '/tasks/1/variations/1/levels/1?problem=2');
    await page.getByPlaceholder('Введите ответ').fill('0');
    await submit(page);
    await expect(page.locator('.answer-wrong')).toHaveCount(1);
    await expect(page.locator('.progress-fill-done')).toHaveCount(0);
    await expect(page.locator('.progress-glow')).toHaveCount(0);
});

test('a locked level shows the red notice and disables answering', async ({ page }) => {
    await signIn(page, BORIS);
    await open(page, '/tasks/1/variations/1/levels/2?problem=1');
    await expect(page.getByText('Уровень 2 закрыт')).toBeVisible();
    await expect(page.getByPlaceholder('Введите ответ')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Уровень закрыт' })).toBeDisabled();
});

test('reaching 100% turns gold only when the fill starts moving and ends on 100%', async ({ page }) => {
    await signIn(page, BORIS);
    await open(page, '/');
    const ids = await problemIds(page, 2);
    for (const id of ids.slice(0, 2)) {
        const result = await api(page, 'POST', `/api/problems/${id}/submit`, { attempt_position: 1, answer: [ANSWER] });
        expect(result.isCorrect).toBe(1);
    }
    await open(page, '/tasks/2/variations/1/levels/3?problem=1');
    await page.waitForTimeout(9000);

    await page.evaluate(() => {
        const frames: { t: number; text: string; goldText: boolean; goldFill: boolean; width: string; glow: boolean; task: string }[] = [];
        (window as unknown as { __frames: typeof frames }).__frames = frames;
        const start = performance.now();
        const tick = () => {
            const heading = [...document.querySelectorAll('h1')].find((h) => h.textContent?.includes('Таблица истинности'));
            const box = heading?.parentElement?.parentElement;
            const number = heading?.nextElementSibling?.querySelector('span');
            const fill = box?.querySelector<HTMLElement>('.progress-fill');
            const taskNumber = document.querySelector('h1')?.nextElementSibling?.querySelector('span');
            frames.push({
                t: performance.now() - start,
                text: number?.textContent ?? '',
                goldText: !!number?.className.includes('progress-value-done'),
                goldFill: !!fill?.className.includes('progress-fill-done'),
                width: fill?.style.width ?? '',
                glow: !!box?.querySelector('.progress-glow'),
                task: taskNumber?.textContent ?? '',
            });
            if (performance.now() - start < 3500) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
    });
    await page.getByPlaceholder('Введите ответ').fill(ANSWER);
    await submit(page);
    await page.waitForTimeout(3700);
    const frames = await page.evaluate(() => (window as unknown as { __frames: { t: number; text: string; goldText: boolean; goldFill: boolean; width: string; glow: boolean; task: string }[] }).__frames);

    const initialWidth = frames[0].width;
    const holding = frames.filter((f) => f.glow && f.width === initialWidth);
    const moving = frames.findIndex((f) => f.width !== initialWidth);
    expect(holding.length, 'a hold with the gold glow before the fill moves').toBeGreaterThan(5);
    expect(holding.every((f) => !f.goldFill && !f.goldText), 'nothing is gold during the hold').toBe(true);
    expect(moving).toBeGreaterThan(0);
    expect(frames.slice(moving).every((f) => f.goldFill && f.goldText), 'fill and number turn gold together as it moves').toBe(true);
    expect(frames[frames.length - 1].text).toBe('100%');
    expect(frames[frames.length - 1].task).toBe('100%');
    const shownAt = frames.filter((f) => f.task === '99.9%').map((f) => f.t);
    const lingering = shownAt.length ? shownAt[shownAt.length - 1] - shownAt[0] : 0;
    expect(lingering, 'the count passes 99.9% without sitting on it').toBeLessThan(120);

    await open(page, '/');
    const chip = page.locator('span.progress-value-done').filter({ hasText: '100%' }).first();
    await expect(chip).toBeVisible();
    const fits = await chip.evaluate((span) => {
        const box = span.parentElement!.getBoundingClientRect();
        const text = span.getBoundingClientRect();
        return text.left >= box.left + 1 && text.right <= box.right - 1;
    });
    expect(fits, 'a finished 100% fits inside the home card chip').toBe(true);
    await expect(chip.locator('..')).toHaveScreenshot('home-chip-100.png');
});

test('an exponent makes room above itself instead of running into the line above', async ({ page }) => {
    await signIn(page, ANYA);
    await open(page, '/tasks/1/variations/1/levels/1?problem=1');
    const gap = await page.locator('.kege-content').first().evaluate((content) => {
        const probe = document.createElement('p');
        probe.innerHTML = 'Значение арифметического выражения<br>6<sup>200</sup> и 2<sub>8</sub>';
        content.appendChild(probe);
        const firstLine = document.createRange();
        firstLine.selectNodeContents(probe.firstChild!);
        const above = firstLine.getBoundingClientRect().bottom;
        const sup = probe.querySelector('sup')!.getBoundingClientRect();
        const plain = document.createElement('p');
        plain.innerHTML = 'Значение<br>выражения';
        content.appendChild(plain);
        const plainHeight = plain.getBoundingClientRect().height;
        const supHeight = probe.getBoundingClientRect().height;
        probe.remove();
        plain.remove();
        return { overlap: above - sup.top, grows: supHeight - plainHeight };
    });
    expect(gap.overlap).toBeLessThanOrEqual(0);
    expect(gap.grows).toBeGreaterThan(0);
});
