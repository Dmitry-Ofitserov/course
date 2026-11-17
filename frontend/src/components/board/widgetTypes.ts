import { BookOpen, ClipboardList, LayoutList, ListChecks, SquareTerminal, type LucideIcon } from 'lucide-react';
import type { CompletionData } from '@/lib/stores/useProgressStore';
import { medalTarget } from '@/lib/utils/level';
import { newId } from '@/lib/utils/newId';

export type WidgetKind = 'problem' | 'theory' | 'test' | 'python' | 'task';

// Задачи уровня с выбранной темой или условием; остальные видны, но недоступны.
export interface ProblemFilter {
    kind: 'topic' | 'tag';
    id: number;
    title: string;
    problems: number[];
}

export interface ProblemWidgetState {
    task: number;
    variation: number;
    level: number;
    problem: number;
    attempt: number | null;
    rev?: number;
    tab?: 'theory' | 'code' | 'analytical' | 'spreadsheet';
    collapsed?: 'top' | 'bottom' | null;
    filter?: ProblemFilter;
}

export interface TaskWidgetState {
    task: number;
    linked?: string;
}

export interface TheoryWidgetState {
    taskId: number | null;
    slide: number | null;
}

export interface TestWidgetState {
    testId: number | null;
    task: number;
    rev?: number;
}

export type PythonWidgetState = Record<string, never>;

export interface WidgetStates {
    problem: ProblemWidgetState;
    theory: TheoryWidgetState;
    test: TestWidgetState;
    python: PythonWidgetState;
    task: TaskWidgetState;
}

export type WidgetRect = { x: number; y: number; w: number; h: number };

export type WidgetObj = {
    [K in WidgetKind]: WidgetRect & { id: string; type: 'widget'; kind: K; state: WidgetStates[K]; code?: string; secret?: boolean };
}[WidgetKind];

export type WidgetPatch = Partial<WidgetRect> & { state?: WidgetObj['state']; secret?: boolean };

export interface WidgetProps<K extends WidgetKind> {
    state: WidgetStates[K];
    onState: (state: WidgetStates[K]) => void;
    secret?: boolean;
    onSpawn?: (state: WidgetStates[K]) => void;
}

export const SECRET_KINDS: WidgetKind[] = ['problem', 'test'];

export const SECRET_TYPE = 'secret';

export function secretFiles<F extends { name: string }>(files: F[] | undefined): F[] {
    return (files ?? []).map((file, index) => {
        const dot = file.name.lastIndexOf('.');
        const ext = dot > 0 ? file.name.slice(dot) : '';
        return { ...file, name: `файл${index ? `_${index + 1}` : ''}${ext}` };
    });
}

export const WIDGET_KINDS: WidgetKind[] = ['problem', 'task', 'theory', 'test', 'python'];

export const WIDGET_LABELS: Record<WidgetKind, string> = {
    problem: 'Задача',
    theory: 'Теория',
    test: 'Вариант ЕГЭ',
    python: 'Python',
    task: 'Задание',
};

export const WIDGET_ICONS: Record<WidgetKind, LucideIcon> = {
    problem: ListChecks,
    theory: BookOpen,
    test: ClipboardList,
    python: SquareTerminal,
    task: LayoutList,
};

const WIDGET_HEADER_H = 32;
const WIDGET_BORDER = 1;
const SLIDE = { w: 720, h: 540 };

export const WIDGET_SIZES: Record<WidgetKind, { w: number; h: number }> = {
    problem: { w: 1200, h: 800 },
    theory: { w: SLIDE.w + 2 * WIDGET_BORDER, h: WIDGET_HEADER_H + SLIDE.h + 2 * WIDGET_BORDER },
    test: { w: 860, h: 600 },
    python: { w: 760, h: 560 },
    task: { w: 1000, h: 400 },
};

export const TIP_GAP = 24;

export const WIDGET_MIN = { w: 360, h: 260 };

export const WIDGET_SELECT = 'h-7 min-w-0 max-w-[16rem] rounded-md border border-gray-300 bg-white px-1 text-sm text-gray-800';

export const WIDGET_NAV_BUTTON = 'w-7 h-7 shrink-0 flex items-center justify-center rounded-md border border-gray-300 bg-white text-gray-600 hover:bg-gray-100 disabled:opacity-30 disabled:pointer-events-none';

export function numericKeys(record: object | undefined): number[] {
    return Object.keys(record ?? {})
        .map(Number)
        .filter((n) => !Number.isNaN(n))
        .sort((a, b) => a - b);
}

export function problemStart(completion: CompletionData | null, task?: number): ProblemWidgetState {
    const tasks = completion?.tasks ?? {};
    const taskId = task ?? numericKeys(tasks)[0] ?? 1;
    const variations = tasks[taskId]?.variations ?? {};
    const keys = numericKeys(variations);
    const variation = keys.find((v) => !variations[v]?.is_hidden) ?? keys[0] ?? 1;
    const target = variations[variation] ? medalTarget(variations[variation]) : { level: 1, position: 1 };
    return { task: taskId, variation, level: target.level, problem: target.position, attempt: null };
}

export function newWidget(kind: WidgetKind, cx: number, cy: number, completion: CompletionData | null, secret = false): WidgetObj {
    const { w, h } = WIDGET_SIZES[kind];
    const base = { id: newId(), type: 'widget' as const, x: cx - w / 2, y: cy - h / 2, w, h, ...(secret && SECRET_KINDS.includes(kind) ? { secret: true } : {}) };
    if (kind === 'theory') return { ...base, kind, state: { taskId: null, slide: null } };
    if (kind === 'test') return { ...base, kind, state: { testId: null, task: 1 } };
    if (kind === 'python') return { ...base, kind, state: {}, code: '' };
    if (kind === 'task') return { ...base, kind, state: { task: problemStart(completion).task } };
    return { ...base, kind, state: problemStart(completion) };
}
