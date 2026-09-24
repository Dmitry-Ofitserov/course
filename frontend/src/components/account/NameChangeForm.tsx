'use client';
import { useEffect, useState } from 'react';
import { renameMe } from '@/lib/utils/api';
import { useAuthStore } from '@/lib/stores/useAuthStore';

export default function NameChangeForm() {
    const login = useAuthStore((s) => s.user?.login ?? '');
    const loadMe = useAuthStore((s) => s.loadMe);
    const [draft, setDraft] = useState(login);
    const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        setDraft(login);
    }, [login]);

    const revert = () => {
        setDraft(login);
        setFeedback(null);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const next = draft.trim();
        if (!next) {
            setFeedback({ ok: false, msg: 'Имя не может быть пустым' });
            return;
        }
        if (next === login) {
            setFeedback(null);
            return;
        }
        setSubmitting(true);
        const res = await renameMe(next);
        setSubmitting(false);
        if (res.ok) {
            await loadMe();
            setFeedback({ ok: true, msg: 'Логин обновлён' });
        } else {
            setFeedback({ ok: false, msg: res.error || 'Не удалось изменить имя' });
        }
    };

    return (
        <section className="bg-white rounded-2xl shadow-md p-6">
            <div className="flex items-center justify-between gap-3 mb-4">
                <h2 className="text-lg font-bold text-gray-800">Смена логина</h2>
                {feedback?.ok && (
                    <span className="shrink-0 text-sm text-green-600">{feedback.msg}</span>
                )}
            </div>
            <form onSubmit={handleSubmit} className="flex flex-col gap-3">
                <input
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                            e.preventDefault();
                            revert();
                        }
                    }}
                    maxLength={64}
                    required
                    className="border-2 border-gray-200 rounded-lg px-3 py-2 outline-none focus:border-green-400"
                />
                {feedback && !feedback.ok && (
                    <p className="text-sm text-red-500">{feedback.msg}</p>
                )}
                <div className="flex gap-2">
                    <button
                        type="submit"
                        disabled={submitting || draft.trim() === login}
                        className="flex-1 bg-green-500 hover:bg-green-600 disabled:opacity-60 text-white font-semibold rounded-lg py-2 transition-colors"
                    >
                        {submitting ? 'Сохранение...' : 'Сохранить имя'}
                    </button>
                    <button
                        type="button"
                        onClick={revert}
                        disabled={submitting || draft === login}
                        className="bg-gray-200 hover:bg-gray-300 disabled:opacity-40 text-gray-700 font-semibold rounded-lg px-4 transition-colors"
                    >
                        Отмена
                    </button>
                </div>
            </form>
        </section>
    );
}
