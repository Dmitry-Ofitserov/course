'use client';

import { useEffect, useState } from 'react';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import {
    UsageActivity,
    UsageMeasures,
    UsagePeriods,
    UsageSummary,
    fetchUsageActivity,
    fetchUsageSummary,
} from '@/lib/utils/api';

const WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

type Selection = { kind: 'student'; id: number; name: string } | { kind: 'guests' };

export function formatDuration(seconds: number): string {
    if (!seconds) return '—';
    const minutes = Math.round(seconds / 60);
    if (minutes < 1) return '<1 мин';
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    if (hours === 0) return `${rest} мин`;
    return rest ? `${hours} ч ${rest} мин` : `${hours} ч`;
}

function formatMoment(value: string): string {
    return new Date(value).toLocaleString('ru-RU', {
        timeZone: 'Europe/Moscow', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
    });
}

function formatTime(value: string): string {
    return new Date(value).toLocaleTimeString('ru-RU', { timeZone: 'Europe/Moscow', hour: '2-digit', minute: '2-digit' });
}

function lastSeenText(value: string | null): string {
    if (!value) return 'ещё не заходил';
    const days = Math.floor((Date.now() - new Date(value).getTime()) / 86_400_000);
    if (days <= 0) return 'последний визит сегодня';
    if (days === 1) return 'последний визит вчера';
    return `последний визит ${days} дн. назад`;
}

const count = (value: number) => (value ? String(value) : '—');

type Column = { title: string; cell: (m: UsageMeasures, guests: boolean) => string };

const COLUMNS: Column[] = [
    { title: 'Визиты', cell: (m) => count(m.visits) },
    { title: 'Время', cell: (m) => formatDuration(m.seconds) },
    { title: 'Ответы', cell: (m) => (m.teacherAnswers ? `${count(m.answers)} (${m.teacherAnswers})` : count(m.answers)) },
    { title: 'Решено задач', cell: (m) => count(m.solved) },
    { title: 'Уроки', cell: (m, guests) => (guests ? '—' : count(m.lessons)) },
    { title: 'Дз решено', cell: (m, guests) => (guests ? '—' : count(m.homework)) },
    { title: 'Доска', cell: (m) => formatDuration(m.boardSeconds) },
];

function Card({ title, week, total, accent }: { title: string; week: string; total: string; accent: string }) {
    return (
        <div className="bg-white rounded-2xl px-5 py-4 flex flex-col gap-1.5 border-2" style={{ borderColor: accent }}>
            <div className="text-[13.5px] font-semibold text-gray-700">{title}</div>
            <div className="flex items-baseline gap-2.5">
                <span className="text-[32px] font-bold tabular-nums leading-none">{week}</span>
                <span className="text-sm text-gray-600">за 7 дней</span>
            </div>
            <div className="text-[13.5px] text-gray-700 tabular-nums">{total}</div>
        </div>
    );
}

function Row({
    name,
    note,
    periods,
    guests = false,
    tone,
    selected,
    onSelect,
}: {
    name: string;
    note: string;
    periods: UsagePeriods;
    guests?: boolean;
    tone: string;
    selected: boolean;
    onSelect?: () => void;
}) {
    return (
        <tr className={tone} style={selected ? { outline: '2px solid var(--type-code-dark)', outlineOffset: -2 } : undefined}>
            <th scope="row" className="text-left px-5 py-2.5 font-semibold">
                {onSelect ? (
                    <button type="button" onClick={onSelect} className="text-left hover:underline underline-offset-2">
                        {name}
                    </button>
                ) : name}
                <span className="block text-xs font-medium text-gray-600">{note}</span>
            </th>
            {COLUMNS.map((column) => (
                <FragmentCells key={column.title} week={column.cell(periods.week, guests)} total={column.cell(periods.total, guests)} />
            ))}
        </tr>
    );
}

function FragmentCells({ week, total }: { week: string; total: string }) {
    return (
        <>
            <td className={`text-right pl-2 pr-2 py-2.5 border-l-2 border-gray-100 tabular-nums ${week === '—' ? 'text-gray-400' : ''}`}>{week}</td>
            <td className={`text-right pl-2 pr-3 py-2.5 tabular-nums ${total === '—' ? 'text-gray-400' : ''}`}>{total}</td>
        </>
    );
}

