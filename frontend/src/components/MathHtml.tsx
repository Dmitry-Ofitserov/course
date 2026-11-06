'use client';

import { useEffect, useMemo, useRef } from 'react';
import 'katex/dist/katex.min.css';
import { renderMath } from '@/lib/utils/richMath';
import { pairImages as layoutImages } from '@/lib/utils/richPage';

export default function MathHtml({ html, className, style, pairImages = false, highlightCode = false }: {
    html: string;
    className?: string;
    style?: React.CSSProperties;
    pairImages?: boolean;
    highlightCode?: boolean;
}) {
    const ref = useRef<HTMLDivElement>(null);
    const inner = useMemo(() => ({ __html: html }), [html]);

    useEffect(() => {
        const node = ref.current;
        if (pairImages) layoutImages(node);
        renderMath(node);
        if (highlightCode && node?.querySelector('pre')) {
            import('@/lib/utils/codeHighlight').then(({ highlightBlocks }) => highlightBlocks(node));
        }
    }, [html, pairImages, highlightCode]);

    return (
        <div
            ref={ref}
            className={className ? `kege-content ${className}` : 'kege-content'}
            style={style}
            dangerouslySetInnerHTML={inner}
        />
    );
}
