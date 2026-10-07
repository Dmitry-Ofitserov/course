import { expect, test, type Page } from '@playwright/test';
import { ANYA, open, signIn } from './helpers';

async function inkAt(page: Page, x: number, y: number): Promise<boolean> {
    return page.locator('canvas').first().evaluate((canvas: HTMLCanvasElement, [px, py]) => {
        const [r, g, b, a] = canvas.getContext('2d')!.getImageData(px, py, 1, 1).data;
        return a > 128 && r + g + b < 300;
    }, [x, y]);
}

async function openBoard(page: Page) {
    await open(page, '/board');
    await expect(page.getByText('● онлайн')).toBeVisible();
}

async function stroke(page: Page, shift: boolean, endY = 210) {
    const box = (await page.locator('canvas').first().boundingBox())!;
    const at = (x: number, y: number) => page.mouse.move(box.x + x, box.y + y);
    if (shift) await page.keyboard.down('Shift');
    await at(210, 210);
    await page.mouse.down();
    for (let x = 210; x <= 410; x += 10) await at(x, 210 + ((endY - 210) * (x - 210)) / 200 + 50 * Math.sin(((x - 210) / 200) * Math.PI));
    await page.mouse.up();
    if (shift) await page.keyboard.up('Shift');
}

async function drag(page: Page, from: [number, number], to: [number, number], shift = false) {
    const box = (await page.locator('canvas').first().boundingBox())!;
    if (shift) await page.keyboard.down('Shift');
    await page.mouse.move(box.x + from[0], box.y + from[1]);
    await page.mouse.down();
    await page.mouse.move(box.x + (from[0] + to[0]) / 2, box.y + (from[1] + to[1]) / 2, { steps: 4 });
    await page.mouse.move(box.x + to[0], box.y + to[1], { steps: 4 });
    await page.mouse.up();
    if (shift) await page.keyboard.up('Shift');
}

test('shift snaps a pen stroke to a straight horizontal line, and ctrl+z / ctrl+shift+z undo and redo', async ({ page }) => {
    await signIn(page, ANYA);
    await openBoard(page);

    await stroke(page, true, 240);
    expect(await inkAt(page, 310, 210), 'the stroke snapped to the horizontal through its start').toBe(true);
    expect(await inkAt(page, 405, 210)).toBe(true);
    expect(await inkAt(page, 310, 275), 'the curve the mouse followed is not drawn').toBe(false);
    expect(await inkAt(page, 405, 240), 'the slope the mouse ended on is not drawn').toBe(false);

    await page.keyboard.press('Control+z');
    expect(await inkAt(page, 310, 210)).toBe(false);
    await openBoard(page);
    expect(await inkAt(page, 310, 210), 'the undo reached the server').toBe(false);

    await stroke(page, false);
    expect(await inkAt(page, 310, 260), 'without shift the stroke follows the mouse').toBe(true);
    await page.keyboard.press('Control+z');
    expect(await inkAt(page, 310, 260)).toBe(false);
    await page.keyboard.press('Control+Shift+z');
    expect(await inkAt(page, 310, 260)).toBe(true);
    await openBoard(page);
    expect(await inkAt(page, 310, 260), 'the redo reached the server').toBe(true);

    await page.keyboard.press('Control+z');
    expect(await inkAt(page, 310, 260), 'a reload starts a fresh history').toBe(true);
});

test('the shape tools draw rectangles, squares, ellipses, circles, triangles, lines and arrows', async ({ page }) => {
    await signIn(page, ANYA);
    await openBoard(page);
    const pick = (name: RegExp) => page.getByRole('button', { name }).click();

    await pick(/^Прямоугольник/);
    await drag(page, [500, 300], [620, 360]);
    for (const [x, y] of [[500, 330], [620, 330], [560, 300], [560, 360]]) expect(await inkAt(page, x, y), `rectangle edge ${x},${y}`).toBe(true);
    expect(await inkAt(page, 560, 330), 'a rectangle is an outline').toBe(false);
    await drag(page, [700, 300], [820, 340], true);
    expect(await inkAt(page, 760, 420), 'shift makes it a square').toBe(true);

    await pick(/^Эллипс/);
    await drag(page, [500, 450], [620, 510]);
    expect(await inkAt(page, 560, 450)).toBe(true);
    expect(await inkAt(page, 620, 480)).toBe(true);
    expect(await inkAt(page, 500, 450), 'an ellipse misses its box corner').toBe(false);
    await drag(page, [700, 450], [820, 470], true);
    expect(await inkAt(page, 760, 570), 'shift makes it a circle').toBe(true);

    await pick(/^Треугольник/);
    await drag(page, [900, 300], [1000, 380]);
    expect(await inkAt(page, 950, 300), 'apex').toBe(true);
    expect(await inkAt(page, 950, 380), 'base').toBe(true);
    expect(await inkAt(page, 900, 300)).toBe(false);

    await pick(/^Линия/);
    await drag(page, [900, 450], [1000, 462], true);
    expect(await inkAt(page, 995, 450), 'shift keeps the line horizontal').toBe(true);
    expect(await inkAt(page, 995, 462)).toBe(false);

    await pick(/^Стрелка/);
    await drag(page, [900, 520], [1000, 520]);
    expect(await inkAt(page, 950, 520)).toBe(true);
    expect(await inkAt(page, 990, 516), 'the arrow has a head').toBe(true);

    await page.keyboard.press('Control+z');
    expect(await inkAt(page, 950, 520), 'shapes undo like strokes').toBe(false);
});

test('ctrl+z brings back a deleted widget', async ({ page }) => {
    await signIn(page, ANYA);
    await openBoard(page);
    const widgets = page.locator('[data-widget]');
    const before = await widgets.count();

    await page.getByTitle('Добавить виджет').click();
    await page.getByRole('button', { name: 'Теория' }).click();
    await expect(widgets).toHaveCount(before + 1);

    await page.getByTitle('Удалить виджет').last().click();
    await expect(widgets).toHaveCount(before);
    await page.keyboard.press('Control+z');
    await expect(widgets).toHaveCount(before + 1);
    await openBoard(page);
    await expect(widgets).toHaveCount(before + 1);

    await page.getByTitle('Удалить виджет').last().click();
    await expect(widgets).toHaveCount(before);
});
