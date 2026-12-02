'use client'

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { Maximize2, Pencil, Check, Square, Plus, X, Trash2, Play, Pause, Info, ChevronLeft, ChevronRight } from 'lucide-react';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import { useViewedUserId } from '@/lib/stores/useViewStore';
import { useStagingStore } from '@/lib/stores/useStagingStore';
import { usePresenceStore } from '@/lib/stores/usePresenceStore';
import { useProgressStore } from '@/lib/stores/useProgressStore';
import { useGoalStore } from '@/lib/stores/useGoalStore';
import { useExamDatesStore } from '@/lib/stores/useExamDatesStore';
import { useSyncStore } from '@/lib/stores/useSyncStore';
import { taskIdOf, taskTypeOf } from '@/lib/utils/tasks';
import { LetteredVariations, variationLetter } from '@/lib/utils/level';
import { formatWeekRange, lessonLabel } from '@/lib/utils/lessons';
import { formatLongDay } from '@/lib/utils/parent';
import { hyphenate } from '@/lib/utils/hyphenate';
import { useConversion } from '@/lib/stores/useConversion';
import HoverCard from '@/components/HoverCard';
import MockResultsPanel from './MockResultsPanel';
import { GoalBox, StatBox } from '@/components/lessons/LessonStats';
import {
    Lesson, LessonTest, MockResult, ActivityBox, ActivityItem, ActivityZone, CustomProblem, JournalLesson, removeHomeworkLesson,
    moveLessonActivity, removeLessonActivity,
    moveCustomProblem, updateCustomProblem, deleteCustomProblem, customProblemHref,
    fetchLessons, fetchMockResults, fetchTestBoard,
    createLesson, deleteLesson, updateLesson, startLesson, finishLesson,
    addLessonTask, deleteLessonTask, addLessonTest, deleteLessonTest,
} from '@/lib/utils/api';

const MONTHS_RU = [
    'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
    'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря',
];

const GRADE_PATTERN = /^([1-5])([+-])?$/;

function gradeValue(grade: string | null | undefined): number | null {
    if (!grade) return null;
    const match = GRADE_PATTERN.exec(grade.trim());
    if (!match) return null;
    const base = parseInt(match[1]);
    if (match[2] === '+') return base + 0.34;
    if (match[2] === '-') return base - 0.34;
    return base;
}

const GRADE_STOPS: [number, [number, number, number]][] = [
    [0, [220, 38, 38]],
    [0.5, [245, 158, 11]],
    [0.75, [132, 204, 22]],
    [1, [22, 163, 74]],
];

export function gradeColor(grade: string | null | undefined): string {
    const value = gradeValue(grade);
    if (value === null) return '#d1d5db';
    const t = Math.min(1, Math.max(0, (value - 1) / 4));
    let [fromStop, toStop] = [GRADE_STOPS[0], GRADE_STOPS[GRADE_STOPS.length - 1]];
    for (let i = 0; i < GRADE_STOPS.length - 1; i++) {
        if (t >= GRADE_STOPS[i][0] && t <= GRADE_STOPS[i + 1][0]) {
            [fromStop, toStop] = [GRADE_STOPS[i], GRADE_STOPS[i + 1]];
            break;
        }
    }
    const span = toStop[0] - fromStop[0];
    const local = span === 0 ? 0 : (t - fromStop[0]) / span;
    const mix = fromStop[1].map((c, i) => Math.round(c + (toStop[1][i] - c) * local));
    return `rgb(${mix[0]}, ${mix[1]}, ${mix[2]})`;
}

const MONTHS_NOMINATIVE = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];

function parseLessonDate(input: string): string | null {
    const raw = input.trim().toLowerCase();
    if (!raw) return null;

    const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
    if (iso) return raw;

    const numeric = /^(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{4})$/.exec(raw);
    if (numeric) {
        const [, d, m, y] = numeric;
        return buildDate(parseInt(y), parseInt(m), parseInt(d));
    }

    const worded = /^(\d{1,2})\s+([а-яё]+)\.?\s+(\d{4})$/.exec(raw);
    if (worded) {
        const [, d, name, y] = worded;
        const month = MONTHS_NOMINATIVE.findIndex(
            (stem, i) => name.startsWith(stem) || name.startsWith(MONTHS_RU[i].slice(0, 3))
        );
        if (month === -1) return null;
        return buildDate(parseInt(y), month + 1, parseInt(d));
    }
    return null;
}

function buildDate(year: number, month: number, day: number): string | null {
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    const d = new Date(Date.UTC(year, month - 1, day));
    if (d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return null;
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${year}-${pad(month)}-${pad(day)}`;
}

function formatSendTime(iso: string | null): string {
    if (!iso) return '';
    const d = new Date(iso);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(d.getHours())}:${pad(d.getMinutes())} ${pad(d.getDate())}.${pad(d.getMonth() + 1)}`;
}

export const LessonLinksContext = createContext(true);

function formatLessonDate(iso: string | null): string {
    if (!iso) return '';
    const parts = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
    if (!parts) return '';
    const [, year, month, day] = parts;
    return `${parseInt(day)} ${MONTHS_RU[parseInt(month) - 1]} ${year}`;
}

function boxKey(b: ActivityBox): string {
    return `${b.task}.${b.variation}.${b.level}.${b.problem}`;
}

type CountTone = 'neutral' | 'good' | 'bad';

const COUNT_TONES: Record<CountTone, string> = {
    neutral: 'text-gray-400',
    good: 'text-green-500',
    bad: 'text-red-400',
};

function countTone(solved: number, total: number, isLast?: boolean): CountTone {
    if (isLast) return 'neutral';
    return solved >= total ? 'good' : 'bad';
}

function SolvedCount({ solved, total, tone = 'neutral' }: { solved: number; total: number; tone?: CountTone }) {
    if (total === 0) return null;
    return (
        <span className={`inline-flex items-center leading-none tabular-nums text-[10px] font-normal ${COUNT_TONES[tone]}`}>
            {solved}/{total}
        </span>
    );
}

function GradeBadge({ label, value, editable, count, onChange }: {
    label: string;
    value: string | null;
    editable: boolean;
    count?: React.ReactNode;
    onChange: (next: string) => void;
}) {
    const [editing, setEditing] = useState(false);
    const [draft, setDraft] = useState(value ?? '');
    useEffect(() => setDraft(value ?? ''), [value]);

    const commit = () => {
        setEditing(false);
        const next = draft.trim();
        if (next === (value ?? '')) return;
        if (next && !GRADE_PATTERN.test(next)) {
            setDraft(value ?? '');
            return;
        }
        onChange(next);
    };

    return (
        <span className="flex items-center gap-1">
            {count}
            <span className="text-xs text-gray-500">{label}</span>
            {editing ? (
                <input
                    autoFocus
                    value={draft}
                    maxLength={2}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                        if (e.key === 'Escape') { setDraft(value ?? ''); setEditing(false); }
                    }}
                    onBlur={commit}
                    className="w-7 border border-gray-300 rounded text-center text-[11px] font-bold py-px"
                />
            ) : (
                <button
                    onClick={() => editable && setEditing(true)}
                    disabled={!editable}
                    title={editable ? 'Изменить оценку' : undefined}
                    className={`min-w-[18px] rounded text-white text-[11px] font-bold px-1 py-px ${editable ? 'cursor-pointer' : 'cursor-default'}`}
                    style={{ backgroundColor: gradeColor(value) }}
                >
                    {value || '—'}
                </button>
            )}
        </span>
    );
}

function SendsCard({ sends, label, anchorRect }: {
    sends: string[];
    label: string;
    anchorRect: DOMRect;
}) {
    return (
        <HoverCard anchorRect={anchorRect}>
            <div className="text-[10px] font-medium uppercase tracking-wide text-gray-400">
                {label} ({sends.length})
            </div>
            <div className="flex flex-col flex-wrap max-h-[calc(80vh-32px)] gap-x-3">
                {sends.map((sent, k) => (
                    <div key={k} className="mt-0.5 whitespace-nowrap text-[11px] tabular-nums text-gray-100">
                        {formatSendTime(sent)}
                    </div>
                ))}
            </div>
        </HoverCard>
    );
}

function useSendsTooltip(sends: string[], label: string) {
    const anchor = useRef<HTMLAnchorElement & HTMLDivElement>(null);
    const [rect, setRect] = useState<DOMRect | null>(null);
    const enabled = sends.length > 1;

    const show = () => {
        const next = anchor.current?.getBoundingClientRect();
        if (next) setRect(next);
    };
    const hide = () => setRect(null);

    const tooltip = enabled && rect && typeof document !== 'undefined'
        ? createPortal(<SendsCard sends={sends} label={label} anchorRect={rect} />, document.body)
        : null;

    return { anchor, tooltip, hoverProps: enabled ? { onMouseEnter: show, onMouseLeave: hide } : {} };
}


