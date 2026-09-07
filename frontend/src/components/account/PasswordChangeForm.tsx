'use client';
import { useState } from 'react';
import { changePassword } from '@/lib/utils/api';

export default function PasswordChangeForm() {
    const [current, setCurrent] = useState('');
    const [next, setNext] = useState('');
    const [repeat, setRepeat] = useState('');
    const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
    const [submitting, setSubmitting] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setFeedback(null);
        if (next !== repeat) {
            setFeedback({ ok: false, msg: 'Новые пароли не совпадают' });
            return;
        }
        setSubmitting(true);
        const res = await changePassword(current, next);
        setSubmitting(false);
        if (res.ok) {
            setFeedback({ ok: true, msg: 'Пароль обновлён' });
            setCurrent('');
            setNext('');
            setRepeat('');
        } else {
            setFeedback({ ok: false, msg: res.error || 'Не удалось обновить пароль' });
        }
    };

    return (
        <section className="bg-white rounded-2xl shadow-md p-6">
            <h2 className="text-lg font-bold text-gray-800 mb-4">Смена пароля</h2>
            <form onSubmit={handleSubmit} className="flex flex-col gap-3">
                <input
                    type="password"
                    placeholder="Текущий пароль"
                    value={current}
                    onChange={(e) => setCurrent(e.target.value)}
                    required
                    className="border-2 border-gray-200 rounded-lg px-3 py-2 outline-none focus:border-green-400"
                />
                <input
                    type="password"
                    placeholder="Новый пароль"
                    value={next}
                    onChange={(e) => setNext(e.target.value)}
                    required
                    className="border-2 border-gray-200 rounded-lg px-3 py-2 outline-none focus:border-green-400"
                />
                <input
                    type="password"
                    placeholder="Повторите новый пароль"
                    value={repeat}
                    onChange={(e) => setRepeat(e.target.value)}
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
                    {submitting ? 'Сохранение...' : 'Обновить пароль'}
                </button>
            </form>
        </section>
    );
}
