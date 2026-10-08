'use client';

import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, FileCheck2, LayoutGrid, Loader2, Trophy } from 'lucide-react';
import { ParentView, StudentGoal, fetchParentView } from '@/lib/utils/api';
import { formatPoints } from '@/lib/utils/lessons';
import { formatLongDay } from '@/lib/utils/parent';
import { pluralRu } from '@/lib/utils/tooltips';
import { useProgressStore } from '@/lib/stores/useProgressStore';
import { useConversionStore } from '@/lib/stores/useConversionStore';
import { useTaskConfigStore } from '@/lib/stores/useTaskConfigStore';
import { useStagingStore } from '@/lib/stores/useStagingStore';
import { closeTooltipNow, useTooltipStore } from '@/lib/stores/useTooltipStore';
import { TooltipTapContext } from '@/components/tooltips/useInfoTooltip';
import ParentTooltipSheet from './ParentTooltipSheet';
import { useProgressPulse } from '@/lib/utils/progressPulse';
import { ProgressBar } from '@/components/ProgressBar';
import { ProgressSourceProvider } from '@/components/home-page/ProgressSource';
import ParentLessons from './ParentLessons';
import ParentTasks from './ParentTasks';
import ParentTests from './ParentTests';
import ParentLeaderboard from './ParentLeaderboard';

type Tab = 'lessons' | 'tasks' | 'tests' | 'top';

const TABS: { key: Tab; title: string; icon: typeof CalendarDays }[] = [
    { key: 'lessons', title: 'Уроки', icon: CalendarDays },
    { key: 'tasks', title: 'Задания', icon: LayoutGrid },
    { key: 'tests', title: 'Пробники', icon: FileCheck2 },
    { key: 'top', title: 'Рейтинг', icon: Trophy },
];

function hydrate(view: ParentView) {
    useConversionStore.getState().hydrate(view.conversion);
    const { view: contentView, version } = useStagingStore.getState();
    useConversionStore.setState({ key: `${contentView}:${version}` });
    useTaskConfigStore.getState().hydrate(view.taskGroups);
    useTooltipStore.getState().hydrate(view.tooltips);
    useProgressStore.getState().hydrateProgress(view.id, view.userProgress);
}

function GoalLine({ goal, reached }: { goal: StudentGoal; reached: boolean }) {
    const value = goal.targetSecondary;
    const unit = Number.isInteger(Number(formatPoints(value, 1)))
        ? pluralRu(Number(formatPoints(value, 1)), ['балл', 'балла', 'баллов'])
        : 'балла';
    const left = goal.weeksLeft > 0
        ? `ещё ${goal.weeksLeft} ${pluralRu(goal.weeksLeft, ['неделя', 'недели', 'недель'])}`
        : 'срок прошёл';
    return (
        <div data-e2e="parent-goal" className="flex items-baseline justify-between gap-2 px-4 pt-2 text-[13px]">
            <span className={`whitespace-nowrap ${reached ? 'text-green-700' : 'text-gray-700'}`}>
                Цель: <b className="tabular-nums">{formatPoints(value, 1)}</b> {unit}
                {reached && ' — достигнута'}
            </span>
            <span className="text-gray-400 whitespace-nowrap truncate">
                к {formatLongDay(goal.deadlineEnd)} · {left}
            </span>
        </div>
    );
}

