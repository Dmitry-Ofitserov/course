'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import MathHtml from '@/components/MathHtml';
import { TOOLTIP_BOARD_PX } from '@/lib/utils/slideBoard';

function boardWidth(html: string): number {
    const match = html.match(/^\s*<div[^>]*style="[^"]*width:(\d+(?:\.\d+)?)px/);
    return match ? parseFloat(match[1]) : TOOLTIP_BOARD_PX;
}

export default function BoardContent({ html }: { html: string }) {
    const outerRef = useRef<HTMLDivElement>(null);
    const innerRef = useRef<HTMLDivElement>(null);
    const [size, setSize] = useState({ width: 0, height: 0 });
    const natural = boardWidth(html);

    useLayoutEffect(() => {
        const outer = outerRef.current;
        const inner = innerRef.current;
        if (!outer || !inner) return;
        const update = () => setSize({ width: outer.clientWidth, height: inner.offsetHeight });
        update();
        const observer = new ResizeObserver(update);
        observer.observe(outer);
        observer.observe(inner);
        return () => observer.disconnect();
    }, []);

    const scale = size.width > 0 ? Math.min(1, size.width / natural) : 1;

    return (
        <div ref={outerRef} className="relative w-full overflow-hidden" style={{ height: size.height * scale || undefined }}>
            <div ref={innerRef} style={{ width: natural, transform: `scale(${scale})`, transformOrigin: 'top left' }}>
                <MathHtml html={html} />
            </div>
        </div>
    );
}
