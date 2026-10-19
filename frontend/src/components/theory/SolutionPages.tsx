'use client';

import { useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Eye, EyeOff, FilePlus, Images, Pencil, Trash2 } from 'lucide-react';
import { FrameGrid } from '@/components/FrameViewer';
import { PageBoardEditor } from '@/components/board/SlideBoardEditor';
import { imageBoard, renderBoardHtml, textIsEmpty, type SlideBoard } from '@/lib/utils/slideBoard';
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
    board?: SlideBoard | null;
}

let nextKey = 0;

type StoredPage = string | { html: string; hidden?: boolean; board?: SlideBoard | null };

export function toEditablePages(pages: StoredPage[]): EditablePage[] {
    return pages.map((page) => (typeof page === 'string'
        ? { key: nextKey++, html: page }
        : { key: nextKey++, html: page.html, hidden: page.hidden === true, ...(page.board ? { board: page.board } : {}) }));
}

export function pageShape(pages: EditablePage[]): string {
    return JSON.stringify(pages.map(({ html, hidden, board }) => [html, !!hidden, board ?? null]));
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
    const [editingKey, setEditingKey] = useState<number | null>(null);
    const btn = 'p-1 rounded hover:bg-gray-200 text-gray-600 disabled:opacity-30 disabled:hover:bg-transparent';
    const editing = pages.find((page) => page.key === editingKey);

    const move = (index: number, direction: -1 | 1) => {
        const target = index + direction;
        if (target < 0 || target >= pages.length) return;
        const next = [...pages];
        [next[index], next[target]] = [next[target], next[index]];
        onChange(next);
    };

    const addBlankPage = () => {
        const page: EditablePage = { key: nextKey++, html: '', hidden: hideable || undefined };
        onChange([...pages, page]);
        setEditingKey(page.key);
    };

    const addImagePages = async (files: FileList | null) => {
        if (!files?.length) return;
        setUploading(true);
        const added: EditablePage[] = [];
        for (const file of Array.from(files)) {
            const url = await uploadImage(file);
            if (!url) continue;
            const board = await imageBoard(url);
            added.push({ key: nextKey++, html: renderBoardHtml(board), board, hidden: hideable || undefined });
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
                    Каждая страница — своя доска, как слайд теории: рисунки, текст с формулами и изображения. Ученики видят только то, что внутри рамки слайда.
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
                            <button
                                type="button"
                                onClick={() => setEditingKey(page.key)}
                                className="mr-1 px-2 py-0.5 rounded-md border border-gray-300 bg-white hover:bg-gray-100 text-sm text-gray-700 flex items-center gap-1"
                            >
                                <Pencil size={14} /> Редактировать
                            </button>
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
                        <button
                            type="button"
                            onClick={() => setEditingKey(page.key)}
                            title="Редактировать на доске"
                            className="relative block w-full max-w-[480px] aspect-[4/3] border border-gray-200 rounded overflow-hidden cursor-pointer"
                        >
                            <SlidePreview html={page.html} emptyText={EMPTY_PAGE} />
                        </button>
                    </div>
                ))}
                <div className="flex gap-2">
                    <button
                        type="button"
                        onClick={addBlankPage}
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
            {editing && (
                <PageBoardEditor
                    title={`${title ?? 'Решение'} · страница ${pages.indexOf(editing) + 1}`}
                    html={editing.html}
                    board={editing.board}
                    uploadImage={uploadImage}
                    onSave={(html, board) => {
                        onChange(pages.map((page) => (page.key === editing.key ? { ...page, html, board } : page)));
                        return true;
                    }}
                    onClose={() => setEditingKey(null)}
                />
            )}
        </section>
    );
}

function isEmptyPage(page: EditablePage): boolean {
    if (page.board) return page.board.objects.length === 0;
    return textIsEmpty(page.html);
}

export function pagesForSave(pages: EditablePage[]): { html: string; hidden?: boolean; board?: SlideBoard }[] {
    return pages.filter((page) => !isEmptyPage(page)).map(({ html, hidden, board }) => ({
        html,
        ...(hidden ? { hidden } : {}),
        ...(board ? { board } : {}),
    }));
}
