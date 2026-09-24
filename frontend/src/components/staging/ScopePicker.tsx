'use client';

import { ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, Loader2, X } from 'lucide-react';
import { DiffCounts, diffTotal } from '@/lib/utils/backups';

export interface PickerItem {
    key: string;
    title: string;
    extra?: boolean;
}

export interface PickerSection {
    key: string;
    title: string;
    items: PickerItem[];
}

export function DiffBadge({ counts }: { counts: DiffCounts | undefined }) {
    if (!counts) return null;
    if (diffTotal(counts) === 0) {
        return <span className="text-xs text-gray-400 shrink-0">без изменений</span>;
    }
    return (
        <span
            className="flex items-center gap-1.5 text-xs font-mono shrink-0 tabular-nums"
            title={`При восстановлении строк: вернётся ${counts.added}, удалится ${counts.removed}, изменится ${counts.changed}`}
        >
            {counts.added > 0 && <span className="text-green-700">+{counts.added}</span>}
            {counts.removed > 0 && <span className="text-red-600">−{counts.removed}</span>}
            {counts.changed > 0 && <span className="text-amber-700">~{counts.changed}</span>}
        </span>
    );
}

function SectionCheckbox({ checked, partial, onChange }: { checked: boolean; partial: boolean; onChange: () => void }) {
    const ref = useRef<HTMLInputElement>(null);
    useEffect(() => {
        if (ref.current) ref.current.indeterminate = partial;
    }, [partial]);
    return (
        <input
            ref={ref}
            type="checkbox"
            checked={checked}
            onChange={onChange}
            className="w-4 h-4 accent-green-500"
        />
    );
}

function sumCounts(keys: string[], counts: Record<string, DiffCounts> | null | undefined): DiffCounts | undefined {
    if (!counts) return undefined;
    return keys.reduce(
        (total, key) => {
            const value = counts[key];
            if (!value) return total;
            return {
                added: total.added + value.added,
                removed: total.removed + value.removed,
                changed: total.changed + value.changed,
            };
        },
        { added: 0, removed: 0, changed: 0 },
    );
}

interface ScopePickerProps {
    heading: string;
    subheading?: ReactNode;
    sections: PickerSection[];
    initial: string[];
    counts?: Record<string, DiffCounts> | null;
    loading?: boolean;
    withTitle?: boolean;
    confirmLabel: string;
    confirmAgainLabel?: string;
    danger?: boolean;
    footer?: ReactNode;
    onConfirm: (keys: string[], title: string | null) => Promise<void>;
    onClose: () => void;
}

