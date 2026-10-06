'use client'

import { useRef, useState } from 'react';
import RichPageEditor, { editorHtml } from '@/components/editor/RichPageEditor';
import { Pencil, Save, X, Trash2, ChevronLeft, ChevronRight, Eye, EyeOff, Tag, Plus, Copy, Check, ExternalLink, ListChecks } from 'lucide-react';
import { BASIC_THEORY_TASK, SlideGroup, TheorySlide, updateTheorySlide, uploadTheoryImage } from '@/lib/utils/api';
import { TASK_IDS, taskIdOf, taskNumberOf } from '@/lib/utils/tasks';
import { groupOf, slideOutlineStyle } from '@/lib/utils/slideGroups';
import { copySlideImage, openSlideImage } from '@/lib/utils/slideImage';
import { SlidePreview, SLIDE_WIDTH, SLIDE_HEIGHT } from './ScaledSlide';

const API_URL = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8000';

export default function TheorySlideCard({
    slide,
    isTeacher,
    groups = [],
    showGroupLabel = false,
    canMoveUp,
    canMoveDown,
    onReload,
    onMove,
    onDelete,
    onToggleHidden,
    onSetGroup,
    onSetTasks,
    onInsert,
    onOpen,
}: {
    slide: TheorySlide;
    isTeacher: boolean;
    groups?: SlideGroup[];
    showGroupLabel?: boolean;
    canMoveUp: boolean;
    canMoveDown: boolean;
    onReload: () => void;
    onMove: (direction: 'up' | 'down') => void;
    onDelete: () => void;
    onToggleHidden: () => void;
    onSetGroup?: (groupId: number | null) => void;
    onSetTasks?: (taskIds: number[]) => void;
    onInsert?: (side: 'left' | 'right') => void;
    onOpen: () => void;
}) {
    const [editing, setEditing] = useState(false);
    const [saving, setSaving] = useState(false);
    const editorRef = useRef<HTMLDivElement>(null);
    const [groupMenu, setGroupMenu] = useState(false);
    const [taskMenu, setTaskMenu] = useState(false);
    const [photo, setPhoto] = useState<'open' | 'copy' | 'done' | 'failed' | null>(null);
    const group = groupOf(groups, slide);
    const pendingReveal = !!slide.pendingReveal && slide.is_hidden;
    const hiddenTitle = slide.pendingCreate
        ? 'Новый слайд — появится у учеников после публикации'
        : pendingReveal
          ? 'Показ запланирован — опубликуйте изменения. Нажмите, чтобы отменить'
          : slide.is_hidden
            ? 'Показать студентам'
            : 'Скрыть от студентов';

    const startEditing = () => setEditing(true);
    const cancelEditing = () => setEditing(false);

    const handleSave = async () => {
        setSaving(true);
        const text = editorHtml(editorRef.current);
        const ok = await updateTheorySlide(slide.id, text);
        setSaving(false);
        if (ok) {
            setEditing(false);
            onReload();
        }
    };

    const uploadImage = async (file: File) => {
        const filename = await uploadTheoryImage(slide.id, file);
        return filename ? `${API_URL}/uploads/theory/${filename}` : null;
    };

    const btn = "p-1.5 rounded-lg flex items-center justify-center";

    if (editing) {
        return (
            <div className="col-span-full bg-white rounded-[10px] border border-gray-200 overflow-hidden flex">
                <div className="flex-1 min-w-0 p-[24px] overflow-x-auto">
                    <RichPageEditor
                        editorRef={editorRef}
                        initialHtml={slide.content?.text || ''}
                        uploadImage={uploadImage}
                        pageWidth={SLIDE_WIDTH}
                        maxImageWidth={SLIDE_WIDTH - 48}
                        minHeight={SLIDE_HEIGHT}
                    />
                </div>
                <div className="flex flex-col gap-2 p-2 border-l border-gray-200 bg-gray-50 shrink-0">
                    <button
                        onClick={handleSave}
                        disabled={saving}
                        title="Сохранить"
                        className={`${btn} text-white disabled:opacity-60`}
                        style={{ backgroundColor: 'var(--success)' }}
                    >
                        <Save size={16} />
                    </button>
                    <button
                        onClick={cancelEditing}
                        title="Отмена"
                        className={`${btn} bg-gray-200 hover:bg-gray-300 text-gray-800`}
                    >
                        <X size={16} />
                    </button>
                </div>
            </div>
        );
    }

    const text = slide.content?.text || '';

    const openPhoto = async () => {
        setPhoto('open');
        const ok = await openSlideImage(text);
        setPhoto(ok ? null : 'failed');
    };

    const copyPhoto = async () => {
        setPhoto('copy');
        const ok = await copySlideImage(text);
        setPhoto(ok ? 'done' : 'failed');
        setTimeout(() => setPhoto(null), 1500);
    };

    const photoButtons = (
        <>
            <button
                onClick={copyPhoto}
                disabled={photo === 'open' || photo === 'copy'}
                title={photo === 'failed' ? 'Браузер не разрешил копирование' : 'Копировать слайд картинкой'}
                className={`${btn} ${
                    photo === 'done'
                        ? 'bg-green-100 text-green-700'
                        : 'bg-gray-100 hover:bg-gray-200 text-gray-700'
                } disabled:opacity-50 disabled:cursor-default`}
            >
                {photo === 'done' ? <Check size={16} /> : <Copy size={16} />}
            </button>
            <button
                onClick={openPhoto}
                disabled={photo === 'open' || photo === 'copy'}
                title="Открыть слайд картинкой в новой вкладке"
                className={`${btn} bg-gray-100 hover:bg-gray-200 text-gray-700 disabled:opacity-50 disabled:cursor-default`}
            >
                <ExternalLink size={16} />
            </button>
        </>
    );

    const insertButton = (side: 'left' | 'right') => (
        <button
            onClick={() => onInsert?.(side)}
            title={side === 'left' ? 'Добавить слайд слева' : 'Добавить слайд справа'}
            className={`${btn} bg-gray-100 hover:bg-gray-200 text-gray-700`}
        >
            <span className="flex items-center gap-[1px]">
                {side === 'left' && <span className="w-[2px] h-[14px] rounded-sm bg-current" />}
                <Plus size={13} />
                {side === 'right' && <span className="w-[2px] h-[14px] rounded-sm bg-current" />}
            </span>
        </button>
    );

    const groupLabel = (
        <div className="h-[20px] mb-1 flex items-center">
            {group && (
                <span
                    className="inline-flex items-center gap-1.5 max-w-full px-2 py-0.5 rounded-md text-[11px] font-medium"
                    style={{ backgroundColor: `${group.color}1f`, color: group.color }}
                >
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: group.color }} />
                    <span className="truncate">{group.title}</span>
                </span>
            )}
        </div>
    );

    const groupPicker = (
        <div className="relative">
            <button
                onClick={() => setGroupMenu((open) => !open)}
                title={group ? `Группа: ${group.title}` : 'Без группы'}
                className={`${btn} bg-gray-100 hover:bg-gray-200 text-gray-700`}
                style={group ? { color: group.color } : undefined}
            >
                <Tag size={16} />
            </button>
            {groupMenu && (
                <div className="absolute right-0 top-full mt-1 w-[180px] max-h-[180px] overflow-y-auto rounded-lg border border-gray-200 bg-white shadow-lg py-1 z-20">
                    <button
                        onClick={() => {
                            setGroupMenu(false);
                            onSetGroup?.(null);
                        }}
                        className={`w-full text-left px-3 py-1.5 text-sm hover:bg-gray-100 ${slide.group_id == null ? 'font-semibold' : ''}`}
                    >
                        Без группы
                    </button>
                    {groups.map((item) => (
                        <button
                            key={item.id}
                            onClick={() => {
                                setGroupMenu(false);
                                onSetGroup?.(item.id);
                            }}
                            className={`w-full text-left px-3 py-1.5 text-sm hover:bg-gray-100 flex items-center gap-2 ${slide.group_id === item.id ? 'font-semibold' : ''}`}
                        >
                            <span
                                className="w-3 h-3 rounded-full shrink-0"
                                style={{ backgroundColor: item.color }}
                            />
                            <span className="truncate">{item.title}</span>
                        </button>
                    ))}
                    {groups.length === 0 && (
                        <div className="px-3 py-1.5 text-sm text-gray-400">Групп пока нет</div>
                    )}
                </div>
            )}
        </div>
    );

    const tasks = slide.tasks ?? [slide.task_id];
    const basic = tasks.includes(BASIC_THEORY_TASK);
    const taskNames = tasks.filter((t) => t !== BASIC_THEORY_TASK).map((t) => taskIdOf(t));
    const toggleTask = (task: number) => {
        const next = task === BASIC_THEORY_TASK
            ? [BASIC_THEORY_TASK]
            : tasks.includes(task)
                ? tasks.filter((t) => t !== task)
                : [...tasks.filter((t) => t !== BASIC_THEORY_TASK), task];
        onSetTasks?.(next);
    };
    const chip = (active: boolean) =>
        `h-7 rounded-md text-[12px] font-medium tabular-nums border ${
            active ? 'bg-gray-800 border-gray-800 text-white' : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-100'
        }`;

    const taskPicker = (
        <div className="relative">
            <button
                onClick={() => setTaskMenu((open) => !open)}
                title={basic ? 'Базовая теория — только на странице теории' : `Задания: ${taskNames.join(', ')}`}
                className={`${btn} bg-gray-100 hover:bg-gray-200 text-gray-700`}
            >
                <ListChecks size={16} />
            </button>
            {taskMenu && (
                <div className="absolute right-0 top-full mt-1 w-[232px] rounded-lg border border-gray-200 bg-white shadow-lg p-2 z-20 flex flex-col gap-2">
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">Где показывать слайд</div>
                    <button onClick={() => toggleTask(BASIC_THEORY_TASK)} className={chip(basic)}>
                        Базовая теория
                    </button>
                    <div className="grid grid-cols-6 gap-1">
                        {TASK_IDS.map((cardId) => {
                            const task = taskNumberOf(cardId);
                            return (
                                <button
                                    key={cardId}
                                    onClick={() => toggleTask(task)}
                                    className={`${chip(tasks.includes(task))} ${cardId.includes('-') ? 'col-span-2' : ''}`}
                                >
                                    {cardId}
                                </button>
                            );
                        })}
                    </div>
                    <div className="text-[11px] leading-snug text-gray-500">
                        Слайд может быть в нескольких заданиях. Базовая теория видна только на странице теории.
                    </div>
                </div>
            )}
        </div>
    );

    return (
        <div className="min-w-0">
            {showGroupLabel && groupLabel}
        <div
            onClick={onOpen}
            className="group relative aspect-[4/3] rounded-[10px] border border-gray-200 overflow-hidden cursor-zoom-in"
            style={{ opacity: slide.is_hidden ? 0.55 : 1, ...slideOutlineStyle(group) }}
        >
            <SlidePreview html={slide.content?.text || ''} />
            {isTeacher && (slide.pendingCreate || pendingReveal) && (
                <div className="absolute bottom-2 left-2 px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[11px] font-medium">
                    {slide.pendingCreate ? 'Новый — после публикации' : 'Показ после публикации'}
                </div>
            )}
            <div
                onClick={(e) => e.stopPropagation()}
                className="absolute top-2 right-2 flex gap-1 p-1 rounded-lg bg-white/90 shadow opacity-0 group-hover:opacity-100 transition-opacity cursor-default"
            >
                {photoButtons}
                {isTeacher && (
                    <>
                    <button
                        onClick={startEditing}
                        title="Редактировать"
                        className={`${btn} text-white`}
                        style={{ backgroundColor: '#4b5563' }}
                    >
                        <Pencil size={16} />
                    </button>
                    {onSetGroup && groupPicker}
                    {onSetTasks && taskPicker}
                    <button
                        onClick={onToggleHidden}
                        disabled={slide.pendingCreate}
                        title={hiddenTitle}
                        className={`${btn} ${
                            pendingReveal
                                ? 'bg-amber-100 hover:bg-amber-200 text-amber-700'
                                : 'bg-gray-100 hover:bg-gray-200 text-gray-700'
                        } disabled:cursor-default`}
                    >
                        {slide.is_hidden && !pendingReveal ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                    <button
                        onClick={() => onMove('up')}
                        disabled={!canMoveUp}
                        title="Переместить раньше"
                        className={`${btn} bg-gray-100 hover:bg-gray-200 text-gray-700 disabled:opacity-30 disabled:cursor-default`}
                    >
                        <ChevronLeft size={16} />
                    </button>
                    <button
                        onClick={() => onMove('down')}
                        disabled={!canMoveDown}
                        title="Переместить позже"
                        className={`${btn} bg-gray-100 hover:bg-gray-200 text-gray-700 disabled:opacity-30 disabled:cursor-default`}
                    >
                        <ChevronRight size={16} />
                    </button>
                    <button
                        onClick={onDelete}
                        title={taskNames.length > 1 ? `Удалить слайд из всех заданий (${taskNames.join(', ')})` : 'Удалить слайд'}
                        className={`${btn} bg-red-50 hover:bg-red-100 text-red-600`}
                    >
                        <Trash2 size={16} />
                    </button>
                    {onInsert && insertButton('left')}
                    {onInsert && insertButton('right')}
                    </>
                )}
            </div>
        </div>
        </div>
    );
}
