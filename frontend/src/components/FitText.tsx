'use client'

import { useLayoutEffect, useRef } from 'react';

const MIN_FONT_PX = 9;
const STEP_PX = 0.5;

export default function FitText({ children, className, minSize = MIN_FONT_PX }: {
    children: React.ReactNode;
    className?: string;
    minSize?: number;
}) {
    const outer = useRef<HTMLSpanElement>(null);
    const inner = useRef<HTMLSpanElement>(null);

    useLayoutEffect(() => {
        const box = outer.current;
        const text = inner.current;
        if (!box || !text) return;
        const fit = () => {
            text.style.fontSize = '';
            const base = parseFloat(getComputedStyle(box).fontSize);
            const room = box.clientWidth;
            if (!room || text.offsetWidth <= room) return;
            let size = Math.max(minSize, Math.floor((base * room) / text.offsetWidth / STEP_PX) * STEP_PX);
            text.style.fontSize = `${size}px`;
            while (size > minSize && text.offsetWidth > room) {
                size = Math.max(minSize, size - STEP_PX);
                text.style.fontSize = `${size}px`;
            }
        };
        fit();
        const observer = new ResizeObserver(fit);
        observer.observe(box);
        document.fonts?.ready.then(fit);
        return () => observer.disconnect();
    }, [children, minSize]);

    return (
        <span ref={outer} className={`block min-w-0 max-w-full overflow-hidden whitespace-nowrap text-ellipsis ${className ?? ''}`}>
            <span ref={inner}>{children}</span>
        </span>
    );
}
