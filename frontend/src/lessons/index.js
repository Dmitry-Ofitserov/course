// Урок → его модуль. Новые уроки - по файлу на урок в папке задания (15a/15a2-xy.js, export var lesson) и строка в LESSON_FILES.
// Старые наборы (весь уровень в одном файле, export var lessons) - в SETS по префиксу ключа.
export const LESSON_FILES = {
    '15a2-xy': () => import('./15a/15a2-xy'),
    '15a2-start': () => import('./15a/15a2-start'),
    '15a2-del': () => import('./15a/15a2-del'),
    '15a2-seg': () => import('./15a/15a2-seg'),
    '15a2-and': () => import('./15a/15a2-and'),
    '15a3-xyz': () => import('./15a/15a3-xyz'),
    '15a3-false': () => import('./15a/15a3-false'),
    '15a3-own': () => import('./15a/15a3-own'),
    '15a3-big': () => import('./15a/15a3-big'),
    '15a3-count': () => import('./15a/15a3-count'),
    '15a3-any': () => import('./15a/15a3-any'),
};
const SETS = {
    '15a1': () => import('./task15a1'),
};

export async function loadLesson(key) {
    const one = LESSON_FILES[key];
    if (one) {
        const [engine, mod] = await Promise.all([import('./engine'), one()]);
        return mod.lesson ? { lesson: mod.lesson, mount: engine.mountLesson } : null;
    }
    const load = SETS[String(key).split('-')[0]];
    if (!load) return null;
    const [engine, set] = await Promise.all([import('./engine'), load()]);
    const lesson = set.lessons[key];
    return lesson ? { lesson, mount: engine.mountLesson } : null;
}
