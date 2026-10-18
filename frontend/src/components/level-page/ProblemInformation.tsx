'use client'

import { AttemptData, getLevelMedal, variationLetter } from "@/lib/utils/level";
import TooltipTarget from "@/components/tooltips/TooltipTarget";
import { useLevelLock } from "@/lib/stores/useLevelLock";
import { useInfoTooltip } from "@/components/tooltips/useInfoTooltip";
import { taskSubject, topicSubject, variationSubject } from "@/lib/utils/tooltips";
import { taskAnswersCount, taskIdOf, taskTypeOf } from "@/lib/utils/tasks";
import { useProgressStore } from "@/lib/stores/useProgressStore";
import { useAuthStore } from "@/lib/stores/useAuthStore";
import { useCodeStore } from "@/lib/stores/useCodeStore";
import { setVariationHidden, createAttempt, moveAttempt, deleteAttempt, resetProblemAttempt, submitProblemAnswer } from "@/lib/utils/api";
import { useViewedUserId } from "@/lib/stores/useViewStore";
import { useProgressPulse } from "@/lib/utils/progressPulse";
import { ProgressBar, ProgressDelta, ProgressValue } from "@/components/ProgressBar";
import { Eye, EyeOff, Plus, ChevronsLeft, ChevronsRight, RotateCcw, Trash2, Lock, House } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Tooltip } from 'react-tooltip';
import TopicsSelector from "./TopicsSelector";
import { useAnswerCounts } from '@/lib/stores/useAnswerCounts';
import { useAnswerCooldown, waitText } from '@/lib/stores/useAnswerCooldown';
import { useHomeworkFlags, useHomeworkStore } from '@/lib/stores/useHomeworkStore';
import { confirmLeave } from '@/lib/utils/leaveGuard';
import FitText from '@/components/FitText';

interface TopicInfo {
    id: number; 
    title: string;
}

