'use client';

import { useEffect, useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { fetchAnswerCounts, saveAnswerCounts } from '@/lib/utils/api';
import { useAnswerCountsStore } from '@/lib/stores/useAnswerCountsStore';
import { useStagingStore } from '@/lib/stores/useStagingStore';

const NUM_TASKS = 27;
const MAX_ROWS = 50;
const TASK_NUMBERS = Array.from({ length: NUM_TASKS }, (_, i) => i + 1);

function describe(answers: number | undefined): string {
    if (answers == null) return '—';
    return answers === 1 ? 'одно поле' : `таблица, ${Math.ceil(answers / 2)} стр.`;
}

export default function AnswerCountsPanel() {
    const view = useStagingStore((s) => s.view);
    const [live, setLive] = useState<Record<number, number> | null>(null);
    const [draft, setDraft] = useState<Record<number, number>>({});
    const [edited, setEdited] = useState<Record<number, number>>({});
    const [error, setError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        let active = true;
        Promise.all([fetchAnswerCounts('live'), fetchAnswerCounts('draft')]).then(([liveData, draftData]) => {
            if (!active) return;
            if (!liveData || !draftData) {
                setError('Не удалось загрузить настройки ответов');
                return;
            }
            setLive(liveData.counts);
            setDraft(draftData.counts);
            setEdited(draftData.counts);
        });
        return () => { active = false; };
    }, []);

    const changed = useMemo(
        () => TASK_NUMBERS.filter((n) => edited[n] !== draft[n]),
        [edited, draft],
    );

    const setAnswers = (n: number, answers: number) => {
        setError(null);
        setEdited((prev) => ({ ...prev, [n]: answers }));
    };

    const save = async () => {
        if (!changed.length) return;
        setSaving(true);
        const result = await saveAnswerCounts(Object.fromEntries(changed.map((n) => [n, edited[n]])));
        setSaving(false);
        if (!result.ok) {
            setError(result.error);
            return;
        }
        setDraft(result.data.counts);
        setEdited(result.data.counts);
        if (view === 'draft') useAnswerCountsStore.getState().hydrate(result.data.counts);
    };

    return (
        <div className="p-6 max-w-5xl mx-auto">
            <div className="flex items-center justify-between gap-4 mb-5">
                <div>
                    <h1 className="text-2xl font-bold text-gray-800">Поля для ответа</h1>
                    <p className="text-sm text-gray-500 mt-0.5">
                        Сколько полей ответа у каждого задания — в задачах курса, пробниках и на доске.
                        Изменения попадают в черновики и доходят до учеников после публикации.
                    </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                    <button
                        onClick={() => { setEdited(draft); setError(null); }}
                        disabled={!changed.length || saving}
                        className="px-3 py-1.5 rounded-lg bg-gray-200 hover:bg-gray-300 text-gray-800 text-sm font-semibold disabled:opacity-50"
                    >
                        Сбросить
                    </button>
                    <button
                        onClick={save}
                        disabled={!changed.length || saving}
                        className="px-3 py-1.5 rounded-lg bg-green-600 hover:bg-green-700 text-white text-sm font-semibold disabled:opacity-50 flex items-center gap-1.5"
                    >
                        {saving && <Loader2 size={14} className="animate-spin" />}
                        Сохранить в черновик
                    </button>
                </div>
            </div>

            {error && <div className="mb-3 text-sm text-red-600">{error}</div>}

            {live === null ? (
                !error && <div className="flex justify-center py-10 text-gray-400"><Loader2 size={20} className="animate-spin" /></div>
            ) : (
                <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">
                    {TASK_NUMBERS.map((n) => {
                        const value = edited[n] ?? 1;
                        const isTable = value > 1;
                        const pending = value !== live[n];
                        const unsaved = value !== draft[n];
                        return (
                            <div
                                key={n}
                                className={`flex items-center gap-2 px-3 h-10 rounded-lg border ${
                                    unsaved ? 'border-green-400 bg-green-50' : pending ? 'border-amber-300 bg-amber-50' : 'border-gray-200 bg-white'
                                }`}
                            >
                                <span className="w-6 text-right font-semibold text-gray-700 tabular-nums">{n}</span>
                                <select
                                    value={isTable ? 'table' : 'single'}
                                    onChange={(e) => setAnswers(n, e.target.value === 'table' ? (draft[n] > 1 ? draft[n] : 2) : 1)}
                                    className="border border-gray-300 rounded px-1 py-0.5 text-sm bg-white"
                                >
                                    <option value="single">одно поле</option>
                                    <option value="table">таблица</option>
                                </select>
                                {isTable && (
                                    <label className="flex items-center gap-1 text-sm text-gray-600">
                                        <input
                                            type="number"
                                            min={1}
                                            max={MAX_ROWS}
                                            value={value / 2}
                                            onChange={(e) => {
                                                const rows = Math.round(Number(e.target.value));
                                                if (rows >= 1 && rows <= MAX_ROWS) setAnswers(n, rows * 2);
                                            }}
                                            className="w-14 border border-gray-300 rounded px-1 py-0.5 text-right tabular-nums"
                                        />
                                        стр.
                                    </label>
                                )}
                                {pending && (
                                    <span className="ml-auto text-[11px] text-amber-700 whitespace-nowrap" title="Сейчас у учеников">
                                        сейчас: {describe(live[n])}
                                    </span>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
