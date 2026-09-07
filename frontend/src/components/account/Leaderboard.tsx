'use client';
import { useEffect, useState } from 'react';
import { LeaderboardEntry, fetchLeaderboard } from '@/lib/utils/api';
import { useAuthStore } from '@/lib/stores/useAuthStore';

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

export default function Leaderboard({ refreshKey = 0 }: { refreshKey?: number }) {
    const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
    const [loading, setLoading] = useState(true);
    const currentUserId = useAuthStore((s) => s.user?.id);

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
    }, [refreshKey]);

    return (
        <section className="bg-white rounded-2xl shadow-md p-6">
            <h2 className="text-lg font-bold text-gray-800 mb-4">Топ учеников</h2>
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
                            <th className="py-2 text-right">Вторичный балл</th>
                            <th className="py-2 text-right">Первичный балл</th>
                            <th className="py-2 text-right">Последняя попытка</th>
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
                                <td className="py-2 text-gray-800">{entry.login}</td>
                                <td className="py-2 text-right text-green-600">
                                    {entry.secondaryScore.toFixed(1)}
                                </td>
                                <td className="py-2 text-right text-gray-800">
                                    {entry.primaryScore.toFixed(1)}/29
                                </td>
                                <td className="py-2 text-right text-gray-500 whitespace-nowrap">
                                    {formatSubmission(entry.lastSubmission)}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            )}
        </section>
    );
}
