'use client';

import { useLayoutEffect, useRef, useState } from 'react';

type Side = 'left' | 'right' | 'below';

export default function HoverCard({
    anchorRect,
    placement = 'side',
    minTop = 0,
    children,
}: {
    anchorRect: DOMRect;
    placement?: 'side' | 'below';
    minTop?: number;
    children: React.ReactNode;
}) {
    const card = useRef<HTMLDivElement>(null);
    const [placed, setPlaced] = useState<{ left: number; top: number; side: Side } | null>(null);

    useLayoutEffect(() => {
        const box = card.current?.getBoundingClientRect();
        if (!box) return;
        const margin = 8;
        const gap = 10;
        if (placement === 'below') {
            const wanted = anchorRect.left + anchorRect.width / 2 - box.width / 2;
            const left = Math.max(margin, Math.min(wanted, window.innerWidth - box.width - margin));
            setPlaced({ left, top: Math.max(anchorRect.bottom + gap, minTop), side: 'below' });
            return;
        }
        const fitsRight = anchorRect.right + gap + box.width + margin <= window.innerWidth;
        const side = fitsRight ? 'right' : 'left';
        const left = side === 'right' ? anchorRect.right + gap : anchorRect.left - gap - box.width;
        const wanted = anchorRect.top + anchorRect.height / 2 - box.height / 2;
        const top = Math.max(margin, Math.min(wanted, window.innerHeight - box.height - margin));
        setPlaced({ left: Math.max(margin, left), top, side });
    }, [anchorRect, children, placement, minTop]);

    const width = card.current?.offsetWidth ?? 0;
    const height = card.current?.offsetHeight ?? 0;
    const arrow = !placed
        ? null
        : placed.side === 'below'
            ? { top: -4, left: Math.max(10, Math.min(anchorRect.left + anchorRect.width / 2 - placed.left, width - 10)) }
            : {
                top: Math.max(10, Math.min(anchorRect.top + anchorRect.height / 2 - placed.top, height - 10)),
                left: placed.side === 'right' ? -4 : undefined,
                right: placed.side === 'left' ? -4 : undefined,
            };

    return (
        <div
            ref={card}
            style={{ left: placed?.left ?? anchorRect.right + 10, top: placed?.top ?? anchorRect.top, opacity: placed ? 1 : 0 }}
            className="pointer-events-none fixed z-[100] max-h-[80vh] overflow-hidden rounded-lg bg-gray-900/95 px-2.5 py-1.5 shadow-xl ring-1 ring-black/10"
        >
            {arrow && (
                <div
                    style={arrow}
                    className={`absolute h-2 w-2 rotate-45 rounded-[1px] bg-gray-900/95 ${placed?.side === 'below' ? '-ml-1' : '-mt-1'}`}
                />
            )}
            {children}
        </div>
    );
}
