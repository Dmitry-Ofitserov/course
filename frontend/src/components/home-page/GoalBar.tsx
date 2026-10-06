'use client';

import { ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Trash2, X } from 'lucide-react';
import HoverCard from '@/components/HoverCard';
import { useConversion } from '@/lib/stores/useConversion';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import { useGoalStore } from '@/lib/stores/useGoalStore';
import { useProgressStore } from '@/lib/stores/useProgressStore';
import { useViewedUserId } from '@/lib/stores/useViewStore';
import { convertScore, primaryForSecondary } from '@/lib/utils/progressCalculator';
import { formatPoints, formatWeekRange, mondayOf } from '@/lib/utils/lessons';
import type { StudentGoal } from '@/lib/utils/api';

function formatDate(iso: string): string {
    const [y, m, d] = iso.slice(0, 10).split('-');
    return `${d}.${m}.${y}`;
}

function plural(value: number, one: string, few: string, many: string, fraction = few): string {
    if (!Number.isInteger(value)) return fraction;
    const tens = value % 100;
    const units = value % 10;
    if (tens >= 11 && tens <= 14) return many;
    if (units === 1) return one;
    if (units >= 2 && units <= 4) return few;
    return many;
}

function points(value: number, digits: number, one: string, few: string, many: string, fraction = few): string {
    const shown = formatPoints(value, digits);
    return `${shown} ${plural(Number(shown), one, few, many, fraction)}`;
}

function GoalEditor({ studentId, goal, prefill, anchor, onClose }: {
    studentId: number;
    goal: StudentGoal | null;
    prefill: number;
    anchor: { x: number; y: number };
    onClose: () => void;
}) {
    const save = useGoalStore((s) => s.save);
    const remove = useGoalStore((s) => s.remove);
    const box = useRef<HTMLDivElement>(null);
    const [target, setTarget] = useState(formatPoints(goal?.targetPrimary ?? prefill, 1));
    const [deadline, setDeadline] = useState(goal?.deadlineEnd ?? '');
    const [error, setError] = useState<string | null>(null);
    const parsed = parseFloat(target.replace(',', '.'));
    const valid = Number.isFinite(parsed) && !!deadline;

    useEffect(() => {
        const outside = (event: MouseEvent) => {
            if (!box.current?.contains(event.target as Node)) onClose();
        };
        const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
        document.addEventListener('mousedown', outside);
        document.addEventListener('keydown', escape);
        return () => {
            document.removeEventListener('mousedown', outside);
            document.removeEventListener('keydown', escape);
        };
    }, [onClose]);

    const submit = async () => {
        if (!valid) return;
        const failure = await save(studentId, parsed, deadline);
        if (failure) setError(failure);
        else onClose();
    };

    const width = 280;
    const left = Math.max(8, Math.min(anchor.x - width / 2, window.innerWidth - width - 8));

    return (
        <div
            ref={box}
            style={{ left, top: anchor.y, width }}
            className="fixed z-[110] rounded-lg bg-gray-900/95 p-2.5 shadow-xl ring-1 ring-black/10 text-gray-100"
            onKeyDown={(e) => { if (e.key === 'Enter') submit(); }}
        >
            <div className="flex items-center gap-2 text-[12px]">
                <input
                    autoFocus
                    value={target}
                    onChange={(e) => setTarget(e.target.value)}
                    inputMode="decimal"
                    className="w-14 rounded bg-gray-800 px-1.5 py-1 text-gray-100 outline-none ring-1 ring-gray-600 focus:ring-green-400"
                />
                <span className="text-gray-400">п. к</span>
                <input
                    type="date"
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    className="flex-1 min-w-0 rounded bg-gray-800 px-1.5 py-1 text-gray-100 outline-none ring-1 ring-gray-600 focus:ring-green-400 [color-scheme:dark]"
                />
            </div>
            <div className="mt-1 text-[11px] text-gray-400 tabular-nums">
                {Number.isFinite(parsed) && `≈ ${formatPoints(convertScore(parsed), 1)} в.`}
                {deadline && ` · неделя ${formatWeekRange(mondayOf(deadline))}`}
            </div>
            {error && <div className="mt-1 text-[11px] text-red-400">{error}</div>}
            <div className="mt-2 flex items-center gap-1.5">
                <button
                    onClick={submit}
                    disabled={!valid}
                    className="px-2.5 py-1 rounded bg-green-500 text-[12px] font-semibold text-white hover:bg-green-600 disabled:opacity-50"
                >
                    Сохранить
                </button>
                {goal && (
                    <button
                        onClick={async () => { await remove(studentId); onClose(); }}
                        title="Удалить цель"
                        className="p-1 rounded text-red-400 hover:bg-gray-800"
                    >
                        <Trash2 size={14} />
                    </button>
                )}
                <span className="flex-1" />
                <button onClick={onClose} title="Отмена" className="p-1 rounded text-gray-400 hover:bg-gray-800">
                    <X size={14} />
                </button>
            </div>
        </div>
    );
}

