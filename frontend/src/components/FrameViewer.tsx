'use client'

import { Children, useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X, ChevronLeft, ChevronRight } from 'lucide-react';

const FRAME_MIN_WIDTH_REM = 24;
const FRAME_MAX_COLUMNS = 4;

export function FrameGrid({ children }: { children: ReactNode }) {
    const gridRef = useRef<HTMLDivElement>(null);
    const probeRef = useRef<HTMLDivElement>(null);
    const [columns, setColumns] = useState<string | null>(null);
    const itemCount = Children.toArray(children).length;

    useLayoutEffect(() => {
        const grid = gridRef.current;
        const probe = probeRef.current;
        if (!grid || !probe) return;
        const update = () => {
            const gap = parseFloat(getComputedStyle(grid).columnGap) || 0;
            const width = grid.clientWidth;
            const maxWidth = probe.offsetHeight > 0 ? probe.offsetHeight * 4 / 3 : Infinity;
            const fit = (tile: number) => Math.max(1, Math.floor((width + gap) / (tile + gap)));
            let count = Math.min(FRAME_MAX_COLUMNS, fit(Math.min(FRAME_MIN_WIDTH_REM * parseFloat(getComputedStyle(document.documentElement).fontSize), width)));
            let tile = (width - gap * (count - 1)) / count;
            if (tile > maxWidth) {
                count = Math.max(count, fit(maxWidth));
                tile = Math.min(maxWidth, (width - gap * (count - 1)) / count);
            }
            setColumns(`repeat(${Math.max(1, Math.min(count, itemCount))}, ${Math.floor(tile)}px)`);
        };
        update();
        const observer = new ResizeObserver(update);
        observer.observe(grid);
        observer.observe(probe);
        return () => observer.disconnect();
    }, [itemCount]);

    return (
        <div
            ref={gridRef}
            className="relative grid gap-4 justify-between"
            style={{ gridTemplateColumns: columns ?? `repeat(auto-fill, minmax(min(100%, ${FRAME_MIN_WIDTH_REM}rem), 1fr))` }}
        >
            <div ref={probeRef} aria-hidden className="absolute invisible w-0" style={{ height: 'var(--frame-max-h, 0px)' }} />
            {children}
        </div>
    );
}
export const FRAME_STRIPES: CSSProperties = {
    backgroundImage: 'repeating-linear-gradient(45deg, rgba(0,0,0,0.04) 0 6px, transparent 6px 12px)',
};
const FRAME_STRIPES_DARK: CSSProperties = {
    backgroundImage: 'repeating-linear-gradient(45deg, rgba(0,0,0,0.08) 0 6px, transparent 6px 12px)',
};
const VIEWER_SIDE_GAP = 'calc((100% - (var(--viewer-h) * 4 / 3 - 2px)) / 2)';
export const VIEWER_IMAGE_STYLE: CSSProperties = {
    maxWidth: 'calc(var(--viewer-h) * 4 / 3 - 2px)',
    maxHeight: 'calc(var(--viewer-h) - 2px)',
};

export function FramedImage({ src, alt = '' }: { src: string; alt?: string }) {
    return (
        <div className="absolute inset-0 bg-gray-50" style={FRAME_STRIPES}>
            <img src={src} alt={alt} className="absolute inset-0 m-auto max-w-full max-h-full bg-white" />
        </div>
    );
}

