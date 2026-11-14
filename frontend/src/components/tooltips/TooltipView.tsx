'use client';

import { ReactNode } from 'react';
import { Check, Lock, Pin, PinOff } from 'lucide-react';
import { TooltipBlock } from '@/lib/utils/api';
import { TooltipLevelStats, TooltipProgress, TooltipSubject } from '@/lib/stores/useTooltipStore';
import Medal from '@/components/Medal';
import { PendingControl } from '@/lib/stores/useProgressStore';
import { pendingNoticeLine, pluralRu } from '@/lib/utils/tooltips';
import { ProgressBar, ProgressValue } from '@/components/ProgressBar';
import { staticPulse } from '@/lib/utils/progressPulse';


function ProgressRow({ progress }: { progress: TooltipProgress }) {
    if (progress.kind === 'binary') {
        return (
            <div
                className="shrink-0 flex items-center gap-[8px] font-content font-semibold whitespace-nowrap"
                title={progress.done ? 'Условие разобрано: решена задача с ним' : 'Условие будет разобрано, когда вы решите задачу с ним'}
            >
                <span
                    role="checkbox"
                    aria-checked={progress.done}
                    aria-label="Условие разобрано"
                    className="w-[20px] h-[20px] rounded-[5px] border-2 flex items-center justify-center"
                    style={{
                        backgroundColor: progress.done ? 'var(--success-dark)' : 'white',
                        borderColor: progress.done ? 'var(--success-dark)' : 'var(--bg-super-dark)',
                    }}
                >
                    {progress.done && <Check size={14} strokeWidth={3.5} className="text-white" />}
                </span>
                <span className={progress.done ? 'text-[var(--progress-text)]' : 'text-[var(--text-muted)]'}>
                    {progress.done ? 'освоен' : 'не освоен'}
                </span>
            </div>
        );
    }
    const value = progress.kind === 'fraction'
        ? progress.value
        : progress.total > 0 ? progress.solved / progress.total : 0;
    const caption = progress.kind === 'fraction'
        ? <ProgressValue value={progress.value} className="origin-right" />
        : `${progress.solved} из ${progress.total}`;
    const title = progress.kind === 'count'
        ? progress.caption ?? `Решено ${progress.solved} из ${progress.total} ${pluralRu(progress.total, ['задачи', 'задач', 'задач'])}`
        : 'Выполнено';
    return (
        <div className="shrink-0 flex items-center gap-[8px]" title={title}>
            <ProgressBar pulse={staticPulse(value)} height={10} className="w-[110px]" />
            <span className="min-w-[4.5ch] text-right font-content font-semibold tabular-nums text-[var(--progress-text)] whitespace-nowrap">
                {caption}
            </span>
        </div>
    );
}

function LevelStats({ medal, levels }: { medal: number; levels: TooltipLevelStats[] }) {
    return (
        <div className="flex items-center gap-[8px]">
            <img
                src={`/medals/${medal}.svg`}
                alt=""
                title={medal > 0 ? `Пройдено уровней: ${medal}` : 'Ни один уровень ещё не пройден'}
                className="w-[34px] h-[34px] shrink-0"
            />
            {levels.map(({ level, passed, problems, controls }) => (
                <div
                    key={level}
                    className="flex-1 flex items-center justify-center gap-[6px] h-[40px] rounded-[12px] border-2"
                    style={{
                        backgroundColor: passed ? 'var(--success-light)' : 'var(--bg-light)',
                        borderColor: passed ? 'var(--success-dark)' : 'var(--bg-dark)',
                    }}
                >
                    <Medal level={level} size={24} />
                    <span className="font-bold text-[13px] text-gray-700 flex items-center gap-[5px] leading-none tabular-nums">
                        <span title="Решено задач">{problems[0]}/{problems[1]}</span>
                        {controls[1] > 0 && (
                            <>
                                <span className="w-px h-[11px] bg-gray-500/40" />
                                <span title="Решено контрольных" className="text-gray-900">{controls[0]}/{controls[1]}</span>
                            </>
                        )}
                    </span>
                </div>
            ))}
        </div>
    );
}

import MarkdownContent from './MarkdownContent';
import RichContent from './RichContent';
import BoardContent from './BoardContent';

export type PinState = 'off' | 'on' | 'editing';

function PinIndicator({ state }: { state: PinState }) {
    const pinned = state !== 'off';
    const [first, second] = state === 'editing'
        ? ['Закреплено', 'Esc — закрыть']
        : state === 'on'
            ? ['Закреплено', 'отпустите Ctrl — открепить']
            : ['Зажмите Ctrl — закрепить', 'отпустите — открепить'];
    return (
        <div
            className={`absolute top-0 right-0 max-w-[145px] flex items-start justify-end gap-[3px] text-right text-[10px] leading-[12px] ${
                pinned ? 'text-amber-700' : 'text-[var(--text-muted)]'
            }`}
        >
            {pinned ? <Pin size={10} className="shrink-0 mt-[1px]" /> : <PinOff size={10} className="shrink-0 mt-[1px]" />}
            <span>{first}<br />{second}</span>
        </div>
    );
}

