'use client'

import { useEffect, useRef, useState } from 'react';
import { Pencil, Save, X, ImagePlus, Trash2, ChevronUp, ChevronDown, Eye, EyeOff } from 'lucide-react';
import { TheorySlide, updateTheorySlide, uploadTheoryImage } from '@/lib/utils/api';

const API_URL = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8000';

export default function TheorySlideCard({
    slide,
    isTeacher,
    canMoveUp,
    canMoveDown,
    onReload,
    onMove,
    onDelete,
    onToggleHidden,
}: {
    slide: TheorySlide;
    isTeacher: boolean;
    canMoveUp: boolean;
    canMoveDown: boolean;
    onReload: () => void;
    onMove: (direction: 'up' | 'down') => void;
    onDelete: () => void;
    onToggleHidden: () => void;
}) {
    const [editing, setEditing] = useState(false);
    const [saving, setSaving] = useState(false);
    const editorRef = useRef<HTMLDivElement>(null);
    const imageInputRef = useRef<HTMLInputElement>(null);
    const [selectedImage, setSelectedImage] = useState<HTMLImageElement | null>(null);
    const [imageWidth, setImageWidth] = useState(300);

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

    const isEmpty = !slide.content?.text?.trim();

    const btn = "p-1.5 rounded-lg flex items-center justify-center";

    return (
        <div
            className="bg-white rounded-[10px] border border-gray-200 overflow-hidden flex"
            style={{ opacity: slide.is_hidden ? 0.55 : 1 }}
        >
            <div className="flex-1 min-w-0">
                {!editing ? (
                    <div className="p-[24px] min-h-[340px] prose max-w-none">
                        {isEmpty ? (
                            <span className="text-gray-400 italic">Пустой слайд</span>
                        ) : (
                            <div dangerouslySetInnerHTML={{ __html: slide.content.text }} />
                        )}
                    </div>
                ) : (
                    <div className="p-[24px]">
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
                                        type="range" min={50} max={800} value={imageWidth}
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
                            className="min-h-[340px] border-2 border-gray-200 rounded p-3 focus:outline-none focus:border-green-400 prose max-w-none"
                        />
                    </div>
                )}
            </div>

            {isTeacher && (
                <div className="flex flex-col gap-2 p-2 border-l border-gray-200 bg-gray-50 shrink-0">
                    {!editing ? (
                        <>
                            <button
                                onClick={startEditing}
                                title="Редактировать"
                                className={`${btn} text-white`}
                                style={{ backgroundColor: '#4b5563' }}
                            >
                                <Pencil size={16} />
                            </button>
                            <button
                                onClick={onToggleHidden}
                                title={slide.is_hidden ? 'Показать студентам' : 'Скрыть от студентов'}
                                className={`${btn} bg-gray-100 hover:bg-gray-200 text-gray-700`}
                            >
                                {slide.is_hidden ? <EyeOff size={16} /> : <Eye size={16} />}
                            </button>
                            <button
                                onClick={() => onMove('up')}
                                disabled={!canMoveUp}
                                title="Переместить выше"
                                className={`${btn} bg-gray-100 hover:bg-gray-200 text-gray-700 disabled:opacity-30 disabled:cursor-default`}
                            >
                                <ChevronUp size={16} />
                            </button>
                            <button
                                onClick={() => onMove('down')}
                                disabled={!canMoveDown}
                                title="Переместить ниже"
                                className={`${btn} bg-gray-100 hover:bg-gray-200 text-gray-700 disabled:opacity-30 disabled:cursor-default`}
                            >
                                <ChevronDown size={16} />
                            </button>
                            <button
                                onClick={onDelete}
                                title="Удалить слайд"
                                className={`${btn} bg-red-50 hover:bg-red-100 text-red-600`}
                            >
                                <Trash2 size={16} />
                            </button>
                        </>
                    ) : (
                        <>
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
                        </>
                    )}
                </div>
            )}
        </div>
    );
}
