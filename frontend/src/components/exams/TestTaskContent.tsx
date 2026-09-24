'use client';
import { useState } from 'react';
import dynamic from 'next/dynamic';
import { taskTypeOf } from '@/lib/utils/tasks';
import { TestCorrectSolutions, testFileUrl } from '@/lib/utils/api';
import type { ConditionFile } from '@/lib/utils/level';
import MathHtml from '@/components/MathHtml';
import ConditionFiles from '@/components/ConditionFiles';
import { useAuthStore } from '@/lib/stores/useAuthStore';

const CodeEditor = dynamic(() => import('@/components/level-page/CodeEditor'), { ssr: false });
const API_URL = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8000';

function getIcon(type: string) {
    switch (type) {
        case 'description':
            return <svg width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M8.5 17.5H15.5V16.5H8.5V17.5ZM8.5 13.5H15.5V12.5H8.5V13.5ZM6.6155 21C6.15517 21 5.77083 20.8458 5.4625 20.5375C5.15417 20.2292 5 19.8448 5 19.3845V4.6155C5 4.15517 5.15417 3.77083 5.4625 3.4625C5.77083 3.15417 6.15517 3 6.6155 3H14.5L19 7.5V19.3845C19 19.8448 18.8458 20.2292 18.5375 20.5375C18.2292 20.8458 17.8448 21 17.3845 21H6.6155ZM14 8V4H6.6155C6.4615 4 6.32042 4.06408 6.19225 4.19225C6.06408 4.32042 6 4.4615 6 4.6155V19.3845C6 19.5385 6.06408 19.6796 6.19225 19.8078C6.32042 19.9359 6.4615 20 6.6155 20H17.3845C17.5385 20 17.6796 19.9359 17.8078 19.8078C17.9359 19.6796 18 19.5385 18 19.3845V8H14Z" fill="black"/></svg>;
        case 'analytical':
            return <svg xmlns="http://www.w3.org/2000/svg" height="24px" viewBox="0 -960 960 960" width="24px" fill="#000000"><path d="M80 0v-80h800V0H80Zm160-286.92h42.92l352-351.77-21.3-22.08-21.85-21.08-351.77 352v42.93Zm-40 40v-100l448.77-448.54q6.38-6.39 13.96-9.31 7.58-2.92 15.44-2.92 7.86 0 15.23 2.92t13.98 9.54l41.16 41.38q6.61 6.39 9.42 13.82 2.81 7.44 2.81 15.37 0 7.43-2.93 15.13-2.92 7.7-9.3 14.07L300-246.92H200Z"/></svg>;
        case 'spreadsheet':
            return <span className="text-[18px]">📊</span>;
        case 'code':
            return <span className="text-[16px] font-mono font-bold">{'</>'}</span>;
        default:
            return null;
    }
}

export default function TestTaskContent({
    taskNumber,
    conditionHtml,
    files = [],
    reveal,
    correctSolutions,
    fontSize,
}: {
    taskNumber: number;
    conditionHtml: string;
    files?: ConditionFile[];
    reveal: boolean;
    correctSolutions?: TestCorrectSolutions;
    fontSize: string;
}) {
    const [activeIndex, setActiveIndex] = useState(0);
    const isTeacher = useAuthStore((state) => state.user?.role === 'teacher');
    const taskType = taskTypeOf(taskNumber);

    const sols = correctSolutions ?? { analytical: [], spreadsheet: [], code: [] };
    const tabs: Array<{ type: string; content: unknown }> = [{ type: 'description', content: conditionHtml }];
    if (reveal && sols.analytical.length > 0) tabs.push({ type: 'analytical', content: sols.analytical });
    if (reveal && sols.spreadsheet.length > 0) tabs.push({ type: 'spreadsheet', content: sols.spreadsheet });
    if (reveal) sols.code.forEach((c) => tabs.push({ type: 'code', content: c }));

    const hasSolutions = tabs.length > 1;
    const safeIndex = activeIndex >= tabs.length ? 0 : activeIndex;
    const active = tabs[safeIndex];

    return (
        <div className={`type-${taskType}`}>
            {hasSolutions && (
                <div
                    className="flex h-[30px] w-fit rounded-br-[20px] overflow-hidden mb-3"
                    style={{ backgroundColor: 'var(--type-color-light)' }}
                >
                    {tabs.map((tab, index) => (
                        <button
                            key={index}
                            onClick={() => setActiveIndex(index)}
                            className="px-[10px] font-medium transition-colors whitespace-nowrap not-prose"
                            style={{ backgroundColor: safeIndex === index ? 'var(--type-color)' : '' }}
                        >
                            {getIcon(tab.type)}
                        </button>
                    ))}
                </div>
            )}

            {active?.type === 'description' && (
                <>
                    {conditionHtml?.trim() ? (
                        <MathHtml html={conditionHtml} className="prose max-w-none" style={{ fontSize }} />
                    ) : (
                        <div className="text-gray-400 italic">Условие ещё не заполнено.</div>
                    )}
                    <ConditionFiles files={files} urlFor={testFileUrl} />
                </>
            )}

            {active?.type === 'analytical' && (
                <div className="space-y-4">
                    {(active.content as string[]).map((filename, idx) => (
                        <img
                            key={idx}
                            src={`${API_URL}/uploads/test-solutions/analytical/${filename}`}
                            alt={`Решение ${idx + 1}`}
                            className="max-w-full h-auto border rounded"
                        />
                    ))}
                </div>
            )}

            {active?.type === 'spreadsheet' && (
                <div className="space-y-2">
                    {(active.content as string[]).map((filename, idx) => (
                        <a
                            key={idx}
                            href={`${API_URL}/uploads/test-solutions/spreadsheet/${filename}`}
                            download
                            className="flex items-center gap-2 p-3 bg-gray-100 rounded hover:bg-gray-200 transition-colors no-underline"
                        >
                            <span className="text-xl">📊</span>
                            <span className="flex-1">{filename}</span>
                        </a>
                    ))}
                </div>
            )}

            {active?.type === 'code' && (
                <div
                    className={isTeacher ? 'not-prose' : 'not-prose no-copy'}
                    onCopy={isTeacher ? undefined : (event) => event.preventDefault()}
                    onCut={isTeacher ? undefined : (event) => event.preventDefault()}
                    onContextMenu={isTeacher ? undefined : (event) => event.preventDefault()}
                >
                    <CodeEditor value={active.content as string} onChange={() => {}} readOnly height="auto" />
                </div>
            )}
        </div>
    );
}
