'use client';

import { ReactNode, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Bold, Code2, ImagePlus, Italic, List, ListOrdered, Trash2, X } from 'lucide-react';
import SymbolPanel from '@/components/editor/SymbolPanel';
import { uploadTooltipImage } from '@/lib/utils/api';

const API_URL = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8000';
const IMAGE_MIN_WIDTH = 50;
const IMAGE_MAX_WIDTH = 420;
const IMAGE_DEFAULT_WIDTH = 300;

export interface DraftBlock {
    uid: string;
    title: string;
    body: string;
}

function Tool({
    title,
    onClick,
    onMouseDown,
    children,
}: {
    title: string;
    onClick: () => void;
    onMouseDown?: () => void;
    children: ReactNode;
}) {
    return (
        <button
            type="button"
            title={title}
            onMouseDown={(e) => {
                e.preventDefault();
                onMouseDown?.();
            }}
            onClick={onClick}
            className="p-[5px] rounded-[6px] text-gray-600 hover:bg-gray-100"
        >
            {children}
        </button>
    );
}

export default function TooltipBlockEditor({
    block,
    isFirst,
    isLast,
    onChange,
    onMove,
    onRemove,
}: {
    block: DraftBlock;
    isFirst: boolean;
    isLast: boolean;
    onChange: (patch: Partial<Pick<DraftBlock, 'title' | 'body'>>) => void;
    onMove: (direction: -1 | 1) => void;
    onRemove: () => void;
}) {
    const editorRef = useRef<HTMLDivElement>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const savedRange = useRef<Range | null>(null);
    const [selectedImage, setSelectedImage] = useState<HTMLImageElement | null>(null);
    const [imageWidth, setImageWidth] = useState(IMAGE_DEFAULT_WIDTH);
    const [uploading, setUploading] = useState(false);

    useEffect(() => {
        if (editorRef.current) editorRef.current.innerHTML = block.body;
    }, []);

    const sync = () => {
        const editor = editorRef.current;
        if (!editor) return;
        if (selectedImage && !editor.contains(selectedImage)) setSelectedImage(null);
        onChange({ body: editor.innerHTML });
    };

    const rememberSelection = () => {
        const selection = window.getSelection();
        if (selection && selection.rangeCount && editorRef.current?.contains(selection.anchorNode)) {
            savedRange.current = selection.getRangeAt(0).cloneRange();
        }
    };

    const restoreSelection = () => {
        const editor = editorRef.current;
        const selection = window.getSelection();
        if (!editor || !selection) return;
        editor.focus();
        selection.removeAllRanges();
        if (savedRange.current && editor.contains(savedRange.current.startContainer)) {
            selection.addRange(savedRange.current);
        } else {
            const range = document.createRange();
            range.selectNodeContents(editor);
            range.collapse(false);
            selection.addRange(range);
        }
    };

    const command = (name: string, value?: string) => {
        editorRef.current?.focus();
        document.execCommand(name, false, value);
        sync();
    };

    const toggleCode = () => {
        const anchor = window.getSelection()?.anchorNode ?? null;
        const element = anchor && (anchor.nodeType === Node.ELEMENT_NODE ? (anchor as Element) : anchor.parentElement);
        const insidePre = Boolean(element?.closest('pre') && editorRef.current?.contains(element));
        command('formatBlock', insidePre ? 'p' : 'pre');
    };

    const insertImages = async (files: File[]) => {
        const images = files.filter((file) => file.type.startsWith('image/'));
        if (images.length === 0) return;
        rememberSelection();
        setUploading(true);
        for (const file of images) {
            const filename = await uploadTooltipImage(file);
            if (!filename) continue;
            restoreSelection();
            const src = `${API_URL}/uploads/tooltips/${encodeURIComponent(filename)}`;
            document.execCommand('insertHTML', false, `<img src="${src}" style="width:${IMAGE_DEFAULT_WIDTH}px">`);
            rememberSelection();
        }
        setUploading(false);
        sync();
    };

    const handlePaste = (event: React.ClipboardEvent<HTMLDivElement>) => {
        const files = Array.from(event.clipboardData.files);
        event.preventDefault();
        if (files.some((file) => file.type.startsWith('image/'))) {
            insertImages(files);
            return;
        }
        document.execCommand('insertText', false, event.clipboardData.getData('text/plain'));
        sync();
    };

    const handleClick = (event: React.MouseEvent<HTMLDivElement>) => {
        const target = event.target as HTMLElement;
        editorRef.current?.querySelectorAll('img[data-selected]').forEach((image) => image.removeAttribute('data-selected'));
        if (target.tagName === 'IMG') {
            const image = target as HTMLImageElement;
            image.setAttribute('data-selected', '');
            setSelectedImage(image);
            setImageWidth(parseInt(image.style.width) || Math.round(image.getBoundingClientRect().width) || IMAGE_DEFAULT_WIDTH);
        } else {
            setSelectedImage(null);
        }
    };

    const handleImageWidth = (value: number) => {
        setImageWidth(value);
        if (!selectedImage) return;
        selectedImage.style.width = `${value}px`;
        sync();
    };

    const removeSelectedImage = () => {
        if (!selectedImage) return;
        selectedImage.remove();
        setSelectedImage(null);
        sync();
    };

    const iconButton = 'p-1.5 rounded-[8px] text-gray-600 hover:bg-gray-100 disabled:opacity-30';

    return (
        <div className="rounded-[12px] border-2 border-dashed border-gray-300 p-[10px] flex flex-col gap-[6px]">
            <div className="flex items-center gap-[4px]">
                <input
                    value={block.title}
                    onChange={(e) => onChange({ title: e.target.value })}
                    placeholder="Заголовок блока"
                    className="tooltip-block-title flex-1 min-w-0 px-[6px] py-[2px] rounded-[6px] bg-gray-50 ring-1 ring-gray-200 outline-none focus:bg-white focus:ring-gray-400"
                />
                <button onClick={() => onMove(-1)} disabled={isFirst} title="Выше" className={iconButton}>
                    <ArrowUp size={15} />
                </button>
                <button onClick={() => onMove(1)} disabled={isLast} title="Ниже" className={iconButton}>
                    <ArrowDown size={15} />
                </button>
                <button onClick={onRemove} title="Удалить блок" className={iconButton}>
                    <X size={15} />
                </button>
            </div>

            <div className="flex flex-wrap items-center gap-[2px]">
                <Tool title="Жирный (Ctrl+B)" onClick={() => command('bold')}><Bold size={15} /></Tool>
                <Tool title="Курсив (Ctrl+I)" onClick={() => command('italic')}><Italic size={15} /></Tool>
                <Tool title="Список" onClick={() => command('insertUnorderedList')}><List size={15} /></Tool>
                <Tool title="Нумерованный список" onClick={() => command('insertOrderedList')}><ListOrdered size={15} /></Tool>
                <Tool title="Блок кода (Python)" onClick={toggleCode}><Code2 size={15} /></Tool>
                <Tool
                    title="Изображение (или вставьте из буфера — Ctrl+V)"
                    onMouseDown={rememberSelection}
                    onClick={() => fileInputRef.current?.click()}
                >
                    <ImagePlus size={15} />
                </Tool>
                <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                        insertImages(Array.from(e.target.files ?? []));
                        e.target.value = '';
                    }}
                />
                {uploading && <span className="font-muted text-[var(--text-muted)] ml-[4px]">Загрузка…</span>}
            </div>

            {selectedImage && (
                <div className="flex items-center gap-[8px] font-muted">
                    <span>Ширина:</span>
                    <input
                        type="range"
                        min={IMAGE_MIN_WIDTH}
                        max={IMAGE_MAX_WIDTH}
                        value={Math.min(imageWidth, IMAGE_MAX_WIDTH)}
                        onChange={(e) => handleImageWidth(parseInt(e.target.value))}
                        className="flex-1"
                    />
                    <span className="w-[44px] text-right">{imageWidth}px</span>
                    <button onClick={removeSelectedImage} title="Удалить изображение" className={iconButton}>
                        <Trash2 size={14} />
                    </button>
                </div>
            )}

            <SymbolPanel editorRef={editorRef} />

            <div
                ref={editorRef}
                contentEditable
                suppressContentEditableWarning
                data-placeholder="Описание: текст, списки, код, изображения (Ctrl+V)"
                onInput={sync}
                onPaste={handlePaste}
                onClick={handleClick}
                onFocus={() => document.execCommand('defaultParagraphSeparator', false, 'p')}
                className="tooltip-rich tooltip-rich-editor min-h-[60px] -mx-[4px] px-[4px] py-[2px] rounded-[6px] bg-gray-50 ring-1 ring-gray-200 outline-none focus:bg-white focus:ring-gray-400"
            />
        </div>
    );
}
