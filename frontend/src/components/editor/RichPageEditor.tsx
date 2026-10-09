'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import { ImagePlus } from 'lucide-react';
import SymbolPanel from '@/components/editor/SymbolPanel';
import { escapeAttribute } from '@/lib/utils/richPage';

const DEFAULT_IMAGE_WIDTH = 300;
const MIN_IMAGE_WIDTH = 50;

export function editorHtml(element: HTMLElement | null): string {
    if (!element) return '';
    const clone = element.cloneNode(true) as HTMLElement;
    clone.querySelectorAll('img.rich-selected').forEach((img) => img.classList.remove('rich-selected'));
    clone.querySelectorAll('[class=""]').forEach((node) => node.removeAttribute('class'));
    return clone.innerHTML;
}

export default function RichPageEditor({
    editorRef,
    initialHtml,
    uploadImage,
    pageWidth,
    maxImageWidth = 800,
    minHeight = 120,
    onChange,
    hints = true,
}: {
    editorRef?: RefObject<HTMLDivElement | null>;
    initialHtml: string;
    uploadImage: (file: File) => Promise<string | null>;
    pageWidth?: number;
    maxImageWidth?: number;
    minHeight?: number;
    onChange?: (html: string) => void;
    hints?: boolean;
}) {
    const ownRef = useRef<HTMLDivElement>(null);
    const ref = editorRef ?? ownRef;
    const imageInputRef = useRef<HTMLInputElement>(null);
    const [selectedImage, setSelectedImage] = useState<HTMLImageElement | null>(null);
    const [imageWidth, setImageWidth] = useState(DEFAULT_IMAGE_WIDTH);
    const [uploading, setUploading] = useState(false);

    useEffect(() => {
        if (ref.current) ref.current.innerHTML = initialHtml;
    }, []);

    const emit = () => {
        if (ref.current && onChange) onChange(editorHtml(ref.current));
    };

    const select = (image: HTMLImageElement | null) => {
        selectedImage?.classList.remove('rich-selected');
        if (image) {
            image.classList.add('rich-selected');
            setImageWidth(parseInt(image.style.width) || image.offsetWidth || DEFAULT_IMAGE_WIDTH);
        }
        setSelectedImage(image);
    };

    useEffect(() => () => {
        selectedImage?.classList.remove('rich-selected');
    }, [selectedImage]);

    const handleClick = (event: React.MouseEvent) => {
        const target = event.target as HTMLElement;
        select(target.tagName === 'IMG' ? (target as HTMLImageElement) : null);
    };

    const handleWidth = (value: number) => {
        setImageWidth(value);
        if (selectedImage) selectedImage.style.width = `${value}px`;
        emit();
    };

    const insertImage = async (files: FileList | null) => {
        const file = files?.[0];
        if (!file) return;
        setUploading(true);
        const url = await uploadImage(file);
        setUploading(false);
        if (imageInputRef.current) imageInputRef.current.value = '';
        if (!url) return;
        ref.current?.focus();
        const width = Math.min(DEFAULT_IMAGE_WIDTH, maxImageWidth);
        document.execCommand('insertHTML', false, `<img src="${escapeAttribute(url)}" style="width:${width}px; max-width:100%;" />`);
        emit();
    };

    return (
        <div className="flex flex-col gap-2 min-w-0">
            <div className="flex items-center gap-3 flex-wrap">
                <button
                    type="button"
                    onClick={() => imageInputRef.current?.click()}
                    disabled={uploading}
                    className="px-2 py-1 rounded-lg border-2 border-gray-200 hover:bg-gray-100 text-sm flex items-center gap-1 disabled:opacity-50"
                >
                    <ImagePlus size={16} /> {uploading ? 'Загрузка…' : 'Изображение'}
                </button>
                <input ref={imageInputRef} type="file" accept="image/*" className="hidden" onChange={(e) => insertImage(e.target.files)} />
                {selectedImage ? (
                    <div className="flex items-center gap-2 text-sm">
                        <span>Ширина:</span>
                        <input
                            type="range"
                            min={MIN_IMAGE_WIDTH}
                            max={maxImageWidth}
                            value={Math.min(imageWidth, maxImageWidth)}
                            onChange={(e) => handleWidth(parseInt(e.target.value))}
                        />
                        <span className="w-12 text-right">{imageWidth}px</span>
                    </div>
                ) : pageWidth && hints ? (
                    <span className="text-xs text-gray-500">
                        Два изображения подряд встают рядом, если вместе с отступом 12px они не шире {maxImageWidth}px
                    </span>
                ) : null}
            </div>
            <SymbolPanel editorRef={ref} onInsert={emit} />
            <div className={pageWidth ? 'overflow-x-auto' : undefined}>
                <div
                    ref={ref}
                    contentEditable
                    suppressContentEditableWarning
                    onClick={handleClick}
                    onInput={emit}
                    style={pageWidth ? { width: pageWidth, minHeight, padding: 22 } : { minHeight }}
                    className={`kege-content rich-page rich-page-editor bg-white border-2 border-gray-200 rounded focus:outline-none focus:border-green-400 ${pageWidth ? 'shrink-0' : 'p-3'}`}
                />
            </div>
        </div>
    );
}
