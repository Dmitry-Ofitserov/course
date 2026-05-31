'use client'

import { AttemptData, getLevelMedal } from "@/app/tasks/[id]/variations/[VariationOrder]/levels/[level]/page";
import { TASKS_ANSWERS_COUNT, TASKS_TYPES } from "@/lib/constants";
import { useProgressStore } from "@/lib/stores/useProgressStore";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Tooltip } from 'react-tooltip';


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
    currentLastAttempt,
    currentAttemptData,
    updateProblemsMap,
    updateAnswer,
}: {
    taskId: number,
    variationOrder: number,
    levelNum: number,
    problemPosition: number,
    problemId: number,
    attempt: number,
    currentLastAttempt: number,
    currentAttemptData: AttemptData,
    updateProblemsMap: (problemId: number, attemptPosition: number, updatedAttemptData: AttemptData) => void,
    updateAnswer: (problemId: number, attemptPosition: number, answer: string[]) => void,
}) {
    const { completionData, progressData, updateProgressAfterSubmit } = useProgressStore();
    const taskType = TASKS_TYPES[taskId];
    const [topicsWithProblem, setTopicsWithProblem] = useState<TopicInfo[]>([]);
    const levelData = completionData?.tasks?.[taskId]?.variations?.[variationOrder]?.levels?.[`lvl${levelNum}`];
    const currentProblem = levelData?.problems.find(problem => problem.id === problemId) || levelData?.controls.find(control => control.id === problemId);
    const medalType = getLevelMedal(levelNum);
    const answersCount = TASKS_ANSWERS_COUNT[taskId];
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [cooldownSeconds, setCooldownSeconds] = useState(0);

    const isSolved = currentAttemptData?.content?.correctAnswer?.length > 0;
    const correctAnswer = currentAttemptData?.content?.correctAnswer || [];
    const userAnswer = currentAttemptData?.content?.userAnswer || [];
    const submissionTime = currentAttemptData?.content?.submissionTime;

    const isLastAttempt = attempt === currentLastAttempt;
    console.log("userAnswer:", userAnswer, "correctAnswer:", correctAnswer);

    useEffect(() => {
        if (submissionTime && isLastAttempt && !isSolved) {
            const checkCooldown = () => {
                const now = new Date();
                const lastSubmission = new Date(submissionTime);
                const secondsSinceLast = Math.floor((now.getTime() - lastSubmission.getTime()) / 1000);
                const remaining = Math.max(0, 60 - secondsSinceLast);
                setCooldownSeconds(remaining);

                if (remaining > 0) {
                    const timer = setTimeout(checkCooldown, 1000);
                    return () => clearTimeout(timer);
                }
            };
            checkCooldown();
        } else {
            setCooldownSeconds(0);
        }
    }, [submissionTime, isLastAttempt, isSolved]);

    const normalizeArray = (arr: any[]): any[] => arr.map(normalizeValue);
    const isCorrectlySolved = isSolved && 
        JSON.stringify(normalizeArray(userAnswer)) === JSON.stringify(normalizeArray(correctAnswer));

    useEffect(() => {
        if (!completionData) return;

        if (!levelData) return;

        const topics: TopicInfo[] = [];
        if (levelData.topics) {
            Object.entries(levelData.topics).forEach(([topicId, topic]: [string, any]) => {
                if (topic.problems && topic.problems.includes(problemId)) {
                    topics.push({
                        id: parseInt(topicId),
                        title: topic.title,
                    })
                }
            });
        }
        setTopicsWithProblem(topics);
    }, [problemPosition, problemId]);
    
    const handleSubmitAnswer = async () => {
        if (isSolved || cooldownSeconds > 0) return;

        setIsSubmitting(true);

        try {
            const submitResponse = await fetch(`http://localhost:8000/api/problems/${problemId}/submit`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    answer: userAnswer,
                    attempt_position: attempt,
                })
            });
            
            if (!submitResponse.ok) {
                throw new Error("Failed to submit answer");
            }

            const result = await submitResponse.json();
            console.log("Answer is submitted! Here's the response:", result)

            const updatedAttemptData: AttemptData = {
                ...currentAttemptData,
                content: {
                    ...currentAttemptData?.content,
                    correctAnswer: result.answer,
                    correctSolutions: result.solutions,
                    submissionTime: result.submissionTime,
                }
            }
            console.log("updatedAttemptData:", updatedAttemptData, "problemId:", problemId, "attemptPosition:", attempt);
            updateProblemsMap(problemId, attempt-1, updatedAttemptData);

            if (result.isCorrect !== -1) {
                updateProgressAfterSubmit(taskId, variationOrder, `lvl${levelNum}`, problemId, result.isCorrect);
            }

            if (result.is_correct) {
                console.log("Answer is correct!");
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
                        if (isSolved) return;
                        const newValues = [...userAnswer];
                        newValues[0] = e.target.value;
                        updateAnswer(problemId, attempt-1, newValues);
                    }}
                    className="border border-gray-800 w-full h-6 text-center text-sm focus:outline-none focus:ring-1 focus:ring-[var(--type-color)] bg-transparent hover:bg-blue-50 transition-colors"
                    placeholder="Введите ответ"
                    disabled={isSolved}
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
                                                    if (isSolved) return;
                                                    const newValues = [...userAnswer];
                                                    newValues[rowIndex * 2] = e.target.value;
                                                    updateAnswer(problemId, attempt-1, newValues);
                                                }}
                                                className="w-full h-6 text-center text-sm border-none focus:outline-none focus:ring-1 focus:ring-[var(--type-color)] bg-transparent"
                                                placeholder=""
                                                disabled={isSolved}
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
                                                        if (isSolved) return;
                                                        const newValues = [...userAnswer];
                                                        newValues[rowIndex * 2 + 1] = e.target.value;
                                                        updateAnswer(problemId, attempt-1, newValues);
                                                    }}
                                                    className="w-full h-6 text-center text-sm border-none focus:outline-none focus:ring-1 focus:ring-[var(--type-color)] bg-transparent"
                                                    placeholder=""
                                                    disabled={isSolved}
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

    const isSubmitDisabled = isSolved || isSubmitting || cooldownSeconds > 0;

    const getButtonText = () => {
        if (isSolved) return isCorrectlySolved ? "Правильно" : "Неправильно!";
        if (cooldownSeconds > 0) return `${cooldownSeconds}с`;
        if (isSubmitting) return "Отправляем...";
        return "Отправить ответ";
    };

    return (
        <aside className="common-container bg-[var(--bg-light)] w-[300px] h-full ml-[25px] rounded-[15px] overflow-hidden flex flex-col">
            <div 
                className={`type-${taskType} h-[80px] flex`}
                style={{
                    backgroundColor: "var(--type-color-light)",
                }}
            >
                <div 
                    className="font-hyperheading w-[50px] h-full rounded-br-[15px] flex items-center justify-center"
                    style={{
                        backgroundColor: "var(--type-color)",
                    }}
                >
                    {taskId || "?"}
                </div>
                <div className="w-full px-[5px] pb-[10px] flex flex-col gap-[12px]">
                    <div className="flex-1">
                        <div className="w-full h-full flex">
                            <h1 className="font-heading w-full flex items-center justify-center">
                                {completionData?.tasks?.[taskId].title}
                            </h1>
                            <div className="font-subheading text-green-500 flex items-center justify-center">
                                {`${((progressData?.tasksProgress[taskId].progress || 0) * 100).toFixed(1)}%`}
                            </div>
                        </div>
                        <div className="flex justify-center">
                            <div className="w-[90%] h-[5px] bg-gray-300 rounded">
                                <div 
                                    className="h-full bg-[var(--success-dark)] rounded" 
                                    style={{ width: `${(progressData?.tasksProgress[taskId].progress || 0) * 100}%` }} 
                                />
                            </div>
                        </div>
                    </div>
                    <div className="flex-1">
                        <div className="flex flex-1 h-full">
                            <h2 className="font-subheading w-full flex items-center justify-center">
                                {completionData?.tasks?.[taskId].variations[variationOrder].title}
                            </h2>
                            <div className="font-content text-green-500 flex items-center justify-center">
                                {`${((progressData?.tasksProgress[taskId].variationsProgress[variationOrder] || 0) * 100).toFixed(0)}%`}
                            </div>
                        </div>
                        <div className="flex justify-center">
                            <div className="w-[90%] h-[4px] bg-gray-300 rounded">
                                <div 
                                    className="h-full bg-[var(--success-dark)] rounded" 
                                    style={{ width: `${(progressData?.tasksProgress[taskId].variationsProgress[variationOrder] || 0) * 100}%` }} 
                                />
                            </div>
                        </div>
                    </div>
                </div>
            </div>
            {topicsWithProblem.length > 0 && (
                <ul className="p-[10px] border-1 flex flex-col gap-[10px]">
                    {topicsWithProblem.map(topic => (
                        <li 
                            key={topic.id} 
                            className={`type-${taskType} font-content p-[10px] rounded-[10px] flex justify-center items-center`}
                            style={{
                                backgroundColor: "var(--type-color-light)",
                            }}
                        >
                            {topic.title}
                        </li>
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
                    {attempt}
                    <Link
                        className={`${attempt < currentLastAttempt ? "" : "invisible"}`}
                        href={`/tasks/${taskId}/variations/${variationOrder}/levels/${levelNum}?problem=${problemPosition}&attempt=${attempt+1}`}
                    >
                        <svg
                            width="24" height="24" viewBox="0 0 42 46"
                            className={`type-${taskType} transition-all duration-150 ease-in-out will-change-transform [transform:scaleX(-1)] hover:[transform:scaleX(-1)_scale(1.1)]`}                            style={{
                                fill: "var(--type-color)",
                                stroke: "var(--type-color-dark)",
                            }}
                        >
                            <path d="M6.25 29.0674C1.25004 26.1806 1.25004 18.9639 6.25 16.0771L28 3.51953C32.9999 0.632905 39.2498 4.24132 39.25 10.0146V35.1299C39.2498 40.9032 32.9999 44.5116 28 41.625L6.25 29.0674Z" strokeWidth="5"/>
                        </svg>
                    </Link>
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

            <div className="border-2 flex-1 overflow-auto">
                <div className="mt-auto p-[10px] border-1">
                    {isSolved && !isCorrectlySolved && (
                        <div className="mb-4">
                            <h4 className="font-content text-sm mb-2">Правильные ответы:</h4>
                            {renderAnswerTable(correctAnswer, true, true)}
                        </div>
                    )}
                    
                    <div className="flex items-center justify-between pb-[10px]">
                        <h3 className="font-content">Ваш ответ:</h3>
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
                                cursor: (isSolved || isSubmitting) ? "default" : "pointer",
                                opacity: cooldownSeconds > 0 ? 0.6 : 1,
                            }}
                            disabled={isSubmitDisabled}
                        >
                            {getButtonText()}
                        </button>
                    </div>

                    {renderAnswerTable(userAnswer, false, false)}

                    <div className="font-muted flex justify-center items-center">
                        { submissionTime && isSolved && "Решено по мск:" } { submissionTime && !isSolved && `Последняя попытка №${currentProblem?.lastAttempts}:` } {formatSubmissionTime(submissionTime)}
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

        </aside>
    )
}