'use client';

import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { fetchAnswerCooldown, saveAnswerCooldown } from '@/lib/utils/api';
import { useAnswerCooldownStore } from '@/lib/stores/useAnswerCooldown';

const MAX_SECONDS = 3600;

export default function AnswerCooldownPanel() {
    const [saved, setSaved] = useState<number | null>(null);
    const [value, setValue] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [done, setDone] = useState(false);

    useEffect(() => {
        let active = true;
        fetchAnswerCooldown().then((seconds) => {
            if (!active) return;
            if (seconds == null) {
                setError('Не удалось загрузить настройку');
                return;
            }
            setSaved(seconds);
            setValue(String(seconds));
        });
        return () => { active = false; };
    }, []);

    const parsed = /^\d+$/.test(value.trim()) ? Number(value.trim()) : null;
    const valid = parsed != null && parsed <= MAX_SECONDS;
    const changed = valid && parsed !== saved;

    const save = async () => {
        if (!changed || parsed == null) return;
        setSaving(true);
        setDone(false);
        const result = await saveAnswerCooldown(parsed);
        setSaving(false);
        if (!result.ok) {
            setError(result.error);
            return;
        }
        setSaved(result.data);
        setValue(String(result.data));
        setDone(true);
        useAnswerCooldownStore.getState().set(result.data);
    };

    return (
        <div className="p-6 max-w-5xl mx-auto">
            <h1 className="text-2xl font-bold text-gray-800">Пауза между ответами</h1>
            <p className="text-sm text-gray-500 mt-0.5 max-w-3xl">
                Сколько ученик ждёт, прежде чем снова отправить ответ на ту же попытку. Это бывает, когда ответ
                неверный, а правильный ещё не открыт: на последней попытке задачи и на попытке уже решённой задачи,
                заданной на дом. Меняется сразу, без публикации.
            </p>

            {saved === null ? (
                !error && <div className="flex justify-center py-10 text-gray-400"><Loader2 size={20} className="animate-spin" /></div>
            ) : (
                <form
                    onSubmit={(event) => { event.preventDefault(); save(); }}
                    className="mt-5 flex items-center gap-3"
                >
                    <label className="flex items-center gap-2 text-sm text-gray-700">
                        <input
                            type="number"
                            min={0}
                            max={MAX_SECONDS}
                            value={value}
                            onChange={(event) => { setValue(event.target.value); setError(null); setDone(false); }}
                            className={`w-24 border rounded-lg px-2 py-1.5 text-right tabular-nums ${valid ? 'border-gray-300' : 'border-red-400'}`}
                        />
                        секунд
                    </label>
                    <button
                        type="submit"
                        disabled={!changed || saving}
                        className="px-3 py-1.5 rounded-lg bg-green-600 hover:bg-green-700 text-white text-sm font-semibold disabled:opacity-50 flex items-center gap-1.5"
                    >
                        {saving && <Loader2 size={14} className="animate-spin" />}
                        Сохранить
                    </button>
                    {done && <span className="text-sm text-green-700">Сохранено</span>}
                    {!valid && <span className="text-sm text-red-600">Целое число от 0 до {MAX_SECONDS}</span>}
                    {valid && parsed === 0 && <span className="text-sm text-gray-500">без паузы</span>}
                </form>
            )}
            {error && <div className="mt-3 text-sm text-red-600">{error}</div>}
        </div>
    );
}
