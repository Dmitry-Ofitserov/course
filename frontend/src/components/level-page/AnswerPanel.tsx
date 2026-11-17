'use client'

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronUp, House, Lock } from 'lucide-react';
import { Tooltip } from 'react-tooltip';
import { AttemptData } from '@/lib/utils/level';
import { useLevelLock } from '@/lib/stores/useLevelLock';
import { useTooltipStore } from '@/lib/stores/useTooltipStore';
import { requiredAnswerCells, taskAnswersCount } from '@/lib/utils/tasks';
import { useProgressStore } from '@/lib/stores/useProgressStore';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import { useCodeStore } from '@/lib/stores/useCodeStore';
import { submitProblemAnswer } from '@/lib/utils/api';
import { useViewedUserId } from '@/lib/stores/useViewStore';
import { useAnswerCounts } from '@/lib/stores/useAnswerCounts';
import { useAnswerCooldown, waitText } from '@/lib/stores/useAnswerCooldown';
import { useHomeworkFlags, useHomeworkStore } from '@/lib/stores/useHomeworkStore';
import { useSolveLayout } from '@/lib/stores/useSolveLayout';
import { HoldButton, useHold } from '@/components/board/WidgetParts';
import { useProblemPlace } from './problemLocation';
import AnswerTable, { sameAnswerValues, sameCell } from './AnswerTable';
import Grip from './Grip';

const WIDE_TABLES = 630;
const SIDE = 124;
const DEFAULT_TABLE_HEIGHT = 236;

function formatSubmissionTime(dateString: string | null): string {
    if (!dateString) return '';
    const date = new Date(dateString);
    date.setHours(date.getHours() + 3);
    return date.toLocaleString('ru-RU', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
    });
}

function Notice({ icon, children, tooltip }: { icon: ReactNode; children: ReactNode; tooltip?: string }) {
    return (
        <div
            data-tooltip-id={tooltip ? 'level-lock-tooltip' : undefined}
            data-tooltip-content={tooltip}
            className="flex items-center gap-[6px] rounded-[8px] border-2 px-2 py-1 text-xs font-content"
            style={{ backgroundColor: 'var(--warning-light)', borderColor: 'var(--warning)', color: 'var(--text)' }}
        >
            <span className="shrink-0" style={{ color: 'var(--warning)' }}>{icon}</span>
            <span>{children}</span>
        </div>
    );
}

