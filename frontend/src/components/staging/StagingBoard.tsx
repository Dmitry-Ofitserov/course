'use client';

import { useEffect, useMemo, useState } from 'react';
import { CalendarClock, CheckCircle2, ChevronDown, ChevronRight, Loader2, Trash2, X } from 'lucide-react';
import Link from 'next/link';
import { ChangeTarget } from '@/lib/utils/api';
import { taskIdOf } from '@/lib/utils/tasks';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import { useStagingStore } from '@/lib/stores/useStagingStore';

function formatMoment(value: string | null): string {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleString('ru-RU', {
        day: 'numeric',
        month: 'long',
        hour: '2-digit',
        minute: '2-digit',
    });
}

const MOSCOW_OFFSET_MIN = 180;

function defaultScheduleAt(): string {
    const now = new Date();
    const shift = (MOSCOW_OFFSET_MIN + now.getTimezoneOffset()) * 60_000;
    const moscow = new Date(now.getTime() + shift);
    const target = new Date(moscow);
    target.setHours(3, 0, 0, 0);
    if (target <= moscow) target.setDate(target.getDate() + 1);
    const local = new Date(target.getTime() - shift);
    const pad = (value: number) => String(value).padStart(2, '0');
    return `${local.getFullYear()}-${pad(local.getMonth() + 1)}-${pad(local.getDate())}T${pad(local.getHours())}:${pad(local.getMinutes())}`;
}

function hrefFor(target: ChangeTarget | null): string | null {
    if (!target) return null;
    switch (target.kind) {
        case 'problem': {
            if (target.task == null || target.variation == null || target.level == null) return null;
            const query = new URLSearchParams({ problem: String(target.number ?? 1) });
            if (target.attempt) query.set('attempt', String(target.attempt));
            return `/tasks/${taskIdOf(target.task)}/variations/${target.variation}/levels/${target.level}?${query}`;
        }
        case 'variation':
            if (target.task == null || target.variation == null) return null;
            return `/tasks/${taskIdOf(target.task)}/variations/${target.variation}/levels/${target.level ?? 1}`;
        case 'task':
            return target.task == null ? null : `/tasks/${taskIdOf(target.task)}`;
        case 'card':
            return target.taskId ? `/tasks/${target.taskId}` : null;
        case 'theory':
            return '/theory';
        case 'test':
            return target.testId ? `/exams/${target.testId}` : null;
        case 'answers':
            return '/staging?tab=answers';
        case 'conversion':
            return '/staging?tab=conversion';
        case 'tooltip':
            if (target.subjectType === 'task' && target.subjectKey) return `/tasks/${target.subjectKey}`;
            return '/theory';
        default:
            return null;
    }
}

