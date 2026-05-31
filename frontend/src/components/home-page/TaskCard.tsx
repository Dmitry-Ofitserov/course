'use client';
import { useProgressStore } from '@/lib/stores/useProgressStore';
import Link from "next/link";


export default function TaskCard({ id, title, progress, medals = [] }: {
    id: string;
    title: string;
    progress: number;
    medals: number[];
}) {
    const {progressData, completionData} = useProgressStore();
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
                        <div className="flex items-center justify-center h-[32px] px-1 text-[12px] font-medium text-center leading-[14px] overflow-hidden break-words text-ellipsis text-black">{title}</div>
                        <div className="flex justify-center">
                            <div className="w-[90%] h-[5px] bg-gray-200 rounded">
                                <div className="h-full bg-green-500 rounded" style={{ width: `${(progressData?.tasksProgress[id]?.progress || 0) * 100}%` }} />
                            </div>
                        </div>
                    </div>
                </div>
            </Link>

            <div className="interactable-element relative flex ml-[7px] w-fit h-[30px] rounded-b-[6px]">
                <Link
                        href={`/tasks/${id}`}
                        aria-label={`Task ${id}: ${title}`}
                >
                        <div className="flex justify-center items-center bg-white text-[10px] h-full w-[31px] text-green-600 rounded-bl-[8px] border-2 border-t-0 border-gray-200">
                                {((progressData?.tasksProgress[id]?.progress || 0) * 100).toFixed(0)}%
                        </div>
                </Link>
                <div className="flex gap-1 items-center bg-white px-[2px] rounded-br-[8px] border-r-2 border-b-2 border-gray-200 ">
                    {completionData?.tasks?.[id]?.variations && Object.keys(completionData.tasks[id].variations).map((variationOrder, i) => (
                        <img 
                            key={i}
                            src={`/medals/${completionData.tasks[id].variations[variationOrder].curlvl}.svg`} 
                            className="w-6 h-6"
                        />
                    ))}
                </div>
            </div>
        </div>

    );
}
