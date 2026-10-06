'use client'

import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ExternalLink, ImageIcon, Loader2, Paperclip, Search, X } from 'lucide-react';
import {
    KompegeArchiveVariant,
    KompegeImportResult,
    KompegePreview,
    TestPanel,
    fetchKompegeArchive,
    importKompegeVariant,
    previewKompegeVariant,
} from '@/lib/utils/api';
import { useAnswerCounts } from '@/lib/stores/useAnswerCounts';

const NUM_TASKS = 27;
const NEW_PANEL = 'new';

type ArchiveYear = { year: string; groups: { group: string; variants: KompegeArchiveVariant[] }[] };

function groupArchive(variants: KompegeArchiveVariant[]): ArchiveYear[] {
    const years: ArchiveYear[] = [];
    for (const variant of variants) {
        let year = years[years.length - 1];
        if (!year || year.year !== variant.year) {
            year = { year: variant.year, groups: [] };
            years.push(year);
        }
        let group = year.groups[year.groups.length - 1];
        if (!group || group.group !== variant.group) {
            group = { group: variant.group, variants: [] };
            year.groups.push(group);
        }
        group.variants.push(variant);
    }
    return years;
}

function guessPanel(panels: TestPanel[], year: string): string {
    const match = /^\d{4}\/(\d{2})$/.exec(year);
    if (match) {
        const examYear = `20${match[1]}`;
        const panel = panels.find((p) => p.title.includes(examYear));
        if (panel) return String(panel.id);
    }
    return panels.length ? String(panels[0].id) : NEW_PANEL;
}

function ArchiveList({
    variants,
    error,
    selectedKim,
    onSelect,
}: {
    variants: KompegeArchiveVariant[] | null;
    error: string | null;
    selectedKim: number | null;
    onSelect: (kim: number) => void;
}) {
    const [query, setQuery] = useState('');

    const years = useMemo(() => {
        const q = query.trim().toLowerCase();
        const filtered = (variants ?? []).filter((v) =>
            !q || `${v.title} ${v.group} ${v.year} ${v.kim}`.toLowerCase().includes(q),
        );
        return groupArchive(filtered);
    }, [variants, query]);

    return (
        <div className="w-[340px] shrink-0 flex flex-col border-r border-gray-200 bg-gray-50 min-h-0">
            <div className="p-3 border-b border-gray-200">
                <div className="flex items-center gap-2 px-2 py-1.5 rounded-lg border border-gray-300 bg-white">
                    <Search size={14} className="text-gray-400 shrink-0" />
                    <input
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="Поиск по архиву"
                        className="flex-1 min-w-0 text-sm focus:outline-none"
                    />
                </div>
            </div>
            <div className="flex-1 min-h-0 overflow-auto [scrollbar-gutter:stable]">
                {error ? (
                    <div className="p-4 text-sm text-red-600">{error}</div>
                ) : variants === null ? (
                    <div className="p-4 flex justify-center text-gray-400"><Loader2 size={18} className="animate-spin" /></div>
                ) : years.length === 0 ? (
                    <div className="p-4 text-sm text-gray-400 italic">Ничего не найдено</div>
                ) : (
                    years.map((year) => (
                        <div key={year.year}>
                            <div className="sticky top-0 z-[1] px-3 py-1.5 bg-gray-200 text-xs font-bold text-gray-700">
                                {year.year}
                            </div>
                            {year.groups.map((group) => (
                                <div key={group.group} className="pb-1">
                                    <div className="px-3 pt-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                                        {group.group}
                                    </div>
                                    {group.variants.map((variant) => {
                                        const selected = variant.kim === selectedKim;
                                        return (
                                            <button
                                                key={variant.kim}
                                                onClick={() => onSelect(variant.kim)}
                                                className={`w-full flex items-center gap-2 px-3 py-1 text-left text-sm ${
                                                    selected ? 'bg-green-100 text-green-900' : 'hover:bg-white'
                                                } ${variant.imported ? 'text-gray-400' : 'text-gray-800'}`}
                                            >
                                                <span className="flex-1 min-w-0 truncate">{variant.title}</span>
                                                {variant.imported && (
                                                    <span className="shrink-0 text-[10px] px-1.5 rounded bg-gray-200 text-gray-500">добавлен</span>
                                                )}
                                            </button>
                                        );
                                    })}
                                </div>
                            ))}
                        </div>
                    ))
                )}
            </div>
        </div>
    );
}

