'use client';
import { useProgressStore } from '@/lib/stores/useProgressStore';
import { useHomeworkFlags } from '@/lib/stores/useHomeworkStore';
import { useViewedUserId } from '@/lib/stores/useViewStore';
import Link from "next/link";
import { useInfoTooltip } from '@/components/tooltips/useInfoTooltip';
import TooltipTarget from '@/components/tooltips/TooltipTarget';
import { taskSubject, variationSubject } from '@/lib/utils/tooltips';
import { medalTarget } from '@/lib/utils/level';


export default function TaskCard({ id, title, progress, medals = [] }: {
    id: string;
    title: string;
    progress: number;
    medals: number[];
}) {
    const {progressData, completionData} = useProgressStore();
    const { hasInVariation } = useHomeworkFlags(useViewedUserId());
    const taskHover = useInfoTooltip(taskSubject(id, title));
    const variations = completionData?.tasks?.[id]?.variations;
    return (
        <div className="relative rounded-md w-[180px]">

            <Link
                href={`/tasks/${id}`}
                aria-label={`Task ${id}: ${title}`}
            >
                <div className="interactable-element h-[45px] bg-white rounded-[6px] flex flex-1 border-2 border-gray-200">
                    <div
                            className="flex items-center justify-center w-[44px] border-r-2 border-gray-200 rounded-l-[8px]"
                            style={{ '--char-count': id.toString().length } as React.CSSProperties}
                        >
                            <span className="text-[length:min(15px,calc(33px/(var(--char-count,1)*0.6)))] leading-none">
                                {id}
                            </span>
                    </div>
                    <div className="w-full ">
                        <div
                            className="flex items-center justify-center h-[32px] px-1 text-[12px] font-medium text-center leading-[14px] overflow-hidden break-words text-ellipsis text-black"
                            {...taskHover}
                        >
                            {title}
                        </div>
                        <div className="flex justify-center">
                            <div className="w-[90%] h-[5px] bg-gray-200 rounded">
                                <div className="h-full bg-green-500 rounded" style={{ width: `${(progressData?.tasksProgress[id]?.progress || 0) * 100}%` }} />
                            </div>
                        </div>
                    </div>
                </div>
            </Link>

            <div className="relative flex ml-[7px] w-fit h-[30px] rounded-b-[6px]" style={{ boxShadow: 'var(--shadow-s)' }}>
                <Link
                        href={`/tasks/${id}`}
                        aria-label={`Task ${id}: ${title}`}
                >
                        <div className="flex justify-center items-center bg-white text-[10px] h-full w-[31px] text-green-600 rounded-bl-[8px] border-2 border-t-0 border-gray-200">
                                {((progressData?.tasksProgress[id]?.progress || 0) * 100).toFixed(0)}%
                        </div>
                </Link>
                <div className="flex gap-1 items-center bg-white px-[2px] rounded-br-[8px] border-r-2 border-b-2 border-gray-200 ">
                    {variations && Object.keys(variations).map((variationOrder) => {
                        const variation = variations[variationOrder];
                        const { level, position } = medalTarget(variation);
                        const outdated = (variation.pendingControls?.length ?? 0) > 0;
                        return (
                            <TooltipTarget
                                key={variationOrder}
                                className="relative inline-flex"
                                subject={variation.id != null
                                    ? variationSubject(variation.id, id, variationOrder, variation.title, variations)
                                    : null}
                            >
                                <Link
                                    href={`/tasks/${id}/variations/${variationOrder}/levels/${level}?problem=${position}`}
                                    aria-label={`Задание ${id}, вариация ${variationOrder}, уровень ${level}`}
                                    className="block transition-transform duration-150 hover:scale-125"
                                >
                                    <img
                                        src={`/medals/${variation.curlvl}.svg`}
                                        className="w-6 h-6"
                                    />
                                </Link>
                                {outdated && (
                                    <span
                                        title="Задание обновлено: появились новые контрольные"
                                        className="pointer-events-none absolute -top-1 -left-1 w-[13px] h-[13px] rounded-full bg-red-600 text-white text-[9px] font-bold flex items-center justify-center ring-2 ring-white"
                                    >
                                        !
                                    </span>
                                )}
                                {hasInVariation(parseInt(id), parseInt(variationOrder)) && (
                                    <span
                                        title="Есть невыполненное домашнее задание"
                                        className="pointer-events-none absolute -top-0.5 -right-0.5 w-[9px] h-[9px] rounded-full bg-red-500 ring-2 ring-white"
                                    />
                                )}
                            </TooltipTarget>
                        );
                    })}
                </div>
            </div>
        </div>

    );
}
