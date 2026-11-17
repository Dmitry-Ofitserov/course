'use client'

import { ChevronDown, ChevronUp } from 'lucide-react';
import { medalTarget, variationLayerShown, variationLetter } from '@/lib/utils/level';
import { useInfoTooltip } from '@/components/tooltips/useInfoTooltip';
import { taskSubject, variationSubject } from '@/lib/utils/tooltips';
import { adjacentTaskId, taskIdOf, taskNumberOf, taskTypeOf } from '@/lib/utils/tasks';
import { useProgressStore, type CompletionData } from '@/lib/stores/useProgressStore';
import { useViewedUserId } from '@/lib/stores/useViewStore';
import { useProgressPulse, type ProgressPulse } from '@/lib/utils/progressPulse';
import { ProgressBar, ProgressDelta, ProgressValue } from '@/components/ProgressBar';
import { confirmLeave } from '@/lib/utils/leaveGuard';
import { useProblemPlace } from './problemLocation';

type Tasks = CompletionData['tasks'];

interface Stop {
    task: number;
    variation: number;
}

function variationOrders(tasks: Tasks | undefined, task: number): number[] {
    return Object.keys(tasks?.[task]?.variations ?? {})
        .map(Number)
        .filter((n) => !Number.isNaN(n))
        .sort((a, b) => a - b);
}

// Соседняя вариация; за последней вариацией задания идёт первая вариация следующего задания с содержимым.
function neighbourStop(tasks: Tasks | undefined, from: Stop, step: 1 | -1): Stop | null {
    const own = variationOrders(tasks, from.task);
    const index = own.indexOf(from.variation);
    if (index !== -1 && own[index + step] != null) return { task: from.task, variation: own[index + step] };
    let card = adjacentTaskId(from.task, step);
    while (card) {
        const task = taskNumberOf(card);
        const orders = variationOrders(tasks, task);
        if (orders.length) return { task, variation: step === 1 ? orders[0] : orders[orders.length - 1] };
        card = adjacentTaskId(card, step);
    }
    return null;
}

function stopName(tasks: Tasks | undefined, stop: Stop): string {
    const variations = tasks?.[stop.task]?.variations;
    const variation = variations?.[stop.variation];
    const letter = variationLayerShown(variations, stop.variation) ? variationLetter(variations, stop.variation) : null;
    const task = `${taskIdOf(stop.task)}${letter ?? ''}`;
    return letter ? `${task} · ${variation?.title ?? ''}` : `${task} · ${tasks?.[stop.task]?.title ?? ''}`;
}

function BarLabel({ title, pulse, digits }: { title: string; pulse: ProgressPulse; digits: number }) {
    return (
        <span className="flex w-full items-center justify-between gap-2.5 px-2.5">
            <span className="min-w-0 truncate text-left">{title}</span>
            <span data-e2e="bar-value" className="relative shrink-0 tabular-nums">
                <ProgressDelta pulse={pulse} digits={1} className="absolute right-full mr-1.5 top-1/2 -translate-y-1/2 pointer-events-none text-[11px]" />
                <ProgressValue pulse={pulse} digits={digits} className="origin-right" />
            </span>
        </span>
    );
}

