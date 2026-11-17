'use client'

import { useEffect, useMemo, useRef } from 'react';
import ProblemWorkspace from '@/components/level-page/ProblemWorkspace';
import { ProblemPlaceContext, type ProblemLocation, type ProblemPlace } from '@/components/level-page/problemLocation';
import { useProgressStore } from '@/lib/stores/useProgressStore';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import { useViewedUserId } from '@/lib/stores/useViewStore';
import { firstUnsolvedPosition, medalTarget, variationLetter } from '@/lib/utils/level';
import { taskIdOf } from '@/lib/utils/tasks';
import { PythonPanel } from './PythonWidget';
import { WIDGET_SELECT, numericKeys, problemStart, type ProblemWidgetState, type WidgetProps } from './widgetTypes';

export default function ProblemWidget({ state, onState, secret = false, onSpawn, widgetId }: WidgetProps<'problem'> & { widgetId: string }) {
    const initializeProgress = useProgressStore((s) => s.initializeProgress);
    const isTeacher = useAuthStore((s) => s.user?.role === 'teacher');
    const userId = useViewedUserId();

    const latest = useRef(state);
    useEffect(() => { latest.current = state; }, [state]);

    const seenRev = useRef(state.rev);
    useEffect(() => {
        if (seenRev.current === state.rev) return;
        seenRev.current = state.rev;
        if (userId != null) initializeProgress(userId);
    }, [state.rev, userId, initializeProgress]);

    const place = useMemo<ProblemPlace>(() => {
        // Несколько изменений подряд (переход + «изменилось») не должны затирать друг друга.
        const apply = (patch: Partial<ProblemWidgetState>, bump = false) => {
            const prev = latest.current;
            const next = { ...prev, ...patch, ...(bump ? { rev: (prev.rev ?? 0) + 1 } : {}) };
            // Отбор по теме относится к одному уровню.
            if (next.task !== prev.task || next.variation !== prev.variation || next.level !== prev.level) delete next.filter;
            latest.current = next;
            onState(next);
        };
        const loc: ProblemLocation = {
            task: state.task,
            variation: state.variation,
            level: state.level,
            problem: state.problem,
            attempt: state.attempt,
        };
        return {
            loc,
            embedded: true,
            secret: secret && !isTeacher,
            href: () => '#',
            go: (target) => apply({ attempt: null, ...target }),
            changed: () => apply({}, true),
            spawn: onSpawn ? (target) => onSpawn({ ...state, attempt: null, filter: undefined, ...target }) : undefined,
            picker: <ProblemPicker state={state} onPick={(target) => apply(target)} />,
            codePanel: (problemId, attempt, readOnly) => (
                <PythonPanel key={`${problemId}:${attempt}`} docId={`${widgetId}#${problemId}:${attempt}`} readOnly={readOnly} />
            ),
            tab: state.tab,
            setTab: (tab) => apply({ tab }),
            collapsed: state.collapsed ?? null,
            setCollapsed: (collapsed) => apply({ collapsed }),
            filter: state.filter
                ? {
                    kind: state.filter.kind,
                    title: state.filter.title,
                    allowed: new Set(state.filter.problems),
                    clear: () => apply({ filter: undefined }),
                }
                : undefined,
        };
    }, [state, onState, secret, isTeacher, onSpawn, widgetId]);

    return (
        <div className="h-full bg-gray-100 text-black">
            <ProblemPlaceContext.Provider value={place}>
                <ProblemWorkspace reloadSignal={state.rev ?? 0} />
            </ProblemPlaceContext.Provider>
        </div>
    );
}

function ProblemPicker({ state, onPick }: {
    state: ProblemWidgetState;
    onPick: (target: Partial<ProblemWidgetState>) => void;
}) {
    const completionData = useProgressStore((s) => s.completionData);
    const tasks = completionData?.tasks;
    const variations = tasks?.[state.task]?.variations;
    const levels = variations?.[state.variation]?.levels;

    const selectVariation = (v: number) => {
        const target = variations?.[v] ? medalTarget(variations[v]) : { level: 1, position: 1 };
        onPick({ variation: v, level: target.level, problem: target.position, attempt: null });
    };

    const label = 'flex flex-col gap-1 text-xs text-gray-500';
    const select = `${WIDGET_SELECT} !max-w-none w-full`;

    return (
        <div className="flex flex-col gap-2">
            <label className={label}>
                Задание
                <select
                   
                    className={select}
                    value={state.task}
                    onChange={(e) => onPick({ ...problemStart(completionData, Number(e.target.value)) })}
                >
                    {numericKeys(tasks).map((t) => (
                        <option key={t} value={t}>{taskIdOf(t)}. {tasks?.[t]?.title}</option>
                    ))}
                </select>
            </label>
            <label className={label}>
                Вариация
                <select className={select} value={state.variation} onChange={(e) => selectVariation(Number(e.target.value))}>
                    {numericKeys(variations).map((v) => {
                        const letter = variationLetter(variations, v);
                        const item = variations?.[v];
                        return (
                            <option key={v} value={v}>
                                {letter ? `${letter}) ` : ''}{item?.title}{item?.is_hidden ? ' (скрыта)' : ''}
                            </option>
                        );
                    })}
                </select>
            </label>
            <label className={label}>
                Уровень
                <select
                   
                    className={select}
                    value={state.level}
                    onChange={(e) => {
                        const l = Number(e.target.value);
                        onPick({ level: l, problem: firstUnsolvedPosition(levels?.[`lvl${l}`]), attempt: null });
                    }}
                >
                    {Object.keys(levels ?? {})
                        .map((key) => parseInt(key.replace('lvl', '')))
                        .filter((l) => !Number.isNaN(l))
                        .sort((a, b) => a - b)
                        .map((l) => <option key={l} value={l}>Уровень {l}</option>)}
                </select>
            </label>
        </div>
    );
}