export default function ScopePicker({
    heading,
    subheading,
    sections,
    initial,
    counts,
    loading,
    withTitle,
    confirmLabel,
    confirmAgainLabel,
    danger,
    footer,
    onConfirm,
    onClose,
}: ScopePickerProps) {
    const [selected, setSelected] = useState<Set<string>>(() => new Set(initial));
    const [open, setOpen] = useState<Set<string>>(new Set());
    const [title, setTitle] = useState('');
    const [armed, setArmed] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const initialKey = initial.join('|');
    useEffect(() => {
        setSelected(new Set(initialKey ? initialKey.split('|') : []));
    }, [initialKey]);

    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape' && !busy) onClose();
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [busy, onClose]);

    const allKeys = useMemo(() => sections.flatMap((section) => section.items.map((item) => item.key)), [sections]);
    const chosen = allKeys.filter((key) => selected.has(key));

    const toggle = (keys: string[]) => {
        setArmed(false);
        setSelected((prev) => {
            const next = new Set(prev);
            const every = keys.every((key) => next.has(key));
            keys.forEach((key) => (every ? next.delete(key) : next.add(key)));
            return next;
        });
    };

    const confirm = async () => {
        if (chosen.length === 0 || busy) return;
        if (danger && !armed) {
            setArmed(true);
            return;
        }
        setBusy(true);
        setError(null);
        try {
            await onConfirm(chosen, title.trim() || null);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Ошибка');
            setArmed(false);
        }
        setBusy(false);
    };

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4"
            onMouseDown={(event) => {
                if (event.target === event.currentTarget && !busy) onClose();
            }}
        >
            <div className="flex flex-col w-full max-w-2xl max-h-[85vh] rounded-2xl bg-white shadow-xl border-2 border-gray-200">
                <div className="flex items-start gap-3 px-5 pt-4 pb-3 border-b-2 border-gray-100">
                    <div className="flex-1 min-w-0">
                        <h2 className="text-lg font-bold text-gray-800">{heading}</h2>
                        {subheading && <div className="text-sm text-gray-500 mt-0.5">{subheading}</div>}
                    </div>
                    <button
                        onClick={onClose}
                        disabled={busy}
                        className="p-1 rounded-lg text-gray-500 hover:bg-gray-100 disabled:opacity-40"
                    >
                        <X size={18} />
                    </button>
                </div>

                <div className="flex items-center gap-2 px-5 py-2 border-b border-gray-100 text-sm">
                    <button
                        onClick={() => {
                            setArmed(false);
                            setSelected(new Set(allKeys));
                        }}
                        className="px-2 py-0.5 rounded-lg border-2 border-gray-200 text-gray-700 hover:bg-gray-50"
                    >
                        Всё
                    </button>
                    {counts && (
                        <button
                            onClick={() => {
                                setArmed(false);
                                setSelected(new Set(allKeys.filter((key) => diffTotal(counts[key]) > 0)));
                            }}
                            className="px-2 py-0.5 rounded-lg border-2 border-gray-200 text-gray-700 hover:bg-gray-50"
                        >
                            Только отличающиеся
                        </button>
                    )}
                    <button
                        onClick={() => {
                            setArmed(false);
                            setSelected(new Set());
                        }}
                        className="px-2 py-0.5 rounded-lg border-2 border-gray-200 text-gray-700 hover:bg-gray-50"
                    >
                        Ничего
                    </button>
                    {loading && (
                        <span className="flex items-center gap-1 text-xs text-gray-400 ml-auto">
                            <Loader2 size={13} className="animate-spin" />
                            Сравнение с текущей версией…
                        </span>
                    )}
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto px-3 py-2" style={{ scrollbarGutter: 'stable' }}>
                    {sections.map((section) => {
                        const keys = section.items.map((item) => item.key);
                        const count = keys.filter((key) => selected.has(key)).length;
                        const single = section.items.length === 1;
                        const expanded = open.has(section.key);
                        return (
                            <div key={section.key} className="py-0.5">
                                <div className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-gray-50">
                                    <SectionCheckbox
                                        checked={count === keys.length && keys.length > 0}
                                        partial={count > 0 && count < keys.length}
                                        onChange={() => toggle(keys)}
                                    />
                                    <button
                                        onClick={() =>
                                            !single &&
                                            setOpen((prev) => {
                                                const next = new Set(prev);
                                                if (next.has(section.key)) next.delete(section.key);
                                                else next.add(section.key);
                                                return next;
                                            })
                                        }
                                        className="flex items-center gap-1 text-sm font-semibold text-gray-800 min-w-0"
                                    >
                                        {single ? (
                                            <span className="w-4" />
                                        ) : expanded ? (
                                            <ChevronDown size={16} />
                                        ) : (
                                            <ChevronRight size={16} />
                                        )}
                                        <span className="truncate">
                                            {section.title}
                                            {single && section.items[0].title !== section.title && (
                                                <span className="font-normal text-gray-500"> · {section.items[0].title}</span>
                                            )}
                                        </span>
                                    </button>
                                    {!single && (
                                        <span className="text-xs text-gray-400 shrink-0">
                                            {count}/{keys.length}
                                        </span>
                                    )}
                                    <span className="ml-auto" />
                                    <DiffBadge counts={sumCounts(keys, counts)} />
                                </div>
                                {!single && expanded && (
                                    <ul className="ml-8 mb-1">
                                        {section.items.map((item) => (
                                            <li key={item.key}>
                                                <label className="flex items-center gap-2 px-2 py-1 rounded-lg hover:bg-gray-50 cursor-pointer">
                                                    <input
                                                        type="checkbox"
                                                        checked={selected.has(item.key)}
                                                        onChange={() => toggle([item.key])}
                                                        className="w-4 h-4 accent-green-500"
                                                    />
                                                    <span className="text-sm text-gray-700 truncate min-w-0">{item.title}</span>
                                                    {item.extra && (
                                                        <span className="text-xs px-1.5 py-0.5 rounded bg-red-50 text-red-700 shrink-0">
                                                            нет в копии — удалится
                                                        </span>
                                                    )}
                                                    <span className="ml-auto" />
                                                    <DiffBadge counts={counts?.[item.key]} />
                                                </label>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </div>
                        );
                    })}
                </div>

                <div className="px-5 py-3 border-t-2 border-gray-100 flex flex-col gap-2">
                    {footer}
                    {withTitle && (
                        <input
                            value={title}
                            onChange={(event) => setTitle(event.target.value)}
                            placeholder="Комментарий (необязательно)"
                            maxLength={200}
                            className="px-3 py-1.5 text-sm border-2 border-gray-200 rounded-lg"
                        />
                    )}
                    {error && <div className="text-sm text-red-600">{error}</div>}
                    <div className="flex items-center justify-end gap-2">
                        <span className="text-xs text-gray-400 mr-auto">
                            Выбрано: {chosen.length} из {allKeys.length}
                        </span>
                        <button
                            onClick={onClose}
                            disabled={busy}
                            className="px-3 py-1.5 text-sm rounded-lg border-2 border-gray-200 text-gray-700 hover:bg-gray-50 disabled:opacity-40"
                        >
                            Отмена
                        </button>
                        <button
                            onClick={confirm}
                            disabled={chosen.length === 0 || busy}
                            className={`flex items-center gap-1.5 px-4 py-1.5 text-sm font-semibold rounded-lg text-white disabled:opacity-40 ${
                                danger
                                    ? armed
                                        ? 'bg-red-600 hover:bg-red-700'
                                        : 'bg-amber-500 hover:bg-amber-600'
                                    : 'bg-green-500 hover:bg-green-600'
                            }`}
                        >
                            {busy && <Loader2 size={15} className="animate-spin" />}
                            {armed && confirmAgainLabel ? confirmAgainLabel : confirmLabel}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
