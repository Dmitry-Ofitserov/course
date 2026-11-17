import { expect, test, type Locator, type Page } from '@playwright/test';
import { TEACHER, discardAllDrafts, open, signIn } from './helpers';

const SHOW_TOOLBARS = '.group .opacity-0 { opacity: 1 !important; }';

async function openSlideBoard(page: Page) {
    await open(page, '/theory');
    await page.addStyleTag({ content: SHOW_TOOLBARS });
    const card = page.locator('section').nth(0).locator('.group').filter({ hasText: 'Системы счисления' });
    await card.getByTitle('Редактировать').click();
    const editor = page.locator('[data-e2e="slide-board-editor"]');
    const stage = editor.locator('[data-e2e="slide-stage"]');
    await expect(stage).toBeVisible();
    return { editor, box: (await stage.boundingBox())! };
}

async function pixelAt(page: Page, x: number, y: number): Promise<number[]> {
    const shot = await page.screenshot({ clip: { x: Math.round(x), y: Math.round(y), width: 1, height: 1 } });
    return page.evaluate(async (data) => {
        const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
        const canvas = new OffscreenCanvas(1, 1);
        const context = canvas.getContext('2d')!;
        context.drawImage(image, 0, 0);
        return Array.from(context.getImageData(0, 0, 1, 1).data);
    }, shot.toString('base64'));
}

const isRed = ([r, g, b]: number[]) => r > 200 && g < 120 && b < 120;

async function typeText(page: Page, editor: Locator, x: number, y: number, text: string) {
    await editor.getByRole('button', { name: 'Текст', exact: true }).click();
    await page.mouse.click(x, y);
    await page.keyboard.type(text);
}

test.beforeEach(async ({ context, page }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await signIn(page, TEACHER);
});

test.afterEach(async ({ page }) => {
    await discardAllDrafts(page);
});

test('part of a board text is recoloured and survives closing the editor', async ({ page }) => {
    const { editor, box } = await openSlideBoard(page);
    await typeText(page, editor, box.x + 40, box.y + box.height - 70, 'красное слово');
    await page.keyboard.press('Shift+Home');
    for (let i = 0; i < 6; i++) await page.keyboard.press('Shift+ArrowRight');
    await editor.getByRole('button', { name: 'Цвет #ef4444' }).click();

    const text = editor.locator('[data-board-text-box]').filter({ hasText: 'красное слово' });
    const tinted = text.locator('span[style*="color"]');
    await expect(tinted).toHaveCSS('color', 'rgb(239, 68, 68)');
    expect((await tinted.innerText()).length).toBeLessThan('красное слово'.length);
    await page.keyboard.press('Escape');
    await expect(text.locator('span[style*="color"]')).toHaveCSS('color', 'rgb(239, 68, 68)');

    await editor.getByTitle('Выбор / перемещение').click();
    const shown = (await text.boundingBox())!;
    await page.mouse.click(shown.x + 20, shown.y + shown.height / 2);
    await editor.getByRole('button', { name: 'Цвет #2563eb' }).click();
    await expect(text.locator('span[style*="color"]')).toHaveCount(0);
    await expect(text).toHaveCSS('color', 'rgb(37, 99, 235)');
});

test('dragging the side of a selected text changes only its frame, the font stays', async ({ page }) => {
    const { editor, box } = await openSlideBoard(page);
    await typeText(page, editor, box.x + 40, box.y + box.height - 70, 'Текст в рамке, которая станет шире');
    await page.keyboard.press('Escape');
    await editor.getByTitle('Выбор / перемещение').click();
    const text = editor.locator('[data-board-text-box]').filter({ hasText: 'Текст в рамке' });
    const before = (await text.boundingBox())!;
    await page.mouse.click(before.x + 20, before.y + before.height / 2);
    await expect(editor.getByRole('spinbutton')).toHaveValue('16');

    const right = before.x + before.width;
    const middle = before.y + before.height / 2;
    await page.mouse.move(right, middle);
    await page.mouse.down();
    await page.mouse.move(right - 150, middle, { steps: 5 });
    await page.mouse.up();

    const after = (await text.boundingBox())!;
    expect(after.width).toBeLessThan(before.width - 100);
    expect(after.height).toBeGreaterThan(before.height + 5);
    await expect(editor.getByRole('spinbutton')).toHaveValue('16');
});

