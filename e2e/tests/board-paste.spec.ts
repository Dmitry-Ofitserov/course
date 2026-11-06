import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { ANYA, TEACHER, discardAllDrafts, open, signIn } from './helpers';

const RED = 'Цвет #ef4444';
const SHOW_TOOLBARS = '.group .opacity-0 { opacity: 1 !important; }';

async function openBoard(page: Page) {
    await open(page, '/board');
    await expect(page.getByText('● онлайн')).toBeVisible();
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

const redAt = (page: Page, x: number, y: number) => expect.poll(async () => isRed(await pixelAt(page, x, y)));

// http://site не считается безопасным контекстом, а localhost — считается: настоящую картинку кладём в буфер оттуда.
async function copyRedSquare(context: BrowserContext) {
    const server = createServer((_, res) => {
        res.setHeader('Content-Type', 'text/html');
        res.end('<!doctype html><title>x</title>');
    });
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    const helper = await context.newPage();
    await helper.goto(`http://localhost:${(server.address() as AddressInfo).port}/`);
    await helper.evaluate(async () => {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 200;
        const paint = canvas.getContext('2d')!;
        paint.fillStyle = '#ef0000';
        paint.fillRect(0, 0, 200, 200);
        const blob = await new Promise<Blob>((done) => canvas.toBlob((b) => done(b!), 'image/png'));
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    });
    await helper.close();
    server.close();
}

async function addWidget(page: Page, label: string) {
    const widgets = page.locator('[data-widget]');
    const before = await widgets.count();
    await page.getByTitle('Добавить виджет').click();
    await page.getByRole('button', { name: label, exact: true }).click();
    await expect(widgets).toHaveCount(before + 1);
    return widgets.nth(before);
}

test.beforeEach(async ({ context, page }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await signIn(page, TEACHER);
});

test.afterEach(async ({ page }) => {
    await discardAllDrafts(page);
});

test('with a drawing tool the pen goes over a widget instead of into it, and the cursor tool brings the widget back', async ({ page, browser }) => {
    await openBoard(page);
    const student = await browser.newPage();
    try {
        await signIn(student, ANYA);
        await openBoard(student);
        const penStudent = student.getByTitle('Выбор / перемещение');
        await expect(penStudent).not.toHaveClass(/bg-gray-800/);

        const widget = await addWidget(page, 'Теория');
        await expect(page.getByTitle('Выбор / перемещение')).toHaveClass(/bg-gray-800/);
        await expect(penStudent).toHaveClass(/bg-gray-800/);
        const box = (await widget.boundingBox())!;
        const body = (await widget.locator('[data-widget-body]').boundingBox())!;
        const y = body.y + body.height / 2;

        await page.getByTitle(/^Перо/).click();
        await page.getByRole('button', { name: RED }).click();
        await page.mouse.move(box.x + 40, y);
        await page.mouse.down();
        await page.mouse.move(box.x + box.width - 40, y, { steps: 8 });
        await page.mouse.up();
        await redAt(page, box.x + box.width / 2, y).toBe(true);
        await redAt(student, box.x + box.width / 2, y).toBe(true);

        // Рисунок на виджете не мешает перетаскивать его заголовок пером: заголовок тоже проницаем.
        const header = box.y + 12;
        await page.mouse.move(box.x + 100, header);
        await page.mouse.down();
        await page.mouse.move(box.x + 180, header, { steps: 4 });
        await page.mouse.up();
        await expect(widget).toHaveJSProperty('offsetWidth', box.width);
        expect((await widget.boundingBox())!.x).toBe(box.x);
        await page.keyboard.press('Control+z');

        await page.getByTitle('Выбор / перемещение').click();
        await page.mouse.click(box.x + box.width / 2, y);
        const toBack = page.getByRole('button', { name: /^На задний план/ });
        await expect(toBack).toBeVisible();
        await toBack.click();
        await redAt(page, box.x + box.width / 2, y).toBe(false);
        await page.keyboard.press('Control+z');
        await redAt(page, box.x + box.width / 2, y).toBe(true);
        await page.mouse.move(box.x + 100, header);
        await page.mouse.down();
        await page.mouse.move(box.x + 180, header, { steps: 4 });
        await page.mouse.up();
        await expect.poll(async () => (await widget.boundingBox())!.x).toBeGreaterThan(box.x + 50);
        await page.keyboard.press('Control+z');
        await page.keyboard.press('Control+z');
    } finally {
        await student.close();
        const widgets = page.locator('[data-widget]');
        while ((await widgets.count()) > 0) {
            await page.getByTitle('Выбор / перемещение').click();
            await page.getByTitle('Удалить виджет').last().click();
        }
    }
});

for (const label of ['Задача', 'Теория', 'Вариант ЕГЭ', 'Python']) {
    test(`the pen draws over a «${label}» widget, on its body and its header`, async ({ page }) => {
        await openBoard(page);
        const widget = await addWidget(page, label);
        await page.waitForLoadState('networkidle');
        await page.waitForTimeout(500);
        const box = (await widget.boundingBox())!;
        const before = await widget.evaluate((el) => el.innerHTML.length);
        try {
            await page.getByTitle(/^Перо/).click();
            await page.getByRole('button', { name: RED }).click();
            for (const y of [box.y + 12, box.y + box.height / 2, box.y + box.height - 40]) {
                await page.mouse.move(box.x + 60, y);
                await page.mouse.down();
                await page.mouse.move(box.x + box.width - 60, y, { steps: 8 });
                await page.mouse.up();
                await redAt(page, box.x + box.width / 2, y).toBe(true);
            }
            const after = (await widget.boundingBox())!;
            expect([after.x, after.y]).toEqual([box.x, box.y]);
            expect(await widget.evaluate((el) => el.innerHTML.length)).toBe(before);
            for (let i = 0; i < 3; i++) await page.keyboard.press('Control+z');
            await redAt(page, box.x + box.width / 2, box.y + box.height / 2).toBe(false);
        } finally {
            await page.getByTitle('Выбор / перемещение').click();
            await widget.getByTitle('Удалить виджет').click();
        }
    });
}

test('a widget is resized from its edges and corners while its content keeps its size', async ({ page }) => {
    await openBoard(page);
    const widget = await addWidget(page, 'Задача');
    const content = widget.locator('[data-e2e="problem-content"]');
    await expect(content).toBeVisible();
    const look = () => content.evaluate((el) => getComputedStyle(el).fontSize);
    const font = await look();
    const start = (await widget.boundingBox())!;
    const drag = async (fromX: number, fromY: number, dx: number, dy: number) => {
        await page.mouse.move(fromX, fromY);
        await page.mouse.down();
        await page.mouse.move(fromX + dx, fromY + dy, { steps: 4 });
        await page.mouse.up();
    };
    try {
        await drag(start.x + 2, start.y + start.height / 2, -60, 0);
        const left = (await widget.boundingBox())!;
        expect(Math.abs(left.x - (start.x - 60))).toBeLessThanOrEqual(1);
        expect(Math.abs(left.width - (start.width + 60))).toBeLessThanOrEqual(1);
        expect(left.height).toBe(start.height);

        await drag(left.x + left.width - 2, left.y + left.height / 2, 50, 0);
        expect(Math.abs((await widget.boundingBox())!.width - (left.width + 50))).toBeLessThanOrEqual(1);

        const wide = (await widget.boundingBox())!;
        await drag(wide.x + wide.width / 2, wide.y + wide.height - 2, 0, -60);
        const short = (await widget.boundingBox())!;
        expect(Math.abs(short.height - (wide.height - 60))).toBeLessThanOrEqual(1);

        await drag(short.x + 3, short.y + 3, 30, 30);
        const corner = (await widget.boundingBox())!;
        expect(Math.abs(corner.x - (short.x + 30))).toBeLessThanOrEqual(1);
        expect(Math.abs(corner.y - (short.y + 30))).toBeLessThanOrEqual(1);
        expect(Math.abs(corner.width - (short.width - 30))).toBeLessThanOrEqual(1);
        expect(await look()).toBe(font);
    } finally {
        await widget.getByTitle('Удалить виджет').click();
    }
});

test('a copied image pastes at the pointer even with the caret on a widget or focus on a toolbar control', async ({ context, page }) => {
    await openBoard(page);
    const widget = await addWidget(page, 'Задача');
    const content = widget.locator('[data-e2e="problem-content"]');
    await expect(content).toBeVisible();
    await copyRedSquare(context);
    await page.bringToFront();

    const canvas = (await page.locator('canvas').first().boundingBox())!;
    await content.click({ position: { x: 60, y: 60 } });
    await page.mouse.move(canvas.x + 150, canvas.y + 150);
    const upload = page.waitForResponse((r) => r.url().includes('/image'));
    await page.keyboard.press('Control+v');
    expect((await upload).status()).toBe(200);
    await redAt(page, canvas.x + 150, canvas.y + 150).toBe(true);
    await expect(page.getByRole('button', { name: /^На задний план/ })).toBeVisible();
    await page.keyboard.press('Control+z');
    await redAt(page, canvas.x + 150, canvas.y + 150).toBe(false);

    await page.locator('input[type="color"]').first().focus();
    await page.mouse.move(canvas.x + 150, canvas.y + 150);
    const again = page.waitForResponse((r) => r.url().includes('/image'));
    await page.keyboard.press('Control+v');
    expect((await again).status()).toBe(200);
    await redAt(page, canvas.x + 150, canvas.y + 150).toBe(true);
    await page.keyboard.press('Control+z');
    await widget.getByTitle('Удалить виджет').click();
});

test('a selection copied with the caret on a widget pastes as copies in this window, and into a slide board in another one', async ({ context, page }) => {
    await openBoard(page);
    const widget = await addWidget(page, 'Задача');
    await copyRedSquare(context);
    await page.bringToFront();
    const canvas = (await page.locator('canvas').first().boundingBox())!;
    await page.mouse.move(canvas.x + 150, canvas.y + 150);
    await page.keyboard.press('Control+v');
    await redAt(page, canvas.x + 150, canvas.y + 150).toBe(true);

    await page.mouse.click(canvas.x + 150, canvas.y + 150);
    await widget.locator('[data-e2e="problem-content"]').click({ position: { x: 60, y: 60 } });
    await page.keyboard.press('Control+c');
    await page.mouse.move(canvas.x + 150, canvas.y + 450);
    await page.keyboard.press('Control+v');
    await redAt(page, canvas.x + 150, canvas.y + 450).toBe(true);

    const second = await context.newPage();
    try {
        await open(second, '/theory');
        await second.addStyleTag({ content: SHOW_TOOLBARS });
        await second.locator('section').nth(0).locator('.group').filter({ hasText: 'Системы счисления' }).getByTitle('Редактировать').click();
        const stage = second.locator('[data-e2e="slide-board-editor"] [data-e2e="slide-stage"]');
        await expect(stage).toBeVisible();
        const box = (await stage.boundingBox())!;
        await second.bringToFront();
        await second.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        const rehosted = second.waitForResponse((r) => /slides\/\d+\/image/.test(r.url()));
        await second.keyboard.press('Control+v');
        expect((await rehosted).status()).toBe(200);
        await redAt(second, box.x + box.width / 2, box.y + box.height / 2).toBe(true);
    } finally {
        await second.close();
    }
    await page.bringToFront();
    await page.keyboard.press('Control+z');
    await page.keyboard.press('Control+z');
    await widget.getByTitle('Удалить виджет').click();
});
