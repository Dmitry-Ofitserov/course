'use client';

import { useState } from 'react';
import { LogOut, RotateCcw } from 'lucide-react';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import { leaveGuest, restartGuest } from '@/lib/utils/api';

export const GUEST_FLAG = 'guest-session';

export default function GuestBanner() {
    const isGuest = useAuthStore((s) => s.user?.role === 'guest');
    const [busy, setBusy] = useState(false);
    if (!isGuest) return null;

    const restart = async () => {
        if (!window.confirm('Начать заново? Всё, что вы решили в пробном аккаунте, сотрётся.')) return;
        setBusy(true);
        if (await restartGuest()) window.location.href = '/';
        else setBusy(false);
    };

    const leave = async () => {
        setBusy(true);
        await leaveGuest();
        try {
            localStorage.removeItem(GUEST_FLAG);
        } catch {
            /* приватный режим */
        }
        window.location.href = '/login';
    };

    const button = 'flex items-center justify-center w-10 h-9 rounded-lg text-amber-900 hover:bg-amber-200 disabled:opacity-50';

    return (
        <div
            data-e2e="guest-banner"
            title="Пробный аккаунт: ответы всегда засчитываются, эталонные решения заменены примерами. Через 10 минут после ухода всё сотрётся."
            className="flex flex-col items-center gap-0.5 rounded-xl bg-amber-100 border-2 border-amber-300 px-1 py-1.5"
        >
            <span className="text-[10px] font-bold uppercase tracking-wide text-amber-900">проба</span>
            <button onClick={restart} disabled={busy} aria-label="Начать заново" title="Начать заново" className={button}>
                <RotateCcw size={18} />
            </button>
            <button onClick={leave} disabled={busy} aria-label="Выйти из пробного аккаунта" title="Выйти" className={button}>
                <LogOut size={18} />
            </button>
        </div>
    );
}
