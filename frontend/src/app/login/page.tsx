'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import { startProgressIntro } from '@/lib/utils/progressPulse';
import { LoginThrottled, startGuest } from '@/lib/utils/api';
import { GUEST_FLAG } from '@/components/auth/GuestBanner';

export default function LoginPage() {
    const router = useRouter();
    const login = useAuthStore((s) => s.login);
    const [loginValue, setLoginValue] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const [guestEnded, setGuestEnded] = useState(false);
    const [startingGuest, setStartingGuest] = useState(false);

    useEffect(() => {
        try {
            if (localStorage.getItem(GUEST_FLAG)) {
                localStorage.removeItem(GUEST_FLAG);
                setGuestEnded(true);
            }
        } catch {
            /* приватный режим */
        }
    }, []);

    const handleGuest = async () => {
        setError(null);
        setStartingGuest(true);
        const result = await startGuest();
        if (!result.ok) {
            setStartingGuest(false);
            setError(result.error);
            return;
        }
        try {
            localStorage.setItem(GUEST_FLAG, '1');
        } catch {
            /* приватный режим */
        }
        startProgressIntro();
        window.location.href = '/';
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        setSubmitting(true);
        try {
            const ok = await login(loginValue.trim(), password);
            if (ok) {
                if (useAuthStore.getState().user?.role === 'student') startProgressIntro();
                router.replace('/');
            } else {
                setError('Неверный логин или пароль');
            }
        } catch (err) {
            setError(err instanceof LoginThrottled ? err.message : 'Не удалось войти. Попробуйте позже.');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="flex items-center justify-center h-screen bg-gray-100">
            <form
                onSubmit={handleSubmit}
                className="bg-white rounded-2xl shadow-md p-8 w-[360px] flex flex-col gap-4"
            >
                <h1 className="text-xl font-bold text-center text-gray-800">Вход</h1>

                {guestEnded && (
                    <p className="text-sm text-gray-700 bg-gray-100 rounded-lg px-3 py-2">
                        Пробная сессия закончилась: после 10 минут без дела она удаляется. Можно начать новую.
                    </p>
                )}

                <label className="flex flex-col gap-1 text-sm text-gray-700">
                    Логин
                    <input
                        type="text"
                        value={loginValue}
                        onChange={(e) => setLoginValue(e.target.value)}
                        autoFocus
                        required
                        className="border-2 border-gray-200 rounded-lg px-3 py-2 outline-none focus:border-green-400"
                    />
                </label>

                <label className="flex flex-col gap-1 text-sm text-gray-700">
                    Пароль
                    <input
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        className="border-2 border-gray-200 rounded-lg px-3 py-2 outline-none focus:border-green-400"
                    />
                </label>

                {error && <p className="text-sm text-red-500">{error}</p>}

                <button
                    type="submit"
                    disabled={submitting}
                    className="bg-green-500 hover:bg-green-600 disabled:opacity-60 text-white font-semibold rounded-lg py-2 transition-colors"
                >
                    {submitting ? 'Вход...' : 'Войти'}
                </button>

                <div className="flex items-center gap-3 text-xs text-gray-500">
                    <span className="flex-1 h-px bg-gray-200" />
                    или
                    <span className="flex-1 h-px bg-gray-200" />
                </div>

                <button
                    type="button"
                    onClick={handleGuest}
                    disabled={startingGuest}
                    className="border-2 border-gray-200 hover:border-green-400 disabled:opacity-60 text-gray-800 font-semibold rounded-lg py-2 transition-colors"
                >
                    {startingGuest ? 'Готовим пробный аккаунт…' : 'Попробовать без регистрации'}
                </button>
                <p className="text-xs text-gray-500 text-center -mt-2">
                    Пробный ученик с готовым прогрессом. Всё сотрётся через 10 минут после ухода.
                </p>
            </form>
        </div>
    );
}
