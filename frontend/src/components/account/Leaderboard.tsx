'use client';
import { useEffect, useState } from 'react';
import { EyeOff, LogIn, UserX } from 'lucide-react';
import { LeaderboardEntry, fetchLeaderboard, setPrivacy, setStudentDeactivated } from '@/lib/utils/api';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import { useViewStore, useViewedUserId } from '@/lib/stores/useViewStore';
import { useImpersonationStore } from '@/lib/stores/useImpersonationStore';
import { usePresenceStore } from '@/lib/stores/usePresenceStore';
import StatusDot from '@/components/presence/StatusDot';
import StudentOverviewModal from './StudentOverviewModal';
import { formatDay } from '@/lib/utils/parent';

function formatSubmission(value: string | null): string {
    if (!value) return '—';
    const date = new Date(value);
    return date.toLocaleString('ru-RU', {
        hour: '2-digit',
        minute: '2-digit',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
    });
}

export default function Leaderboard({
    refreshKey = 0,
    onDeactivated,
}: {
    refreshKey?: number;
    onDeactivated?: () => void;
}) {
    const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
    const [loading, setLoading] = useState(true);
    const currentUserId = useAuthStore((s) => s.user?.id);
    const currentLogin = useAuthStore((s) => s.user?.login);
    const isTeacher = useAuthStore((s) => s.user?.role === 'teacher');
    const isGuest = useAuthStore((s) => s.user?.role === 'guest');
    const loadMe = useAuthStore((s) => s.loadMe);
    const impersonate = useImpersonationStore((s) => s.start);
    const busy = useImpersonationStore((s) => s.busy);
    const studentsRevision = useViewStore((s) => s.revision);
    const presence = usePresenceStore((s) => s.students);
    const refreshPresence = usePresenceStore((s) => s.refresh);
    const rosterKey = presence.map((entry) => entry.id).join(',');
    const viewedUserId = useViewedUserId();
    const viewedLogin = useViewStore((s) => s.viewedLogin);
    const [savingPrivacy, setSavingPrivacy] = useState(false);
    const [localKey, setLocalKey] = useState(0);
    const [overview, setOverview] = useState<{ id: number; name: string } | null>(null);

    useEffect(() => {
        let active = true;
        setLoading(true);
        fetchLeaderboard().then((data) => {
            if (active) {
                setEntries(data);
                setLoading(false);
            }
        });
        return () => {
            active = false;
        };
    }, [refreshKey, localKey, studentsRevision, currentLogin, rosterKey]);

    const statusOf = (id: number) => presence.find((entry) => entry.id === id) ?? null;

    const privacyTarget = isTeacher ? viewedUserId : currentUserId ?? null;
    const privacyOn = entries.find((entry) => entry.id === privacyTarget)?.anonymous ?? false;
    const privacyLabel = isTeacher
        ? viewedLogin
            ? `Скрыть имя и активность: ${viewedLogin}`
            : 'Выберите ученика'
        : 'Скрыть имя и активность';
    const privacyTitle = isTeacher
        ? viewedLogin
            ? `Скрыть имя и активность ученика ${viewedLogin} от других учеников`
            : 'Выберите ученика, чтобы скрыть его имя'
        : 'Другие ученики увидят «Скрытый ученик» без отметки о том, в сети вы или нет. Преподаватель видит всё как обычно.';

    const togglePrivacy = async () => {
        if (privacyTarget == null) return;
        setSavingPrivacy(true);
        const res = await setPrivacy(!privacyOn, isTeacher ? privacyTarget : null);
        setSavingPrivacy(false);
        if (!res.ok) return;
        if (!isTeacher) await loadMe();
        refreshPresence();
        setLocalKey((key) => key + 1);
    };

    const deactivate = async (entry: LeaderboardEntry) => {
        if (!(await setStudentDeactivated(entry.id, true))) return;
        refreshPresence();
        setLocalKey((key) => key + 1);
        onDeactivated?.();
    };

    return (
        <section className="bg-white rounded-2xl shadow-md p-6">
            <div className="flex items-center justify-between gap-3 mb-4">
                <h2 className="text-lg font-bold text-gray-800">Топ учеников</h2>
                {!isGuest && <button
                    onClick={togglePrivacy}
                    disabled={savingPrivacy || privacyTarget == null}
                    role="switch"
                    aria-checked={privacyOn}
                    title={privacyTitle}
                    className="flex items-center gap-2 text-xs text-gray-500 disabled:opacity-40 disabled:cursor-default hover:text-gray-700"
                >
                    <EyeOff size={14} className="shrink-0" />
                    <span className="truncate max-w-[220px]">{privacyLabel}</span>
                    <span
                        className={`shrink-0 w-8 h-[18px] rounded-full p-[2px] transition-colors ${
                            privacyOn ? 'bg-green-500' : 'bg-gray-300'
                        }`}
                    >
                        <span
                            className={`block w-[14px] h-[14px] rounded-full bg-white transition-transform ${
                                privacyOn ? 'translate-x-[14px]' : ''
                            }`}
                        />
                    </span>
                </button>}
            </div>
            {isGuest && (
                <p className="-mt-2 mb-3 text-sm text-gray-600 bg-amber-50 border-2 border-amber-200 rounded-lg px-3 py-2">
                    Это вымышленные ученики: так рейтинг выглядит в настоящем аккаунте. Вы в нём настоящий — ваш балл считается по тому, что вы решили.
                </p>
            )}
            {loading ? (
                <div className="text-gray-400 text-sm">Загрузка...</div>
            ) : entries.length === 0 ? (
                <div className="text-gray-400 text-sm">Пока нет учеников</div>
            ) : (
                <table className="w-full text-sm">
                    <thead>
                        <tr className="text-gray-500 text-left border-b border-gray-200">
                            <th className="py-2 w-8">#</th>
                            <th className="py-2">Логин</th>
                            <th className="py-2 pl-3 text-right leading-tight">
                                <span className="block">Вторичный</span>
                                <span className="block">балл</span>
                            </th>
                            <th className="py-2 pl-3 text-right leading-tight">
                                <span className="block">Первичный</span>
                                <span className="block">балл</span>
                            </th>
                            <th className="py-2 pl-3 text-right leading-tight" title="Дата первого урока">
                                <span className="block">Занимается</span>
                                <span className="block">с</span>
                            </th>
                            <th className="py-2 pl-3 text-right leading-tight">
                                <span className="block">Последняя</span>
                                <span className="block">попытка</span>
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {entries.map((entry, index) => (
                            <tr
                                key={entry.id}
                                className={`border-b border-gray-100 ${
                                    entry.id === currentUserId ? 'bg-green-50 font-medium' : ''
                                }`}
                            >
                                <td className="py-2 text-gray-500">{index + 1}</td>
                                <td className="py-2 text-gray-800">
                                    <span className="inline-flex items-center gap-1.5">
                                        {!entry.mock && (isTeacher || !entry.anonymous) ? (
                                            <StatusDot
                                                online={!!statusOf(entry.id)?.online}
                                                focused={!!statusOf(entry.id)?.focused}
                                            />
                                        ) : (
                                            <span className="w-2 shrink-0" />
                                        )}
                                        {entry.mock ? (
                                            <span title="Вымышленный ученик">{entry.login}</span>
                                        ) : (
                                            <button
                                                onClick={() => setOverview({ id: entry.id, name: entry.login })}
                                                title="Посмотреть прогресс"
                                                className={`text-left hover:underline underline-offset-2 ${
                                                    entry.redacted ? 'text-gray-400 italic' : 'hover:text-green-700'
                                                }`}
                                            >
                                                {entry.login}
                                            </button>
                                        )}
                                        {entry.anonymous && !entry.redacted && (
                                            <span
                                                title="Ученик скрыл имя и активность от других учеников"
                                                className="shrink-0 text-gray-400"
                                            >
                                                <EyeOff size={13} />
                                            </span>
                                        )}
                                        {isTeacher && entry.id !== currentUserId && (
                                            <button
                                                onClick={() => impersonate(entry.id)}
                                                disabled={busy}
                                                title={`Войти как ${entry.login}`}
                                                className="p-0.5 rounded text-gray-300 hover:text-purple-600 hover:bg-purple-50 disabled:opacity-40"
                                            >
                                                <LogIn size={14} />
                                            </button>
                                        )}
                                        {isTeacher && entry.id !== currentUserId && (
                                            <button
                                                onClick={() => deactivate(entry)}
                                                title={`Деактивировать ${entry.login}: убрать из рейтинга (вход останется)`}
                                                className="p-0.5 rounded text-gray-300 hover:text-red-600 hover:bg-red-50"
                                            >
                                                <UserX size={14} />
                                            </button>
                                        )}
                                    </span>
                                </td>
                                <td className="py-2 pl-3 text-right text-green-600 whitespace-nowrap">
                                    {entry.secondaryScore.toFixed(1)}
                                </td>
                                <td className="py-2 pl-3 text-right text-gray-800 whitespace-nowrap">
                                    {entry.primaryScore.toFixed(1)}/29
                                </td>
                                <td className="py-2 pl-3 text-right text-gray-500 whitespace-nowrap">
                                    {entry.startedAt ? formatDay(entry.startedAt) : '—'}
                                </td>
                                <td className="py-2 pl-3 text-right text-gray-500 whitespace-nowrap">
                                    {formatSubmission(entry.lastSubmission)}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            )}
            {overview && (
                <StudentOverviewModal
                    studentId={overview.id}
                    fallbackName={overview.name}
                    onClose={() => setOverview(null)}
                />
            )}
        </section>
    );
}
