import { expect, test, type Page } from '@playwright/test';
import { TEACHER, api, discardAllDrafts, open, signIn } from './helpers';

const SHOW_TOOLBARS = '.group .opacity-0 { opacity: 1 !important; }';

async function tagTooltips(page: Page) {
    const response = await page.request.get('/backend/api/tooltips', { headers: { 'X-Content-View': 'draft' } });
    return ((await response.json()).tooltips as { subject_type: string; subject_key: string; blocks: { body: string }[] }[])
        .filter((r) => r.subject_type === 'tag');
}

test.beforeEach(async ({ page }) => {
    await signIn(page, TEACHER);
});

test('a tooltip table is centred, a column is aligned right, and code is edited like a solution', async ({ page }) => {
    await open(page, '/tasks/1');
    await page.getByRole('button', { name: 'Темы и условия' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: /^Кратчайший путь/ }).click();
    await dialog.getByRole('button', { name: 'Подсказка' }).click();
    try {
        await page.getByPlaceholder('Заголовок блока').fill('Таблица и код');
        const editor = page.locator('.tooltip-rich-editor');
        await editor.click();
        await page.getByRole('button', { name: 'Таблица', exact: true }).click();
        const cell = editor.locator('td').first();
        await cell.click();
        await page.keyboard.type('A');
        await expect(cell).toHaveCSS('text-align', 'center');

        await page.getByRole('button', { name: 'Столбец', exact: true }).click();
        await page.getByRole('button', { name: 'По правому краю' }).click();
        await expect(editor.locator('td.cell-right')).toHaveCount(3);
        await expect(cell).toHaveCSS('text-align', 'right');

        await editor.locator('p').last().click();
        await page.getByTitle(/^Блок кода/).click();
        const code = editor.locator('.tooltip-code .cm-content');
        await expect(code).toBeVisible();
        await code.click();
        await page.keyboard.type('for i in range(3):');
        await page.keyboard.press('Enter');
        await page.keyboard.type('print(i)');
        await expect(editor.locator('.tooltip-code .cm-lineNumbers')).toBeVisible();
        await code.evaluate((node) => {
            const data = new DataTransfer();
            data.setData('text/plain', ' # раз');
            node.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
        });
        await expect(code).toContainText('# раз');
        expect((await code.innerText()).match(/# раз/g)).toHaveLength(1);
        await page.keyboard.press('Backspace');
        for (let i = 0; i < 5; i++) await page.keyboard.press('Backspace');
        await expect(code.locator('span').first()).toBeVisible();
        await page.screenshot({ path: 'results/tooltip-rich-tools.png' });

        await page.getByRole('button', { name: 'Сохранить' }).click();
        await expect(page.getByPlaceholder('Заголовок блока')).toHaveCount(0);
        const [tooltip] = await tagTooltips(page);
        const body = tooltip.blocks[0].body;
        expect(body).toContain('<pre>for i in range(3):\n  print(i)</pre>');
        expect(body.match(/class="cell-right"/g)).toHaveLength(3);
        expect(body).not.toContain('cm-');
    } finally {
        for (const record of await tagTooltips(page)) {
            await api(page, 'POST', '/api/tooltips/delete', { subject_type: 'tag', subject_key: record.subject_key });
        }
    }
});

test('board text takes a typed font size and its frame is widened by dragging an edge', async ({ page }) => {
    try {
        await open(page, '/theory');
        await page.addStyleTag({ content: SHOW_TOOLBARS });
        const card = page.locator('section').nth(0).locator('.group').filter({ hasText: 'Системы счисления' });
        await card.getByTitle('Редактировать').click();
        const editor = page.locator('[data-e2e="slide-board-editor"]');
        const stage = editor.locator('[data-e2e="slide-stage"]');
        await expect(stage).toBeVisible();
        const box = (await stage.boundingBox())!;

        await editor.getByRole('button', { name: 'Текст' }).click();
        await page.mouse.move(box.x + 40, box.y + box.height - 90);
        await page.mouse.down();
        await page.mouse.move(box.x + 200, box.y + box.height - 60, { steps: 4 });
        await page.mouse.up();
        await page.keyboard.type('Крупный текст');
        const text = editor.locator('[data-board-text-box]').nth(1);
        const before = (await text.boundingBox())!;

        const size = editor.getByRole('spinbutton');
        await expect(size).toHaveValue('16');
        await size.fill('32');
        await size.press('Enter');
        const handle = text.getByTitle('Потяните, чтобы изменить ширину рамки').last();
        const grip = (await handle.boundingBox())!;
        await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
        await page.mouse.down();
        await page.mouse.move(grip.x + 120, grip.y + grip.height / 2, { steps: 5 });
        await page.mouse.up();
        const after = (await text.boundingBox())!;
        expect(after.width).toBeGreaterThan(before.width + 100);
        expect(after.height).toBeGreaterThan(before.height * 1.5);
        await page.keyboard.press('Escape');

        await editor.getByTitle('Выбор / перемещение').click();
        await page.mouse.click(after.x + 20, after.y + after.height / 2);
        await expect(editor.getByRole('spinbutton')).toHaveValue('32');
        const right = { x: after.x + after.width, y: after.y + after.height / 2 };
        await page.mouse.move(right.x, right.y);
        await page.mouse.down();
        await page.mouse.move(right.x - 60, right.y, { steps: 5 });
        await page.mouse.up();
        const narrowed = (await text.boundingBox())!;
        expect(narrowed.width).toBeLessThan(after.width - 40);
        await page.screenshot({ path: 'results/board-text-frame.png' });
    } finally {
        await discardAllDrafts(page);
    }
});