export default function StagingBoard() {
    const isTeacher = useAuthStore((s) => s.user?.role === 'teacher');
    const groups = useStagingStore((s) => s.groups);
    const count = useStagingStore((s) => s.count);
    const loaded = useStagingStore((s) => s.loaded);
    const load = useStagingStore((s) => s.load);
    const publish = useStagingStore((s) => s.publish);
    const discard = useStagingStore((s) => s.discard);
    const scheduled = useStagingStore((s) => s.scheduled);
    const schedule = useStagingStore((s) => s.schedule);
    const cancelSchedule = useStagingStore((s) => s.cancelSchedule);

    const [selected, setSelected] = useState<Set<number>>(new Set());
    const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
    const [busy, setBusy] = useState(false);
    const [scheduleAt, setScheduleAt] = useState(defaultScheduleAt);
    const [scheduleOpen, setScheduleOpen] = useState(false);

    useEffect(() => {
        if (isTeacher) load();
    }, [isTeacher, load]);

    const allIds = useMemo(
        () => groups.flatMap((group) => group.changes.map((change) => change.id)),
        [groups],
    );

    const revisionsOf = useMemo(() => {
        const map = new Map<number, number[]>();
        groups.forEach((group) =>
            group.changes.forEach((change) => map.set(change.id, change.ids ?? [change.id])),
        );
        return map;
    }, [groups]);

    useEffect(() => {
        setSelected((prev) => new Set(allIds.filter((id) => prev.has(id))));
    }, [allIds]);

    if (!isTeacher) {
        return <div className="p-8 text-gray-500">Доступно только преподавателю.</div>;
    }

    const toggle = (id: number) => {
        setSelected((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    const toggleGroup = (title: string, ids: number[]) => {
        const every = ids.every((id) => selected.has(id));
        setSelected((prev) => {
            const next = new Set(prev);
            ids.forEach((id) => (every ? next.delete(id) : next.add(id)));
            return next;
        });
        void title;
    };

    const run = async (action: (ids: number[]) => Promise<boolean>, ids: number[]) => {
        if (ids.length === 0 || busy) return;
        setBusy(true);
        await action(ids.flatMap((id) => revisionsOf.get(id) ?? [id]));
        setSelected(new Set());
        setBusy(false);
    };

    const chosen = Array.from(selected);

    return (
        <div className="p-6 max-w-5xl mx-auto">
            <div className="flex items-center justify-between mb-5">
                <div>
                    <h1 className="text-2xl font-bold text-gray-800">Изменения</h1>
                    <p className="text-sm text-gray-500 mt-0.5">
                        {count === 0
                            ? 'Всё опубликовано — ученики видят актуальную версию.'
                            : `Ожидают публикации: ${count}. Ученики их пока не видят.`}
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <button
                        onClick={() => setSelected(new Set(allIds))}
                        disabled={allIds.length === 0}
                        className="px-3 py-1.5 text-sm rounded-lg border-2 border-gray-200 text-gray-700 hover:bg-gray-50 disabled:opacity-40"
                    >
                        Выбрать всё
                    </button>
                    <button
                        onClick={() => run(discard, chosen)}
                        disabled={chosen.length === 0 || busy}
                        className="flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg border-2 border-red-200 text-red-700 hover:bg-red-50 disabled:opacity-40"
                    >
                        <Trash2 size={15} />
                        Отменить
                    </button>
                    <button
                        onClick={() =>
                            setScheduleOpen((open) => {
                                if (!open) setScheduleAt(defaultScheduleAt());
                                return !open;
                            })
                        }
                        disabled={chosen.length === 0 || busy}
                        className="flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg border-2 border-gray-200 text-gray-700 hover:bg-gray-50 disabled:opacity-40"
                    >
                        <CalendarClock size={15} />
                        Запланировать
                    </button>
                    <button
                        onClick={() => run(publish, chosen)}
                        disabled={chosen.length === 0 || busy}
                        className="flex items-center gap-1.5 px-4 py-1.5 text-sm font-semibold rounded-lg bg-green-500 text-white hover:bg-green-600 disabled:opacity-40"
                    >
                        {busy ? <Loader2 size={15} className="animate-spin" /> : <CheckCircle2 size={15} />}
                        Опубликовать{chosen.length > 0 ? ` (${chosen.length})` : ''}
                    </button>
                </div>
            </div>

            {scheduleOpen && chosen.length > 0 && (
                <div className="flex items-center gap-3 mb-4 p-3 rounded-xl border-2 border-gray-200 bg-white">
                    <span className="text-sm text-gray-700">Опубликовать выбранное</span>
                    <input
                        type="datetime-local"
                        value={scheduleAt}
                        onChange={(event) => setScheduleAt(event.target.value)}
                        className="px-2 py-1 text-sm border-2 border-gray-200 rounded-lg"
                    />
                    <button
                        onClick={async () => {
                            if (!scheduleAt || busy) return;
                            setBusy(true);
                            await schedule(
                                chosen.flatMap((id) => revisionsOf.get(id) ?? [id]),
                                new Date(scheduleAt).toISOString(),
                            );
                            setSelected(new Set());
                            setScheduleOpen(false);
                            setScheduleAt(defaultScheduleAt());
                            setBusy(false);
                        }}
                        disabled={!scheduleAt || busy}
                        className="px-3 py-1 text-sm font-semibold rounded-lg bg-amber-400 text-amber-950 disabled:opacity-40"
                    >
                        Запланировать
                    </button>
                    <span className="text-xs text-gray-400">
                        Ученики увидят изменения в это время. Позже сделанные правки не попадут в эту публикацию.
                    </span>
                </div>
            )}

            {scheduled.length > 0 && (
                <div className="mb-5">
                    <h2 className="text-sm font-semibold text-gray-600 mb-2">Запланировано</h2>
                    <div className="flex flex-col gap-2">
                        {scheduled.map((bundle) => (
                            <div
                                key={bundle.id}
                                className="flex items-center gap-3 px-3 py-2 rounded-xl border-2 border-amber-200 bg-amber-50"
                            >
                                <CalendarClock size={16} className="text-amber-700 shrink-0" />
                                <span className="text-sm font-semibold text-amber-900 shrink-0">
                                    {formatMoment(bundle.at)}
                                </span>
                                <span className="text-sm text-amber-800 truncate min-w-0 flex-1 font-mono">
                                    {bundle.changes.map((change) => change.label).join(', ')}
                                </span>
                                <button
                                    onClick={() => cancelSchedule(bundle.id)}
                                    title="Отменить публикацию и вернуть в черновики"
                                    className="shrink-0 p-1 rounded-lg text-amber-800 hover:bg-amber-100"
                                >
                                    <X size={16} />
                                </button>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {!loaded && <div className="text-gray-400 text-sm">Загрузка…</div>}

            {loaded && groups.length === 0 && (
                <div className="border-2 border-dashed border-gray-200 rounded-xl p-10 text-center text-gray-400">
                    Черновиков нет
                </div>
            )}

            <div className="flex flex-col gap-3">
                {groups.map((group) => {
                    const ids = group.changes.map((change) => change.id);
                    const isCollapsed = collapsed.has(group.title);
                    const allChosen = ids.every((id) => selected.has(id));
                    return (
                        <div key={group.title} className="border-2 border-gray-200 rounded-xl bg-white overflow-hidden">
                            <div className="flex items-center gap-2 px-3 py-2 bg-gray-50 border-b-2 border-gray-100">
                                <input
                                    type="checkbox"
                                    checked={allChosen}
                                    onChange={() => toggleGroup(group.title, ids)}
                                    className="w-4 h-4 accent-green-500"
                                />
                                <button
                                    onClick={() =>
                                        setCollapsed((prev) => {
                                            const next = new Set(prev);
                                            if (next.has(group.title)) next.delete(group.title);
                                            else next.add(group.title);
                                            return next;
                                        })
                                    }
                                    className="flex items-center gap-1 text-sm font-semibold text-gray-700"
                                >
                                    {isCollapsed ? <ChevronRight size={16} /> : <ChevronDown size={16} />}
                                    {group.title}
                                </button>
                                <span className="text-xs text-gray-400 ml-auto">{ids.length}</span>
                            </div>
                            {!isCollapsed && (
                                <ul>
                                    {group.changes.map((change) => (
                                        <li
                                            key={change.id}
                                            className="flex items-center gap-2 px-3 py-2 border-b border-gray-100 last:border-b-0"
                                        >
                                            <input
                                                type="checkbox"
                                                checked={selected.has(change.id)}
                                                onChange={() => toggle(change.id)}
                                                className="w-4 h-4 accent-green-500"
                                            />
                                            {hrefFor(change.target) ? (
                                                <Link
                                                    href={hrefFor(change.target) as string}
                                                    title="Открыть"
                                                    className="text-sm text-gray-800 flex-1 min-w-0 truncate font-mono hover:text-green-700 hover:underline"
                                                >
                                                    {change.label}
                                                </Link>
                                            ) : (
                                                <span className="text-sm text-gray-800 flex-1 min-w-0 truncate font-mono">
                                                    {change.label}
                                                </span>
                                            )}
                                            <span
                                                className={`text-xs shrink-0 px-1.5 py-0.5 rounded ${
                                                    change.op === 'delete'
                                                        ? 'bg-red-50 text-red-700'
                                                        : change.op === 'create'
                                                          ? 'bg-green-50 text-green-700'
                                                          : 'text-gray-500'
                                                }`}
                                            >
                                                {change.opTitle}
                                            </span>
                                            <span className="text-xs text-gray-400 shrink-0 w-40 text-right">
                                                {formatMoment(change.updatedAt)}
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