export default function AnswerPanel({
    taskId,
    variationOrder,
    levelNum,
    problemPosition,
    problemId,
    attempt,
    totalAttempts,
    currentAttemptData,
    updateProblemsMap,
    updateAnswer,
    onReloadProblems,
}: {
    taskId: number;
    variationOrder: number;
    levelNum: number;
    problemPosition: number;
    problemId: number;
    attempt: number;
    totalAttempts: number;
    currentAttemptData: AttemptData;
    updateProblemsMap: (problemId: number, attemptPosition: number, updatedAttemptData: AttemptData) => void;
    updateAnswer: (problemId: number, attemptPosition: number, answer: string[]) => void;
    onReloadProblems: () => void;
}) {
    const answerCounts = useAnswerCounts();
    const { completionData, updateProgressAfterSubmit, initializeProgress } = useProgressStore();
    const viewOnly = useAuthStore((s) => s.user?.role === 'teacher');
    const viewedUserId = useViewedUserId();
    const actingFor = viewOnly ? viewedUserId : null;
    const place = useProblemPlace();
    const hold = useHold();
    const hidden = place.secret;
    const { answerHeight, answerOpen, set: setLayout } = useSolveLayout();
    const [wrongShake, setWrongShake] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [cooldownSeconds, setCooldownSeconds] = useState(0);
    const [submitNotice, setSubmitNotice] = useState<string | null>(null);
    const [shownTable, setShownTable] = useState<'own' | 'correct'>('own');
    const [width, setWidth] = useState(0);
    const panelRef = useRef<HTMLDivElement>(null);
    const scrollRef = useRef<HTMLDivElement>(null);
    const drag = useRef<{ start: number; scale: number } | null>(null);
    const cooldownLimit = useAnswerCooldown();

    const levelData = completionData?.tasks?.[taskId]?.variations?.[variationOrder]?.levels?.[`lvl${levelNum}`];
    const currentProblem = levelData?.problems.find((p) => p.id === problemId) || levelData?.controls.find((p) => p.id === problemId);
    const answersCount = taskAnswersCount(taskId, answerCounts);

    const isSolved = currentAttemptData?.content?.correctAnswer?.length > 0;
    const correctAnswer: unknown[] = currentAttemptData?.content?.correctAnswer || [];
    const userAnswer: string[] = currentAttemptData?.content?.userAnswer || [];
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
    const ownReadOnly = (viewOnly && !answerEditable) || levelLock.locked || waitsForHomework || (!viewOnly && isSolved);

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

    useEffect(() => { setShownTable('own'); }, [problemId, attempt]);

    useLayoutEffect(() => {
        const panel = panelRef.current;
        if (!panel) return;
        const observer = new ResizeObserver(() => setWidth(panel.offsetWidth));
        observer.observe(panel);
        setWidth(panel.offsetWidth);
        return () => observer.disconnect();
    }, [answersCount]);

    const isCorrectlySolved = isSolved && sameAnswerValues(userAnswer, correctAnswer);
    const holdToReveal = place.embedded && viewOnly && isSolved;
    const correctShown = isSolved && (!holdToReveal || hold.held);

    const requiredCells = requiredAnswerCells(taskId, answersCount || 0);
    const allFieldsFilled = requiredCells.length > 0
        ? requiredCells.every((i) => String(userAnswer[i] ?? '').trim() !== '')
        : userAnswer.length > 0 && userAnswer.every((v) => String(v ?? '').trim() !== '');

    const isSubmitDisabled = canActForStudent
        ? (!canSubmit || isSubmitting || !allFieldsFilled)
        : (isSolved || levelLock.locked || waitsForHomework || isSubmitting || cooldownSeconds > 0 || !allFieldsFilled);

    const goAttempt = (position: number) => {
        place.go({ attempt: position }, true);
        place.changed();
    };

    const handleSubmitAnswer = async () => {
        if (!canSubmit || !allFieldsFilled || isSubmitting) return;
        if (!canActForStudent && cooldownSeconds > 0) return;

        setIsSubmitting(true);
        setSubmitNotice(null);

        try {
            if (!place.embedded) await useCodeStore.getState().save();

            const result = await submitProblemAnswer(problemId, userAnswer, attempt, actingFor);
            if (!result) throw new Error('Failed to submit answer');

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
                },
            };
            updateProblemsMap(problemId, attempt - 1, updatedAttemptData);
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
            console.error('Error submitting answer:', error);
        } finally {
            setIsSubmitting(false);
        }
    };

    const buttonText = () => {
        if (canActForStudent) return isSubmitting ? 'Отправляем...' : 'Отправить за ученика';
        if (isSolved) return isCorrectlySolved ? 'Правильно' : 'Неправильно!';
        if (levelLock.locked) return 'Уровень закрыт';
        if (waitsForHomework) return 'Ждёт дз';
        if (cooldownSeconds > 0) return `${cooldownSeconds}с`;
        if (isSubmitting) return 'Отправляем...';
        return 'Отправить ответ';
    };

    const showButton = !viewOnly || canSubmit;
    const dimmed = cooldownSeconds > 0 || !allFieldsFilled || waitsForHomework || (levelLock.locked && !isSolved);
    const buttonStyle = isSolved && !canActForStudent
        ? {
            backgroundColor: isCorrectlySolved ? 'var(--success-light)' : 'var(--warning-light)',
            border: `1px solid ${isCorrectlySolved ? 'var(--success-dark)' : 'var(--warning-dark)'}`,
            color: 'var(--text)',
        }
        : { backgroundColor: 'var(--teal)', color: 'white', opacity: dimmed ? 0.5 : 1 };
    const submitButton = (className: string) => (
        <button
            onClick={handleSubmitAnswer}
            disabled={isSubmitDisabled}
            className={`${className} font-medium whitespace-nowrap ${isSubmitDisabled ? 'cursor-default' : 'cursor-pointer hover:brightness-95'}`}
            style={buttonStyle}
        >
            {buttonText()}
        </button>
    );

    const submittedText = !hidden && submissionTime
        ? `${isSolved ? 'Решено по мск:' : attempt === totalAttempts ? `Последняя попытка №${currentProblem?.lastAttempts}:` : 'Неверный ответ, отправлен по мск:'} ${formatSubmissionTime(submissionTime)}`
        : null;

    const notices = (
        <>
            {submitNotice && <div className="text-xs text-red-500">{submitNotice}</div>}
            {levelLock.locked && !isSolved && hidden && (
                <Notice icon={<Lock size={14} />}>Эта задача пока закрыта</Notice>
            )}
            {levelLock.locked && !isSolved && !hidden && (
                <Notice
                    icon={<Lock size={14} />}
                    tooltip={
                        `Уровень ${levelNum} пока закрыт: задачи можно смотреть, но не решать.\n`
                        + `Чтобы открыть его, решите все контрольные задания уровня ${levelLock.openLevel}.\n\n`
                        + `Контрольные уровня ${levelLock.openLevel}: решено ${levelLock.controls.solved} из ${levelLock.controls.total}`
                    }
                >
                    Уровень {levelNum} закрыт. Решите контрольные уровня {levelLock.openLevel} ({levelLock.controls.solved}/{levelLock.controls.total})
                </Notice>
            )}
            {waitsForHomework && !levelLock.locked && (
                <Notice icon={<House size={14} />}>
                    Задача задана на дом: пока она не решена, отвечать можно только на попытку {homeworkAttempt}
                </Notice>
            )}
        </>
    );
    const hasNotices = !!submitNotice || (levelLock.locked && !isSolved) || (waitsForHomework && !levelLock.locked);

    const lockTooltip = (
        <Tooltip
            id="level-lock-tooltip"
            place="top"
            className="!p-0 !bg-transparent !border-none !shadow-none z-50"
            render={({ content }) => (
                <div
                    className="font-content border-2 rounded-[10px] p-[8px] max-w-[280px] text-center whitespace-pre-line"
                    style={{ backgroundColor: 'var(--warning-light)', borderColor: 'var(--warning)', color: 'black' }}
                >
                    {content}
                </div>
            )}
        />
    );

    const caption = (text: string, muted: boolean, extra?: ReactNode) => (
        <div className={`mb-[2px] min-h-[14px] flex items-center gap-1.5 text-[11px] font-semibold leading-none ${muted ? 'text-[var(--text-muted)]' : 'text-gray-700'}`}>
            {text}
            {extra}
        </div>
    );
    const ownCaption = viewOnly ? 'Ответ ученика' : 'Ваш ответ';

    if (answersCount <= 1) {
        const own = userAnswer[0] == null ? '' : String(userAnswer[0]);
        const ownTint = isSolved && own !== '' ? (isCorrectlySolved ? 'var(--success-light)' : 'var(--warning-light)') : undefined;
        const ownBorder = isSolved && own !== '' ? (isCorrectlySolved ? 'var(--success-dark)' : 'var(--warning-dark)') : '#d1d5db';
        const field = 'h-[28px] border px-[9px] text-[13px] font-medium flex items-center';
        return (
            <div ref={panelRef} data-e2e="answer-panel" className="shrink-0 border-t border-[#c3c9d3]">
                {hasNotices && <div className="px-2.5 pt-1.5 flex flex-col gap-1">{notices}</div>}
                <div className="px-2.5 pt-[5px] pb-[7px] flex items-end justify-end gap-3.5">
                    <span data-e2e="submission-time" className="min-w-0 flex-1 self-center text-[11.5px] leading-tight text-[var(--text-muted)]">{submittedText}</span>
                    <div className="shrink-0">
                        {caption('Правильный ответ', !correctShown, holdToReveal ? <HoldButton hold={hold} /> : null)}
                        <div
                            className={`${field} w-[100px] justify-center rounded-[6px] ${correctShown ? '' : 'border-dashed bg-[#f6f6f6]'}`}
                            style={correctShown ? { backgroundColor: 'var(--success-light)', borderColor: 'var(--success-dark)' } : { borderColor: '#d1d5db' }}
                        >
                            {correctShown ? String(correctAnswer[0] ?? '') : ''}
                        </div>
                    </div>
                    <div className="shrink-0">
                        {caption(ownCaption, false)}
                        <div className={`flex ${wrongShake ? 'answer-wrong' : ''}`}>
                            {ownReadOnly ? (
                                <div
                                    className={`${field} w-[190px] ${showButton ? 'rounded-l-[6px]' : 'rounded-[6px]'}`}
                                    style={{ backgroundColor: ownTint ?? 'white', borderColor: ownBorder }}
                                >
                                    {own}
                                </div>
                            ) : (
                                <input
                                    type="text"
                                    value={own}
                                    onChange={(e) => updateAnswer(problemId, attempt - 1, [e.target.value])}
                                    onKeyDown={(e) => { if (e.key === 'Enter') handleSubmitAnswer(); }}
                                    placeholder="Введите ответ"
                                    className={`${field} w-[190px] bg-white outline-none focus:border-[var(--teal)] ${showButton ? 'rounded-l-[6px]' : 'rounded-[6px]'}`}
                                    style={{ borderColor: '#d1d5db' }}
                                />
                            )}
                            {showButton && submitButton('h-[28px] px-[14px] text-[13px] rounded-r-[6px]')}
                        </div>
                    </div>
                </div>
                {lockTooltip}
            </div>
        );
    }

    const filled = userAnswer.filter((v) => String(v ?? '').trim() !== '').length;
    const compared = Math.max(correctAnswer.length, answersCount);
    const matched = Array.from({ length: compared }, (_, i) => i).filter((i) => sameCell(userAnswer[i], correctAnswer[i])).length;
    const wide = width >= WIDE_TABLES;
    const tabsMode = !wide && correctShown;
    const showCorrect = tabsMode && shownTable === 'correct';
    const tableHeight = answerHeight ?? DEFAULT_TABLE_HEIGHT;

    const ownTable = (columnWidth: number) => (
        <div className={wrongShake ? 'answer-wrong' : ''}>
            <AnswerTable
                count={answersCount}
                values={userAnswer}
                correct={correctAnswer}
                solved={isSolved}
                readOnly={ownReadOnly}
                editable={answerEditable}
                columnWidth={columnWidth}
                onChange={(next) => updateAnswer(problemId, attempt - 1, next)}
            />
        </div>
    );
    const correctTable = (columnWidth: number) => (
        <div className={correctShown ? '' : 'opacity-40 pointer-events-none'} aria-hidden={!correctShown}>
            <AnswerTable
                count={answersCount}
                values={correctShown ? correctAnswer : []}
                correct={correctAnswer}
                solved
                readOnly
                correctTable={correctShown}
                columnWidth={columnWidth}
            />
        </div>
    );

    return (
        <>
            {answerOpen && (
                <Grip
                    axis="y"
                    title="Потяните, чтобы изменить высоту таблицы. Двойной щелчок сбрасывает"
                    onStart={() => {
                        const box = scrollRef.current;
                        if (!box) return;
                        drag.current = { start: box.offsetHeight, scale: box.getBoundingClientRect().height / (box.offsetHeight || 1) };
                    }}
                    onDrag={(delta) => {
                        const d = drag.current;
                        if (!d) return;
                        setLayout({ answerHeight: Math.round(Math.max(80, Math.min(520, d.start - delta / (d.scale || 1)))) });
                    }}
                    onReset={() => setLayout({ answerHeight: null })}
                />
            )}
            <div ref={panelRef} data-e2e="answer-panel" className="shrink-0 flex flex-col border-t border-[#c3c9d3] bg-white">
                <div className="shrink-0 flex items-center gap-3 px-2.5 py-1.5 text-[12px] font-medium text-white" style={{ backgroundColor: 'var(--navy)' }}>
                    <span className="tabular-nums">заполнено <b className="font-bold">{filled}</b> из {answersCount}</span>
                    <span className="flex-1 text-center truncate">
                        {isSolved ? 'Ответ' : viewOnly ? 'Ответ ученика' : 'Введите или скопируйте свой ответ в поля таблицы'}
                    </span>
                    {correctShown && !isCorrectlySolved && <span className="tabular-nums">совпало {matched} из {compared}</span>}
                    {holdToReveal && <HoldButton hold={hold} />}
                    <button
                        type="button"
                        onClick={() => setLayout({ answerOpen: !answerOpen })}
                        title={answerOpen ? 'Свернуть таблицу' : 'Развернуть таблицу'}
                        aria-label={answerOpen ? 'Свернуть таблицу' : 'Развернуть таблицу'}
                        className="w-[22px] h-[22px] grid place-items-center rounded-[7px] border-[1.5px] border-white/40"
                    >
                        {answerOpen ? <ChevronDown size={12} strokeWidth={3} /> : <ChevronUp size={12} strokeWidth={3} />}
                    </button>
                </div>
                {hasNotices && <div className="shrink-0 px-2.5 py-1.5 flex flex-col gap-1 border-b border-[#e5e7eb]">{notices}</div>}
                {answerOpen && tabsMode && (
                    <div className="shrink-0 flex border-b border-[#d1d5db] bg-[#f3f4f6]">
                        {(['own', 'correct'] as const).map((key) => (
                            <button
                                key={key}
                                type="button"
                                onClick={() => setShownTable(key)}
                                className={`flex-1 px-2.5 py-[7px] text-[13px] font-semibold border-b-[3px] ${shownTable === key ? 'bg-white text-black border-[var(--teal)]' : 'text-gray-500 border-transparent'}`}
                            >
                                {key === 'own' ? ownCaption : 'Правильный ответ'}
                            </button>
                        ))}
                    </div>
                )}
                {answerOpen && (
                    <div className="flex min-h-0">
                        <div ref={scrollRef} className="flex-1 min-w-0 overflow-y-auto thin-scroll flex justify-center" style={{ maxHeight: tableHeight }}>
                            {wide ? (
                                <div className="flex gap-5 items-start px-2.5">
                                    <div>
                                        <div className={`mt-2 text-center text-[12px] font-semibold leading-none ${correctShown ? 'text-gray-700' : 'text-[var(--text-muted)]'}`}>Правильный ответ</div>
                                        {correctTable(100)}
                                    </div>
                                    <div>
                                        <div className="mt-2 text-center text-[12px] font-semibold leading-none text-gray-700">{ownCaption}</div>
                                        {ownTable(100)}
                                    </div>
                                </div>
                            ) : showCorrect ? correctTable(140) : ownTable(140)}
                        </div>
                        <div className="shrink-0 p-2 flex flex-col gap-2 border-l border-[#e5e7eb] bg-[#fafbfc]" style={{ width: SIDE }}>
                            {answerEditable && !isSolved && (
                                <button
                                    type="button"
                                    onClick={() => updateAnswer(problemId, attempt - 1, [])}
                                    disabled={filled === 0}
                                    className="h-[28px] rounded-[6px] border border-[var(--teal)] bg-white text-[12.5px] font-medium text-[var(--teal)] disabled:opacity-40"
                                >
                                    Очистить
                                </button>
                            )}
                            {showButton && submitButton('h-[28px] px-1 rounded-[6px] text-[12.5px]')}
                            {submittedText && (
                                <span data-e2e="submission-time" className="text-[11px] leading-tight text-[var(--text-muted)]">{submittedText}</span>
                            )}
                        </div>
                    </div>
                )}
                {!answerOpen && showButton && (
                    <div className="px-2.5 py-1.5 flex justify-end">{submitButton('h-[28px] px-[14px] rounded-[6px] text-[13px]')}</div>
                )}
                {lockTooltip}
            </div>
        </>
    );
}
