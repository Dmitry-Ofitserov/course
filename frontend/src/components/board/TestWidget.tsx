'use client'

import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import TestTaskContent from '@/components/exams/TestTaskContent';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import { useViewStore, useViewedUserId } from '@/lib/stores/useViewStore';
import { secondaryForPrimary as toSecondary } from '@/lib/utils/progressCalculator';
import { useConversion } from '@/lib/stores/useConversion';
import { formatExamPoints, slotLabels } from '@/lib/utils/examSlots';
import {
    TestPanel,
    TestResultTask,
    TestResults,
    TestSolveData,
    fetchTestBoard,
    fetchTestResults,
    fetchTestSolve,
    reopenTest,
    saveTestAnswer,
    submitTest,
    saveTestSolutionCode,
    updateTestSolutionFiles,
    uploadTestSolutionFile,
} from '@/lib/utils/api';
import {
    AnswerFields,
    HoldToReveal,
    SolutionBody,
    WidgetEmpty,
    WidgetTabButtons,
    hasAnswer,
    solutionFileUrl,
    useSolutionDraft,
    type WidgetTab,
} from './WidgetParts';
import { WIDGET_NAV_BUTTON, WIDGET_SELECT, secretFiles, type WidgetProps } from './widgetTypes';
import { SpawnButton } from './ProblemWidget';
import { useAnswerCounts } from '@/lib/stores/useAnswerCounts';

const NAVY = '#16345b';
const TEAL = '#2bb3a0';


function formatAnswer(values: string[], count: number): string {
    const cells = (values || []).map((v) => String(v ?? ''));
    if (count <= 1) return cells[0] ?? '';
    const lines: string[] = [];
    for (let i = 0; i < cells.length; i += 2) {
        const line = cells.slice(i, i + 2).filter((v) => v !== '').join(' ');
        if (line !== '') lines.push(line);
    }
    return lines.join('\n');
}

function ResultsTable({ rows, labels, ownerLabel }: { rows: TestResultTask[]; labels: Record<number, string>; ownerLabel: string }) {
    const answerCounts = useAnswerCounts();
    return (
        <table className="border-collapse text-sm">
            <thead>
                <tr className="text-gray-700">
                    <th className="border border-gray-300 px-2 py-1 font-semibold w-[38px]">№</th>
                    <th className="border border-gray-300 px-2 py-1 font-semibold w-[52px]">Балл</th>
                    <th className="border border-gray-300 px-2 py-1 font-semibold w-[110px]">{ownerLabel}</th>
                    <th className="border border-gray-300 px-2 py-1 font-semibold w-[130px]">Правильный ответ</th>
                </tr>
            </thead>
            <tbody>
                {rows.map((row) => {
                    const count = answerCounts[row.examNumber ?? row.taskNumber] || 1;
                    return (
                        <tr key={row.taskNumber}>
                            <td className="border border-gray-300 px-2 py-1 text-center font-semibold" style={{ color: NAVY }}>{labels[row.taskNumber] ?? row.taskNumber}</td>
                            <td className="border border-gray-300 px-2 py-1 text-center">{formatExamPoints(row.points)}/{formatExamPoints(row.maxPoints)}</td>
                            <td className="border border-gray-300 px-2 py-1 text-center whitespace-pre-line">{formatAnswer(row.yourAnswer, count)}</td>
                            <td className="border border-gray-300 px-2 py-1 text-center whitespace-pre-line">{formatAnswer(row.correctAnswer, count)}</td>
                        </tr>
                    );
                })}
            </tbody>
        </table>
    );
}

