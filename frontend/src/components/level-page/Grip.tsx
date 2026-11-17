'use client'

import { useRef, useState } from 'react';

// Ручка между панелями: тянуть — менять размер, двойной щелчок — вернуть как было.
export default function Grip({ axis, onStart, onDrag, onReset, title, className = '' }: {
    axis: 'x' | 'y';
    onStart?: () => void;
    onDrag: (delta: number) => void;
    onReset?: () => void;
    title?: string;
    className?: string;
}) {
    const origin = useRef<number | null>(null);
    const [dragging, setDragging] = useState(false);
    const bar = axis === 'x' ? 'w-[4px] h-[46px]' : 'w-[46px] h-[4px]';

    return (
        <div
            role="separator"
            aria-orientation={axis === 'x' ? 'vertical' : 'horizontal'}
            title={title}
            onDoubleClick={onReset}
            onPointerDown={(e) => {
                if (e.button !== 0) return;
                e.preventDefault();
                e.currentTarget.setPointerCapture(e.pointerId);
                origin.current = axis === 'x' ? e.clientX : e.clientY;
                setDragging(true);
                onStart?.();
            }}
            onPointerMove={(e) => {
                if (origin.current == null) return;
                onDrag((axis === 'x' ? e.clientX : e.clientY) - origin.current);
            }}
            onPointerUp={() => { origin.current = null; setDragging(false); }}
            onPointerCancel={() => { origin.current = null; setDragging(false); }}
            className={`group shrink-0 grid place-items-center touch-none select-none ${axis === 'x' ? 'w-[14px] cursor-col-resize' : 'h-[12px] -my-[6px] relative z-[2] cursor-row-resize'} ${className}`}
        >
            <i className={`${bar} rounded-full transition-colors ${dragging ? 'bg-[var(--success-dark)]' : 'bg-[#cbd0d7] group-hover:bg-[var(--success-dark)]'}`} />
        </div>
    );
}
