'use client'

import { AttemptData, getLevelMedal, variationLayerShown, variationLetter } from "@/lib/utils/level";
import { useLevelLock } from "@/lib/stores/useLevelLock";
import { problemClosed } from "@/lib/utils/topics";
import { useTooltipStore } from "@/lib/stores/useTooltipStore";
import { requiredAnswerCells, taskAnswersCount, taskIdOf } from "@/lib/utils/tasks";
import { useProgressStore } from "@/lib/stores/useProgressStore";
import { useAuthStore } from "@/lib/stores/useAuthStore";
import { useCodeStore } from "@/lib/stores/useCodeStore";
import { setVariationHidden, createAttempt, moveAttempt, deleteAttempt, resetProblemAttempt, submitProblemAnswer } from "@/lib/utils/api";
import { useViewedUserId } from "@/lib/stores/useViewStore";
import { Eye, EyeOff, Plus, ChevronsLeft, ChevronsRight, RotateCcw, Trash2, Lock, House } from "lucide-react";
import { ProblemLink, typeClassOf, useProblemPlace } from "./problemLocation";
import { HoldButton, useHold } from "@/components/board/WidgetParts";
import { useEffect, useState } from "react";
import { Tooltip } from 'react-tooltip';
import ProblemTopics from "./ProblemTopics";
import { useAnswerCounts } from '@/lib/stores/useAnswerCounts';
import { useAnswerCooldown, waitText } from '@/lib/stores/useAnswerCooldown';
import { useHomeworkFlags, useHomeworkStore } from '@/lib/stores/useHomeworkStore';
import { confirmLeave } from '@/lib/utils/leaveGuard';
import ProblemPanelHeader from './ProblemPanelHeader';
import AnswerTable, { sameAnswerValues } from './AnswerTable';

function formatSubmissionTime(dateString: string | null): string {
    if (!dateString) return '';
    const date = new Date(dateString);

    date.setHours(date.getHours() + 3);
    return date.toLocaleString('ru-RU', {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
    });
}