function TaskMapping({
    preview,
    numbers,
    duplicates,
    onChange,
}: {
    preview: KompegePreview;
    numbers: (number | null)[];
    duplicates: Map<number, number>;
    onChange: (index: number, value: number | null) => void;
}) {
    const answerCounts = useAnswerCounts();
    return (
        <table className="w-full text-sm border-collapse">
            <thead className="sticky top-0 z-[1] bg-white">
                <tr className="text-left text-xs text-gray-500 border-b border-gray-200">
                    <th className="py-1.5 pr-2 font-medium w-[72px]">№</th>
                    <th className="py-1.5 pr-2 font-medium">Условие</th>
                    <th className="py-1.5 pr-2 font-medium w-[150px]">Ответ</th>
                    <th className="py-1.5 font-medium w-[130px]">Файлы</th>
                </tr>
            </thead>
            <tbody>
                {preview.tasks.map((task) => {
                    const number = numbers[task.index];
                    const capacity = number != null ? answerCounts[number] || 1 : null;
                    const overflow = capacity != null && task.answer.length > capacity;
                    return (
                        <tr key={task.index} className={`border-b border-gray-100 align-top ${number == null ? 'opacity-45' : ''}`}>
                            <td className="py-1.5 pr-2">
                                <select
                                    value={number ?? ''}
                                    onChange={(e) => onChange(task.index, e.target.value ? Number(e.target.value) : null)}
                                    className={`w-[60px] border rounded px-1 py-0.5 ${
                                        number != null && duplicates.has(number) ? 'border-sky-500 text-sky-700' : 'border-gray-300'
                                    }`}
                                >
                                    <option value="">—</option>
                                    {Array.from({ length: NUM_TASKS }, (_, i) => (
                                        <option key={i + 1} value={i + 1}>{i + 1}</option>
                                    ))}
                                </select>
                            </td>
                            <td className="py-1.5 pr-2 text-gray-700">
                                <div className="line-clamp-2">{task.snippet || <span className="italic text-gray-400">без текста</span>}</div>
                            </td>
                            <td className={`py-1.5 pr-2 font-mono text-xs break-all ${overflow ? 'text-amber-600' : 'text-gray-700'}`}>
                                <div className="line-clamp-2" title={task.answer.join(' ')}>{task.answer.join(' ') || '—'}</div>
                            </td>
                            <td className="py-1.5 text-xs text-gray-600">
                                <div className="flex flex-wrap gap-x-2 gap-y-0.5">
                                    {task.files.map((name) => (
                                        <span key={name} className="inline-flex items-center gap-0.5 font-mono"><Paperclip size={11} />{name}</span>
                                    ))}
                                    {task.images > 0 && (
                                        <span className="inline-flex items-center gap-0.5 text-gray-400"><ImageIcon size={11} />{task.images}</span>
                                    )}
                                </div>
                            </td>
                        </tr>
                    );
                })}
            </tbody>
        </table>
    );
}

