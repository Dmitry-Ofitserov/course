import { conditionFileUrl, fetchConditionFileNames, resolveConditionFiles } from '@/lib/utils/api';
import type { MountedFile } from './pythonRunner';

const DOTTED_TOKEN = /[0-9A-Za-zА-Яа-яЁё]+(?:\.[0-9A-Za-zА-Яа-яЁё]+)+/g;
const COORDINATE_NAME = /^\d{1,2}\.[а-яёa-z]\.\d\.\d{1,2}\.\d{1,2}(\.\d{1,2})?(\.[a-z])?(\.[a-z0-9]{1,6})?$/i;

const CATALOG_TTL_MS = 20_000;

const cache = new Map<string, ArrayBuffer>();

let catalog: string[] = [];
let catalogAt = 0;
let catalogRequest: Promise<string[]> | null = null;

export async function conditionCatalog(): Promise<string[]> {
    if (Date.now() - catalogAt < CATALOG_TTL_MS) return catalog;
    if (!catalogRequest) {
        catalogRequest = fetchConditionFileNames()
            .then((names) => {
                catalog = names;
                catalogAt = Date.now();
                return names;
            })
            .catch(() => catalog)
            .finally(() => { catalogRequest = null; });
    }
    return catalogRequest;
}

export interface ConditionCheck {
    requested: string;
    name: string;
    ok: boolean;
    suggestions: string[];
}

export async function checkConditionNames(names: string[]): Promise<ConditionCheck[]> {
    if (!names.length) return [];
    const { files, missing } = await resolveConditionFiles(names);
    const found = new Map(files.map((file) => [file.requested, file.name]));
    const gaps = new Map(missing.map((gap) => [gap.requested, gap.suggestions]));
    return names.map((requested) => {
        const key = requested.toLowerCase();
        const name = found.get(key);
        return name
            ? { requested, name, ok: true, suggestions: [] }
            : { requested, name: requested, ok: false, suggestions: gaps.get(key) ?? [] };
    });
}

export interface MountNote {
    stream: 'info' | 'err';
    text: string;
}

export function conditionNamesIn(code: string): string[] {
    const found = code.match(DOTTED_TOKEN) ?? [];
    return [...new Set(found.filter((token) => COORDINATE_NAME.test(token)))];
}

async function bytesOf(file: { filename: string; name: string }): Promise<ArrayBuffer | null> {
    const cached = cache.get(file.filename);
    if (cached) return cached;
    try {
        const res = await fetch(conditionFileUrl(file), { credentials: 'include' });
        if (!res.ok) return null;
        const bytes = await res.arrayBuffer();
        cache.set(file.filename, bytes);
        return bytes;
    } catch {
        return null;
    }
}

export async function loadConditionMounts(code: string): Promise<{ files: MountedFile[]; notes: MountNote[] }> {
    const names = conditionNamesIn(code);
    if (!names.length) return { files: [], notes: [] };

    const spellings = new Map<string, string[]>();
    for (const name of names) {
        const key = name.toLowerCase();
        spellings.set(key, [...(spellings.get(key) ?? []), name]);
    }

    const { files, missing } = await resolveConditionFiles(names);
    const notes: MountNote[] = [];
    const mounted: MountedFile[] = [];

    for (const file of files) {
        const bytes = await bytesOf(file);
        if (!bytes) {
            notes.push({ stream: 'err', text: `Не удалось скачать файл ${file.name}\n` });
            continue;
        }
        const aliases = new Set([file.name, ...(spellings.get(file.requested) ?? [])]);
        for (const name of aliases) mounted.push({ name, bytes });
    }
    for (const gap of missing) {
        const hint = gap.suggestions.length ? ` Есть: ${gap.suggestions.join(', ')}` : '';
        notes.push({ stream: 'err', text: `Файл ${gap.requested} не найден.${hint}\n` });
    }
    if (mounted.length) {
        const shown = [...new Set(files.map((f) => f.name))];
        notes.unshift({ stream: 'info', text: `Подключены файлы: ${shown.join(', ')}\n` });
    }
    return { files: mounted, notes };
}
