'use client';

import { useMemo } from 'react';
import dynamic from 'next/dynamic';
import { splitRichHtml } from '@/lib/utils/richText';
import MathHtml from '@/components/MathHtml';

const CodeEditor = dynamic(() => import('@/components/level-page/CodeEditor'), { ssr: false });

export default function RichContent({ html }: { html: string }) {
    const segments = useMemo(() => splitRichHtml(html), [html]);

    return (
        <div className="tooltip-rich">
            {segments.map((segment, i) =>
                segment.kind === 'code' ? (
                    <div key={i} className="my-[6px] rounded-[8px] border border-gray-200 overflow-hidden">
                        <CodeEditor value={segment.code} onChange={() => {}} readOnly height="auto" wrap />
                    </div>
                ) : (
                    <MathHtml key={i} html={segment.html} />
                ),
            )}
        </div>
    );
}
