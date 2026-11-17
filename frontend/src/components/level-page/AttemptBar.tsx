'use client'

import { Eye, EyeOff, Plus, ChevronsLeft, ChevronsRight, RotateCcw, Trash2 } from 'lucide-react';
import { Tooltip } from 'react-tooltip';
import { AttemptData, getLevelMedal, variationLayerShown, variationLetter } from '@/lib/utils/level';
import { useProgressStore } from '@/lib/stores/useProgressStore';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import { useViewedUserId } from '@/lib/stores/useViewStore';
import { setVariationHidden, createAttempt, moveAttempt, deleteAttempt, resetProblemAttempt } from '@/lib/utils/api';
import { taskIdOf } from '@/lib/utils/tasks';
import { confirmLeave } from '@/lib/utils/leaveGuard';
import { ProblemLink, typeClassOf, useProblemPlace } from './problemLocation';

const ARROW = 'M6.25 29.0674C1.25004 26.1806 1.25004 18.9639 6.25 16.0771L28 3.51953C32.9999 0.632905 39.2498 4.24132 39.25 10.0146V35.1299C39.2498 40.9032 32.9999 44.5116 28 41.625L6.25 29.0674Z';

const CONTROL_HINT = 'Решите все контрольные задания, чтобы завершить уровень.\nЧтобы увидеть ответы и решения контрольных заданий, сначала решите обычные задания.';

export function problemLabelOf(
    variations: Parameters<typeof variationLetter>[0],
    taskId: number,
    variationOrder: number,
    levelNum: number,
    problemPosition: number,
): string {
    const letter = variationLayerShown(variations, variationOrder) ? variationLetter(variations, variationOrder) : null;
    return [taskIdOf(taskId), letter, levelNum, problemPosition].filter((part) => part != null && part !== '').join('.');
}