test('a marquee takes a line only when it touches the stroke', async ({ page }) => {
    const { editor, box } = await openSlideBoard(page);
    await editor.getByRole('button', { name: /^Линия/ }).click();
    const start = { x: box.x + 60, y: box.y + box.height - 40 };
    const end = { x: box.x + 360, y: box.y + box.height - 240 };
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(end.x, end.y, { steps: 5 });
    await page.mouse.up();

    await editor.getByTitle('Выбор / перемещение').click();
    const remove = editor.getByTitle('Удалить выбранное');
    await page.mouse.move(start.x + 10, end.y + 5);
    await page.mouse.down();
    await page.mouse.move(start.x + 70, end.y + 60, { steps: 4 });
    await page.mouse.up();
    await expect(remove).toHaveCount(0);

    const mid = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
    await page.mouse.move(mid.x - 15, mid.y - 15);
    await page.mouse.down();
    await page.mouse.move(mid.x + 15, mid.y + 15, { steps: 4 });
    await page.mouse.up();
    await expect(remove).toBeVisible();
});

test('a selected group is copied and pasted as new objects, and undo takes them back', async ({ page }) => {
    const { editor, box } = await openSlideBoard(page);
    await typeText(page, editor, box.x + 40, box.y + box.height - 70, 'Копия');
    await page.keyboard.press('Escape');
    await editor.getByRole('button', { name: /^Линия/ }).click();
    await page.mouse.move(box.x + 40, box.y + box.height - 30);
    await page.mouse.down();
    await page.mouse.move(box.x + 160, box.y + box.height - 30, { steps: 3 });
    await page.mouse.up();

    await editor.getByTitle('Выбор / перемещение').click();
    await page.mouse.move(box.x + 20, box.y + box.height - 90);
    await page.mouse.down();
    await page.mouse.move(box.x + 200, box.y + box.height - 10, { steps: 4 });
    await page.mouse.up();
    await page.keyboard.press('Control+c');

    const copies = editor.locator('[data-board-text-box]').filter({ hasText: 'Копия' });
    await expect(copies).toHaveCount(1);
    const first = (await copies.first().boundingBox())!;
    await page.mouse.move(box.x + 420, box.y + 120);
    await page.keyboard.press('Control+v');
    await expect(copies).toHaveCount(2);
    const placed = (await copies.nth(1).boundingBox())!;
    expect(Math.abs(placed.x - first.x)).toBeGreaterThan(100);

    await page.keyboard.press('Control+v');
    await expect(copies).toHaveCount(3);
    const cascade = (await copies.nth(2).boundingBox())!;
    expect(cascade.x).toBeGreaterThan(placed.x);

    await page.keyboard.press('Control+z');
    await expect(copies).toHaveCount(2);
    await page.keyboard.press('Control+z');
    await expect(copies).toHaveCount(1);
});

test('code on a slide board is coloured in the editor without touching what is stored, and after closing it', async ({ page }) => {
    const { editor, box } = await openSlideBoard(page);
    await editor.getByRole('button', { name: 'Текст', exact: true }).click();
    await page.mouse.click(box.x + 40, box.y + box.height - 120);
    await page.getByRole('button', { name: 'Данные' }).click();
    await page.keyboard.type('for i in range(3): # счёт');

    const pre = editor.locator('[data-board-text-box] pre');
    await expect(pre).toHaveText('for i in range(3): # счёт');
    await expect.poll(() => page.evaluate(() => {
        const registry = CSS.highlights;
        return Boolean(registry?.get('code-control')?.size && registry?.get('code-comment')?.size);
    })).toBe(true);
    await expect(pre.locator('span')).toHaveCount(0);

    await page.keyboard.press('Escape');
    const keyword = editor.locator('[data-board-text-box] pre .code-control').first();
    await expect(keyword).toHaveText('for');
    await expect(keyword).toHaveCSS('color', 'rgb(197, 134, 192)');
    await expect(editor.locator('[data-board-text-box] pre')).toHaveCSS('background-color', 'rgb(31, 31, 31)');
    await expect(editor.locator('[data-board-text-box] pre .code-comment')).toHaveText('# счёт');
    expect(await page.evaluate(() => CSS.highlights?.size ?? 0)).toBe(0);
});

