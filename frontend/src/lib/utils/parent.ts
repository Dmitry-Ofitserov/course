const MONTHS_SHORT = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];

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

export function formatMoment(iso: string | null, today: Date = new Date()): string {
    if (!iso) return '';
    const date = new Date(iso);
    const pad = (n: number) => String(n).padStart(2, '0');
    const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
    return `${formatDay(day, today)}, ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
