'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Eye, EyeOff, Pencil, Plus, Trash2 } from 'lucide-react';
import { TooltipBlock } from '@/lib/utils/api';
import { TooltipSubject, cleanBlocks, useTooltipStore } from '@/lib/stores/useTooltipStore';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import {
    TOOLTIP_BOTTOM_GAP,
    TOOLTIP_LINE_HEIGHT,
    TOOLTIP_TOP,
    TOOLTIP_WIDTH,
    pluralRu,
    variationPending,
} from '@/lib/utils/tooltips';
import { markdownTextToHtml, sanitizeRichHtml } from '@/lib/utils/richText';
import { PendingControl, useProgressStore } from '@/lib/stores/useProgressStore';
import TooltipView, { PinState } from './TooltipView';
import TooltipBlockEditor, { DraftBlock } from './TooltipBlockEditor';
import { useShownTooltipEntry } from './useShownTooltipEntry';

const LINE_FORMS: [string, string, string] = ['строка', 'строки', 'строк'];

let draftCounter = 0;

function newDraftBlock(block: Partial<DraftBlock> = {}): DraftBlock {
    draftCounter += 1;
    return { uid: `block-${draftCounter}`, title: '', body: '', format: 'html', locked: false, ...block };
}

function toBlocks(draft: DraftBlock[]): TooltipBlock[] {
    return draft.map(({ title, body, format, locked, board }) => (format === 'board'
        ? { title, body, format, locked, board }
        : { title, body: sanitizeRichHtml(body), format, locked }));
}

function SpaceMeter({
    subject,
    blocks,
    notice,
}: {
    subject: TooltipSubject;
    blocks: TooltipBlock[];
    notice: PendingControl[];
}) {
    const measureRef = useRef<HTMLDivElement>(null);
    const [height, setHeight] = useState(0);
    const [windowHeight, setWindowHeight] = useState(0);

    useLayoutEffect(() => {
        const element = measureRef.current;
        if (!element) return;
        setHeight(element.offsetHeight);
        const observer = new ResizeObserver(() => setHeight(element.offsetHeight));
        observer.observe(element);
        return () => observer.disconnect();
    }, []);

    useEffect(() => {
        const update = () => setWindowHeight(window.innerHeight);
        update();
        window.addEventListener('resize', update);
        return () => window.removeEventListener('resize', update);
    }, []);

    const available = windowHeight - TOOLTIP_TOP - TOOLTIP_BOTTOM_GAP;
    const remaining = available - height;
    const lines = Math.floor(Math.abs(remaining) / TOOLTIP_LINE_HEIGHT);

    return (
        <>
            {createPortal(
                <div
                    aria-hidden
                    className="fixed pointer-events-none"
                    style={{ left: -10000, top: 0, width: TOOLTIP_WIDTH, visibility: 'hidden' }}
                >
                    <div ref={measureRef}>
                        <TooltipView subject={subject} blocks={blocks} pin="off" notice={notice} />
                    </div>
                </div>,
                document.body,
            )}
            {windowHeight > 0 && height > 0 && (
                <div
                    className={`font-muted rounded-[8px] px-[8px] py-[4px] ${
                        remaining >= 0 ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-700'
                    }`}
                >
                    {remaining >= 0
                        ? `Поместится ещё ≈ ${lines} ${pluralRu(lines, LINE_FORMS)} текста (${remaining} px)`
                        : `Не помещается на экран: лишние ${-remaining} px (≈ ${Math.max(lines, 1)} ${pluralRu(Math.max(lines, 1), LINE_FORMS)}). Ученикам придётся закреплять подсказку Ctrl и прокручивать.`}
                    <span className="opacity-70"> · при высоте окна {windowHeight} px</span>
                </div>
            )}
        </>
    );
}

