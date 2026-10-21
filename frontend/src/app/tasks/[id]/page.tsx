'use client';
import { adjacentTaskId, taskIdOf, taskNumberOf, taskTitleOf, taskTypeOf } from "@/lib/utils/tasks";
import { useProgressStore } from "@/lib/stores/useProgressStore";
import { useAuthStore } from "@/lib/stores/useAuthStore";
import { updateLastLocation } from "@/lib/utils/api";
import Link from "next/link";
import VariationGrid from "@/components/task-page/VariationGrid";
import { useInfoTooltip } from "@/components/tooltips/useInfoTooltip";
import { taskSubject } from "@/lib/utils/tooltips";
import { useViewedUserId } from "@/lib/stores/useViewStore";
import { useProgressPulse } from "@/lib/utils/progressPulse";
import { ProgressBar, ProgressDelta, ProgressValue } from "@/components/ProgressBar";
import { use, useEffect } from "react";
import FitText from '@/components/FitText';

export default function TaskPage({ params }: { params: Promise<{ id: string }> }) {
    const { progressData, completionData } = useProgressStore();
    const setLastLocation = useAuthStore((s) => s.setLastLocation);
    const { id: idString } = use(params);
    const id = taskIdOf(idString);
    const taskNumber = taskNumberOf(id);

    useEffect(() => {
        updateLastLocation({ task_id: taskNumber });
        setLastLocation({ task_id: taskNumber });
    }, [taskNumber, setLastLocation]);
    const title = completionData?.tasks?.[taskNumber]?.title || taskTitleOf(id) || '';
    const taskProgress = progressData?.tasksProgress[taskNumber]?.progress || 0;
    const viewedUserId = useViewedUserId();
    const currentTaskType = taskTypeOf(id);
    const previousTaskId = adjacentTaskId(id, -1);
    const nextTaskId = adjacentTaskId(id, 1);
    const previousTaskType = previousTaskId ? taskTypeOf(previousTaskId) : null;
    const nextTaskType = nextTaskId ? taskTypeOf(nextTaskId) : null;

    const taskHover = useInfoTooltip(taskSubject(id, title));
    const taskPulse = useProgressPulse(taskProgress, viewedUserId);


    return (
        <>
            {/* Navigation header */}
            <div className="h-[50px] w-fit mt-[24px] mb-[20px] mx-auto flex">
                <div className="mr-[10px] w-[31px] h-[46px] flex-shrink-0">
                    {previousTaskId && previousTaskType && (
                        <Link 
                            href={`/tasks/${previousTaskId}`}
                            prefetch
                            aria-label={`Previous task ${previousTaskId}`}
                        >
                            <svg 
                                width="31" height="46" viewBox="0 0 42 46" 
                                className={`type-${previousTaskType}`} 
                                style={{
                                    fill: 'var(--type-color)',
                                    stroke: 'var(--type-color-dark)',
                                }}
                                xmlns="http://www.w3.org/2000/svg"
                            >
                                <path d="M6.25 29.0674C1.25004 26.1806 1.25004 18.9639 6.25 16.0771L28 3.51953C32.9999 0.632905 39.2498 4.24132 39.25 10.0146V35.1299C39.2498 40.9032 32.9999 44.5116 28 41.625L6.25 29.0674Z" strokeWidth="5"/>
                            </svg>
                        </Link>
                    )}
                </div>
                
                <div className="common-container h-[45px] bg-white rounded-[6px] flex flex-1 border-2 border-gray-200" {...taskHover}>
                    <div 
                        className="flex items-center justify-center w-[50px] border-r-2 border-gray-200 rounded-l-[8px]"
                        style={{ '--char-count': id.toString().length } as React.CSSProperties}
                    >
                        <span className="text-[length:min(15px,calc(33px/(var(--char-count,1)*0.6)))] leading-none">
                            {id}
                        </span>
                    </div>
                    <div className="w-[200px]">
                        <div
                            className="flex items-center justify-center h-[32px] px-1 text-[16px] font-medium text-center leading-[18px] text-black"
                        >
                            <FitText>{title}</FitText>
                        </div>
                        <div className="flex justify-center">
                            <ProgressBar pulse={taskPulse} height={8} className="w-[90%]" />
                        </div>
                    </div>
                    <div 
                        className="flex items-center justify-center w-[50px] border-l-2 border-gray-200 rounded-r-[8px]"
                        style={{ '--char-count': id.toString().length } as React.CSSProperties}
                    >
                        <span className="text-[length:min(15px,calc(33px/(var(--char-count,1)*0.6)))] leading-none">
                            <div className="font-content relative flex justify-center items-center bg-white text-[var(--progress-text)] font-semibold">
                                <ProgressValue pulse={taskPulse} />
                                <ProgressDelta pulse={taskPulse} digits={1} className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1 pointer-events-none text-[11px]" />
                            </div>
                        </span>
                    </div>
                </div>
                
                <div className="ml-[10px] w-[31px] h-[46px] flex-shrink-0">
                    {nextTaskId && nextTaskType && (
                        <Link 
                            href={`/tasks/${nextTaskId}`}
                            prefetch
                            aria-label={`Next task ${nextTaskId}`}
                        >
                            <svg 
                                width="31" height="46" viewBox="0 0 42 46" 
                                className={`type-${nextTaskType} scale-x-[-1]`} 
                                style={{
                                    fill: 'var(--type-color)',
                                    stroke: 'var(--type-color-dark)',
                                }}
                                xmlns="http://www.w3.org/2000/svg"
                            >
                                <path d="M6.25 29.0674C1.25004 26.1806 1.25004 18.9639 6.25 16.0771L28 3.51953C32.9999 0.632905 39.2498 4.24132 39.25 10.0146V35.1299C39.2498 40.9032 32.9999 44.5116 28 41.625L6.25 29.0674Z" strokeWidth="5"/>
                            </svg>
                        </Link>
                    )}
                </div>
            </div>
            
            {/* Variations Grid */}
            {completionData ? (
                <VariationGrid taskId={taskNumber} taskType={currentTaskType} taskTitle={title} />
            ) : (
                <div className="text-center py-8">
                    Loading task data...
                </div>
            )}
        </>
    );
}