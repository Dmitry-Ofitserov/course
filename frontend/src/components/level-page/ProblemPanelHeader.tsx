'use client'

import { variationLayerShown, variationLetter } from '@/lib/utils/level';
import { useInfoTooltip } from '@/components/tooltips/useInfoTooltip';
import { taskSubject, variationSubject } from '@/lib/utils/tooltips';
import { taskIdOf, taskTypeOf } from '@/lib/utils/tasks';
import { useProgressStore } from '@/lib/stores/useProgressStore';
import { useViewedUserId } from '@/lib/stores/useViewStore';
import { useProgressPulse } from '@/lib/utils/progressPulse';
import { ProgressBar, ProgressDelta, ProgressValue } from '@/components/ProgressBar';
import FitText from '@/components/FitText';

export default function ProblemPanelHeader({ taskId, variationOrder, rounded = true }: {
    taskId: number;
    variationOrder: number;
    rounded?: boolean;
}) {
    const completionData = useProgressStore((s) => s.completionData);
    const taskProgress = useProgressStore((s) => s.progressData?.tasksProgress[taskId]);
    const viewedUserId = useViewedUserId();
    const taskPulse = useProgressPulse(taskProgress?.progress || 0, `${viewedUserId}:${taskId}`);
    const variationPulse = useProgressPulse(taskProgress?.variationsProgress[variationOrder] || 0, `${viewedUserId}:${taskId}:${variationOrder}`);
    const taskLabel = taskIdOf(taskId);
    const taskVariations = completionData?.tasks?.[taskId]?.variations;
    const variationData = taskVariations?.[variationOrder];
    const letter = variationLetter(taskVariations, variationOrder);
    const variationId = variationData?.id ?? null;
    const variationTitle = variationData?.title || '';
    const taskHover = useInfoTooltip(taskSubject(taskId, completionData?.tasks?.[taskId]?.title || ''));
    const variationHover = useInfoTooltip(
        variationId != null ? variationSubject(variationId, taskId, variationOrder, variationTitle, taskVariations) : null,
    );
    const showVariation = variationLayerShown(taskVariations, variationOrder);

    return (
        <div
            className={`type-${taskTypeOf(taskId)} shrink-0 h-[80px] flex ${rounded ? 'rounded-t-[15px]' : ''}`}
            style={{ backgroundColor: 'var(--type-color-light)' }}
        >
            <div
                {...taskHover}
                className={`font-hyperheading w-[50px] shrink-0 h-full rounded-br-[15px] ${rounded ? 'rounded-tl-[15px]' : ''} flex items-center justify-center text-center leading-none`}
                style={{
                    backgroundColor: 'var(--type-color)',
                    fontSize: taskLabel.length > 2 ? `${Math.max(11, Math.floor(64 / taskLabel.length))}px` : undefined,
                }}
            >
                {taskLabel || '?'}
            </div>
            <div className="w-full min-w-0 px-[5px] pb-[10px] flex flex-col gap-[12px]">
                <div className="flex-1" {...taskHover}>
                    <div className="w-full h-full flex">
                        <h1 className="font-subheading w-full min-w-0 flex items-center justify-center text-center">
                            <FitText>{completionData?.tasks?.[taskId]?.title}</FitText>
                        </h1>
                        <div className="relative font-subheading text-[var(--progress-text)] flex items-center justify-end whitespace-nowrap tabular-nums min-w-[6ch]">
                            <ProgressValue pulse={taskPulse} digits={1} className="origin-right" />
                            <ProgressDelta pulse={taskPulse} digits={1} className="absolute left-full ml-1.5 top-1/2 -translate-y-1/2 pointer-events-none text-[12px]" />
                        </div>
                    </div>
                    <div className="flex justify-center">
                        <ProgressBar pulse={taskPulse} height={8} className="w-[90%]" />
                    </div>
                </div>
                {showVariation && <div className="flex-1" {...variationHover}>
                    <div className="flex flex-1 h-full">
                        <h2 className="font-content w-full min-w-0 flex items-center justify-center text-center">
                            <FitText>{letter ? `${letter}) ${variationTitle}` : variationTitle}</FitText>
                        </h2>
                        <div className="relative font-content text-[var(--progress-text)] flex items-center justify-end whitespace-nowrap tabular-nums min-w-[5ch]">
                            <ProgressValue pulse={variationPulse} className="origin-right" />
                            <ProgressDelta pulse={variationPulse} digits={1} className="absolute left-full ml-1.5 top-1/2 -translate-y-1/2 pointer-events-none text-[11px]" />
                        </div>
                    </div>
                    <div className="flex justify-center">
                        <ProgressBar pulse={variationPulse} height={8} className="w-[90%]" />
                    </div>
                </div>}
            </div>
        </div>
    );
}