function demoBox(over: Partial<ActivityBox>): ActivityBox {
    return {
        problemId: null, attemptId: null, task: 7, variation: 3, level: 2, problem: 4, attempt: 3, attemptTotal: 5,
        state: 'unsolved', repeats: 0, extra: false, submittedAt: null, sends: [],
        lessonTaskId: null, carried: false, ...over,
    };
}

function LegendRow({ sample, children }: { sample: React.ReactNode; children: React.ReactNode }) {
    return (
        <div className="flex items-start gap-2.5 py-1">
            <div className="w-[92px] shrink-0 flex items-center justify-center pt-px">{sample}</div>
            <div className="text-[11px] leading-snug text-gray-200">{children}</div>
        </div>
    );
}

function LegendSampleBox({ outline, children }: { outline?: string; children: React.ReactNode }) {
    return (
        <span className={`flex items-center justify-between gap-1 rounded-md bg-gray-100 px-1.5 py-0.5 text-[12px] text-gray-800 ${outline ?? ''}`}>
            {children}
        </span>
    );
}

function LegendTitle({ children }: { children: React.ReactNode }) {
    return <div className="mt-2 mb-0.5 text-[10px] font-medium uppercase tracking-wide text-gray-400">{children}</div>;
}

function LegendCard({ anchorRect }: { anchorRect: DOMRect }) {
    const card = useRef<HTMLDivElement>(null);
    const [placed, setPlaced] = useState<{ left: number; top: number } | null>(null);

    useLayoutEffect(() => {
        const box = card.current?.getBoundingClientRect();
        if (!box) return;
        const margin = 8;
        const gap = 10;
        const fitsLeft = anchorRect.left - gap - box.width >= margin;
        const left = fitsLeft ? anchorRect.left - gap - box.width : anchorRect.right + gap;
        const wanted = anchorRect.top + anchorRect.height / 2 - box.height / 2;
        const top = Math.max(margin, Math.min(wanted, window.innerHeight - box.height - margin));
        setPlaced({ left: Math.max(margin, Math.min(left, window.innerWidth - box.width - margin)), top });
    }, [anchorRect]);

    return (
        <div
            ref={card}
            style={{ left: placed?.left ?? 0, top: placed?.top ?? anchorRect.top, opacity: placed ? 1 : 0 }}
            className="pointer-events-none fixed z-[110] w-[700px] rounded-xl bg-gray-900/97 px-4 py-3 shadow-2xl ring-1 ring-black/20"
        >
            <div className="text-[12px] font-semibold text-white">Как читать панель</div>

            <div className="mt-1 flex gap-6">
                <div className="flex-1">
                    <LegendTitle>Название задачи</LegendTitle>
                    <LegendRow sample={<span className="rounded-md bg-gray-100 px-1.5 py-0.5 text-[12px] text-gray-800">7.c.2.4.3</span>}>
                        Задание 7, вариация c (третья по счёту), уровень 2, четвёртая задача уровня,
                        третья попытка. Номер попытки отображается только в задачах с отправленным ответом.
                    </LegendRow>
                    <LegendRow sample={<span className="text-[10px] text-gray-400">17:21 09.09</span>}>
                        Время отправки последнего ответа. Если на попытку было отправленно несколько ответов - наведите курсор для просмотра времени каждого ответа.
                    </LegendRow>

                    <LegendTitle>Значок решения</LegendTitle>
                    <LegendRow sample={<StateBox box={demoBox({ state: 'unsolved' })} />}>
                        Ответ для задачи не отправлен.
                    </LegendRow>
                    <LegendRow sample={<StateBox box={demoBox({ state: 'solved', sends: ['x'] })} />}>
                        Дан правильный ответ.
                    </LegendRow>
                    <LegendRow sample={<StateBox box={demoBox({ state: 'solved', sends: ['x', 'y', 'z'] })} />}>
                        Дан правильный ответ, но не с первой попытки. Число показывает, сколько ответов было отправлено.
                    </LegendRow>
                    <LegendRow sample={<StateBox box={demoBox({ state: 'exhausted', repeats: 3 })} />}>
                        Дан неправильный ответ после нескольких проверок. Число показывает, сколько раз был отправлен неправильный ответ.
                    </LegendRow>
                    <LegendRow sample={<StateBox box={demoBox({ state: 'failed' })} />}>
                        Дан неправильный ответ, пользователю открыта следующая попытка с новым условием. (отображается только в окне всех уроков)
                    </LegendRow>
                    <LegendRow sample={<LegendSampleBox outline="!bg-amber-100">Из школы <Square size={15} className="text-gray-400" /></LegendSampleBox>}>
                        Своя задача: её отметил репетитор на доске. Нажмите, чтобы открыть это место доски. Галочку о решении ставит репетитор.
                    </LegendRow>
                </div>

                <div className="flex-1">
                    <LegendTitle>Рамка вокруг задачи</LegendTitle>
                    <LegendRow sample={<LegendSampleBox outline="border border-red-400">7.c.2.4 <Square size={15} className="text-gray-400" /></LegendSampleBox>}>
                        Красная: просроченная задача дз, оставшаяся невыполненной с прошлого урока.
                    </LegendRow>
                    <LegendRow sample={<LegendSampleBox outline="border border-green-500">7.c.2.4.2 <Check size={15} className="text-green-600" /></LegendSampleBox>}>
                        Зелёная: задача уже была решена в одной из прошлых попыток.
                    </LegendRow>
                    <LegendRow sample={<LegendSampleBox outline="border border-t-red-400 border-l-red-400 border-b-green-500 border-r-green-500">7.c.2.4.2 <Check size={15} className="text-green-600" /></LegendSampleBox>}>
                        Половина красная, половина зелёная: уже решенную задачу было задано решить еще раз, но ученик не решил ее вовремя.
                    </LegendRow>

                    <LegendTitle>Блоки и линии</LegendTitle>
                    <LegendRow sample={
                        <span className="flex w-[74px] flex-col rounded-md bg-gray-100 px-1.5 py-0.5 text-[11px] text-gray-800">
                            <span>7.c.2.4.1</span>
                            <span className="my-0.5 h-[2px] rounded-full bg-gray-300" />
                            <span>7.c.2.4.2</span>
                        </span>
                    }>
                        Несколько попыток одной и той же задачи объединяются в один блок. (отображается только в окне всех уроков)
                    </LegendRow>
                    <LegendRow sample={<span className="block h-[2px] w-[70px] rounded-full bg-gray-400" />}>
                        Тонкая линия в колонке «дз»: под ней то, что ученик решил сам вне заданий дз, выданных репетитором.
                    </LegendRow>

                    <LegendTitle>Колонки, счётчики, пробники</LegendTitle>
                    <LegendRow sample={<span className="text-[11px] text-gray-200">дз / урок</span>}>
                        В «урок» записываются задачи, решенные во время урока. Все задачи, ответ на который был отправлен после урока, попадают в «дз».
                    </LegendRow>
                    <LegendRow sample={
                        <span className="flex items-center gap-1.5">
                            <SolvedCount solved={3} total={6} tone="neutral" />
                            <SolvedCount solved={6} total={6} tone="good" />
                            <SolvedCount solved={3} total={6} tone="bad" />
                        </span>
                    }>
                        Количество решенных заданий/всего заданий. Зеленый цвет обозначает, что были решены все задания/тесты, красный - что не все. Серый цвет отображается для последнего урока.
                    </LegendRow>
                    <LegendRow sample={
                        <span className="flex items-center gap-1">
                            <span className="rounded px-1 text-[11px] font-semibold bg-[#cfe0fb] text-[#2c5cc5]">7/27</span>
                            <span className="rounded px-1 text-[11px] font-semibold bg-green-100 text-green-700">78</span>
                        </span>
                    }>
                        Для незавершенных пробников отображается количество заданий, на которые был дан ответ. Для решенных пробников указывается балл по стобалльной шкале.
                    </LegendRow>
                </div>
            </div>
        </div>
    );
}

function LegendButton({ className }: { className?: string }) {
    const anchor = useRef<HTMLButtonElement>(null);
    const [rect, setRect] = useState<DOMRect | null>(null);

    return (
        <>
            <button
                ref={anchor}
                type="button"
                title="Как читать панель"
                onMouseEnter={() => setRect(anchor.current?.getBoundingClientRect() ?? null)}
                onMouseLeave={() => setRect(null)}
                className={`text-gray-400 hover:text-gray-600 ${className ?? ''}`}
            >
                <Info size={15} />
            </button>
            {rect && typeof document !== 'undefined' && createPortal(<LegendCard anchorRect={rect} />, document.body)}
        </>
    );
}

function CountBadge({ value, tone }: { value: number; tone: 'red' | 'green' }) {
    const colors = tone === 'red' ? 'border-red-500 text-red-500' : 'border-green-600 text-green-600';
    return (
        <span className={`shrink-0 w-[18px] h-[18px] inline-flex items-center justify-center rounded-[4px] border-[1.5px] ${colors} text-[12px] font-bold leading-none`}>
            <span className="block">{value}</span>
        </span>
    );
}

