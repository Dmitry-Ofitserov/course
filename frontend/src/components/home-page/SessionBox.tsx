'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, ChevronDown, ChevronUp, Link2, Link2Off, Pause, Pencil, Play, X } from 'lucide-react';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import { useViewStore } from '@/lib/stores/useViewStore';
import { usePresenceStore } from '@/lib/stores/usePresenceStore';
import { useStagingStore } from '@/lib/stores/useStagingStore';
import { describeRoute, isAppRoute } from '@/lib/utils/presence';
import StatusDot from '@/components/presence/StatusDot';
import { Student, fetchStudents, renameStudent, reorderStudents, toggleLesson } from '@/lib/utils/api';

function LessonMark({ active, linked }: { active: boolean; linked?: boolean }) {
    if (linked) {
        return (
            <span title="Совместный режим" className="shrink-0 text-purple-600">
                <Link2 size={14} />
            </span>
        );
    }
    return (
        <span
            title={active ? 'Урок идёт' : 'Урок не идёт'}
            className={`shrink-0 ${active ? 'text-green-600' : 'text-gray-300'}`}
        >
            {active ? <Play size={13} fill="currentColor" /> : <Pause size={13} fill="currentColor" />}
        </span>
    );
}

function TeacherBox() {
    const router = useRouter();
    const { students, viewedUserId, viewedLogin, setViewedStudent, setStudents } = useViewStore();
    const presence = usePresenceStore((s) => s.students);
    const followWith = usePresenceStore((s) => s.followWith);
    const startFollow = usePresenceStore((s) => s.startFollow);
    const stopFollow = usePresenceStore((s) => s.stopFollow);
    const [open, setOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const [editing, setEditing] = useState(false);
    const [draft, setDraft] = useState<Student[]>([]);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const rows = editing ? draft : students;

    const startEditing = () => {
        setDraft(students.map((student) => ({ ...student })));
        setError(null);
        setEditing(true);
    };

    const cancelEditing = () => {
        setEditing(false);
        setDraft([]);
        setError(null);
    };

    const renameInDraft = (id: number, login: string) =>
        setDraft((list) => list.map((student) => (student.id === id ? { ...student, login } : student)));

    const moveInDraft = (index: number, delta: number) => {
        const target = index + delta;
        if (target < 0 || target >= draft.length) return;
        const next = [...draft];
        [next[index], next[target]] = [next[target], next[index]];
        setDraft(next);
    };

    const saveEditing = async () => {
        if (saving) return;
        const trimmed = draft.map((student) => ({ ...student, login: student.login.trim() }));
        if (trimmed.some((student) => !student.login)) {
            setError('Имя не может быть пустым');
            return;
        }
        const names = trimmed.map((student) => student.login.toLowerCase());
        if (new Set(names).size !== names.length) {
            setError('Имена повторяются');
            return;
        }

        setSaving(true);
        setError(null);
        const before = new Map(students.map((student) => [student.id, student.login]));
        for (const student of trimmed) {
            if (before.get(student.id) === student.login) continue;
            const failure = await renameStudent(student.id, student.login);
            if (failure) {
                setSaving(false);
                setError(failure);
                setStudents(await fetchStudents());
                return;
            }
        }

        const orderChanged = trimmed.some((student, index) => students[index]?.id !== student.id);
        if (orderChanged) await reorderStudents(trimmed.map((student) => student.id));

        setStudents(trimmed);
        setSaving(false);
        setEditing(false);
        setDraft([]);
    };

    useEffect(() => {
        if (!editing) return;
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') cancelEditing();
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [editing]);

    const byId = new Map(presence.map((entry) => [entry.id, entry]));
    const current = viewedUserId != null ? byId.get(viewedUserId) : undefined;
    const where = describeRoute(current?.route);
    const running = !!current?.lessonActive;
    const linked = followWith != null;

    const toggle = async () => {
        if (viewedUserId == null || busy) return;
        setBusy(true);
        if (!running) useStagingStore.getState().forceLive();
        const result = await toggleLesson(viewedUserId);
        setBusy(false);
        if (typeof result === 'string') alert(result);
    };

    return (
        <div className="relative w-[258px] flex items-stretch gap-1">
            <button
                onClick={toggle}
                disabled={viewedUserId == null || busy}
                title={running ? `Завершить урок с ${viewedLogin}` : `Начать урок с ${viewedLogin}`}
                className={`w-8 shrink-0 flex items-center justify-center rounded-lg border-2 disabled:opacity-40 ${
                    running
                        ? 'border-green-400 bg-green-50 text-green-600 hover:bg-green-100'
                        : 'border-gray-200 text-gray-400 hover:bg-gray-50 hover:text-green-600'
                }`}
            >
                {running ? <Play size={14} fill="currentColor" /> : <Pause size={14} fill="currentColor" />}
            </button>

            <button
                onClick={() => isAppRoute(current?.route) && router.push(current.route)}
                disabled={!current?.route}
                title={current?.route ? `Перейти туда, где сейчас ${viewedLogin}` : 'Ученик не в сети'}
                className={`flex items-center gap-1.5 flex-1 min-w-0 px-2 py-1 rounded-lg border-2 disabled:hover:bg-transparent ${
                    linked
                        ? 'border-purple-400 bg-purple-50 text-purple-800 hover:bg-purple-100'
                        : 'border-gray-200 text-gray-700 hover:bg-gray-50'
                }`}
            >
                <StatusDot online={!!current?.online} focused={!!current?.focused} />
                <span className="min-w-0 flex-1 text-left leading-tight">
                    <span className="block truncate text-xs font-medium">
                        {viewedLogin || 'Выберите ученика'}
                    </span>
                    <span
                        className={`block truncate text-[10px] ${
                            linked ? 'text-purple-400' : 'text-gray-400'
                        }`}
                    >
                        {where || 'не в сети'}
                    </span>
                </span>
            </button>

            <button
                onClick={() => (linked ? stopFollow() : viewedUserId != null && startFollow(viewedUserId))}
                disabled={!current?.online}
                title={
                    linked
                        ? `Выйти из совместного режима с ${viewedLogin}`
                        : `Ходить по страницам вместе с ${viewedLogin}`
                }
                className={`w-8 shrink-0 flex items-center justify-center rounded-lg border-2 disabled:opacity-40 disabled:hover:bg-transparent ${
                    linked
                        ? 'border-purple-400 bg-purple-50 text-purple-600 hover:bg-purple-100'
                        : 'border-gray-200 text-gray-400 hover:bg-gray-50 hover:text-purple-600'
                }`}
            >
                {linked ? <Link2Off size={15} /> : <Link2 size={15} />}
            </button>

            <button
                onClick={() => setOpen((value) => !value)}
                title="Выбрать ученика"
                className="w-8 shrink-0 flex items-center justify-center rounded-lg border-2 border-gray-200 hover:bg-gray-50 text-gray-600"
            >
                <ChevronDown size={16} />
            </button>

            {open && (
                <>
                    <div
                        className="fixed inset-0 z-40"
                        onClick={() => {
                            setOpen(false);
                            cancelEditing();
                        }}
                    />
                    <div className="absolute top-full left-0 mt-1 w-80 max-h-96 overflow-auto bg-white border-2 border-gray-200 rounded-lg shadow-md z-50">
                        {rows.length === 0 && (
                            <div className="px-3 py-2 text-sm text-gray-400">Нет учеников</div>
                        )}
                        {rows.map((student, index) => {
                            const entry = byId.get(student.id);
                            return (
                                <div
                                    key={student.id}
                                    className={`flex items-center gap-2 px-2 py-2 text-sm ${
                                        student.id === viewedUserId && !editing ? 'bg-green-50' : ''
                                    }`}
                                >
                                    {editing ? (
                                        <>
                                            <input
                                                value={student.login}
                                                onChange={(event) =>
                                                    renameInDraft(student.id, event.target.value)
                                                }
                                                onKeyDown={(event) => {
                                                    if (event.key === 'Enter') saveEditing();
                                                    if (event.key === 'Escape') cancelEditing();
                                                }}
                                                className="min-w-0 flex-1 px-1.5 py-0.5 rounded border border-gray-200 focus:border-green-400 focus:outline-none"
                                            />
                                            <button
                                                onClick={() => moveInDraft(index, -1)}
                                                disabled={index === 0}
                                                title="Выше"
                                                className="shrink-0 p-0.5 rounded text-gray-500 hover:bg-gray-100 disabled:opacity-25"
                                            >
                                                <ChevronUp size={15} />
                                            </button>
                                            <button
                                                onClick={() => moveInDraft(index, 1)}
                                                disabled={index === rows.length - 1}
                                                title="Ниже"
                                                className="shrink-0 p-0.5 rounded text-gray-500 hover:bg-gray-100 disabled:opacity-25"
                                            >
                                                <ChevronDown size={15} />
                                            </button>
                                        </>
                                    ) : (
                                        <>
                                            <LessonMark
                                                active={!!entry?.lessonActive}
                                                linked={followWith === student.id}
                                            />
                                            <StatusDot
                                                online={!!entry?.online}
                                                focused={!!entry?.focused}
                                            />
                                            <button
                                                onClick={() => {
                                                    setViewedStudent(student.id, student.login);
                                                    setOpen(false);
                                                }}
                                                className={`truncate min-w-0 flex-1 text-left hover:underline ${
                                                    student.id === viewedUserId
                                                        ? 'text-green-700 font-medium'
                                                        : 'text-gray-700'
                                                }`}
                                            >
                                                {student.login}
                                            </button>
                                            {entry?.route && (
                                                <button
                                                    onClick={() => {
                                                        if (isAppRoute(entry.route)) router.push(entry.route);
                                                        setOpen(false);
                                                    }}
                                                    title="Перейти на страницу ученика"
                                                    className="shrink-0 text-xs font-mono text-green-700 hover:underline"
                                                >
                                                    {describeRoute(entry.route)}
                                                </button>
                                            )}
                                        </>
                                    )}
                                </div>
                            );
                        })}
                        {rows.length > 0 && (
                            <div className="flex items-center gap-2 px-2 py-1.5 border-t border-gray-200">
                                {editing ? (
                                    <>
                                        <button
                                            onClick={saveEditing}
                                            disabled={saving}
                                            className="flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-medium bg-green-100 text-green-700 hover:bg-green-200 disabled:opacity-50"
                                        >
                                            <Check size={13} />
                                            Сохранить
                                        </button>
                                        <button
                                            onClick={cancelEditing}
                                            disabled={saving}
                                            className="flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-medium text-gray-500 hover:bg-gray-100 disabled:opacity-50"
                                        >
                                            <X size={13} />
                                            Отмена
                                        </button>
                                        <span
                                            className={`text-[11px] leading-snug ${
                                                error ? 'text-red-500' : 'text-gray-400'
                                            }`}
                                        >
                                            {error ?? 'имя — это и логин ученика'}
                                        </span>
                                    </>
                                ) : (
                                    <button
                                        onClick={startEditing}
                                        className="flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-medium text-gray-500 hover:bg-gray-100"
                                    >
                                        <Pencil size={13} />
                                        Имена и порядок
                                    </button>
                                )}
                            </div>
                        )}
                    </div>
                </>
            )}
        </div>
    );
}

function StudentBox() {
    const teacher = usePresenceStore((s) => s.teacher);
    const lessonActive = usePresenceStore((s) => s.lessonActive);
    const followWith = usePresenceStore((s) => s.followWith);
    const where = lessonActive ? describeRoute(teacher?.route) : '';

    return (
        <div
            title={
                lessonActive
                    ? `Урок идёт${where ? `. Преподаватель: ${where}` : ''}`
                    : 'Урок не идёт'
            }
            className={`flex items-center gap-1.5 w-[150px] px-2 py-1 rounded-lg border-2 ${
                followWith != null
                    ? 'border-purple-400 bg-purple-50 text-purple-800'
                    : lessonActive
                      ? 'border-green-300 bg-green-50 text-green-800'
                      : 'border-gray-200 text-gray-500'
            }`}
        >
            <LessonMark active={lessonActive} linked={followWith != null} />
            <span className="min-w-0 flex-1 text-left leading-tight">
                <span className="block truncate text-xs font-medium">
                    {lessonActive ? 'Урок идёт' : 'Урок не идёт'}
                </span>
                <span className="block truncate text-[10px] opacity-60">
                    {where || (lessonActive ? 'преподаватель не в сети' : 'ждём преподавателя')}
                </span>
            </span>
        </div>
    );
}

export default function SessionBox() {
    const isTeacher = useAuthStore((s) => s.user?.role === 'teacher');
    return isTeacher ? <TeacherBox /> : <StudentBox />;
}