function TotalBar({ studentId, goal }: { studentId: number; goal: StudentGoal | null }) {
    const progressData = useProgressStore((s) => s.progressData);
    const secondary = useProgressPulse((progressData?.secondaryScore ?? 0) / 100, studentId);
    const primary = useProgressPulse((progressData?.primaryScore ?? 0) / 29, studentId);
    const reached = !!goal && (progressData?.secondaryScore ?? 0) >= goal.targetSecondary;
    return (
        <>
            {goal && <GoalLine goal={goal} reached={reached} />}
            <div data-e2e="parent-total" className={`flex items-center gap-3 px-4 ${goal ? 'pt-2.5' : 'pt-2'}`}>
                <div className="relative flex-1">
                    <ProgressBar
                        pulse={secondary}
                        height={24}
                        label={
                            <span className="font-bold text-[20px] leading-none tabular-nums inline-block min-w-[5ch] text-center">
                                {(secondary.shown * 100).toFixed(1)}
                            </span>
                        }
                    />
                    {goal && (
                        <span
                            data-e2e="parent-goal-mark"
                            className="pointer-events-none absolute -top-[6px] -bottom-[6px] -translate-x-1/2 flex flex-col justify-between"
                            style={{ left: `${Math.min(1, goal.targetSecondary / 100) * 100}%` }}
                        >
                            {[0, 1].map((i) => (
                                <span
                                    key={i}
                                    className={`h-[9px] w-[3px] rounded-full ${reached ? 'bg-green-600' : 'bg-gray-800'}`}
                                    style={{ boxShadow: '0 0 0 1.5px white' }}
                                />
                            ))}
                        </span>
                    )}
                </div>
                <span className="shrink-0 text-brown-800 font-semibold text-sm tabular-nums whitespace-nowrap">
                    {(primary.shown * 29).toFixed(1)}/29
                </span>
            </div>
        </>
    );
}

export default function ParentPage({ token }: { token: string }) {
    const [view, setView] = useState<ParentView | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [tab, setTab] = useState<Tab>('lessons');
    const completionData = useProgressStore((s) => s.completionData);
    const progressData = useProgressStore((s) => s.progressData);

    useEffect(() => {
        let active = true;
        fetchParentView(token).then((result) => {
            if (!active) return;
            if ('error' in result) {
                setError(result.error);
                return;
            }
            hydrate(result);
            setView(result);
        });
        return () => { active = false; };
    }, [token]);

    const source = useMemo(
        () => ({ completionData, progressData, userId: view?.id ?? null, readOnly: true }),
        [completionData, progressData, view?.id],
    );

    if (!view) {
        return (
            <div className="fixed inset-0 flex items-center justify-center bg-gray-100 px-6 text-center text-sm text-gray-500">
                {error ?? <Loader2 size={22} className="animate-spin text-gray-400" />}
            </div>
        );
    }

    return (
        <ProgressSourceProvider value={source}>
            <TooltipTapContext.Provider value>
            <ParentTooltipSheet />
            <div className="fixed inset-0 flex flex-col bg-gray-100">
                <div className="shrink-0 flex items-baseline gap-2 px-4 py-2.5 bg-white border-b border-gray-200">
                    <h1 className="text-base font-bold text-gray-800 truncate">{view.login}</h1>
                    <span className="text-xs text-gray-400 shrink-0">прогресс ученика</span>
                </div>

                <main className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
                    {tab === 'lessons' && <ParentLessons lessons={view.lessons} />}
                    {tab === 'tasks' && <ParentTasks />}
                    {tab === 'tests' && <ParentTests results={view.mockResults} />}
                    {tab === 'top' && <ParentLeaderboard entries={view.leaderboard} studentId={view.id} />}
                </main>

                <nav
                    className="shrink-0 bg-white border-t border-gray-200 shadow-[0_-2px_8px_rgba(0,0,0,0.04)]"
                    style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
                >
                    <TotalBar studentId={view.id} goal={view.goal} />
                    <div className="grid grid-cols-4">
                        {TABS.map(({ key, title, icon: Icon }) => (
                            <button
                                key={key}
                                onClick={() => { closeTooltipNow(); setTab(key); }}
                                aria-current={tab === key ? 'page' : undefined}
                                className={`flex flex-col items-center gap-0.5 pt-1.5 pb-2 text-[11px] font-medium ${
                                    tab === key ? 'text-green-700' : 'text-gray-400'
                                }`}
                            >
                                <Icon size={21} strokeWidth={tab === key ? 2.4 : 1.8} />
                                {title}
                            </button>
                        ))}
                    </div>
                </nav>
            </div>
            </TooltipTapContext.Provider>
        </ProgressSourceProvider>
    );
}