function StateBox({ box, simple }: { box: ActivityBox; simple?: boolean }) {
    const state = simple && box.state === 'failed' ? 'unsolved' : box.state;

    if (state === 'solved') {
        return box.sends.length > 1
            ? <CountBadge value={box.sends.length} tone="green" />
            : <Check size={17} className="text-green-600 shrink-0" />;
    }
    if (state === 'failed') return <X size={17} className="text-red-500 shrink-0" />;
    if (state === 'exhausted') return <CountBadge value={box.repeats || 1} tone="red" />;
    return <Square size={17} className="text-gray-400 shrink-0" />;
}

function boxLabel(box: ActivityBox, variations: LetteredVariations): string {
    const attempt = box.state === 'unsolved' && !box.extra ? null : box.attempt;
    const suffix = attempt ? `.${attempt}` : '';
    const letter = variationLetter(variations, box.variation) ?? box.variation;
    return `${taskIdOf(box.task)}.${letter}.${box.level}.${box.problem}${suffix}`;
}

function boxHref(box: ActivityBox): string {
    const attempt = box.attempt ? `&attempt=${box.attempt}` : '';
    return `/tasks/${box.task}/variations/${box.variation}/levels/${box.level}?problem=${box.problem}${attempt}`;
}

interface BoxGroup {
    key: string;
    boxes: ActivityBox[];
    solved: boolean;
    carried: boolean;
    extra: boolean;
    attempted: boolean;
    time: number;
}

function buildGroups(boxes: ActivityBox[]): BoxGroup[] {
    const map = new Map<string, ActivityBox[]>();
    for (const box of boxes) {
        const key = boxKey(box);
        map.set(key, [...(map.get(key) ?? []), box]);
    }
    return [...map.entries()].map(([key, list]) => {
        const ordered = [...list].sort((a, b) => (a.attempt ?? 0) - (b.attempt ?? 0));
        const solvedBox = ordered.find((b) => b.state === 'solved');
        const anchor = solvedBox ?? ordered[ordered.length - 1];
        return {
            key,
            boxes: ordered,
            solved: !!solvedBox,
            carried: ordered.some((b) => b.carried),
            extra: ordered.some((b) => b.extra),
            attempted: ordered.some((b) => b.state !== 'unsolved' || b.sends.length > 0),
            time: anchor.submittedAt ? Date.parse(anchor.submittedAt) : Number.POSITIVE_INFINITY,
        };
    });
}

function byNumber(a: BoxGroup, b: BoxGroup): number {
    const x = a.boxes[0];
    const y = b.boxes[0];
    return x.task - y.task || x.variation - y.variation || x.level - y.level || x.problem - y.problem;
}

function unsolvedRank(g: BoxGroup): number {
    if (g.attempted) return 0;
    return g.carried ? 1 : 2;
}

function splitHomework(boxes: ActivityBox[]): { solved: BoxGroup[]; unsolved: BoxGroup[] } {
    const groups = buildGroups(boxes);
    return {
        solved: groups.filter((g) => g.solved).sort((a, b) => a.time - b.time),
        unsolved: groups
            .filter((g) => !g.solved)
            .sort((a, b) => unsolvedRank(a) - unsolvedRank(b) || byNumber(a, b)),
    };
}

function customIn(lesson: Lesson, zone: CustomProblem['zone']): CustomProblem[] {
    return lesson.custom.filter((c) => c.zone === zone);
}

export function activityCounts(lesson: Lesson): { homeworkSolved: number; homeworkTotal: number; lessonSolved: number } {
    const given = splitHomework(lesson.homework);
    const own = splitHomework(lesson.homeworkExtra);
    const customHomework = customIn(lesson, 'homework');
    const interactive = lesson.interactive ?? [];
    return {
        homeworkSolved: given.solved.length + own.solved.length + customHomework.filter((c) => c.solved).length
            + interactive.filter((l) => l.solved).length,
        homeworkTotal: given.solved.length + given.unsolved.length + own.solved.length + own.unsolved.length + customHomework.length
            + interactive.length,
        lessonSolved: buildGroups(lesson.lesson).filter((g) => g.solved).length
            + customIn(lesson, 'lesson').filter((c) => c.solved).length,
    };
}

function byTime(boxes: ActivityBox[]): BoxGroup[] {
    return buildGroups(boxes).sort((a, b) => a.time - b.time);
}

function TaskRow({ box, simple, showTime, compact }: {
    box: ActivityBox;
    simple?: boolean;
    showTime?: boolean;
    compact?: boolean;
}) {
    const { anchor, tooltip, hoverProps } = useSendsTooltip(box.sends, 'Отправки');
    const variations = useProgressStore((s) => s.completionData?.tasks?.[box.task]?.variations);
    const linked = useContext(LessonLinksContext);
    const className = `relative flex items-center justify-between gap-1 ${compact ? 'px-1.5 py-0.5 text-[12px]' : 'px-2 py-1 text-[13px]'}`;
    const content = (
        <>
            <span className={`${compact ? 'shrink-0' : 'min-w-0'} flex flex-col`}>
                <span className={compact ? 'whitespace-nowrap' : 'truncate'}>{boxLabel(box, variations)}</span>
                {showTime && (
                    <span className="text-[10px] text-gray-500 leading-tight">
                        {box.submittedAt ? formatSendTime(box.submittedAt) : '—'}
                    </span>
                )}
            </span>
            <StateBox box={box} simple={simple} />
        </>
    );

    return (
        <>
            {linked ? (
                <Link ref={anchor} href={boxHref(box)} {...hoverProps} className={className}>{content}</Link>
            ) : (
                <div ref={anchor} {...hoverProps} className={className}>{content}</div>
            )}
            {tooltip}
        </>
    );
}

function outlineOf(group: BoxGroup): string {
    if (group.carried && group.extra) return 'border border-t-red-400 border-l-red-400 border-b-green-500 border-r-green-500';
    if (group.carried) return 'border border-red-400';
    if (group.extra) return 'border border-green-500';
    return '';
}

function TaskGroupBox({ group, simple, showTime, compact, className, onRemove, onDragStart }: {
    group: BoxGroup;
    simple?: boolean;
    showTime?: boolean;
    compact?: boolean;
    className?: string;
    onRemove?: () => void;
    onDragStart?: (event: React.DragEvent) => void;
}) {
    const type = taskTypeOf(group.boxes[0].task);
    const rows = simple
        ? [group.boxes.find((b) => b.state === 'solved') ?? group.boxes[group.boxes.length - 1]]
        : group.boxes;

    return (
        <div className={`relative group ${className ?? ''}`} draggable={!!onDragStart} onDragStart={onDragStart}>
            <div
                title={group.extra ? 'Решена ещё одна попытка уже решённой задачи' : undefined}
                className={`${type ? `type-${type}` : ''} interactable-element rounded-md ${outlineOf(group)}`}
                style={{ backgroundColor: type ? 'var(--type-color-light)' : '#f3f4f6' }}
            >
                {rows.map((box, i) => (
                    <div key={`${box.attempt ?? 0}-${i}`}>
                        {i > 0 && <div className="mx-2 h-[2px] rounded-full bg-gray-300/70" />}
                        <TaskRow box={box} simple={simple} showTime={showTime} compact={compact} />
                    </div>
                ))}
            </div>

            {onRemove && (
                <button onClick={onRemove} className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-black/50 text-white items-center justify-center hidden group-hover:flex z-10">
                    <X size={10} />
                </button>
            )}
        </div>
    );
}

function CustomBox({ problem, showTime, compact, className, onToggle, onRemove, onDragStart }: {
    problem: CustomProblem;
    showTime?: boolean;
    compact?: boolean;
    className?: string;
    onToggle?: () => void;
    onRemove?: () => void;
    onDragStart?: (event: React.DragEvent) => void;
}) {
    const linked = useContext(LessonLinksContext);
    const rowClass = `flex items-center justify-between gap-1 rounded-md interactable-element bg-amber-100/70 ${compact ? 'px-1.5 py-0.5 text-[12px]' : 'px-2 py-1 text-[13px]'}`;
    const mark = problem.solved
        ? <Check size={17} className="text-green-600 shrink-0" />
        : <Square size={17} className="text-gray-400 shrink-0" />;
    const content = (
        <>
            <span className="min-w-0 flex flex-col">
                <span className={`truncate ${compact ? 'max-w-[140px]' : ''}`}>{problem.title}</span>
                {showTime && (
                    <span className="text-[10px] text-gray-500 leading-tight">
                        {problem.solvedAt ? formatSendTime(problem.solvedAt) : 'своя задача'}
                    </span>
                )}
            </span>
            {onToggle ? (
                <button
                    type="button"
                    onClick={(event) => { event.preventDefault(); event.stopPropagation(); onToggle(); }}
                    title={problem.solved ? 'Снять отметку о решении' : 'Отметить решённой'}
                    className="shrink-0 rounded hover:bg-white/70"
                >
                    {mark}
                </button>
            ) : mark}
        </>
    );
    const hint = `Своя задача «${problem.title}» — открыть на доске`;

    return (
        <div className={`relative group ${className ?? ''}`} draggable={!!onDragStart} onDragStart={onDragStart}>
            {linked ? (
                <Link href={customProblemHref(problem)} title={hint} className={rowClass}>{content}</Link>
            ) : (
                <div title={problem.title} className={rowClass}>{content}</div>
            )}
            {onRemove && (
                <button onClick={onRemove} className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-black/50 text-white items-center justify-center hidden group-hover:flex z-10">
                    <X size={10} />
                </button>
            )}
        </div>
    );
}

