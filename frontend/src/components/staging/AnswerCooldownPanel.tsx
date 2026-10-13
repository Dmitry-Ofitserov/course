'use client';

import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { fetchAnswerCooldown, saveAnswerCooldown, type AnswerCooldown } from '@/lib/utils/api';
import { useAnswerCooldownStore } from '@/lib/stores/useAnswerCooldown';

const MAX_SECONDS = 3600;

const parse = (value: string): number | null => {
    const text = value.trim();
    return /^\d+$/.test(text) && Number(text) <= MAX_SECONDS ? Number(text) : null;
};

function SecondsField({
    label,
    hint,
    value,
    onChange,
}: {
    label: string;
    hint: string;
    value: string;
    onChange: (value: string) => void;
}) {
    const parsed = parse(value);
    return (
        <label className="flex flex-col gap-1">
            <span className="text-sm font-semibold text-gray-800">{label}</span>
            <span className="text-xs text-gray-500">{hint}</span>
            <span className="flex items-center gap-2 text-sm text-gray-700">
                <input
                    type="number"
                    min={0}
                    max={MAX_SECONDS}
                    value={value}
                    onChange={(event) => onChange(event.target.value)}
                    className={`w-24 border rounded-lg px-2 py-1.5 text-right tabular-nums ${parsed != null ? 'border-gray-300' : 'border-red-400'}`}
                />
                секунд
                {parsed === 0 && <span className="text-gray-500">— без паузы</span>}
                {parsed == null && <span className="text-red-600">целое число от 0 до {MAX_SECONDS}</span>}
            </span>
        </label>
    );
}

export default function AnswerCooldownPanel() {
    const [saved, setSaved] = useState<AnswerCooldown | null>(null);
    const [seconds, setSeconds] = useState('');
    const [lessonSeconds, setLessonSeconds] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [done, setDone] = useState(false);

    useEffect(() => {
        let active = true;
        fetchAnswerCooldown().then((value) => {
            if (!active) return;
            if (value == null) {
                setError('Не удалось загрузить настройку');
                return;
            }
            setSaved(value);
            setSeconds(String(value.seconds));
            setLessonSeconds(String(value.lessonSeconds));
        });
        return () => { active = false; };
    }, []);

    const parsed = { seconds: parse(seconds), lessonSeconds: parse(lessonSeconds) };
    const valid = parsed.seconds != null && parsed.lessonSeconds != null;
    const changed = valid && (parsed.seconds !== saved?.seconds || parsed.lessonSeconds !== saved?.lessonSeconds);

    const edit = (setter: (value: string) => void) => (value: string) => {
        setter(value);
        setError(null);
        setDone(false);
    };

    const save = async () => {
        if (!changed || parsed.seconds == null || parsed.lessonSeconds == null) return;
        setSaving(true);
        setDone(false);
        const result = await saveAnswerCooldown({ seconds: parsed.seconds, lessonSeconds: parsed.lessonSeconds });
        setSaving(false);
        if (!result.ok) {
            setError(result.error);
            return;
        }
        setSaved(result.data);
        setSeconds(String(result.data.seconds));
        setLessonSeconds(String(result.data.lessonSeconds));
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
                    className="mt-5 flex flex-col gap-4"
                >
                    <SecondsField
                        label="Обычно"
                        hint="Дома и в любое время вне урока"
                        value={seconds}
                        onChange={edit(setSeconds)}
                    />
                    <SecondsField
                        label="Во время урока"
                        hint="Пока у ученика идёт урок"
                        value={lessonSeconds}
                        onChange={edit(setLessonSeconds)}
                    />
                    <div className="flex items-center gap-3">
                        <button
                            type="submit"
                            disabled={!changed || saving}
                            className="px-3 py-1.5 rounded-lg bg-green-600 hover:bg-green-700 text-white text-sm font-semibold disabled:opacity-50 flex items-center gap-1.5"
                        >
                            {saving && <Loader2 size={14} className="animate-spin" />}
                            Сохранить
                        </button>
                        {done && <span className="text-sm text-green-700">Сохранено</span>}
                    </div>
                </form>
            )}
            {error && <div className="mt-3 text-sm text-red-600">{error}</div>}
        </div>
    );
}
