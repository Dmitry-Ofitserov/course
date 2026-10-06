'use client';

import { useRef, useState } from 'react';
import { ChevronDown, ChevronUp, FilePlus, Images, Trash2 } from 'lucide-react';
import { FrameGrid } from '@/components/FrameViewer';
import RichPageEditor from '@/components/editor/RichPageEditor';
import { escapeAttribute } from '@/lib/utils/richPage';
import { SlidePreview, SlideViewer, SLIDE_WIDTH } from './ScaledSlide';

const EMPTY_PAGE = 'Пустая страница';
export const PAGE_CONTENT_WIDTH = SLIDE_WIDTH - 48;

export default function SolutionPages({ pages }: { pages: string[] }) {
    const [viewed, setViewed] = useState<number | null>(null);
    return (
        <>
            <FrameGrid>
                {pages.map((html, index) => (
                    <button
                        key={index}
                        type="button"
                        onClick={() => setViewed(index)}
                        className="relative block aspect-[4/3] border rounded overflow-hidden cursor-zoom-in"
                    >
                        <SlidePreview html={html} emptyText={EMPTY_PAGE} />
                    </button>
                ))}
            </FrameGrid>
            {viewed !== null && viewed < pages.length && (
                <SlideViewer
                    slides={pages}
                    index={viewed}
                    onSelect={setViewed}
                    onClose={() => setViewed(null)}
                    emptyText={EMPTY_PAGE}
                />
            )}
        </>
    );
}

export interface EditablePage {
    key: number;
    html: string;
}

let nextKey = 0;

export function toEditablePages(pages: string[]): EditablePage[] {
    return pages.map((html) => ({ key: nextKey++, html }));
}

export function SolutionPagesEditor({
    title,
    pages,
    onChange,
    uploadImage,
}: {
    title: string;
    pages: EditablePage[];
    onChange: (pages: EditablePage[]) => void;
    uploadImage: (file: File) => Promise<string | null>;
}) {
    const imagesRef = useRef<HTMLInputElement>(null);
    const [uploading, setUploading] = useState(false);
    const btn = 'p-1 rounded hover:bg-gray-200 text-gray-600 disabled:opacity-30 disabled:hover:bg-transparent';

    const update = (key: number, html: string) => onChange(pages.map((page) => (page.key === key ? { ...page, html } : page)));
    const move = (index: number, direction: -1 | 1) => {
        const target = index + direction;
        if (target < 0 || target >= pages.length) return;
        const next = [...pages];
        [next[index], next[target]] = [next[target], next[index]];
        onChange(next);
    };

    const addImagePages = async (files: FileList | null) => {
        if (!files?.length) return;
        setUploading(true);
        const added: EditablePage[] = [];
        for (const file of Array.from(files)) {
            const url = await uploadImage(file);
            if (url) added.push({ key: nextKey++, html: `<img src="${escapeAttribute(url)}" />` });
        }
        setUploading(false);
        if (imagesRef.current) imagesRef.current.value = '';
        onChange([...pages, ...added]);
    };

    return (
        <section>
            <h3 className="font-bold mb-1">{title}</h3>
            <p className="text-xs text-gray-500 mb-2">
                Каждая страница — как слайд теории: текст, формулы и изображения. Страница из одной картинки показывается в её собственном размере.
            </p>
            <div className="flex flex-col gap-4">
                {pages.map((page, index) => (
                    <div key={page.key} className="rounded-lg border border-gray-200 bg-gray-50 p-3">
                        <div className="flex items-center gap-1 mb-2">
                            <span className="text-sm font-semibold text-gray-700 mr-auto">Страница {index + 1}</span>
                            <button type="button" onClick={() => move(index, -1)} disabled={index === 0} title="Выше" className={btn}>
                                <ChevronUp size={16} />
                            </button>
                            <button type="button" onClick={() => move(index, 1)} disabled={index === pages.length - 1} title="Ниже" className={btn}>
                                <ChevronDown size={16} />
                            </button>
                            <button
                                type="button"
                                onClick={() => onChange(pages.filter((other) => other.key !== page.key))}
                                title="Удалить страницу"
                                className="p-1 rounded hover:bg-red-100 text-red-600"
                            >
                                <Trash2 size={16} />
                            </button>
                        </div>
                        <RichPageEditor
                            initialHtml={page.html}
                            uploadImage={uploadImage}
                            pageWidth={SLIDE_WIDTH}
                            maxImageWidth={PAGE_CONTENT_WIDTH}
                            minHeight={200}
                            onChange={(html) => update(page.key, html)}
                        />
                    </div>
                ))}
                <div className="flex gap-2">
                    <button
                        type="button"
                        onClick={() => onChange([...pages, { key: nextKey++, html: '' }])}
                        className="px-3 py-1.5 rounded-lg border-2 border-dashed border-gray-300 hover:border-green-500 hover:text-green-600 text-sm text-gray-600 flex items-center gap-1.5"
                    >
                        <FilePlus size={16} /> Страница
                    </button>
                    <button
                        type="button"
                        onClick={() => imagesRef.current?.click()}
                        disabled={uploading}
                        className="px-3 py-1.5 rounded-lg border-2 border-dashed border-gray-300 hover:border-green-500 hover:text-green-600 text-sm text-gray-600 flex items-center gap-1.5 disabled:opacity-50"
                    >
                        <Images size={16} /> {uploading ? 'Загрузка…' : 'Страницы из изображений'}
                    </button>
                    <input ref={imagesRef} type="file" accept="image/*" multiple className="hidden" onChange={(e) => addImagePages(e.target.files)} />
                </div>
            </div>
        </section>
    );
}

function isEmptyPage(html: string): boolean {
    return !/<(img|table|pre|hr)\b/i.test(html) && !html.replace(/<[^>]*>/g, '').replace(/&nbsp;|\u00a0/g, '').trim();
}

export function pagesForSave(pages: EditablePage[]): { html: string }[] {
    return pages.filter(({ html }) => !isEmptyPage(html)).map(({ html }) => ({ html }));
}
