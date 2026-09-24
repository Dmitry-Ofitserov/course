'use client';

import { MouseEvent, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { LogOut } from 'lucide-react';
import { useImpersonationStore } from '@/lib/stores/useImpersonationStore';

export default function ImpersonationExit() {
    const active = useImpersonationStore((s) => s.active);
    const targetLogin = useImpersonationStore((s) => s.targetLogin);
    const actorLogin = useImpersonationStore((s) => s.actorLogin);
    const busy = useImpersonationStore((s) => s.busy);
    const stop = useImpersonationStore((s) => s.stop);
    const loaded = useImpersonationStore((s) => s.loaded);
    const load = useImpersonationStore((s) => s.load);
    const [anchor, setAnchor] = useState<DOMRect | null>(null);

    useEffect(() => {
        if (!loaded) load();
    }, [loaded, load]);

    if (!active) return null;

    return (
        <>
            <button
                onClick={stop}
                disabled={busy}
                onMouseEnter={(event: MouseEvent<HTMLElement>) =>
                    setAnchor(event.currentTarget.getBoundingClientRect())
                }
                onMouseLeave={() => setAnchor(null)}
                className="flex flex-col items-center justify-center gap-0.5 w-12 py-1.5 rounded-xl border-2 border-purple-400 bg-purple-50 text-purple-700 hover:bg-purple-100 disabled:opacity-60"
            >
                <LogOut size={18} />
                <span className="text-[10px] font-semibold leading-none">Выйти</span>
            </button>
            {anchor &&
                createPortal(
                    <div
                        style={{ left: anchor.right + 8, top: anchor.top + anchor.height / 2 }}
                        className="fixed z-[70] -translate-y-1/2 px-3 py-2 rounded-lg bg-gray-900 text-white text-xs shadow-lg pointer-events-none max-w-[240px]"
                    >
                        <div className="font-semibold mb-0.5">Вы в аккаунте «{targetLogin}»</div>
                        <div className="text-gray-300">Нажмите, чтобы вернуться к {actorLogin}</div>
                    </div>,
                    document.body,
                )}
        </>
    );
}
