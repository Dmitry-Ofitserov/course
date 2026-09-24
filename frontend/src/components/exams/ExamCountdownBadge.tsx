'use client';

import { KeyboardEvent, MouseEvent, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Plus, Timer, Trash2, X } from 'lucide-react';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import { useExamDatesStore } from '@/lib/stores/useExamDatesStore';
import { ExamDate } from '@/lib/utils/api';
import { remaining } from '@/lib/utils/countdown';

const POLL_MS = 10 * 60_000;
const TICK_MS = 30_000;
const DAY_MS = 86_400_000;
const EXAM_START = '10:00:00+03:00';

const examStart = (date: string) => new Date(`${date}T${EXAM_START}`).getTime();
const examEnd = (date: string) => new Date(`${date}T23:59:59+03:00`).getTime();

function moscowToday(now: number): string {
    return new Date(now + 3 * 3_600_000).toISOString().slice(0, 10);
}

function daysUntil(date: string, now: number): number {
    return Math.round((Date.parse(date) - Date.parse(moscowToday(now))) / DAY_MS);
}

function plural(count: number, one: string, few: string, many: string): string {
    const mod10 = count % 10;
    const mod100 = count % 100;
    if (mod10 === 1 && mod100 !== 11) return one;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
    return many;
}

function longDate(date: string): string {
    return new Date(`${date}T12:00:00+03:00`).toLocaleDateString('ru-RU', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'Europe/Moscow',
    });
}

function shortDate(date: string): string {
    return new Date(`${date}T12:00:00+03:00`).toLocaleDateString('ru-RU', {
        day: 'numeric',
        month: 'long',
        timeZone: 'Europe/Moscow',
    });
}

function leftText(date: string, now: number): string {
    const days = daysUntil(date, now);
    if (days <= 0) return 'сегодня';
    if (days === 1) return 'завтра';
    return `через ${days} ${plural(days, 'день', 'дня', 'дней')}`;
}

function badgeLabel(date: string, now: number): string {
    const start = examStart(date);
    if (now >= start) return 'сегодня';
    if (start - now < DAY_MS) return remaining(start, now);
    return `${daysUntil(date, now)}д`;
}

interface DraftRow {
    id: number;
    date: string;
    title: string;
}

function ExamDatesEditor({
    anchor,
    dates,
    onClose,
    ignore,
}: {
    anchor: DOMRect;
    dates: ExamDate[];
    onClose: () => void;
    ignore: HTMLElement | null;
}) {
    const save = useExamDatesStore((s) => s.save);
    const nextId = useRef(dates.length);
    const [rows, setRows] = useState<DraftRow[]>(() =>
        dates.length > 0 ? dates.map((date, id) => ({ id, ...date })) : [{ id: 0, date: '', title: '' }],
    );
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const box = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const onDown = (event: globalThis.MouseEvent) => {
            const target = event.target as Node;
            if (box.current?.contains(target) || ignore?.contains(target)) return;
            onClose();
        };
        const onKey = (event: globalThis.KeyboardEvent) => {
            if (event.key === 'Escape') onClose();
        };
        document.addEventListener('mousedown', onDown);
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('mousedown', onDown);
            document.removeEventListener('keydown', onKey);
        };
    }, [onClose, ignore]);

    const update = (id: number, patch: Partial<DraftRow>) => {
        setError(null);
        setRows((prev) => prev.map((row) => (row.id === id ? { ...row, ...patch } : row)));
    };

    const submit = async () => {
        if (busy) return;
        const filled = rows.filter((row) => row.date || row.title.trim());
        if (filled.some((row) => !row.date)) {
            setError('Укажите дату в каждой строке');
            return;
        }
        if (new Set(filled.map((row) => row.date)).size !== filled.length) {
            setError('Даты повторяются');
            return;
        }
        setBusy(true);
        const failure = await save(filled.map((row) => ({ date: row.date, title: row.title.trim() })));
        setBusy(false);
        if (failure) setError(failure);
        else onClose();
    };

    const onEnter = (event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key === 'Enter') submit();
    };

    return createPortal(
        <div
            ref={box}
            style={{ left: anchor.right + 8, bottom: Math.max(8, window.innerHeight - anchor.bottom) }}
            className="fixed z-[70] w-[380px] p-3 rounded-xl bg-white border-2 border-gray-200 shadow-xl"
        >
            <div className="flex items-center justify-between mb-2">
                <div className="text-sm font-semibold text-gray-800">Даты экзамена</div>
                <button onClick={onClose} className="p-0.5 rounded text-gray-400 hover:bg-gray-100">
                    <X size={16} />
                </button>
            </div>
            <div className="flex flex-col gap-1.5">
                {rows.map((row) => (
                    <div key={row.id} className="flex items-center gap-1.5">
                        <input
                            type="date"
                            value={row.date}
                            onChange={(event) => update(row.id, { date: event.target.value })}
                            onKeyDown={onEnter}
                            className="w-[140px] px-2 py-1 text-sm border-2 border-gray-200 rounded-lg"
                        />
                        <input
                            value={row.title}
                            onChange={(event) => update(row.id, { title: event.target.value })}
                            onKeyDown={onEnter}
                            placeholder="Основная волна"
                            maxLength={60}
                            className="flex-1 min-w-0 px-2 py-1 text-sm border-2 border-gray-200 rounded-lg"
                        />
                        <button
                            onClick={() => setRows((prev) => prev.filter((item) => item.id !== row.id))}
                            title="Удалить дату"
                            className="p-1 rounded-lg text-gray-400 hover:bg-red-50 hover:text-red-600"
                        >
                            <Trash2 size={15} />
                        </button>
                    </div>
                ))}
            </div>
            <button
                onClick={() => setRows((prev) => [...prev, { id: ++nextId.current, date: '', title: '' }])}
                className="flex items-center gap-1 mt-2 text-sm text-gray-600 hover:text-gray-800"
            >
                <Plus size={15} />
                Добавить дату
            </button>
            <p className="text-xs text-gray-400 mt-2">
                Таймер считает до ближайшей даты (10:00 по Москве); по ней же считаются недели до экзамена в уроках.
            </p>
            {error && <div className="text-sm text-red-600 mt-2">{error}</div>}
            <div className="flex justify-end gap-2 mt-3">
                <button
                    onClick={onClose}
                    className="px-3 py-1 text-sm rounded-lg border-2 border-gray-200 text-gray-700 hover:bg-gray-50"
                >
                    Отмена
                </button>
                <button
                    onClick={submit}
                    disabled={busy}
                    className="px-3 py-1 text-sm font-semibold rounded-lg bg-green-500 text-white hover:bg-green-600 disabled:opacity-40"
                >
                    Сохранить
                </button>
            </div>
        </div>,
        document.body,
    );
}

