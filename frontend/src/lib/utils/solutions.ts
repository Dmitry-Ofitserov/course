import type { CorrectSolutions, SpreadsheetEntry } from '@/lib/utils/api';
import type { AnalyticalPage } from '@/lib/utils/richPage';

export function isHiddenItem(item: AnalyticalPage | SpreadsheetEntry): boolean {
    return typeof item === 'object' && item !== null && item.hidden === true;
}

export function spreadsheetName(entry: SpreadsheetEntry): string {
    return typeof entry === 'string' ? entry : entry.name;
}

const API_URL = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8000';
export const GUEST_SOLUTIONS_BASE = `${API_URL}/uploads/guest-solutions`;

export function spreadsheetUrl(entry: SpreadsheetEntry, base: string): string {
    const guest = typeof entry === 'object' && entry !== null && entry.guest === true;
    return `${guest ? GUEST_SOLUTIONS_BASE : base}/${spreadsheetName(entry)}`;
}

export function codeTabCount(codes: string[]): number {
    return Math.max(1, codes.length);
}

export function withCode(codes: string[], index: number, value: string): string[] {
    const next = Array.from({ length: Math.max(codes.length, index + 1) }, (_, i) => codes[i] ?? '');
    next[index] = value;
    return next;
}

export function visibleToStudents(solutions: CorrectSolutions) {
    return {
        code: Array.from({ length: codeTabCount(solutions.code) }, (_, i) => (solutions.code[i] ?? '').trim() !== ''),
        analytical: solutions.analytical.some((page) => !isHiddenItem(page)),
        spreadsheet: solutions.spreadsheet.some((entry) => !isHiddenItem(entry)),
    };
}

export function toggleSpreadsheet(entries: SpreadsheetEntry[], name: string): SpreadsheetEntry[] {
    return entries.map((entry) =>
        spreadsheetName(entry) === name ? { name, hidden: !isHiddenItem(entry) } : entry,
    );
}
