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
import { useProgressSource } from '@/components/home-page/ProgressSource';
import { subjectProgress, tooltipSide, variationPending } from '@/lib/utils/tooltips';

const PROGRESS_SUBJECTS = new Set(['task', 'variation', 'topic']);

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

    const source = useProgressSource();

    if (!subject) return {};
    const withProgress = PROGRESS_SUBJECTS.has(subject.type);
    if (!hasEntry && !hasNotice && !isTeacher && !withProgress) return {};

    return {
        onMouseEnter: (event: MouseEvent) => requestTooltip(
            withProgress
                ? { ...subject, progress: subjectProgress(subject, source.completionData, source.progressData) }
                : subject,
            tooltipSide(event.clientX),
        ),
        onMouseLeave: releaseTooltip,
    };
}
