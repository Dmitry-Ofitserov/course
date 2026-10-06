'use client'

import { use, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { TestResults, TestResultTask, fetchTestResults } from '@/lib/utils/api';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import { useViewedUserId } from '@/lib/stores/useViewStore';
import { secondaryForPrimary as toSecondary } from '@/lib/utils/progressCalculator';
import { useConversion } from '@/lib/stores/useConversion';
import { formatExamPoints, slotLabels } from '@/lib/utils/examSlots';
import { useAnswerCounts } from '@/lib/stores/useAnswerCounts';

const NAVY = '#16345b';
const TEAL = '#2bb3a0';


function formatAnswer(arr: string[], count: number): string {
    const vals = (arr || []).map((x) => String(x ?? ''));
    if (count <= 1) return vals[0] ?? '';
    const lines: string[] = [];
    for (let i = 0; i < vals.length; i += 2) {
        const line = vals.slice(i, i + 2).filter((v) => v !== '').join(' ');
        if (line !== '') lines.push(line);
    }
    return lines.join('\n');
}

function ResultsTable({ rows, labels }: { rows: TestResultTask[]; labels: Record<number, string> }) {
    const answerCounts = useAnswerCounts();
    return (
        <table className="border-collapse text-sm">
            <thead>
                <tr className="text-gray-700">
                    <th className="border border-gray-300 px-2 py-1 font-semibold w-[42px]">№</th>
                    <th className="border border-gray-300 px-2 py-1 font-semibold w-[60px]">Балл</th>
                    <th className="border border-gray-300 px-2 py-1 font-semibold w-[100px] leading-tight">Ваш<br />ответ</th>
                    <th className="border border-gray-300 px-2 py-1 font-semibold w-[150px] leading-tight">Правильный<br />ответ</th>
                </tr>
            </thead>
            <tbody>
                {rows.map((r) => {
                    const count = answerCounts[r.examNumber ?? r.taskNumber] || 1;
                    return (
                        <tr key={r.taskNumber}>
                            <td className="border border-gray-300 px-2 py-1 text-center font-semibold" style={{ color: NAVY }}>{labels[r.taskNumber] ?? r.taskNumber}</td>
                            <td className="border border-gray-300 px-2 py-1 text-center">{formatExamPoints(r.points)}</td>
                            <td className="border border-gray-300 px-2 py-1 text-center whitespace-pre-line">{formatAnswer(r.yourAnswer, count)}</td>
                            <td className="border border-gray-300 px-2 py-1 text-center whitespace-pre-line">{formatAnswer(r.correctAnswer, count)}</td>
                        </tr>
                    );
                })}
            </tbody>
        </table>
    );
}

export default function TestResultsPage({ params }: { params: Promise<{ testId: string }> }) {
    useConversion();
    const { testId } = use(params);
    const id = parseInt(testId);
    const router = useRouter();
    const isTeacher = useAuthStore((s) => s.user?.role === 'teacher');
    const viewedUserId = useViewedUserId();
    const actingFor = isTeacher ? viewedUserId : null;

    const [data, setData] = useState<TestResults | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            const d = await fetchTestResults(id, actingFor);
            if (cancelled) return;
            setData(d);
            setLoading(false);
        })();
        return () => { cancelled = true; };
    }, [id, actingFor]);

    const finish = () => router.push('/exams');

    return (
        <div className="min-h-screen flex flex-col" style={{ backgroundColor: '#e8eef7' }}>
            <div className="h-[52px] shrink-0 flex items-center px-5 text-white font-semibold text-lg" style={{ backgroundColor: NAVY }}>
                Единый государственный экзамен Информатика и ИКТ (КЕГЭ)
            </div>

            {loading ? (
                <div className="flex-1 flex items-center justify-center text-gray-400">Загрузка...</div>
            ) : !data ? (
                <div className="flex-1 flex flex-col items-center justify-center gap-4 text-gray-500">
                    <div>Результаты недоступны</div>
                    <button onClick={finish} className="px-4 py-2 rounded bg-gray-200 hover:bg-gray-300">К списку</button>
                </div>
            ) : (
                <div className="flex-1 overflow-auto py-8 px-4 flex flex-col items-center">
                    <div className="bg-white rounded-md shadow-sm w-full max-w-3xl text-center py-4 mb-4">
                        <span className="text-2xl font-medium" style={{ color: NAVY }}>
                            КИМ № {data.kim} &nbsp;&nbsp; БР № {data.br}
                        </span>
                    </div>

                    <div className="text-lg mb-6">
                        Дано ответов <b>{data.answeredCount}/{data.total}</b>
                    </div>

                    <div className="flex gap-8 items-start justify-center">
                        <div className="text-center pt-6 shrink-0">
                            <div className="text-gray-600">Результаты экзамена</div>
                            <div className="text-4xl font-semibold my-1" style={{ color: NAVY }}>
                                {toSecondary(data.primaryScore)}/100
                            </div>
                            <div className="text-gray-600">Первичный балл: {formatExamPoints(data.primaryScore)}/{data.maxPrimary}</div>
                        </div>

                        <ResultsTable rows={data.tasks.filter((t) => (t.examNumber ?? t.taskNumber) <= 18)} labels={slotLabels(data.tasks)} />
                        <ResultsTable rows={data.tasks.filter((t) => (t.examNumber ?? t.taskNumber) > 18)} labels={slotLabels(data.tasks)} />
                    </div>

                    <button
                        onClick={finish}
                        className="mt-8 px-6 py-3 rounded-md text-white font-medium"
                        style={{ backgroundColor: TEAL }}
                    >
                        Завершить экзамен
                    </button>
                </div>
            )}
        </div>
    );
}
