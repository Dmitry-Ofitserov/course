'use client'

import { useLayoutEffect, useRef, useState } from 'react';
import FrameViewer from '@/components/FrameViewer';

export const SLIDE_WIDTH = 720;
export const SLIDE_HEIGHT = 540;

export default function ScaledSlide({ html, onMeasure }: { html: string; onMeasure?: (height: number) => void }) {
    const outerRef = useRef<HTMLDivElement>(null);
    const innerRef = useRef<HTMLDivElement>(null);
    const [scale, setScale] = useState(0);
    const [height, setHeight] = useState(SLIDE_HEIGHT);

    useLayoutEffect(() => {
        const outer = outerRef.current;
        const inner = innerRef.current;
        if (!outer || !inner) return;
        const update = () => {
            setScale(outer.clientWidth / SLIDE_WIDTH);
            setHeight(inner.offsetHeight);
            onMeasure?.(inner.offsetHeight);
        };
        update();
        const observer = new ResizeObserver(update);
        observer.observe(outer);
        observer.observe(inner);
        return () => observer.disconnect();
    }, []);

    return (
        <div ref={outerRef} className="relative w-full overflow-hidden" style={{ height: height * scale }}>
            <div
                ref={innerRef}
                className="absolute top-0 left-0 p-[24px] prose max-w-none"
                style={{ width: SLIDE_WIDTH, minHeight: SLIDE_HEIGHT, transform: `scale(${scale})`, transformOrigin: 'top left' }}
                dangerouslySetInnerHTML={{ __html: html }}
            />
        </div>
    );
}

export function SlidePreview({ html }: { html: string }) {
    const [truncated, setTruncated] = useState(false);

    if (!html.trim()) {
        return (
            <div className="absolute inset-0 bg-white flex items-center justify-center text-gray-400 italic text-sm">
                Пустой слайд
            </div>
        );
    }

    return (
        <div className="absolute inset-0 bg-white overflow-hidden">
            <ScaledSlide html={html} onMeasure={(h) => setTruncated(h > SLIDE_HEIGHT + 1)} />
            {truncated && (
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/5 bg-linear-to-t from-white to-transparent" />
            )}
        </div>
    );
}

export function SlideViewer({ slides, index, onSelect, onClose }: {
    slides: string[];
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
            renderThumb={(idx) => <SlidePreview html={slides[idx]} />}
            renderMain={(idx) => slides[idx].trim()
                ? <ScaledSlide html={slides[idx]} />
                : <div className="p-6 text-gray-400 italic">Пустой слайд</div>}
        />
    );
}
