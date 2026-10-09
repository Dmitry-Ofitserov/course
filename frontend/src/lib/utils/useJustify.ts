'use client';

import { type DependencyList, type RefObject, useLayoutEffect, useState } from 'react';

export const JUSTIFY_MIN_LINES = 3;

export function linesOf(height: number, lineHeight: number): number {
    return lineHeight > 0 ? Math.round(height / lineHeight) : 1;
}

export function useJustify(ref: RefObject<HTMLElement | null>, deps: DependencyList): boolean {
    const [justify, setJustify] = useState(false);

    useLayoutEffect(() => {
        const node = ref.current;
        if (!node) return;
        const check = () => {
            const lineHeight = parseFloat(getComputedStyle(node).lineHeight);
            setJustify(linesOf(node.scrollHeight, lineHeight) >= JUSTIFY_MIN_LINES);
        };
        check();
        const observer = new ResizeObserver(check);
        observer.observe(node);
        return () => observer.disconnect();
    }, deps);

    return justify;
}