function InteractiveBox({ item, showTime, compact, className, onRemove }: {
    item: JournalLesson;
    showTime?: boolean;
    compact?: boolean;
    className?: string;
    onRemove?: () => void;
}) {
    const linked = useContext(LessonLinksContext);
    const type = taskTypeOf(item.task);
    const rowClass = `flex items-center justify-between gap-1 rounded-md interactable-element ${type ? `type-${type}` : ''} ${item.carried ? 'border border-red-400' : ''} ${compact ? 'px-1.5 py-0.5 text-[12px]' : 'px-2 py-1 text-[13px]'}`;
    const href = `/tasks/${taskIdOf(item.task)}/variations/${item.variation}/levels/${item.level}?problem=1&lesson=${encodeURIComponent(item.key)}`;
    const content = (
        <>
            <span className="min-w-0 flex flex-col">
                <span className={`truncate ${compact ? 'max-w-[140px]' : ''}`}>{item.title}</span>
                {showTime && <span className="text-[10px] text-gray-500 leading-tight">урок</span>}
            </span>
            <span
                data-e2e="journal-lesson-mark"
                title={item.solved ? 'Урок пройден' : 'Урок не пройден'}
                className={`shrink-0 w-[17px] h-[17px] rounded-full flex items-center justify-center text-white ${item.solved ? 'bg-green-600' : 'bg-gray-400'}`}
            >
                <Play size={9} fill="currentColor" className="ml-[1px]" />
            </span>
        </>
    );
    const hint = `Интерактивный урок «${item.title}»`;
    return (
        <div className={`relative group ${className ?? ''}`} data-e2e="journal-lesson">
            {linked ? (
                <Link href={href} title={hint} className={rowClass} style={{ backgroundColor: type ? 'var(--type-color-light)' : '#f3f4f6' }}>{content}</Link>
            ) : (
                <div title={hint} className={rowClass} style={{ backgroundColor: type ? 'var(--type-color-light)' : '#f3f4f6' }}>{content}</div>
            )}
            {onRemove && (
                <button onClick={onRemove} className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-black/50 text-white items-center justify-center hidden group-hover:flex z-10">
                    <X size={10} />
                </button>
            )}
        </div>
    );
}

async function toggleCustom(problem: CustomProblem) {
    const result = await updateCustomProblem(problem.id, { solved: !problem.solved });
    if (typeof result === 'string') alert(result);
}

async function removeCustom(problem: CustomProblem): Promise<boolean> {
    if (!confirm(`Удалить свою задачу «${problem.title}»? Её рамка на доске тоже исчезнет.`)) return false;
    return deleteCustomProblem(problem.id);
}

function collapseBoxes(boxes: ActivityBox[]): ActivityBox[] {
    const merged = new Map<string, ActivityBox>();
    for (const box of boxes) {
        const key = boxKey(box);
        const existing = merged.get(key);
        if (!existing) {
            merged.set(key, box);
            continue;
        }
        if (box.state === 'solved' || existing.state === 'unsolved') {
            merged.set(key, { ...box, carried: existing.carried || box.carried, extra: existing.extra || box.extra });
        }
    }
    return [...merged.values()];
}

function Modal({ title, onClose, children, wide, width, headerAction }: {
    title: string; onClose: () => void; children: React.ReactNode; wide?: boolean; width?: string; headerAction?: React.ReactNode;
}) {
    return (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center" onClick={onClose}>
            <div
                className={`bg-white rounded-xl p-5 ${wide ? 'w-[min(92vw,1100px)]' : width ?? 'w-[340px]'}`}
                onClick={(e) => e.stopPropagation()}
            >
                <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-2">
                        <h3 className="font-semibold">{title}</h3>
                        {headerAction}
                    </div>
                    <button onClick={onClose} className="text-gray-400 hover:text-gray-700"><X size={18} /></button>
                </div>
                {children}
            </div>
        </div>
    );
}

function AddTaskModal({ lessonId, completionData, onDone, onClose }: {
    lessonId: number; completionData: any; onDone: () => void; onClose: () => void;
}) {
    const [task, setTask] = useState('');
    const [variation, setVariation] = useState('');
    const [level, setLevel] = useState('');
    const [problem, setProblem] = useState('');

    const tasks = completionData?.tasks ?? {};
    const taskIds = Object.keys(tasks).sort((a, b) => parseInt(a) - parseInt(b));
    const variations = task ? (tasks[task]?.variations ?? {}) : {};
    const variationIds = Object.keys(variations).sort((a, b) => parseInt(a) - parseInt(b));
    const levels = (task && variation) ? (variations[variation]?.levels ?? {}) : {};
    const levelIds = Object.keys(levels).map((k) => k.replace('lvl', '')).sort((a, b) => parseInt(a) - parseInt(b));
    const problemsArr = (task && variation && level) ? (levels[`lvl${level}`]?.problems ?? []) : [];

    const Select = ({ value, onChange, placeholder, options, disabled }: {
        value: string; onChange: (v: string) => void; placeholder: string;
        options: { value: string; label: string }[]; disabled?: boolean;
    }) => (
        <select
            value={value}
            onChange={(e) => onChange(e.target.value)}
            disabled={disabled}
            className="border border-gray-300 rounded px-2 py-1.5 text-sm disabled:bg-gray-100 disabled:text-gray-400"
        >
            <option value="">{placeholder}</option>
            {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
    );

    const submit = async () => {
        const v = { task: parseInt(task), variation: parseInt(variation), level: parseInt(level), problem: parseInt(problem) };
        if (Object.values(v).some((x) => !Number.isFinite(x))) return;
        await addLessonTask(lessonId, v);
        onDone();
    };

    return (
        <Modal title="Добавить задание" onClose={onClose}>
            <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                    <span className="text-gray-500 text-xs">Задание</span>
                    <Select
                        value={task}
                        onChange={(v) => { setTask(v); setVariation(''); setLevel(''); setProblem(''); }}
                        placeholder="—"
                        options={taskIds.map((id) => ({ value: id, label: tasks[id]?.title ? `${taskIdOf(id)} · ${tasks[id].title}` : taskIdOf(id) }))}
                    />
                </label>
                <label className="flex flex-col gap-1">
                    <span className="text-gray-500 text-xs">Вариация</span>
                    <Select
                        value={variation}
                        onChange={(v) => { setVariation(v); setLevel(''); setProblem(''); }}
                        placeholder="—"
                        disabled={!task}
                        options={variationIds.map((id) => ({ value: id, label: `${variationLetter(variations, id) ?? 'скрытая'} (${id})` }))}
                    />
                </label>
                <label className="flex flex-col gap-1">
                    <span className="text-gray-500 text-xs">Уровень</span>
                    <Select
                        value={level}
                        onChange={(v) => { setLevel(v); setProblem(''); }}
                        placeholder="—"
                        disabled={!variation}
                        options={levelIds.map((id) => ({ value: id, label: id }))}
                    />
                </label>
                <label className="flex flex-col gap-1">
                    <span className="text-gray-500 text-xs">Номер</span>
                    <Select
                        value={problem}
                        onChange={setProblem}
                        placeholder="—"
                        disabled={!level}
                        options={problemsArr.map((_: any, i: number) => ({ value: String(i + 1), label: String(i + 1) }))}
                    />
                </label>
            </div>
            <button
                onClick={submit}
                disabled={!task || !variation || !level || !problem}
                className="mt-4 w-full px-3 py-2 rounded-lg bg-green-500 hover:bg-green-600 text-white text-sm font-semibold disabled:opacity-50"
            >
                Добавить
            </button>
        </Modal>
    );
}

function AddTestModal({ lessonId, allTests, onDone, onClose }: {
    lessonId: number; allTests: { id: number; title: string }[]; onDone: () => void; onClose: () => void;
}) {
    const [sel, setSel] = useState('');
    const submit = async () => {
        if (!sel) return;
        await addLessonTest(lessonId, parseInt(sel));
        onDone();
    };
    return (
        <Modal title="Добавить пробник" onClose={onClose}>
            <select value={sel} onChange={(e) => setSel(e.target.value)} className="w-full border border-gray-300 rounded px-2 py-2 text-sm">
                <option value="">Выберите пробник…</option>
                {allTests.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
            </select>
            <button onClick={submit} disabled={!sel} className="mt-4 w-full px-3 py-2 rounded-lg bg-green-500 hover:bg-green-600 text-white text-sm font-semibold disabled:opacity-50">
                Добавить
            </button>
        </Modal>
    );
}

function LessonDateField({ value, editable, onChange }: {
    value: string | null;
    editable: boolean;
    onChange: (next: string) => void;
}) {
    const [editing, setEditing] = useState(false);
    const [draft, setDraft] = useState('');

    const commit = () => {
        setEditing(false);
        const parsed = parseLessonDate(draft);
        if (parsed && parsed !== value) onChange(parsed);
    };

    if (editing) {
        return (
            <input
                autoFocus
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                    if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                    if (e.key === 'Escape') setEditing(false);
                }}
                onBlur={commit}
                placeholder="12 сентября 2026"
                className="w-full border border-gray-300 rounded px-1 py-0.5 text-xs text-center"
            />
        );
    }

    return (
        <div
            onClick={() => { if (editable) { setDraft(formatLessonDate(value)); setEditing(true); } }}
            className={`${editable ? 'cursor-text hover:bg-gray-200/60 rounded' : ''} ${!value ? 'text-gray-400 italic font-normal' : ''}`}
        >
            {formatLongDay(value) || 'без даты'}
        </div>
    );
}

