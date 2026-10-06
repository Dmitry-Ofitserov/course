import { defineConfig } from '@playwright/test';

export default defineConfig({
    testDir: './tests',
    outputDir: './results/output',
    snapshotPathTemplate: '{testDir}/__screenshots__/{testFilePath}/{arg}{ext}',
    fullyParallel: false,
    workers: 1,
    retries: 0,
    timeout: 60_000,
    reporter: [['list'], ['html', { outputFolder: './results/report', open: 'never' }]],
    expect: {
        timeout: 10_000,
        toHaveScreenshot: { animations: 'disabled', caret: 'hide', maxDiffPixelRatio: 0.002 },
    },
    use: {
        baseURL: process.env.E2E_BASE_URL ?? 'http://site',
        viewport: { width: 1600, height: 900 },
        locale: 'ru-RU',
        timezoneId: 'Europe/Moscow',
        trace: 'retain-on-failure',
        screenshot: 'only-on-failure',
        launchOptions: { args: ['--unsafely-treat-insecure-origin-as-secure=http://site'] },
    },
});
