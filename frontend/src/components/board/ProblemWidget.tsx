'use client'

import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import ProblemContent from '@/components/level-page/ProblemContent';
import { useProgressStore } from '@/lib/stores/useProgressStore';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import { useViewStore, useViewedUserId } from '@/lib/stores/useViewStore';
import { requiredAnswerCells, taskAnswersCount, taskIdOf, taskTypeOf } from '@/lib/utils/tasks';
import {
    AttemptData,
    attemptLabels,
    firstUnsolvedPosition,
    getLevelMedal,
    medalTarget,
    variationLayerShown,
    variationLetter,
} from '@/lib/utils/level';
import ProblemTopics from '@/components/level-page/ProblemTopics';
import ProblemPanelHeader from '@/components/level-page/ProblemPanelHeader';
import AnswerTable from '@/components/level-page/AnswerTable';
import { problemClosed } from '@/lib/utils/topics';
import { useLevelLock } from '@/lib/stores/useLevelLock';
import { fetchProblemsBatch, resetProblemAttempt, saveCode, submitProblemAnswer, updateSolutionFiles, uploadSolutionFile } from '@/lib/utils/api';
import {
    AttemptArrow,
    HoldButton,
    SolutionBody,
    WidgetEmpty,
    WidgetTabButtons,
    hasAnswer,
    sameAnswers,
    solutionFileUrl,
    useHold,
    useSolutionDraft,
    type WidgetTab,
} from './WidgetParts';
import { Plus } from 'lucide-react';
import { SECRET_TYPE, WIDGET_SELECT, numericKeys, problemStart, type ProblemWidgetState, type WidgetProps } from './widgetTypes';
import { useAnswerCounts } from '@/lib/stores/useAnswerCounts';
import { useAnswerCooldown } from '@/lib/stores/useAnswerCooldown';
import { useHomeworkFlags, useHomeworkStore } from '@/lib/stores/useHomeworkStore';

const EMPTY_ATTEMPT = {} as AttemptData;

