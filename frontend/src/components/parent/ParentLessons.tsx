'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { Lesson } from '@/lib/utils/api';
import { formatPoints } from '@/lib/utils/lessons';
import { formatDay } from '@/lib/utils/parent';
import { useConversion } from '@/lib/stores/useConversion';
import { LessonColumn, LessonLinksContext, gradeColor, homeworkProgress } from '@/components/home-page/HomeSidePanels';

const noop = () => {};

function weekLabel(lesson: Lesson): string {
    const index = lesson.weekCount > 1 ? `.${lesson.weekIndex}` : '';
    return `Неделя ${lesson.weekNumber}${index}`;
}

function Grade({ label, value }: { label: string; value: string | null }) {
    return (
        <span className="inline-flex items-center gap-0.5">
            <span className="text-[10px] text-gray-400">{label}</span>
            <span
                className="min-w-[20px] rounded text-center text-white text-[11px] font-bold px-1 py-px"
                style={{ backgroundColor: gradeColor(value) }}
            >
                {value || '—'}
            </span>
        </span>
    );
}

function Gain({ lesson, closed }: { lesson: Lesson; closed: boolean }) {
    const { gainedSecondary, targetSecondary } = lesson.points;
    const met = targetSecondary !== null && gainedSecondary >= targetSecondary - 0.05;
    const tone = targetSecondary === null ? 'text-gray-700' : met ? 'text-green-600' : closed ? 'text-red-500' : 'text-gray-700';
    return (
        <span className="tabular-nums whitespace-nowrap">
            <span className={`font-semibold ${tone}`}>+{formatPoints(gainedSecondary, 1)}</span>
            {targetSecondary !== null && <span className="text-gray-400">/{formatPoints(targetSecondary, 1)}</span>}
            <span className="text-gray-400"> б.</span>
        </span>
    );
}

function LessonRow({ lesson, closed, onOpen }: { lesson: Lesson; closed: boolean; onOpen: () => void }) {
    const running = !!lesson.started_at && !lesson.ended_at;
    const homework = homeworkProgress(lesson);
    const homeworkTone = homework.total === 0 || !closed
        ? 'text-gray-600'
        : homework.solved >= homework.total ? 'text-green-600' : 'text-red-500';
    return (
        <button
            onClick={onOpen}
            data-e2e="parent-lesson"
            className="w-full flex items-center gap-2 px-3 py-1.5 bg-white rounded-xl shadow-sm text-left active:bg-gray-50"
        >
            <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                <div className="flex items-center gap-2 text-[13px]">
                    <span className="font-semibold text-gray-800 whitespace-nowrap">{weekLabel(lesson)}</span>
                    <span className="text-gray-400 text-xs whitespace-nowrap">{formatDay(lesson.lesson_date)}</span>
                    {running && <span className="rounded-full bg-green-100 text-green-700 text-[10px] font-semibold px-1.5">идёт</span>}
                    <span className="ml-auto flex items-center gap-1.5 shrink-0">
                        <Grade label="дз" value={lesson.grade} />
                        <Grade label="урок" value={lesson.grade_lesson} />
                    </span>
                </div>
                <div className="flex items-center gap-2 text-xs min-w-0">
                    {homework.total > 0 && (
                        <span className={`whitespace-nowrap tabular-nums ${homeworkTone}`}>дз {homework.solved}/{homework.total}</span>
                    )}
                    <Gain lesson={lesson} closed={closed} />
                    <span className="truncate text-gray-400">{lesson.description}</span>
                </div>
            </div>
            <ChevronRight size={16} className="shrink-0 text-gray-300" />
        </button>
    );
}

function LessonSheet({ lessons, index, onIndex, onClose }: {
    lessons: Lesson[];
    index: number;
    onIndex: (index: number) => void;
    onClose: () => void;
}) {
    const lesson = lessons[index];
    const arrow = 'p-1.5 rounded-lg text-gray-500 disabled:opacity-25 active:bg-gray-100';

    useEffect(() => {
        const previous = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => { document.body.style.overflow = previous; };
    }, []);

    return createPortal(
        <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/40"
            onClick={onClose}
        >
            <div
                data-e2e="parent-lesson-sheet"
                className="w-full max-w-[560px] max-h-[92dvh] flex flex-col rounded-t-2xl bg-white"
                style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
                onClick={(event) => event.stopPropagation()}
            >
                <div className="shrink-0 flex items-center gap-1 px-2 py-2 border-b border-gray-100">
                    <button onClick={() => onIndex(index - 1)} disabled={index === 0} className={arrow} aria-label="Предыдущий урок">
                        <ChevronLeft size={20} />
                    </button>
                    <span className="flex-1 text-center text-sm text-gray-500">
                        урок {index + 1} из {lessons.length}
                    </span>
                    <button onClick={() => onIndex(index + 1)} disabled={index === lessons.length - 1} className={arrow} aria-label="Следующий урок">
                        <ChevronRight size={20} />
                    </button>
                    <button onClick={onClose} className="p-1.5 rounded-lg text-gray-500 active:bg-gray-100" aria-label="Закрыть">
                        <X size={20} />
                    </button>
                </div>
                <div className="flex-1 min-h-0 overflow-auto p-3">
                    <div className="w-max min-w-full [&>div]:min-w-full">
                        <LessonLinksContext.Provider value={false}>
                            <LessonColumn
                                key={lesson.id}
                                lesson={lesson}
                                isTeacher={false}
                                isLast={index === lessons.length - 1}
                                dragging={false}
                                fullDescription
                                onDragging={noop}
                                onReload={noop}
                            />
                        </LessonLinksContext.Provider>
                    </div>
                </div>
            </div>
        </div>,
        document.body,
    );
}

export default function ParentLessons({ lessons }: { lessons: Lesson[] }) {
    useConversion();
    const [open, setOpen] = useState<number | null>(null);
    const newestFirst = lessons.map((lesson, index) => ({ lesson, index })).reverse();

    if (lessons.length === 0) {
        return <div className="p-8 text-center text-sm text-gray-400">Уроков пока не было</div>;
    }

    return (
        <div className="flex flex-col gap-1.5 p-2">
            {newestFirst.map(({ lesson, index }) => (
                <LessonRow
                    key={lesson.id}
                    lesson={lesson}
                    closed={index < lessons.length - 1}
                    onOpen={() => setOpen(index)}
                />
            ))}
            {open !== null && (
                <LessonSheet lessons={lessons} index={open} onIndex={setOpen} onClose={() => setOpen(null)} />
            )}
        </div>
    );
}
