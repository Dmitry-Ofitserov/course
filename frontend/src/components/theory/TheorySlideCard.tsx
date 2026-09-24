'use client'

import { useEffect, useRef, useState } from 'react';
import { Pencil, Save, X, ImagePlus, Trash2, ChevronLeft, ChevronRight, Eye, EyeOff, Tag, Plus, Copy, Check, ExternalLink } from 'lucide-react';
import { SlideGroup, TheorySlide, updateTheorySlide, uploadTheoryImage } from '@/lib/utils/api';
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
    onInsert?: (side: 'left' | 'right') => void;
    onOpen: () => void;
}) {
    const [editing, setEditing] = useState(false);
    const [saving, setSaving] = useState(false);
    const editorRef = useRef<HTMLDivElement>(null);
    const imageInputRef = useRef<HTMLInputElement>(null);
    const [selectedImage, setSelectedImage] = useState<HTMLImageElement | null>(null);
    const [imageWidth, setImageWidth] = useState(300);
    const [groupMenu, setGroupMenu] = useState(false);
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

    useEffect(() => {
        if (editing && editorRef.current) {
            editorRef.current.innerHTML = slide.content?.text || '';
        }
    }, [editing]);

    const startEditing = () => {
        setSelectedImage(null);
        setEditing(true);
    };

    const cancelEditing = () => {
        setSelectedImage(null);
        setEditing(false);
    };

    const handleSave = async () => {
        setSaving(true);
        const text = editorRef.current?.innerHTML ?? '';
        const ok = await updateTheorySlide(slide.id, text);
        setSaving(false);
        if (ok) {
            setEditing(false);
            onReload();
        }
    };

    const handleEditorClick = (e: React.MouseEvent) => {
        const target = e.target as HTMLElement;
        if (target.tagName === 'IMG') {
            const img = target as HTMLImageElement;
            setSelectedImage(img);
            setImageWidth(parseInt(img.style.width) || img.offsetWidth || 300);
        } else {
            setSelectedImage(null);
        }
    };

    const handleImageWidth = (value: number) => {
        setImageWidth(value);
        if (selectedImage) selectedImage.style.width = `${value}px`;
    };

    const insertImage = async (files: FileList | null) => {
        if (!files || !files[0]) return;
        const filename = await uploadTheoryImage(slide.id, files[0]);
        if (!filename) return;
        const url = `${API_URL}/uploads/theory/${filename}`;
        editorRef.current?.focus();
        document.execCommand('insertHTML', false, `<img src="${url}" style="width:300px; max-width:100%;" />`);
    };

    const btn = "p-1.5 rounded-lg flex items-center justify-center";

    if (editing) {
        return (
            <div className="col-span-full bg-white rounded-[10px] border border-gray-200 overflow-hidden flex">
                <div className="flex-1 min-w-0 p-[24px] overflow-x-auto">
                    <div className="flex items-center gap-3 mb-2">
                        <button
                            onClick={() => imageInputRef.current?.click()}
                            className="px-2 py-1 rounded-lg border-2 border-gray-200 hover:bg-gray-100 text-sm flex items-center gap-1"
                        >
                            <ImagePlus size={16} /> Изображение
                        </button>
                        <input ref={imageInputRef} type="file" accept="image/*" className="hidden" onChange={(e) => insertImage(e.target.files)} />
                        {selectedImage && (
                            <div className="flex items-center gap-2 text-sm">
                                <span>Ширина:</span>
                                <input
                                    type="range" min={50} max={SLIDE_WIDTH - 48} value={imageWidth}
                                    onChange={(e) => handleImageWidth(parseInt(e.target.value))}
                                />
                                <span className="w-12 text-right">{imageWidth}px</span>
                            </div>
                        )}
                    </div>
                    <div
                        ref={editorRef}
                        contentEditable
                        suppressContentEditableWarning
                        onClick={handleEditorClick}
                        style={{ width: SLIDE_WIDTH, minHeight: SLIDE_HEIGHT }}
                        className="border-2 border-gray-200 rounded p-[22px] focus:outline-none focus:border-green-400 prose max-w-none"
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
                        title="Удалить слайд"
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
