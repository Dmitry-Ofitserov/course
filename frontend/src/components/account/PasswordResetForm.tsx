'use client';
import { useEffect, useState } from 'react';
import { resetStudentPassword } from '@/lib/utils/api';
import { useViewStore } from '@/lib/stores/useViewStore';

export default function PasswordResetForm() {
    const students = useViewStore((s) => s.students);
    const [studentId, setStudentId] = useState<number | ''>('');
    const [password, setPassword] = useState('');
    const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        if (studentId === '' && students.length > 0) {
            setStudentId(students[0].id);
        }
    }, [students, studentId]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setFeedback(null);
        if (studentId === '') return;
        setSubmitting(true);
        const res = await resetStudentPassword(studentId, password);
        setSubmitting(false);
        if (res.ok) {
            setFeedback({ ok: true, msg: 'Пароль сброшен' });
            setPassword('');
        } else {
            setFeedback({ ok: false, msg: res.error || 'Не удалось сбросить пароль' });
        }
    };

    return (
        <section className="bg-white rounded-2xl shadow-md p-6">
            <h2 className="text-lg font-bold text-gray-800 mb-1">Сброс пароля ученика</h2>
            <p className="text-sm text-gray-500 mb-4">Выберите ученика и задайте новый пароль.</p>
            <form onSubmit={handleSubmit} className="flex flex-col gap-3">
                <select
                    value={studentId}
                    onChange={(e) => setStudentId(Number(e.target.value))}
                    required
                    className="border-2 border-gray-200 rounded-lg px-3 py-2 outline-none focus:border-green-400 bg-white"
                >
                    {students.length === 0 && <option value="">Нет учеников</option>}
                    {students.map((s) => (
                        <option key={s.id} value={s.id}>
                            {s.login}
                        </option>
                    ))}
                </select>
                <input
                    type="text"
                    placeholder="Новый пароль"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    className="border-2 border-gray-200 rounded-lg px-3 py-2 outline-none focus:border-green-400"
                />
                {feedback && (
                    <p className={`text-sm ${feedback.ok ? 'text-green-600' : 'text-red-500'}`}>
                        {feedback.msg}
                    </p>
                )}
                <button
                    type="submit"
                    disabled={submitting || students.length === 0}
                    className="bg-green-500 hover:bg-green-600 disabled:opacity-60 text-white font-semibold rounded-lg py-2 transition-colors"
                >
                    {submitting ? 'Сброс...' : 'Сбросить пароль'}
                </button>
            </form>
        </section>
    );
}
