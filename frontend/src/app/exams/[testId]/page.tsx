'use client'

import { use, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, ArrowUp, ArrowDown, Maximize2, Minus, X, HelpCircle, Pencil } from 'lucide-react';
import { TestSolveData, TestUserSolutions, fetchTestSolve, reopenTest, saveTestAnswer, submitTest } from '@/lib/utils/api';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import { useViewedUserId } from '@/lib/stores/useViewStore';
import TestTaskEditor from '@/components/exams/TestTaskEditor';
import TestSolutionPanel from '@/components/exams/TestSolutionPanel';
import TestTaskContent from '@/components/exams/TestTaskContent';
import { registerPendingWork } from '@/lib/utils/pendingWork';
import { useSyncStore } from '@/lib/stores/useSyncStore';
import { useAnswerCounts } from '@/lib/stores/useAnswerCounts';
import PanelSplitter, { CollapsedPanel } from '@/components/level-page/PanelSplitter';
import { slotLabels } from '@/lib/utils/examSlots';

const EMPTY_SOLUTIONS: TestUserSolutions = { code: '', analytical: [], spreadsheet: [] };

const NAVY = '#16345b';
const TEAL = '#2bb3a0';
const FONT_SCALES = [0.9, 1, 1.15];

function ConventionsInfo() {
    return (
        <div className="prose max-w-none leading-relaxed text-[15px]">
            <p>В заданиях используются следующие соглашения.</p>
            <p><b>1</b> Обозначения для логических связок (операций):</p>
            <p><b>a)</b> отрицание (инверсия, логическое НЕ) обозначается ¬ (например, ¬А);</p>
            <p><b>b)</b> конъюнкция (логическое умножение, логическое И) обозначается ∧ (например, А ∧ В) либо &amp; (например, А &amp; В);</p>
            <p><b>c)</b> дизъюнкция (логическое сложение, логическое ИЛИ) обозначается ∨ (например, А ∨ В) либо | (например, А | В);</p>
            <p><b>d)</b> следование (импликация) обозначается → (например, А → В);</p>
            <p><b>e)</b> тождество обозначается ≡ (например, А ≡ В); выражение А ≡ В истинно тогда и только тогда, когда значения А и В совпадают (либо они оба истинны, либо они оба ложны);</p>
            <p><b>f)</b> символ 1 используется для обозначения истины (истинного высказывания); символ 0 – для обозначения лжи (ложного высказывания).</p>
            <p><b>2</b> Два логических выражения, содержащие переменные, называются равносильными (эквивалентными), если значения этих выражений совпадают при любых значениях переменных. Так, выражения А → В и (¬А) ∨ В равносильны, а А ∨ В и А ∧ В неравносильны (значения выражений разные, например, при А = 1, В = 0).</p>
            <p><b>3</b> Приоритеты логических операций: инверсия (отрицание), конъюнкция (логическое умножение), дизъюнкция (логическое сложение), импликация (следование), тождество. Таким образом, ¬А ∧ В ∨ С ∧ D означает то же, что и ((¬А) ∧ В) ∨ (С ∧ D). Возможна запись А ∧ В ∧ С вместо (А ∧ В) ∧ С. То же относится и к дизъюнкции: возможна запись А ∨ В ∨ С вместо (А ∨ В) ∨ С.</p>
            <p><b>4</b> Обозначения Мбайт и Кбайт используются в традиционном для информатики смысле – как обозначения единиц измерения, соотношение которых с единицей «байт» выражается степенью двойки.</p>
            <button className="mt-4 px-4 py-2 rounded text-white font-medium not-prose" style={{ backgroundColor: TEAL }}>
                Скачать все файлы
            </button>
        </div>
    );
}

