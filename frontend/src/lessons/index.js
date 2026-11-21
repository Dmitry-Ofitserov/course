// Ключ урока «набор-урок» (например, 15a1-code) → модуль набора. Новый набор уроков: файл рядом и строка здесь.
const SETS = {
    '15a1': () => import('./task15a1'),
    '15a2': () => import('./task15a2'),
    '15a3': () => import('./task15a3'),
};

export async function loadLesson(key) {
    const load = SETS[String(key).split('-')[0]];
    if (!load) return null;
    const [engine, set] = await Promise.all([import('./engine'), load()]);
    const lesson = set.lessons[key];
    return lesson ? { lesson, mount: engine.mountLesson } : null;
}
