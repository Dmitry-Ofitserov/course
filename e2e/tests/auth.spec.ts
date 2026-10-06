import { expect, test } from '@playwright/test';
import { ANYA, open } from './helpers';

test('the login page looks right', async ({ page }) => {
    await open(page, '/login');
    await expect(page).toHaveScreenshot('login.png');
});

test('an unknown login is refused with a message and stays on the page', async ({ page }) => {
    await open(page, '/login');
    await page.getByLabel('Логин').fill('Никто');
    await page.getByLabel('Пароль').fill('неверно');
    await page.getByRole('button', { name: 'Войти' }).click();
    await expect(page.locator('form p.text-red-500')).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
});

test('signing in lands on the home page', async ({ page }) => {
    await open(page, '/login');
    await page.getByLabel('Логин').fill(ANYA.login);
    await page.getByLabel('Пароль').fill(ANYA.password);
    await page.getByRole('button', { name: 'Войти' }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByText('Дороги').first()).toBeVisible();
});