function AnswerTable({
    count,
    value,
    onChange,
    disabled = false,
}: {
    count: number;
    value: string[];
    onChange: (v: string[]) => void;
    disabled?: boolean;
}) {
    const setAt = (i: number, v: string) => {
        const next = [...value];
        next[i] = v;
        onChange(next);
    };
    const rows = Math.ceil(count / 2);

    return (
        <table className="border-collapse table-fixed">
            <tbody>
                <tr>
                    <td className="w-8 h-6 bg-[#e7edf9] text-center text-sm font-medium border border-gray-800" />
                    <td className="bg-[#e7edf9] text-center text-sm font-medium border border-gray-800" style={{ width: '140px' }}>
                        <div className="h-6 flex items-center justify-center">1</div>
                    </td>
                    <td className="bg-[#e7edf9] text-center text-sm font-medium border border-gray-800" style={{ width: '140px' }}>
                        <div className="h-6 flex items-center justify-center">2</div>
                    </td>
                </tr>
                {Array.from({ length: rows }).map((_, rowIndex) => (
                    <tr key={rowIndex}>
                        <td className="w-8 h-6 bg-[#e7edf9] text-center text-sm font-medium border border-gray-800">
                            <div className="h-6 flex items-center justify-center">{rowIndex + 1}</div>
                        </td>
                        <td className="p-0 border border-gray-800" style={{ width: '140px' }}>
                            <input
                                value={value[rowIndex * 2] ?? ''}
                                onChange={(e) => setAt(rowIndex * 2, e.target.value)}
                                readOnly={disabled}
                                className={`w-full h-6 text-center text-sm border-none focus:outline-none bg-transparent ${disabled ? 'text-gray-600' : ''}`}
                            />
                        </td>
                        {rowIndex * 2 + 1 < count ? (
                            <td className="p-0 border border-gray-800" style={{ width: '140px' }}>
                                <input
                                    value={value[rowIndex * 2 + 1] ?? ''}
                                    onChange={(e) => setAt(rowIndex * 2 + 1, e.target.value)}
                                    readOnly={disabled}
                                    className={`w-full h-6 text-center text-sm border-none focus:outline-none bg-transparent ${disabled ? 'text-gray-600' : ''}`}
                                />
                            </td>
                        ) : (
                            <td className="p-0 border border-gray-800 bg-gray-50" style={{ width: '140px' }}> </td>
                        )}
                    </tr>
                ))}
            </tbody>
        </table>
    );
}

