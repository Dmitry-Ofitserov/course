'use client';
import { useState } from 'react';
import { useProgressStore, VariationCompletion, TagInfo, TopicInfo } from '@/lib/stores/useProgressStore';
import { useProgressPulse } from '@/lib/utils/progressPulse';
import { ProgressBar, ProgressDelta, ProgressValue } from '@/components/ProgressBar';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import { useViewedUserId } from '@/lib/stores/useViewStore';
import { useHomeworkFlags } from '@/lib/stores/useHomeworkStore';
import { setNodeHidden, createVariation, deleteVariation, renameVariation } from '@/lib/utils/api';
import Medal from '@/components/Medal';
import { levelComplete } from '@/lib/utils/progressCalculator';
import { firstUnsolvedPosition, variationLayerShown, variationLetter, type LetteredVariations } from '@/lib/utils/level';
import TooltipTarget from '@/components/tooltips/TooltipTarget';
import { tagSubject, topicSubject, variationSubject } from '@/lib/utils/tooltips';
import { LEVELS, markedFilter, markedPosition, solvedSet, tagLearned, topicActive, topicCells, useFreshStyle, type TopicCell } from '@/lib/utils/topics';
import TopicsModal from '@/components/topics/TopicsModal';
import { Eye, EyeOff, Pencil, Plus, Tags, Trash2 } from 'lucide-react';
import Link from 'next/link';
import FitText from '@/components/FitText';
import type { ProblemFilter } from '@/components/board/widgetTypes';

export interface GridTarget {
    variation: number;
    level: number;
    problem: number;
    filter?: ProblemFilter;
}

export type GridOpen = (target: GridTarget) => void;

// На странице — ссылка, в виджете доски — кнопка, открывающая задачу рядом.
function GridLink({ href, onOpen, className, style, label, children }: {
    href: string;
    onOpen?: () => void;
    className: string;
    style?: React.CSSProperties;
    label?: string;
    children: React.ReactNode;
}) {
    if (onOpen) {
        return (
            <button type="button" onClick={onOpen} className={`${className} text-left`} style={style} aria-label={label}>
                {children}
            </button>
        );
    }
    return <Link href={href} className={className} style={style} aria-label={label}>{children}</Link>;
}

function TagChip({ tag, learned, subject, href, onOpen }: { tag: TagInfo; learned: boolean; subject: ReturnType<typeof tagSubject>; href: string; onOpen?: () => void }) {
    const fresh = useFreshStyle(`tag:${tag.id}`);
    return (
        <TooltipTarget as="div" subject={subject} className="min-w-0 flex rounded-[8px]">
            <GridLink
                href={href}
                onOpen={onOpen}
                className={`interactable-element flex-1 min-w-0 rounded-[8px] px-2.5 py-1.5 text-[13px] font-medium leading-[1.3] no-underline ${fresh.className}`}
                style={{
                    ...fresh.style,
                    backgroundColor: learned ? 'var(--success)' : 'white',
                    border: `1.5px solid ${learned ? 'var(--success-dark)' : 'transparent'}`,
                    color: learned ? 'var(--text)' : '#404040',
                }}
            >
                {tag.title}
            </GridLink>
        </TooltipTarget>
    );
}

function problemHref(taskId: number, variationKey: string, target: { level: number; position: number }): string {
    return `/tasks/${taskId}/variations/${variationKey}/levels/${target.level}?problem=${target.position}`;
}

function TopicCellBox({
    topic,
    cell,
    solved,
    taskId,
    variationKey,
    variations,
    variation,
    open,
}: {
    open?: (kind: 'topic' | 'tag', item: TagInfo | TopicInfo, level: number) => void;
    topic: TopicInfo;
    cell: TopicCell;
    solved: Set<number>;
    taskId: number;
    variationKey: string;
    variations: LetteredVariations;
    variation: VariationCompletion | undefined;
}) {
    const fresh = useFreshStyle(`cell:${topic.id}:${cell.level}`);
    const empty = cell.tags.length === 0 && !cell.count;
    return (
        <div
            className={`rounded-[10px] p-[7px] grid grid-cols-2 gap-1.5 content-start ${cell.complete ? fresh.className : ''}`}
            style={{
                ...(cell.complete ? fresh.style : {}),
                backgroundColor: empty
                    ? 'transparent'
                    : cell.complete
                        ? 'var(--success-light)'
                        : topic.basic
                            ? 'color-mix(in srgb, var(--type-color-light) 55%, transparent)'
                            : 'rgba(255,255,255,0.65)',
                border: '1.5px solid transparent',
            }}
        >
            {cell.tags.map((tag) => (
                <TagChip
                    key={tag.id}
                    tag={tag}
                    learned={tagLearned(tag, solved)}
                    subject={tagSubject(tag.id, taskId, variationKey, tag.title, variations)}
                    href={problemHref(taskId, variationKey, markedPosition(variation, cell.level, tag.problems))}
                    onOpen={open ? () => open('tag', tag, cell.level) : undefined}
                />
            ))}
        </div>
    );
}