export default function AttemptBar({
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
    onReloadProblems,
}: {
    taskId: number;
    variationOrder: number;
    levelNum: number;
    problemPosition: number;
    problemId: number | undefined;
    attempt: number;
    attemptLabel: string;
    currentLastAttempt: number;
    totalAttempts: number;
    currentAttemptData: AttemptData;
    onReloadProblems: () => void;
}) {
    const place = useProblemPlace();
    const completionData = useProgressStore((s) => s.completionData);
    const initializeProgress = useProgressStore((s) => s.initializeProgress);
    const isTeacher = useAuthStore((s) => s.user?.role === 'teacher');
    const viewedUserId = useViewedUserId();
    const actingFor = isTeacher ? viewedUserId : null;
    const variations = completionData?.tasks?.[taskId]?.variations;
    const levelData = variations?.[variationOrder]?.levels?.[`lvl${levelNum}`];
    const currentProblem = levelData?.problems.find((p) => p.id === problemId) || levelData?.controls.find((p) => p.id === problemId);
    const isControl = !!levelData?.controls.some((p) => p.id === problemId);
    const medal = getLevelMedal(levelNum);
    const typeClass = typeClassOf(place, taskId);
    const studentProgress = currentProblem?.progress ?? 0;
    const submissionTime = currentAttemptData?.content?.submissionTime;
    const canReset = isTeacher && actingFor != null && (!!submissionTime || attempt < studentProgress);

    const goAttempt = (position: number) => {
        place.go({ attempt: position }, true);
        place.changed();
    };

    const toggleHidden = async () => {
        if (!currentAttemptData?.id) return;
        await setVariationHidden(currentAttemptData.id, !currentAttemptData.is_hidden);
        onReloadProblems();
        place.changed();
    };

    const create = async () => {
        if (!problemId || !confirmLeave()) return;
        await createAttempt(problemId);
        onReloadProblems();
        goAttempt(currentLastAttempt + 1);
    };

    const move = async (direction: 'up' | 'down') => {
        if (!currentAttemptData?.id) return;
        const result = await moveAttempt(currentAttemptData.id, direction);
        if (!result.ok) {
            window.alert(result.error);
            return;
        }
        onReloadProblems();
        goAttempt(result.data.position);
    };

    const remove = async () => {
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

    const reset = async () => {
        if (!problemId || actingFor == null) return;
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

    const tool = 'text-gray-600 hover:text-black disabled:opacity-30 disabled:pointer-events-none';
    const arrowSvg = (flip: boolean) => (
        <svg
            width="22" height="22" viewBox="0 0 42 46"
            className={`${typeClass} ${flip ? '[transform:scaleX(-1)]' : ''}`}
            style={{ fill: 'var(--type-color)', stroke: 'var(--type-color-dark)' }}
        >
            <path d={ARROW} strokeWidth="5" />
        </svg>
    );

    return (
        <div className="flex items-center gap-3 shrink-0">
            {isControl && (
                <span
                    data-tooltip-id="control-info-tooltip"
                    data-tooltip-content={CONTROL_HINT}
                    className="h-[24px] px-2 flex items-center rounded-[8px] border-2 text-[12.5px] font-medium cursor-default whitespace-nowrap"
                    style={{ backgroundColor: `var(--${medal}-light)`, borderColor: `var(--${medal}-dark)` }}
                >
                    Контрольная
                </span>
            )}
            {isTeacher && currentAttemptData?.id && (
                <span className="flex items-center gap-2">
                    {canReset && (
                        <button onClick={reset} title="Сбросить попытку ученику: убрать ответ, отметку о решении и прогресс" className="text-gray-600 hover:text-orange-600">
                            <RotateCcw size={16} />
                        </button>
                    )}
                    <button
                        onClick={toggleHidden}
                        title={currentAttemptData.is_hidden ? 'Показать студентам' : 'Скрыть от студентов'}
                        className={tool}
                        style={{ opacity: currentAttemptData.is_hidden ? 0.6 : 1 }}
                    >
                        {currentAttemptData.is_hidden ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                    <button onClick={() => move('up')} disabled={attempt <= 1} title="Переместить попытку раньше" className={tool}>
                        <ChevronsLeft size={16} />
                    </button>
                    <button onClick={() => move('down')} disabled={attempt >= currentLastAttempt} title="Переместить попытку позже" className={tool}>
                        <ChevronsRight size={16} />
                    </button>
                    <button onClick={remove} disabled={currentLastAttempt <= 1} title="Удалить попытку" className={`${tool} hover:text-red-600`}>
                        <Trash2 size={16} />
                    </button>
                </span>
            )}
            <span data-e2e="attempt-switch" className="flex items-center gap-1.5 text-[14px]">
                <ProblemLink
                    className={`flex ${attempt > 1 ? '' : 'invisible'}`}
                    to={{ problem: problemPosition, attempt: attempt - 1 }}
                    label="Предыдущая попытка"
                >
                    {arrowSvg(false)}
                </ProblemLink>
                <span className="font-semibold tabular-nums min-w-[3ch] text-center" title="Попытка">{attemptLabel}</span>
                {isTeacher && attempt >= currentLastAttempt && (!place.embedded || attempt >= totalAttempts) ? (
                    <button onClick={create} title="Добавить попытку" className="flex items-center justify-center w-[22px] h-[22px]">
                        <Plus size={20} style={{ color: 'var(--type-color-dark)' }} />
                    </button>
                ) : (
                    <ProblemLink
                        className={`flex ${attempt < currentLastAttempt ? '' : 'invisible'}`}
                        to={{ problem: problemPosition, attempt: attempt + 1 }}
                        label="Следующая попытка"
                    >
                        {arrowSvg(true)}
                    </ProblemLink>
                )}
            </span>
            <span className="font-mono font-semibold text-[14px] tracking-[-0.02em] whitespace-nowrap" data-e2e="problem-number">
                {problemLabelOf(variations, taskId, variationOrder, levelNum, problemPosition)}
            </span>
            <Tooltip
                id="control-info-tooltip"
                place="bottom"
                className="!p-0 !bg-transparent !border-none !shadow-none z-50"
                render={({ content }) => (
                    <div
                        className="font-content border-2 rounded-[10px] p-[8px] max-w-[280px] text-center whitespace-pre-line"
                        style={{ backgroundColor: `var(--${medal}-light)`, borderColor: `var(--${medal})`, color: 'black' }}
                    >
                        {content}
                    </div>
                )}
            />
        </div>
    );
}