function InlineText({ value, placeholder, editable, multiline, className, clamp, justify, onChange }: {
    value: string | null;
    placeholder: string;
    editable: boolean;
    multiline?: boolean;
    className?: string;
    clamp?: boolean;
    justify?: boolean;
    onChange: (next: string) => void;
}) {
    const [editing, setEditing] = useState(false);
    const [draft, setDraft] = useState(value ?? '');
    const [hoverRect, setHoverRect] = useState<DOMRect | null>(null);
    const [truncated, setTruncated] = useState(false);
    const textRef = useRef<HTMLDivElement>(null);
    useEffect(() => setDraft(value ?? ''), [value]);

    useLayoutEffect(() => {
        const node = textRef.current;
        if (!clamp || !node) return;
        const check = () => setTruncated(node.scrollHeight > node.clientHeight + 1);
        check();
        const observer = new ResizeObserver(check);
        observer.observe(node);
        return () => observer.disconnect();
    }, [clamp, value, editing]);

    const commit = () => {
        setEditing(false);
        if (draft.trim() !== (value ?? '')) onChange(draft.trim());
    };

    if (editing) {
        return multiline ? (
            <textarea
                autoFocus
                value={draft}
                rows={3}
                onChange={(e) => setDraft(e.target.value)}
                onBlur={commit}
                className={`w-full border border-gray-300 rounded px-2 py-1 text-xs ${className ?? ''}`}
            />
        ) : (
            <input
                autoFocus
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
                onBlur={commit}
                className={`w-full border border-gray-300 rounded px-2 py-1 text-sm ${className ?? ''}`}
            />
        );
    }

    return (
        <>
            <div
                onClick={() => { setHoverRect(null); if (editable) setEditing(true); }}
                onMouseEnter={(event) => { if (truncated) setHoverRect(event.currentTarget.getBoundingClientRect()); }}
                onMouseLeave={() => setHoverRect(null)}
                className={`relative ${editable ? 'cursor-text hover:bg-gray-50 rounded' : ''}`}
            >
                <div
                    ref={textRef}
                    className={`${className ?? ''} ${clamp ? 'line-clamp-3' : ''} ${justify ? 'text-justify' : ''} ${!value ? 'text-gray-400 italic' : ''}`}
                >
                    {value ? (justify ? hyphenate(value) : value) : placeholder}
                </div>
                {truncated && (
                    <span className="pointer-events-none absolute bottom-0 right-0 pl-6 bg-gradient-to-r from-transparent via-white via-50% to-white text-[10px] leading-[1.4] font-medium text-blue-500">
                        ещё
                    </span>
                )}
            </div>
            {hoverRect && typeof document !== 'undefined' && createPortal(
                <HoverCard anchorRect={hoverRect}>
                    <div className="max-w-[320px] whitespace-pre-wrap break-words text-[12px] leading-snug text-gray-100">{value}</div>
                </HoverCard>,
                document.body,
            )}
        </>
    );
}

function TestRow({ test, showTime = true, onRemove }: { test: LessonTest; showTime?: boolean; onRemove?: () => void }) {
    const moment = test.finished ? test.finishedAt : test.lastAnswerAt;
    const { anchor, tooltip, hoverProps } = useSendsTooltip(test.sends ?? [], 'Ответы');
    const linked = useContext(LessonLinksContext);
    const className = `interactable-element flex items-center justify-between gap-1 rounded-md px-1.5 py-0.5 text-[12px] bg-[#e7edf9] ${test.carried ? 'border border-red-400' : ''}`;
    const content = (
        <>
            <span className="min-w-0 flex flex-col">
                <span className="truncate">{test.title}</span>
                {showTime && (
                    <span className="text-[10px] text-gray-500 leading-tight">
                        {moment ? formatSendTime(moment) : '—'}
                    </span>
                )}
            </span>
            <span
                className={`shrink-0 rounded px-1 text-[11px] font-semibold ${test.finished ? 'bg-green-100 text-green-700' : 'bg-[#cfe0fb] text-[#2c5cc5]'}`}
            >
                {test.finished ? test.secondaryScore ?? 0 : `${test.answeredCount}/${test.totalCount}`}
            </span>
        </>
    );

    return (
        <div className="relative group">
            {linked ? (
                <Link ref={anchor} {...hoverProps} href={`/exams/${test.test_id}`} className={className}>{content}</Link>
            ) : (
                <div ref={anchor} {...hoverProps} className={className}>{content}</div>
            )}
            {tooltip}
            {onRemove && (
                <button onClick={onRemove} className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-black/50 text-white items-center justify-center hidden group-hover:flex z-10">
                    <X size={10} />
                </button>
            )}
        </div>
    );
}

interface DraggedGroup {
    lessonId: number;
    zone: ActivityZone;
    item: ActivityItem;
    customId?: number;
}

let draggedGroup: DraggedGroup | null = null;

const ITEM_GAP = 6;
const DEFAULT_ITEM_HEIGHT = 36;
const NO_LESSONS: JournalLesson[] = [];

function fillColumns<T>(items: T[], capacity: number, heightOf: (item: T) => number): T[][] {
    const columns: T[][] = [[]];
    let used = 0;
    for (const item of items) {
        const column = columns[columns.length - 1];
        const next = used + (column.length ? ITEM_GAP : 0) + heightOf(item);
        if (column.length && next > capacity) {
            columns.push([item]);
            used = heightOf(item);
        } else {
            column.push(item);
            used = next;
        }
    }
    return columns;
}

function groupItem(group: BoxGroup): ActivityItem {
    return {
        attempt_ids: group.boxes.flatMap((b) => (b.attemptId != null ? [b.attemptId] : [])),
        lesson_task_id: group.boxes.find((b) => b.lessonTaskId)?.lessonTaskId ?? null,
    };
}