function VariationStrip({
    value,
    resetKey,
    children,
}: {
    value: number;
    resetKey: number | null;
    children: React.ReactNode;
}) {
    const pulse = useProgressPulse(value, resetKey);
    return (
        <>
            {children}
            <ProgressBar pulse={pulse} height={8} className="flex-1 min-w-[80px]" />
            <div className="relative shrink-0 min-w-[6.5ch] flex items-center justify-end font-semibold tabular-nums text-[var(--progress-text)]">
                <span className="absolute right-full mr-1.5">
                    <ProgressDelta pulse={pulse} digits={1} className="text-[12px]" />
                </span>
                <ProgressValue pulse={pulse} digits={1} className="origin-right" />
            </div>
        </>
    );
}

export default function VariationGrid({
    taskId,
    taskType,
    taskTitle,
    onOpen,
}: {
    taskId: number,
    taskType: string,
    taskTitle?: string,
    onOpen?: GridOpen,
}) {
    const { completionData, progressData, initializeProgress } = useProgressStore();
    const isTeacher = useAuthStore((s) => s.user?.role === 'teacher');
    // В виджете доски — только сама страница, без правки вариаций, тем и условий.
    const compact = !!onOpen;
    const tutorTools = isTeacher && !compact;
    const effectiveUserId = useViewedUserId();
    const { hasInVariation, hasInLevel } = useHomeworkFlags(effectiveUserId);
    const variations = completionData?.tasks?.[taskId]?.variations || {};
    const variationKeys = Object.keys(variations).sort((a, b) => parseInt(a) - parseInt(b));
    const [renaming, setRenaming] = useState<{ id: number; title: string } | null>(null);
    const [savingTitle, setSavingTitle] = useState(false);
    const [topicsFor, setTopicsFor] = useState<string | null>(null);

    const reload = async () => {
        if (effectiveUserId != null) await initializeProgress(effectiveUserId);
    };

    const toggleVariationHidden = async (variation: VariationCompletion) => {
        if (variation.id == null) return;
        await setNodeHidden(variation.id, !variation.is_hidden);
        await reload();
    };

    const saveTitle = async () => {
        if (!renaming || savingTitle) return;
        const current = Object.values(variations).find((v) => v?.id === renaming.id);
        if (renaming.title.trim() === (current?.title ?? '').trim()) {
            setRenaming(null);
            return;
        }
        setSavingTitle(true);
        const result = await renameVariation(renaming.id, renaming.title);
        if (result.ok) await reload();
        setSavingTitle(false);
        if (!result.ok) {
            window.alert(result.error);
            return;
        }
        setRenaming(null);
    };

    const handleCreateVariation = async () => {
        await createVariation(taskId, undefined, taskTitle);
        await reload();
    };

    const handleDeleteVariation = async (variation: VariationCompletion) => {
        if (variation.id == null) return;
        if (!window.confirm('Удалить вариацию вместе со всеми заданиями? Действие необратимо.')) return;
        await deleteVariation(variation.id);
        await reload();
    };

    if (variationKeys.length === 0 && !tutorTools) {
        return <div className="text-center py-8 text-gray-500">Вариаций пока нет</div>;
    }

    const iconButton = 'shrink-0 w-7 h-7 rounded-md flex items-center justify-center text-gray-700 hover:bg-white/60';
    const modalVariation = topicsFor != null ? variations[topicsFor] : undefined;

    return (
        <div className={`type-${taskType} flex flex-col ${compact ? 'gap-2 px-3' : 'gap-4 px-[40px] pb-[60px]'}`}>
            {variationKeys.map((variationKey) => {
                const variation = variations[variationKey];
                const levels = variation?.levels || {};
                const letter = variationLetter(variations, variationKey);
                const variationTitle = variation?.title || `Вариация ${variationKey}`;
                const editingTitle = renaming != null && renaming.id === variation?.id;
                const withStrip = variationLayerShown(variations, variationKey);
                const solved = solvedSet(variation);
                const topics = (variation?.topics ?? []).filter(topicActive);
                const variationNumber = parseInt(variationKey);
                const openMarked = onOpen
                    ? (kind: 'topic' | 'tag', item: TagInfo | TopicInfo, level: number) => {
                        const { problems, position } = markedFilter(variation, level, item.problems, isTeacher);
                        onOpen({
                            variation: variationNumber,
                            level,
                            problem: position,
                            filter: { kind, id: item.id, title: item.title, problems },
                        });
                    }
                    : undefined;

                const teacherTools = tutorTools && (
                    <div className="flex items-center gap-0.5">
                        {!editingTitle && (
                            <button
                                onClick={() => toggleVariationHidden(variation)}
                                title={variation?.is_hidden ? 'Показать студентам' : 'Скрыть от студентов'}
                                className={iconButton}
                            >
                                {variation?.is_hidden ? <EyeOff size={17} /> : <Eye size={17} />}
                            </button>
                        )}
                        {withStrip && !editingTitle && variation?.id != null && (
                            <button
                                onClick={() => setRenaming({ id: variation.id as number, title: variation.title || '' })}
                                title="Переименовать вариацию"
                                aria-label="Переименовать вариацию"
                                className={iconButton}
                            >
                                <Pencil size={16} />
                            </button>
                        )}
                        {!editingTitle && (
                            <button onClick={() => handleDeleteVariation(variation)} title="Удалить вариацию" className={iconButton}>
                                <Trash2 size={17} />
                            </button>
                        )}
                    </div>
                );

                return (
                    <section
                        key={variationKey}
                        aria-label={withStrip ? `Вариация ${letter ?? variationKey}` : 'Задание'}
                        className={compact ? 'rounded-[18px] p-2.5 flex flex-col gap-2' : 'rounded-[25px] px-[18px] pt-[14px] pb-[18px] flex flex-col gap-2'}
                        style={{ backgroundColor: 'var(--type-color)', opacity: variation?.is_hidden ? 0.6 : 1 }}
                    >
                        {withStrip && (
                            <TooltipTarget
                                as="div"
                                subject={variation?.id != null
                                    ? variationSubject(variation.id, taskId, variationKey, variation?.title || '', variations)
                                    : null}
                                className="rounded-[14px] px-4 py-2 flex items-center gap-4"
                                style={{ backgroundColor: 'var(--type-color-dark)' }}
                            >
                                <VariationStrip
                                    value={progressData?.tasksProgress[taskId]?.variationsProgress[variationKey] || 0}
                                    resetKey={effectiveUserId}
                                >
                                    {teacherTools}
                                    <h2 className="m-0 shrink min-w-0 max-w-[50%] flex items-center gap-2 text-[16px] font-bold">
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
                                                className="w-[360px] max-w-full rounded-md px-2 text-[16px] font-bold text-gray-900 bg-white outline-none"
                                            />
                                        ) : (
                                            <FitText>{letter ? `${letter}) ${variationTitle}` : variationTitle}</FitText>
                                        )}
                                        {hasInVariation(taskId, variationNumber) && (
                                            <span
                                                title="Есть невыполненное домашнее задание"
                                                className="shrink-0 w-[10px] h-[10px] rounded-full bg-red-500 ring-2 ring-white/70"
                                            />
                                        )}
                                    </h2>
                                </VariationStrip>
                            </TooltipTarget>
                        )}

                        <div className={`grid ${compact ? 'grid-cols-[180px_repeat(3,minmax(0,1fr))]' : 'grid-cols-[220px_repeat(3,minmax(0,1fr))]'} gap-2`}>
                            <div className="flex items-center gap-1 min-w-0">
                                {!withStrip && teacherTools}
                                {tutorTools && variation?.id != null && (
                                    <button
                                        onClick={() => setTopicsFor(variationKey)}
                                        className="flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-[13px] font-semibold bg-white/60 hover:bg-white"
                                    >
                                        <Tags size={15} /> Темы и условия
                                    </button>
                                )}
                            </div>

                            {LEVELS.map((levelNum) => {
                                const level = levels[`lvl${levelNum}`];
                                const isLevelSolved = levelComplete(level);
                                const levelProblems = level?.problems || [];
                                const levelControls = level?.controls || [];
                                const solvedProblems = levelProblems.filter((p) => p.solvedAttempt > 0).length;
                                const solvedControls = levelControls.filter((p) => p.solvedAttempt > 0).length;
                                const pending = variation?.pendingControls?.find((item) => item.level === levelNum);
                                const position = firstUnsolvedPosition(level);
                                return (
                                    <GridLink
                                        key={levelNum}
                                        href={`/tasks/${taskId}/variations/${variationKey}/levels/${levelNum}?problem=${position}`}
                                        onOpen={onOpen ? () => onOpen({ variation: variationNumber, level: levelNum, problem: position }) : undefined}
                                        label={`task ${taskId} variation ${variationKey} level ${levelNum} problem ${position}`}
                                        className="interactable-element relative flex items-center gap-2.5 px-3.5 py-1.5 rounded-[14px] text-gray-900 no-underline"
                                        style={{
                                            backgroundColor: isLevelSolved ? 'var(--success)' : 'white',
                                            border: `2px solid ${isLevelSolved ? 'var(--success-dark)' : 'transparent'}`,
                                        }}
                                    >
                                        {pending && (
                                            <span
                                                title={`Задание обновлено: новых контрольных на этом уровне - ${pending.count}`}
                                                className="absolute -top-1.5 -left-1.5 w-[18px] h-[18px] rounded-full bg-red-600 text-white text-[12px] font-bold flex items-center justify-center ring-2 ring-white"
                                            >
                                                !
                                            </span>
                                        )}
                                        {hasInLevel(taskId, variationNumber, levelNum) && (
                                            <span
                                                title="Есть невыполненное домашнее задание"
                                                className="absolute -top-1.5 -right-1.5 w-[14px] h-[14px] rounded-full bg-red-500 ring-2 ring-white"
                                            />
                                        )}
                                        <Medal level={levelNum} size={28} showNumber={false} />
                                        <span className="flex-1 text-[15px] font-semibold">Уровень {levelNum}</span>
                                        <span className="text-[13px] font-bold tabular-nums flex items-center gap-[5px]">
                                            <span title="Решено задач">{solvedProblems}/{levelProblems.length}</span>
                                            {levelControls.length > 0 && (
                                                <>
                                                    <span className="w-px h-[11px] bg-gray-500/40" />
                                                    <span title="Решено контрольных">{solvedControls}/{levelControls.length}</span>
                                                </>
                                            )}
                                        </span>
                                    </GridLink>
                                );
                            })}

                            {topics.map((topic) => (
                                <div key={topic.id} className="contents">
                                    <TooltipTarget
                                        as="div"
                                        subject={topicSubject(topic.id, taskId, variationKey, topic.title, variations)}
                                        className="flex rounded-[10px]"
                                    >
                                        <GridLink
                                            href={problemHref(taskId, variationKey, markedPosition(variation, topic.level, topic.problems))}
                                            onOpen={openMarked ? () => openMarked('topic', topic, topic.level ?? 1) : undefined}
                                            className="interactable-element flex-1 rounded-[10px] px-3.5 py-2.5 text-[14px] font-semibold leading-[1.3] text-gray-900 no-underline"
                                            style={{ backgroundColor: topic.basic ? 'var(--type-color-light)' : 'var(--type-color-dark)' }}
                                        >
                                            {topic.title}
                                        </GridLink>
                                    </TooltipTarget>
                                    {topicCells(topic, solved).map((cell) => (
                                        <TopicCellBox
                                            key={cell.level}
                                            topic={topic}
                                            cell={cell}
                                            solved={solved}
                                            taskId={taskId}
                                            variationKey={variationKey}
                                            variations={variations}
                                            variation={variation}
                                            open={openMarked}
                                        />
                                    ))}
                                </div>
                            ))}
                        </div>
                    </section>
                );
            })}

            {tutorTools && (
                <button
                    onClick={handleCreateVariation}
                    title="Добавить вариацию"
                    className="self-start h-11 px-4 flex items-center gap-2 rounded-[14px] border-2 border-dashed border-gray-300 text-gray-500 hover:border-green-400 hover:text-green-600 transition-colors"
                >
                    <Plus size={20} />
                    <span className="text-sm font-medium">Вариация</span>
                </button>
            )}

            {modalVariation?.id != null && topicsFor != null && (
                <TopicsModal
                    taskId={taskId}
                    variationOrder={topicsFor}
                    variationId={modalVariation.id}
                    variations={variations}
                    title={variationLayerShown(variations, topicsFor)
                        ? `${taskId} ${variationLetter(variations, topicsFor) ?? ''}) ${modalVariation.title || ''}`
                        : `${taskId}. ${taskTitle ?? ''}`}
                    onClose={() => setTopicsFor(null)}
                    onChanged={reload}
                />
            )}
        </div>
    );
}