export default function FrameViewer({ count, index, onSelect, onClose, renderThumb, renderMain, fill = false }: {
    count: number;
    index: number;
    onSelect: (idx: number) => void;
    onClose: () => void;
    renderThumb: (idx: number) => ReactNode;
    renderMain: (idx: number) => ReactNode;
    fill?: boolean;
}) {
    const thumbsRef = useRef<HTMLDivElement>(null);
    const scrollRef = useRef<HTMLDivElement>(null);
    const canSwitch = count > 1;
    const prev = (index - 1 + count) % count;
    const next = (index + 1) % count;

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
            else if (e.key === 'ArrowLeft' && canSwitch) onSelect(prev);
            else if (e.key === 'ArrowRight' && canSwitch) onSelect(next);
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [prev, next, canSwitch, onSelect, onClose]);

    useEffect(() => {
        thumbsRef.current?.children[index]?.scrollIntoView({ block: 'nearest' });
    }, [index]);

    const [scrollThumb, setScrollThumb] = useState<{ top: number; height: number } | null>(null);

    const updateScrollThumb = useCallback(() => {
        const el = scrollRef.current;
        if (!el) return;
        const { scrollTop, scrollHeight, clientHeight } = el;
        if (scrollHeight <= clientHeight + 1) {
            setScrollThumb(null);
            return;
        }
        const height = Math.max(24, clientHeight * clientHeight / scrollHeight);
        setScrollThumb({ top: (clientHeight - height) * scrollTop / (scrollHeight - clientHeight), height });
    }, []);

    useEffect(() => {
        const el = scrollRef.current;
        if (!fill || !el) return;
        updateScrollThumb();
        const observer = new ResizeObserver(updateScrollThumb);
        observer.observe(el);
        if (el.firstElementChild) observer.observe(el.firstElementChild);
        return () => observer.disconnect();
    }, [fill, index, updateScrollThumb]);

    const dragScrollThumb = (e: ReactPointerEvent) => {
        const el = scrollRef.current;
        if (!el || !scrollThumb) return;
        e.preventDefault();
        const startY = e.clientY;
        const startTop = el.scrollTop;
        const ratio = (el.scrollHeight - el.clientHeight) / (el.clientHeight - scrollThumb.height);
        const move = (ev: PointerEvent) => { el.scrollTop = startTop + (ev.clientY - startY) * ratio; };
        const up = () => {
            window.removeEventListener('pointermove', move);
            window.removeEventListener('pointerup', up);
        };
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
    };

    const passRightClick = (e: ReactPointerEvent<HTMLButtonElement>) => {
        if (e.button !== 2) return;
        const zone = e.currentTarget;
        zone.style.pointerEvents = 'none';
        const restore = () => { zone.style.pointerEvents = ''; };
        window.addEventListener('pointerup', restore, { once: true });
        window.setTimeout(restore, 1000);
    };

    const navZone = (side: 'left' | 'right', target: number) => (
        <button
            type="button"
            onClick={() => onSelect(target)}
            onPointerDown={passRightClick}
            onWheel={fill ? (e) => scrollRef.current?.scrollBy({ top: e.deltaY }) : undefined}
            className="group absolute top-0 h-full cursor-pointer"
            style={side === 'left'
                ? { left: fill ? 0 : VIEWER_SIDE_GAP, right: '75%' }
                : { right: fill ? 0 : VIEWER_SIDE_GAP, left: '75%' }}
            aria-label={side === 'left' ? 'Назад' : 'Вперёд'}
        >
            <span className={`absolute inset-0 flex items-center opacity-0 group-hover:opacity-100 transition-opacity ${side === 'left' ? 'justify-start bg-linear-to-r' : 'justify-end bg-linear-to-l'} ${fill ? 'from-gray-900/10' : 'from-white/80'} to-transparent`}>
                {side === 'left'
                    ? <ChevronLeft className="w-10 h-10 text-gray-700" />
                    : <ChevronRight className="w-10 h-10 text-gray-700" />}
            </span>
        </button>
    );

    const zones = canSwitch && <>{navZone('left', prev)}{navZone('right', next)}</>;

    return createPortal(
        <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/70" onClick={onClose}>
            <div
                className="flex gap-4"
                style={{ '--viewer-h': 'min(80dvh, calc((80vw - 9rem) * 3 / 4))', height: 'var(--viewer-h)' } as CSSProperties}
            >
                <div
                    ref={thumbsRef}
                    className="w-32 shrink-0 flex flex-col gap-2 overflow-y-auto"
                    onClick={(e) => e.stopPropagation()}
                >
                    {Array.from({ length: count }, (_, idx) => (
                        <button
                            key={idx}
                            type="button"
                            onClick={() => onSelect(idx)}
                            className={`relative shrink-0 w-full aspect-[4/3] rounded overflow-hidden border-4 cursor-pointer ${idx === index ? 'border-blue-500' : 'border-transparent opacity-70 hover:opacity-100'}`}
                        >
                            {renderThumb(idx)}
                        </button>
                    ))}
                </div>
                <div
                    className={`relative shrink-0 h-full aspect-[4/3] flex items-center justify-center border rounded overflow-hidden ${fill ? 'bg-gray-50' : 'bg-gray-300'}`}
                    style={fill ? FRAME_STRIPES : FRAME_STRIPES_DARK}
                    onClick={(e) => e.stopPropagation()}
                >
                    {fill ? (
                        <div className="relative w-full h-full">
                            <div
                                key={index}
                                ref={scrollRef}
                                onScroll={updateScrollThumb}
                                className="absolute inset-0 overflow-y-auto flex items-center justify-center [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                            >
                                {renderMain(index)}
                            </div>
                            {zones}
                            {scrollThumb && (
                                <div
                                    onPointerDown={dragScrollThumb}
                                    className="group/scroll absolute right-0 w-2.5 flex justify-center cursor-pointer"
                                    style={{ top: scrollThumb.top, height: scrollThumb.height }}
                                >
                                    <div className="w-1 h-full rounded-full bg-gray-900/25 group-hover/scroll:bg-gray-900/45 transition-colors" />
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className="relative">
                            {renderMain(index)}
                            {zones}
                        </div>
                    )}
                    <button
                        type="button"
                        onClick={onClose}
                        className="absolute top-2 right-2 p-1.5 rounded-full bg-white/90 hover:bg-white shadow cursor-pointer"
                        aria-label="Закрыть"
                    >
                        <X className="w-5 h-5 text-gray-700" />
                    </button>
                </div>
            </div>
        </div>,
        document.body
    );
}
