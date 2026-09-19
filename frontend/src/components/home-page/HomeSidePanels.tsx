'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { Maximize2, Pencil, Check, Square, Plus, X, Trash2, Play, Pause, Info } from 'lucide-react';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import { useViewedUserId } from '@/lib/stores/useViewStore';
import { useProgressStore } from '@/lib/stores/useProgressStore';
import { CONVERSION_TABLE } from '@/lib/constants';
import { taskIdOf, taskTypeOf } from '@/lib/utils/tasks';
import { LetteredVariations, variationLetter } from '@/lib/utils/level';
import {
    Lesson, LessonTest, MockResult, ActivityBox,
    fetchLessons, fetchMockResults, fetchTestBoard,
    createLesson, deleteLesson, updateLesson, startLesson, finishLesson,
    addLessonTask, deleteLessonTask, addLessonTest, deleteLessonTest,
} from '@/lib/utils/api';

const MONTHS_RU = [
    'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
    'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря',
];

function toSecondary(primary: number): number {
    const entry = CONVERSION_TABLE.find(([p]) => p === primary);
    return entry ? entry[1] : 0;
}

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

function gradeColor(grade: string | null | undefined): string {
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
    const card = useRef<HTMLDivElement>(null);
    const [placed, setPlaced] = useState<{ left: number; top: number; side: 'left' | 'right' } | null>(null);

    useLayoutEffect(() => {
        const box = card.current?.getBoundingClientRect();
        if (!box) return;
        const margin = 8;
        const gap = 10;
        const fitsRight = anchorRect.right + gap + box.width + margin <= window.innerWidth;
        const side = fitsRight ? 'right' : 'left';
        const left = side === 'right' ? anchorRect.right + gap : anchorRect.left - gap - box.width;
        const wanted = anchorRect.top + anchorRect.height / 2 - box.height / 2;
        const top = Math.max(margin, Math.min(wanted, window.innerHeight - box.height - margin));
        setPlaced({ left: Math.max(margin, left), top, side });
    }, [anchorRect, sends.length]);

    const arrowTop = placed
        ? Math.max(10, Math.min(anchorRect.top + anchorRect.height / 2 - placed.top, (card.current?.offsetHeight ?? 0) - 10))
        : 0;

    return (
        <div
            ref={card}
            style={{ left: placed?.left ?? anchorRect.right + 10, top: placed?.top ?? anchorRect.top, opacity: placed ? 1 : 0 }}
            className="pointer-events-none fixed z-[100] max-h-[80vh] overflow-hidden rounded-lg bg-gray-900/95 px-2.5 py-1.5 shadow-xl ring-1 ring-black/10"
        >
            {placed && (
                <div
                    style={{
                        top: arrowTop,
                        left: placed.side === 'right' ? -4 : undefined,
                        right: placed.side === 'left' ? -4 : undefined,
                    }}
                    className="absolute -mt-1 h-2 w-2 rotate-45 rounded-[1px] bg-gray-900/95"
                />
            )}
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
        </div>
    );
}

