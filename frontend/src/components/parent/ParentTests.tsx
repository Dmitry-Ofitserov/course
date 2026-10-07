'use client';

import type { MockResult } from '@/lib/utils/api';
import { secondaryForPrimary } from '@/lib/utils/progressCalculator';
import { formatExamPoints } from '@/lib/utils/examSlots';
import { formatMoment } from '@/lib/utils/parent';
import { useConversion } from '@/lib/stores/useConversion';

function newestFirst(results: MockResult[]): MockResult[] {
    return [...results].sort((a, b) => {
        if (!a.submittedAt || !b.submittedAt) return a.submittedAt ? 1 : b.submittedAt ? -1 : b.testId - a.testId;
        return Date.parse(b.submittedAt) - Date.parse(a.submittedAt);
    });
}

export default function ParentTests({ results }: { results: MockResult[] }) {
    useConversion();
    if (results.length === 0) {
        return <div className="p-8 text-center text-sm text-gray-400">Пробников пока не было</div>;
    }
    return (
        <div className="flex flex-col gap-1.5 p-2">
            {newestFirst(results).map((r) => {
                const finished = !!r.submittedAt;
                return (
                    <div key={r.testId} data-e2e="parent-test" className="flex items-center gap-3 px-3 py-2 bg-white rounded-xl shadow-sm">
                        <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                            <span className="text-[13px] font-semibold text-gray-800 truncate">{r.title}</span>
                            <span className="text-[11px] text-gray-400 truncate">{r.panelTitle}</span>
                            <span className="text-xs text-gray-600 whitespace-nowrap">
                                {finished ? formatMoment(r.submittedAt) : <span className="text-amber-600">ещё не завершён</span>}
                                <span className="text-gray-400"> · верно </span>
                                <span className="tabular-nums font-medium">{r.correctCount}/{r.answeredCount}</span>
                            </span>
                        </div>
                        <div className="shrink-0 flex flex-col items-center">
                            <span
                                className={`min-w-[42px] text-center rounded-lg px-2 py-1 text-base font-bold tabular-nums ${
                                    finished ? 'bg-green-500 text-white' : 'bg-gray-100 text-gray-500'
                                }`}
                            >
                                {secondaryForPrimary(r.primaryScore)}
                            </span>
                            <span className="text-[10px] text-gray-400 tabular-nums mt-0.5">
                                {formatExamPoints(r.primaryScore)}/{r.maxPrimary} п.
                            </span>
                        </div>
                    </div>
                );
            })}
            <p className="px-2 pt-1 text-[11px] text-gray-400 leading-snug">
                Крупное число — балл по 100-балльной шкале, под ним — первичные баллы. «Верно» — сколько заданий решено правильно из тех, на которые дан ответ.
            </p>
        </div>
    );
}
