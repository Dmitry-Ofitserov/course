import { chromium } from 'playwright';
import path from 'path';
import fs from 'fs';

const BASE = 'http://localhost:3000';
const OUT = path.resolve(process.cwd(), '..', 'diagrams', 'screenshots');
fs.mkdirSync(OUT, { recursive: true });

const VIEWPORT = { width: 1440, height: 900 };
const ctxOpts = { viewport: VIEWPORT, deviceScaleFactor: 2, locale: 'ru-RU' };

const log = [];

async function login(context, loginValue, password) {
    const page = await context.newPage();
    await page.goto(BASE + '/login', { waitUntil: 'load', timeout: 60000 });
    await page.fill('input[type=text]', loginValue);
    await page.fill('input[type=password]', password);
    await page.click('button[type=submit]');
    await page.waitForURL(BASE + '/', { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(2000);
    await page.close();
}

async function shot(page, name, { goto, wait, action, full = false, pause = 1200 } = {}) {
    try {
        if (goto) await page.goto(BASE + goto, { waitUntil: 'load', timeout: 60000 });
        if (wait) await page.waitForSelector(wait, { timeout: 12000 }).catch(() => {});
        await page.waitForTimeout(pause);
        if (action) await action(page);
        await page.waitForTimeout(700);
        await page.screenshot({ path: path.join(OUT, name + '.png'), fullPage: full });
        log.push('OK   ' + name);
        console.log('OK   ' + name);
    } catch (e) {
        log.push('FAIL ' + name + '  ' + e.message);
        console.log('FAIL ' + name + '  ' + e.message);
    }
}

const browser = await chromium.launch();

const anon = await browser.newContext(ctxOpts);
const ap = await anon.newPage();
await shot(ap, 'login', { goto: '/login', wait: 'button[type=submit]' });
await anon.close();

const sc = await browser.newContext(ctxOpts);
await login(sc, 'test', 'test');
const sp = await sc.newPage();
await shot(sp, 'student-home', { goto: '/', wait: 'text=ДЗ' });
await shot(sp, 'student-tasks', { goto: '/tasks/1', wait: 'a[href*="/levels/"]' });
await shot(sp, 'student-level', {
    goto: '/tasks/1',
    wait: 'a[href*="/levels/"]',
    action: async (p) => {
        const href = await p.locator('a[href*="/levels/"]').first().getAttribute('href');
        console.log('LEVEL_HREF ' + href);
        await p.click('a[href*="/levels/"]');
        await p.waitForTimeout(2800);
    },
});
await shot(sp, 'student-theory', { goto: '/theory' });
await shot(sp, 'student-exams', { goto: '/exams', wait: 'text=Основная волна' });
await shot(sp, 'student-exam-solve', { goto: '/exams/9', pause: 2500 });
await shot(sp, 'student-exam-task17', {
    action: async (p) => { await p.getByRole('button', { name: '17', exact: true }).first().click().catch(() => {}); },
});
await shot(sp, 'student-exam-results', { goto: '/exams/9/results', pause: 2000 });
await shot(sp, 'student-board', { goto: '/board', pause: 2500 });
await sc.close();

const tc = await browser.newContext(ctxOpts);
await login(tc, 'teacher', 'teacher123');
const tp = await tc.newPage();
await shot(tp, 'teacher-home', { goto: '/', wait: 'text=ДЗ' });
await shot(tp, 'teacher-add-task-modal', {
    goto: '/', wait: 'text=ДЗ',
    action: async (p) => { await p.click('[title="Добавить задание"]'); await p.waitForTimeout(800); },
});
await shot(tp, 'teacher-add-test-modal', {
    goto: '/', wait: 'text=ДЗ',
    action: async (p) => { await p.click('[title="Добавить пробник"]'); await p.waitForTimeout(800); },
});
await shot(tp, 'teacher-all-lessons-modal', {
    goto: '/', wait: 'text=ДЗ',
    action: async (p) => { await p.click('[title="Все уроки"]'); await p.waitForTimeout(800); },
});
await shot(tp, 'teacher-level-edit', {
    goto: '/tasks/1',
    wait: 'a[href*="/levels/"]',
    action: async (p) => {
        await p.click('a[href*="/levels/"]');
        await p.waitForTimeout(2800);
        await p.getByText('Редактировать', { exact: false }).first().click().catch(() => {});
        await p.waitForTimeout(1200);
    },
});
await shot(tp, 'teacher-exam-edit', {
    goto: '/exams/9', pause: 2500,
    action: async (p) => {
        await p.getByText('Редактировать', { exact: false }).first().click().catch(() => {});
        await p.waitForTimeout(1500);
    },
});
await tc.close();

await browser.close();

console.log('\n--- summary ---');
console.log(log.join('\n'));
console.log('\nsaved to ' + OUT);