export default function ExamCountdownBadge() {
    const userId = useAuthStore((s) => s.user?.id);
    const isTeacher = useAuthStore((s) => s.user?.role === 'teacher');
    const dates = useExamDatesStore((s) => s.dates);
    const loaded = useExamDatesStore((s) => s.loaded);
    const load = useExamDatesStore((s) => s.load);
    const [now, setNow] = useState(() => Date.now());
    const [anchor, setAnchor] = useState<DOMRect | null>(null);
    const [editing, setEditing] = useState<DOMRect | null>(null);
    const button = useRef<HTMLButtonElement>(null);

    useEffect(() => {
        if (userId == null) return;
        load();
        const poll = setInterval(load, POLL_MS);
        const tick = setInterval(() => setNow(Date.now()), TICK_MS);
        return () => {
            clearInterval(poll);
            clearInterval(tick);
        };
    }, [userId, load]);

    const upcoming = dates.filter((entry) => examEnd(entry.date) > now);
    const next = upcoming[0] ?? null;

    if (!loaded || (!next && !isTeacher)) return null;

    const label = next ? badgeLabel(next.date, now) : '—';
    const hover = {
        onMouseEnter: (event: MouseEvent<HTMLElement>) => setAnchor(event.currentTarget.getBoundingClientRect()),
        onMouseLeave: () => setAnchor(null),
    };
    const boxClass = `flex flex-col items-center justify-center gap-0.5 w-12 py-1.5 rounded-xl ${
        next ? 'text-sky-600 hover:bg-sky-50' : 'text-gray-400 hover:bg-gray-100'
    }`;
    const inner = (
        <>
            <Timer size={16} />
            <span className="text-[10px] font-semibold leading-none whitespace-nowrap">{label}</span>
        </>
    );

    return (
        <>
            {isTeacher ? (
                <button
                    ref={button}
                    {...hover}
                    onClick={(event) => {
                        const rect = event.currentTarget.getBoundingClientRect();
                        setAnchor(null);
                        setEditing((open) => (open ? null : rect));
                    }}
                    className={boxClass}
                >
                    {inner}
                </button>
            ) : (
                <div {...hover} className={`${boxClass} cursor-default`}>
                    {inner}
                </div>
            )}
            {anchor &&
                !editing &&
                createPortal(
                    <div
                        style={{ left: anchor.right + 8, bottom: Math.max(8, window.innerHeight - anchor.bottom) }}
                        className="fixed z-[70] px-3 py-2 rounded-lg bg-gray-900 text-white text-xs shadow-lg pointer-events-none max-w-[240px]"
                    >
                        {next ? (
                            <>
                                <div className="font-semibold mb-0.5">
                                    Экзамен {leftText(next.date, now)}
                                </div>
                                <div className="text-gray-300">
                                    {longDate(next.date)}
                                    {next.title ? ` · ${next.title}` : ''}
                                </div>
                                {upcoming.length > 1 && (
                                    <div className="mt-1.5 pt-1.5 border-t border-white/15 text-gray-400">
                                        {upcoming.slice(1).map((entry) => (
                                            <div key={entry.date}>
                                                {shortDate(entry.date)}
                                                {entry.title ? ` — ${entry.title}` : ''}
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </>
                        ) : (
                            <div className="font-semibold">Дата экзамена не задана</div>
                        )}
                        {isTeacher && <div className="text-gray-400 mt-1">Нажмите, чтобы изменить даты</div>}
                    </div>,
                    document.body,
                )}
            {editing && (
                <ExamDatesEditor
                    anchor={editing}
                    dates={dates}
                    ignore={button.current}
                    onClose={() => setEditing(null)}
                />
            )}
        </>
    );
}
