'use client'

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Maximize2, Pencil, ListChecks, Check, AlertCircle, Square, Plus, X, ClipboardList, Trash2 } from 'lucide-react';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import { useViewedUserId } from '@/lib/stores/useViewStore';
import { useProgressStore } from '@/lib/stores/useProgressStore';
import { CONVERSION_TABLE, TASKS_TYPES } from '@/lib/constants';
import {
    Lesson, LessonTask, MockResult,
    fetchLessons, fetchMockResults, fetchTestBoard,
    createLesson, deleteLesson, updateLesson,
    addLessonTask, deleteLessonTask, addLessonTest, deleteLessonTest,
} from '@/lib/utils/api';

const TEST_TOTAL = 27;

function toSecondary(primary: number): number {
    const entry = CONVERSION_TABLE.find(([p]) => p === primary);
    return entry ? entry[1] : 0;
}

function varLetter(variation: number): string {
    return variation >= 1 && variation <= 26 ? String.fromCharCode(96 + variation) : String(variation);
}

function taskTypeOf(n: number): string | null {
    const direct = TASKS_TYPES[String(n) as keyof typeof TASKS_TYPES];
    if (direct) return direct;
    for (const key of Object.keys(TASKS_TYPES)) {
        if (key.includes('-')) {
            const [a, b] = key.split('-').map(Number);
            if (n >= a && n <= b) return TASKS_TYPES[key as keyof typeof TASKS_TYPES];
        }
    }
    return null;
}

type Status = 'solved' | 'unsolved' | 'overdue';

function statusOf(t: LessonTask, completionData: any, previous: boolean): Status {
    const problems = completionData?.tasks?.[t.task]?.variations?.[t.variation]?.levels?.[`lvl${t.level}`]?.problems;
    const solved = Array.isArray(problems) && problems[t.problem - 1]?.solvedAttempt > 0;
    if (solved) return 'solved';
    return previous ? 'overdue' : 'unsolved';
}

