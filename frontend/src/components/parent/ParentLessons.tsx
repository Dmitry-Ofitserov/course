'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { Lesson } from '@/lib/utils/api';
import { formatPoints, lessonLabel } from '@/lib/utils/lessons';
import { formatLongDay, goalHue } from '@/lib/utils/parent';
import { useConversion } from '@/lib/stores/useConversion';
import { LessonColumn, LessonLinksContext, activityCounts, gradeColor } from '@/components/home-page/HomeSidePanels';

const noop = () => {};
const RECENT = 8;

function StatBox({ className, children }: { className: string; children: React.ReactNode }) {
    return (
        <div className={`min-w-0 h-[54px] flex flex-col items-center justify-center gap-1.5 rounded-lg bg-gray-100 px-1 ${className}`}>
            {children}
        </div>
    );
}

function Grade({ label, value }: { label: string; value: string | null }) {
    return (
        <span className="flex items-center gap-1 text-[13px] leading-none text-gray-600">
            {label}
            <span
                className="min-w-[22px] rounded text-center text-white text-[12px] font-bold px-1 py-0.5 leading-none"
                style={{ backgroundColor: gradeColor(value) }}
            >
                {value || '—'}
            </span>
        </span>
    );
}

function GoalBox({ lesson }: { lesson: Lesson }) {
    const { gainedSecondary: gained, targetSecondary: target } = lesson.points;
    const ratio = target ? gained / target : 0;
    const reached = target !== null && gained >= target - 0.05;
    const fill = reached ? 'var(--gold-dark)' : `hsl(${goalHue(ratio)} 78% 48%)`;
    return (
        <StatBox className="flex-[1.15] px-2">
            <span className="text-[15px] leading-none font-semibold tabular-nums whitespace-nowrap text-gray-800">
                +{formatPoints(gained, 1)}
                {target !== null && <span className="font-normal text-gray-400">/{formatPoints(target, 1)}</span>}
            </span>
            {target === null ? (
                <span className="text-[11px] leading-none text-gray-400">без цели</span>
            ) : (
                <span
                    data-e2e="parent-goal-bar"
                    className="block w-full h-[8px] rounded-full overflow-hidden bg-[var(--progress-track)] shadow-[inset_0_1px_1px_rgba(0,0,0,0.12)]"
                >
                    <span
                        className="block h-full rounded-full"
                        style={{ width: `${Math.min(1, Math.max(0, ratio)) * 100}%`, backgroundColor: fill }}
                    />
                </span>
            )}
        </StatBox>
    );
}

function Description({ text }: { text: string | null }) {
    const ref = useRef<HTMLParagraphElement>(null);
    const [clipped, setClipped] = useState(false);

    useLayoutEffect(() => {
        const node = ref.current;
        if (!node) return;
        const check = () => setClipped(node.scrollHeight > node.clientHeight + 1);
        check();
        const observer = new ResizeObserver(check);
        observer.observe(node);
        return () => observer.disconnect();
    }, [text]);

    return (
        <div className="relative min-w-0 flex-1 sm:self-center">
            <p
                ref={ref}
                data-e2e="parent-lesson-description"
                className={`line-clamp-2 text-[13px] leading-snug text-justify hyphens-auto ${text ? 'text-gray-600' : 'text-gray-300 italic'}`}
            >
                {text || 'Без описания'}
            </p>
            {clipped && (
                <span
                    data-e2e="parent-lesson-more"
                    className="pointer-events-none absolute bottom-0 right-0 pl-10 bg-gradient-to-r from-transparent via-white via-35% to-white text-[13px] leading-snug font-semibold text-blue-600"
                >
                    …&nbsp;читать дальше&nbsp;›
                </span>
            )}
        </div>
    );
}

function LessonRow({ lesson, onOpen }: { lesson: Lesson; onOpen: () => void }) {
    const running = !!lesson.started_at && !lesson.ended_at;
    const counts = activityCounts(lesson);
    return (
        <button
            onClick={onOpen}
            data-e2e="parent-lesson"
            className={`w-full flex flex-col sm:flex-row gap-2 p-2 bg-white rounded-xl shadow-sm text-left ${running ? 'ring-2 ring-green-400' : ''}`}
        >
            <div data-e2e="parent-lesson-stats" className="w-full sm:w-[420px] sm:shrink-0 flex gap-1.5">
                <StatBox className="flex-[1.55]">
                    <span className="text-[15px] leading-none font-semibold text-gray-800 whitespace-nowrap">
                        {formatLongDay(lesson.lesson_date) || 'без даты'}
                    </span>
                    <span className="text-[12px] leading-none text-gray-500 whitespace-nowrap">{lessonLabel(lesson)}</span>
                </StatBox>
                <StatBox className="flex-1">
                    <Grade label="дз" value={lesson.grade} />
                    <span className="text-[15px] leading-none font-semibold tabular-nums text-gray-700">
                        {counts.homeworkSolved}/{counts.homeworkTotal}
                    </span>
                </StatBox>
                <StatBox className="flex-1">
                    <Grade label="урок" value={lesson.grade_lesson} />
                    <span className="text-[15px] leading-none font-semibold tabular-nums text-gray-700">{counts.lessonSolved}</span>
                </StatBox>
                <GoalBox lesson={lesson} />
            </div>
            <Description text={lesson.description} />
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
                className="w-full max-w-[560px] h-[88dvh] flex flex-col rounded-t-2xl bg-white"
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
                <div key={lesson.id} className="flex-1 min-h-0 overflow-auto p-3">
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
    const [all, setAll] = useState(false);
    const newestFirst = lessons.map((lesson, index) => ({ lesson, index })).reverse();
    const shown = all ? newestFirst : newestFirst.slice(0, RECENT);

    if (lessons.length === 0) {
        return <div className="p-8 text-center text-sm text-gray-400">Уроков пока не было</div>;
    }

    return (
        <div className="flex flex-col gap-2 p-2">
            {shown.map(({ lesson, index }) => (
                <LessonRow key={lesson.id} lesson={lesson} onOpen={() => setOpen(index)} />
            ))}
            {!all && lessons.length > RECENT && (
                <button onClick={() => setAll(true)} className="py-2 text-sm text-gray-500 active:text-gray-800">
                    Показать более ранние уроки ({lessons.length - RECENT})
                </button>
            )}
            {open !== null && (
                <LessonSheet lessons={lessons} index={open} onIndex={setOpen} onClose={() => setOpen(null)} />
            )}
        </div>
    );
}