export default function KompegeImportModal({
    panels,
    onClose,
    onImported,
}: {
    panels: TestPanel[];
    onClose: () => void;
    onImported: (result: KompegeImportResult) => void;
}) {
    const answerCounts = useAnswerCounts();
    const [archive, setArchive] = useState<KompegeArchiveVariant[] | null>(null);
    const [archiveError, setArchiveError] = useState<string | null>(null);
    const [source, setSource] = useState('');
    const [selectedKim, setSelectedKim] = useState<number | null>(null);
    const [preview, setPreview] = useState<KompegePreview | null>(null);
    const [previewLoading, setPreviewLoading] = useState(false);
    const [previewError, setPreviewError] = useState<string | null>(null);
    const [title, setTitle] = useState('');
    const [numbers, setNumbers] = useState<(number | null)[]>([]);
    const [target, setTarget] = useState('');
    const [newPanelTitle, setNewPanelTitle] = useState('');
    const [newPanelZone, setNewPanelZone] = useState<'yearly' | 'custom'>('yearly');
    const [importing, setImporting] = useState(false);
    const [importError, setImportError] = useState<string | null>(null);
    const [done, setDone] = useState<KompegeImportResult | null>(null);

    useEffect(() => {
        let active = true;
        fetchKompegeArchive().then((result) => {
            if (!active) return;
            if (result.ok) setArchive(result.data.variants);
            else setArchiveError(result.error);
        });
        return () => { active = false; };
    }, []);

    const close = useCallback(() => {
        if (importing) return;
        if (done) onImported(done);
        else onClose();
    }, [importing, done, onImported, onClose]);

    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') close();
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [close]);

    const openVariant = async (value: string) => {
        if (!value.trim()) return;
        setPreviewLoading(true);
        setPreviewError(null);
        setImportError(null);
        setPreview(null);
        const result = await previewKompegeVariant(value);
        setPreviewLoading(false);
        if (!result.ok) {
            setPreviewError(result.error);
            setSelectedKim(null);
            return;
        }
        const data = result.data;
        setPreview(data);
        setSelectedKim(data.kim);
        setTitle(data.title);
        setNumbers(data.tasks.map((t) => t.number));
        setTarget(guessPanel(panels, data.year));
    };

    const duplicates = useMemo(() => {
        const counts = new Map<number, number>();
        for (const n of numbers) if (n != null) counts.set(n, (counts.get(n) ?? 0) + 1);
        return new Map([...counts].filter(([, count]) => count > 1).sort(([a], [b]) => a - b));
    }, [numbers]);

    const missing = useMemo(() => {
        const used = new Set(numbers.filter((n): n is number => n != null));
        return Array.from({ length: NUM_TASKS }, (_, i) => i + 1).filter((n) => !used.has(n));
    }, [numbers]);

    const overflows = useMemo(() => {
        if (!preview) return [];
        return preview.tasks.flatMap((task) => {
            const n = numbers[task.index];
            if (n == null) return [];
            const capacity = answerCounts[n] || 1;
            return task.answer.length > capacity ? [{ index: task.index, number: n, count: task.answer.length, capacity }] : [];
        });
    }, [preview, numbers, answerCounts]);

    const yearlyPanels = panels.filter((p) => p.zone === 'yearly');
    const customPanels = panels.filter((p) => p.zone === 'custom');
    const creatingPanel = target === NEW_PANEL;
    const canImport = !!preview && !preview.imported && !importing && title.trim() !== ''
        && missing.length < NUM_TASKS
        && (!creatingPanel || newPanelTitle.trim() !== '');

    const runImport = async () => {
        if (!preview || !canImport) return;
        setImporting(true);
        setImportError(null);
        const result = await importKompegeVariant({
            kim: preview.kim,
            title: title.trim(),
            numbers,
            ...(creatingPanel
                ? { new_panel: { title: newPanelTitle.trim(), zone: newPanelZone } }
                : { panel_id: Number(target) }),
        });
        setImporting(false);
        if (!result.ok) {
            setImportError(result.error);
            return;
        }
        if (result.data.warnings.length) setDone(result.data);
        else onImported(result.data);
    };

    return createPortal(
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-6"
            onMouseDown={(event) => {
                if (event.target === event.currentTarget) close();
            }}
        >
            <div className="flex flex-col w-full max-w-[1200px] h-full max-h-[820px] rounded-2xl bg-white shadow-xl overflow-hidden">
                <div className="flex items-center gap-2 px-5 py-3 border-b border-gray-200">
                    <h2 className="text-lg font-bold text-gray-800">Добавить вариант с kompege.ru</h2>
                    <button onClick={close} title="Закрыть" className="ml-auto p-1 rounded-lg text-gray-500 hover:bg-gray-100">
                        <X size={20} />
                    </button>
                </div>

                {done ? (
                    <div className="flex-1 min-h-0 overflow-auto p-6 flex flex-col gap-3">
                        <div className="text-green-700 font-semibold">Вариант «{done.title}» добавлен, но не всё удалось скачать:</div>
                        <ul className="list-disc pl-6 text-sm text-amber-700 flex flex-col gap-1">
                            {done.warnings.map((w, i) => <li key={i}>{w}</li>)}
                        </ul>
                        <button
                            onClick={() => onImported(done)}
                            className="self-start mt-2 px-4 py-1.5 rounded-lg bg-green-600 hover:bg-green-700 text-white text-sm font-semibold"
                        >
                            Готово
                        </button>
                    </div>
                ) : (
                    <div className="flex-1 min-h-0 flex">
                        <ArchiveList
                            variants={archive}
                            error={archiveError}
                            selectedKim={selectedKim}
                            onSelect={(kim) => openVariant(String(kim))}
                        />

                        <div className="flex-1 min-w-0 flex flex-col min-h-0">
                            <div className="flex items-center gap-2 px-5 py-3 border-b border-gray-200">
                                <input
                                    value={source}
                                    onChange={(e) => setSource(e.target.value)}
                                    onKeyDown={(e) => { if (e.key === 'Enter') openVariant(source); }}
                                    placeholder="Ссылка на вариант или его номер, например kompege.ru/variant?kim=25107025"
                                    className="flex-1 min-w-0 border border-gray-300 rounded-lg px-3 py-1.5 text-sm"
                                />
                                <button
                                    onClick={() => openVariant(source)}
                                    disabled={!source.trim() || previewLoading}
                                    className="px-3 py-1.5 rounded-lg border border-gray-300 text-sm hover:bg-gray-50 disabled:opacity-50"
                                >
                                    Открыть
                                </button>
                            </div>

                            {previewLoading ? (
                                <div className="flex-1 flex items-center justify-center text-gray-400"><Loader2 size={20} className="animate-spin" /></div>
                            ) : previewError ? (
                                <div className="flex-1 p-5 text-sm text-red-600">{previewError}</div>
                            ) : !preview ? (
                                <div className="flex-1 flex items-center justify-center p-8 text-sm text-gray-400 text-center">
                                    Выберите вариант в архиве слева или вставьте ссылку на него.
                                </div>
                            ) : (
                                <>
                                    <div className="px-5 pt-4 pb-3 flex flex-col gap-3 border-b border-gray-200">
                                        <div className="flex items-center gap-2 text-xs text-gray-500">
                                            <span className="truncate">
                                                {[preview.year, preview.group, preview.description].filter(Boolean).join(' · ')}
                                            </span>
                                            <a
                                                href={`https://kompege.ru/variant?kim=${preview.kim}`}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="shrink-0 inline-flex items-center gap-1 text-blue-600 hover:underline"
                                            >
                                                kim {preview.kim} <ExternalLink size={11} />
                                            </a>
                                        </div>
                                        <div className="flex gap-3 items-end flex-wrap">
                                            <label className="flex flex-col gap-1 flex-1 min-w-[220px]">
                                                <span className="text-xs font-semibold text-gray-600">Название</span>
                                                <input
                                                    value={title}
                                                    onChange={(e) => setTitle(e.target.value)}
                                                    className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm"
                                                />
                                            </label>
                                            <label className="flex flex-col gap-1 w-[260px]">
                                                <span className="text-xs font-semibold text-gray-600">Куда добавить</span>
                                                <select
                                                    value={target}
                                                    onChange={(e) => setTarget(e.target.value)}
                                                    className="border border-gray-300 rounded-lg px-2 py-1.5 text-sm bg-white"
                                                >
                                                    {yearlyPanels.length > 0 && (
                                                        <optgroup label="Панели по годам">
                                                            {yearlyPanels.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
                                                        </optgroup>
                                                    )}
                                                    {customPanels.length > 0 && (
                                                        <optgroup label="Свои панели">
                                                            {customPanels.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
                                                        </optgroup>
                                                    )}
                                                    <option value={NEW_PANEL}>+ Новая панель…</option>
                                                </select>
                                            </label>
                                        </div>
                                        {creatingPanel && (
                                            <div className="flex gap-3 items-center flex-wrap">
                                                <input
                                                    autoFocus
                                                    value={newPanelTitle}
                                                    onChange={(e) => setNewPanelTitle(e.target.value)}
                                                    placeholder="Название новой панели"
                                                    className="flex-1 min-w-[220px] border border-gray-300 rounded-lg px-3 py-1.5 text-sm"
                                                />
                                                <select
                                                    value={newPanelZone}
                                                    onChange={(e) => setNewPanelZone(e.target.value as 'yearly' | 'custom')}
                                                    className="w-[260px] border border-gray-300 rounded-lg px-2 py-1.5 text-sm bg-white"
                                                >
                                                    <option value="yearly">среди панелей по годам</option>
                                                    <option value="custom">в правой колонке</option>
                                                </select>
                                            </div>
                                        )}
                                        {preview.imported && (
                                            <div className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                                                Этот вариант уже добавлен: «{preview.imported.title}».
                                            </div>
                                        )}
                                        {(duplicates.size > 0 || missing.length > 0 || overflows.length > 0) && (
                                            <div className="flex flex-col gap-0.5 text-xs">
                                                {duplicates.size > 0 && (
                                                    <span className="text-sky-700">
                                                        Несколько копий: {[...duplicates].map(([n, count]) => `${n} (×${count})`).join(', ')} — баллы за задание делятся поровну между его копиями
                                                    </span>
                                                )}
                                                {missing.length > 0 && (
                                                    <span className="text-amber-700">Останутся пустыми: {missing.join(', ')}</span>
                                                )}
                                                {overflows.map((o) => (
                                                    <span key={o.index} className="text-amber-700">
                                                        Задание {o.number}: в ответе {o.count} знач., а поле вмещает {o.capacity}
                                                    </span>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                    <div className="flex-1 min-h-0 overflow-auto [scrollbar-gutter:stable] px-5">
                                        <TaskMapping
                                            preview={preview}
                                            numbers={numbers}
                                            duplicates={duplicates}
                                            onChange={(index, value) => setNumbers((prev) => prev.map((n, i) => (i === index ? value : n)))}
                                        />
                                    </div>
                                </>
                            )}

                            <div className="flex items-center gap-3 px-5 py-3 border-t border-gray-200">
                                <span className="flex-1 min-w-0 text-sm text-red-600 truncate">{importError}</span>
                                {importing && <span className="text-sm text-gray-500">Скачиваю условия и файлы…</span>}
                                <button
                                    onClick={close}
                                    disabled={importing}
                                    className="px-4 py-1.5 rounded-lg bg-gray-200 hover:bg-gray-300 text-gray-800 text-sm font-semibold disabled:opacity-50"
                                >
                                    Отмена
                                </button>
                                <button
                                    onClick={runImport}
                                    disabled={!canImport}
                                    className="px-4 py-1.5 rounded-lg bg-green-600 hover:bg-green-700 text-white text-sm font-semibold disabled:opacity-50 flex items-center gap-1.5"
                                >
                                    {importing && <Loader2 size={14} className="animate-spin" />}
                                    Добавить вариант
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>,
        document.body,
    );
}