function ActivityColumn({ title, editable, lessonId, column, dragging, boxes, extra, custom, interactive = NO_LESSONS, orderByTime, showCount, isLast, onDragging, onRemoveGroup, onDropGroup, onCustomChanged }: {
    title: string;
    editable: boolean;
    lessonId: number;
    column: 'homework' | 'lesson';
    dragging: boolean;
    boxes: ActivityBox[];
    extra?: ActivityBox[];
    custom: CustomProblem[];
    interactive?: JournalLesson[];
    orderByTime?: boolean;
    showCount?: boolean;
    isLast?: boolean;
    onDragging: (active: boolean) => void;
    onRemoveGroup: (group: BoxGroup) => void;
    onDropGroup: (dragged: DraggedGroup, zone: ActivityZone) => void;
    onCustomChanged: () => void;
}) {
    const [over, setOver] = useState<ActivityZone | null>(null);
    const main = orderByTime ? { solved: byTime(boxes), unsolved: [] as BoxGroup[] } : splitHomework(boxes);
    const customSolved = custom.filter((c) => c.solved);
    const customOpen = custom.filter((c) => !c.solved);
    const interactiveSolved = interactive.filter((l) => l.solved);
    const interactiveOpen = interactive.filter((l) => !l.solved);
    const solvedCount = main.solved.length + customSolved.length + interactiveSolved.length;
    const totalCount = solvedCount + main.unsolved.length + customOpen.length + interactiveOpen.length;
    const extraSplit = extra && extra.length > 0 ? splitHomework(extra) : null;
    const extraGroups = extraSplit ? [...extraSplit.solved, ...extraSplit.unsolved] : [];
    const showExtra = column === 'homework' && (extraGroups.length > 0 || (editable && dragging));

    const root = useRef<HTMLDivElement>(null);
    const header = useRef<HTMLDivElement>(null);
    const [heights, setHeights] = useState<Record<string, number>>({});
    const [room, setRoom] = useState(Infinity);

    const limit = () => {
        const area = root.current?.parentElement;
        const lessonColumn = area?.parentElement;
        const row = lessonColumn?.parentElement;
        if (!area || !lessonColumn || !row) return Infinity;
        const areaStyle = getComputedStyle(area);
        const rowStyle = getComputedStyle(row);
        const padding = parseFloat(areaStyle.paddingTop) + parseFloat(areaStyle.paddingBottom);
        const others = [...lessonColumn.children].reduce(
            (sum, child) => (child === area ? sum : sum + (child as HTMLElement).offsetHeight), 2,
        );
        const rowRoom = parseFloat(rowStyle.maxHeight) - parseFloat(rowStyle.paddingBottom) - 12 - others;
        return (Number.isFinite(rowRoom) ? rowRoom : Infinity) - padding;
    };

    useLayoutEffect(() => {
        const node = root.current;
        if (!node) return;
        const measure = () => {
            const next: Record<string, number> = {};
            node.querySelectorAll<HTMLElement>('[data-item]').forEach((item) => {
                next[item.dataset.item as string] = item.offsetHeight;
            });
            setHeights((prev) => {
                const keys = Object.keys(next);
                if (keys.length === Object.keys(prev).length && keys.every((k) => prev[k] === next[k])) return prev;
                return next;
            });
            setRoom(Math.max(DEFAULT_ITEM_HEIGHT, limit() - (header.current?.offsetHeight ?? 0) - ITEM_GAP));
        };
        measure();
        window.addEventListener('resize', measure);
        return () => window.removeEventListener('resize', measure);
    }, [boxes, extra, custom, interactive, showExtra]);

    const heightOf = (key: string) => heights[key] ?? DEFAULT_ITEM_HEIGHT;

    const removeHandler = (g: BoxGroup) => {
        const item = groupItem(g);
        if (!editable || g.solved || (item.attempt_ids.length === 0 && item.lesson_task_id === null)) return undefined;
        return () => onRemoveGroup(g);
    };

    const dragHandler = (g: BoxGroup, zone: ActivityZone) => {
        if (!editable) return undefined;
        return (event: React.DragEvent) => {
            event.dataTransfer.effectAllowed = 'move';
            event.dataTransfer.setData('text/plain', g.key);
            draggedGroup = { lessonId, zone, item: groupItem(g) };
            setTimeout(() => onDragging(true));
        };
    };

    const dropZone = (zone: ActivityZone) => editable ? {
        onDragOver: (event: React.DragEvent) => {
            if (!draggedGroup) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = 'move';
            setOver(zone);
        },
        onDragLeave: (event: React.DragEvent) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(null);
        },
        onDrop: (event: React.DragEvent) => {
            event.preventDefault();
            setOver(null);
            onDragging(false);
            const dragged = draggedGroup;
            draggedGroup = null;
            if (dragged && (dragged.lessonId !== lessonId || dragged.zone !== zone)) onDropGroup(dragged, zone);
        },
    } : {};

    const zoneClass = (zone: ActivityZone) =>
        `shrink-0 flex flex-col gap-1.5 rounded-md min-h-[28px] ${over === zone ? 'bg-green-50 outline outline-2 outline-green-300' : ''}`;

    const box = (g: BoxGroup, zone: ActivityZone, key: string, className?: string) => (
        <div key={key} data-item={key}>
            <TaskGroupBox
                group={g}
                showTime
                compact
                className={className}
                onRemove={removeHandler(g)}
                onDragStart={dragHandler(g, zone)}
            />
        </div>
    );

    const mainZone: ActivityZone = column;
    const customDrag = (problem: CustomProblem) => editable ? (event: React.DragEvent) => {
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', `custom-${problem.id}`);
        draggedGroup = { lessonId, zone: mainZone, item: { attempt_ids: [], lesson_task_id: null }, customId: problem.id };
        setTimeout(() => onDragging(true));
    } : undefined;
    const customCell = (problem: CustomProblem, key: string, className?: string) => (
        <div key={key} data-item={key}>
            <CustomBox
                problem={problem}
                showTime
                compact
                className={className}
                onToggle={editable ? async () => { await toggleCustom(problem); onCustomChanged(); } : undefined}
                onRemove={editable ? async () => { if (await removeCustom(problem)) onCustomChanged(); } : undefined}
                onDragStart={customDrag(problem)}
            />
        </div>
    );
    const interactiveCell = (item: JournalLesson, key: string, className?: string) => (
        <div key={key} data-item={key}>
            <InteractiveBox
                item={item}
                showTime
                compact
                className={className}
                onRemove={editable && !item.carried && !item.solved
                    ? async () => { if (await removeHomeworkLesson(item.id)) onCustomChanged(); }
                    : undefined}
            />
        </div>
    );
    type Cell = { key: string; node: React.ReactNode };
    type Pending = { key: string; render: (className?: string) => React.ReactNode };
    const cellHeight = (item: Cell) => heightOf(item.key);
    const stackHeight = (cells: Cell[]) => cells.reduce((sum, item, i) => sum + cellHeight(item) + (i ? ITEM_GAP : 0), 0);
    const solvedCells: Pending[] = [
        ...main.solved.map((g) => ({ key: `s-${g.key}`, render: (c?: string) => box(g, mainZone, `s-${g.key}`, c) })),
        ...customSolved.map((p) => ({ key: `c-${p.id}`, render: (c?: string) => customCell(p, `c-${p.id}`, c) })),
        ...interactiveSolved.map((l) => ({ key: `i-${l.id}`, render: (c?: string) => interactiveCell(l, `i-${l.id}`, c) })),
    ];
    const openCells: Pending[] = [
        ...main.unsolved.map((g) => ({ key: `u-${g.key}`, render: (c?: string) => box(g, mainZone, `u-${g.key}`, c) })),
        ...customOpen.map((p) => ({ key: `c-${p.id}`, render: (c?: string) => customCell(p, `c-${p.id}`, c) })),
        ...interactiveOpen.map((l) => ({ key: `i-${l.id}`, render: (c?: string) => interactiveCell(l, `i-${l.id}`, c) })),
    ];
    const mainCells: Cell[] = [
        ...solvedCells.map((cell) => ({ key: cell.key, node: cell.render() })),
        ...openCells.map((cell, i) => ({
            key: cell.key,
            node: cell.render(i === 0 && solvedCells.length > 0 ? 'mt-[3px]' : undefined),
        })),
    ];
    const extraCells: Cell[] = extraGroups.map((g) => ({ key: `e-${g.key}`, node: box(g, 'extra', `e-${g.key}`) }));
    const layout = (() => {
        for (let count = 1; ; count++) {
            const perColumn = Math.max(1, Math.ceil(extraCells.length / count));
            const extraColumns = Array.from(
                { length: Math.ceil(extraCells.length / perColumn) },
                (_, i) => extraCells.slice(i * perColumn, (i + 1) * perColumn),
            );
            const extraHeight = showExtra ? Math.max(28, ...extraColumns.map(stackHeight)) + 2 * ITEM_GAP + 1 : 0;
            const mainColumns = fillColumns(mainCells, Math.max(DEFAULT_ITEM_HEIGHT, room - extraHeight - 3), cellHeight);
            if (mainColumns.length <= count || count >= mainCells.length + extraCells.length) {
                return { mainColumns, extraColumns };
            }
        }
    })();

    const grid = (columns: Cell[][]) => (
        <div className="w-max grid grid-flow-col auto-cols-fr gap-1.5">
            {columns.map((column, i) => (
                <div key={i} className="flex flex-col gap-1.5">
                    {column.map((item) => item.node)}
                </div>
            ))}
        </div>
    );


    return (
        <div
            ref={root}
            onDragEnd={() => { draggedGroup = null; onDragging(false); }}
            className="flex-1 min-w-max flex flex-col gap-1.5"
        >
            <div ref={header} className="shrink-0 min-w-[106px] flex items-center justify-center gap-1.5 pb-1 border-b border-gray-200">
                {showCount && (
                    <SolvedCount
                        solved={solvedCount}
                        total={totalCount}
                        tone={countTone(solvedCount, totalCount, isLast)}
                    />
                )}
                <span className="text-xs text-gray-500">{title}</span>
            </div>
            <div {...dropZone(mainZone)} className={`${zoneClass(mainZone)} ${showExtra ? '' : 'grow'}`}>
                {totalCount === 0 && !showExtra ? (
                    <div className="text-gray-300 text-[11px] italic text-center py-1">пусто</div>
                ) : grid(layout.mainColumns)}
            </div>
            {showExtra && (
                <div {...dropZone('extra')} className={`${zoneClass('extra')} grow border-t border-gray-200 pt-1.5`}>
                    {extraGroups.length === 0 ? (
                        <div className="text-gray-300 text-[11px] italic text-center py-1">решено самостоятельно</div>
                    ) : grid(layout.extraColumns)}
                </div>
            )}
        </div>
    );
}

