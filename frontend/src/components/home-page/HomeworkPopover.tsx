'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Check, LayoutGrid, Play, Square } from 'lucide-react';
import { useProgressStore } from '@/lib/stores/useProgressStore';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import { useBoardSpawn } from '@/lib/stores/useBoardSpawn';
import type { Coords } from '@/lib/stores/useHomeworkStore';
import type { HomeworkItem, HomeworkLesson } from '@/lib/utils/api';
import { taskIdOf } from '@/lib/utils/tasks';
import { variationLetter } from '@/lib/utils/level';
import { confirmLeave } from '@/lib/utils/leaveGuard';

export function unsolvedHomework(tasks: HomeworkItem[]): HomeworkItem[] {
    return tasks.filter((task) => !task.next && !task.solved && !task.closed);
}

const byCoords = (a: Coords, b: Coords) =>
    a.task - b.task || a.variation - b.variation || a.level - b.level || a.problem - b.problem;

export default function HomeworkPopover({ tasks, lessons = [], children }: { tasks: HomeworkItem[]; lessons?: HomeworkLesson[]; children: ReactNode }) {
    const [open, setOpen] = useState(false);
    const root = useRef<HTMLDivElement>(null);
    const router = useRouter();
    const completionData = useProgressStore((s) => s.completionData);
    const isTeacher = useAuthStore((s) => s.user?.role === 'teacher');
    const boardSpawn = useBoardSpawn((s) => s.spawn);
    const spawn = isTeacher ? boardSpawn : null;

    useEffect(() => {
        if (!open) return;
        const close = (event: PointerEvent) => {
            if (!root.current?.contains(event.target as Node)) setOpen(false);
        };
        const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
        document.addEventListener('pointerdown', close);
        document.addEventListener('keydown', escape);
        return () => {
            document.removeEventListener('pointerdown', close);
            document.removeEventListener('keydown', escape);
        };
    }, [open]);

    const label = (item: Coords) => {
        const letter = variationLetter(completionData?.tasks?.[item.task]?.variations, item.variation) ?? item.variation;
        return `${taskIdOf(item.task)}.${letter}.${item.level}.${item.problem}`;
    };

    const openItem = (item: HomeworkItem) => {
        if (spawn) {
            spawn([item]);
            setOpen(false);
            return;
        }
        if (!confirmLeave()) return;
        setOpen(false);
        router.push(`/tasks/${item.task}/variations/${item.variation}/levels/${item.level}?problem=${item.problem}`);
    };

    const openLesson = (item: HomeworkLesson) => {
        if (!confirmLeave()) return;
        setOpen(false);
        router.push(`/tasks/${item.task}/variations/${item.variation}/levels/${item.level}?problem=1&lesson=${encodeURIComponent(item.key)}`);
    };

    const lessonSection = (title: string, items: HomeworkLesson[]) => items.length > 0 && (
        <div className="flex flex-col gap-1">
            <span className="text-[11px] text-gray-500">{title}</span>
            <div className="grid grid-cols-3 gap-1">
                {items.map((item) => (
                    <button
                        key={`lesson-${item.id}`}
                        data-e2e="homework-lesson"
                        onClick={() => openLesson(item)}
                        title={`Урок «${item.title}» — ${item.solved ? 'пройден' : item.carried ? 'не пройден, перенесён с прошлого урока' : 'не пройден'}`}
                        className={`h-7 px-1.5 flex items-center justify-between gap-1 rounded-md border text-xs tabular-nums hover:bg-gray-100 ${
                            item.solved ? 'border-green-300 text-green-800'
                                : item.carried ? 'border-red-400 text-gray-800' : 'border-gray-300 text-gray-800'
                        }`}
                    >
                        <span className="whitespace-nowrap">{label({ ...item, problem: 0 }).replace(/\.0$/, '')}</span>
                        {item.solved
                            ? <Play size={12} className="shrink-0 text-green-600 fill-current" />
                            : <Play size={12} className="shrink-0 text-gray-400" />}
                    </button>
                ))}
            </div>
        </div>
    );

    const due = tasks.filter((task) => !task.next).sort(byCoords);
    const upcoming = tasks.filter((task) => task.next).sort(byCoords);
    const unsolved = unsolvedHomework(tasks).sort(byCoords);

    const section = (title: string, items: HomeworkItem[]) => items.length > 0 && (
        <div className="flex flex-col gap-1">
            <span className="text-[11px] text-gray-500">{title}</span>
            <div className="grid grid-cols-3 gap-1">
                {items.map((item) => (
                    <button
                        key={item.id}
                        onClick={() => openItem(item)}
                        title={item.solved
                            ? 'Решена дома'
                            : item.closed ? 'Решена на уроке, а не дома'
                            : item.carried ? 'Не решена, перенесена с прошлого урока' : 'Не решена'}
                        className={`h-7 px-1.5 flex items-center justify-between gap-1 rounded-md border text-xs tabular-nums hover:bg-gray-100 ${
                            item.solved ? 'border-green-300 text-green-800'
                                : item.closed ? 'border-gray-300 text-gray-500'
                                : item.carried ? 'border-red-400 text-gray-800' : 'border-gray-300 text-gray-800'
                        }`}
                    >
                        <span className="whitespace-nowrap">{label(item)}</span>
                        {item.solved || item.closed
                            ? <Check size={13} className={item.solved ? 'text-green-600' : 'text-gray-400'} />
                            : <Square size={12} className="text-gray-400" />}
                    </button>
                ))}
            </div>
        </div>
    );

    return (
        <div ref={root} className="relative">
            <button
                onClick={() => setOpen((value) => !value)}
                title="Домашнее задание: открыть список задач"
                aria-expanded={open}
                className="block rounded-lg hover:ring-2 hover:ring-gray-300"
            >
                {children}
            </button>
            {open && (
                <div
                    data-e2e="homework-popover"
                    className="absolute right-0 top-full mt-2 z-50 w-[340px] max-h-[70vh] overflow-y-auto thin-scroll p-3 flex flex-col gap-3 rounded-xl bg-white shadow-xl ring-1 ring-black/10"
                >
                    {tasks.length + lessons.length === 0 && <span className="text-sm text-gray-400 text-center">Домашнего задания нет</span>}
                    {spawn && unsolved.length > 0 && (
                        <button
                            onClick={() => { spawn(unsolved); setOpen(false); }}
                            className="h-8 flex items-center justify-center gap-1.5 rounded-lg bg-gray-800 text-white text-sm hover:bg-gray-700"
                        >
                            <LayoutGrid size={14} /> Все нерешённые на доску ({unsolved.length})
                        </button>
                    )}
                    {section(spawn ? 'Задано к уроку — нажмите, чтобы открыть на доске' : 'Задано к уроку', due)}
                    {section('К следующему уроку', upcoming)}
                    {lessonSection('Интерактивные уроки', lessons.filter((item) => !item.next))}
                    {lessonSection('Уроки к следующему уроку', lessons.filter((item) => item.next))}
                </div>
            )}
        </div>
    );
}
