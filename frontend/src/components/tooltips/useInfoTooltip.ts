'use client';

import { MouseEvent } from 'react';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import {
    TooltipSubject,
    entryKey,
    releaseTooltip,
    requestTooltip,
    useTooltipStore,
} from '@/lib/stores/useTooltipStore';
import { useProgressStore } from '@/lib/stores/useProgressStore';
import { tooltipSide, variationPending } from '@/lib/utils/tooltips';

interface HoverHandlers {
    onMouseEnter?: (event: MouseEvent) => void;
    onMouseLeave?: () => void;
}

export function useInfoTooltip(subject: TooltipSubject | null): HoverHandlers {
    const isTeacher = useAuthStore((s) => s.user?.role === 'teacher');
    const hasEntry = useTooltipStore((s) =>
        subject ? Boolean(s.entries[entryKey(subject.type, subject.key)]) : false,
    );
    const hasNotice = useProgressStore((s) =>
        subject?.type === 'variation' ? variationPending(s.completionData, subject.key).length > 0 : false,
    );

    if (!subject || (!hasEntry && !hasNotice && !isTeacher)) return {};

    return {
        onMouseEnter: (event: MouseEvent) => requestTooltip(subject, tooltipSide(event.clientX)),
        onMouseLeave: releaseTooltip,
    };
}
