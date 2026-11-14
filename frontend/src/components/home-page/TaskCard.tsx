'use client';
import type { ReactNode } from 'react';
import { useHomeworkFlags } from '@/lib/stores/useHomeworkStore';
import { useProgressSource } from './ProgressSource';
import Link from "next/link";
import { useInfoTooltip } from '@/components/tooltips/useInfoTooltip';
import TooltipTarget from '@/components/tooltips/TooltipTarget';
import { taskSubject, variationSubject } from '@/lib/utils/tooltips';
import { medalTarget } from '@/lib/utils/level';
import { taskNumberOf } from '@/lib/utils/tasks';
import { useProgressPulse } from '@/lib/utils/progressPulse';
import { ProgressBar, ProgressDelta, ProgressValue } from '@/components/ProgressBar';


function CardLink({ href, disabled, className, label, children }: {
    href: string;
    disabled?: boolean;
    className?: string;
    label: string;
    children: ReactNode;
}) {
    if (disabled) return <div className={className}>{children}</div>;
    return <Link href={href} aria-label={label} className={className}>{children}</Link>;
}

export default function TaskCard({ id, title, progress, medals = [], editing, onRename }: {
    id: string;
    title: string;
    progress: number;
    medals: number[];
    editing?: boolean;
    onRename?: (title: string) => void;
}) {
    const commit = (node: HTMLElement) => {
        const value = (node.textContent ?? '').trim();
        if (!value || value === title) {
            node.textContent = title;
            return;
        }
        onRename?.(value);
    };
    const { progressData, completionData, userId: viewedUserId, readOnly } = useProgressSource();
    const { hasInVariation } = useHomeworkFlags(viewedUserId);
    const inert = editing || readOnly;
    const taskNumber = taskNumberOf(id);
    const pulse = useProgressPulse(progressData?.tasksProgress[taskNumber]?.progress || 0, viewedUserId);
    const taskHover = useInfoTooltip(taskSubject(id, title));
    const variations = completionData?.tasks?.[taskNumber]?.variations;
    return (
        <div className="relative rounded-md w-[180px]">

            <CardLink href={`/tasks/${id}`} label={`Task ${id}: ${title}`} disabled={inert}>
                <div className={`${readOnly ? "" : "interactable-element "}h-[45px] bg-white rounded-[6px] flex flex-1 border-2 border-gray-200`}>
                    <div
                            className="flex items-center justify-center w-[44px] border-r-2 border-gray-200 rounded-l-[8px]"
                            style={{ '--char-count': id.toString().length } as React.CSSProperties}
                        >
                            <span className="text-[length:min(15px,calc(33px/(var(--char-count,1)*0.6)))] leading-none">
                                {id}
                            </span>
                    </div>
                    <div className="w-full ">
                        {editing ? (
                            <div className="flex items-center justify-center h-[32px] px-1 text-[12px] font-medium text-center leading-[14px] overflow-hidden text-black">
                                <span
                                    key={title}
                                    contentEditable
                                    suppressContentEditableWarning
                                    onBlur={(event) => commit(event.currentTarget)}
                                    onKeyDown={(event) => {
                                        if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur(); }
                                        if (event.key === 'Escape') { event.currentTarget.textContent = title; event.currentTarget.blur(); }
                                    }}
                                    title="Название задания"
                                    className="min-w-[20px] max-w-full break-words rounded px-0.5 outline-none cursor-text focus:bg-gray-100"
                                >
                                    {title}
                                </span>
                            </div>
                        ) : (
                            <div className="rounded-[6px]" {...taskHover}>
                                <div className="flex items-center justify-center h-[32px] px-1 text-[12px] font-medium text-center leading-[14px] overflow-hidden break-words text-ellipsis text-black">
                                    {title}
                                </div>
                            </div>
                        )}
                        <div className="flex justify-center">
                            <ProgressBar pulse={pulse} height={5} className="w-[90%]" />
                        </div>
                    </div>
                </div>
            </CardLink>

            <div className="relative flex ml-[7px] w-fit h-[30px] rounded-b-[6px]" style={{ boxShadow: 'var(--shadow-s)' }}>
                <CardLink href={`/tasks/${id}`} label={`Task ${id}: ${title}`} disabled={inert}>
                        <div className="relative flex justify-center items-center bg-white text-[10px] h-full w-[35px] text-[var(--progress-text)] font-semibold rounded-bl-[8px] border-2 border-t-0 border-gray-200">
                                <ProgressValue pulse={pulse} />
                                <ProgressDelta pulse={pulse} digits={1} className="absolute right-full mr-1 top-1/2 -translate-y-1/2 pointer-events-none text-[10px]" />
                        </div>
                </CardLink>
                <div className="flex gap-1 items-center bg-white px-[2px] rounded-br-[8px] border-r-2 border-b-2 border-gray-200 ">
                    {variations && Object.keys(variations).map((variationOrder) => {
                        const variation = variations[variationOrder];
                        const { level, position } = medalTarget(variation);
                        const outdated = (variation.pendingControls?.length ?? 0) > 0;
                        return (
                            <TooltipTarget
                                key={variationOrder}
                                className="relative inline-flex rounded-full"
                                subject={variation.id != null
                                    ? variationSubject(variation.id, id, variationOrder, variation.title, variations)
                                    : null}
                            >
                                <CardLink
                                    href={`/tasks/${id}/variations/${variationOrder}/levels/${level}?problem=${position}`}
                                    label={`Задание ${id}, вариация ${variationOrder}, уровень ${level}`}
                                    disabled={inert}
                                    className="block transition-transform duration-150 hover:scale-125"
                                >
                                    <img
                                        src={`/medals/${variation.curlvl}.svg`}
                                        className="w-6 h-6"
                                        draggable={false}
                                    />
                                </CardLink>
                                {outdated && (
                                    <span
                                        title="Задание обновлено: появились новые контрольные"
                                        className="pointer-events-none absolute -top-1 -left-1 w-[13px] h-[13px] rounded-full bg-red-600 text-white text-[9px] font-bold flex items-center justify-center ring-2 ring-white"
                                    >
                                        !
                                    </span>
                                )}
                                {!readOnly && hasInVariation(taskNumber, parseInt(variationOrder)) && (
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