function useSendsTooltip(sends: string[], label: string) {
    const anchor = useRef<HTMLAnchorElement>(null);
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
        problemId: null, task: 7, variation: 3, level: 2, problem: 4, attempt: 3, attemptTotal: 5,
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
                    <LegendRow sample={<span className="rounded-md bg-gray-100 px-1.5 py-0.5 text-[12px] text-gray-800">7.c.2.4.3/5</span>}>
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
    const suffix = attempt ? `.${attempt}${box.attemptTotal ? `/${box.attemptTotal}` : ''}` : '';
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

    return (
        <>
            <Link
                ref={anchor}
                href={boxHref(box)}
                {...hoverProps}
                className={`relative flex items-center justify-between gap-1 ${compact ? 'px-1.5 py-0.5 text-[12px]' : 'px-2 py-1 text-[13px]'}`}
            >
                <span className="min-w-0 flex flex-col">
                    <span className="truncate">{boxLabel(box, variations)}</span>
                    {showTime && (
                        <span className="text-[10px] text-gray-500 leading-tight">
                            {box.submittedAt ? formatSendTime(box.submittedAt) : '—'}
                        </span>
                    )}
                </span>
                <StateBox box={box} simple={simple} />
            </Link>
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

function TaskGroupBox({ group, simple, showTime, compact, className, onRemove }: {
    group: BoxGroup;
    simple?: boolean;
    showTime?: boolean;
    compact?: boolean;
    className?: string;
    onRemove?: () => void;
}) {
    const type = taskTypeOf(group.boxes[0].task);
    const rows = simple
        ? [group.boxes.find((b) => b.state === 'solved') ?? group.boxes[group.boxes.length - 1]]
        : group.boxes;

    return (
        <div className={`relative group ${className ?? ''}`}>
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

function Modal({ title, onClose, children, wide, headerAction }: {
    title: string; onClose: () => void; children: React.ReactNode; wide?: boolean; headerAction?: React.ReactNode;
}) {
    return (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center" onClick={onClose}>
            <div
                className={`bg-white rounded-xl p-5 ${wide ? 'w-[min(92vw,1100px)]' : 'w-[340px]'}`}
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
            className={`${editable ? 'cursor-text hover:bg-gray-50 rounded' : ''} ${!value ? 'text-gray-300 italic' : ''}`}
        >
            {formatLessonDate(value) || 'без даты'}
        </div>
    );
}

function InlineText({ value, placeholder, editable, multiline, className, clamp, onChange }: {
    value: string | null;
    placeholder: string;
    editable: boolean;
    multiline?: boolean;
    className?: string;
    clamp?: boolean;
    onChange: (next: string) => void;
}) {
    const [editing, setEditing] = useState(false);
    const [draft, setDraft] = useState(value ?? '');
    useEffect(() => setDraft(value ?? ''), [value]);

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
        <div
            onClick={() => editable && setEditing(true)}
            title={clamp && value ? value : undefined}
            className={`${editable ? 'cursor-text hover:bg-gray-50 rounded' : ''} ${className ?? ''} ${clamp ? 'line-clamp-3' : ''} ${!value ? 'text-gray-400 italic' : ''}`}
        >
            {value || placeholder}
        </div>
    );
}

function TestRow({ test, onRemove }: { test: LessonTest; onRemove?: () => void }) {
    const moment = test.finished ? test.finishedAt : test.lastAnswerAt;
    const { anchor, tooltip, hoverProps } = useSendsTooltip(test.sends ?? [], 'Ответы');

    return (
        <div className="relative group">
            <Link
                ref={anchor}
                {...hoverProps}
                href={`/exams/${test.test_id}`}
                className={`interactable-element flex items-center justify-between gap-1 rounded-md px-1.5 py-0.5 text-[12px] bg-[#e7edf9] ${test.carried ? 'border border-red-400' : ''}`}
            >
                <span className="min-w-0 flex flex-col">
                    <span className="truncate">{test.title}</span>
                    <span className="text-[10px] text-gray-500 leading-tight">
                        {moment ? formatSendTime(moment) : '—'}
                    </span>
                </span>
                <span
                    className={`shrink-0 rounded px-1 text-[11px] font-semibold ${test.finished ? 'bg-green-100 text-green-700' : 'bg-[#cfe0fb] text-[#2c5cc5]'}`}
                >
                    {test.finished ? test.secondaryScore ?? 0 : `${test.answeredCount}/${test.totalCount}`}
                </span>
            </Link>
            {tooltip}
            {onRemove && (
                <button onClick={onRemove} className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-black/50 text-white items-center justify-center hidden group-hover:flex z-10">
                    <X size={10} />
                </button>
            )}
        </div>
    );
}

function ActivityColumn({ title, grade, editable, boxes, extra, orderByTime, showCount, isLast, onGrade, onRemoveTask }: {
    title: string;
    grade: string | null;
    editable: boolean;
    boxes: ActivityBox[];
    extra?: ActivityBox[];
    orderByTime?: boolean;
    showCount?: boolean;
    isLast?: boolean;
    onGrade: (next: string) => void;
    onRemoveTask?: (lessonTaskId: number) => void;
}) {
    const main = orderByTime ? { solved: byTime(boxes), unsolved: [] as BoxGroup[] } : splitHomework(boxes);
    const extraSplit = extra && extra.length > 0 ? splitHomework(extra) : null;
    const extraGroups = extraSplit ? [...extraSplit.solved, ...extraSplit.unsolved] : [];

    const removeHandler = (g: BoxGroup) => {
        const lessonTaskId = g.boxes.find((b) => b.lessonTaskId)?.lessonTaskId;
        if (!editable || !lessonTaskId || g.carried || !onRemoveTask) return undefined;
        return () => onRemoveTask(lessonTaskId);
    };

    return (
        <div className="flex-1 min-w-0 flex flex-col gap-1.5">
            <div className="flex items-center justify-center gap-1.5 pb-1 border-b border-gray-200">
                <GradeBadge
                    label={title}
                    value={grade}
                    editable={editable}
                    count={showCount ? (
                        <SolvedCount
                            solved={main.solved.length}
                            total={main.solved.length + main.unsolved.length}
                            tone={countTone(main.solved.length, main.solved.length + main.unsolved.length, isLast)}
                        />
                    ) : undefined}
                    onChange={onGrade}
                />
            </div>
            {main.solved.length === 0 && main.unsolved.length === 0 && extraGroups.length === 0 ? (
                <div className="text-gray-300 text-[11px] italic text-center py-1">пусто</div>
            ) : (
                <>
                    {main.solved.map((g) => (
                        <TaskGroupBox
                            key={`s-${g.key}`}
                            group={g}
                            showTime
                            compact
                            onRemove={removeHandler(g)}
                        />
                    ))}
                    {main.unsolved.map((g, i) => (
                        <TaskGroupBox
                            key={`u-${g.key}`}
                            group={g}
                            showTime
                            compact
                            className={i === 0 && main.solved.length > 0 ? 'mt-[3px]' : undefined}
                            onRemove={removeHandler(g)}
                        />
                    ))}
                    {extraGroups.length > 0 && (
                        <>
                            <div className="border-t border-gray-200 my-0.5" />
                            {extraGroups.map((g) => (
                                <TaskGroupBox key={`e-${g.key}`} group={g} showTime compact />
                            ))}
                        </>
                    )}
                </>
            )}
        </div>
    );
}

function LessonColumn({ lesson, isTeacher, isLast, onReload }: {
    lesson: Lesson;
    isTeacher: boolean;
    isLast: boolean;
    onReload: () => void;
}) {
    const running = !!lesson.started_at && !lesson.ended_at;

    const patch = async (body: Parameters<typeof updateLesson>[1]) => {
        await updateLesson(lesson.id, body);
        onReload();
    };

    return (
        <div className="shrink-0 w-[218px] flex flex-col rounded-lg border border-gray-200">
            <div className="flex items-center gap-1 px-1.5 py-1 border-b border-gray-200">
                {isTeacher && (
                    <button
                        onClick={async () => {
                            if (running) await finishLesson(lesson.id); else await startLesson(lesson.id);
                            onReload();
                        }}
                        title={running ? 'Завершить урок' : 'Начать урок'}
                        className={`shrink-0 p-1 rounded ${running ? 'text-red-600 hover:bg-red-50' : 'text-green-600 hover:bg-green-50'}`}
                    >
                        {running ? <Pause size={14} /> : <Play size={14} />}
                    </button>
                )}
                <div className="flex-1 min-w-0">
                    <InlineText
                        value={lesson.title}
                        placeholder="Без названия"
                        editable={isTeacher}
                        className="text-sm font-semibold text-center truncate"
                        onChange={(title) => patch({ title })}
                    />
                </div>
                {isTeacher && (
                    <button
                        onClick={async () => { if (confirm(`Удалить «${lesson.title}»?`)) { await deleteLesson(lesson.id); onReload(); } }}
                        title="Удалить урок"
                        className="shrink-0 p-1 rounded text-red-500 hover:bg-red-50"
                    >
                        <Trash2 size={13} />
                    </button>
                )}
            </div>

            <div className="px-2 py-1 border-b border-gray-200 text-center text-xs text-gray-600">
                <LessonDateField
                    value={lesson.lesson_date}
                    editable={isTeacher}
                    onChange={(lesson_date) => patch({ lesson_date })}
                />
            </div>

            <div className="px-2 py-1 border-b border-gray-200 text-xs text-gray-600 h-[58px] overflow-hidden">
                <InlineText
                    value={lesson.description}
                    placeholder="Описание урока…"
                    editable={isTeacher}
                    multiline
                    clamp
                    className="text-xs"
                    onChange={(description) => patch({ description })}
                />
            </div>

            <div
                className="flex gap-1.5 p-1.5 min-h-0 max-h-[46vh] overflow-y-auto"
                style={{ scrollbarGutter: 'stable' }}
            >
                <ActivityColumn
                    title="дз"
                    grade={lesson.grade}
                    editable={isTeacher}
                    boxes={lesson.homework}
                    extra={lesson.homeworkExtra}
                    showCount
                    isLast={isLast}
                    onGrade={(grade) => patch({ grade })}
                    onRemoveTask={async (id) => { await deleteLessonTask(id); onReload(); }}
                />
                <div className="w-px bg-gray-200" />
                <ActivityColumn
                    title="урок"
                    grade={lesson.grade_lesson}
                    editable={isTeacher}
                    boxes={lesson.lesson}
                    orderByTime
                    onGrade={(grade_lesson) => patch({ grade_lesson })}
                />
            </div>

            <div className="mt-auto px-1.5 py-1 border-t border-gray-200 flex flex-col gap-1">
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
    const createLessonButton = isTeacher && studentId != null ? (
        <button
            onClick={async () => {
                const maxPos = lessons.reduce((m, l) => Math.max(m, l.position), 0);
                await createLesson(studentId, `Урок ${maxPos + 1}`);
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
                <div className="flex gap-3 overflow-x-auto pb-2 max-h-[70vh]">
                    {lessons.map((l, i) => (
                        <LessonColumn
                            key={l.id}
                            lesson={l}
                            isTeacher={isTeacher}
                            isLast={i === lessons.length - 1}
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
    const [mockResults, setMockResults] = useState<MockResult[]>([]);
    const [allTests, setAllTests] = useState<{ id: number; title: string }[]>([]);
    const [modal, setModal] = useState<null | 'task' | 'test' | 'all'>(null);

    const reload = useCallback(async () => {
        if (studentId == null) return;
        const [ls, mr] = await Promise.all([fetchLessons(studentId), fetchMockResults(studentId)]);
        setLessons(ls);
        setMockResults(mr);
    }, [studentId]);

    useEffect(() => { reload(); }, [reload]);

    useEffect(() => {
        if (!isTeacher) return;
        fetchTestBoard().then(({ panels }) => {
            setAllTests(panels.flatMap((p) => p.tests.map((t) => ({ id: t.id, title: t.title }))));
        });
    }, [isTeacher]);

    const current = lessons[lessons.length - 1] ?? null;

    const sortTests = <T extends { test_id: number }>(arr: T[]) => [...arr].sort((a, b) => a.test_id - b.test_id);

    const preview = current
        ? splitHomework(collapseBoxes(current.homework))
        : { solved: [] as BoxGroup[], unsolved: [] as BoxGroup[] };
    const currentTests = current ? sortTests(current.tests.filter((t) => !t.carried)) : [];
    const carriedTests = current ? sortTests(current.tests.filter((t) => t.carried)) : [];
    const showProbniki = !!current && (currentTests.length > 0 || carriedTests.length > 0 || isTeacher);

    const createNew = async () => {
        if (studentId == null) return;
        await createLesson(studentId, `Урок ${(current?.position ?? 0) + 1}`);
        reload();
    };

    const patchCurrent = async (body: Parameters<typeof updateLesson>[1]) => {
        if (!current) return;
        await updateLesson(current.id, body);
        reload();
    };

    return (
        <div className="flex flex-col gap-[15px] w-[260px]">
            {/* Homework (ДЗ) */}
            <div className="bg-white shadow-md rounded-xl p-4">
                <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="min-w-0 flex-1">
                        {current ? (
                            <InlineText
                                value={current.title}
                                placeholder="Урок"
                                editable={isTeacher}
                                className="text-[15px] font-semibold truncate"
                                onChange={(title) => patchCurrent({ title })}
                            />
                        ) : (
                            <h2 className="text-[15px] font-semibold">ДЗ</h2>
                        )}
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
                                        onClick={async () => { if (confirm(`Удалить «${current.title}»?`)) { await deleteLesson(current.id); reload(); } }}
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
                        <div className="flex items-center justify-center gap-3 mb-2">
                            <GradeBadge
                                label="дз"
                                value={current.grade}
                                editable={isTeacher}
                                count={<SolvedCount solved={preview.solved.length} total={preview.solved.length + preview.unsolved.length} />}
                                onChange={(grade) => patchCurrent({ grade })}
                            />
                            <GradeBadge label="урок" value={current.grade_lesson} editable={isTeacher} onChange={(grade_lesson) => patchCurrent({ grade_lesson })} />
                        </div>
                        <div className="flex items-center justify-center gap-1 text-sm text-gray-500 font-medium mb-2">
                            <SolvedCount solved={preview.solved.length} total={preview.solved.length + preview.unsolved.length} />
                            <span>Задания</span>
                            {isTeacher && (
                                <button onClick={() => setModal('task')} title="Добавить задание" className="text-green-600 hover:text-green-700"><Plus size={15} /></button>
                            )}
                        </div>
                        {[preview.solved, preview.unsolved].map((groups, section) => (
                            groups.length > 0 && (
                                <div key={section} className={`grid grid-cols-2 gap-2 ${section === 1 && preview.solved.length > 0 ? 'mt-3' : ''}`}>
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

            {/* Mock results (Пробники) */}
            <div className="bg-white shadow-md rounded-xl p-4">
                <h2 className="text-lg font-semibold mb-3">Пробники</h2>
                {mockResults.length === 0 ? (
                    <div className="text-gray-400 text-sm italic text-center py-1">Пока нет результатов</div>
                ) : (
                    <div className="space-y-2 text-sm">
                        {mockResults.map((r) => (
                            <Link key={r.testId} href={`/exams/${r.testId}/results`} className="interactable-element flex items-center justify-between gap-2 bg-white rounded-lg px-2 py-1">
                                <span className="flex justify-center min-w-[30px] bg-green-400 text-white font-bold px-2 py-1 rounded-lg">
                                    {toSecondary(r.primaryScore)}
                                </span>
                                <span className="min-w-0 flex flex-col text-right">
                                    <span className="truncate">{r.title}</span>
                                    <span className="text-gray-400 text-xs truncate">{r.panelTitle}</span>
                                </span>
                            </Link>
                        ))}
                    </div>
                )}
            </div>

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