export default function TooltipCard({
    subject,
    editing,
    onEditingChange,
    pin,
    className = '',
}: {
    subject: TooltipSubject;
    editing: boolean;
    onEditingChange: (editing: boolean) => void;
    pin?: PinState;
    className?: string;
}) {
    const isTeacher = useAuthStore((s) => s.user?.role === 'teacher');
    const shown = useShownTooltipEntry(subject);
    const entry = shown.borrowed ? null : shown.entry;
    const save = useTooltipStore((s) => s.save);
    const setHidden = useTooltipStore((s) => s.setHidden);
    const remove = useTooltipStore((s) => s.remove);
    const completionData = useProgressStore((s) => s.completionData);
    const notice = subject.type === 'variation' ? variationPending(completionData, subject.key) : [];

    const [draft, setDraft] = useState<DraftBlock[]>([]);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!editing) return;
        setDraft(
            entry && entry.blocks.length > 0
                ? entry.blocks.map((block) => newDraftBlock(block.format === 'board'
                    ? { title: block.title, body: block.body, format: 'board', locked: !!block.locked, board: block.board }
                    : {
                        title: block.title,
                        body: block.format === 'html' ? block.body : markdownTextToHtml(block.body),
                        locked: !!block.locked,
                    }))
                : [newDraftBlock()],
        );
    }, [editing, subject.type, subject.key]);

    const blocks = shown.entry?.blocks ?? [];
    const isHidden = shown.entry?.isHidden ?? false;

    const handleSave = async () => {
        setSaving(true);
        const ok = await save(subject, toBlocks(draft));
        setSaving(false);
        if (ok) onEditingChange(false);
    };

    const handleDelete = async () => {
        if (!window.confirm('Удалить подсказку целиком?')) return;
        const ok = await remove(subject);
        if (ok) onEditingChange(false);
    };

    const updateBlock = (uid: string, patch: Partial<DraftBlock>) => {
        setDraft((current) => current.map((block) => (block.uid === uid ? { ...block, ...patch } : block)));
    };

    const moveBlock = (index: number, direction: -1 | 1) => {
        setDraft((current) => {
            const target = index + direction;
            if (target < 0 || target >= current.length) return current;
            const next = [...current];
            [next[index], next[target]] = [next[target], next[index]];
            return next;
        });
    };

    const iconButton = 'p-1.5 rounded-[8px] text-gray-600 hover:bg-gray-100';

    if (!editing) {
        return (
            <TooltipView
                subject={subject}
                blocks={blocks}
                isHidden={isHidden}
                dimmed={isHidden}
                emptyText={isTeacher ? 'Подсказка ещё не заполнена' : 'Нет описания'}
                hideEmpty={!isTeacher && (notice.length > 0 || Boolean(subject.progress))}
                notice={notice}
                pin={pin}
                className={className}
            >
                {isTeacher && shown.borrowed && (
                    <div className="font-muted text-gray-500">
                        Вариация в задании одна, поэтому показана подсказка задания. Заполните подсказку вариации, чтобы показать свою.
                    </div>
                )}
                {isTeacher && (
                    <div className="flex items-center justify-end gap-[4px] border-t border-gray-100 pt-[8px]">
                        {entry && (
                            <button
                                onClick={() => setHidden(subject, !isHidden)}
                                title={isHidden ? 'Показать ученикам' : 'Скрыть от учеников'}
                                className={iconButton}
                            >
                                {isHidden ? <EyeOff size={16} /> : <Eye size={16} />}
                            </button>
                        )}
                        {entry && (
                            <button onClick={handleDelete} title="Удалить подсказку" className={iconButton}>
                                <Trash2 size={16} />
                            </button>
                        )}
                        <button
                            onClick={() => onEditingChange(true)}
                            title={entry ? 'Редактировать' : 'Добавить подсказку'}
                            className={`${iconButton} flex items-center gap-1 font-content`}
                        >
                            <Pencil size={16} />
                            {!entry && 'Добавить подсказку'}
                        </button>
                    </div>
                )}
            </TooltipView>
        );
    }

    return (
        <TooltipView subject={subject} blocks={null} isHidden={isHidden} notice={notice} pin={pin} className={className}>
            <div className="flex flex-col gap-[10px]">
                {draft.map((block, i) => (
                    <TooltipBlockEditor
                        key={block.uid}
                        block={block}
                        isFirst={i === 0}
                        isLast={i === draft.length - 1}
                        lockable={subject.type === 'topic' || subject.type === 'tag'}
                        onChange={(patch) => updateBlock(block.uid, patch)}
                        onMove={(direction) => moveBlock(i, direction)}
                        onRemove={() => setDraft((current) => current.filter((other) => other.uid !== block.uid))}
                    />
                ))}

                <SpaceMeter subject={subject} blocks={cleanBlocks(toBlocks(draft))} notice={notice} />

                <div className="flex flex-wrap items-center gap-[8px]">
                    <button
                        onClick={() => setDraft((current) => [...current, newDraftBlock()])}
                        className="font-content flex items-center gap-1 px-[10px] py-[5px] rounded-[8px] bg-gray-100 hover:bg-gray-200"
                    >
                        <Plus size={16} /> Блок
                    </button>
                    <div className="flex-1" />
                    <button
                        onClick={() => onEditingChange(false)}
                        className="font-content px-[10px] py-[5px] rounded-[8px] bg-gray-100 hover:bg-gray-200"
                    >
                        Отмена
                    </button>
                    <button
                        onClick={handleSave}
                        disabled={saving}
                        className="font-content flex items-center gap-1 px-[10px] py-[5px] rounded-[8px] bg-green-100 hover:bg-green-200 disabled:opacity-50"
                    >
                        <Check size={16} /> Сохранить
                    </button>
                </div>
            </div>
        </TooltipView>
    );
}
