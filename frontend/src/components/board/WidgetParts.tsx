'use client'

import { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { Code2, Eye, EyeOff, FileText, Image as ImageIcon, Table2, type LucideIcon } from 'lucide-react';
import { FileTiles } from '@/components/level-page/SolutionPanel';
import type { CodeSaveResult } from '@/lib/utils/api';

const CodeEditor = dynamic(() => import('@/components/level-page/CodeEditor'), { ssr: false });
const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8000';

export type WidgetTab = 'task' | 'code' | 'analytical' | 'spreadsheet';
type FileKind = 'analytical' | 'spreadsheet';
type Files = Record<FileKind, string[]>;

const TABS: { key: WidgetTab; Icon: LucideIcon; label: string }[] = [
    { key: 'task', Icon: FileText, label: 'Условие' },
    { key: 'code', Icon: Code2, label: 'Код' },
    { key: 'analytical', Icon: ImageIcon, label: 'Аналитическое решение' },
    { key: 'spreadsheet', Icon: Table2, label: 'Электронные таблицы' },
];

export function normalizeAnswer(value: unknown): string {
    const text = String(value ?? '').trim();
    const number = Number(text);
    return text !== '' && !Number.isNaN(number) ? String(number) : text;
}

export function sameAnswers(a: unknown[], b: unknown[]): boolean {
    const length = Math.max(a.length, b.length);
    return Array.from({ length }).every((_, i) => normalizeAnswer(a[i]) === normalizeAnswer(b[i]));
}

export function hasAnswer(answer: unknown[] | undefined): boolean {
    return (answer ?? []).some((v) => String(v ?? '').trim() !== '');
}

export function WidgetEmpty({ text }: { text: string }) {
    return <div className="h-full flex items-center justify-center p-4 text-sm text-gray-400 text-center">{text}</div>;
}

export function AnswerFields({
    count,
    value,
    onChange,
    disabled = false,
    correct,
}: {
    count: number;
    value: string[];
    onChange?: (value: string[]) => void;
    disabled?: boolean;
    correct?: unknown[] | null;
}) {
    const cellColor = (i: number) => {
        if (!correct?.length) return disabled ? '#f3f4f6' : '#fff';
        const given = normalizeAnswer(value[i]);
        if (given === '' && i >= correct.length) return '#f3f4f6';
        return given === normalizeAnswer(correct[i]) ? 'var(--success-light)' : 'var(--warning-light)';
    };

    const setAt = (i: number, text: string) => {
        const next = [...value];
        next[i] = text;
        onChange?.(next);
    };

    return (
        <div className={`grid gap-1 ${count > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
            {Array.from({ length: Math.max(1, count) }, (_, i) => (
                <input
                    key={i}
                    value={value[i] ?? ''}
                    onChange={(e) => setAt(i, e.target.value)}
                    readOnly={disabled}
                    placeholder={count > 1 ? `${Math.floor(i / 2) + 1}.${(i % 2) + 1}` : 'Ответ'}
                    className="w-full min-w-0 h-8 px-2 text-center text-sm rounded-md border border-gray-400 focus:outline-none focus:border-gray-800"
                    style={{ backgroundColor: cellColor(i) }}
                />
            ))}
        </div>
    );
}

export function AttemptArrow({ flipped = false }: { flipped?: boolean }) {
    return (
        <svg
            width="24"
            height="24"
            viewBox="0 0 42 46"
            style={{ fill: 'var(--type-color)', stroke: 'var(--type-color-dark)', transform: flipped ? 'scaleX(-1)' : undefined }}
        >
            <path d="M6.25 29.0674C1.25004 26.1806 1.25004 18.9639 6.25 16.0771L28 3.51953C32.9999 0.632905 39.2498 4.24132 39.25 10.0146V35.1299C39.2498 40.9032 32.9999 44.5116 28 41.625L6.25 29.0674Z" strokeWidth="5" />
        </svg>
    );
}

export function useHold() {
    const [held, setHeld] = useState(false);

    useEffect(() => {
        if (!held) return;
        const release = () => setHeld(false);
        window.addEventListener('pointerup', release);
        window.addEventListener('pointercancel', release);
        window.addEventListener('blur', release);
        return () => {
            window.removeEventListener('pointerup', release);
            window.removeEventListener('pointercancel', release);
            window.removeEventListener('blur', release);
        };
    }, [held]);

    return { held, setHeld };
}

export function HoldButton({ hold }: { hold: ReturnType<typeof useHold> }) {
    const { held, setHeld } = hold;
    return (
        <button
            onPointerDown={(e) => { if (e.button === 0) setHeld(true); }}
            onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); setHeld(true); } }}
            onKeyUp={() => setHeld(false)}
            onContextMenu={(e) => e.preventDefault()}
            title="Удерживайте, чтобы увидеть правильный ответ. Ученик его не видит"
            className={`h-7 px-2 flex items-center gap-1 rounded-md border text-xs select-none touch-none ${held ? 'bg-gray-800 border-gray-800 text-white' : 'bg-white border-gray-300 text-gray-600 hover:bg-gray-100'}`}
        >
            {held ? <Eye size={14} /> : <EyeOff size={14} />} Показать
        </button>
    );
}

export function HoldToReveal({ values }: { values: unknown[] }) {
    const hold = useHold();
    return (
        <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium">Правильный ответ</span>
                <HoldButton hold={hold} />
            </div>
            <AnswerFields count={values.length} value={values.map((v) => (hold.held ? String(v ?? '') : '•••'))} disabled />
        </div>
    );
}

export function WidgetTabButtons({ tab, onTab }: { tab: WidgetTab; onTab: (tab: WidgetTab) => void }) {
    return (
        <div className="flex shrink-0 rounded-lg border border-gray-300 overflow-hidden">
            {TABS.map(({ key, Icon, label }) => (
                <button
                    key={key}
                    onClick={() => onTab(key)}
                    title={label}
                    aria-label={label}
                    className={`h-7 px-2 flex items-center justify-center ${tab === key ? 'bg-gray-800 text-white' : 'bg-white text-gray-600 hover:bg-gray-100'}`}
                >
                    <Icon size={16} />
                </button>
            ))}
        </div>
    );
}

export function solutionFileUrl(login: string | null | undefined, filename: string): string {
    return `${API_BASE_URL}/uploads/user-solutions/${login}/${filename}`;
}

interface SolutionApi {
    saveCode: (code: string, baseUpdatedAt: string | null) => Promise<CodeSaveResult>;
    uploadFile: (kind: FileKind, file: File) => Promise<{ ok: boolean; files?: string[]; error?: string }>;
    setFiles: (kind: FileKind, files: string[]) => Promise<string[] | null>;
}

export type SolutionDraft = ReturnType<typeof useSolutionDraft>;

export function useSolutionDraft({
    contextKey,
    initialCode,
    initialCodeStamp = null,
    initialFiles,
    viewOnly,
    api,
}: {
    contextKey: string;
    initialCode: string;
    initialCodeStamp?: string | null;
    initialFiles: Files;
    viewOnly: boolean;
    api: SolutionApi;
}) {
    const [code, setCode] = useState(initialCode);
    const [savedCode, setSavedCode] = useState(initialCode);
    const [files, setFiles] = useState<Files>(initialFiles);
    const [error, setError] = useState<string | null>(null);
    const [secondsLeft, setSecondsLeft] = useState(0);
    const latest = useRef({ code, savedCode, api, viewOnly });
    const ownerKey = useRef(contextKey);
    const baseStamp = useRef(initialCodeStamp);

    useEffect(() => {
        latest.current = { code, savedCode, api, viewOnly };
    });

    useEffect(() => {
        const sameContext = ownerKey.current === contextKey;
        ownerKey.current = contextKey;
        if (sameContext && latest.current.code !== latest.current.savedCode) return;
        baseStamp.current = initialCodeStamp;
        setCode(initialCode);
        setSavedCode(initialCode);
        setError(null);
    }, [contextKey, initialCode, initialCodeStamp]);

    const filesKey = JSON.stringify(initialFiles);
    useEffect(() => {
        setFiles(initialFiles);
    }, [contextKey, filesKey]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => () => {
        const { code: current, savedCode: saved, api: prevApi, viewOnly: prevViewOnly } = latest.current;
        if (!prevViewOnly && current !== saved) prevApi.saveCode(current, baseStamp.current);
    }, [contextKey]);

    const saveCode = async () => {
        const { code: current, savedCode: saved, api: currentApi, viewOnly: currentViewOnly } = latest.current;
        if (currentViewOnly || current === saved) return;
        const result = await currentApi.saveCode(current, baseStamp.current);
        if (result.ok) {
            baseStamp.current = result.codeUpdatedAt ?? null;
            setSavedCode(current);
            setError(null);
        } else if (result.conflict) {
            setError('Код изменён в другом окне — перезагрузите виджет');
        }
    };

    const dirty = code !== savedCode;

    useEffect(() => {
        if (viewOnly || !dirty) {
            setSecondsLeft(0);
            return;
        }
        setSecondsLeft(10);
        const interval = setInterval(() => setSecondsLeft((s) => Math.max(0, s - 1)), 1000);
        const timeout = setTimeout(saveCode, 10000);
        return () => { clearInterval(interval); clearTimeout(timeout); };
    }, [code, savedCode, viewOnly]); // eslint-disable-line react-hooks/exhaustive-deps

    const upload = async (kind: FileKind, list: FileList | null) => {
        if (!list || viewOnly) return;
        setError(null);
        for (const file of Array.from(list)) {
            const res = await api.uploadFile(kind, file);
            if (res.ok && res.files) {
                const uploaded = res.files;
                setFiles((f) => ({ ...f, [kind]: uploaded }));
            } else {
                setError(res.error || 'Ошибка загрузки');
            }
        }
    };

    const persist = async (kind: FileKind, list: string[]) => {
        setFiles((f) => ({ ...f, [kind]: list }));
        const result = await api.setFiles(kind, list);
        if (result) setFiles((f) => ({ ...f, [kind]: result }));
    };

    const remove = (kind: FileKind, name: string) => persist(kind, files[kind].filter((f) => f !== name));

    const reorder = (kind: FileKind, from: number, to: number) => {
        const list = [...files[kind]];
        const [moved] = list.splice(from, 1);
        list.splice(to, 0, moved);
        persist(kind, list);
    };

    return { code, setCode, dirty, secondsLeft, saveCode, files, error, upload, remove, reorder };
}

export function SolutionBody({
    tab,
    draft,
    viewOnly,
    fileUrl,
}: {
    tab: Exclude<WidgetTab, 'task'>;
    draft: SolutionDraft;
    viewOnly: boolean;
    fileUrl: (filename: string) => string;
}) {
    if (tab === 'code') {
        return (
            <div className="h-full flex flex-col">
                {!viewOnly && (
                    <div className="shrink-0 flex justify-end px-2 py-1 border-b border-gray-100">
                        <button
                            onClick={draft.saveCode}
                            disabled={!draft.dirty}
                            className="px-3 py-0.5 rounded-lg text-white text-sm font-semibold whitespace-nowrap"
                            style={{ backgroundColor: 'var(--success)', opacity: draft.dirty ? 1 : 0.5, cursor: draft.dirty ? 'pointer' : 'default' }}
                        >
                            {draft.dirty ? `Сохранить · ${draft.secondsLeft}с` : 'Сохранено'}
                        </button>
                    </div>
                )}
                <div className="flex-1 min-h-0">
                    <CodeEditor value={draft.code} onChange={draft.setCode} readOnly={viewOnly} />
                </div>
            </div>
        );
    }

    return (
        <div className="h-full overflow-auto p-4 flex flex-col gap-3">
            {draft.error && <p className="text-sm text-red-500">{draft.error}</p>}
            <FileTiles
                type={tab}
                files={draft.files[tab]}
                viewOnly={viewOnly}
                accept={tab === 'analytical' ? 'image/*' : '.xlsx,.xls,.csv,.ods'}
                fileUrl={fileUrl}
                onUpload={(list) => draft.upload(tab, list)}
                onDelete={(name) => draft.remove(tab, name)}
                onReorder={(from, to) => draft.reorder(tab, from, to)}
            />
            {viewOnly && draft.files[tab].length === 0 && <p className="text-sm text-gray-400 italic">Файлов нет</p>}
        </div>
    );
}
