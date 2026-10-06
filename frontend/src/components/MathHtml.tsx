'use client';

import { useEffect, useMemo, useRef } from 'react';
import 'katex/dist/katex.min.css';
import { renderMath } from '@/lib/utils/richMath';
import { pairImages as layoutImages } from '@/lib/utils/richPage';

export default function MathHtml({ html, className, style, pairImages = false }: {
    html: string;
    className?: string;
    style?: React.CSSProperties;
    pairImages?: boolean;
}) {
    const ref = useRef<HTMLDivElement>(null);
    const inner = useMemo(() => ({ __html: html }), [html]);

    useEffect(() => {
        if (pairImages) layoutImages(ref.current);
        renderMath(ref.current);
    }, [html, pairImages]);

    return (
        <div
            ref={ref}
            className={className ? `kege-content ${className}` : 'kege-content'}
            style={style}
            dangerouslySetInnerHTML={inner}
        />
    );
}
