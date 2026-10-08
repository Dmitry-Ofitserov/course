const MONTHS_SHORT = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];

const MONTHS_FULL = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];

export function isParentPage(pathname: string | null): boolean {
    return !!pathname && pathname.startsWith('/p/');
}

export function parentUrl(token: string): string {
    return `${window.location.origin}/p/${token}`;
}

export function formatDay(iso: string | null, today: Date = new Date()): string {
    if (!iso) return '';
    const parts = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
    if (!parts) return '';
    const [, year, month, day] = parts;
    const base = `${parseInt(day)} ${MONTHS_SHORT[parseInt(month) - 1]}`;
    return parseInt(year) === today.getFullYear() ? base : `${base} ${year}`;
}

export function formatLongDay(iso: string | null, today: Date = new Date()): string {
    const parts = iso ? /^(\d{4})-(\d{2})-(\d{2})/.exec(iso) : null;
    if (!parts) return '';
    const [, year, month, day] = parts;
    const base = `${parseInt(day)} ${MONTHS_FULL[parseInt(month) - 1]}`;
    return parseInt(year) === today.getFullYear() ? base : `${base} ${year}`;
}

export function formatMoment(iso: string | null, today: Date = new Date()): string {
    if (!iso) return '';
    const date = new Date(iso);
    const pad = (n: number) => String(n).padStart(2, '0');
    const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
    return `${formatDay(day, today)}, ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

const GOAL_HUES: [number, number][] = [[0, 2], [0.45, 8], [0.75, 48], [1, 146]];

export function goalHue(ratio: number): number {
    const t = Math.min(1, Math.max(0, ratio));
    for (let i = 1; i < GOAL_HUES.length; i++) {
        const [x0, h0] = GOAL_HUES[i - 1];
        const [x1, h1] = GOAL_HUES[i];
        if (t <= x1) return h0 + ((t - x0) / (x1 - x0)) * (h1 - h0);
    }
    return GOAL_HUES[GOAL_HUES.length - 1][1];
}
