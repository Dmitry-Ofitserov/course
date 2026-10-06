import { expect, test } from '@playwright/test';
import { ANYA, TEACHER, api, open, signIn } from './helpers';

const SHOW_TOOLBARS = '.group .opacity-0 { opacity: 1 !important; }';

test('a student sees basic theory first and a shared slide under both tasks', async ({ page }) => {
    await signIn(page, ANYA);
    await open(page, '/theory');
    const headings = await page.locator('section > div:first-child h2').allTextContents();
    expect(headings[0]).toBe('Базовая теория');
    expect(headings.slice(1)).toEqual([expect.stringContaining('Задание 1'), expect.stringContaining('Задание 2')]);
    const sections = page.locator('section');
    await expect(sections.nth(0).getByText('Системы счисления')).toBeVisible();
    await expect(sections.nth(1).getByText('Общий приём')).toBeVisible();
    await expect(sections.nth(2).getByText('Общий приём')).toBeVisible();
    await expect(page).toHaveScreenshot('theory-student.png', { mask: [page.locator('aside .mt-auto')], fullPage: true });
});

test('the task picker shows where a slide is and adds a task', async ({ page }) => {
    await signIn(page, TEACHER);
    await open(page, '/theory');
    await page.addStyleTag({ content: SHOW_TOOLBARS });
    const shared = page.locator('section').nth(1).locator('.group').filter({ hasText: 'Общий приём' });
    await shared.getByTitle('Задания: 1, 2').click();
    const picker = page.locator('div.w-\\[232px\\]');
    await expect(picker).toHaveScreenshot('task-picker.png');
    await picker.getByRole('button', { name: '3', exact: true }).click();
    await expect(page.locator('section > div:first-child h2', { hasText: 'Задание 3' })).toBeVisible();
    const slides = (await api(page, 'GET', '/api/theory/slides')).slides;
    const placed = slides.filter((s: { content: { text: string } }) => s.content.text.includes('Общий приём'));
    expect(placed[0].tasks).toEqual([1, 2, 3]);
    await api(page, 'PUT', `/api/theory/slides/${placed[0].id}/tasks`, { task_ids: [1, 2] });
});
