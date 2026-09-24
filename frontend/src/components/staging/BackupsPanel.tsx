'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Archive, Check, Clock, Download, History, Loader2, Plus, RotateCcw, Save, Trash2, Upload, X } from 'lucide-react';
import {
    BackupDiff,
    BackupKind,
    BackupMeta,
    DiffCounts,
    SECTION_ORDER,
    SECTION_TITLES,
    createBackup,
    deleteBackup,
    diffTotal,
    downloadBackup,
    fetchBackupCatalog,
    fetchBackupDiff,
    fetchBackupDiffs,
    fetchBackups,
    restoreBackup,
    uploadBackup,
} from '@/lib/utils/backups';
import ScopePicker, { PickerSection } from './ScopePicker';

const KIND_LABELS: Record<BackupKind, string> = {
    daily: 'Ежедневная',
    manual: 'Ручная',
    pre_restore: 'Перед восстановлением',
    uploaded: 'Из файла',
};

const KIND_STYLES: Record<BackupKind, string> = {
    daily: 'bg-sky-50 text-sky-700',
    manual: 'bg-green-50 text-green-700',
    pre_restore: 'bg-amber-50 text-amber-800',
    uploaded: 'bg-violet-50 text-violet-700',
};

const KIND_ICONS: Record<BackupKind, typeof Clock> = {
    daily: Clock,
    manual: Save,
    pre_restore: History,
    uploaded: Upload,
};

function plural(count: number, one: string, few: string, many: string): string {
    const mod10 = count % 10;
    const mod100 = count % 100;
    if (mod10 === 1 && mod100 !== 11) return one;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
    return many;
}