export default function TestSolvePage({ params }: { params: Promise<{ testId: string }> }) {
    const answerCounts = useAnswerCounts();
    const { testId } = use(params);
    const id = parseInt(testId);
    const router = useRouter();
    const isTeacher = useAuthStore((s) => s.user?.role === 'teacher');
    const viewedUserId = useViewedUserId();
    const actingFor = isTeacher ? viewedUserId : null;
    const canActForStudent = isTeacher && actingFor != null;

    const [data, setData] = useState<TestSolveData | null>(null);
    const [loading, setLoading] = useState(true);
    const [current, setCurrent] = useState(1); // 0 = info ("i"), 1..total = tasks
    const [answers, setAnswers] = useState<Record<number, string[]>>({});
    const [solutions, setSolutions] = useState<Record<number, TestUserSolutions>>({});
    const [draft, setDraft] = useState<string[]>([]);
    const [scaleIdx, setScaleIdx] = useState(1);
    const [editing, setEditing] = useState(false);
    const [collapsedPanel, setCollapsedPanel] = useState<CollapsedPanel>(null);
    const listRef = useRef<HTMLDivElement>(null);

    const load = useCallback(async () => {
        const d = await fetchTestSolve(id, actingFor);
        setData(d);
        if (d) {
            const map: Record<number, string[]> = {};
            const smap: Record<number, TestUserSolutions> = {};
            d.tasks.forEach((t) => {
                map[t.taskNumber] = Array.isArray(t.answer) ? t.answer : [];
                smap[t.taskNumber] = t.userSolutions ?? EMPTY_SOLUTIONS;
            });
            setAnswers(map);
            setSolutions(smap);
        }
        setLoading(false);
    }, [id, actingFor]);

    const testPulse = useSyncStore((s) => s.test);
    useEffect(() => { load(); }, [load, testPulse]);

    useEffect(() => { setEditing(false); }, [current]);

    const draftRef = useRef<string[]>([]);
    draftRef.current = draft;
    const savedRef = useRef<string[]>([]);
    const shownTask = useRef(current);

    useEffect(() => {
        if (current < 1) return;
        const saved = answers[current] ?? [];
        const switched = shownTask.current !== current;
        shownTask.current = current;
        const dirty = JSON.stringify(draftRef.current) !== JSON.stringify(savedRef.current);
        savedRef.current = saved;
        if (switched || !dirty) setDraft(saved);
    }, [current, answers]);

    const total = data?.total ?? 0;
    const answeredCount = useMemo(
        () => Object.values(answers).filter((a) => a.some((x) => String(x ?? '').trim() !== '')).length,
        [answers]
    );

    const currentTask = data?.tasks.find((t) => t.taskNumber === current);
    const labels = useMemo(() => slotLabels(data?.tasks ?? []), [data]);
    const examNumber = currentTask?.examNumber ?? current;
    const label = labels[current] ?? String(current);
    const answersCount = current >= 1 ? (answerCounts[examNumber] || 1) : 0;
    const submitted = !!data?.submitted;
    const reveal = submitted || isTeacher;
    const locked = isTeacher ? !canActForStudent : submitted;

    const goto = useCallback((n: number) => {
        if (!total) return;
        setCurrent(Math.min(total, Math.max(0, n)));
    }, [total]);

    const handleSave = async () => {
        if (!data || current < 1 || locked) return;
        const ok = await saveTestAnswer(id, current, draft, actingFor);
        if (ok) setAnswers((prev) => ({ ...prev, [current]: draft }));
    };

    const saveRef = useRef(handleSave);
    saveRef.current = handleSave;

    useEffect(
        () =>
            registerPendingWork({
                flush: () => saveRef.current(),
            }),
        [],
    );

    const exit = () => router.push('/exams');
    const reopenExam = async () => {
        if (!canActForStudent || actingFor == null) return;
        if (!window.confirm('Открыть вариант заново? Ученик снова сможет изменять ответы.')) return;
        if (await reopenTest(id, actingFor)) load();
    };

    const finishExam = async () => {
        if (!submitted && (!isTeacher || canActForStudent)) await submitTest(id, actingFor);
        router.push(`/exams/${id}/results`);
    };

    if (loading) {
        return <div className="h-screen flex items-center justify-center text-gray-400">Загрузка...</div>;
    }
    if (!data) {
        return (
            <div className="h-screen flex flex-col items-center justify-center gap-4 text-gray-500">
                <div>Вариант не найден</div>
                <button onClick={exit} className="px-4 py-2 rounded bg-gray-200 hover:bg-gray-300">К списку</button>
            </div>
        );
    }

    const railBtn = "w-9 h-9 shrink-0 rounded flex items-center justify-center text-sm border transition-colors";
    const showSidePanel = current >= 1 && answersCount > 1 && !editing;
    const showBottomInput = current >= 1 && answersCount <= 1 && !editing;

    return (
        <div className="h-screen flex flex-col bg-white text-black overflow-hidden">
            {/* Header */}
            <div className="h-[52px] shrink-0 flex items-center justify-between px-5 text-white" style={{ backgroundColor: NAVY }}>
                <div className="flex items-center gap-10 font-semibold">
                    <span>КИМ № {data.kim}</span>
                    <span>БР № {data.br}</span>
                </div>
                <div className="flex items-center gap-5 text-sm">
                    {canActForStudent && submitted && (
                        <button onClick={reopenExam} className="hover:underline">Открыть заново</button>
                    )}
                    <button onClick={finishExam} className="hover:underline">
                        {canActForStudent && !submitted ? 'Завершить за ученика' : 'Завершить экзамен досрочно'}
                    </button>
                    <button className="w-6 h-6 rounded-full border border-white/60 flex items-center justify-center" title="Справка">
                        <HelpCircle size={14} />
                    </button>
                    <button className="opacity-80 hover:opacity-100"><Minus size={18} /></button>
                    <button onClick={exit} className="opacity-80 hover:opacity-100"><X size={18} /></button>
                </div>
            </div>

            {/* Body */}
            <div className="flex flex-1 min-h-0">
                {/* Left rail */}
                <div className="w-[110px] shrink-0 bg-gray-100 border-r border-gray-200 flex flex-col items-center py-3 gap-2">
                    <div className="text-[11px] text-gray-500 leading-tight text-center">Дано ответов</div>
                    <div className="text-2xl font-semibold">{answeredCount}/{total}</div>

                    <button
                        onClick={() => listRef.current?.scrollBy({ top: -160, behavior: 'smooth' })}
                        className={railBtn}
                        style={{ borderColor: NAVY, color: NAVY }}
                    >
                        <ArrowUp size={16} />
                    </button>
                    <button
                        onClick={() => setCurrent(0)}
                        className={`${railBtn} font-semibold`}
                        style={current === 0 ? { backgroundColor: NAVY, color: '#fff', borderColor: NAVY } : { borderColor: NAVY, color: NAVY }}
                        title={data.title}
                    >
                        i
                    </button>

                    <div ref={listRef} className="no-scrollbar flex-1 min-h-0 overflow-auto flex flex-col items-center gap-2">
                        {Array.from({ length: total }).map((_, i) => {
                            const n = i + 1;
                            const isActive = n === current;
                            const isAnswered = (answers[n] ?? []).some((x) => String(x ?? '').trim() !== '');
                            return (
                                <button
                                    key={n}
                                    onClick={() => goto(n)}
                                    className={railBtn}
                                    style={
                                        isActive
                                            ? { backgroundColor: NAVY, color: '#fff', borderColor: NAVY }
                                            : isAnswered
                                                ? { backgroundColor: '#d1fae5', borderColor: '#34d399', color: '#065f46' }
                                                : { backgroundColor: '#fff', borderColor: '#cbd5e1', color: '#334155' }
                                    }
                                >
                                    <span className={(labels[n] ?? '').length > 2 ? 'text-xs' : ''}>{labels[n] ?? n}</span>
                                </button>
                            );
                        })}
                    </div>

                    <button
                        onClick={() => listRef.current?.scrollBy({ top: 160, behavior: 'smooth' })}
                        className={`${railBtn} text-white`}
                        style={{ backgroundColor: NAVY, borderColor: NAVY }}
                    >
                        <ArrowDown size={16} />
                    </button>
                </div>

                {/* Main content */}
                <div className="flex-1 min-w-0 relative flex flex-col">
                    {editing && current >= 1 ? (
                        <TestTaskEditor
                            testId={id}
                            taskNumber={current}
                            examNumber={examNumber}
                            label={label}
                            onSaved={() => { setEditing(false); load(); }}
                            onCancel={() => setEditing(false)}
                        />
                    ) : (
                    <>
                    <div
                        onClick={collapsedPanel === 'top' ? () => setCollapsedPanel(null) : undefined}
                        title={collapsedPanel === 'top' ? 'Показать условие' : undefined}
                        className={current >= 1 && collapsedPanel === 'top'
                            ? 'shrink-0 h-[34px] mx-14 mt-3 flex items-center px-3 rounded-[10px] border border-gray-200 bg-gray-50 cursor-pointer font-bold text-sm'
                            : 'flex-1 min-h-0 overflow-auto'}
                        style={current >= 1 && collapsedPanel === 'top' ? { color: NAVY } : undefined}
                    >
                        {current >= 1 && collapsedPanel === 'top' ? `Задание ${label} — условие скрыто` : (
                        <div className="flex gap-3 px-14 py-6">
                            <div className="flex flex-col gap-2 shrink-0">
                                {FONT_SCALES.map((_, i) => (
                                    <button
                                        key={i}
                                        onClick={() => setScaleIdx(i)}
                                        className="w-8 h-8 rounded border flex items-center justify-center"
                                        style={scaleIdx === i ? { borderColor: NAVY, color: NAVY } : { borderColor: '#cbd5e1', color: '#94a3b8' }}
                                        title="Размер текста"
                                    >
                                        <Maximize2 size={12 + i * 3} />
                                    </button>
                                ))}
                            </div>

                            <div className="flex-1 min-w-0">
                                {current === 0 ? (
                                    <div className="prose max-w-none" style={{ fontSize: `${FONT_SCALES[scaleIdx]}rem` }}>
                                        <ConventionsInfo />
                                    </div>
                                ) : (
                                    <>
                                        <div className="flex items-center justify-between gap-2 mb-2">
                                            <div className="font-bold text-lg" style={{ color: NAVY }}>Задание {label}</div>
                                            {isTeacher && (
                                                <button
                                                    onClick={() => setEditing(true)}
                                                    className="px-3 py-1 rounded-lg text-white text-sm font-semibold flex items-center gap-1"
                                                    style={{ backgroundColor: NAVY }}
                                                >
                                                    <Pencil size={14} /> Редактировать
                                                </button>
                                            )}
                                        </div>
                                        <TestTaskContent
                                            key={current}
                                            taskNumber={examNumber}
                                            conditionHtml={currentTask?.content.text ?? ''}
                                            files={currentTask?.content.files}
                                            reveal={reveal}
                                            correctSolutions={currentTask?.correctSolutions}
                                            fontSize={`${FONT_SCALES[scaleIdx]}rem`}
                                        />
                                    </>
                                )}
                            </div>
                        </div>
                        )}
                    </div>

                    {current >= 1 && (
                        <div className="px-14">
                            <PanelSplitter collapsed={collapsedPanel} onChange={setCollapsedPanel} />
                        </div>
                    )}

                    {current >= 1 && (
                        <div
                            onClick={collapsedPanel === 'bottom' ? () => setCollapsedPanel(null) : undefined}
                            title={collapsedPanel === 'bottom' ? 'Показать решение' : undefined}
                            className={`min-h-0 px-14 pb-4 ${collapsedPanel === 'bottom' ? 'shrink-0 h-[50px] overflow-hidden cursor-pointer' : 'flex-1'}`}
                        >
                            <TestSolutionPanel
                                key={current}
                                testId={id}
                                taskNumber={current}
                                examNumber={examNumber}
                                solutions={solutions[current] ?? EMPTY_SOLUTIONS}
                                onChange={(s) => setSolutions((prev) => ({ ...prev, [current]: s }))}
                            />
                        </div>
                    )}
                    </>
                    )}

                    {/* Side navigation arrows */}
                    {!editing && (
                        <>
                            <button
                                onClick={() => goto(current - 1)}
                                disabled={current <= 0}
                                className="absolute left-3 top-1/2 -translate-y-1/2 w-12 h-12 rounded-full border border-gray-300 bg-white flex items-center justify-center text-gray-600 hover:bg-gray-50 disabled:opacity-30 disabled:cursor-default"
                            >
                                <ArrowLeft size={22} />
                            </button>
                            <button
                                onClick={() => goto(current + 1)}
                                disabled={current >= total}
                                className="absolute right-3 top-1/2 -translate-y-1/2 w-12 h-12 rounded-full border border-gray-300 bg-white flex items-center justify-center text-gray-600 hover:bg-gray-50 disabled:opacity-30 disabled:cursor-default"
                            >
                                <ArrowRight size={22} />
                            </button>
                        </>
                    )}

                    {/* Single-answer bottom input */}
                    {showBottomInput && (
                        <div className="shrink-0 border-t border-gray-200 px-6 py-4 flex justify-end">
                            <div className="flex">
                                <input
                                    value={draft[0] ?? ''}
                                    onChange={(e) => setDraft([e.target.value])}
                                    onKeyDown={(e) => { if (e.key === 'Enter') handleSave(); }}
                                    readOnly={locked}
                                    className={`w-[420px] border border-gray-300 px-3 py-2 focus:outline-none focus:border-gray-400 ${locked ? 'rounded-md bg-gray-100 text-gray-600' : 'rounded-l-md'}`}
                                />
                                {!locked && (
                                    <button onClick={handleSave} className="px-5 rounded-r-md text-white font-medium" style={{ backgroundColor: TEAL }}>
                                        Сохранить ответ
                                    </button>
                                )}
                            </div>
                        </div>
                    )}
                </div>

                {/* Multi-answer side panel */}
                {showSidePanel && (
                    <div className="w-[380px] shrink-0 p-3">
                        <div className="h-full border border-gray-300 rounded-lg flex flex-col overflow-hidden">
                            <div className="text-white text-xs font-medium text-center py-2 px-2" style={{ backgroundColor: NAVY }}>
                                {locked ? 'Ваш ответ' : 'Введите или скопируйте свой ответ в поля таблицы'}
                            </div>
                            <div className="p-4 flex justify-center">
                                <AnswerTable count={answersCount} value={draft} onChange={setDraft} disabled={locked} />
                            </div>
                            <div className="flex-1" />
                            {!locked && (
                                <div className="p-4 flex gap-3 justify-center">
                                    <button
                                        onClick={() => setDraft([])}
                                        className="px-5 py-2 rounded-md font-medium bg-white border"
                                        style={{ borderColor: TEAL, color: TEAL }}
                                    >
                                        Очистить
                                    </button>
                                    <button
                                        onClick={handleSave}
                                        className="px-5 py-2 rounded-md font-medium text-white"
                                        style={{ backgroundColor: TEAL }}
                                    >
                                        Сохранить ответ
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