export default function GoalBar({ children }: { children: ReactNode }) {
    useConversion();
    const isTeacher = useAuthStore((s) => s.user?.role === 'teacher');
    const studentId = useViewedUserId();
    const goal = useGoalStore((s) => s.goal);
    const load = useGoalStore((s) => s.load);
    const primary = useProgressStore((s) => s.progressData?.primaryScore ?? 0);
    const bar = useRef<HTMLDivElement>(null);
    const notch = useRef<HTMLButtonElement>(null);
    const [hover, setHover] = useState<DOMRect | null>(null);
    const [editor, setEditor] = useState<{ x: number; y: number; prefill: number } | null>(null);
    const [underLabel, setUnderLabel] = useState(false);

    useEffect(() => { load(studentId); }, [studentId, load]);

    const canEdit = isTeacher && studentId != null;
    const position = goal ? Math.min(1, goal.targetSecondary / 100) : 0;

    useLayoutEffect(() => {
        const node = bar.current;
        if (!node || !goal) return;
        const check = () => {
            const label = node.querySelector('.progress-label-off')?.getBoundingClientRect();
            const rect = node.getBoundingClientRect();
            const x = rect.left + position * rect.width;
            setUnderLabel(!!label && x >= label.left - 4 && x <= label.right + 4);
        };
        check();
        const observer = new ResizeObserver(check);
        observer.observe(node);
        const label = node.querySelector('.progress-label-off');
        if (label) observer.observe(label);
        return () => observer.disconnect();
    }, [goal, position]);
    const remaining = goal ? goal.targetPrimary - primary : 0;

    const openEditor = (clientX: number) => {
        const rect = bar.current?.getBoundingClientRect();
        if (!rect) return;
        const fraction = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
        setHover(null);
        setEditor({ x: clientX, y: rect.bottom + 10, prefill: primaryForSecondary(fraction * 100) });
    };

    return (
        <div
            ref={bar}
            className={`relative ${canEdit && !goal ? 'cursor-pointer' : ''}`}
            onClick={canEdit && !goal ? (e) => openEditor(e.clientX) : undefined}
            title={canEdit && !goal ? 'Нажмите, чтобы поставить цель' : undefined}
        >
            {children}
            {goal && (
                <button
                    ref={notch}
                    type="button"
                    onMouseEnter={() => { if (!editor) setHover(notch.current?.getBoundingClientRect() ?? null); }}
                    onMouseLeave={() => setHover(null)}
                    onClick={canEdit ? (e) => { e.stopPropagation(); openEditor(e.clientX); } : undefined}
                    style={{ left: `${position * 100}%` }}
                    className={`absolute z-[2] top-1/2 -translate-x-1/2 -translate-y-1/2 h-[36px] w-3 flex justify-center ${canEdit ? 'cursor-pointer' : 'cursor-default'}`}
                >
                    {underLabel ? (
                        <span className="h-full flex flex-col justify-between">
                            {[0, 1].map((i) => (
                                <span
                                    key={i}
                                    className={`h-[9px] w-[3px] rounded-full ${remaining <= 0 ? 'bg-green-600' : 'bg-gray-800'}`}
                                    style={{ boxShadow: '0 0 0 1.5px white' }}
                                />
                            ))}
                        </span>
                    ) : (
                        <span
                            className={`h-full w-[3px] rounded-full ${remaining <= 0 ? 'bg-green-600' : 'bg-gray-800'}`}
                            style={{ boxShadow: '0 0 0 1.5px white' }}
                        />
                    )}
                </button>
            )}
            {goal && hover && !editor && typeof document !== 'undefined' && createPortal(
                <HoverCard anchorRect={hover}>
                    <div className="text-[12px] text-gray-100 tabular-nums whitespace-nowrap">
                        Цель: {points(goal.targetSecondary, 1, 'балл', 'балла', 'баллов')}
                        {' '}({points(goal.targetPrimary, 2, 'первичный балл', 'первичных балла', 'первичных баллов', 'первичного балла')})
                    </div>
                    <div className="text-[12px] text-gray-400 tabular-nums whitespace-nowrap">
                        до {formatDate(goal.deadlineEnd)}
                        {' '}({goal.weeksLeft > 0 ? `ещё ${goal.weeksLeft} ${plural(goal.weeksLeft, 'неделя', 'недели', 'недель')}` : 'срок прошёл'})
                    </div>
                </HoverCard>,
                document.body,
            )}
            {editor && studentId != null && typeof document !== 'undefined' && createPortal(
                <GoalEditor
                    studentId={studentId}
                    goal={goal}
                    prefill={editor.prefill}
                    anchor={editor}
                    onClose={() => setEditor(null)}
                />,
                document.body,
            )}
        </div>
    );
}
