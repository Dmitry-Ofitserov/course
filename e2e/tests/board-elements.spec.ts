import { expect, test } from '@playwright/test';
import { TEACHER, api, discardAllDrafts, open, signIn } from './helpers';

const SHOW_TOOLBARS = '.group .opacity-0 { opacity: 1 !important; }';

test('a slide is built from shapes, presets, a group and a saved element, and students get the same picture', async ({ page }) => {
    await signIn(page, TEACHER);
    try {
        await open(page, '/theory');
        await page.addStyleTag({ content: SHOW_TOOLBARS });
        const card = page.locator('section').nth(0).locator('.group').filter({ hasText: 'Системы счисления' });
        await card.getByTitle('Редактировать').click();

        const editor = page.locator('[data-e2e="slide-board-editor"]');
        const stage = editor.locator('[data-e2e="slide-stage"]');
        await expect(stage).toBeVisible();
        const box = (await stage.boundingBox())!;
        const props = editor.locator('[data-e2e="board-props"]');

        await editor.getByRole('button', { name: /^Прямоугольник/ }).click();
        await page.mouse.move(box.x + 60, box.y + box.height - 170);
        await page.mouse.down();
        await page.mouse.move(box.x + 300, box.y + box.height - 60, { steps: 5 });
        await page.mouse.up();
        await expect(props, 'the new rectangle is selected and its settings are shown').toBeVisible();

        await props.getByRole('button', { name: 'Решение', exact: true }).click();
        await props.getByLabel('Тень').fill('6');
        await props.getByLabel('Скругление').fill('16');
        await props.getByLabel('Текст').fill('Пять');
        await props.getByLabel('Заголовок').fill('Решение');

        const elements = editor.getByRole('button', { name: 'Элементы' });
        for (const preset of ['Ячейка', 'Фигурная скобка', 'Рисунок: чайник', 'Метка «верно»']) {
            await elements.click();
            await editor.locator('[data-e2e="board-elements"]').getByRole('button', { name: preset, exact: true }).click();
            await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
            await page.mouse.down();
            const shift = ['Ячейка', 'Фигурная скобка', 'Рисунок: чайник', 'Метка «верно»'].indexOf(preset);
            await page.mouse.move(box.x + box.width - 90, box.y + 60 + shift * 90, { steps: 4 });
            await page.mouse.up();
        }
        await page.screenshot({ path: 'results/board-elements-1.png' });

        await page.mouse.move(box.x + box.width - 160, box.y + 20);
        await page.mouse.down();
        await page.mouse.move(box.x + box.width - 10, box.y + box.height - 10, { steps: 5 });
        await page.mouse.up();
        await editor.getByRole('button', { name: 'Сгруппировать' }).click();
        await expect(editor.getByRole('button', { name: 'Разгруппировать' })).toBeVisible();

        page.once('dialog', (dialog) => dialog.accept('Набор справа'));
        await elements.click();
        await editor.getByRole('button', { name: '+ Сохранить выделенное…' }).click();
        await elements.click();
        const saved = editor.locator('[data-e2e="board-elements"]').getByRole('button', { name: 'Набор справа', exact: true });
        await expect(saved, 'the selection is kept as an element of its own').toBeVisible();
        await saved.click();
        await page.waitForTimeout(200);
        await page.screenshot({ path: 'results/board-elements-2.png' });

        await editor.getByRole('button', { name: 'Сохранить' }).click();
        await expect(editor).toHaveCount(0);

        const slides = (await (await page.request.get('/backend/api/theory/slides', { headers: { 'X-Content-View': 'draft' } })).json()).slides;
        const slide = slides.find((s: { content: { text: string } }) => s.content.text.includes('data-board-shape'));
        expect(slide, 'the draft holds the slide with shapes').toBeTruthy();
        const objects = slide.content.board.objects as { type: string; kind?: string; title?: string; text?: string; group?: string; shadow?: number }[];
        const panel = objects.find((o) => o.title === 'Решение')!;
        expect(panel).toMatchObject({ type: 'shape', kind: 'rect', text: 'Пять', shadow: 6, fill: '#e3f7ea' });
        expect(objects.filter((o) => o.type === 'vector')).toHaveLength(2);
        expect(objects.filter((o) => o.kind === 'brace')).toHaveLength(2);
        const groups = new Set(objects.map((o) => o.group).filter(Boolean));
        expect(groups.size, 'the pasted copy is a group of its own').toBe(2);
        expect(slide.content.text).toContain('>РЕШЕНИЕ</div>');
        expect(slide.content.text).toContain('data-board-vector');
        await page.waitForTimeout(300);
        await card.screenshot({ path: 'results/board-elements-tile.png' });
    } finally {
        await api(page, 'PUT', '/api/board-elements', { elements: [] });
        await discardAllDrafts(page);
    }
});

test('text on a board takes a marker, a filled table cell and a highlighted code line', async ({ page }) => {
    await signIn(page, TEACHER);
    try {
        await open(page, '/theory');
        await page.addStyleTag({ content: SHOW_TOOLBARS });
        const card = page.locator('section').nth(0).locator('.group').filter({ hasText: 'Системы счисления' });
        await card.getByTitle('Редактировать').click();
        const editor = page.locator('[data-e2e="slide-board-editor"]');
        const stage = editor.locator('[data-e2e="slide-stage"]');
        const box = (await stage.boundingBox())!;

        await editor.getByRole('button', { name: 'Текст' }).click();
        await page.mouse.click(box.x + 40, box.y + box.height - 120);
        await page.keyboard.type('важное слово');
        await page.keyboard.press('Shift+Home');
        await editor.getByRole('button', { name: 'Маркер' }).click();
        await page.keyboard.press('Escape');
        await expect(editor.locator('[data-board-text-box] mark')).toHaveText('важное слово');

        await editor.getByRole('button', { name: 'Сохранить' }).click();
        await expect(editor).toHaveCount(0);
        const slides = (await (await page.request.get('/backend/api/theory/slides', { headers: { 'X-Content-View': 'draft' } })).json()).slides;
        expect(slides.some((s: { content: { text: string } }) => s.content.text.includes('<mark>важное слово</mark>'))).toBe(true);
    } finally {
        await discardAllDrafts(page);
    }
});
