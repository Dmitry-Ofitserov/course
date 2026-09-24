'use client';

import { useLayoutEffect, useRef, useState } from 'react';

export default function HoverCard({ anchorRect, children }: { anchorRect: DOMRect; children: React.ReactNode }) {
    const card = useRef<HTMLDivElement>(null);
    const [placed, setPlaced] = useState<{ left: number; top: number; side: 'left' | 'right' } | null>(null);

    useLayoutEffect(() => {
        const box = card.current?.getBoundingClientRect();
        if (!box) return;
        const margin = 8;
        const gap = 10;
        const fitsRight = anchorRect.right + gap + box.width + margin <= window.innerWidth;
        const side = fitsRight ? 'right' : 'left';
        const left = side === 'right' ? anchorRect.right + gap : anchorRect.left - gap - box.width;
        const wanted = anchorRect.top + anchorRect.height / 2 - box.height / 2;
        const top = Math.max(margin, Math.min(wanted, window.innerHeight - box.height - margin));
        setPlaced({ left: Math.max(margin, left), top, side });
    }, [anchorRect, children]);

    const arrowTop = placed
        ? Math.max(10, Math.min(anchorRect.top + anchorRect.height / 2 - placed.top, (card.current?.offsetHeight ?? 0) - 10))
        : 0;

    return (
        <div
            ref={card}
            style={{ left: placed?.left ?? anchorRect.right + 10, top: placed?.top ?? anchorRect.top, opacity: placed ? 1 : 0 }}
            className="pointer-events-none fixed z-[100] max-h-[80vh] overflow-hidden rounded-lg bg-gray-900/95 px-2.5 py-1.5 shadow-xl ring-1 ring-black/10"
        >
            {placed && (
                <div
                    style={{
                        top: arrowTop,
                        left: placed.side === 'right' ? -4 : undefined,
                        right: placed.side === 'left' ? -4 : undefined,
                    }}
                    className="absolute -mt-1 h-2 w-2 rotate-45 rounded-[1px] bg-gray-900/95"
                />
            )}
            {children}
        </div>
    );
}
