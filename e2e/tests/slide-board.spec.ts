import { expect, test } from '@playwright/test';
import { TEACHER, discardAllDrafts, open, signIn } from './helpers';

const SHOW_TOOLBARS = '.group .opacity-0 { opacity: 1 !important; }';

test('a theory slide is edited as a board: old text keeps its look, text and drawings are added, the frame hides the rest', async ({ page }) => {
    await signIn(page, TEACHER);
    try {
        await open(page, '/theory');
        await page.addStyleTag({ content: SHOW_TOOLBARS });
        const card = page.locator('section').nth(0).locator('.group').filter({ hasText: 'Системы счисления' });
        await card.getByTitle('Редактировать').click();

        const editor = page.locator('[data-e2e="slide-board-editor"]');
        const stage = editor.locator('[data-e2e="slide-stage"]');
        await expect(stage).toBeVisible();
        await expect(editor.locator('[data-board-text-box]')).toContainText('Системы счисления');
        await page.waitForTimeout(300);
        await page.screenshot({ path: 'results/slide-editor-1.png' });

        let box = (await stage.boundingBox())!;
        await editor.getByRole('button', { name: 'Текст' }).click();
        await page.mouse.click(box.x + 40, box.y + box.height - 70);
        await page.keyboard.type('Новая строка $x^2$');
        await page.keyboard.press('Escape');
        await expect(editor.locator('[data-board-text-box]').nth(1)).toContainText('Новая строка');

        await editor.getByTitle(/^Перо/).click();
        await page.mouse.move(box.x + box.width + 60, box.y + 40);
        await page.mouse.down();
        await page.mouse.move(box.x + box.width + 160, box.y + 120, { steps: 6 });
        await page.mouse.up();

        await editor.getByRole('button', { name: '4:3' }).click();
        await expect(editor.getByRole('button', { name: 'Свой размер' })).toBeVisible();
        box = (await stage.boundingBox())!;
        const corner = { x: box.x + box.width, y: box.y + box.height };
        await page.mouse.move(corner.x, corner.y);
        await page.mouse.down();
        await page.mouse.move(corner.x - box.width * 0.25, corner.y, { steps: 5 });
        await page.mouse.up();
        await expect(editor.locator('[data-e2e="slide-band"]')).toHaveCount(2);
        await page.screenshot({ path: 'results/slide-editor-2.png' });

        await editor.getByRole('button', { name: 'Сохранить' }).click();
        await expect(editor).toHaveCount(0);

        const slides = (await (await page.request.get('/backend/api/theory/slides', { headers: { 'X-Content-View': 'draft' } })).json()).slides;
        const slide = slides.find((s: { content: { text: string } }) => s.content.text.includes('Новая строка'));
        expect(slide, 'the draft holds the rendered slide').toBeTruthy();
        expect(slide.content.text).toContain('data-board-slide');
        expect(slide.content.text).toContain('Системы счисления');
        expect(slide.content.text, 'the stroke outside the frame is not on the slide').not.toContain('<path');
        expect(slide.content.board.objects.map((o: { type: string }) => o.type).sort()).toEqual(['line', 'text', 'text']);
        expect(slide.content.board.free).toBe(true);
        await page.waitForTimeout(300);
        await card.screenshot({ path: 'results/slide-tile.png' });

        await card.getByTitle('Редактировать').click();
        await expect(editor.locator('[data-board-text-box]')).toHaveCount(2);
        await expect(editor.locator('[data-e2e="slide-band"]')).toHaveCount(2);
        await editor.getByRole('button', { name: 'Отмена' }).click();
        await expect(editor).toHaveCount(0);
    } finally {
        await discardAllDrafts(page);
    }
});

test('an analytical solution page is drawn on its own board and saved with the solution', async ({ page }) => {
    await signIn(page, TEACHER);
    const batch = async () => {
        const res = await page.request.post('/backend/api/problems/batch', {
            data: { task: 1, variation: 1, level: 1 }, headers: { Origin: 'http://site' },
        });
        return (Object.values((await res.json()).problems) as { id: number; content: { correctSolutions: { analytical: { content: { html: string; board?: { objects: unknown[] } }[] } } } }[][])[1][0];
    };
    const attempt = await batch();
    try {
        await open(page, '/tasks/1/variations/1/levels/1?problem=2');
        const panel = page.locator('[data-e2e="problem-content"]');
        await panel.getByRole('button', { name: 'Аналитическое решение', exact: true }).click();
        await panel.getByRole('button', { name: 'Страница' }).click();

        const editor = page.locator('[data-e2e="slide-board-editor"]');
        const box = (await editor.locator('[data-e2e="slide-stage"]').boundingBox())!;
        await editor.getByRole('button', { name: 'Текст' }).click();
        await page.mouse.click(box.x + 60, box.y + 60);
        await page.keyboard.type('Разбор $a+b$');
        await editor.getByRole('button', { name: 'Сохранить' }).click();
        await expect(editor).toHaveCount(0);
        await expect(panel.getByText('Разбор')).toBeVisible();

        await panel.getByRole('button', { name: 'Сохранить', exact: true }).click();
        await expect.poll(async () => (await batch()).content.correctSolutions.analytical.content.length).toBe(1);
        const [saved] = (await batch()).content.correctSolutions.analytical.content;
        expect(saved.html).toContain('data-board-slide');
        expect(saved.html).toContain('Разбор');
        expect(saved.board?.objects).toHaveLength(1);
    } finally {
        await page.request.put(`/backend/api/problems/variations/${attempt.id}/solutions`, {
            data: { code: ['print(2 ** 3 - 1)'], analytical: [], spreadsheet: [] }, headers: { Origin: 'http://site' },
        });
    }
});