export default function TestWidget({ state, onState, secret = false, onSpawn }: WidgetProps<'test'>) {
    useConversion();
    const answerCounts = useAnswerCounts();
    const isTeacher = useAuthStore((s) => s.user?.role === 'teacher');
    const hidden = secret && !isTeacher;
    const ownLogin = useAuthStore((s) => s.user?.login);
    const viewedLogin = useViewStore((s) => s.viewedLogin);
    const userId = useViewedUserId();

    const [panels, setPanels] = useState<TestPanel[]>([]);
    const [data, setData] = useState<TestSolveData | null>(null);
    const [tab, setTab] = useState<WidgetTab>('task');
    const [answer, setAnswer] = useState<string[]>([]);
    const [saving, setSaving] = useState(false);
    const [results, setResults] = useState<TestResults | null>(null);
    const [showResults, setShowResults] = useState(false);
    const [finishing, setFinishing] = useState(false);

    const testId = state.testId;

    useEffect(() => {
        fetchTestBoard(userId).then((board) => setPanels(board.panels));
    }, [userId]);

    useEffect(() => {
        if (testId == null) return;
        let cancelled = false;
        fetchTestSolve(testId, isTeacher ? userId : null).then((d) => {
            if (!cancelled) setData(d);
        });
        return () => { cancelled = true; };
    }, [testId, state.rev, userId, isTeacher]);

    const ready = data && data.id === testId ? data : null;
    const total = ready?.total ?? 0;
    const taskNumber = Math.min(Math.max(1, state.task), Math.max(1, total));
    const current = ready?.tasks.find((t) => t.taskNumber === taskNumber);
    const examNumber = current?.examNumber ?? taskNumber;
    const labels = slotLabels(ready?.tasks ?? []);
    const answersCount = answerCounts[examNumber] || 1;
    const submitted = !!ready?.submitted;
    const actingFor = isTeacher ? userId : null;
    const canActForStudent = isTeacher && actingFor != null;
    const locked = isTeacher ? !canActForStudent : submitted;
    const saved = (current?.answer ?? []).map((v) => String(v ?? ''));
    const savedKey = JSON.stringify(saved);
    const dirty = JSON.stringify(answer) !== savedKey;
    const answeredCount = ready?.tasks.filter((t) => hasAnswer(t.answer)).length ?? 0;

    useEffect(() => {
        setAnswer(saved);
    }, [testId, taskNumber, savedKey]); // eslint-disable-line react-hooks/exhaustive-deps

    const draft = useSolutionDraft({
        contextKey: `${testId}:${taskNumber}`,
        initialCode: current?.userSolutions?.code ?? '',
        initialCodeStamp: current?.userSolutions?.codeUpdatedAt ?? null,
        initialFiles: {
            analytical: current?.userSolutions?.analytical ?? [],
            spreadsheet: current?.userSolutions?.spreadsheet ?? [],
        },
        viewOnly: (isTeacher && !canActForStudent) || !current || testId == null,
        api: {
            saveCode: (code, base) => saveTestSolutionCode(testId!, taskNumber, code, actingFor, base),
            uploadFile: (kind, file) => uploadTestSolutionFile(testId!, taskNumber, kind, file, actingFor),
            setFiles: (kind, files) => updateTestSolutionFiles(testId!, taskNumber, kind, files, actingFor),
        },
    });

    const go = (n: number) => onState({ ...state, task: Math.min(total, Math.max(1, n)) });

    useEffect(() => {
        if (testId == null || !submitted) {
            setResults(null);
            return;
        }
        let cancelled = false;
        fetchTestResults(testId, isTeacher ? userId : null).then((r) => {
            if (!cancelled) setResults(r);
        });
        return () => { cancelled = true; };
    }, [testId, submitted, state.rev, userId, isTeacher]);

    useEffect(() => {
        setShowResults(false);
    }, [testId]);

    const finish = async () => {
        if (testId == null || submitted || finishing) return;
        if (isTeacher && !canActForStudent) return;
        const question = canActForStudent
            ? 'Завершить вариант за ученика? Ответы будут зафиксированы.'
            : 'Завершить вариант? После этого изменить ответы будет нельзя.';
        if (!window.confirm(question)) return;
        setFinishing(true);
        const ok = await submitTest(testId, actingFor);
        setFinishing(false);
        if (!ok) return;
        setShowResults(true);
        onState({ ...state, rev: (state.rev ?? 0) + 1 });
    };

    const reopen = async () => {
        if (testId == null || !canActForStudent || actingFor == null) return;
        if (!window.confirm('Открыть вариант заново? Ученик снова сможет изменять ответы.')) return;
        const ok = await reopenTest(testId, actingFor);
        if (!ok) return;
        setShowResults(false);
        onState({ ...state, rev: (state.rev ?? 0) + 1 });
    };

    const saveAnswer = async () => {
        if (locked || testId == null || !dirty || saving) return;
        setSaving(true);
        const value = answer;
        const ok = await saveTestAnswer(testId, taskNumber, value, actingFor);
        setSaving(false);
        if (!ok) return;
        setData((d) => d && { ...d, tasks: d.tasks.map((t) => (t.taskNumber === taskNumber ? { ...t, answer: value } : t)) });
        onState({ ...state, rev: (state.rev ?? 0) + 1 });
    };

    const renderResults = () => {
        if (!results) return <WidgetEmpty text="Загрузка результатов..." />;
        return (
            <div className="h-full overflow-auto [scrollbar-gutter:stable] p-4">
                <div className="flex flex-wrap items-end gap-x-8 gap-y-2 mb-4">
                    <div>
                        <div className="text-sm text-gray-500">Тестовый балл</div>
                        <div className="text-3xl font-semibold leading-tight" style={{ color: NAVY }}>
                            {toSecondary(results.primaryScore)}/100
                        </div>
                    </div>
                    <div className="text-sm text-gray-600">
                        Первичный балл: <b>{formatExamPoints(results.primaryScore)}</b>/{results.maxPrimary}
                    </div>
                    <div className="text-sm text-gray-600">
                        Дано ответов: <b>{results.answeredCount}</b>/{results.total}
                    </div>
                </div>
                <div className="flex flex-wrap gap-4 items-start">
                    <ResultsTable rows={results.tasks.filter((t) => (t.examNumber ?? t.taskNumber) <= 18)} labels={slotLabels(results.tasks)} ownerLabel={isTeacher ? 'Ответ ученика' : 'Ваш ответ'} />
                    <ResultsTable rows={results.tasks.filter((t) => (t.examNumber ?? t.taskNumber) > 18)} labels={slotLabels(results.tasks)} ownerLabel={isTeacher ? 'Ответ ученика' : 'Ваш ответ'} />
                </div>
            </div>
        );
    };

    const renderBody = () => {
        if (testId == null) return <WidgetEmpty text="Выберите вариант, чтобы открыть его задания" />;
        if (!ready) return <WidgetEmpty text="Загрузка..." />;
        if (showResults && submitted) return renderResults();
        if (!current) return <WidgetEmpty text="В варианте нет заданий" />;
        if (tab !== 'task') {
            return (
                <SolutionBody
                    tab={tab}
                    draft={draft}
                    viewOnly={isTeacher}
                    fileUrl={(filename) => solutionFileUrl(isTeacher ? viewedLogin : ownLogin, filename)}
                />
            );
        }
        return (
            <div className="h-full flex">
                <div className="flex-1 min-w-0 overflow-auto [scrollbar-gutter:stable] p-4">
                    {!hidden && <div className="font-bold text-lg mb-2" style={{ color: NAVY }}>Задание {labels[taskNumber] ?? taskNumber}</div>}
                    <TestTaskContent
                        key={`${testId}:${taskNumber}`}
                        taskNumber={examNumber}
                        conditionHtml={current.content?.text ?? ''}
                        files={hidden ? secretFiles(current.content?.files) : current.content?.files}
                        reveal={submitted || isTeacher}
                        correctSolutions={current.correctSolutions}
                        fontSize="1rem"
                    />
                </div>
                <aside className="w-60 shrink-0 border-l border-gray-200 overflow-auto p-3 flex flex-col gap-3">
                    <div className="flex-1" />
                    {(current.correctAnswer?.length ?? 0) > 0 && (isTeacher ? (
                        <HoldToReveal values={current.correctAnswer!} />
                    ) : (
                        <div className="flex flex-col gap-1.5">
                            <span className="text-sm font-medium">Правильный ответ</span>
                            <AnswerFields count={current.correctAnswer!.length} value={current.correctAnswer!.map(String)} disabled />
                        </div>
                    ))}
                    {submitted && !isTeacher && <span className="text-xs text-gray-500">Вариант завершён — ответы изменить нельзя.</span>}
                    {submitted && canActForStudent && <span className="text-xs text-gray-500">Вариант сдан. Изменения сохранятся в ответах ученика.</span>}
                    <div className="flex flex-col gap-1.5">
                        <span className="text-sm font-medium">{isTeacher ? 'Ответ ученика' : 'Ваш ответ'}</span>
                        <AnswerFields count={answersCount} value={answer} onChange={setAnswer} disabled={locked} />
                    </div>
                    {!locked && (
                        <button
                            onClick={saveAnswer}
                            disabled={!dirty || saving}
                            className="h-9 shrink-0 rounded-lg text-white text-sm font-medium disabled:opacity-50"
                            style={{ backgroundColor: TEAL }}
                        >
                            {saving ? 'Сохранение...' : !dirty && hasAnswer(saved) ? 'Ответ сохранён' : canActForStudent ? 'Сохранить за ученика' : 'Сохранить ответ'}
                        </button>
                    )}
                </aside>
            </div>
        );
    };

    return (
        <div className="h-full flex flex-col bg-white text-black">
            <div className="shrink-0 flex flex-wrap items-center gap-2 px-2 py-1.5 border-b border-gray-200">
                {!hidden && <select
                    className={WIDGET_SELECT}
                    value={testId ?? ''}
                    onChange={(e) => onState({ testId: e.target.value ? Number(e.target.value) : null, task: 1, rev: state.rev })}
                >
                    <option value="">Выберите вариант…</option>
                    {panels.map((panel) => (
                        <optgroup key={panel.id} label={panel.title}>
                            {panel.tests.map((t) => (
                                <option key={t.id} value={t.id}>{t.title}{t.is_hidden ? ' (скрыт)' : ''}</option>
                            ))}
                        </optgroup>
                    ))}
                </select>}
                {ready && !hidden && (
                    <span className="text-xs text-gray-500">
                        Дано ответов: {answeredCount}/{total}{submitted ? ' · завершён' : ''}
                    </span>
                )}
                {ready && !submitted && (!isTeacher || canActForStudent) && (
                    <button
                        onClick={finish}
                        disabled={finishing}
                        title="Отправить ответы и узнать результат"
                        className="h-7 px-3 shrink-0 rounded-md text-white text-sm font-medium disabled:opacity-50"
                        style={{ backgroundColor: TEAL }}
                    >
                        {finishing ? 'Отправляем...' : canActForStudent ? 'Завершить за ученика' : 'Завершить'}
                    </button>
                )}
                {ready && submitted && canActForStudent && (
                    <button
                        onClick={reopen}
                        title="Снять отметку о сдаче, чтобы ученик снова мог менять ответы"
                        className="h-7 px-3 shrink-0 rounded-md border border-gray-300 bg-white text-sm text-gray-700 hover:bg-gray-100"
                    >
                        Открыть заново
                    </button>
                )}
                {ready && submitted && (
                    <button
                        onClick={() => setShowResults((open) => !open)}
                        className="h-7 px-3 shrink-0 rounded-md border border-gray-300 bg-white text-sm text-gray-700 hover:bg-gray-100"
                    >
                        {showResults ? 'К заданиям' : 'Результат'}
                    </button>
                )}
                {ready && !showResults && (
                    <div className="ml-auto">
                        <WidgetTabButtons tab={tab} onTab={setTab} />
                    </div>
                )}
            </div>

            {ready && total > 0 && !showResults && !hidden && (
                <div className="shrink-0 flex items-start gap-1 px-2 py-1.5 border-b border-gray-200">
                    <button onClick={() => go(taskNumber - 1)} disabled={taskNumber <= 1} className={WIDGET_NAV_BUTTON}>
                        <ChevronLeft size={16} />
                    </button>
                    <div className="flex-1 min-w-0 flex flex-wrap gap-1">
                        {ready.tasks.map((t) => {
                            const active = t.taskNumber === taskNumber;
                            const done = hasAnswer(t.answer);
                            return (
                                <span key={t.taskNumber} className="relative flex group/nav">
                                <button
                                    onClick={() => go(t.taskNumber)}
                                    className="w-7 h-7 rounded-md border text-xs font-medium"
                                    style={active
                                        ? { backgroundColor: NAVY, borderColor: NAVY, color: '#fff' }
                                        : done
                                            ? { backgroundColor: '#d1fae5', borderColor: '#34d399', color: '#065f46' }
                                            : { backgroundColor: '#fff', borderColor: '#cbd5e1', color: '#334155' }}
                                >
                                    {labels[t.taskNumber] ?? t.taskNumber}
                                </button>
                                {isTeacher && onSpawn && <SpawnButton onClick={() => onSpawn({ ...state, task: t.taskNumber })} />}
                                </span>
                            );
                        })}
                    </div>
                    <button onClick={() => go(taskNumber + 1)} disabled={taskNumber >= total} className={WIDGET_NAV_BUTTON}>
                        <ChevronRight size={16} />
                    </button>
                </div>
            )}

            <div className="flex-1 min-h-0">{renderBody()}</div>
        </div>
    );
}