export default function TooltipView({
    subject,
    blocks,
    isHidden = false,
    dimmed = false,
    emptyText = 'Нет описания',
    hideEmpty = false,
    notice = [],
    pin,
    corner,
    children,
    className = '',
}: {
    subject: TooltipSubject;
    blocks: TooltipBlock[] | null;
    isHidden?: boolean;
    dimmed?: boolean;
    emptyText?: string;
    hideEmpty?: boolean;
    notice?: PendingControl[];
    pin?: PinState;
    corner?: ReactNode;
    children?: ReactNode;
    className?: string;
}) {
    return (
        <div
            className={`type-${subject.taskType} bg-white rounded-[16px] border-2 border-gray-200 shadow-lg p-[14px] flex flex-col gap-[10px] ${className}`}
            style={{ opacity: dimmed ? 0.75 : 1 }}
        >
            <div className="relative flex flex-col items-center">
                {pin && <PinIndicator state={pin} />}
                {corner && <div className="absolute top-0 right-0">{corner}</div>}
                <span
                    className="px-[24px] pt-[5px] pb-[4px] rounded-t-[12px] font-content text-[var(--text)]"
                    style={{ backgroundColor: 'var(--type-color-dark)' }}
                >
                    {subject.label}
                </span>
                <div
                    className={`w-full rounded-[14px] px-[14px] py-[10px] font-subheading flex items-center gap-[12px] ${subject.progress ? '' : 'justify-center'}`}
                    style={{ backgroundColor: 'var(--type-color)' }}
                >
                    <span className={subject.progress ? 'flex-1 min-w-0' : 'text-center'}>{subject.title}</span>
                    {subject.progress && <ProgressRow progress={subject.progress} />}
                </div>
            </div>

            {subject.progress?.kind === 'fraction' && subject.progress.levels && (
                <LevelStats medal={subject.progress.medal ?? 0} levels={subject.progress.levels} />
            )}

            {subject.basic && (
                <div
                    className="rounded-[10px] px-[10px] py-[5px] font-content text-center text-[var(--text)]"
                    style={{ backgroundColor: 'var(--type-color-light)', border: '1.5px dashed var(--type-color-dark)' }}
                >
                    Базовая теория: к реальным задачам экзамена не относится
                </div>
            )}

            {isHidden && (
                <div className="font-muted text-center text-[var(--text-muted)]">
                    Скрыта от учеников
                </div>
            )}

            {notice.length > 0 && (
                <div className="flex gap-[8px] rounded-[10px] border-2 border-red-300 bg-red-50 px-[10px] py-[8px] text-red-800">
                    <span className="shrink-0 w-[18px] h-[18px] rounded-full bg-red-600 text-white text-[12px] font-bold flex items-center justify-center">
                        !
                    </span>
                    <div className="text-[12px] leading-[1.45] font-medium">
                        <div className="font-semibold">Задание обновлено</div>
                        {notice.map((pending) => (
                            <div key={pending.level}>{pendingNoticeLine(pending)}</div>
                        ))}
                        <div className="opacity-75">Это не мешает решать следующие уровни.</div>
                    </div>
                </div>
            )}

            {blocks && (
                blocks.length > 0 ? (
                    <div className="flex flex-col gap-[10px]">
                        {blocks.map((block, i) => block.sealed ? (
                            <div
                                key={i}
                                className="rounded-[12px] border-2 border-dashed border-gray-300 bg-gray-50 px-[10px] py-[8px] flex items-center gap-[8px] font-content text-[var(--text-muted)]"
                            >
                                <Lock size={15} className="shrink-0" />
                                <span>{block.guest
                                    ? 'В пробном аккаунте этот раздел закрыт. У учеников он открывается, когда они решат задачу с этой темой или условием.'
                                    : subject.type === 'tag'
                                        ? 'Откроется, когда вы решите задачу с этим условием'
                                        : 'Откроется, когда вы решите задачу с этой темой'}</span>
                            </div>
                        ) : (
                            <div
                                key={i}
                                className={`rounded-[12px] border-2 border-dashed ${block.format === 'board' ? 'overflow-hidden' : 'p-[10px]'} ${block.locked ? 'border-amber-300' : 'border-gray-300'}`}
                            >
                                {(block.title || block.locked) && (
                                    <div className={`tooltip-block-title flex items-center gap-[6px] ${block.format === 'board' ? 'px-[10px] py-[6px]' : 'mb-[4px]'}`}>
                                        <span className="flex-1 min-w-0">{block.title}</span>
                                        {block.locked && (
                                            <Lock
                                                size={14}
                                                className="shrink-0 text-amber-600"
                                                aria-label="Скрыт до решения задачи"
                                            />
                                        )}
                                    </div>
                                )}
                                {block.format === 'board'
                                    ? <BoardContent html={block.body} />
                                    : block.format === 'html'
                                        ? <RichContent html={block.body} />
                                        : <MarkdownContent text={block.body} />}
                            </div>
                        ))}
                    </div>
                ) : hideEmpty ? null : (
                    <div className="font-content text-center text-[var(--text-muted)] py-[6px]">{emptyText}</div>
                )
            )}

            {children}
        </div>
    );
}
