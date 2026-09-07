'use client';
import { TASKS_TYPES } from "@/lib/constants";
import { useProgressStore } from "@/lib/stores/useProgressStore";
import { useAuthStore } from "@/lib/stores/useAuthStore";
import { updateLastLocation } from "@/lib/utils/api";
import Link from "next/link";
import VariationGrid from "@/components/task-page/VariationGrid";
import { use, useEffect } from "react";

export default function TaskPage({ params }: { params: Promise<{ id: string }> }) {
    const { progressData, completionData } = useProgressStore();
    const setLastLocation = useAuthStore((s) => s.setLastLocation);
    const { id: idString } = use(params);
    const id = parseInt(idString);

    useEffect(() => {
        updateLastLocation({ task_id: id });
        setLastLocation({ task_id: id });
    }, [id, setLastLocation]);
    const title = completionData?.tasks?.[id]?.title || '';
    const currentTaskType = TASKS_TYPES[id];
    const previousTaskType = id > 1 ? TASKS_TYPES[id-1] : null;
    const nextTaskType = id < 27 ? TASKS_TYPES[id+1] : null;

    const variations = completionData?.tasks?.[id]?.variations || {};
    const hasVariations = Object.keys(variations).length > 0;

    return (
        <>
            {/* Navigation header */}
            <div className="h-[50px] w-fit my-[40px] mx-auto flex">
                <div className="mr-[10px] w-[31px] h-[46px] flex-shrink-0">
                    {previousTaskType && (
                        <Link 
                            href={`/tasks/${id-1}`}
                            aria-label={`Previous task ${id-1}`}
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
                
                <div className="common-container h-[45px] bg-white rounded-[6px] flex flex-1 border-2 border-gray-200">
                    <div 
                        className="flex items-center justify-center w-[50px] border-r-2 border-gray-200 rounded-l-[8px]"
                        style={{ '--char-count': id.toString().length } as React.CSSProperties}
                    >
                        <span className="text-[length:min(15px,calc(33px/(var(--char-count,1)*0.6)))] leading-none">
                            {id}
                        </span>
                    </div>
                    <div className="w-[200px]">
                        <div className="flex items-center justify-center h-[32px] px-1 text-[16px] font-medium text-center leading-[18px] overflow-hidden break-words text-ellipsis text-black">
                            {title}
                        </div>
                        <div className="flex justify-center">
                            <div className="w-[90%] h-[8px] bg-gray-200 rounded">
                                <div 
                                    className="h-full bg-green-500 rounded" 
                                    style={{ width: `${(progressData?.tasksProgress[id].progress || 0) * 100}%` }} 
                                />
                            </div>
                        </div>
                    </div>
                    <div 
                        className="flex items-center justify-center w-[50px] border-l-2 border-gray-200 rounded-r-[8px]"
                        style={{ '--char-count': id.toString().length } as React.CSSProperties}
                    >
                        <span className="text-[length:min(15px,calc(33px/(var(--char-count,1)*0.6)))] leading-none">
                            <div className="font-content flex justify-center items-center bg-white text-green-600">
                                {((progressData?.tasksProgress[id].progress || 0) * 100).toFixed(0)}%
                            </div>
                        </span>
                    </div>
                </div>
                
                <div className="ml-[10px] w-[31px] h-[46px] flex-shrink-0">
                    {nextTaskType && (
                        <Link 
                            href={`/tasks/${id+1}`}
                            aria-label={`Next task ${id+1}`}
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
            {hasVariations ? (
                <VariationGrid taskId={id} taskType={currentTaskType} />
            ) : (
                <div className="text-center py-8">
                    Loading task data...
                </div>
            )}
        </>
    );
}