export default function ProblemPanelHeader({ taskId, variationOrder }: {
    taskId: number;
    variationOrder: number;
}) {
    const place = useProblemPlace();
    const completionData = useProgressStore((s) => s.completionData);
    const taskProgress = useProgressStore((s) => s.progressData?.tasksProgress[taskId]);
    const viewedUserId = useViewedUserId();
    const taskPulse = useProgressPulse(taskProgress?.progress || 0, `${viewedUserId}:${taskId}`);
    const variationPulse = useProgressPulse(taskProgress?.variationsProgress[variationOrder] || 0, `${viewedUserId}:${taskId}:${variationOrder}`);
    const tasks = completionData?.tasks;
    const taskLabel = taskIdOf(taskId);
    const taskVariations = tasks?.[taskId]?.variations;
    const variationData = taskVariations?.[variationOrder];
    const showVariation = variationLayerShown(taskVariations, variationOrder);
    const letter = showVariation ? variationLetter(taskVariations, variationOrder) : null;
    const variationId = variationData?.id ?? null;
    const variationTitle = variationData?.title || '';
    const taskHover = useInfoTooltip(taskSubject(taskId, tasks?.[taskId]?.title || ''));
    const variationHover = useInfoTooltip(
        variationId != null ? variationSubject(variationId, taskId, variationOrder, variationTitle, taskVariations) : null,
    );

    const here = { task: taskId, variation: variationOrder };
    const prev = neighbourStop(tasks, here, -1);
    const next = neighbourStop(tasks, here, 1);
    const go = (stop: Stop | null) => {
        if (!stop || !confirmLeave()) return;
        const variation = tasks?.[stop.task]?.variations?.[stop.variation];
        const target = variation ? medalTarget(variation) : { level: 1, position: 1 };
        place.go({ task: stop.task, variation: stop.variation, level: target.level, problem: target.position, attempt: null });
        place.changed();
    };
    const number = `${taskLabel}${letter ?? ''}`;

    const arrow = 'w-[24px] flex-1 flex items-center justify-center rounded-[8px] border border-[var(--type-color-dark)] bg-[var(--type-color)] text-gray-800 hover:bg-[var(--type-color-dark)] disabled:opacity-35 disabled:hover:bg-[var(--type-color)]';

    return (
        <div
            data-e2e="problem-header"
            className={`type-${taskTypeOf(taskId)} shrink min-w-[280px] w-[428px] h-[56px] flex rounded-[14px] overflow-hidden border border-[var(--type-color-dark)]`}
            style={{ backgroundColor: 'var(--type-color-light)' }}
        >
            <div
                {...taskHover}
                className="w-[64px] shrink-0 h-full flex items-center justify-center font-bold leading-none tracking-[-0.02em] whitespace-nowrap"
                style={{ backgroundColor: 'var(--type-color)', fontSize: number.length > 3 ? `${Math.max(13, Math.floor(76 / number.length))}px` : '24px' }}
            >
                {number}
            </div>
            <div className="flex-1 min-w-0 px-2 py-[5px] flex flex-col justify-center gap-1">
                <div {...taskHover}>
                    <ProgressBar
                        pulse={taskPulse}
                        height={showVariation ? 22 : 26}
                        spread
                        className="font-semibold text-[12.5px]"
                        label={<BarLabel title={tasks?.[taskId]?.title ?? ''} pulse={taskPulse} digits={1} />}
                    />
                </div>
                {showVariation && (
                    <div {...variationHover}>
                        <ProgressBar
                            pulse={variationPulse}
                            height={19}
                            spread
                            className="font-medium text-[12px]"
                            label={<BarLabel title={variationTitle} pulse={variationPulse} digits={0} />}
                        />
                    </div>
                )}
            </div>
            <div className="shrink-0 flex flex-col gap-[3px] py-[5px] pr-[5px]">
                <button
                    type="button"
                    onClick={() => go(prev)}
                    disabled={!prev}
                    title={prev ? `Предыдущая вариация: ${stopName(tasks, prev)}` : 'Это первая вариация'}
                    aria-label="Предыдущая вариация"
                    className={arrow}
                >
                    <ChevronUp size={14} strokeWidth={3} />
                </button>
                <button
                    type="button"
                    onClick={() => go(next)}
                    disabled={!next}
                    title={next ? `Следующая вариация: ${stopName(tasks, next)}` : 'Это последняя вариация'}
                    aria-label="Следующая вариация"
                    className={arrow}
                >
                    <ChevronDown size={14} strokeWidth={3} />
                </button>
            </div>
        </div>
    );
}
