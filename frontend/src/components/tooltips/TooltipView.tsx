'use client';

import { ReactNode } from 'react';
import { Pin, PinOff } from 'lucide-react';
import { TooltipBlock } from '@/lib/utils/api';
import { TooltipSubject } from '@/lib/stores/useTooltipStore';
import { PendingControl } from '@/lib/stores/useProgressStore';
import { pendingNoticeLine } from '@/lib/utils/tooltips';
import MarkdownContent from './MarkdownContent';
import RichContent from './RichContent';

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
                <span
                    className="px-[24px] pt-[5px] pb-[4px] rounded-t-[12px] font-content text-[var(--text)]"
                    style={{ backgroundColor: 'var(--type-color-dark)' }}
                >
                    {subject.label}
                </span>
                <div
                    className="w-full rounded-[14px] px-[14px] py-[10px] text-center font-subheading"
                    style={{ backgroundColor: 'var(--type-color)' }}
                >
                    {subject.title}
                </div>
            </div>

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
                        {blocks.map((block, i) => (
                            <div key={i} className="rounded-[12px] border-2 border-dashed border-gray-300 p-[10px]">
                                {block.title && <div className="tooltip-block-title mb-[4px]">{block.title}</div>}
                                {block.format === 'html'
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