function TaskPill({ t, status, onRemove }: {
    t: LessonTask;
    status: Status;
    onRemove?: () => void;
}) {
    const label = `${t.task}.${varLetter(t.variation)}.${t.level}.${t.problem}`;
    const href = `/tasks/${t.task}/variations/${t.variation}/levels/${t.level}?problem=${t.problem}`;
    const type = taskTypeOf(t.task);

    let icon;
    if (status === 'overdue') icon = <AlertCircle size={15} className="text-red-500" />;
    else if (status === 'solved') icon = <Check size={15} className="text-green-600" />;
    else icon = <Square size={15} className="text-gray-400" />;

    return (
        <div className="relative group">
            <Link
                href={href}
                className={`${type ? `type-${type}` : ''} interactable-element flex items-center justify-between gap-1 rounded-md px-2 py-1 text-[13px]`}
                style={{ backgroundColor: type ? 'var(--type-color-light)' : '#f3f4f6' }}
            >
                <span className="truncate">{label}</span>
                {icon}
            </Link>
            {onRemove && (
                <button onClick={onRemove} className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-black/50 text-white items-center justify-center hidden group-hover:flex z-10">
                    <X size={10} />
                </button>
            )}
        </div>
    );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
    return (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center" onClick={onClose}>
            <div className="bg-white rounded-xl p-5 w-[340px]" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center justify-between mb-4">
                    <h3 className="font-semibold">{title}</h3>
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
                        options={taskIds.map((id) => ({ value: id, label: tasks[id]?.title ? `${id} · ${tasks[id].title}` : id }))}
                    />
                </label>
                <label className="flex flex-col gap-1">
                    <span className="text-gray-500 text-xs">Вариация</span>
                    <Select
                        value={variation}
                        onChange={(v) => { setVariation(v); setLevel(''); setProblem(''); }}
                        placeholder="—"
                        disabled={!task}
                        options={variationIds.map((id) => ({ value: id, label: `${varLetter(parseInt(id))} (${id})` }))}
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

function lessonProgress(lesson: Lesson, completionData: any) {
    const total = lesson.tasks.length;
    const solved = lesson.tasks.filter((t) => statusOf(t, completionData, false) === 'solved').length;
    return { solved, total };
}

function LessonRow({ lesson, active, isTeacher, completionData, onSelect, onReload }: {
    lesson: Lesson;
    active: boolean;
    isTeacher: boolean;
    completionData: any;
    onSelect: () => void;
    onReload: () => void;
}) {
    const [editing, setEditing] = useState(false);
    const [title, setTitle] = useState(lesson.title);
    useEffect(() => setTitle(lesson.title), [lesson.title]);
    const { solved, total } = lessonProgress(lesson, completionData);

    return (
        <div className={`flex items-center gap-2 px-3 py-2 rounded-lg border ${active ? 'border-[#16345b] bg-blue-50' : 'border-gray-200 hover:bg-gray-50'}`}>
            {editing ? (
                <input
                    autoFocus
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
                    onBlur={async () => { setEditing(false); if (title.trim() && title !== lesson.title) { await updateLesson(lesson.id, { title: title.trim() }); onReload(); } else setTitle(lesson.title); }}
                    className="flex-1 min-w-0 border border-gray-300 rounded px-2 py-1 text-sm"
                />
            ) : (
                <button onClick={onSelect} className="flex-1 min-w-0 text-left text-sm font-medium truncate">{lesson.title}</button>
            )}

            {lesson.grade ? <span className="bg-green-400 text-white text-xs font-bold px-2 py-0.5 rounded">{lesson.grade}</span> : null}
            <span className="text-xs text-gray-400 shrink-0">{solved}/{total}</span>

            {isTeacher && (
                <div className="flex items-center gap-1 shrink-0">
                    <button onClick={() => setEditing(true)} className="text-gray-400 hover:text-gray-700"><Pencil size={13} /></button>
                    <button
                        onClick={async () => { if (confirm(`Удалить «${lesson.title}»?`)) { await deleteLesson(lesson.id); onReload(); } }}
                        className="text-red-500 hover:text-red-600"
                    ><Trash2 size={13} /></button>
                </div>
            )}
        </div>
    );
}

function AllLessonsModal({ lessons, currentId, isTeacher, completionData, studentId, onSelect, onClose, onReload }: {
    lessons: Lesson[];
    currentId: number | null;
    isTeacher: boolean;
    completionData: any;
    studentId: number | null;
    onSelect: (id: number) => void;
    onClose: () => void;
    onReload: () => void;
}) {
    const ordered = [...lessons].reverse();
    return (
        <Modal title="Все уроки" onClose={onClose}>
            {ordered.length === 0 ? (
                <div className="text-gray-400 text-sm italic text-center py-2">Уроков пока нет</div>
            ) : (
                <div className="flex flex-col gap-2 max-h-[50vh] overflow-auto">
                    {ordered.map((l) => (
                        <LessonRow
                            key={l.id}
                            lesson={l}
                            active={l.id === currentId}
                            isTeacher={isTeacher}
                            completionData={completionData}
                            onSelect={() => onSelect(l.id)}
                            onReload={onReload}
                        />
                    ))}
                </div>
            )}
            {isTeacher && studentId != null && (
                <button
                    onClick={async () => {
                        const maxPos = lessons.reduce((m, l) => Math.max(m, l.position), 0);
                        await createLesson(studentId, `Урок ${maxPos + 1}`);
                        onReload();
                    }}
                    className="mt-4 w-full px-3 py-2 rounded-lg bg-gray-100 hover:bg-gray-200 text-sm flex items-center justify-center gap-1"
                >
                    <Plus size={15} /> Создать урок
                </button>
            )}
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

export default function HomeSidePanels() {
    const isTeacher = useAuthStore((s) => s.user?.role === 'teacher');
    const studentId = useViewedUserId();
    const completionData = useProgressStore((s) => s.completionData);

    const [lessons, setLessons] = useState<Lesson[]>([]);
    const [mockResults, setMockResults] = useState<MockResult[]>([]);
    const [allTests, setAllTests] = useState<{ id: number; title: string }[]>([]);
    const [modal, setModal] = useState<null | 'task' | 'test' | 'all'>(null);
    const [selectedLessonId, setSelectedLessonId] = useState<number | null>(null);
    const [grade, setGrade] = useState('');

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

    const selected = selectedLessonId != null ? lessons.find((l) => l.id === selectedLessonId) : null;
    const current = selected ?? lessons[lessons.length - 1] ?? null;
    const currentIndex = current ? lessons.findIndex((l) => l.id === current.id) : -1;
    const previous = currentIndex > 0 ? lessons[currentIndex - 1] : null;

    useEffect(() => { setGrade(current?.grade ?? ''); }, [current?.id, current?.grade]);

    const taskCmp = (a: LessonTask, b: LessonTask) =>
        a.task - b.task || a.variation - b.variation || a.level - b.level || a.problem - b.problem;
    const sortTests = <T extends { test_id: number }>(arr: T[]) => [...arr].sort((a, b) => a.test_id - b.test_id);

    const combinedTasks: { t: LessonTask; previous: boolean }[] = [
        ...(current?.tasks ?? []).map((t) => ({ t, previous: false })),
        ...(previous?.tasks ?? []).map((t) => ({ t, previous: true })),
    ].sort((a, b) => taskCmp(a.t, b.t));
    const currentTests = current ? sortTests(current.tests) : [];

    const answeredByTest = new Map(mockResults.map((r) => [r.testId, r.answeredCount]));
    const currentTestIds = new Set((current?.tests ?? []).map((t) => t.test_id));
    const carriedTests = sortTests(
        (previous?.tests ?? []).filter(
            (lt) => !currentTestIds.has(lt.test_id) && (answeredByTest.get(lt.test_id) ?? 0) < TEST_TOTAL
        )
    );
    const showProbniki = !!current && (currentTests.length > 0 || carriedTests.length > 0 || isTeacher);

    const createNew = async () => {
        if (studentId == null) return;
        await createLesson(studentId, `Урок ${(current?.position ?? 0) + 1}`);
        reload();
    };

    return (
        <div className="flex flex-col gap-[15px] w-[260px]">
            {/* Homework (ДЗ) */}
            <div className="bg-white shadow-md rounded-xl p-4">
                <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                        <ClipboardList className="w-6 h-6 text-gray-700" />
                        <h2 className="text-lg font-semibold">ДЗ</h2>
                        {current?.grade ? (
                            <span className="ml-1 bg-green-400 text-white text-xs font-bold px-2 py-0.5 rounded">{current.grade}</span>
                        ) : null}
                    </div>
                    <div className="flex items-center gap-1">
                        <button onClick={() => setModal('all')} title="Все уроки" className="p-1.5 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-100">
                            <Maximize2 size={16} />
                        </button>
                        <Link href="/board" title="Интерактивная доска урока" className="p-1.5 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-100">
                            <Pencil size={16} />
                        </Link>
                    </div>
                </div>

                {!current ? (
                    <div className="text-gray-400 text-sm italic text-center py-2">
                        {isTeacher ? 'Урока ещё нет' : 'Урок ещё не назначен'}
                    </div>
                ) : (
                    <>
                        <div className="text-center text-sm font-semibold text-gray-700 mb-2">{current.title}</div>
                        <div className="flex items-center justify-center gap-1 text-sm text-gray-500 font-medium mb-2">
                            <span>Задания</span>
                            {isTeacher && (
                                <button onClick={() => setModal('task')} title="Добавить задание" className="text-green-600 hover:text-green-700"><Plus size={15} /></button>
                            )}
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            {combinedTasks.map(({ t, previous: prev }) => (
                                <TaskPill
                                    key={`${prev ? 'p' : 'c'}-${t.id}`}
                                    t={t}
                                    status={statusOf(t, completionData, prev)}
                                    onRemove={isTeacher && !prev ? async () => { await deleteLessonTask(t.id); reload(); } : undefined}
                                />
                            ))}
                        </div>

                        {showProbniki && (
                            <>
                                <div className="flex items-center justify-center gap-1 text-sm text-gray-500 font-medium mt-3 mb-2">
                                    <span>Пробники</span>
                                    {isTeacher && (
                                        <button onClick={() => setModal('test')} title="Добавить пробник" className="text-green-600 hover:text-green-700"><Plus size={15} /></button>
                                    )}
                                </div>
                                <div className="flex flex-col gap-2">
                                    {currentTests.map((lt) => {
                                        const answered = answeredByTest.get(lt.test_id) ?? 0;
                                        const done = answered >= TEST_TOTAL;
                                        return (
                                        <div key={`c-${lt.id}`} className="relative group">
                                            <Link href={`/exams/${lt.test_id}`} className="interactable-element flex items-center justify-between gap-2 bg-[#e7edf9] rounded-md px-2 py-1 text-[13px]">
                                                <span className="truncate">{lt.title}</span>
                                                <span className={`rounded px-1.5 text-xs font-semibold ${done ? 'bg-green-100 text-green-700' : 'bg-[#cfe0fb] text-[#2c5cc5]'}`}>
                                                    {answered}/{TEST_TOTAL}
                                                </span>
                                            </Link>
                                            {isTeacher && (
                                                <button onClick={async () => { await deleteLessonTest(lt.id); reload(); }} className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-black/50 text-white items-center justify-center hidden group-hover:flex z-10">
                                                    <X size={10} />
                                                </button>
                                            )}
                                        </div>
                                        );
                                    })}
                                    {carriedTests.map((lt) => {
                                        const answered = answeredByTest.get(lt.test_id) ?? 0;
                                        return (
                                        <Link key={`p-${lt.id}`} href={`/exams/${lt.test_id}`} className="interactable-element flex items-center justify-between gap-2 bg-[#ece9fb] rounded-md px-2 py-1 text-[13px]">
                                            <span className="truncate">{lt.title}</span>
                                            <span className="rounded px-1.5 text-xs font-semibold bg-red-100 text-red-600">
                                                {answered}/{TEST_TOTAL}
                                            </span>
                                        </Link>
                                        );
                                    })}
                                    {currentTests.length === 0 && carriedTests.length === 0 && (
                                        <div className="text-gray-400 text-xs italic text-center">Нет пробников</div>
                                    )}
                                </div>
                            </>
                        )}
                    </>
                )}

                {isTeacher && studentId != null && (
                    current ? (
                        <div className="mt-4 pt-3 border-t border-gray-200 flex items-center gap-2 text-sm">
                            <span className="text-gray-500 text-xs">Оценка:</span>
                            <input
                                value={grade}
                                onChange={(e) => setGrade(e.target.value)}
                                onBlur={async () => { await updateLesson(current.id, { grade }); reload(); }}
                                className="w-12 border border-gray-300 rounded px-1 py-1 text-center text-xs"
                            />
                            <button onClick={createNew} className="ml-auto px-2 py-1 rounded bg-gray-100 hover:bg-gray-200 text-xs flex items-center gap-1">
                                <Plus size={13} /> урок
                            </button>
                            <button
                                onClick={async () => { if (confirm(`Удалить «${current.title}»?`)) { await deleteLesson(current.id); reload(); } }}
                                className="p-1 rounded bg-red-50 hover:bg-red-100 text-red-600"
                            >
                                <Trash2 size={14} />
                            </button>
                        </div>
                    ) : (
                        <button onClick={createNew} className="mt-3 w-full px-3 py-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-sm flex items-center justify-center gap-1">
                            <Plus size={15} /> Создать урок
                        </button>
                    )
                )}
            </div>

            {/* Mock results (Пробники) */}
            <div className="bg-white shadow-md rounded-xl p-4">
                <div className="flex items-center gap-2 mb-3">
                    <ListChecks className="text-black w-6 h-6" />
                    <h2 className="text-lg font-semibold">Пробники</h2>
                </div>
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
                    currentId={current?.id ?? null}
                    isTeacher={isTeacher}
                    completionData={completionData}
                    studentId={studentId}
                    onSelect={(lid) => { setSelectedLessonId(lid); setModal(null); }}
                    onClose={() => setModal(null)}
                    onReload={reload}
                />
            )}
        </div>
    );
}
