import { expect, test } from '@playwright/test';
import { BORIS, TEACHER, api, open, signIn } from './helpers';

// Интерактивный урок в полосе задач: у учителя те же кнопки, что у задачи, — дз, скрыть, сдвинуть.
test('the tutor gives a lesson as homework, hides it and moves it along the strip', async ({ page }) => {
    await signIn(page, TEACHER);
    const { students } = await api(page, 'GET', '/users/students');
    const boris = students.find((s: { login: string }) => s.login === BORIS.login);
    const variation = (await api(page, 'GET', `/users/${boris.id}/progress`)).userProgress.tasks['1'].variations['1'];
    const [first, second] = variation.levels.lvl1.problems as { id: number }[];
    const { id: lessonId } = await api(page, 'PUT', '/api/interactive-lessons', {
        key: '15a1-logic', title: 'Логические неравенства', variation_id: variation.id, level: 1, before_id: first.id,
    });
    const { id: studyId } = await api(page, 'POST', '/api/lessons', { student_id: boris.id });
    try {
        await open(page, '/');
        await page.getByTitle('Выбрать ученика').click();
        await page.getByRole('button', { name: BORIS.login, exact: true }).click();
        await page.locator('a[href="/tasks/1"]').first().click();
        await page.locator('a[href^="/tasks/1/variations/1/levels/1"]').first().click();
        const box = page.locator('[data-e2e="lesson-box"]');
        await expect(box).toHaveCount(1);

        await box.locator('[data-e2e="lesson-homework"]').click();
        await expect(box.getByTitle('Убрать из домашнего задания')).toBeVisible();
        await page.getByTitle('Домашнее задание: открыть список задач').click();
        await expect(page.locator('[data-e2e="homework-lesson"]')).toHaveAttribute('title', /Логические неравенства/);
        await page.keyboard.press('Escape');

        await box.getByRole('link').click();
        await expect(page.locator('[data-e2e="interactive-lesson"]')).toBeVisible();
        await box.getByTitle('Переместить урок правее').click();
        await expect.poll(async () => (await api(page, 'GET', '/api/interactive-lessons?task=1')).lessons[0].beforeId).toBe(second.id);

        await box.getByTitle('Скрыть урок от учеников').click();
        await expect(box.getByTitle('Показать урок ученикам')).toBeVisible();
        await box.locator('[data-e2e="lesson-homework"]').click();
        await expect(box.getByTitle('Добавить урок в домашнее задание')).toBeVisible();
    } finally {
        await api(page, 'DELETE', `/api/interactive-lessons/${lessonId}`);
        await api(page, 'DELETE', `/api/lessons/${studyId}`);
    }
});

// Урок, заданный на дом, виден в журнале среди задач: значок «играть», зелёный после прохождения.
test('a lesson given as homework shows in the journal with a play mark that turns green', async ({ page }) => {
    await signIn(page, TEACHER);
    const { students } = await api(page, 'GET', '/users/students');
    const boris = students.find((s: { login: string }) => s.login === BORIS.login);
    const variation = (await api(page, 'GET', `/users/${boris.id}/progress`)).userProgress.tasks['1'].variations['1'];
    const { id: lessonId } = await api(page, 'PUT', '/api/interactive-lessons', {
        key: '15a1-logic', title: 'Логические неравенства', variation_id: variation.id, level: 1, before_id: null,
    });
    const { id: studyId } = await api(page, 'POST', '/api/lessons', { student_id: boris.id });
    try {
        await api(page, 'POST', '/api/interactive-lessons/homework', { student_id: boris.id, lesson_id: lessonId });
        await page.context().clearCookies();
        await signIn(page, BORIS);
        await open(page, '/');
        const box = page.locator('[data-e2e="journal-lesson"]').first();
        await expect(box).toContainText('Логические неравенства');
        await expect(box.locator('[data-e2e="journal-lesson-mark"]')).toHaveClass(/bg-gray-400/);
        await api(page, 'PUT', `/api/interactive-lessons/${lessonId}/progress`, { state: { pos: 0, done: {}, fin: true, state: {} }, finished: true });
        await open(page, '/');
        await expect(page.locator('[data-e2e="journal-lesson-mark"]').first()).toHaveClass(/bg-green-600/);
    } finally {
        await page.context().clearCookies();
        await signIn(page, TEACHER);
        await api(page, 'DELETE', `/api/interactive-lessons/${lessonId}`);
        await api(page, 'DELETE', `/api/lessons/${studyId}`);
    }
});
