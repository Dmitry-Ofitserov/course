'use client';

import { CSSProperties, ReactNode } from 'react';
import { TooltipSubject } from '@/lib/stores/useTooltipStore';
import { useInfoTooltip } from './useInfoTooltip';

export default function TooltipTarget({
    subject,
    children,
    as: Tag = 'span',
    className = '',
    style,
}: {
    subject: TooltipSubject | null;
    children: ReactNode;
    as?: 'span' | 'div' | 'li';
    className?: string;
    style?: CSSProperties;
}) {
    const hover = useInfoTooltip(subject);
    return (
        <Tag className={className} style={style} {...hover}>
            {children}
        </Tag>
    );
}
