'use client';

import { useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Eye, EyeOff, FilePlus, Images, Trash2 } from 'lucide-react';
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
    hidden?: boolean;
}

let nextKey = 0;

export function toEditablePages(pages: (string | { html: string; hidden?: boolean })[]): EditablePage[] {
    return pages.map((page) => (typeof page === 'string' ? { key: nextKey++, html: page } : { key: nextKey++, html: page.html, hidden: page.hidden === true }));
}

export function SolutionPagesEditor({
    title,
    pages,
    onChange,
    uploadImage,
    hideable = false,
}: {
    title?: string;
    pages: EditablePage[];
    onChange: (pages: EditablePage[]) => void;
    uploadImage: (file: File) => Promise<string | null>;
    hideable?: boolean;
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
            if (url) added.push({ key: nextKey++, html: `<img src="${escapeAttribute(url)}" />`, hidden: hideable || undefined });
        }
        setUploading(false);
        if (imagesRef.current) imagesRef.current.value = '';
        onChange([...pages, ...added]);
    };

    return (
        <section>
            {title && <h3 className="font-bold mb-1">{title}</h3>}
            {!hideable && (
                <p className="text-xs text-gray-500 mb-2">
                    Каждая страница — как слайд теории: текст, формулы и изображения. Страница из одной картинки показывается в её собственном размере.
                </p>
            )}
            <div className="flex flex-col gap-4">
                {pages.map((page, index) => (
                    <div key={page.key} className={`rounded-lg border p-3 ${page.hidden ? 'border-dashed border-gray-400 bg-gray-100' : 'border-gray-200 bg-gray-50'}`}>
                        <div className="flex items-center gap-1 mb-2">
                            <span className="text-sm font-semibold text-gray-700 mr-auto">
                                Страница {index + 1}
                                {page.hidden && <span className="ml-2 font-normal text-gray-500">скрыта от учеников</span>}
                            </span>
                            {hideable && (
                                <button
                                    type="button"
                                    onClick={() => onChange(pages.map((other) => (other.key === page.key ? { ...other, hidden: !other.hidden } : other)))}
                                    title={page.hidden ? 'Показать ученикам' : 'Скрыть от учеников'}
                                    aria-label={page.hidden ? 'Показать ученикам' : 'Скрыть от учеников'}
                                    className={btn}
                                >
                                    {page.hidden ? <EyeOff size={16} /> : <Eye size={16} />}
                                </button>
                            )}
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
                            hints={!hideable}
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
                        onClick={() => onChange([...pages, { key: nextKey++, html: '', hidden: hideable || undefined }])}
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

export function pagesForSave(pages: EditablePage[]): { html: string; hidden?: boolean }[] {
    return pages.filter(({ html }) => !isEmptyPage(html)).map(({ html, hidden }) => (hidden ? { html, hidden } : { html }));
}