export default function ProblemInformation(
{
    taskId,
    variationOrder,
    levelNum,
    problemPosition,
    problemId,
    attempt,
    attemptLabel,
    currentLastAttempt,
    totalAttempts,
    currentAttemptData,
    updateProblemsMap,
    updateAnswer,
    onReloadProblems,
}: {
    taskId: number,
    variationOrder: number,
    levelNum: number,
    problemPosition: number,
    problemId: number,
    attempt: number,
    attemptLabel: string,
    currentLastAttempt: number,
    totalAttempts: number,
    currentAttemptData: AttemptData,
    updateProblemsMap: (problemId: number, attemptPosition: number, updatedAttemptData: AttemptData) => void,
    updateAnswer: (problemId: number, attemptPosition: number, answer: string[]) => void,
    onReloadProblems: () => void,
}) {
    const answerCounts = useAnswerCounts();
    const { completionData, updateProgressAfterSubmit, initializeProgress } = useProgressStore();
    const viewOnly = useAuthStore((s) => s.user?.role === 'teacher');
    const viewedUserId = useViewedUserId();
    const actingFor = viewOnly ? viewedUserId : null;
    const [wrongShake, setWrongShake] = useState(false);
    const place = useProblemPlace();
    const hold = useHold();
    const hidden = place.secret;

    const handleToggleAttemptHidden = async () => {
        if (!currentAttemptData?.id) return;
        await setVariationHidden(currentAttemptData.id, !currentAttemptData.is_hidden);
        onReloadProblems();
        place.changed();
    };

    const goAttempt = (position: number) => {
        place.go({ attempt: position }, true);
        place.changed();
    };

    const handleCreateAttempt = async () => {
        if (!problemId || !confirmLeave()) return;
        await createAttempt(problemId);
        onReloadProblems();
        goAttempt(currentLastAttempt + 1);
    };

    const handleMoveAttempt = async (direction: 'up' | 'down') => {
        if (!currentAttemptData?.id) return;
        const result = await moveAttempt(currentAttemptData.id, direction);
        if (!result.ok) {
            window.alert(result.error);
            return;
        }
        onReloadProblems();
        goAttempt(result.data.position);
    };

    const handleDeleteAttempt = async () => {
        if (!currentAttemptData?.id || !confirmLeave()) return;
        if (!window.confirm('Удалить попытку вместе с ответами учеников на неё? Действие необратимо.')) return;
        const result = await deleteAttempt(currentAttemptData.id);
        if (!result.ok) {
            window.alert(result.error);
            return;
        }
        onReloadProblems();
        goAttempt(Math.max(1, Math.min(attempt, currentLastAttempt - 1)));
    };
    const typeClass = typeClassOf(place, taskId);
    const taskLabel = taskIdOf(taskId);
    const taskVariations = completionData?.tasks?.[taskId]?.variations;
    const variationData = taskVariations?.[variationOrder];
    const letter = variationLetter(taskVariations, variationOrder);
    const levelData = variationData?.levels?.[`lvl${levelNum}`];
    const currentProblem = levelData?.problems.find(problem => problem.id === problemId) || levelData?.controls.find(control => control.id === problemId);
    const showVariation = variationLayerShown(taskVariations, variationOrder);
    const problemLabel = [taskLabel, showVariation ? letter : null, levelNum, problemPosition].filter((part) => part != null && part !== '').join('.');
    const medalType = getLevelMedal(levelNum);
    const answersCount = taskAnswersCount(taskId, answerCounts);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [cooldownSeconds, setCooldownSeconds] = useState(0);
    const cooldownLimit = useAnswerCooldown();
    const [submitNotice, setSubmitNotice] = useState<string | null>(null);

    const isSolved = currentAttemptData?.content?.correctAnswer?.length > 0;
    const correctAnswer = currentAttemptData?.content?.correctAnswer || [];
    const userAnswer = currentAttemptData?.content?.userAnswer || [];
    const submissionTime = currentAttemptData?.content?.submissionTime;

    const studentProgress = currentProblem?.progress ?? 0;
    const canActForStudent = viewOnly && actingFor != null;
    const levelLock = useLevelLock(taskId, variationOrder, levelNum);
    const reopened = currentProblem?.reopened ?? [];
    const answerable = attempt === studentProgress || (reopened.includes(attempt) && attempt < studentProgress);
    const homework = useHomeworkFlags(viewedUserId).find({ task: taskId, variation: variationOrder, level: levelNum, problem: problemPosition });
    const homeworkAttempt = homework && !homework.closed && (currentProblem?.solvedAttempt ?? 0) > 0 && studentProgress <= totalAttempts
        ? studentProgress
        : null;
    const waitsForHomework = homeworkAttempt != null && attempt !== homeworkAttempt && !isSolved;
    const canSubmit = canActForStudent ? answerable && !waitsForHomework : !isSolved && !levelLock.locked && !waitsForHomework;
    const answerEditable = canActForStudent ? canSubmit : (!viewOnly && !isSolved && !levelLock.locked && !waitsForHomework);
    const canReset = canActForStudent && (!!submissionTime || attempt < studentProgress);

    const handleResetAttempt = async () => {
        if (!canActForStudent || !problemId || actingFor == null) return;
        if (!window.confirm('Сбросить эту попытку ученику? Ответ и время отправки будут удалены, попытку можно будет решить заново. Остальные попытки останутся без изменений.')) return;
        const result = await resetProblemAttempt(problemId, attempt, actingFor);
        if (!result.ok) {
            window.alert(result.error);
            return;
        }
        await initializeProgress(actingFor);
        onReloadProblems();
        place.changed();
    };

    useEffect(() => {
        if (!(submissionTime && !isSolved) || viewOnly) {
            setCooldownSeconds(0);
            return;
        }
        const remainingSeconds = () => {
            const secondsSinceLast = Math.floor((Date.now() - new Date(submissionTime).getTime()) / 1000);
            return Math.max(0, cooldownLimit - secondsSinceLast);
        };
        setCooldownSeconds(remainingSeconds());
        const interval = setInterval(() => {
            const remaining = remainingSeconds();
            setCooldownSeconds(remaining);
            if (remaining <= 0) clearInterval(interval);
        }, 1000);
        return () => clearInterval(interval);
    }, [submissionTime, isSolved, viewOnly, cooldownLimit]);

    const isCorrectlySolved = isSolved && sameAnswerValues(userAnswer, correctAnswer);
    const holdToReveal = place.embedded && viewOnly && isSolved;
    const correctShown = isSolved && (!holdToReveal || hold.held);

    const handleSubmitAnswer = async () => {
        if (!canSubmit || !allFieldsFilled || isSubmitting) return;
        if (!canActForStudent && cooldownSeconds > 0) return;

        setIsSubmitting(true);
        setSubmitNotice(null);

        try {
            if (!place.embedded) await useCodeStore.getState().save();

            const result = await submitProblemAnswer(problemId, userAnswer, attempt, actingFor);

            if (!result) {
                throw new Error("Failed to submit answer");
            }

            if (result.status === 'wrong attempt') {
                setSubmitNotice('Эта попытка уже отправлена — возможно, в другом окне');
                if (viewedUserId != null) initializeProgress(viewedUserId);
                onReloadProblems();
                place.changed();
                return;
            }

            if (result.status === 'homework attempt') {
                setSubmitNotice(`Задача задана на дом: сначала попытка ${result.homeworkAttempt}`);
                if (viewedUserId != null) {
                    initializeProgress(viewedUserId);
                    useHomeworkStore.getState().load(viewedUserId);
                }
                return;
            }

            if (result.status === 'timeout') {
                setSubmitNotice(`Отправлять ответ можно ${waitText(result.cooldown ?? cooldownLimit)}`);
                return;
            }

            const updatedAttemptData: AttemptData = {
                ...currentAttemptData,
                content: {
                    ...currentAttemptData?.content,
                    correctAnswer: result.answer ?? [],
                    correctSolutions: result.solutions ?? currentAttemptData?.content?.correctSolutions,
                    submissionTime: result.submissionTime,
                }
            }
            updateProblemsMap(problemId, attempt-1, updatedAttemptData);
            try {
                sessionStorage.removeItem(`answer-draft:${viewedUserId}:${problemId}:${attempt - 1}`);
            } catch {
                /* приватный режим */
            }

            if (result.isCorrect === 0 || result.isCorrect === 2) {
                setWrongShake(false);
                requestAnimationFrame(() => setWrongShake(true));
                setTimeout(() => setWrongShake(false), 900);
            }

            if (result.isCorrect === 1 && homeworkAttempt != null && viewedUserId != null) {
                useHomeworkStore.getState().load(viewedUserId);
            }

            if ((result.isCorrect === 0 || result.isCorrect === 1) && !viewOnly) {
                useTooltipStore.getState().load();
            }

            if (result.isCorrect !== -1) {
                updateProgressAfterSubmit(taskId, variationOrder, `lvl${levelNum}`, problemId, result.isCorrect, result);
                goAttempt(attempt);
            }

        } catch (error) {
            console.error("Error submitting answer:", error);
        } finally {
            setIsSubmitting(false);
        }
    };

    const renderAnswerTable = (values: string[], isReadOnly: boolean = false, isCorrectTable: boolean = false) => (
        <AnswerTable
            count={answersCount}
            values={values}
            correct={correctAnswer}
            solved={isSolved}
            readOnly={isReadOnly}
            correctTable={isCorrectTable}
            editable={answerEditable}
            onChange={(next) => updateAnswer(problemId, attempt - 1, next)}
        />
    );

    const requiredCells = requiredAnswerCells(taskId, answersCount || 0);
    const allFieldsFilled = requiredCells.length > 0
        ? requiredCells.every((i) => String(userAnswer[i] ?? '').trim() !== '')
        : userAnswer.length > 0 && userAnswer.every(v => String(v ?? '').trim() !== '');

    const isSubmitDisabled = canActForStudent
        ? (!canSubmit || isSubmitting || !allFieldsFilled)
        : (isSolved || levelLock.locked || waitsForHomework || isSubmitting || cooldownSeconds > 0 || !allFieldsFilled);

    const getButtonText = () => {
        if (canActForStudent) return isSubmitting ? "Отправляем..." : "Отправить за ученика";
        if (isSolved) return isCorrectlySolved ? "Правильно" : "Неправильно!";
        if (levelLock.locked) return "Уровень закрыт";
        if (waitsForHomework) return "Ждёт дз";
        if (cooldownSeconds > 0) return `${cooldownSeconds}с`;
        if (isSubmitting) return "Отправляем...";
        return "Отправить ответ";
    };

    return (
        <aside className="common-container bg-[var(--bg-light)] w-[300px] h-full ml-[25px] rounded-[15px] flex flex-col">
            {!hidden && <ProblemPanelHeader taskId={taskId} variationOrder={variationOrder} />}
            <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden thin-scroll flex flex-col">
            {!hidden && <div 
                className={`${typeClass} m-[10px] p-[10px] flex flex-wrap justify-between items-center gap-y-[6px] rounded-[10px]`}
                style={{
                    backgroundColor: "var(--type-color-light)",
                }}
            >
                <span>Попытка номер:</span>
                <div className="ml-auto flex flex-wrap justify-end gap-[10px] items-center">
                    {viewOnly && currentAttemptData?.id && (
                        <>
                            {canReset && (
                                <button
                                    onClick={handleResetAttempt}
                                    title="Сбросить попытку ученику: убрать ответ, отметку о решении и прогресс"
                                    className="text-gray-600 hover:text-orange-600"
                                >
                                    <RotateCcw size={18} />
                                </button>
                            )}
                            <button
                                onClick={handleToggleAttemptHidden}
                                title={currentAttemptData.is_hidden ? 'Показать студентам' : 'Скрыть от студентов'}
                                className="text-gray-600 hover:text-black"
                                style={{ opacity: currentAttemptData.is_hidden ? 0.6 : 1 }}
                            >
                                {currentAttemptData.is_hidden ? <EyeOff size={18} /> : <Eye size={18} />}
                            </button>
                            <button
                                onClick={() => handleMoveAttempt('up')}
                                disabled={attempt <= 1}
                                title="Переместить попытку раньше"
                                className="text-gray-600 hover:text-black disabled:opacity-30 disabled:pointer-events-none"
                            >
                                <ChevronsLeft size={18} />
                            </button>
                            <button
                                onClick={() => handleMoveAttempt('down')}
                                disabled={attempt >= currentLastAttempt}
                                title="Переместить попытку позже"
                                className="text-gray-600 hover:text-black disabled:opacity-30 disabled:pointer-events-none"
                            >
                                <ChevronsRight size={18} />
                            </button>
                            <button
                                onClick={handleDeleteAttempt}
                                disabled={currentLastAttempt <= 1}
                                title="Удалить попытку"
                                className="text-gray-600 hover:text-red-600 disabled:opacity-30 disabled:pointer-events-none"
                            >
                                <Trash2 size={18} />
                            </button>
                        </>
                    )}
                    <ProblemLink
                        className={`flex ${attempt > 1 ? "" : "invisible"}`}
                        to={{ problem: problemPosition, attempt: attempt - 1 }}
                        label="Предыдущая попытка"
                    >
                        <svg
                            width="24" height="24" viewBox="0 0 42 46"
                            className={typeClass}
                            style={{
                                fill: "var(--type-color)",
                                stroke: "var(--type-color-dark)",
                            }}
                        >
                            <path d="M6.25 29.0674C1.25004 26.1806 1.25004 18.9639 6.25 16.0771L28 3.51953C32.9999 0.632905 39.2498 4.24132 39.25 10.0146V35.1299C39.2498 40.9032 32.9999 44.5116 28 41.625L6.25 29.0674Z" strokeWidth="5"/>
                        </svg>
                    </ProblemLink>
                    <span className="tabular-nums">{attemptLabel}</span>
                    {viewOnly && attempt >= currentLastAttempt && (!place.embedded || attempt >= totalAttempts) ? (
                        <button onClick={handleCreateAttempt} title="Добавить попытку" className="flex items-center justify-center w-6 h-6">
                            <Plus size={22} style={{ color: "var(--type-color-dark)" }} />
                        </button>
                    ) : (
                        <ProblemLink
                            className={`flex ${attempt < currentLastAttempt ? "" : "invisible"}`}
                            to={{ problem: problemPosition, attempt: attempt + 1 }}
                            label="Следующая попытка"
                        >
                            <svg
                                width="24" height="24" viewBox="0 0 42 46"
                                className={`${typeClass} transition-all duration-150 ease-in-out will-change-transform [transform:scaleX(-1)] hover:[transform:scaleX(-1)_scale(1.1)]`} style={{
                                    fill: "var(--type-color)",
                                    stroke: "var(--type-color-dark)",
                                }}
                            >
                                <path d="M6.25 29.0674C1.25004 26.1806 1.25004 18.9639 6.25 16.0771L28 3.51953C32.9999 0.632905 39.2498 4.24132 39.25 10.0146V35.1299C39.2498 40.9032 32.9999 44.5116 28 41.625L6.25 29.0674Z" strokeWidth="5"/>
                            </svg>
                        </ProblemLink>
                    )}
                </div>
            </div>}

            {!hidden && levelData?.controls.some(control => control.id === problemId) && (
                <div 
                    className="box-border m-[10px] p-[8px] border-[2px] rounded-[10px] font-content flex justify-between items-center"
                    style={{
                        backgroundColor: `var(--${medalType}-light)`,
                        borderColor: `var(--${medalType}-dark)`
                    }}
                    data-tooltip-id="control-info-tooltip"
                    data-tooltip-content={"Решите все контрольные задания, чтобы завершить уровень.\nЧтобы увидеть ответы и решения контрольных заданий сначала решите обычные задания."}
                >
                    <span>Контрольное задание</span>
                    <svg width="24" height="24" viewBox="0 0 30 30" 
                        fill={`var(--${medalType}-dark)`} xmlns="http://www.w3.org/2000/svg">
                        <path d="M15 0C23.2843 0 30 6.71573 30 15C30 23.2843 23.2843 30 15 30C6.71573 30 0 23.2843 0 15C0 6.71573 6.71573 0 15 0ZM15 2C7.8203 2 2 7.8203 2 15C2 22.1797 7.8203 28 15 28C22.1797 28 28 22.1797 28 15C28 7.8203 22.1797 2 15 2ZM15 12C15.8284 12 16.5 12.6716 16.5 13.5V23.5C16.5 24.3284 15.8284 25 15 25C14.1716 25 13.5 24.3284 13.5 23.5V13.5C13.5 12.6716 14.1716 12 15 12ZM15 5C16.3807 5 17.5 6.11929 17.5 7.5C17.5 8.88071 16.3807 10 15 10C13.6193 10 12.5 8.88071 12.5 7.5C12.5 6.11929 13.6193 5 15 5Z"/>
                    </svg>
                </div>
            )}

            {!hidden && <div className="shrink-0 pb-[10px]">
                <ProblemTopics
                    taskId={taskId}
                    variationOrder={variationOrder}
                    problemId={problemId}
                    problemLabel={problemLabel}
                    closed={problemClosed(currentProblem)}
                    isTeacher={viewOnly}
                />
            </div>}

            <div className="shrink-0 mt-auto">
                <div className="mt-auto p-[10px]">
                    <div className="mb-4">
                        <div className="flex items-center justify-between gap-2 mb-2">
                            <h4 className={`font-content text-sm ${correctShown ? '' : 'text-[var(--text-muted)]'}`}>Правильный ответ:</h4>
                            {holdToReveal && <HoldButton hold={hold} />}
                        </div>
                        {correctShown
                            ? renderAnswerTable(correctAnswer, true, true)
                            : <div aria-hidden className="opacity-40 pointer-events-none">{renderAnswerTable([], true, false)}</div>}
                    </div>
                    
                    <div className="flex items-center justify-between pb-[10px]">
                        <h3 className="font-content">{viewOnly ? 'Ответ ученика:' : 'Ваш ответ:'}</h3>
                        {submitNotice && (
                            <span className="text-xs text-red-500 pr-3 text-right">{submitNotice}</span>
                        )}
                        {(!viewOnly || canSubmit) && (
                        <button
                            onClick={handleSubmitAnswer}
                            className={`${typeClass} ${!isSubmitDisabled ? "interactable-element" : ""} w-[150px] p-[8px] rounded-[10px] transition-all`}
                            style={{ 
                                backgroundColor: isSolved ? 
                                    (isCorrectlySolved ? "var(--success-light)" : "var(--warning-light)") :
                                    (isSubmitting ? "var(--success-light)" : "var(--type-color-light)"),
                                border: isSolved ? 
                                    (isCorrectlySolved ? "1px solid var(--success-dark)" : "1px solid var(--warning-dark)") :
                                    (isSubmitting ? "1px solid var(--success-dark)" : "1px solid var(--type-color-dark)"),
                                cursor: isSubmitDisabled ? "default" : "pointer",
                                opacity: (cooldownSeconds > 0 || !allFieldsFilled || waitsForHomework || (levelLock.locked && !isSolved)) ? 0.5 : 1,
                            }}
                            disabled={isSubmitDisabled}
                        >
                            {getButtonText()}
                        </button>
                        )}
                    </div>

                    {levelLock.locked && !isSolved && hidden && (
                        <div className="mb-2 flex items-center gap-[6px] rounded-[8px] border-2 px-2 py-1.5 text-xs font-content" style={{ backgroundColor: 'var(--warning-light)', borderColor: 'var(--warning)', color: 'var(--text)' }}>
                            <Lock size={14} className="shrink-0" style={{ color: 'var(--warning)' }} />
                            <span>Эта задача пока закрыта</span>
                        </div>
                    )}

                    {levelLock.locked && !isSolved && !hidden && (
                        <div
                            data-tooltip-id="level-lock-tooltip"
                            data-tooltip-content={
                                `Уровень ${levelNum} пока закрыт: задачи можно смотреть, но не решать.\n`
                                + `Чтобы открыть его, решите все контрольные задания уровня ${levelLock.openLevel}.\n\n`
                                + `Контрольные уровня ${levelLock.openLevel}: решено ${levelLock.controls.solved} из ${levelLock.controls.total}`
                            }
                            className="mb-2 flex items-center gap-[6px] rounded-[8px] border-2 px-2 py-1.5 text-xs font-content"
                            style={{
                                backgroundColor: 'var(--warning-light)',
                                borderColor: 'var(--warning)',
                                color: 'var(--text)',
                            }}
                        >
                            <Lock size={14} className="shrink-0" style={{ color: 'var(--warning)' }} />
                            <span>Уровень {levelNum} закрыт. Решите контрольные уровня {levelLock.openLevel} ({levelLock.controls.solved}/{levelLock.controls.total})</span>
                        </div>
                    )}

                    {waitsForHomework && !levelLock.locked && (
                        <div
                            className="mb-2 flex items-center gap-[6px] rounded-[8px] border-2 px-2 py-1.5 text-xs font-content"
                            style={{ backgroundColor: 'var(--warning-light)', borderColor: 'var(--warning)', color: 'var(--text)' }}
                        >
                            <House size={14} className="shrink-0" style={{ color: 'var(--warning)' }} />
                            <span>Задача задана на дом: пока она не решена, отвечать можно только на попытку {homeworkAttempt}</span>
                        </div>
                    )}

                    <div className={wrongShake ? 'answer-wrong' : ''}>
                        {renderAnswerTable(userAnswer, (viewOnly && !answerEditable) || levelLock.locked || waitsForHomework, false)}
                    </div>

                    {!hidden && <div className="font-muted flex justify-center items-center">
                        { submissionTime && isSolved && "Решено по мск:" } { submissionTime && !isSolved && (attempt === totalAttempts ? `Последняя попытка №${currentProblem?.lastAttempts}:` : 'Неверный ответ, отправлен по мск:') } {formatSubmissionTime(submissionTime)}
                    </div>}
                </div>
            </div>
            </div>

            <Tooltip
                id="control-info-tooltip"
                place="bottom"
                className="!p-0 !bg-transparent !border-none !shadow-none"
                render={({ content, activeAnchor }) => (
                    <div
                        className="font-content border-2 rounded-[10px] p-[8px] max-w-[280px] text-center font-content whitespace-pre-line"
                        style={{
                            backgroundColor: `var(--${medalType}-light)`,
                            borderColor: `var(--${medalType})`,
                            color: 'black',
                        }}
                    >
                        {content}
                    </div>
                )}
            />

            <Tooltip
                id="level-lock-tooltip"
                place="bottom"
                className="!p-0 !bg-transparent !border-none !shadow-none"
                render={({ content, activeAnchor }) => (
                    <div
                        className="font-content border-2 rounded-[10px] p-[8px] max-w-[280px] text-center font-content whitespace-pre-line"
                        style={{
                            backgroundColor: 'var(--warning-light)',
                            borderColor: 'var(--warning)',
                            color: 'black',
                        }}
                    >
                        {content}
                    </div>
                )}
            />

        </aside>
    )
}