export default function ProblemWidget({ state, onState, secret = false, onSpawn }: WidgetProps<'problem'>) {
    const answerCounts = useAnswerCounts();
    const completionData = useProgressStore((s) => s.completionData);
    const initializeProgress = useProgressStore((s) => s.initializeProgress);
    const updateProgressAfterSubmit = useProgressStore((s) => s.updateProgressAfterSubmit);
    const isTeacher = useAuthStore((s) => s.user?.role === 'teacher');
    const ownLogin = useAuthStore((s) => s.user?.login);
    const viewedLogin = useViewStore((s) => s.viewedLogin);
    const userId = useViewedUserId();

    const [problemsMap, setProblemsMap] = useState<Record<number, AttemptData[]>>({});
    const [tab, setTab] = useState<WidgetTab>('task');
    const [answer, setAnswer] = useState<string[]>([]);
    const [submitting, setSubmitting] = useState(false);
    const [cooldown, setCooldown] = useState(0);
    const cooldownLimit = useAnswerCooldown();
    const homeworkFlags = useHomeworkFlags(userId);
    const hidden = secret && !isTeacher;
    const hold = useHold();
    const [wrongShake, setWrongShake] = useState(false);

    const { task, variation, level, problem } = state;
    const tasks = completionData?.tasks;
    const variations = tasks?.[task]?.variations;
    const levels = variations?.[variation]?.levels;
    const levelData = levels?.[`lvl${level}`];
    const items = useMemo(() => (levelData ? [...levelData.problems, ...levelData.controls] : []), [levelData]);
    const controlsFrom = levelData?.problems.length ?? 0;
    const current = items[problem - 1];
    const isControl = problem - 1 >= controlsFrom;
    const medal = getLevelMedal(level);
    const idsKey = items.map((p) => p.id).join(',');

    useEffect(() => {
        if (!idsKey || userId == null) return;
        let cancelled = false;
        fetchProblemsBatch(idsKey.split(',').map(Number), userId).then((map) => {
            if (!cancelled && map) setProblemsMap(map);
        });
        return () => { cancelled = true; };
    }, [idsKey, userId, state.rev]);

    const seenRev = useRef(state.rev);
    useEffect(() => {
        if (seenRev.current === state.rev) return;
        seenRev.current = state.rev;
        if (userId != null) initializeProgress(userId);
    }, [state.rev, userId, initializeProgress]);

    const attempts = (current && problemsMap[current.id]) || [];
    const labels = attemptLabels(attempts);
    const lastAttempt = isTeacher ? attempts.length : Math.min(current?.progress ?? 0, attempts.length);
    const attemptIndex = Math.min(state.attempt ?? Infinity, lastAttempt) - 1;
    const attemptPosition = attemptIndex + 1;
    const attemptData = attempts[attemptIndex];
    const content = attemptData?.content;
    const userAnswer = content?.userAnswer ?? [];
    const correctAnswer = content?.correctAnswer ?? [];
    const revealed = correctAnswer.length > 0;
    const answered = hasAnswer(userAnswer);
    const correctlySolved = revealed && sameAnswers(userAnswer, correctAnswer);
    const correctShown = revealed && (isTeacher ? hold.held : true);
    const submissionTime = content?.submissionTime;
    const userAnswerKey = JSON.stringify(userAnswer);

    useEffect(() => {
        setAnswer(userAnswer.map((v) => String(v ?? '')));
    }, [attemptData?.id, userAnswerKey]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        if (!(submissionTime && !revealed) || isTeacher) {
            setCooldown(0);
            return;
        }
        const remaining = () => Math.max(0, cooldownLimit - Math.floor((Date.now() - new Date(submissionTime).getTime()) / 1000));
        setCooldown(remaining());
        const interval = setInterval(() => {
            const left = remaining();
            setCooldown(left);
            if (left <= 0) clearInterval(interval);
        }, 1000);
        return () => clearInterval(interval);
    }, [submissionTime, revealed, isTeacher, cooldownLimit]);

    const actingFor = isTeacher ? userId : null;
    const canActForStudent = isTeacher && actingFor != null;
    const studentProgress = current?.progress ?? 0;
    const solutions = content?.userSolutions;
    const levelLock = useLevelLock(task, variation, level);
    const draft = useSolutionDraft({
        contextKey: `${current?.id}:${attemptPosition}`,
        initialCode: solutions?.code ?? '',
        initialCodeStamp: solutions?.codeUpdatedAt ?? null,
        initialFiles: { analytical: solutions?.analytical ?? [], spreadsheet: solutions?.spreadsheet ?? [] },
        viewOnly: (isTeacher && actingFor == null) || !current || !attemptData || levelLock.locked,
        api: {
            saveCode: (code, base) => saveCode(current!.id, attemptPosition, code, actingFor, base),
            uploadFile: (kind, file) => uploadSolutionFile(
                current!.id,
                { solutionType: kind, attemptPosition, task, variation, level, position: problem },
                file,
                actingFor,
            ),
            setFiles: (kind, files) => updateSolutionFiles(current!.id, kind, attemptPosition, files, actingFor),
        },
    });

    const answersCount = taskAnswersCount(task, answerCounts);
    const filled = requiredAnswerCells(task, answersCount).every((i) => (answer[i] ?? '').trim() !== '');
    const homework = homeworkFlags.find({ task, variation, level, problem });
    const homeworkAttempt = homework && !homework.closed && (current?.solvedAttempt ?? 0) > 0 && studentProgress <= attempts.length
        ? studentProgress
        : null;
    const waitsForHomework = homeworkAttempt != null && attemptPosition !== homeworkAttempt && !revealed;
    const canAnswerForStudent = canActForStudent && !!current && !!attemptData && !waitsForHomework
        && (attemptPosition === studentProgress || ((current?.reopened ?? []).includes(attemptPosition) && attemptPosition < studentProgress));
    const canSubmit = !!current && !!attemptData && filled && !submitting && !waitsForHomework && (canActForStudent
        ? canAnswerForStudent
        : !isTeacher && !revealed && cooldown === 0 && !levelLock.locked);
    const answerEditable = !waitsForHomework && (canActForStudent ? canAnswerForStudent : (!isTeacher && !revealed && !levelLock.locked));
    const canReset = canActForStudent && (!!submissionTime || attemptPosition < studentProgress);

    const resetAttempt = async () => {
        if (!canReset || !current || actingFor == null) return;
        if (!window.confirm('Сбросить эту попытку ученику? Ответ и время отправки будут удалены, попытку можно будет решить заново. Остальные попытки останутся без изменений.')) return;
        const result = await resetProblemAttempt(current.id, attemptPosition, actingFor);
        if (!result.ok) {
            window.alert(result.error);
            return;
        }
        bump();
    };

    const bump = (patch: Partial<ProblemWidgetState> = {}) => onState({ ...state, ...patch, rev: (state.rev ?? 0) + 1 });
    const go = (patch: Partial<ProblemWidgetState>) => onState({ ...state, attempt: null, ...patch });

    const selectVariation = (v: number) => {
        const target = variations?.[v] ? medalTarget(variations[v]) : { level: 1, position: 1 };
        go({ variation: v, level: target.level, problem: target.position });
    };

    const selectLevel = (l: number) => go({ level: l, problem: firstUnsolvedPosition(levels?.[`lvl${l}`]) });

    const submit = async () => {
        if (!canSubmit || !current) return;
        setSubmitting(true);
        try {
            await draft.saveCode();
            const submitted = answer;
            const result = await submitProblemAnswer(current.id, submitted, attemptPosition, actingFor);
            if (!result) return;
            if (result.status === 'homework attempt' && userId != null) useHomeworkStore.getState().load(userId);
            if (result.status === 'wrong attempt' || result.status === 'timeout' || result.status === 'homework attempt') {
                bump({ attempt: attemptPosition });
                return;
            }
            const problemId = current.id;
            setProblemsMap((prev) => ({
                ...prev,
                [problemId]: (prev[problemId] ?? []).map((a, i) => (i === attemptIndex
                    ? {
                        ...a,
                        content: {
                            ...a.content,
                            userAnswer: submitted,
                            correctAnswer: result.answer ?? [],
                            correctSolutions: result.solutions ?? a.content.correctSolutions,
                            submissionTime: result.submissionTime,
                        },
                    }
                    : a)),
            }));
            if (result.isCorrect === 0 || result.isCorrect === 2) {
                setWrongShake(false);
                requestAnimationFrame(() => setWrongShake(true));
                setTimeout(() => setWrongShake(false), 900);
            }
            if (result.isCorrect === 1 && homeworkAttempt != null && userId != null) useHomeworkStore.getState().load(userId);
            if (result.isCorrect !== -1) {
                updateProgressAfterSubmit(task, variation, `lvl${level}`, problemId, result.isCorrect, result);
                bump({ attempt: attemptPosition });
            }
        } finally {
            setSubmitting(false);
        }
    };

    const problemLabel = [
        taskIdOf(task),
        variationLayerShown(variations, variation) ? variationLetter(variations, variation) : null,
        level,
        problem,
    ].filter((part) => part != null && part !== '').join('.');

    const submitText = canActForStudent
        ? (submitting ? 'Отправляем...' : 'Отправить за ученика')
        : revealed
        ? (correctlySolved ? 'Правильно' : 'Неправильно!')
        : waitsForHomework ? `Ждёт дз (попытка ${homeworkAttempt})`
        : cooldown > 0 ? `${cooldown}с` : submitting ? 'Отправляем...' : 'Отправить ответ';

    const renderBody = () => {
        if (!completionData) return <WidgetEmpty text="Загрузка..." />;
        if (!current) return <WidgetEmpty text="На этом уровне нет задач" />;
        if (tab !== 'task') {
            return (
                <SolutionBody
                    tab={tab}
                    draft={draft}
                    viewOnly={isTeacher && actingFor == null}
                    fileUrl={(filename) => solutionFileUrl(isTeacher ? viewedLogin : ownLogin, filename)}
                />
            );
        }
        return (
            <div className="h-full flex">
                <div className="flex-1 min-w-0 p-2 flex flex-col">
                    <ProblemContent taskId={task} currentAttemptData={attemptData ?? EMPTY_ATTEMPT} onReload={() => bump()} secret={hidden} />
                </div>
                <aside className="w-[300px] shrink-0 border-l border-gray-200 bg-[var(--bg-light)] flex flex-col min-h-0">
                    {!hidden && <ProblemPanelHeader taskId={task} variationOrder={variation} rounded={false} />}
                    <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden thin-scroll flex flex-col">
                    {!hidden && (attempts.length > 0 && attemptIndex >= 0 || isControl) && (
                        <div className="shrink-0 px-3 pt-3 flex flex-col gap-3">
                            {attempts.length > 0 && attemptIndex >= 0 && (
                                <div
                                    className="p-2 flex items-center justify-center gap-3 rounded-[10px]"
                                    style={{ backgroundColor: 'var(--type-color-light)' }}
                                >
                                    <button
                                        onClick={() => onState({ ...state, attempt: attemptPosition - 1 })}
                                        disabled={attemptPosition <= 1}
                                        title="Предыдущая попытка"
                                        className="flex disabled:cursor-default"
                                    >
                                        <AttemptArrow />
                                    </button>
                                    <span className="tabular-nums">{labels[attemptIndex] ?? attemptPosition}</span>
                                    <button
                                        onClick={() => onState({ ...state, attempt: attemptPosition + 1 })}
                                        disabled={attemptPosition >= lastAttempt}
                                        title="Следующая попытка"
                                        className="flex disabled:cursor-default"
                                    >
                                        <AttemptArrow flipped />
                                    </button>
                                </div>
                            )}
                            {isControl && (
                                <div
                                    className="rounded-lg border-2 px-2 py-1 text-sm text-center"
                                    style={{ backgroundColor: `var(--${medal}-light)`, borderColor: `var(--${medal}-dark)` }}
                                >
                                    Контрольное задание
                                </div>
                            )}
                        </div>
                    )}
                    {!hidden && (
                        <div className="shrink-0 pt-3 pb-[10px]">
                            <ProblemTopics
                                taskId={task}
                                variationOrder={variation}
                                problemId={current.id}
                                problemLabel={problemLabel}
                                closed={problemClosed(current)}
                                isTeacher={isTeacher}
                            />
                        </div>
                    )}
                    <div className="shrink-0 mt-auto p-[10px]">
                        <div className="mb-4">
                            <div className="flex items-center justify-between gap-2 mb-2">
                                <h4 className={`font-content text-sm ${correctShown ? '' : 'text-[var(--text-muted)]'}`}>Правильный ответ:</h4>
                                {isTeacher && revealed && <HoldButton hold={hold} />}
                            </div>
                            {correctShown
                                ? <AnswerTable count={answersCount} values={correctAnswer} correct={correctAnswer} solved readOnly correctTable />
                                : <div aria-hidden className="opacity-40 pointer-events-none"><AnswerTable count={answersCount} values={[]} correct={correctAnswer} solved={false} readOnly /></div>}
                        </div>
                        <div className="flex items-center justify-between gap-2 pb-[10px]">
                            <h3 className="font-content">{isTeacher ? 'Ответ ученика:' : 'Ваш ответ:'}</h3>
                            {(!isTeacher || canAnswerForStudent) && (
                                <button
                                    onClick={submit}
                                    disabled={!canSubmit}
                                    className={`${canSubmit ? 'interactable-element' : ''} w-[150px] p-[8px] rounded-[10px] transition-all`}
                                    style={{
                                        backgroundColor: revealed && !canAnswerForStudent
                                            ? (correctlySolved ? 'var(--success-light)' : 'var(--warning-light)')
                                            : 'var(--type-color-light)',
                                        border: `1px solid ${revealed && !canAnswerForStudent
                                            ? (correctlySolved ? 'var(--success-dark)' : 'var(--warning-dark)')
                                            : 'var(--type-color-dark)'}`,
                                        cursor: canSubmit ? 'pointer' : 'default',
                                        opacity: (!revealed || canAnswerForStudent) && !canSubmit ? 0.5 : 1,
                                    }}
                                >
                                    {submitText}
                                </button>
                            )}
                        </div>
                        {levelLock.locked && !revealed && (
                            <div className="mb-2 rounded-lg border border-amber-300 bg-amber-50 px-2 py-1.5 text-xs text-amber-800">
                                {hidden ? 'Эта задача пока закрыта' : levelLock.message}
                            </div>
                        )}
                        {waitsForHomework && (
                            <div className="mb-2 rounded-lg border border-amber-300 bg-amber-50 px-2 py-1.5 text-xs text-amber-800">
                                Задача задана на дом: пока она не решена, отвечать можно только на попытку {homeworkAttempt}
                            </div>
                        )}
                        <div className={wrongShake ? 'answer-wrong' : ''}>
                            <AnswerTable
                                count={answersCount}
                                values={answer}
                                correct={correctAnswer}
                                solved={revealed && answered}
                                readOnly={!answerEditable}
                                editable={answerEditable}
                                onChange={setAnswer}
                            />
                        </div>
                        {canReset && (
                            <button
                                onClick={resetAttempt}
                                className="mt-3 w-full h-8 rounded-lg border border-gray-300 bg-white text-sm text-gray-700 hover:bg-gray-100"
                                title="Убрать ответ, отметку о решении и прогресс по этой попытке"
                            >
                                Сбросить попытку
                            </button>
                        )}
                    </div>
                    </div>
                </aside>
            </div>
        );
    };

    return (
        <div className={`type-${hidden ? SECRET_TYPE : taskTypeOf(task)} h-full flex flex-col bg-[var(--bg-light)] text-black`}>
            {!hidden && <div className="shrink-0 flex flex-wrap items-center gap-2 px-2 py-1.5 border-b border-gray-200 bg-white">
                <select
                    className={WIDGET_SELECT}
                    value={task}
                    onChange={(e) => onState({ ...problemStart(completionData, Number(e.target.value)), rev: state.rev })}
                    title="Задание"
                >
                    {numericKeys(tasks).map((t) => (
                        <option key={t} value={t}>{taskIdOf(t)}. {tasks?.[t]?.title}</option>
                    ))}
                </select>
                <select
                    className={WIDGET_SELECT}
                    value={variation}
                    onChange={(e) => selectVariation(Number(e.target.value))}
                    title="Вариация"
                >
                    {numericKeys(variations).map((v) => {
                        const letter = variationLetter(variations, v);
                        const item = variations?.[v];
                        return (
                            <option key={v} value={v}>
                                {letter ? `${letter}) ` : ''}{item?.title}{item?.is_hidden ? ' (скрыта)' : ''}
                            </option>
                        );
                    })}
                </select>
                <select
                    className={WIDGET_SELECT}
                    value={level}
                    onChange={(e) => selectLevel(Number(e.target.value))}
                    title="Уровень"
                >
                    {Object.keys(levels ?? {})
                        .map((key) => parseInt(key.replace('lvl', '')))
                        .filter((l) => !Number.isNaN(l))
                        .sort((a, b) => a - b)
                        .map((l) => <option key={l} value={l}>Уровень {l}</option>)}
                </select>
            </div>}

            <div className="shrink-0 flex flex-wrap items-center gap-x-3 gap-y-1.5 px-2 py-1.5 border-b border-gray-200 bg-white">
                {!hidden && <div className="flex flex-wrap items-center gap-1">
                    {items.map((p, i) => {
                        const solved = p.solvedAttempt > 0;
                        const control = i >= controlsFrom;
                        const active = i + 1 === problem;
                        return (
                            <Fragment key={p.id}>
                                {i === controlsFrom && controlsFrom > 0 && <span className="w-px h-5 mx-0.5 bg-gray-300" />}
                                <span className="relative flex group/nav">
                                <button
                                    onClick={() => go({ problem: i + 1 })}
                                    title={control ? 'Контрольное задание' : `Задача ${i + 1}`}
                                    className="w-7 h-7 rounded-md border-2 text-xs font-medium flex items-center justify-center"
                                    style={{
                                        backgroundColor: solved ? 'var(--success-light)' : control ? `var(--${medal}-light)` : 'var(--bg-light)',
                                        borderColor: active ? '#111827' : solved ? 'var(--success-dark)' : control ? `var(--${medal}-dark)` : 'var(--bg-dark)',
                                        color: solved ? 'var(--success-dark)' : 'var(--text)',
                                        opacity: p.is_hidden ? 0.5 : 1,
                                    }}
                                >
                                    {Math.min(solved ? p.solvedAttempt : p.progress, problemsMap[p.id]?.length || Infinity)}
                                </button>
                                {isTeacher && onSpawn && <SpawnButton onClick={() => onSpawn({ ...state, problem: i + 1, attempt: null })} />}
                                </span>
                            </Fragment>
                        );
                    })}
                </div>}
                <div className="ml-auto">
                    <WidgetTabButtons tab={tab} onTab={setTab} />
                </div>
            </div>

            <div className="flex-1 min-h-0">{renderBody()}</div>
        </div>
    );
}

export function SpawnButton({ onClick }: { onClick: () => void }) {
    return (
        <button
            onClick={onClick}
            title="Открыть в новом виджете рядом"
            aria-label="Открыть в новом виджете рядом"
            className="absolute -top-1.5 -right-1.5 z-10 w-3.5 h-3.5 flex items-center justify-center rounded-full border border-gray-400 bg-white text-gray-700 opacity-0 group-hover/nav:opacity-100 focus-visible:opacity-100 hover:bg-gray-800 hover:border-gray-800 hover:text-white transition-opacity"
        >
            <Plus size={10} strokeWidth={3} />
        </button>
    );
}
