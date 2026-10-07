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

async function stroke(page: Page, shift: boolean) {
    const box = (await page.locator('canvas').first().boundingBox())!;
    const at = (x: number, y: number) => page.mouse.move(box.x + x, box.y + y);
    if (shift) await page.keyboard.down('Shift');
    await at(210, 210);
    await page.mouse.down();
    for (let x = 210; x <= 410; x += 10) await at(x, 210 + 50 * Math.sin(((x - 210) / 200) * Math.PI));
    await page.mouse.up();
    if (shift) await page.keyboard.up('Shift');
}

test('shift draws a straight line, ctrl+z takes it back and ctrl+shift+z restores it', async ({ page }) => {
    await signIn(page, ANYA);
    await openBoard(page);

    await stroke(page, true);
    expect(await inkAt(page, 310, 210), 'the straight line runs between the ends').toBe(true);
    expect(await inkAt(page, 310, 260), 'the curve the mouse followed is not drawn').toBe(false);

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