function LessonStatRow({ lesson, editable, onPatch }: {
    lesson: Lesson;
    editable: boolean;
    onPatch: (body: Parameters<typeof updateLesson>[1]) => void;
}) {
    useConversion();
    const shifted = lesson.week_offset !== 0;
    return (
        <div data-e2e="lesson-stats" className="flex justify-center gap-1.5">
            <StatBox className="w-[96px] shrink-0">
                <span className="w-full text-center text-[13px] leading-none font-semibold text-gray-800 whitespace-nowrap">
                    <LessonDateField value={lesson.lesson_date} editable={editable} onChange={(lesson_date) => onPatch({ lesson_date })} />
                </span>
                <span
                    title={`${formatWeekRange(lesson.week)}${shifted ? ' · неделя изменена вручную' : ''}`}
                    className={`${lesson.undated ? 'text-[10px]' : 'text-[11px]'} leading-none whitespace-nowrap ${shifted ? 'text-purple-700' : 'text-gray-500'}`}
                >
                    {lessonLabel(lesson)}
                </span>
            </StatBox>
            <StatBox className="w-[56px] shrink-0">
                <div className="flex flex-col items-end gap-1">
                    <GradeBadge label="дз" value={lesson.grade} editable={editable} onChange={(grade) => onPatch({ grade })} />
                    <GradeBadge label="урок" value={lesson.grade_lesson} editable={editable} onChange={(grade_lesson) => onPatch({ grade_lesson })} />
                </div>
            </StatBox>
            <GoalBox
                gained={lesson.points.gainedSecondary}
                target={lesson.points.targetSecondary}
                className="w-[66px] shrink-0"
                size="sm"
            />
        </div>
    );
}

function LessonNumber({ lesson, number, onShift }: {
    lesson: Lesson;
    number: number;
    onShift?: (weekOffset: number) => void;
}) {
    const arrow = 'shrink-0 p-0.5 rounded text-gray-400 hover:bg-gray-100 hover:text-gray-700';
    return (
        <span className="flex items-center gap-0.5 text-[12px] font-semibold text-gray-600">
            {onShift && (
                <button onClick={() => onShift(lesson.week_offset - 1)} title="Отнести к предыдущей неделе" className={arrow}>
                    <ChevronLeft size={14} />
                </button>
            )}
            <span data-e2e="lesson-number" className="px-0.5">урок {number}</span>
            {onShift && (
                <button onClick={() => onShift(lesson.week_offset + 1)} title="Отнести к следующей неделе" className={arrow}>
                    <ChevronRight size={14} />
                </button>
            )}
        </span>
    );
}

export function LessonColumn({ lesson, number, isTeacher, isLast, dragging, fullDescription, onDragging, onReload }: {
    lesson: Lesson;
    number: number;
    isTeacher: boolean;
    isLast: boolean;
    fullDescription?: boolean;
    dragging: boolean;
    onDragging: (active: boolean) => void;
    onReload: () => void;
}) {
    const running = !!lesson.started_at && !lesson.ended_at;
    const customHomework = useMemo(() => customIn(lesson, 'homework'), [lesson]);
    const customLesson = useMemo(() => customIn(lesson, 'lesson'), [lesson]);

    const patch = async (body: Parameters<typeof updateLesson>[1]) => {
        await updateLesson(lesson.id, body);
        onReload();
    };

    const removeGroup = async (group: BoxGroup) => {
        const failure = await removeLessonActivity(lesson.id, groupItem(group));
        if (failure) alert(failure);
        onReload();
    };

    const dropGroup = async (dragged: DraggedGroup, zone: ActivityZone) => {
        if (dragged.customId != null) {
            const result = await moveCustomProblem(dragged.customId, zone === 'lesson' ? 'lesson' : 'homework', lesson.id);
            if (typeof result === 'string') alert(result);
        } else {
            const failure = await moveLessonActivity(dragged.lessonId, dragged.item, lesson.id, zone);
            if (failure) alert(failure);
        }
        onReload();
    };

    return (
        <div data-e2e="lesson-column" className="shrink-0 w-max min-w-[240px] flex flex-col rounded-lg border border-gray-200">
            <div className="flex items-center gap-1 px-1.5 py-0.5 min-h-[29px] border-b border-gray-200">
                {isTeacher && (
                    <button
                        onClick={async () => {
                            if (running) await finishLesson(lesson.id);
                            else { useStagingStore.getState().forceLive(); await startLesson(lesson.id); }
                            onReload();
                        }}
                        title={running ? 'Завершить урок' : 'Начать урок'}
                        className={`shrink-0 p-1 rounded ${running ? 'text-red-600 hover:bg-red-50' : 'text-green-600 hover:bg-green-50'}`}
                    >
                        {running ? <Pause size={14} /> : <Play size={14} />}
                    </button>
                )}
                <span className="flex-1 flex justify-center">
                    <LessonNumber
                        lesson={lesson}
                        number={number}
                        onShift={isTeacher && !lesson.undated ? (week_offset) => patch({ week_offset }) : undefined}
                    />
                </span>
                {isTeacher && (
                    <button
                        onClick={async () => { if (confirm(`Удалить урок ${number} (${lessonLabel(lesson)})?`)) { await deleteLesson(lesson.id); onReload(); } }}
                        title="Удалить урок"
                        className="shrink-0 p-1 rounded text-red-500 hover:bg-red-50"
                    >
                        <Trash2 size={13} />
                    </button>
                )}
            </div>

            <div className="w-0 min-w-full p-1.5 border-b border-gray-200">
                <LessonStatRow lesson={lesson} editable={isTeacher} onPatch={patch} />
            </div>

            <div className={`w-0 min-w-full px-2 py-1 border-b border-gray-200 text-xs text-gray-600 ${fullDescription ? 'whitespace-pre-wrap break-words' : 'h-[58px] overflow-hidden'}`}>
                <InlineText
                    value={lesson.description}
                    placeholder={fullDescription ? 'Без описания' : 'Описание урока…'}
                    editable={isTeacher}
                    multiline
                    clamp={!fullDescription}
                    className="text-xs"
                    justify
                    onChange={(description) => patch({ description })}
                />
            </div>

            <div
                className="flex gap-1.5 p-1.5 min-h-0 overflow-y-auto"
            >
                <ActivityColumn
                    title="дз"
                    editable={isTeacher}
                    lessonId={lesson.id}
                    column="homework"
                    boxes={lesson.homework}
                    extra={lesson.homeworkExtra}
                    custom={customHomework}
                    interactive={lesson.interactive ?? NO_LESSONS}
                    showCount
                    isLast={isLast}
                    dragging={dragging}
                    onDragging={onDragging}
                    onRemoveGroup={removeGroup}
                    onDropGroup={dropGroup}
                    onCustomChanged={onReload}
                />
                <div className="w-px bg-gray-200" />
                <ActivityColumn
                    title="урок"
                    editable={isTeacher}
                    lessonId={lesson.id}
                    column="lesson"
                    boxes={lesson.lesson}
                    custom={customLesson}
                    orderByTime
                    dragging={dragging}
                    onDragging={onDragging}
                    onRemoveGroup={removeGroup}
                    onDropGroup={dropGroup}
                    onCustomChanged={onReload}
                />
            </div>

            <div className="w-0 min-w-full mt-auto px-1.5 py-1 border-t border-gray-200 flex flex-col gap-1">
                <div className="flex items-center justify-center gap-1.5 text-xs text-gray-500">
                    <SolvedCount
                        solved={lesson.tests.filter((t) => t.finished).length}
                        total={lesson.tests.length}
                        tone={countTone(lesson.tests.filter((t) => t.finished).length, lesson.tests.length, isLast)}
                    />
                    <span>пробники</span>
                </div>
                {lesson.tests.length === 0 ? (
                    <div className="text-gray-300 text-[11px] italic text-center">пусто</div>
                ) : (
                    lesson.tests.map((t) => (
                        <TestRow
                            key={`${t.carried ? 'p' : 'c'}-${t.id}`}
                            test={t}
                            onRemove={isTeacher && !t.carried
                                ? async () => { await deleteLessonTest(t.id); onReload(); }
                                : undefined}
                        />
                    ))
                )}
            </div>
        </div>
    );
}

function AllLessonsModal({ lessons, isTeacher, studentId, onClose, onReload }: {
    lessons: Lesson[];
    isTeacher: boolean;
    studentId: number | null;
    onClose: () => void;
    onReload: () => void;
}) {
    const [dragging, setDragging] = useState(false);
    const createLessonButton = isTeacher && studentId != null ? (
        <button
            onClick={async () => {
                await createLesson(studentId);
                onReload();
            }}
            title="Создать урок"
            className="p-1 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-100"
        >
            <Plus size={15} />
        </button>
    ) : null;

    return (
        <Modal
            title="Все уроки"
            onClose={onClose}
            wide
            headerAction={<>{createLessonButton}<LegendButton /></>}
        >
            {lessons.length === 0 ? (
                <div className="text-gray-400 text-sm italic text-center py-4">Уроков пока нет</div>
            ) : (
                <div className="flex gap-3 overflow-x-auto pb-2 max-h-[calc(90vh-5rem)]">
                    {lessons.map((l, i) => (
                        <LessonColumn
                            key={l.id}
                            lesson={l}
                            number={i + 1}
                            isTeacher={isTeacher}
                            isLast={i === lessons.length - 1}
                            dragging={dragging}
                            onDragging={setDragging}
                            onReload={onReload}
                        />
                    ))}
                </div>
            )}
        </Modal>
    );
}

