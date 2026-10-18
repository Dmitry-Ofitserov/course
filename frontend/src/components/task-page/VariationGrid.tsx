'use client';
import { useState, type ReactNode } from 'react';
import { useProgressStore } from '@/lib/stores/useProgressStore';
import { useProgressPulse } from '@/lib/utils/progressPulse';
import { ProgressBar, ProgressDelta, ProgressValue } from '@/components/ProgressBar';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import { useViewedUserId } from '@/lib/stores/useViewStore';
import { useHomeworkFlags } from '@/lib/stores/useHomeworkStore';
import { setNodeHidden, createVariation, deleteVariation, renameVariation } from '@/lib/utils/api';
import Medal from '@/components/Medal';
import { levelComplete } from '@/lib/utils/progressCalculator';
import { firstUnsolvedPosition as getFirstUnsolvedPosition, variationLetter } from '@/lib/utils/level';
import TooltipTarget from '@/components/tooltips/TooltipTarget';
import { topicSubject, variationSubject } from '@/lib/utils/tooltips';
import { Eye, EyeOff, Pencil, Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import FitText from '@/components/FitText';

type LevelItem = { id: number; solvedAttempt: number };

function getLevelItems(level: any): LevelItem[] {
    return [...(level?.problems || []), ...(level?.controls || [])];
}

function getFirstUnsolvedTopicPosition(topic: any, level: any): number {
    const items = getLevelItems(level);
    const topicIds = new Set<number>(topic?.problems || []);
    let firstUnsolved: number | null = null;
    let lastPosition = 1;
    items.forEach((item, index) => {
        if (!topicIds.has(item.id)) return;
        lastPosition = index + 1;
        if (firstUnsolved === null && !(item.solvedAttempt > 0)) {
            firstUnsolved = index + 1;
        }
    });
    return firstUnsolved ?? lastPosition;
}

function VariationMeter({
    value,
    resetKey,
    hideValue = false,
    children,
}: {
    value: number;
    resetKey: number | null;
    hideValue?: boolean;
    children: ReactNode;
}) {
    const pulse = useProgressPulse(value, resetKey);
    return (
        <>
            <div className="flex items-center px-[10px] gap-2">
                {children}
                {!hideValue && (
                    <div className="relative shrink-0 flex items-center justify-end text-white/90 font-semibold whitespace-nowrap tabular-nums min-w-[6.5ch]">
                        <span className="absolute right-full mr-1.5">
                            <ProgressDelta pulse={pulse} digits={1} className="progress-delta-on-dark text-[12px]" />
                        </span>
                        <ProgressValue pulse={pulse} digits={1} onDark className="origin-right" />
                    </div>
                )}
            </div>
            <div className="flex justify-center">
                <ProgressBar pulse={pulse} height={8} className="w-[90%]" />
            </div>
        </>
    );
}

export default function VariationGrid({ 
    taskId, 
    taskType,
    taskTitle,
}: {
    taskId: number,
    taskType: string,
    taskTitle?: string,
}) {
    const { completionData, progressData, initializeProgress } = useProgressStore();
    const isTeacher = useAuthStore((s) => s.user?.role === 'teacher');
    const effectiveUserId = useViewedUserId();
    const { hasInVariation, hasInLevel } = useHomeworkFlags(effectiveUserId);
    const variations = completionData?.tasks?.[taskId]?.variations || {};
    const variationKeys = Object.keys(variations).sort((a, b) => parseInt(a) - parseInt(b));

    const toggleVariationHidden = async (variationId: number | undefined, is_hidden: boolean) => {
        if (variationId == null) return;
        await setNodeHidden(variationId, !is_hidden);
        if (effectiveUserId != null) await initializeProgress(effectiveUserId);
    };

    const [renaming, setRenaming] = useState<{ id: number; title: string } | null>(null);
    const [savingTitle, setSavingTitle] = useState(false);

    const saveTitle = async () => {
        if (!renaming || savingTitle) return;
        const current = Object.values(variations).find((v: any) => v?.id === renaming.id) as { title?: string } | undefined;
        if (renaming.title.trim() === (current?.title ?? '').trim()) {
            setRenaming(null);
            return;
        }
        setSavingTitle(true);
        const result = await renameVariation(renaming.id, renaming.title);
        if (result.ok && effectiveUserId != null) await initializeProgress(effectiveUserId);
        setSavingTitle(false);
        if (!result.ok) {
            window.alert(result.error);
            return;
        }
        setRenaming(null);
    };

    const handleCreateVariation = async () => {
        await createVariation(taskId, undefined, taskTitle);
        if (effectiveUserId != null) await initializeProgress(effectiveUserId);
    };

    const handleDeleteVariation = async (variationId: number | undefined) => {
        if (variationId == null) return;
        if (!window.confirm('Удалить вариацию вместе со всеми заданиями? Действие необратимо.')) return;
        await deleteVariation(variationId);
        if (effectiveUserId != null) await initializeProgress(effectiveUserId);
    };
    
    if (variationKeys.length === 0 && !isTeacher) {
        return (
            <div className="text-center py-8 text-gray-500">
                Вариаций пока нет
            </div>
        );
    }

    return (
        <div className="flex justify-center items-stretch gap-[40px] px-4">
            {variationKeys.length > 0 && (
            <div
                className={`type-${taskType} grid`}
                style={{
                    gridTemplateColumns: `repeat(${variationKeys.length}, 450px)`,
                    columnGap: '40px',
                    rowGap: '15px',
                }}
            >
            {variationKeys.map((variationKey, colIndex) => {
                const variation = variations[variationKey];
                const levels = variation?.levels || {};
                const letter = variationLetter(variations, variationKey);
                const variationTitle = variation?.title || `Вариация ${variationKey}`;
                const editingTitle = renaming != null && renaming.id === variation?.id;
                
                return (
                    <div key={variationKey} className="contents">
                        <div 
                            className={`common-container bg-[var(--type-color)] rounded-[25px] overflow-hidden`}
                            style={{
                                gridColumn: colIndex + 1,
                                gridRow: '1 / 5'
                            }}
                        />
                        
                        <TooltipTarget
                            as="div"
                            subject={variation?.id != null
                                ? variationSubject(variation.id, taskId, variationKey, variation?.title || '', variations)
                                : null}
                            className="bg-[var(--type-color-dark)] font-bold text-lg text-center text-white rounded-t-[25px] py-2 mb-[5px]"
                            style={{
                                gridColumn: colIndex + 1,
                                gridRow: 1,
                                opacity: variation?.is_hidden ? 0.5 : 1,
                            }}
                        >
                            <VariationMeter
                                value={progressData?.tasksProgress[taskId]?.variationsProgress[variationKey] || 0}
                                resetKey={effectiveUserId}
                                hideValue={editingTitle}
                            >
                                {isTeacher && !editingTitle && (
                                    <button
                                        onClick={() => toggleVariationHidden(variation?.id, !!variation?.is_hidden)}
                                        title={variation?.is_hidden ? 'Показать студентам' : 'Скрыть от студентов'}
                                        className="shrink-0 text-white/80 hover:text-white"
                                    >
                                        {variation?.is_hidden ? <EyeOff size={18} /> : <Eye size={18} />}
                                    </button>
                                )}
                                {isTeacher && !editingTitle && variation?.id != null && (
                                    <button
                                        onClick={() => setRenaming({ id: variation.id as number, title: variation.title || '' })}
                                        title="Переименовать вариацию"
                                        aria-label="Переименовать вариацию"
                                        className="shrink-0 text-white/80 hover:text-white"
                                    >
                                        <Pencil size={17} />
                                    </button>
                                )}
                                {isTeacher && !editingTitle && (
                                    <button
                                        onClick={() => handleDeleteVariation(variation?.id)}
                                        title="Удалить вариацию"
                                        className="shrink-0 text-white/80 hover:text-white"
                                    >
                                        <Trash2 size={18} />
                                    </button>
                                )}
                                <h2 className="flex-1 min-w-0 flex items-center justify-center gap-2">
                                    {editingTitle && renaming ? (
                                        <input
                                            autoFocus
                                            value={renaming.title}
                                            maxLength={100}
                                            disabled={savingTitle}
                                            aria-label="Название вариации"
                                            onChange={(e) => setRenaming({ ...renaming, title: e.target.value })}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter') saveTitle();
                                                if (e.key === 'Escape') setRenaming(null);
                                            }}
                                            onBlur={saveTitle}
                                            onFocus={(e) => e.target.select()}
                                            className="w-full min-w-0 rounded-md px-2 text-center text-lg font-bold text-gray-900 bg-white outline-none"
                                        />
                                    ) : <FitText>{letter ? `${letter}) ${variationTitle}` : variationTitle}</FitText>}
                                    {hasInVariation(taskId, parseInt(variationKey)) && (
                                        <span
                                            title="Есть невыполненное домашнее задание"
                                            className="w-[10px] h-[10px] rounded-full bg-red-500 ring-2 ring-white/70"
                                        />
                                    )}
                                </h2>
                            </VariationMeter>
                            
                        </TooltipTarget>

                        
                        {[1, 2, 3].map((levelNum) => {
                            const levelKey = `lvl${levelNum}`;
                            const level = levels[levelKey];
                            const isLevelSolved = levelComplete(level);
                            const firstUnsolvedPosition = getFirstUnsolvedPosition(level);
                            const variationOrder = variationKey;
                            const levelPending = variation?.pendingControls?.find((pending) => pending.level === levelNum);

                            const levelProblems = level?.problems || [];
                            const levelControls = level?.controls || [];
                            const solvedProblems = levelProblems.filter(p => p.solvedAttempt > 0).length;
                            const solvedControls = levelControls.filter(p => p.solvedAttempt > 0).length;

                            return (
                                <div
                                    key={levelKey}
                                    className={`common-container relative mx-[20px] p-[20px] rounded-[25px] flex gap-3 ${levelNum === 3 ? 'mb-[20px]' : ''}`}
                                    style={{
                                        gridColumn: colIndex + 1,
                                        gridRow: levelNum + 1,
                                        backgroundColor: isLevelSolved
                                            ? 'var(--success-light)'
                                            : 'var(--bg-light)',
                                        border: `2px solid ${isLevelSolved
                                            ? 'var(--success-dark)'
                                            : 'var(--bg-dark)'}`
                                    }}
                                >
                                    {hasInLevel(taskId, parseInt(variationKey), levelNum) && (
                                        <span
                                            title="Есть невыполненное домашнее задание"
                                            className="absolute -top-1.5 -right-1.5 w-[14px] h-[14px] rounded-full bg-red-500 ring-2 ring-white"
                                        />
                                    )}
                                    <div className="flex flex-col gap-2 flex-1 min-w-0">
                                        {level?.topics && Object.values(level.topics).map((topic, i) => {
                                            const isTopicSolved = topic.completion >= 1;
                                            const firstUnsolvedTopicPosition = getFirstUnsolvedTopicPosition(topic, level);
                                            return (
                                                <TooltipTarget
                                                    as="div"
                                                    key={i}
                                                    subject={topic.id != null
                                                        ? topicSubject(topic.id, taskId, variationOrder, topic.title, variations)
                                                        : null}
                                                >
                                                <Link
                                                    className="interactable-element h-[30px] px-2 flex items-center rounded-[10px] cursor-pointer"
                                                    style={{
                                                        backgroundColor: isTopicSolved || isLevelSolved
                                                            ? 'var(--success)'
                                                            : 'var(--bg-dark)',
                                                    }}
                                                    href={`/tasks/${taskId}/variations/${variationOrder}/levels/${levelNum}?problem=${firstUnsolvedTopicPosition}`}
                                                    aria-label={`task ${taskId} variation ${variationOrder} level ${levelNum} problem ${firstUnsolvedTopicPosition}`}
                                                >
                                                    {topic.title}
                                                </Link>
                                                </TooltipTarget>
                                            );
                                        })}
                                    </div>
                                    <Link
                                        className="interactable-element relative flex flex-col items-center justify-between shrink-0 self-center h-[68px] px-3 py-1 rounded-[15px] cursor-pointer"
                                        style={{
                                            backgroundColor: isLevelSolved
                                                ? 'var(--success)'
                                                : 'var(--bg-dark)',
                                        }}
                                        href={`/tasks/${taskId}/variations/${variationOrder}/levels/${levelNum}?problem=${firstUnsolvedPosition}`}
                                        aria-label={`task ${taskId} variation ${variationOrder} level ${levelNum} problem ${firstUnsolvedPosition}`}
                                    >
                                        {levelPending && (
                                            <span
                                                title={`Задание обновлено: новых контрольных на этом уровне - ${levelPending.count}`}
                                                className="absolute -top-1.5 -left-1.5 w-[18px] h-[18px] rounded-full bg-red-600 text-white text-[12px] font-bold flex items-center justify-center ring-2 ring-white"
                                            >
                                                !
                                            </span>
                                        )}
                                        <Medal level={levelNum} size={36} />
                                        <span className="font-bold text-[13px] text-gray-700 flex items-center gap-[5px] leading-none">
                                            <span title="Решено задач">
                                                {solvedProblems}/{levelProblems.length}
                                            </span>
                                            {levelControls.length > 0 && (
                                                <>
                                                    <span className="w-px h-[11px] bg-gray-500/40" />
                                                    <span title="Решено контрольных" className="text-gray-900">
                                                        {solvedControls}/{levelControls.length}
                                                    </span>
                                                </>
                                            )}
                                        </span>
                                    </Link>
                                </div>
                            );
                        })}
                    </div>
                );
            })}
            </div>
            )}
            {isTeacher && (
                <button
                    onClick={handleCreateVariation}
                    title="Добавить вариацию"
                    className="self-stretch min-h-[300px] w-[90px] flex flex-col items-center justify-center gap-2 rounded-[25px] border-2 border-dashed border-gray-300 text-gray-400 hover:border-green-400 hover:text-green-500 transition-colors"
                >
                    <Plus size={32} />
                    <span className="text-sm font-medium">Вариация</span>
                </button>
            )}
        </div>
    );
}