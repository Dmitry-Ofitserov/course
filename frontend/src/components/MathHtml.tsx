'use client';

import { useEffect, useMemo, useRef } from 'react';
import 'katex/dist/katex.min.css';
import { renderMath } from '@/lib/utils/richMath';

export default function MathHtml({ html, className, style }: {
    html: string;
    className?: string;
    style?: React.CSSProperties;
}) {
    const ref = useRef<HTMLDivElement>(null);
    const inner = useMemo(() => ({ __html: html }), [html]);

    useEffect(() => {
        renderMath(ref.current);
    }, [html]);

    return (
        <div
            ref={ref}
            className={className ? `kege-content ${className}` : 'kege-content'}
            style={style}
            dangerouslySetInnerHTML={inner}
        />
    );
}
