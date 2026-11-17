import { expect, test, type Page } from '@playwright/test';
import { ANSWER, ANYA, BORIS, TEACHER, api, open, signIn } from './helpers';

async function inkAt(page: Page, x: number, y: number): Promise<boolean> {
    return page.locator('canvas').first().evaluate((canvas: HTMLCanvasElement, [px, py]) => {
        const [r, g, b, a] = canvas.getContext('2d')!.getImageData(px, py, 1, 1).data;
        return a > 128 && r + g + b < 300;
    }, [x, y]);
}

async function openBoard(page: Page) {
    await open(page, '/board');
    await expect(page.locator('[data-board-online]')).toBeVisible();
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
    for (const [x, y] of [[502, 330], [618, 330], [560, 302], [560, 358]]) expect(await inkAt(page, x, y), `rectangle edge ${x},${y}`).toBe(true);
    expect(await inkAt(page, 560, 330), 'a rectangle is an outline').toBe(false);
    await drag(page, [700, 300], [820, 340], true);
    expect(await inkAt(page, 760, 418), 'shift makes it a square').toBe(true);

    await pick(/^Эллипс/);
    await drag(page, [500, 450], [620, 510]);
    expect(await inkAt(page, 560, 452)).toBe(true);
    expect(await inkAt(page, 618, 480)).toBe(true);
    expect(await inkAt(page, 500, 450), 'an ellipse misses its box corner').toBe(false);
    await drag(page, [700, 450], [820, 470], true);
    expect(await inkAt(page, 760, 568), 'shift makes it a circle').toBe(true);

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
    await page.getByRole('button', { name: 'Теория', exact: true }).click();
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

test('a tutor opens problems side by side with «+» and keeps secret widgets anonymous for the student', async ({ page, browser }) => {
    await signIn(page, TEACHER);
    await openBoard(page);
    const widgets = page.locator('[data-widget]');
    const before = await widgets.count();
    const student = await browser.newPage();
    try {
        await page.getByLabel('Секретно').check();
        await page.getByRole('button', { name: 'Задача', exact: true }).click();
        await expect(widgets).toHaveCount(before + 1);
        const first = widgets.nth(before);
        await expect(first.getByText('секретно')).toBeVisible();

        const nav = first.getByLabel('Задача 2', { exact: true });
        await expect(nav, 'the widget carries the solve page strip').toBeVisible();
        await nav.locator('..').getByRole('button', { name: 'Открыть в новом виджете рядом' }).click();
        await expect(widgets).toHaveCount(before + 2);
        const second = widgets.nth(before + 1);
        const [a, b] = [(await first.boundingBox())!, (await second.boundingBox())!];
        expect(b.x).toBeGreaterThan(a.x + a.width);
        expect(Math.round(b.y)).toBe(Math.round(a.y));
        await expect(second.locator('[data-current-problem]').getByLabel('Задача 2', { exact: true })).toBeVisible();
        await expect(second.getByText('секретно')).toBeVisible();

        await signIn(student, ANYA);
        await openBoard(student);
        const seen = student.locator('[data-widget]');
        await expect(seen).toHaveCount(before + 2);
        for (const widget of [seen.nth(before), seen.nth(before + 1)]) {
            await expect(widget.locator('[data-e2e="problem-content"]')).toBeVisible();
            await expect(widget.locator('[data-e2e="problem-strip"]')).toHaveCount(0);
            await expect(widget.getByLabel(/^Задача \d/)).toHaveCount(0);
            await expect(widget.getByLabel('Предыдущая попытка')).toHaveCount(0);
            await expect(widget.getByText('секретно')).toHaveCount(0);
            await expect(widget.locator('.type-secret').first()).toBeVisible();
        }
        await expect(student.getByLabel('Секретно')).toHaveCount(0);

        await first.getByRole('button', { name: 'Секретный режим' }).click();
        await expect(seen.nth(before).locator('[data-e2e="problem-strip"]')).toBeVisible();
        await expect(seen.nth(before + 1).locator('[data-e2e="problem-strip"]')).toHaveCount(0);
    } finally {
        await student.close();
        while ((await widgets.count()) > before) await page.getByTitle('Удалить виджет').last().click();
        await page.getByLabel('Секретно').uncheck();
    }
});

test('copying, pasting and layer moves on the lesson board reach the student and survive a reload', async ({ context, page, browser }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await signIn(page, TEACHER);
    await openBoard(page);
    const student = await browser.newPage();
    try {
        await signIn(student, ANYA);
        await openBoard(student);
        await page.getByRole('button', { name: 'Текст', exact: true }).click();
        const box = (await page.locator('canvas').first().boundingBox())!;
        await page.mouse.click(box.x + 500, box.y + 300);
        await page.keyboard.type('Слой');
        await page.keyboard.press('Escape');
        const texts = student.locator('[data-board-text-box]', { hasText: 'Слой' });
        await expect(texts).toHaveCount(1);

        await page.getByTitle('Выбор / перемещение').click();
        await page.mouse.click(box.x + 510, box.y + 310);
        await page.keyboard.press('Control+c');
        await page.mouse.move(box.x + 520, box.y + 305);
        await page.keyboard.press('Control+v');
        await expect(texts).toHaveCount(2);

        await page.getByRole('button', { name: /^На задний план/ }).click();
        await page.keyboard.press('Control+z');
        await page.keyboard.press('Control+z');
        await expect(texts).toHaveCount(1);
        await student.reload();
        await expect(student.locator('[data-board-online]')).toBeVisible();
        await expect(texts).toHaveCount(1);
        await page.keyboard.press('Control+z');
        await expect(texts).toHaveCount(0);
    } finally {
        await student.close();
    }
});

test('text written on the lesson board reaches the student and undo takes it back', async ({ page, browser }) => {
    await signIn(page, TEACHER);
    await openBoard(page);
    const student = await browser.newPage();
    try {
        await signIn(student, ANYA);
        await openBoard(student);
        await page.getByRole('button', { name: 'Текст', exact: true }).click();
        const box = (await page.locator('canvas').first().boundingBox())!;
        await page.mouse.click(box.x + 600, box.y + 420);
        await page.keyboard.type('Текст на доске $x^2$');
        await page.keyboard.press('Escape');
        await expect(student.locator('[data-board-text-box]', { hasText: 'Текст на доске' })).toBeVisible();
        await expect(student.locator('[data-board-text-box] .katex')).toBeVisible();

        await page.keyboard.press('Control+z');
        await expect(student.locator('[data-board-text-box]', { hasText: 'Текст на доске' })).toHaveCount(0);
    } finally {
        await student.close();
    }
});

test('a problem widget shows progress and topics, and the tutor answers in it for the student', async ({ page }) => {
    await signIn(page, TEACHER);
    const { students } = await api(page, 'GET', '/users/students');
    const boris = students.find((s: { login: string }) => s.login === BORIS.login);
    const { id: lessonId } = await api(page, 'POST', '/api/lessons', { student_id: boris.id });
    const levelOne = async () => (await api(page, 'GET', `/users/${boris.id}/progress`))
        .userProgress.tasks['1'].variations['1'].levels.lvl1.problems as { id: number; solvedAttempt: number; progress: number }[];
    const problems = await levelOne();
    const position = problems.findIndex((p) => p.solvedAttempt === 0 && p.progress === 1) + 1;
    expect(position, 'Борис has an untouched problem on level 1').toBeGreaterThan(0);
    const problemId = problems[position - 1].id;
    let answered = false;

    try {
        await open(page, '/');
        await page.getByTitle('Выбрать ученика').click();
        await page.getByRole('button', { name: BORIS.login, exact: true }).click();
        await page.locator('aside a[href="/board"]').click();
        await expect(page.locator('[data-board-online]')).toBeVisible();
        await page.getByRole('button', { name: 'Задача', exact: true }).click();
        const widget = page.locator('[data-widget]').last();

        await widget.getByLabel('Задача 1', { exact: true }).click();
        const aside = widget.locator('aside');
        await expect(aside.getByText('Дороги', { exact: true })).toBeVisible();
        await expect(aside.getByText('Сумма дорог')).toBeVisible();
        expect(await aside.locator('.h-\\[80px\\]').evaluate((el) => el.offsetHeight), 'the same header as on the solve page').toBe(80);

        await widget.getByLabel(`Задача ${position}`, { exact: true }).click();
        const field = aside.getByPlaceholder('Введите ответ');
        await field.fill(ANSWER);
        const fieldBox = (await field.boundingBox())!;
        const asideBox = (await aside.boundingBox())!;
        expect(fieldBox.y, 'the answer sits at the bottom like on the solve page').toBeGreaterThan(asideBox.y + asideBox.height / 2);
        await aside.getByRole('button', { name: 'Отправить за ученика' }).click();
        await expect(aside.getByRole('button', { name: 'Отправить за ученика' })).toHaveCount(0);
        answered = true;
        await expect.poll(async () => (await levelOne())[position - 1].solvedAttempt).toBe(1);
    } finally {
        if (answered) await api(page, 'POST', `/api/problems/${problemId}/reset`, { attempt_position: 1, student_id: boris.id });
        while ((await page.locator('[data-widget]').count()) > 0) await page.getByTitle('Удалить виджет').last().click();
        await api(page, 'DELETE', `/api/lessons/${lessonId}`);
    }
});

test('arrows next to «Урок N» switch between the boards of different lessons', async ({ page }) => {
    await signIn(page, ANYA);
    await openBoard(page);
    const nav = page.locator('[data-e2e="board-lesson-nav"]');
    const label = nav.getByText(/^Урок \d+$/);
    const number = Number((await label.textContent())!.replace(/\D/g, ''));
    expect(number).toBeGreaterThan(1);
    await expect(nav.getByRole('link', { name: 'Доска следующего урока' })).toHaveCount(0);

    await nav.getByRole('link', { name: 'Доска предыдущего урока' }).click();
    await expect(label).toHaveText(`Урок ${number - 1}`);
    await expect(page).toHaveURL(/\/board\?lesson=\d+$/);
    await expect(page.getByText('доска прошлого урока')).toBeVisible();
    await expect(page.locator('[data-board-online]')).toBeVisible();

    await nav.getByRole('link', { name: 'Доска следующего урока' }).click();
    await expect(label).toHaveText(`Урок ${number}`);
    await expect(page.getByText('доска прошлого урока')).toHaveCount(0);
});

test('the tutor sees the part of the board the student is looking at as a bare outline', async ({ page, browser }) => {
    await signIn(page, TEACHER);
    await openBoard(page);
    const student = await browser.newPage();
    try {
        await signIn(student, ANYA);
        await openBoard(student);
        const frame = page.locator('[data-e2e="peer-viewport"]');
        await expect(frame).toHaveCount(1);
        await expect(frame).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
        await expect(student.locator('[data-e2e="peer-viewport"]'), 'the student never sees the tutor\'s frame').toHaveCount(0);

        const seen = (await student.locator('canvas').first().boundingBox())!;
        const box = async () => (await frame.boundingBox())!;
        await expect.poll(async () => Math.round((await box()).width / (await box()).height * 100))
            .toBe(Math.round(seen.width / seen.height * 100));

        const before = (await box()).width;
        await student.mouse.move(seen.x + seen.width / 2, seen.y + seen.height / 2);
        await student.keyboard.down('Control');
        await student.mouse.wheel(0, -300);
        await student.keyboard.up('Control');
        await expect.poll(async () => (await box()).width, 'zooming in shrinks the frame').toBeLessThan(before - 2);
    } finally {
        await student.close();
    }
    await expect(page.locator('[data-e2e="peer-viewport"]'), 'the frame goes away with the student').toHaveCount(0);
});

test('the theory widget shows basic theory first and steps through each slide once', async ({ page }) => {
    await signIn(page, ANYA);
    await openBoard(page);
    const widgets = page.locator('[data-widget]');
    const before = await widgets.count();
    await page.getByRole('button', { name: 'Теория', exact: true }).click();
    await expect(widgets).toHaveCount(before + 1);
    const widget = widgets.nth(before);
    try {
        await expect(widget.locator('h3').first()).toHaveText('Базовая теория');
        await expect(widget.getByText('Системы счисления')).toBeVisible();

        await widget.getByText('Системы счисления').click();
        await expect(widget.getByText('1/3'), 'the slide placed in two tasks is stepped through once').toBeAttached();
        const body = (await widget.locator('[data-widget-body]').boundingBox())!;
        expect([Math.round(body.width), Math.round(body.height)], 'a new widget holds exactly one 720×540 slide').toEqual([720, 540]);
        const slide = (await widget.locator('[data-e2e="theory-open"] > div > div').boundingBox())!;
        expect([Math.round(slide.width), Math.round(slide.height)], 'the slide fills the body, no strips at the sides').toEqual([720, 540]);
        const controls = widget.getByRole('button', { name: 'Следующий слайд' });
        await expect(controls, 'the controls appear only on hover (always on a touch screen, as headless reports)')
            .toHaveClass(/(^| )opacity-0( |$).*group-hover\/slide:opacity-100.*\[@media\(hover:none\)\]:opacity-100/);
        await controls.click();
        await expect(widget.getByText('2/3')).toBeAttached();
        await widget.getByRole('button', { name: 'Все слайды' }).click();

        await widget.locator('select').selectOption({ label: 'Базовая теория' });
        await expect(widget.getByRole('button').filter({ hasText: 'Системы счисления' })).toHaveCount(1);
        await expect(widget.getByText('Дороги', { exact: true })).toHaveCount(0);
    } finally {
        await page.getByTitle('Удалить виджет').last().click();
        await expect(widgets).toHaveCount(before);
    }
});

test('the problem widget is the solve page, stays in step for tutor and student and runs the shared code', async ({ page, browser }) => {
    test.setTimeout(150_000);
    await signIn(page, TEACHER);
    const { students } = await api(page, 'GET', '/users/students');
    const boris = students.find((s: { login: string }) => s.login === BORIS.login);
    const { id: lessonId } = await api(page, 'POST', '/api/lessons', { student_id: boris.id });
    await api(page, 'POST', '/api/lessons/homework', { student_id: boris.id, task: 2, variation: 1, level: 1, problem: 1 });
    const problemId = (await api(page, 'GET', `/users/${boris.id}/progress`))
        .userProgress.tasks['2'].variations['1'].levels.lvl1.problems[0].id as number;
    const student = await browser.newPage();

    try {
        await open(page, '/');
        await page.getByTitle('Выбрать ученика').click();
        await page.getByRole('button', { name: BORIS.login, exact: true }).click();
        await page.locator('aside a[href="/board"]').click();
        await expect(page.locator('[data-board-online]')).toBeVisible();
        const widgets = page.locator('[data-widget]');
        const before = await widgets.count();

        await page.getByTitle('Домашнее задание: открыть список задач').click();
        const popover = page.locator('[data-e2e="homework-popover"]');
        await popover.getByRole('button', { name: '2.а.1.1' }).click();
        await expect(popover).toHaveCount(0);
        await expect(widgets).toHaveCount(before + 1);
        const widget = widgets.nth(before);

        await expect(widget.locator('[data-e2e="problem-strip"]')).toBeVisible();
        await expect(widget.locator('[data-e2e="problem-content"]')).toBeVisible();
        const aside = widget.locator('aside');
        expect(await aside.locator('.h-\\[80px\\]').evaluate((el) => el.offsetHeight), 'the same header as on the solve page').toBe(80);
        await expect(aside.getByText('Попытка номер:')).toBeVisible();
        await expect(aside.locator('.tabular-nums').filter({ hasText: /^1(\/\d+)?$/ }), 'the tutor starts on the student\'s attempt, not the last one').toBeVisible();
        await expect(aside.getByLabel('Следующая попытка'), 'no attempt past the student\'s frontier').toBeHidden();
        await expect(aside.getByRole('button', { name: 'Показать' }), 'the correct answer is held back on the board').toBeVisible();

        await signIn(student, BORIS);
        await openBoard(student);
        const seen = student.locator('[data-widget]').nth(before);
        await expect(seen.locator('[data-e2e="problem-strip"]')).toBeVisible();

        await widget.getByTitle('Аналитическое решение', { exact: true }).click();
        await expect(seen.getByTitle('Добавить файл'), 'the solution tab follows the tutor').toBeVisible();
        await seen.getByTitle('Код', { exact: true }).click();
        await expect(widget.locator('.cm-content'), 'and back for the student').toBeVisible();

        await widget.locator('.cm-content').click();
        await page.keyboard.type('print(6 * 7)');
        await expect(seen.locator('.cm-content')).toHaveText('print(6 * 7)');
        await seen.getByRole('button', { name: 'Запустить' }).click();
        await expect(seen.getByText('42', { exact: true })).toBeVisible({ timeout: 90_000 });
        await expect(widget.getByText('42', { exact: true }), 'the output reaches the tutor too').toBeVisible();
        await expect.poll(async () => {
            const { problems } = await api(page, 'POST', '/api/problems/batch', { problem_ids: [problemId], user_id: boris.id });
            return problems[problemId][0].content.userSolutions.code;
        }, { timeout: 10_000 }).toBe('print(6 * 7)');

        await widget.getByTitle('Выбрать задание, вариацию и уровень').click();
        await widget.locator('select').first().selectOption({ label: '1. Дороги' });
        await expect(seen.getByLabel('Задача 2', { exact: true })).toBeVisible();
        await seen.getByLabel('Задача 2', { exact: true }).click();
        await expect(widget.locator('[data-current-problem]').getByLabel('Задача 2', { exact: true }), 'the problem follows the student').toBeVisible();
    } finally {
        await student.close();
        const { problems } = await api(page, 'POST', '/api/problems/batch', { problem_ids: [problemId], user_id: boris.id });
        const stamp = problems[problemId]?.[0]?.content?.userSolutions?.codeUpdatedAt;
        if (stamp) await api(page, 'POST', `/api/problems/${problemId}/code?student_id=${boris.id}`, { attempt_position: 1, code: '', base_updated_at: stamp });
        while ((await page.locator('[data-widget]').count()) > 0) await page.getByTitle('Удалить виджет').last().click();
        await api(page, 'DELETE', `/api/lessons/${lessonId}`);
    }
});

test('the tutor brings the student to their view and can hold them there', async ({ page, browser }) => {
    await signIn(page, TEACHER);
    await openBoard(page);
    const student = await browser.newPage();
    const zoom = async (p: Page) => Number((await p.getByTitle('Текущий масштаб (зум) холста').textContent())!.replace('%', ''));
    // Рабочие области учителя и ученика чуть разные, поэтому масштаб совпадает с точностью до вписывания.
    const ratio = async () => Math.abs(Math.log((await zoom(student)) / (await zoom(page))));
    const zoomBy = async (p: Page, dy: number) => {
        const box = (await p.locator('canvas').first().boundingBox())!;
        await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await p.keyboard.down('Control');
        await p.mouse.wheel(0, dy);
        await p.keyboard.up('Control');
    };
    try {
        await signIn(student, ANYA);
        await openBoard(student);
        await expect(student.getByRole('button', { name: 'Перенести ученика к себе' }), 'only the tutor has the buttons').toHaveCount(0);

        await zoomBy(page, -200);
        await expect.poll(ratio).toBeGreaterThan(1);
        await page.getByRole('button', { name: 'Перенести ученика к себе' }).click();
        await expect.poll(ratio, 'the student sees what the tutor sees').toBeLessThan(0.15);
        await zoomBy(student, 200);
        await expect.poll(ratio, 'after a bring the student moves freely').toBeGreaterThan(1);

        await page.locator('[data-e2e="hold-view"]').click();
        await expect(student.locator('[data-e2e="view-held"]')).toBeVisible();
        await expect.poll(ratio).toBeLessThan(0.15);
        await zoomBy(student, 300);
        await expect.poll(ratio, 'a held student cannot zoom').toBeLessThan(0.15);
        await zoomBy(page, 300);
        await expect.poll(async () => (await zoom(page)) < 60).toBe(true);
        await expect.poll(ratio, 'the held view follows the tutor').toBeLessThan(0.15);

        await page.locator('[data-e2e="hold-view"]').click();
        await expect(student.locator('[data-e2e="view-held"]')).toHaveCount(0);
        await zoomBy(student, -300);
        await expect.poll(ratio, 'released, the student zooms again').toBeGreaterThan(1);
    } finally {
        await student.close();
    }
});

test('a cursor off the screen shows at the edge and a click goes to it', async ({ page, browser }) => {
    await signIn(page, TEACHER);
    await openBoard(page);
    const student = await browser.newPage();
    try {
        await signIn(student, ANYA);
        await openBoard(student);
        const seen = (await student.locator('canvas').first().boundingBox())!;
        await student.mouse.move(seen.x + 300, seen.y + 300);
        await student.mouse.move(seen.x + 310, seen.y + 310);
        const edge = page.locator('[data-e2e="peer-cursor-edge"]');
        await expect(page.locator('[data-e2e="peer-cursor"]')).toHaveCount(1);
        await expect(edge).toHaveCount(0);

        const box = (await page.locator('canvas').first().boundingBox())!;
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        for (let i = 0; i < 6; i++) await page.mouse.wheel(1000, 0);
        await expect(edge).toHaveCount(1);
        const marker = (await edge.boundingBox())!;
        expect(marker.x, 'the student is to the left, so the marker sits on the left edge').toBeLessThan(box.x + 40);
        await edge.click();
        await expect(edge).toHaveCount(0);
        await expect(page.locator('[data-e2e="peer-cursor"]')).toHaveCount(1);
    } finally {
        await student.close();
    }
});

test('the task widget is the task page: tooltips open beside it and a condition opens its problems', async ({ page }) => {
    await signIn(page, TEACHER);
    await openBoard(page);
    const widgets = page.locator('[data-widget]');
    const before = await widgets.count();
    try {
        await page.getByRole('button', { name: 'Задание', exact: true }).click();
        await expect(widgets).toHaveCount(before + 1);
        const widget = widgets.nth(before);
        await expect(widget.getByText('Дороги', { exact: true })).toBeVisible();
        // Много событий колеса за кадр сводятся к одному сдвигу, и виджет встаёт на место в том же кадре, что и холст.
        const shift = await page.evaluate(async () => {
            const frame = document.querySelectorAll('[data-widget]');
            const last = frame[frame.length - 1];
            const canvas = document.querySelector('canvas')!;
            const x0 = last.getBoundingClientRect().x;
            for (let i = 0; i < 10; i++) canvas.dispatchEvent(new WheelEvent('wheel', { deltaX: 10, deltaY: 0, bubbles: true, cancelable: true }));
            const before = x0 - last.getBoundingClientRect().x;
            await new Promise((done) => requestAnimationFrame(done));
            return { before, after: x0 - last.getBoundingClientRect().x };
        });
        expect(shift.before, 'nothing moves until the frame').toBe(0);
        expect(Math.round(shift.after), 'widgets move in the same frame as the canvas, no wobble').toBe(100);
        await expect(page.locator('[data-widget-tip]')).toHaveCount(0);

        await widget.getByRole('button', { name: 'Графы', exact: true }).hover();
        const tip = page.locator('[data-widget-tip]');
        await expect(tip).toBeVisible();
        await expect(tip.getByText('Графы').first()).toBeVisible();
        const [w, t] = [(await widget.boundingBox())!, (await tip.boundingBox())!];
        expect(t.x, 'the tooltip is a widget to the right').toBeGreaterThan(w.x + w.width);
        await page.mouse.move(5, 5);
        await expect(tip).toHaveCount(0);

        const zoomLabel = page.getByTitle('Текущий масштаб (зум) холста');
        const zoomBefore = await zoomLabel.textContent();
        await widget.getByRole('button', { name: 'Сумма дорог', exact: true }).click();
        await expect(widgets).toHaveCount(before + 2);
        const problem = widgets.nth(before + 1);
        const [taskBox, problemBox] = [(await widget.boundingBox())!, (await problem.boundingBox())!];
        expect(Math.round(problemBox.x), 'the problem opens right under the task widget').toBe(Math.round(taskBox.x));
        expect(problemBox.y).toBeGreaterThan(taskBox.y + taskBox.height);
        expect(problemBox.y).toBeLessThan(taskBox.y + taskBox.height + 40);
        await expect(zoomLabel, 'the view stays where it was').toHaveText(zoomBefore!);
        await expect(problem.locator('[data-e2e="problem-filter"]')).toContainText('Сумма дорог');
        await expect(problem.locator('[data-e2e="filtered-out"]'), 'the other two problems of level 1 are greyed out').toHaveCount(2);
        await expect(problem.getByLabel('Задача 1', { exact: true }), 'the tagged problem stays reachable').toBeVisible();

        await widget.getByRole('button', { name: 'Графы', exact: true }).click();
        await expect(widgets, 'the same problem widget takes the next pick').toHaveCount(before + 2);
        await expect(problem.locator('[data-e2e="problem-filter"]')).toContainText('Графы');

        await problem.getByRole('button', { name: 'Снять отбор' }).click();
        await expect(problem.locator('[data-e2e="filtered-out"]')).toHaveCount(0);
        await expect(widget.getByRole('button', { name: /Скрыть от студентов|Удалить вариацию|Темы и условия/ }), 'no tutor tools in the widget').toHaveCount(0);
        await expect(widget.getByRole('button', { name: 'Вариация' })).toHaveCount(0);
    } finally {
        while ((await widgets.count()) > before) await page.getByTitle('Удалить виджет').last().click();
    }
});
