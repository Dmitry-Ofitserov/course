export function remaining(at: string | number | Date, now: number): string {
    const left = new Date(at).getTime() - now;
    if (!Number.isFinite(left) || left <= 0) return 'скоро';
    const minutes = Math.floor(left / 60_000);
    const days = Math.floor(minutes / 1440);
    const hours = Math.floor((minutes % 1440) / 60);
    const mins = minutes % 60;
    if (days > 0) return `${days}д ${hours}ч`;
    if (hours > 0) return `${hours}ч ${mins}м`;
    return `${mins}м`;
}
