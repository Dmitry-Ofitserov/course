import { expect, test, type Page } from '@playwright/test';
import { ANSWER, TEACHER, VERA, api, open, signIn } from './helpers';

const WRONG = '1';

async function firstProblem(page: Page): Promise<number> {
    const progress = await api(page, 'GET', '/users/me/progress');
    return progress.userProgress.tasks['2'].variations['1'].levels.lvl1.problems[0].id;
}

async function setCooldown(page: Page, seconds: number) {
    await signIn(page, TEACHER);
    await api(page, 'PUT', '/api/answer-cooldown', { seconds });
}

function problemState(progress: { userProgress: { tasks: Record<string, any> } }) {
    return progress.userProgress.tasks['2'].variations['1'].levels.lvl1.problems[0];
}

test('a reset attempt gets one more try, and homework on the solved problem gets unlimited tries', async ({ page }) => {
    await signIn(page, VERA);
    await open(page, '/');
    const problem = await firstProblem(page);
    const vera = (await api(page, 'GET', '/users/me')).id;
    await api(page, 'POST', `/api/problems/${problem}/submit`, { attempt_position: 1, answer: [WRONG] });
    await api(page, 'POST', `/api/problems/${problem}/submit`, { attempt_position: 2, answer: [ANSWER] });

    await signIn(page, TEACHER);
    await api(page, 'POST', `/api/problems/${problem}/reset`, { attempt_position: 1, student_id: vera });

    try {
        await signIn(page, VERA);
        await open(page, '/tasks/2/variations/1/levels/1?problem=1&attempt=1');
        const field = page.getByPlaceholder('Введите ответ');
        await expect(field).toBeEditable();
        await field.fill(WRONG);
        await page.getByRole('button', { name: 'Отправить ответ' }).click();
        await expect(page.getByRole('button', { name: 'Неправильно!' })).toBeVisible();
        expect(problemState(await api(page, 'GET', '/users/me/progress'))).toMatchObject({ progress: 3, solvedAttempt: 2, reopened: [] });

        await signIn(page, TEACHER);
        await api(page, 'POST', `/api/problems/${problem}/reset`, { attempt_position: 1, student_id: vera });
        const lesson = (await api(page, 'POST', '/api/lessons', { student_id: vera })).id;
        await api(page, 'POST', '/api/lessons/homework', { student_id: vera, task: 2, variation: 1, level: 1, problem: 1 });
        await api(page, 'POST', `/api/lessons/${lesson}/start`);
        await api(page, 'POST', `/api/lessons/${lesson}/finish`);

        await signIn(page, VERA);
        await open(page, '/tasks/2/variations/1/levels/1?problem=1&attempt=1');
        await expect(page.getByText('отвечать можно только на попытку 3')).toBeVisible();
        await expect(page.getByRole('button', { name: 'Ждёт дз' })).toBeDisabled();

        await open(page, '/tasks/2/variations/1/levels/1?problem=1&attempt=3');
        await page.getByPlaceholder('Введите ответ').fill(WRONG);
        await page.getByRole('button', { name: 'Отправить ответ' }).click();
        await expect(page.locator('.answer-wrong')).toHaveCount(1);
        await expect(page.getByText('Неверный ответ, отправлен по мск')).toBeVisible();
        await expect(page.getByRole('button', { name: /^\d+с$/ })).toBeDisabled();
        await expect(page.getByRole('button', { name: 'Неправильно!' })).toHaveCount(0);

        await setCooldown(page, 0);
        await signIn(page, VERA);
        await open(page, '/tasks/2/variations/1/levels/1?problem=1&attempt=3');
        await page.getByPlaceholder('Введите ответ').fill(WRONG);
        await page.getByRole('button', { name: 'Отправить ответ' }).click();
        await expect(page.getByText('Неверный ответ, отправлен по мск')).toBeVisible();
        await page.getByPlaceholder('Введите ответ').fill(ANSWER);
        await page.getByRole('button', { name: 'Отправить ответ' }).click();
        await expect(page.getByRole('button', { name: 'Правильно' })).toBeVisible();

        await open(page, '/tasks/2/variations/1/levels/1?problem=1&attempt=1');
        await expect(page.getByPlaceholder('Введите ответ')).toBeEditable();
        expect(problemState(await api(page, 'GET', '/users/me/progress'))).toMatchObject({ progress: 4, solvedAttempt: 2, reopened: [1] });
    } finally {
        await setCooldown(page, 60);
    }
});

test('the teacher sets the pause between answers on the changes page, with its own value during a lesson', async ({ page }) => {
    await signIn(page, TEACHER);
    await open(page, '/staging?tab=cooldown');
    await expect(page.getByRole('heading', { name: 'Пауза между ответами' })).toBeVisible();
    const usual = page.getByLabel('Обычно');
    const lesson = page.getByLabel('Во время урока');
    await expect(usual).toHaveValue('60');
    await expect(lesson).toHaveValue('60');
    try {
        await usual.fill('45');
        await lesson.fill('10');
        await page.getByRole('button', { name: 'Сохранить' }).click();
        await expect(page.getByText('Сохранено')).toBeVisible();
        expect(await api(page, 'GET', '/api/answer-cooldown')).toEqual({ seconds: 45, lessonSeconds: 10 });
    } finally {
        await api(page, 'PUT', '/api/answer-cooldown', { seconds: 60, lessonSeconds: 60 });
    }
});