export default function HomeSidePanels() {
    const isTeacher = useAuthStore((s) => s.user?.role === 'teacher');
    const studentId = useViewedUserId();
    const completionData = useProgressStore((s) => s.completionData);

    const [lessons, setLessons] = useState<Lesson[]>([]);
    const [currentId, setCurrentId] = useState<number | null>(null);
    const [mockResults, setMockResults] = useState<MockResult[]>([]);
    const [allTests, setAllTests] = useState<{ id: number; title: string }[]>([]);
    const [modal, setModal] = useState<null | 'task' | 'test' | 'all'>(null);

    const reload = useCallback(async () => {
        if (studentId == null) return;
        const [ls, mr] = await Promise.all([fetchLessons(studentId), fetchMockResults(studentId)]);
        setLessons(ls.lessons);
        setCurrentId(ls.currentId);
        setMockResults(mr);
    }, [studentId]);

    const lessonPulse = usePresenceStore((s) => s.lessonPulse);
    const goalRevision = useGoalStore((s) => s.revision);
    const examRevision = useExamDatesStore((s) => s.revision);
    const homeworkPulse = useSyncStore((s) => s.homework);

    useEffect(() => { reload(); }, [reload, lessonPulse, goalRevision, examRevision, homeworkPulse]);

    useEffect(() => {
        if (!isTeacher) return;
        fetchTestBoard().then(({ panels }) => {
            setAllTests(panels.flatMap((p) => p.tests.map((t) => ({ id: t.id, title: t.title }))));
        });
    }, [isTeacher]);

    const current = lessons.find((l) => l.id === currentId) ?? lessons[lessons.length - 1] ?? null;

    const sortTests = <T extends { test_id: number }>(arr: T[]) => [...arr].sort((a, b) => a.test_id - b.test_id);

    const preview = current
        ? splitHomework(collapseBoxes(current.homework))
        : { solved: [] as BoxGroup[], unsolved: [] as BoxGroup[] };
    const previewCustom = current ? customIn(current, 'homework') : [];
    const previewInteractive = current?.interactive ?? [];
    const previewSections = [
        { groups: preview.solved, custom: previewCustom.filter((c) => c.solved), interactive: previewInteractive.filter((l) => l.solved) },
        { groups: preview.unsolved, custom: previewCustom.filter((c) => !c.solved), interactive: previewInteractive.filter((l) => !l.solved) },
    ];
    const sectionSize = (sec: typeof previewSections[number]) => sec.groups.length + sec.custom.length + sec.interactive.length;
    const previewSolved = sectionSize(previewSections[0]);
    const previewTotal = previewSolved + sectionSize(previewSections[1]);
    const currentTests = current ? sortTests(current.tests.filter((t) => !t.carried)) : [];
    const carriedTests = current ? sortTests(current.tests.filter((t) => t.carried)) : [];
    const showProbniki = !!current && (currentTests.length > 0 || carriedTests.length > 0 || isTeacher);

    const createNew = async () => {
        if (studentId == null) return;
        await createLesson(studentId);
        reload();
    };

    const patchCurrent = async (body: Parameters<typeof updateLesson>[1]) => {
        if (!current) return;
        await updateLesson(current.id, body);
        reload();
    };

    return (
        <div className="flex items-start gap-[15px] h-full">
            {/* Homework (ДЗ) */}
            <div className="w-[260px] max-h-full overflow-y-auto bg-white shadow-md rounded-xl p-4">
                <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="min-w-0 flex-1">
                        <h2 className="text-[15px] font-semibold">ДЗ</h2>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                        <LegendButton className="mr-0.5" />
                        <button onClick={() => setModal('all')} title="Все уроки" className="p-1 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-100">
                            <Maximize2 size={15} />
                        </button>
                        <Link href="/board" title="Интерактивная доска урока" className="p-1 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-100">
                            <Pencil size={15} />
                        </Link>
                        {isTeacher && studentId != null && (
                            <>
                                <button onClick={createNew} title="Новый урок" className="p-1 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-100">
                                    <Plus size={15} />
                                </button>
                                {current && (
                                    <button
                                        onClick={async () => { if (confirm(`Удалить «${lessonLabel(current)}»?`)) { await deleteLesson(current.id); reload(); } }}
                                        title="Удалить урок"
                                        className="p-1 rounded-lg border border-gray-200 text-red-500 hover:bg-red-50"
                                    >
                                        <Trash2 size={15} />
                                    </button>
                                )}
                            </>
                        )}
                    </div>
                </div>

                {!current ? (
                    <div className="text-gray-400 text-sm italic text-center py-2">
                        {isTeacher ? 'Урока ещё нет' : 'Урок ещё не назначен'}
                    </div>
                ) : (
                    <>
                        <div className="mb-2">
                            <LessonStatRow lesson={current} editable={isTeacher} onPatch={patchCurrent} />
                        </div>
                        {(isTeacher || current.description) && (
                            <div className="mb-2 text-xs text-gray-600">
                                <InlineText
                                    value={current.description}
                                    placeholder="Описание урока…"
                                    editable={isTeacher}
                                    multiline
                                    clamp
                                    className="text-xs"
                                    justify
                                    onChange={(description) => patchCurrent({ description })}
                                />
                            </div>
                        )}
                        <div className="flex items-center justify-center gap-1 text-sm text-gray-500 font-medium mb-2">
                            <SolvedCount solved={previewSolved} total={previewTotal} />
                            <span>Задания</span>
                            {isTeacher && (
                                <button onClick={() => setModal('task')} title="Добавить задание" className="text-green-600 hover:text-green-700"><Plus size={15} /></button>
                            )}
                        </div>
                        {previewSections.map(({ groups, custom, interactive }, section) => (
                            groups.length + custom.length + interactive.length > 0 && (
                                <div key={section} className={`grid grid-cols-2 gap-2 ${section === 1 && previewSolved > 0 ? 'mt-3' : ''}`}>
                                    {groups.map((g) => {
                                        const lessonTaskId = g.boxes.find((b) => b.lessonTaskId)?.lessonTaskId;
                                        return (
                                            <TaskGroupBox
                                                key={g.key}
                                                group={g}
                                                simple
                                                onRemove={isTeacher && lessonTaskId && !g.carried
                                                    ? async () => { await deleteLessonTask(lessonTaskId); reload(); }
                                                    : undefined}
                                            />
                                        );
                                    })}
                                    {custom.map((problem) => (
                                        <CustomBox
                                            key={`c-${problem.id}`}
                                            problem={problem}
                                            onToggle={isTeacher ? async () => { await toggleCustom(problem); reload(); } : undefined}
                                            onRemove={isTeacher ? async () => { if (await removeCustom(problem)) reload(); } : undefined}
                                        />
                                    ))}
                                    {interactive.map((item) => (
                                        <InteractiveBox
                                            key={`i-${item.id}`}
                                            item={item}
                                            onRemove={isTeacher && !item.carried && !item.solved
                                                ? async () => { if (await removeHomeworkLesson(item.id)) reload(); }
                                                : undefined}
                                        />
                                    ))}
                                </div>
                            )
                        ))}

                        {showProbniki && (
                            <>
                                <div className="flex items-center justify-center gap-1 text-sm text-gray-500 font-medium mt-3 mb-2">
                                    <SolvedCount
                                        solved={[...currentTests, ...carriedTests].filter((t) => t.finished).length}
                                        total={currentTests.length + carriedTests.length}
                                    />
                                    <span>Пробники</span>
                                    {isTeacher && (
                                        <button onClick={() => setModal('test')} title="Добавить пробник" className="text-green-600 hover:text-green-700"><Plus size={15} /></button>
                                    )}
                                </div>
                                <div className="flex flex-col gap-2">
                                    {[...currentTests, ...carriedTests].map((lt) => (
                                        <TestRow
                                            key={`${lt.carried ? 'p' : 'c'}-${lt.id}`}
                                            test={lt}
                                            showTime={false}
                                            onRemove={isTeacher && !lt.carried
                                                ? async () => { await deleteLessonTest(lt.id); reload(); }
                                                : undefined}
                                        />
                                    ))}
                                    {currentTests.length === 0 && carriedTests.length === 0 && (
                                        <div className="text-gray-400 text-xs italic text-center">Нет пробников</div>
                                    )}
                                </div>
                            </>
                        )}
                    </>
                )}
            </div>

            <MockResultsPanel results={mockResults} />

            {modal === 'task' && current && (
                <AddTaskModal lessonId={current.id} completionData={completionData} onClose={() => setModal(null)} onDone={() => { setModal(null); reload(); }} />
            )}
            {modal === 'test' && current && (
                <AddTestModal lessonId={current.id} allTests={allTests} onClose={() => setModal(null)} onDone={() => { setModal(null); reload(); }} />
            )}
            {modal === 'all' && (
                <AllLessonsModal
                    lessons={lessons}
                    isTeacher={isTeacher}
                    studentId={studentId}
                    onClose={() => setModal(null)}
                    onReload={reload}
                />
            )}
        </div>
    );
}
