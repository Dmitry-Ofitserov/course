'use client';

import { useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, RefreshCw, Smartphone } from 'lucide-react';
import { fetchParentLink, resetParentLink } from '@/lib/utils/api';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import { useViewStore, useViewedUserId } from '@/lib/stores/useViewStore';
import { parentUrl } from '@/lib/utils/parent';

export default function ParentLinkPanel() {
    const isTeacher = useAuthStore((s) => s.user?.role === 'teacher');
    const viewedUserId = useViewedUserId();
    const viewedLogin = useViewStore((s) => s.viewedLogin);
    const studentId = isTeacher ? viewedUserId : null;
    const [token, setToken] = useState<string | null>(null);
    const [copied, setCopied] = useState(false);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        let active = true;
        setToken(null);
        if (isTeacher && studentId == null) return;
        fetchParentLink(studentId).then((value) => active && setToken(value));
        return () => { active = false; };
    }, [isTeacher, studentId]);

    const url = token ? parentUrl(token) : '';

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(url);
        } catch {
            window.prompt('Скопируйте ссылку', url);
            return;
        }
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
    };

    const reset = async () => {
        if (studentId == null) return;
        if (!window.confirm('Выдать новую ссылку? Старая сразу перестанет открываться — её нужно будет заменить у родителей.')) return;
        setBusy(true);
        const next = await resetParentLink(studentId);
        setBusy(false);
        if (next) setToken(next);
    };

    const button = 'shrink-0 flex items-center justify-center w-8 h-8 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-100 disabled:opacity-40';

    return (
        <section data-e2e="parent-link" className="bg-white rounded-2xl shadow-md p-6 flex flex-col gap-3">
            <h2 className="flex items-center gap-2 text-lg font-bold text-gray-800">
                <Smartphone size={18} className="text-gray-500" />
                Ссылка для родителей
            </h2>
            <p className="text-sm text-gray-500 leading-snug">
                {isTeacher
                    ? viewedLogin
                        ? `Уроки, задания, пробники и рейтинг ученика ${viewedLogin} — с телефона, без входа и только для просмотра.`
                        : 'Выберите ученика, чтобы получить его ссылку.'
                    : 'Отправьте её родителям: по ней видно уроки, задания, пробники и рейтинг — с телефона, без входа и только для просмотра.'}
            </p>
            {token && (
                <div className="flex items-center gap-1.5">
                    <input
                        readOnly
                        value={url}
                        onFocus={(event) => event.currentTarget.select()}
                        className="flex-1 min-w-0 h-8 rounded-lg border border-gray-200 bg-gray-50 px-2 text-sm text-gray-700 font-mono"
                    />
                    <button onClick={copy} title="Скопировать" className={button}>
                        {copied ? <Check size={15} className="text-green-600" /> : <Copy size={15} />}
                    </button>
                    <a href={url} target="_blank" rel="noreferrer" title="Открыть" className={button}>
                        <ExternalLink size={15} />
                    </a>
                    {isTeacher && (
                        <button onClick={reset} disabled={busy} title="Выдать новую ссылку (старая перестанет работать)" className={button}>
                            <RefreshCw size={15} className={busy ? 'animate-spin' : ''} />
                        </button>
                    )}
                </div>
            )}
        </section>
    );
}