function normalizeValue(val: any) {
    if (typeof val === 'string') {
        const num = Number(val);
        return isNaN(num) ? val : num;
    }
    return val;
}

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
    const { completionData, progressData, updateProgressAfterSubmit, initializeProgress } = useProgressStore();
    const viewOnly = useAuthStore((s) => s.user?.role === 'teacher');
    const viewedUserId = useViewedUserId();
    const actingFor = viewOnly ? viewedUserId : null;
    const [wrongShake, setWrongShake] = useState(false);
    const taskPulse = useProgressPulse(progressData?.tasksProgress[taskId]?.progress || 0, viewedUserId);
    const variationPulse = useProgressPulse(
        progressData?.tasksProgress[taskId]?.variationsProgress[variationOrder] || 0,
        viewedUserId,
    );
    const router = useRouter();

    const handleToggleAttemptHidden = async () => {
        if (!currentAttemptData?.id) return;
        await setVariationHidden(currentAttemptData.id, !currentAttemptData.is_hidden);
        onReloadProblems();
    };

    const attemptUrl = (position: number) =>
        `/tasks/${taskId}/variations/${variationOrder}/levels/${levelNum}?problem=${problemPosition}&attempt=${position}`;

    const handleCreateAttempt = async () => {
        if (!problemId || !confirmLeave()) return;
        await createAttempt(problemId);
        onReloadProblems();
        router.replace(attemptUrl(currentLastAttempt + 1), { scroll: false });
    };

    const handleMoveAttempt = async (direction: 'up' | 'down') => {
        if (!currentAttemptData?.id) return;
        const result = await moveAttempt(currentAttemptData.id, direction);
        if (!result.ok) {
            window.alert(result.error);
            return;
        }
        onReloadProblems();
        router.replace(attemptUrl(result.data.position), { scroll: false });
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
        router.replace(attemptUrl(Math.max(1, Math.min(attempt, currentLastAttempt - 1))), { scroll: false });
    };
    const taskType = taskTypeOf(taskId);
    const taskLabel = taskIdOf(taskId);
    const [displayedTopics, setDisplayedTopics] = useState<TopicInfo[]>([]);
    const taskVariations = completionData?.tasks?.[taskId]?.variations;
    const variationData = taskVariations?.[variationOrder];
    const letter = variationLetter(taskVariations, variationOrder);
    const variationId = variationData?.id ?? null;
    const variationTitle = variationData?.title || '';
    const levelData = variationData?.levels?.[`lvl${levelNum}`];
    const taskHover = useInfoTooltip(taskSubject(taskId, completionData?.tasks?.[taskId]?.title || ''));
    const variationHover = useInfoTooltip(
        variationId != null ? variationSubject(variationId, taskId, variationOrder, variationTitle, taskVariations) : null,
    );
    const currentProblem = levelData?.problems.find(problem => problem.id === problemId) || levelData?.controls.find(control => control.id === problemId);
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

    const normalizeArray = (arr: any[]): any[] => arr.map(normalizeValue);
    const isCorrectlySolved = isSolved && 
        JSON.stringify(normalizeArray(userAnswer)) === JSON.stringify(normalizeArray(correctAnswer));

    useEffect(() => {
        if (!completionData) return;
        if (!levelData) return;

        const topics: TopicInfo[] = [];
        if (levelData.topics) {
            Object.values(levelData.topics).forEach((topic: any) => {
                if (topic.problems && topic.problems.includes(problemId)) {
                    topics.push({ id: topic.id, title: topic.title });
                }
            });
        }
        setDisplayedTopics(topics);
    }, [problemPosition, problemId]);
    
    const handleSubmitAnswer = async () => {
        if (!canSubmit || !allFieldsFilled || isSubmitting) return;
        if (!canActForStudent && cooldownSeconds > 0) return;

        setIsSubmitting(true);
        setSubmitNotice(null);

        try {
            await useCodeStore.getState().save();

            const result = await submitProblemAnswer(problemId, userAnswer, attempt, actingFor);

            if (!result) {
                throw new Error("Failed to submit answer");
            }

            if (result.status === 'wrong attempt') {
                setSubmitNotice('Эта попытка уже отправлена — возможно, в другом окне');
                if (viewedUserId != null) initializeProgress(viewedUserId);
                onReloadProblems();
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

            if (result.isCorrect !== -1) {
                updateProgressAfterSubmit(taskId, variationOrder, `lvl${levelNum}`, problemId, result.isCorrect, result);
                router.replace(
                    `/tasks/${taskId}/variations/${variationOrder}/levels/${levelNum}?problem=${problemPosition}&attempt=${attempt}`,
                    { scroll: false },
                );
            }

        } catch (error) {
            console.error("Error submitting answer:", error);
        } finally {
            setIsSubmitting(false);
        }
    };

    const renderAnswerTable = (values: string[], isReadOnly: boolean = false, isCorrectTable: boolean = false) => {
        const hasExcessiveFields = answersCount > correctAnswer.length;
        const actualAnswersCount = isCorrectTable ? correctAnswer.length : answersCount;
        const numberOfRows = Math.ceil(actualAnswersCount / 2);

        const isExcessiveCell = (index: number) => {
            if (!isCorrectTable && hasExcessiveFields) {
                return index >= correctAnswer.length;
            }
            return false;
        };
    
        const getUserCellColor = (value: string, index: number) => {
            if (!isSolved) return "";
            if ((value === "" || value === null || value === undefined) && isExcessiveCell(index)) return "";
            if (normalizeValue(value) === normalizeValue(correctAnswer[index])) return "var(--success-light)";
            return "var(--warning-light)";
        };

        if (actualAnswersCount === 1) {
            if (isReadOnly) {
                return (
                    <div 
                        className="border border-gray-800 w-full h-6 text-center text-sm flex items-center justify-center"
                        style={{
                            backgroundColor: isCorrectTable ? "var(--success-light)" : 
                                        isSolved && values[0] !== "" && isCorrectlySolved ? "var(--success-light)" :
                                        isSolved && values[0] !== "" ? "var(--warning-light)" : "",
                        }}
                    >
                        {values[0] || ""}
                    </div>
                );
            }
            return (
                <input
                    type="text"
                    value={values[0] || ""}
                    onChange={(e) => {
                        if (!answerEditable) return;
                        const newValues = [...userAnswer];
                        newValues[0] = e.target.value;
                        updateAnswer(problemId, attempt-1, newValues);
                    }}
                    className="border border-gray-800 w-full h-6 text-center text-sm focus:outline-none focus:ring-1 focus:ring-[var(--type-color)] bg-transparent hover:bg-blue-50 transition-colors"
                    placeholder="Введите ответ"
                    disabled={!answerEditable}
                    style={{
                        backgroundColor: isSolved ? getUserCellColor(values[0], 0) : ""
                    }}
                />
            );
        } else {            
            return (
                <div className="w-full px-[10px]">
                    <table className="w-full border-collapse table-fixed">
                        <tbody>
                            <tr>
                                <td className="w-8 h-6 bg-[#e7edf9] text-center text-sm font-medium border border-gray-800"/>
                                <td 
                                    className="bg-[#e7edf9] text-center text-sm font-medium border border-gray-800"
                                    style={{ width: `calc((100% - 2rem) / 2)` }}
                                >
                                    <div className="h-6 flex items-center justify-center">1</div>
                                 </td>
                                <td 
                                    className="bg-[#e7edf9] text-center text-sm font-medium border border-gray-800"
                                    style={{ width: `calc((100% - 2rem) / 2)` }}
                                >
                                    <div className="h-6 flex items-center justify-center">2</div>
                                 </td>
                             </tr>
                            
                            {Array.from({ length: numberOfRows }).map((_, rowIndex) => (
                                <tr key={`row-${rowIndex}`}>
                                    <td className="w-8 h-6 bg-[#e7edf9] text-center text-sm font-medium border border-gray-800">
                                        <div className="h-6 flex items-center justify-center">{rowIndex + 1}</div>
                                     </td>
                                   
                                    <td className="p-0 border border-gray-800">
                                        {isReadOnly ? (
                                            <div 
                                                className="w-full h-6 text-center text-sm flex items-center justify-center"
                                                style={{
                                                    backgroundColor: isCorrectTable ? "var(--success-light)" :
                                                                   isSolved && values[rowIndex * 2] === correctAnswer[rowIndex * 2] ? "var(--success-light)" :
                                                                   isSolved ? "var(--warning-light)" : "",
                                                }}
                                            >
                                                {values[rowIndex * 2] || ""}
                                            </div>
                                        ) : (
                                            <input
                                                type="text"
                                                value={values[rowIndex * 2] || ""}
                                                onChange={(e) => {
                                                    if (!answerEditable) return;
                                                    const newValues = [...userAnswer];
                                                    newValues[rowIndex * 2] = e.target.value;
                                                    updateAnswer(problemId, attempt-1, newValues);
                                                }}
                                                className="w-full h-6 text-center text-sm border-none focus:outline-none focus:ring-1 focus:ring-[var(--type-color)] bg-transparent"
                                                placeholder=""
                                                disabled={!answerEditable}
                                                style={{
                                                    backgroundColor: isSolved ? getUserCellColor(values[rowIndex * 2], rowIndex * 2) : ""
                                                }}
                                            />
                                        )}
                                     </td>
                                    
                                    {rowIndex * 2 + 1 < actualAnswersCount && (
                                        <td className="p-0 border border-gray-800">
                                            {isReadOnly ? (
                                                <div 
                                                    className="w-full h-6 text-center text-sm flex items-center justify-center"
                                                    style={{
                                                        backgroundColor: isCorrectTable ? "var(--success-light)" :
                                                                    isSolved && values[rowIndex * 2 + 1] !== "" && values[rowIndex * 2 + 1] === correctAnswer[rowIndex * 2 + 1] ? "var(--success-light)" :
                                                                    isSolved && values[rowIndex * 2 + 1] !== "" ? "var(--warning-light)" : "",
                                                    }}
                                                >
                                                    {values[rowIndex * 2 + 1] || ""}
                                                </div>
                                            ) : (
                                                <input
                                                    type="text"
                                                    value={values[rowIndex * 2 + 1] || ""}
                                                    onChange={(e) => {
                                                        if (!answerEditable) return;
                                                        const newValues = [...userAnswer];
                                                        newValues[rowIndex * 2 + 1] = e.target.value;
                                                        updateAnswer(problemId, attempt-1, newValues);
                                                    }}
                                                    className="w-full h-6 text-center text-sm border-none focus:outline-none focus:ring-1 focus:ring-[var(--type-color)] bg-transparent"
                                                    placeholder=""
                                                    disabled={!answerEditable}
                                                    style={{
                                                        backgroundColor: isSolved ? getUserCellColor(values[rowIndex * 2 + 1], rowIndex * 2 + 1) : ""
                                                    }}
                                                />
                                            )}
                                         </td>
                                    )}
                                    
                                    {rowIndex * 2 + 1 >= answersCount && (
                                        <td className="p-0 border border-gray-800 bg-gray-50"> </td>
                                    )}
                                 </tr>
                            ))}
                        </tbody>
                     </table>
                </div>
            );
        }
    };

    const requiredAnswers = answersCount || 0;
    const isTask25 = taskId === 25;
    const fieldsToCheck = isTask25 ? Math.min(2, requiredAnswers) : requiredAnswers;
    const allFieldsFilled = fieldsToCheck > 0
        ? Array.from({ length: fieldsToCheck }).every((_, i) => String(userAnswer[i] ?? '').trim() !== '')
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
            <div 
                className={`type-${taskType} h-[80px] flex rounded-t-[15px]`}
                style={{
                    backgroundColor: "var(--type-color-light)",
                }}
            >
                <div 
                    {...taskHover}
                    className="font-hyperheading w-[50px] shrink-0 h-full rounded-tl-[15px] rounded-br-[15px] flex items-center justify-center text-center leading-none"
                    style={{
                        backgroundColor: "var(--type-color)",
                        fontSize: taskLabel.length > 2 ? `${Math.max(11, Math.floor(64 / taskLabel.length))}px` : undefined,
                    }}
                >
                    {taskLabel || "?"}
                </div>
                <div className="w-full min-w-0 px-[5px] pb-[10px] flex flex-col gap-[12px]">
                    <div className="flex-1" {...taskHover}>
                        <div className="w-full h-full flex">
                            <h1 className="font-subheading w-full min-w-0 flex items-center justify-center text-center">
                                <FitText>{completionData?.tasks?.[taskId].title}</FitText>
                            </h1>
                            <div className="relative font-subheading text-[var(--progress-text)] flex items-center justify-end whitespace-nowrap tabular-nums min-w-[6ch]">
                                <ProgressValue pulse={taskPulse} digits={1} className="origin-right" />
                                <ProgressDelta pulse={taskPulse} digits={1} className="absolute left-full ml-1.5 top-1/2 -translate-y-1/2 pointer-events-none text-[12px]" />
                            </div>
                        </div>
                        <div className="flex justify-center">
                            <ProgressBar pulse={taskPulse} height={8} className="w-[90%]" />
                        </div>
                    </div>
                    <div className="flex-1" {...variationHover}>
                        <div className="flex flex-1 h-full">
                            <h2 className="font-content w-full min-w-0 flex items-center justify-center text-center">
                                <FitText>{letter ? `${letter}) ${variationTitle}` : variationTitle}</FitText>
                            </h2>
                            <div className="relative font-content text-[var(--progress-text)] flex items-center justify-end whitespace-nowrap tabular-nums min-w-[5ch]">
                                <ProgressValue pulse={variationPulse} className="origin-right" />
                                <ProgressDelta pulse={variationPulse} digits={1} className="absolute left-full ml-1.5 top-1/2 -translate-y-1/2 pointer-events-none text-[11px]" />
                            </div>
                        </div>
                        <div className="flex justify-center">
                            <ProgressBar pulse={variationPulse} height={8} className="w-[90%]" />
                        </div>
                    </div>
                </div>
            </div>
            {viewOnly && (
                <div className="p-[10px]">
                    <TopicsSelector
                        taskId={taskId}
                        variationOrder={variationOrder}
                        level={levelNum}
                        problemId={problemId}
                        onUpdate={onReloadProblems}
                        onTopicsChange={setDisplayedTopics}
                    />
                </div>
            )}

            {displayedTopics.length > 0 && (
                <ul className="p-[10px] flex flex-col gap-[10px]">
                    {displayedTopics.map(topic => (
                        <TooltipTarget
                            as="li"
                            key={topic.id}
                            subject={topicSubject(topic.id, taskId, variationOrder, topic.title, taskVariations)}
                            className={`type-${taskType} font-content p-[10px] rounded-[10px] flex justify-center items-center`}
                            style={{
                                backgroundColor: "var(--type-color-light)",
                            }}
                        >
                            {topic.title}
                        </TooltipTarget>
                    ))}
                </ul>
            )}

            <div 
                className={`type-${taskType} m-[10px] p-[10px] flex justify-between items-center rounded-[10px]`}
                style={{
                    backgroundColor: "var(--type-color-light)",
                }}
            >
                <span>Попытка номер:</span>
                <div className="flex gap-[10px] items-center">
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
                    <Link
                        className={`${attempt > 1 ? "" : "invisible"}`}
                        href={`/tasks/${taskId}/variations/${variationOrder}/levels/${levelNum}?problem=${problemPosition}&attempt=${attempt-1}`}
                    >
                        <svg
                            width="24" height="24" viewBox="0 0 42 46"
                            className={`type-${taskType}`}
                            style={{
                                fill: "var(--type-color)",
                                stroke: "var(--type-color-dark)",
                            }}
                        >
                            <path d="M6.25 29.0674C1.25004 26.1806 1.25004 18.9639 6.25 16.0771L28 3.51953C32.9999 0.632905 39.2498 4.24132 39.25 10.0146V35.1299C39.2498 40.9032 32.9999 44.5116 28 41.625L6.25 29.0674Z" strokeWidth="5"/>
                        </svg>
                    </Link>
                    <span className="tabular-nums">{attemptLabel}</span>
                    {viewOnly && attempt >= currentLastAttempt ? (
                        <button onClick={handleCreateAttempt} title="Добавить попытку" className="flex items-center justify-center w-6 h-6">
                            <Plus size={22} style={{ color: "var(--type-color-dark)" }} />
                        </button>
                    ) : (
                        <Link
                            className={`${attempt < currentLastAttempt ? "" : "invisible"}`}
                            href={`/tasks/${taskId}/variations/${variationOrder}/levels/${levelNum}?problem=${problemPosition}&attempt=${attempt+1}`}
                        >
                            <svg
                                width="24" height="24" viewBox="0 0 42 46"
                                className={`type-${taskType} transition-all duration-150 ease-in-out will-change-transform [transform:scaleX(-1)] hover:[transform:scaleX(-1)_scale(1.1)]`} style={{
                                    fill: "var(--type-color)",
                                    stroke: "var(--type-color-dark)",
                                }}
                            >
                                <path d="M6.25 29.0674C1.25004 26.1806 1.25004 18.9639 6.25 16.0771L28 3.51953C32.9999 0.632905 39.2498 4.24132 39.25 10.0146V35.1299C39.2498 40.9032 32.9999 44.5116 28 41.625L6.25 29.0674Z" strokeWidth="5"/>
                            </svg>
                        </Link>
                    )}
                </div>
            </div>

            {levelData?.controls.some(control => control.id === problemId) && (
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

            <div className="flex-1 overflow-auto">
                <div className="mt-auto p-[10px]">
                    {isSolved && !isCorrectlySolved && (
                        <div className="mb-4">
                            <h4 className="font-content text-sm mb-2">Правильный ответ:</h4>
                            {renderAnswerTable(correctAnswer, true, true)}
                        </div>
                    )}
                    
                    <div className="flex items-center justify-between pb-[10px]">
                        <h3 className="font-content">{viewOnly ? 'Ответ ученика:' : 'Ваш ответ:'}</h3>
                        {submitNotice && (
                            <span className="text-xs text-red-500 pr-3 text-right">{submitNotice}</span>
                        )}
                        {(!viewOnly || canSubmit) && (
                        <button
                            onClick={handleSubmitAnswer}
                            className={`type-${taskType} ${!isSubmitDisabled ? "interactable-element" : ""} w-[150px] p-[8px] rounded-[10px] transition-all`}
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

                    {levelLock.locked && !isSolved && (
                        <div
                            data-tooltip-id="level-lock-tooltip"
                            data-tooltip-content={
                                `Уровень ${levelNum} пока закрыт: задачи можно смотреть, но не решать.\n`
                                + `Чтобы открыть его, решите все контрольные задания уровня ${levelLock.openLevel}.\n\n`
                                + `Контрольные уровня ${levelLock.openLevel}: решено ${levelLock.controls.solved} из ${levelLock.controls.total}`
                            }
                            className="mb-2 flex items-center gap-[6px] rounded-[8px] border-2 px-2 py-1.5 text-xs font-content cursor-help"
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

                    <div className="font-muted flex justify-center items-center">
                        { submissionTime && isSolved && "Решено по мск:" } { submissionTime && !isSolved && (attempt === totalAttempts ? `Последняя попытка №${currentProblem?.lastAttempts}:` : 'Неверный ответ, отправлен по мск:') } {formatSubmissionTime(submissionTime)}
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