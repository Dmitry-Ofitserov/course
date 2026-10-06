'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { DeployStatus, fetchDeployStatus } from '@/lib/utils/api';

const POLL_MS = 5 * 60_000;

const TITLES: Record<string, string> = {
    failed: 'Обновление сайта не установлено',
    rolled_back: 'Обновление отменено, работает прежняя версия',
};

function whenText(at: string | null): string {
    if (!at) return '';
    const moment = new Date(at);
    if (Number.isNaN(moment.getTime())) return '';
    return moment.toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
}

export default function DeployAlert() {
    const [status, setStatus] = useState<DeployStatus | null>(null);
    const [anchor, setAnchor] = useState<DOMRect | null>(null);

    useEffect(() => {
        let active = true;
        const check = async () => {
            const next = await fetchDeployStatus();
            if (active) setStatus(next);
        };
        check();
        const poll = setInterval(check, POLL_MS);
        return () => {
            active = false;
            clearInterval(poll);
        };
    }, []);

    if (!status || status.state === 'ok') return null;

    return (
        <>
            <span
                data-e2e="deploy-alert"
                onMouseEnter={(event) => setAnchor(event.currentTarget.getBoundingClientRect())}
                onMouseLeave={() => setAnchor(null)}
                className="absolute -top-1.5 -right-1.5 z-[1] flex h-4 w-4 items-center justify-center rounded-full bg-red-600 text-[11px] font-bold leading-none text-white ring-2 ring-white cursor-default"
            >
                !
            </span>
            {anchor &&
                createPortal(
                    <div
                        style={{ top: anchor.bottom + 8, right: Math.max(8, window.innerWidth - anchor.right - 8) }}
                        className="fixed z-[100] w-[380px] rounded-lg bg-gray-900 px-3 py-2 text-xs text-white shadow-xl pointer-events-none"
                    >
                        <div className="font-semibold text-red-300">{TITLES[status.state]}</div>
                        <div className="mt-0.5 text-gray-400">
                            {[whenText(status.at), status.release && `версия ${status.release}`].filter(Boolean).join(' · ')}
                        </div>
                        {status.subject && <div className="mt-0.5 text-gray-300">«{status.subject}»</div>}
                        {status.step && (
                            <div className="mt-1.5">
                                <span className="text-gray-400">Шаг: </span>
                                {status.step}
                            </div>
                        )}
                        {status.message && <div className="mt-0.5 whitespace-pre-line">{status.message}</div>}
                        {status.tail && (
                            <pre className="mt-1.5 max-h-48 overflow-hidden whitespace-pre-wrap break-all rounded bg-black/40 px-2 py-1 font-mono text-[10px] leading-snug text-gray-300">
                                {status.tail}
                            </pre>
                        )}
                        {status.log && <div className="mt-1.5 text-gray-500">Полный журнал на сервере: {status.log}</div>}
                    </div>,
                    document.body,
                )}
        </>
    );
}
