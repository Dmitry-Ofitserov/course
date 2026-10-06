export function formatPercent(value: number, digits = 0, reachesFull = false): string {
    if (value >= 1) return '100%';
    const fixed = (Math.max(0, value) * 100).toFixed(digits);
    if (Number(fixed) < 100) return `${fixed}%`;
    if (reachesFull) return '100%';
    return `${(100 - 10 ** -digits).toFixed(digits)}%`;
}