function ActivityPanel({ selection }: { selection: Selection }) {
    const [activity, setActivity] = useState<UsageActivity | null>(null);
    const userId = selection.kind === 'student' ? selection.id : null;

    useEffect(() => {
        let alive = true;
        setActivity(null);
        fetchUsageActivity(userId).then((data) => { if (alive) setActivity(data); });
        return () => { alive = false; };
    }, [userId]);

    const title = selection.kind === 'student' ? selection.name : 'Гости';
    const peak = Math.max(1, ...(activity?.grid.flat() ?? [1]));

    return (
        <section aria-label={`Когда заходит: ${title}`} className="bg-white rounded-[18px] p-5 flex flex-col gap-4">
            <h2 className="m-0 text-lg font-bold">Когда {selection.kind === 'student' ? `заходит ${title}` : 'заходят гости'}</h2>
            {!activity ? (
                <div className="text-gray-500 text-sm">Загрузка…</div>
            ) : (
                <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-6 items-start">
                    <div className="flex flex-col gap-2">
                        <div className="text-[13px] text-gray-600">Время на сайте по дням недели и часам (по Москве) за последние {activity.gridDays} дней</div>
                        <table className="border-separate border-spacing-[2px] text-[11px]">
                            <thead>
                                <tr>
                                    <th />
                                    {Array.from({ length: 24 }, (_, hour) => (
                                        <th key={hour} scope="col" className="font-medium text-gray-500 w-[22px]">{hour % 3 === 0 ? hour : ''}</th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {activity.grid.map((hours, day) => (
                                    <tr key={day}>
                                        <th scope="row" className="pr-1.5 text-right font-semibold text-gray-600">{WEEKDAYS[day]}</th>
                                        {hours.map((seconds, hour) => (
                                            <td
                                                key={hour}
                                                title={`${WEEKDAYS[day]}, ${hour}:00–${hour + 1}:00 · ${formatDuration(seconds)}`}
                                                className="h-[20px] rounded-[4px]"
                                                style={{
                                                    backgroundColor: seconds
                                                        ? `color-mix(in srgb, var(--success-dark) ${Math.round(20 + 80 * (seconds / peak))}%, white)`
                                                        : 'var(--bg-dark)',
                                                }}
                                            />
                                        ))}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    <div className="flex flex-col gap-2 min-w-0">
                        <div className="text-[13px] text-gray-600">
                            {selection.kind === 'student' ? 'Последние визиты' : 'Последние гости'}
                        </div>
                        {activity.sessions.length === 0 ? (
                            <div className="text-sm text-gray-500">Пока ни одного визита</div>
                        ) : (
                            <div className="max-h-[360px] overflow-y-auto thin-scroll">
                                <table className="w-full text-sm tabular-nums">
                                    <thead>
                                        <tr className="text-left text-xs text-gray-600 border-b-2 border-gray-200">
                                            {selection.kind === 'guests' && <th className="py-1.5 font-semibold">Гость</th>}
                                            <th className="py-1.5 font-semibold">Когда</th>
                                            <th className="py-1.5 font-semibold text-right">Время</th>
                                            <th className="py-1.5 font-semibold text-right">Ответы</th>
                                            <th className="py-1.5 font-semibold text-right">Решено</th>
                                            <th className="py-1.5 font-semibold text-right">Доска</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {activity.sessions.map((session) => (
                                            <tr key={`${session.startedAt}-${session.guestNumber}`} className="border-b border-gray-100">
                                                {selection.kind === 'guests' && <td className="py-1.5">№ {session.guestNumber}</td>}
                                                <td className="py-1.5">{formatMoment(session.startedAt)}–{formatTime(session.lastSeenAt)}</td>
                                                <td className="py-1.5 text-right">{formatDuration(session.activeSeconds)}</td>
                                                <td className="py-1.5 text-right">{count(session.answers)}</td>
                                                <td className="py-1.5 text-right">{count(session.solved)}</td>
                                                <td className="py-1.5 text-right">{formatDuration(session.boardSeconds)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </div>
            )}
        </section>
    );
}

export default function StatsPage() {
    const isTeacher = useAuthStore((s) => s.user?.role === 'teacher');
    const [summary, setSummary] = useState<UsageSummary | null>(null);
    const [selection, setSelection] = useState<Selection | null>(null);

    useEffect(() => {
        if (isTeacher) fetchUsageSummary().then(setSummary);
    }, [isTeacher]);

    if (!isTeacher) return <div className="p-10 text-gray-500">Статистика видна только преподавателю</div>;
    if (!summary) return <div className="p-10 text-gray-500">Загрузка…</div>;

    const { guests, total } = summary;
    const average = (seconds: number, visits: number) => formatDuration(visits ? seconds / visits : 0);
    const share = guests.total.visits ? Math.round(((guests.total.answered ?? 0) / guests.total.visits) * 100) : 0;
    const isSelected = (candidate: Selection) =>
        selection != null && selection.kind === candidate.kind
        && (candidate.kind === 'guests' || (selection.kind === 'student' && selection.id === candidate.id));

    return (
        <div className="px-10 pt-8 pb-12 flex flex-col gap-6">
            <div className="flex items-baseline gap-4 flex-wrap">
                <h1 className="m-0 text-[26px] font-bold">Статистика</h1>
                <span className="text-sm text-gray-600">
                    Видна только вам. Время считается, пока вкладка открыта и с ней что-то делают; после 10 минут без действий отсчёт встаёт.
                </span>
            </div>

            <section aria-label="Коротко" className="grid grid-cols-4 gap-4">
                <Card title="Гости попробовали сайт" week={String(guests.week.visits)} total={`всего ${guests.total.visits}`} accent="var(--type-code)" />
                <Card
                    title="Гости отправили хоть один ответ"
                    week={String(guests.week.answered ?? 0)}
                    total={`всего ${guests.total.answered ?? 0} · ${share}% попробовавших`}
                    accent="var(--type-code)"
                />
                <Card
                    title="Среднее время гостя"
                    week={average(guests.week.seconds, guests.week.visits)}
                    total={`за всё время ${average(guests.total.seconds, guests.total.visits)}`}
                    accent="var(--type-code)"
                />
                <Card title="Ученики на сайте" week={formatDuration(total.week.seconds)} total={`всего ${formatDuration(total.total.seconds)}`} accent="var(--success)" />
            </section>

            <section aria-label="По ученикам" className="bg-white rounded-[18px] pt-2 pb-3 overflow-x-auto">
                <table className="w-full text-sm border-collapse">
                    <thead>
                        <tr>
                            <th scope="col" rowSpan={2} className="text-left px-5 py-3 text-[13px] font-bold text-gray-700 border-b-2 border-gray-200 w-[220px]">Ученик</th>
                            {COLUMNS.map((column) => (
                                <th key={column.title} scope="colgroup" colSpan={2} className="px-2 pt-3 pb-1 text-[13px] font-bold text-center border-l-2 border-gray-100">{column.title}</th>
                            ))}
                        </tr>
                        <tr>
                            {COLUMNS.map((column) => (
                                <FragmentHeads key={column.title} />
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {summary.students.map((student) => (
                            <Row
                                key={student.id}
                                name={student.login}
                                note={lastSeenText(student.lastSeen)}
                                periods={student}
                                tone="border-t border-gray-100"
                                selected={isSelected({ kind: 'student', id: student.id, name: student.login })}
                                onSelect={() => setSelection({ kind: 'student', id: student.id, name: student.login })}
                            />
                        ))}
                        <Row
                            name="Все ученики"
                            note={`${summary.students.length} учеников`}
                            periods={total}
                            tone="border-t-2 border-gray-200 bg-gray-50 font-bold"
                            selected={false}
                        />
                        <Row
                            name="Гости"
                            note="пробные аккаунты, без имён"
                            periods={guests}
                            guests
                            tone="border-t-2 border-gray-200 bg-[var(--type-code-light)]"
                            selected={isSelected({ kind: 'guests' })}
                            onSelect={() => setSelection({ kind: 'guests' })}
                        />
                    </tbody>
                </table>
            </section>

            {selection ? (
                <ActivityPanel selection={selection} />
            ) : (
                <p className="m-0 text-sm text-gray-600">Нажмите на ученика или на «Гости», чтобы увидеть, когда именно заходят на сайт.</p>
            )}

            <p className="m-0 text-[13px] text-gray-600">
                В скобках — ответы, которые вы отправили за ученика. Визиты и время считаются с того дня, как появилась эта страница; ответы и решённые задачи — за всё время.
            </p>
        </div>
    );
}

function FragmentHeads() {
    return (
        <>
            <th scope="col" className="px-2 pb-2.5 text-xs font-semibold text-gray-600 text-right border-b-2 border-gray-200 border-l-2 border-l-gray-100">7 дней</th>
            <th scope="col" className="pl-2 pr-3 pb-2.5 text-xs font-semibold text-gray-600 text-right border-b-2 border-gray-200">всего</th>
        </>
    );
}