test('a stroke drawn over a data block stays on top, moves under it and back', async ({ page }) => {
    const { editor, box } = await openSlideBoard(page);
    await editor.getByRole('button', { name: 'Текст', exact: true }).click();
    await page.mouse.click(box.x + 40, box.y + box.height - 150);
    await page.getByRole('button', { name: 'Данные' }).click();
    await page.keyboard.type('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
    await page.keyboard.press('Escape');
    const block = (await editor.locator('[data-board-text-box] pre').boundingBox())!;

    await editor.getByRole('button', { name: 'Цвет #ef4444' }).click();
    const y = block.y + block.height / 2;
    await page.mouse.move(block.x + 20, y);
    await page.mouse.down();
    await page.mouse.move(block.x + 200, y, { steps: 6 });
    await page.mouse.up();
    await page.mouse.move(box.x + box.width + 100, box.y + 20);
    expect(isRed(await pixelAt(page, block.x + 110, y))).toBe(true);

    await editor.getByTitle('Выбор / перемещение').click();
    await page.mouse.click(block.x + 110, y);
    await editor.getByRole('button', { name: /^На задний план/ }).click();
    await page.mouse.click(box.x + box.width + 100, box.y + 20);
    expect(isRed(await pixelAt(page, block.x + 110, y))).toBe(false);

    await page.keyboard.press('Control+z');
    await page.mouse.move(box.x + box.width + 100, box.y + 20);
    expect(isRed(await pixelAt(page, block.x + 110, y))).toBe(true);
});

test('the size picker changes the selected part only, and the whole box without a selection', async ({ page }) => {
    const { editor, box } = await openSlideBoard(page);
    await typeText(page, editor, box.x + 40, box.y + box.height - 90, 'часть текста');
    await page.keyboard.press('Shift+Home');
    const picker = page.locator('[data-e2e="font-size-picker"]');
    await picker.getByRole('button', { name: 'Список размеров' }).click();
    await picker.getByRole('option', { name: '24', exact: true }).click();

    const text = editor.locator('[data-board-text-box]').filter({ hasText: 'часть текста' });
    await expect(text.locator('span[style*="font-size"]')).toHaveCSS('font-size', '24px');
    await expect(picker.getByRole('spinbutton')).toHaveValue('24');
    await picker.getByRole('button', { name: 'Увеличить шрифт' }).click();
    await expect(text.locator('span[style*="font-size"]')).toHaveCSS('font-size', '26px');

    await page.keyboard.press('End');
    await expect(picker.getByRole('spinbutton')).toHaveValue('16');
    await picker.getByRole('button', { name: 'Уменьшить шрифт' }).click();
    await expect(picker.getByRole('spinbutton')).toHaveValue('14');
    await page.keyboard.press('Escape');
    await expect(text.locator('span[style*="font-size"]')).toHaveCount(1);
});

test('an image copied from the lesson board lands on a slide as its own upload', async ({ page }) => {
    await open(page, '/board');
    const red = Buffer.from(await page.evaluate(() => {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 40;
        const context = canvas.getContext('2d')!;
        context.fillStyle = '#ef4444';
        context.fillRect(0, 0, 40, 40);
        return canvas.toDataURL('image/png').split(',')[1];
    }), 'base64');
    await expect(page.locator('[data-board-online]')).toBeVisible();
    await page.locator('input[type="file"]').first().setInputFiles({ name: 'red.png', mimeType: 'image/png', buffer: red });
    await page.waitForTimeout(800);
    const canvas = (await page.locator('canvas').first().boundingBox())!;
    const center = { x: canvas.x + canvas.width / 2, y: canvas.y + canvas.height / 2 };
    await page.getByTitle('Выбор / перемещение').click();
    await page.mouse.click(center.x, center.y);
    await page.keyboard.press('Control+c');
    await page.keyboard.press('Delete');
    await page.keyboard.press('Control+z');
    await page.keyboard.press('Control+z');
    await page.waitForTimeout(300);

    const { editor, box } = await openSlideBoard(page);
    const uploads: string[] = [];
    page.on('response', (r) => { if (r.request().method() === 'POST' && r.ok()) uploads.push(r.url()); });
    const spot = { x: box.x + box.width + 120, y: box.y + 100 };
    await page.mouse.move(spot.x, spot.y);
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.press('Control+v');
    await expect.poll(() => uploads.length).toBeGreaterThan(0);
    await page.mouse.move(box.x + box.width + 400, box.y + 400);
    await expect.poll(async () => isRed(await pixelAt(page, spot.x, spot.y))).toBe(true);
    await expect(editor).toBeVisible();
});
