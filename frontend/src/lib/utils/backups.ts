import { apiFetch } from '@/lib/utils/api';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8000';
const BASE = `${API_BASE_URL}/api/backups`;

export type BackupKind = 'daily' | 'manual' | 'pre_restore' | 'uploaded';

export interface BackupItem {
    key: string;
    section: string;
    title: string;
}

export interface BackupMeta {
    id: string;
    kind: BackupKind;
    title: string | null;
    author: string | null;
    createdAt: string;
    sourceCreatedAt?: string | null;
    migration: string | null;
    sections: string[];
    items: BackupItem[];
    size: number;
    rows: number;
    files: number | null;
}

export interface DiffCounts {
    added: number;
    removed: number;
    changed: number;
}

export interface BackupDiff {
    items: Record<string, DiffCounts>;
    extra: BackupItem[];
    total: DiffCounts;
}

export interface CatalogSection {
    key: string;
    title: string;
    items: { key: string; title: string }[];
}

export interface RestoreResult {
    written: number;
    deleted: number;
    skipped: number;
    skippedTables: Record<string, number>;
    files: number;
    warnings: string[];
    safetyBackup: string | null;
}

export interface BackupList {
    backups: BackupMeta[];
    dailyHour: number;
    keep: Record<string, number>;
}

export const SECTION_TITLES: Record<string, string> = {
    tasks: 'Задания',
    home: 'Главная',
    topics: 'Темы',
    theory: 'Теория',
    tests: 'Тесты',
    students: 'Ученики',
    settings: 'Настройки',
};

export const SECTION_ORDER = Object.keys(SECTION_TITLES);

export function diffTotal(counts: DiffCounts | undefined | null): number {
    return counts ? counts.added + counts.removed + counts.changed : 0;
}

async function failure(res: Response, fallback: string): Promise<Error> {
    try {
        const body = await res.json();
        if (typeof body?.detail === 'string') return new Error(body.detail);
    } catch {}
    return new Error(`${fallback} (${res.status})`);
}

async function request<T>(path: string, init: RequestInit, fallback: string): Promise<T> {
    const res = await apiFetch(`${BASE}${path}`, { ...init, view: 'live' });
    if (!res.ok) throw await failure(res, fallback);
    return res.json();
}

const JSON_HEADERS = { 'Content-Type': 'application/json' };

export function fetchBackups(): Promise<BackupList> {
    return request('', {}, 'Не удалось загрузить список копий');
}

export function fetchBackupCatalog(): Promise<{ sections: CatalogSection[] }> {
    return request('/catalog', {}, 'Не удалось загрузить состав');
}

export function fetchBackupDiffs(): Promise<Record<string, DiffCounts>> {
    return request('/diffs', {}, 'Не удалось сравнить копии');
}

export function fetchBackupDiff(id: string): Promise<BackupDiff> {
    return request(`/${id}/diff`, {}, 'Не удалось сравнить копию');
}

export function createBackup(keys: string[] | null, title: string | null): Promise<BackupMeta> {
    return request(
        '',
        { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ keys, title }) },
        'Не удалось создать копию',
    );
}

export function restoreBackup(id: string, keys: string[]): Promise<RestoreResult> {
    return request(
        `/${id}/restore`,
        { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ keys }) },
        'Не удалось восстановить',
    );
}

export async function deleteBackup(id: string): Promise<void> {
    await request(`/${id}`, { method: 'DELETE' }, 'Не удалось удалить копию');
}

export function uploadBackup(file: File): Promise<BackupMeta> {
    const form = new FormData();
    form.append('file', file);
    return request('/upload', { method: 'POST', body: form }, 'Не удалось загрузить файл');
}

export async function downloadBackup(id: string): Promise<void> {
    const res = await apiFetch(`${BASE}/${id}/download`, { view: 'live' });
    if (!res.ok) throw await failure(res, 'Не удалось скачать копию');
    const url = URL.createObjectURL(await res.blob());
    const link = document.createElement('a');
    link.href = url;
    link.download = `backup-${id}.tar.gz`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
