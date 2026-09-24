'use client';

import { MouseEvent, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarClock } from 'lucide-react';
import Link from 'next/link';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import { fetchUpcomingPublish } from '@/lib/utils/api';
import { remaining } from '@/lib/utils/countdown';

const POLL_MS = 60_000;
const TICK_MS = 30_000;

function whenText(at: string): string {
    const moment = new Date(at);
    if (Number.isNaN(moment.getTime())) return '';
    const now = new Date();
    const time = moment.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
    if (moment.toDateString() === now.toDateString()) return `сегодня в ${time}`;
    const tomorrow = new Date(now);
    tomorrow.setDate(now.getDate() + 1);
    if (moment.toDateString() === tomorrow.toDateString()) return `завтра в ${time}`;
    const date = moment.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
    return `${date} в ${time}`;
}

export default function UpcomingPublishBadge() {
    const userId = useAuthStore((s) => s.user?.id);
    const isTeacher = useAuthStore((s) => s.user?.role === 'teacher');
    const [at, setAt] = useState<string | null>(null);
    const [now, setNow] = useState(() => Date.now());
    const [anchor, setAnchor] = useState<DOMRect | null>(null);

    useEffect(() => {
        if (userId == null) return;
        let active = true;
        const check = async () => {
            const next = await fetchUpcomingPublish();
            if (active) setAt(next);
        };
        check();
        const poll = setInterval(check, POLL_MS);
        const tick = setInterval(() => setNow(Date.now()), TICK_MS);
        return () => {
            active = false;
            clearInterval(poll);
            clearInterval(tick);
        };
    }, [userId]);

    if (!at) return null;

    const inner = (
        <>
            <CalendarClock size={16} />
            <span className="text-[10px] font-semibold leading-none whitespace-nowrap">
                {remaining(at, now)}
            </span>
        </>
    );
    const boxClass =
        'flex flex-col items-center justify-center gap-0.5 w-12 py-1.5 rounded-xl text-amber-600 hover:bg-amber-50';
    const hover = {
        onMouseEnter: (event: MouseEvent<HTMLElement>) =>
            setAnchor(event.currentTarget.getBoundingClientRect()),
        onMouseLeave: () => setAnchor(null),
    };

    return (
        <>
            {isTeacher ? (
                <Link href="/staging" {...hover} className={boxClass}>
                    {inner}
                </Link>
            ) : (
                <div {...hover} className={`${boxClass} cursor-default`}>
                    {inner}
                </div>
            )}
            {anchor &&
                createPortal(
                    <div
                        style={{ left: anchor.right + 8, top: anchor.top + anchor.height / 2 }}
                        className="fixed z-[70] -translate-y-1/2 px-3 py-2 rounded-lg bg-gray-900 text-white text-xs shadow-lg pointer-events-none max-w-[220px]"
                    >
                        <div className="font-semibold mb-0.5">
                            {isTeacher ? 'Запланирована публикация' : 'Скоро обновление материалов'}
                        </div>
                        <div className="text-gray-300">{whenText(at)}</div>
                        {isTeacher && (
                            <div className="text-gray-400 mt-1">Нажмите, чтобы открыть изменения</div>
                        )}
                    </div>,
                    document.body,
                )}
        </>
    );
}