function formatDate(value: string | null | undefined): string {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleString('ru-RU', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
}

function formatSize(bytes: number): string {
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} КБ`;
    return `${(bytes / 1024 / 1024).toFixed(1)} МБ`;
}

function coverage(meta: BackupMeta): string {
    if (SECTION_ORDER.every((section) => meta.sections.includes(section))) return 'Полная копия';
    if (meta.items.length <= 3) return meta.items.map((item) => item.title).join(', ');
    const sections = SECTION_ORDER.filter((section) => meta.items.some((item) => item.section === section));
    return `${meta.items.length} ${plural(meta.items.length, 'часть', 'части', 'частей')}: ${sections
        .map((section) => SECTION_TITLES[section])
        .join(', ')}`;
}

function groupSections(items: { key: string; section: string; title: string; extra?: boolean }[]): PickerSection[] {
    return SECTION_ORDER.map((section) => ({
        key: section,
        title: SECTION_TITLES[section],
        items: items.filter((item) => item.section === section),
    })).filter((section) => section.items.length > 0);
}

type Picker =
    | { mode: 'create'; sections: PickerSection[] }
    | { mode: 'restore'; backup: BackupMeta; diff: BackupDiff | null };

type Notice = { tone: 'ok' | 'error'; text: string; details?: string[] };

export default function BackupsPanel() {
    const [backups, setBackups] = useState<BackupMeta[] | null>(null);
    const [dailyHour, setDailyHour] = useState(4);
    const [keep, setKeep] = useState<Record<string, number>>({});
    const [diffs, setDiffs] = useState<Record<string, DiffCounts> | null>(null);
    const [picker, setPicker] = useState<Picker | null>(null);
    const [notice, setNotice] = useState<Notice | null>(null);
    const [busy, setBusy] = useState<string | null>(null);
    const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
    const fileInput = useRef<HTMLInputElement>(null);

    const load = useCallback(async () => {
        try {
            const list = await fetchBackups();
            setBackups(list.backups);
            setDailyHour(list.dailyHour);
            setKeep(list.keep);
            setDiffs(null);
            setDiffs(await fetchBackupDiffs());
        } catch (err) {
            setNotice({ tone: 'error', text: err instanceof Error ? err.message : 'Ошибка' });
            setBackups((prev) => prev ?? []);
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const fail = (err: unknown) =>
        setNotice({ tone: 'error', text: err instanceof Error ? err.message : 'Ошибка' });

    const openCreate = async () => {
        setBusy('create');
        try {
            const catalog = await fetchBackupCatalog();
            setPicker({
                mode: 'create',
                sections: catalog.sections
                    .filter((section) => section.items.length > 0)
                    .map((section) => ({ key: section.key, title: section.title, items: section.items })),
            });
        } catch (err) {
            fail(err);
        }
        setBusy(null);
    };

    const openRestore = async (backup: BackupMeta) => {
        setPicker({ mode: 'restore', backup, diff: null });
        try {
            const diff = await fetchBackupDiff(backup.id);
            setPicker((current) =>
                current?.mode === 'restore' && current.backup.id === backup.id ? { ...current, diff } : current,
            );
        } catch (err) {
            setPicker(null);
            fail(err);
        }
    };

    const onUpload = async (file: File | undefined) => {
        if (!file) return;
        setBusy('upload');
        try {
            const meta = await uploadBackup(file);
            setNotice({ tone: 'ok', text: `Файл загружен: ${coverage(meta)}. Его можно восстановить из списка ниже.` });
            await load();
        } catch (err) {
            fail(err);
        }
        setBusy(null);
        if (fileInput.current) fileInput.current.value = '';
    };

    const onDownload = async (id: string) => {
        setBusy(`download:${id}`);
        try {
            await downloadBackup(id);
        } catch (err) {
            fail(err);
        }
        setBusy(null);
    };

    const onDelete = async (id: string) => {
        setBusy(`delete:${id}`);
        try {
            await deleteBackup(id);
            await load();
        } catch (err) {
            fail(err);
        }
        setConfirmDelete(null);
        setBusy(null);
    };

    return (
        <div className="p-6 max-w-5xl mx-auto">
            <div className="flex items-center justify-between gap-4 mb-5">
                <div>
                    <h1 className="text-2xl font-bold text-gray-800">Резервные копии</h1>
                    <p className="text-sm text-gray-500 mt-0.5">
                        Полная копия создаётся каждый день в {String(dailyHour).padStart(2, '0')}:00 по Москве
                        {keep.daily ? `, хранятся последние ${keep.daily}` : ''}. Копии лежат на сервере.
                    </p>
                </div>
                <div className="flex items-center gap-2 shrink-0 whitespace-nowrap">
                    <input
                        ref={fileInput}
                        type="file"
                        accept=".gz,.tgz,application/gzip"
                        className="hidden"
                        onChange={(event) => onUpload(event.target.files?.[0])}
                    />
                    <button
                        onClick={() => fileInput.current?.click()}
                        disabled={busy !== null}
                        className="flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg border-2 border-gray-200 text-gray-700 hover:bg-gray-50 disabled:opacity-40"
                    >
                        {busy === 'upload' ? <Loader2 size={15} className="animate-spin" /> : <Upload size={15} />}
                        Загрузить из файла
                    </button>
                    <button
                        onClick={openCreate}
                        disabled={busy !== null}
                        className="flex items-center gap-1.5 px-4 py-1.5 text-sm font-semibold rounded-lg bg-green-500 text-white hover:bg-green-600 disabled:opacity-40"
                    >
                        {busy === 'create' ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />}
                        Создать копию
                    </button>
                </div>
            </div>

            {notice && (
                <div
                    className={`flex items-start gap-2 mb-4 px-3 py-2 rounded-xl border-2 text-sm ${
                        notice.tone === 'ok'
                            ? 'border-green-200 bg-green-50 text-green-900'
                            : 'border-red-200 bg-red-50 text-red-800'
                    }`}
                >
                    <div className="flex-1 min-w-0">
                        <div>{notice.text}</div>
                        {notice.details?.map((line) => (
                            <div key={line} className="text-xs opacity-80 mt-0.5">
                                {line}
                            </div>
                        ))}
                    </div>
                    <button onClick={() => setNotice(null)} className="p-0.5 rounded hover:bg-black/5 shrink-0">
                        <X size={15} />
                    </button>
                </div>
            )}

            {backups === null && <div className="text-gray-400 text-sm">Загрузка…</div>}

            {backups !== null && backups.length === 0 && (
                <div className="border-2 border-dashed border-gray-200 rounded-xl p-10 text-center text-gray-400">
                    Копий пока нет
                </div>
            )}

            {backups !== null && backups.length > 0 && (
                <ul className="border-2 border-gray-200 rounded-xl bg-white overflow-hidden">
                    {backups.map((backup) => {
                        const Icon = KIND_ICONS[backup.kind] ?? Archive;
                        const counts = diffs?.[backup.id];
                        const total = diffTotal(counts);
                        return (
                            <li
                                key={backup.id}
                                className="flex items-center gap-3 px-3 py-2.5 border-b border-gray-100 last:border-b-0"
                            >
                                <Icon size={18} className="text-gray-400 shrink-0" />
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2">
                                        <span className="text-sm font-semibold text-gray-800">
                                            {formatDate(backup.createdAt)}
                                        </span>
                                        <span className={`text-xs px-1.5 py-0.5 rounded shrink-0 ${KIND_STYLES[backup.kind]}`}>
                                            {KIND_LABELS[backup.kind] ?? backup.kind}
                                        </span>
                                        {backup.title && (
                                            <span className="text-sm text-gray-600 truncate min-w-0">{backup.title}</span>
                                        )}
                                    </div>
                                    <div className="text-xs text-gray-500 mt-0.5 truncate">
                                        {coverage(backup)} · {formatSize(backup.size)}
                                        {backup.author ? ` · ${backup.author}` : ''}
                                        {backup.sourceCreatedAt ? ` · создана ${formatDate(backup.sourceCreatedAt)}` : ''}
                                    </div>
                                </div>
                                <span
                                    className="w-36 text-right text-xs shrink-0"
                                    title={
                                        counts
                                            ? `Строк: вернётся ${counts.added}, удалится ${counts.removed}, изменится ${counts.changed}`
                                            : undefined
                                    }
                                >
                                    {diffs === null ? (
                                        <Loader2 size={13} className="inline animate-spin text-gray-300" />
                                    ) : !counts ? null : total === 0 ? (
                                        <span className="text-gray-400">совпадает с текущей</span>
                                    ) : (
                                        <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 tabular-nums">
                                            {total} {plural(total, 'отличие', 'отличия', 'отличий')}
                                        </span>
                                    )}
                                </span>
                                <div className="flex items-center gap-1 shrink-0">
                                    <button
                                        onClick={() => onDownload(backup.id)}
                                        disabled={busy !== null}
                                        title="Скачать файлом"
                                        className="p-1.5 rounded-lg text-gray-600 hover:bg-gray-100 disabled:opacity-40"
                                    >
                                        {busy === `download:${backup.id}` ? (
                                            <Loader2 size={16} className="animate-spin" />
                                        ) : (
                                            <Download size={16} />
                                        )}
                                    </button>
                                    <button
                                        onClick={() => openRestore(backup)}
                                        disabled={busy !== null}
                                        className="flex items-center gap-1 px-2 py-1 text-sm rounded-lg border-2 border-amber-200 text-amber-800 hover:bg-amber-50 disabled:opacity-40"
                                    >
                                        <RotateCcw size={14} />
                                        Восстановить…
                                    </button>
                                    {confirmDelete === backup.id ? (
                                        <>
                                            <button
                                                onClick={() => onDelete(backup.id)}
                                                disabled={busy !== null}
                                                title="Удалить безвозвратно"
                                                className="p-1.5 rounded-lg text-white bg-red-500 hover:bg-red-600 disabled:opacity-40"
                                            >
                                                {busy === `delete:${backup.id}` ? (
                                                    <Loader2 size={16} className="animate-spin" />
                                                ) : (
                                                    <Check size={16} />
                                                )}
                                            </button>
                                            <button
                                                onClick={() => setConfirmDelete(null)}
                                                title="Не удалять"
                                                className="p-1.5 rounded-lg text-gray-600 hover:bg-gray-100"
                                            >
                                                <X size={16} />
                                            </button>
                                        </>
                                    ) : (
                                        <button
                                            onClick={() => setConfirmDelete(backup.id)}
                                            disabled={busy !== null}
                                            title="Удалить копию"
                                            className="p-1.5 rounded-lg text-gray-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
                                        >
                                            <Trash2 size={16} />
                                        </button>
                                    )}
                                </div>
                            </li>
                        );
                    })}
                </ul>
            )}

            {picker?.mode === 'create' && (
                <ScopePicker
                    heading="Новая резервная копия"
                    subheading="Выберите, что сохранить. Загруженные файлы попадают в копию вместе с данными."
                    sections={picker.sections}
                    initial={picker.sections.flatMap((section) => section.items.map((item) => item.key))}
                    withTitle
                    confirmLabel="Создать"
                    onClose={() => setPicker(null)}
                    onConfirm={async (keys, title) => {
                        const all = picker.sections.every((section) =>
                            section.items.every((item) => keys.includes(item.key)),
                        );
                        const meta = await createBackup(all ? null : keys, title);
                        setPicker(null);
                        setNotice({ tone: 'ok', text: `Копия создана: ${coverage(meta)}, ${formatSize(meta.size)}.` });
                        await load();
                    }}
                />
            )}

            {picker?.mode === 'restore' && (
                <ScopePicker
                    heading={`Восстановить копию от ${formatDate(picker.backup.createdAt)}`}
                    subheading="Выбранные части станут такими, как в копии. Остальное не изменится."
                    sections={groupSections([
                        ...picker.backup.items,
                        ...(picker.diff?.extra ?? []).map((item) => ({ ...item, extra: true })),
                    ])}
                    initial={
                        picker.diff
                            ? Object.entries(picker.diff.items)
                                  .filter(([, counts]) => diffTotal(counts) > 0)
                                  .map(([key]) => key)
                            : []
                    }
                    counts={picker.diff?.items ?? null}
                    loading={!picker.diff}
                    danger
                    confirmLabel="Восстановить"
                    confirmAgainLabel="Точно восстановить?"
                    footer={
                        <ul className="text-xs text-gray-500 list-disc pl-4 space-y-0.5">
                            <li>Перед восстановлением автоматически сохраняется копия текущего состояния этих частей.</li>
                            <li>Черновики и запланированные правки в восстанавливаемых частях удаляются.</li>
                            <li>Учеников, которых нет в копии, восстановление не удаляет; пароли существующих учеников не меняются.</li>
                        </ul>
                    }
                    onClose={() => setPicker(null)}
                    onConfirm={async (keys) => {
                        const result = await restoreBackup(picker.backup.id, keys);
                        setPicker(null);
                        const details = [
                            `Записано строк: ${result.written}, удалено: ${result.deleted}, возвращено файлов: ${result.files}.`,
                        ];
                        if (result.skipped > 0) {
                            details.push(
                                `Пропущено строк: ${result.skipped} — они ссылаются на то, чего сейчас нет (${Object.keys(
                                    result.skippedTables,
                                ).join(', ')}).`,
                            );
                        }
                        details.push(...result.warnings);
                        if (result.safetyBackup) details.push('Прежнее состояние сохранено копией «Перед восстановлением».');
                        setNotice({ tone: 'ok', text: 'Восстановление завершено.', details });
                        await load();
                    }}
                />
            )}
        </div>
    );
}
