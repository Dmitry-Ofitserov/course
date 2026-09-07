'use client';
import { useState } from 'react';
import { createStudent } from '@/lib/utils/api';

export default function StudentRegistrationForm({ onCreated }: { onCreated?: () => void }) {
    const [login, setLogin] = useState('');
    const [password, setPassword] = useState('');
    const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
    const [submitting, setSubmitting] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setFeedback(null);
        setSubmitting(true);
        const res = await createStudent(login.trim(), password);
        setSubmitting(false);
        if (res.ok) {
            setFeedback({ ok: true, msg: `Ученик «${login.trim()}» создан` });
            setLogin('');
            setPassword('');
            onCreated?.();
        } else {
            setFeedback({ ok: false, msg: res.error || 'Не удалось создать ученика' });
        }
    };

    return (
        <section className="bg-white rounded-2xl shadow-md p-6">
            <h2 className="text-lg font-bold text-gray-800 mb-1">Регистрация ученика</h2>
            <p className="text-sm text-gray-500 mb-4">Создайте учётную запись для нового ученика.</p>
            <form onSubmit={handleSubmit} className="flex flex-col gap-3">
                <input
                    type="text"
                    placeholder="Логин ученика"
                    value={login}
                    onChange={(e) => setLogin(e.target.value)}
                    required
                    className="border-2 border-gray-200 rounded-lg px-3 py-2 outline-none focus:border-green-400"
                />
                <input
                    type="text"
                    placeholder="Пароль"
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
                    disabled={submitting}
                    className="bg-green-500 hover:bg-green-600 disabled:opacity-60 text-white font-semibold rounded-lg py-2 transition-colors"
                >
                    {submitting ? 'Создание...' : 'Создать ученика'}
                </button>
            </form>
        </section>
    );
}
