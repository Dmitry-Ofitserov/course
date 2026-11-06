'use client'

import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import FrameViewer, { FRAME_STRIPES, FramedImage } from '@/components/FrameViewer';
import MathHtml from '@/components/MathHtml';
import { soleImageSrc } from '@/lib/utils/richPage';
import { isBoardHtml } from '@/lib/utils/slideBoard';

export const SLIDE_WIDTH = 720;
export const SLIDE_HEIGHT = 540;

export const SLIDE_FILL: CSSProperties = { ...FRAME_STRIPES };

export const PAGE_CLASS = 'rich-page p-[24px] bg-white';

export default function ScaledSlide({ html }: { html: string }) {
    const soleImage = useMemo(() => soleImageSrc(html), [html]);
    if (soleImage) return <FramedImage src={soleImage} />;
    return <ScaledPage html={html} />;
}

function ScaledPage({ html }: { html: string }) {
    const outerRef = useRef<HTMLDivElement>(null);
    const innerRef = useRef<HTMLDivElement>(null);
    const [frame, setFrame] = useState({ width: 0, height: 0 });
    const [contentHeight, setContentHeight] = useState(SLIDE_HEIGHT);

    useLayoutEffect(() => {
        const outer = outerRef.current;
        const inner = innerRef.current;
        if (!outer || !inner) return;
        const update = () => {
            setFrame({ width: outer.clientWidth, height: outer.clientHeight });
            setContentHeight(inner.offsetHeight);
        };
        update();
        const observer = new ResizeObserver(update);
        observer.observe(outer);
        observer.observe(inner);
        return () => observer.disconnect();
    }, []);

    const scale = frame.width === 0
        ? 0
        : Math.min(frame.width / SLIDE_WIDTH, frame.height / Math.max(contentHeight, 1));

    return (
        <div ref={outerRef} className="absolute inset-0 overflow-hidden">
            <div
                ref={innerRef}
                className="absolute"
                style={{
                    left: (frame.width - SLIDE_WIDTH * scale) / 2,
                    top: (frame.height - contentHeight * scale) / 2,
                    width: SLIDE_WIDTH,
                    transform: `scale(${scale})`,
                    transformOrigin: 'top left',
                }}
            >
                <MathHtml html={html} className={isBoardHtml(html) ? undefined : PAGE_CLASS} pairImages highlightCode />
            </div>
        </div>
    );
}

export function SlidePreview({ html, emptyText = 'Пустой слайд' }: { html: string; emptyText?: string }) {
    if (!html.trim()) {
        return (
            <div
                className="absolute inset-0 bg-gray-50 flex items-center justify-center text-gray-400 italic text-sm"
                style={SLIDE_FILL}
            >
                {emptyText}
            </div>
        );
    }

    return (
        <div className="absolute inset-0 bg-gray-50 overflow-hidden" style={SLIDE_FILL}>
            <ScaledSlide html={html} />
        </div>
    );
}

export function SlideViewer({ slides, index, onSelect, onClose, emptyText = 'Пустой слайд' }: {
    slides: string[];
    emptyText?: string;
    index: number;
    onSelect: (idx: number) => void;
    onClose: () => void;
}) {
    return (
        <FrameViewer
            fill
            count={slides.length}
            index={index}
            onSelect={onSelect}
            onClose={onClose}
            renderThumb={(idx) => <SlidePreview html={slides[idx]} emptyText={emptyText} />}
            renderMain={(idx) => slides[idx].trim()
                ? <ScaledSlide html={slides[idx]} />
                : <div className="p-6 text-gray-400 italic">{emptyText}</div>}
        />
    );
}
