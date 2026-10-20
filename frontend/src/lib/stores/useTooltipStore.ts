import { create } from 'zustand';
import {
    TooltipBlock,
    TooltipRecord,
    TooltipSubjectType,
    deleteTooltip,
    fetchTooltips,
    saveTooltip,
    setTooltipHidden,
} from '@/lib/utils/api';
import { isBlockBodyEmpty } from '@/lib/utils/richText';

export type TooltipTaskType = 'analytical' | 'spreadsheet' | 'code';

export interface TooltipLevelStats {
    level: number;
    passed: boolean;
    problems: [number, number];
    controls: [number, number];
}

export type TooltipProgress =
    | { kind: 'fraction'; value: number; medal?: number; levels?: TooltipLevelStats[] }
    | { kind: 'count'; solved: number; total: number; caption?: string }
    | { kind: 'binary'; done: boolean };

export interface TooltipSubject {
    type: TooltipSubjectType;
    key: string;
    label: string;
    title: string;
    taskType: TooltipTaskType;
    progress?: TooltipProgress;
}

export interface TooltipEntry {
    blocks: TooltipBlock[];
    isHidden: boolean;
}

interface TooltipStore {
    entries: Record<string, TooltipEntry>;
    loaded: boolean;
    active: TooltipSubject | null;
    side: 'left' | 'right';
    editing: boolean;
    pinned: boolean;
    hydrate: (records: TooltipRecord[]) => void;
    load: () => Promise<void>;
    save: (subject: TooltipSubject, blocks: TooltipBlock[]) => Promise<boolean>;
    setHidden: (subject: TooltipSubject, isHidden: boolean) => Promise<boolean>;
    remove: (subject: TooltipSubject) => Promise<boolean>;
    show: (subject: TooltipSubject, side: 'left' | 'right') => void;
    hide: () => void;
    setEditing: (editing: boolean) => void;
    setPinned: (pinned: boolean) => void;
}

export function entryKey(type: TooltipSubjectType, key: string): string {
    return `${type}:${key}`;
}

export function cleanBlocks(blocks: TooltipBlock[]): TooltipBlock[] {
    return blocks
        .map((block) => ({ ...block, title: block.title.trim() }))
        .filter((block) => block.title || !isBlockBodyEmpty(block));
}

function withoutKey(entries: Record<string, TooltipEntry>, key: string) {
    const next = { ...entries };
    delete next[key];
    return next;
}

let pinKeyHeld = false;

export function setPinKeyHeld(held: boolean) {
    pinKeyHeld = held;
}

export const useTooltipStore = create<TooltipStore>((set, get) => ({
    entries: {},
    loaded: false,
    active: null,
    side: 'right',
    editing: false,
    pinned: false,
    hydrate: (records: TooltipRecord[]) => {
        const entries: Record<string, TooltipEntry> = {};
        records.forEach((record) => {
            entries[entryKey(record.subject_type, record.subject_key)] = {
                blocks: record.blocks,
                isHidden: record.is_hidden,
            };
        });
        set({ entries, loaded: true });
    },
    load: async () => {
        useTooltipStore.getState().hydrate(await fetchTooltips());
    },
    save: async (subject, blocks) => {
        const record = await saveTooltip(subject.type, subject.key, cleanBlocks(blocks));
        if (!record) return false;
        const key = entryKey(subject.type, subject.key);
        set((state) => ({
            entries: record.blocks.length === 0
                ? withoutKey(state.entries, key)
                : { ...state.entries, [key]: { blocks: record.blocks, isHidden: record.is_hidden } },
        }));
        return true;
    },
    setHidden: async (subject, isHidden) => {
        const ok = await setTooltipHidden(subject.type, subject.key, isHidden);
        if (!ok) return false;
        const key = entryKey(subject.type, subject.key);
        set((state) => {
            const entry = state.entries[key];
            if (!entry) return {};
            return { entries: { ...state.entries, [key]: { ...entry, isHidden } } };
        });
        return true;
    },
    remove: async (subject) => {
        const ok = await deleteTooltip(subject.type, subject.key);
        if (!ok) return false;
        set((state) => ({ entries: withoutKey(state.entries, entryKey(subject.type, subject.key)) }));
        return true;
    },
    show: (subject, side) => set({ active: subject, side, editing: false, pinned: pinKeyHeld }),
    hide: () => {
        const { editing, pinned } = get();
        if (editing || pinned) return;
        set({ active: null });
    },
    setEditing: (editing) => set({ editing }),
    setPinned: (pinned) => set({ pinned }),
}));

let openTimer: ReturnType<typeof setTimeout> | null = null;
let closeTimer: ReturnType<typeof setTimeout> | null = null;

const OPEN_DELAY_MS = 250;
const CLOSE_DELAY_MS = 200;

function clearOpenTimer() {
    if (openTimer) {
        clearTimeout(openTimer);
        openTimer = null;
    }
}

export function keepTooltip() {
    if (closeTimer) {
        clearTimeout(closeTimer);
        closeTimer = null;
    }
}

export function requestTooltip(subject: TooltipSubject, side: 'left' | 'right') {
    const { active, editing, pinned } = useTooltipStore.getState();
    if (editing || pinned) return;
    keepTooltip();
    clearOpenTimer();
    if (active && active.type === subject.type && active.key === subject.key) return;
    const delay = active ? 0 : OPEN_DELAY_MS;
    openTimer = setTimeout(() => {
        openTimer = null;
        useTooltipStore.getState().show(subject, side);
    }, delay);
}

export function releaseTooltip() {
    clearOpenTimer();
    keepTooltip();
    closeTimer = setTimeout(() => {
        closeTimer = null;
        useTooltipStore.getState().hide();
    }, CLOSE_DELAY_MS);
}

export function closeTooltipNow() {
    clearOpenTimer();
    keepTooltip();
    useTooltipStore.setState({ active: null, editing: false, pinned: false });
}

export function useTooltipEntry(type: TooltipSubjectType | null, key: string | null): TooltipEntry | null {
    return useTooltipStore((state) =>
        type && key ? state.entries[entryKey(type, key)] ?? null : null,
    );
}
