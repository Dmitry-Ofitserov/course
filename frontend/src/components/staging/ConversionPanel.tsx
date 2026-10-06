'use client';

import { useEffect, useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { fetchScoreConversion, saveScoreConversion } from '@/lib/utils/api';
import { useConversionStore } from '@/lib/stores/useConversionStore';
import { useStagingStore } from '@/lib/stores/useStagingStore';

const MAX_SECONDARY = 100;

function problemOf(values: number[]): string | null {
    for (let primary = 0; primary < values.length; primary++) {
        const value = values[primary];
        if (!Number.isInteger(value) || value < 0 || value > MAX_SECONDARY) return `${primary} п.: нужно целое число от 0 до ${MAX_SECONDARY}`;
        if (primary > 0 && value < values[primary - 1]) return `${primary} п.: тестовый балл не может быть меньше, чем за ${primary - 1} п.`;
    }
    return null;
}

export default function ConversionPanel() {
    const view = useStagingStore((s) => s.view);
    const [live, setLive] = useState<number[] | null>(null);
    const [draft, setDraft] = useState<number[]>([]);
    const [edited, setEdited] = useState<number[]>([]);
    const [error, setError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        let active = true;
        Promise.all([fetchScoreConversion('live'), fetchScoreConversion('draft')]).then(([liveData, draftData]) => {
            if (!active) return;
            if (!liveData || !draftData) {
                setError('Не удалось загрузить таблицу перевода');
                return;
            }
            setLive(liveData.values);
            setDraft(draftData.values);
            setEdited(draftData.values);
        });
        return () => { active = false; };
    }, []);

    const changed = useMemo(
        () => edited.flatMap((value, primary) => (value !== draft[primary] ? [primary] : [])),
        [edited, draft],
    );
    const invalid = problemOf(edited);

    const save = async () => {
        if (!changed.length || invalid) return;
        setSaving(true);
        const result = await saveScoreConversion(Object.fromEntries(changed.map((primary) => [primary, edited[primary]])));
        setSaving(false);
        if (!result.ok) {
            setError(result.error);
            return;
        }
        setError(null);
        setDraft(result.data.values);
        setEdited(result.data.values);
        if (view === 'draft') useConversionStore.getState().hydrate(result.data.values);
    };

    const row = (primary: number) => {
        const value = edited[primary];
        const pending = live != null && value !== live[primary];
        const unsaved = value !== draft[primary];
        return (
            <div
                key={primary}
                className={`flex items-center gap-3 px-3 h-9 rounded-lg border ${
                    unsaved ? 'border-green-400 bg-green-50' : pending ? 'border-amber-300 bg-amber-50' : 'border-gray-200 bg-white'
                }`}
            >
                <span className="w-14 text-right font-semibold text-gray-700 tabular-nums">{primary} п.</span>
                <span className="text-gray-400">→</span>
                <input
                    type="number"
                    min={0}
                    max={MAX_SECONDARY}
                    value={Number.isNaN(value) ? '' : value}
                    onChange={(event) => {
                        const next = event.target.value === '' ? NaN : Math.round(Number(event.target.value));
                        setError(null);
                        setEdited((prev) => prev.map((old, index) => (index === primary ? next : old)));
                    }}
                    className="w-16 border border-gray-300 rounded px-1 py-0.5 text-right tabular-nums"
                />
                <span className="text-sm text-gray-500">в.</span>
                {pending && (
                    <span className="ml-auto text-[11px] text-amber-700 whitespace-nowrap" title="Сейчас у учеников">
                        сейчас: {live[primary]}
                    </span>
                )}
            </div>
        );
    };

    const middle = Math.ceil(edited.length / 2);

    return (
        <div className="p-6 max-w-5xl mx-auto">
            <div className="flex items-center justify-between gap-4 mb-5">
                <div>
                    <h1 className="text-2xl font-bold text-gray-800">Перевод баллов</h1>
                    <p className="text-sm text-gray-500 mt-0.5">
                        Сколько тестовых баллов даёт каждый первичный — для прогресса, целей, уроков и пробников.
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
                        disabled={!changed.length || saving || Boolean(invalid)}
                        className="px-3 py-1.5 rounded-lg bg-green-600 hover:bg-green-700 text-white text-sm font-semibold disabled:opacity-50 flex items-center gap-1.5"
                    >
                        {saving && <Loader2 size={14} className="animate-spin" />}
                        Сохранить в черновик
                    </button>
                </div>
            </div>

            {(error || (changed.length > 0 && invalid)) && (
                <div className="mb-3 text-sm text-red-600">{error ?? invalid}</div>
            )}

            {live === null ? (
                !error && <div className="flex justify-center py-10 text-gray-400"><Loader2 size={20} className="animate-spin" /></div>
            ) : (
                <div className="grid grid-cols-2 gap-x-4">
                    <div className="flex flex-col gap-1.5">{edited.slice(0, middle).map((_, primary) => row(primary))}</div>
                    <div className="flex flex-col gap-1.5">{edited.slice(middle).map((_, index) => row(middle + index))}</div>
                </div>
            )}
        </div>
    );
}
