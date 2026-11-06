'use client';
import { useEffect, useState } from 'react';
import { UserCheck } from 'lucide-react';
import { Student, fetchDeactivatedStudents, setStudentDeactivated } from '@/lib/utils/api';
import { usePresenceStore } from '@/lib/stores/usePresenceStore';
import StatusDot from '@/components/presence/StatusDot';

export default function DeactivatedStudents({
    refreshKey = 0,
    onActivated,
}: {
    refreshKey?: number;
    onActivated?: () => void;
}) {
    const [students, setStudents] = useState<Student[]>([]);
    const [busy, setBusy] = useState<number | null>(null);
    const presence = usePresenceStore((s) => s.students);
    const refreshPresence = usePresenceStore((s) => s.refresh);

    useEffect(() => {
        let active = true;
        fetchDeactivatedStudents().then((list) => {
            if (active) setStudents(list);
        });
        return () => {
            active = false;
        };
    }, [refreshKey]);

    const activate = async (student: Student) => {
        setBusy(student.id);
        const ok = await setStudentDeactivated(student.id, false);
        setBusy(null);
        if (!ok) return;
        setStudents((list) => list.filter((item) => item.id !== student.id));
        refreshPresence();
        onActivated?.();
    };

    if (students.length === 0) return null;

    return (
        <section className="bg-white rounded-2xl shadow-md p-6">
            <h2 className="text-lg font-bold text-gray-800 mb-1">Деактивированные ученики</h2>
            <p className="text-xs text-gray-500 mb-3">
                Их не видно в рейтинге и другим ученикам, но войти они могут.
            </p>
            <ul className="flex flex-col">
                {students.map((student) => {
                    const entry = presence.find((item) => item.id === student.id);
                    return (
                        <li
                            key={student.id}
                            className="flex items-center gap-2 py-2 border-b border-gray-100 last:border-b-0 text-sm"
                        >
                            <StatusDot online={!!entry?.online} focused={!!entry?.focused} />
                            <span className="min-w-0 flex-1 truncate text-gray-700">{student.login}</span>
                            <button
                                onClick={() => activate(student)}
                                disabled={busy === student.id}
                                className="flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium bg-green-100 text-green-700 hover:bg-green-200 disabled:opacity-50"
                            >
                                <UserCheck size={14} />
                                Активировать
                            </button>
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}
