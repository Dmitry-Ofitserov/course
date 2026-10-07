'use client';

import { EyeOff } from 'lucide-react';
import type { LeaderboardEntry } from '@/lib/utils/api';
import { formatDay } from '@/lib/utils/parent';

export default function ParentLeaderboard({ entries, studentId }: { entries: LeaderboardEntry[]; studentId: number }) {
    return (
        <div className="flex flex-col gap-1 p-2">
            {entries.map((entry, index) => {
                const own = entry.id === studentId;
                return (
                    <div
                        key={entry.id}
                        data-e2e="parent-rank"
                        className={`flex items-center gap-2.5 px-3 py-1.5 rounded-xl ${own ? 'bg-green-50 ring-1 ring-green-300' : 'bg-white shadow-sm'}`}
                    >
                        <span className="w-5 shrink-0 text-center text-sm text-gray-400 tabular-nums">{index + 1}</span>
                        <div className="flex-1 min-w-0 flex flex-col">
                            <span className={`flex items-center gap-1 text-[13px] truncate ${
                                entry.redacted ? 'italic text-gray-400' : own ? 'font-semibold text-gray-800' : 'text-gray-800'
                            }`}>
                                <span className="truncate">{entry.login}</span>
                                {entry.redacted && <EyeOff size={12} className="shrink-0" />}
                            </span>
                            <span className="text-[11px] text-gray-400 whitespace-nowrap">
                                {entry.startedAt ? `занимается с ${formatDay(entry.startedAt)}` : 'занятий ещё не было'}
                            </span>
                        </div>
                        <div className="shrink-0 flex flex-col items-end">
                            <span className="text-base font-bold text-green-600 tabular-nums">{entry.secondaryScore.toFixed(1)}</span>
                            <span className="text-[10px] text-gray-400 tabular-nums">{entry.primaryScore.toFixed(1)}/29 п.</span>
                        </div>
                    </div>
                );
            })}
        </div>
    );
}
