'use client';

import { MouseEvent, createContext, useContext } from 'react';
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
import { subjectBasic, subjectProgress, tooltipSide, variationPending } from '@/lib/utils/tooltips';

const PROGRESS_SUBJECTS = new Set(['task', 'variation', 'topic', 'tag']);

interface HoverHandlers {
    onMouseEnter?: (event: MouseEvent) => void;
    onMouseLeave?: () => void;
    onClick?: (event: MouseEvent) => void;
    'data-tip'?: string;
}

export const TooltipTapContext = createContext(false);

// Виджет на доске показывает подсказку своим соседним виджетом, а не общей панелью.
export interface TooltipSink {
    request: (subject: TooltipSubject) => void;
    release: () => void;
}

export const TooltipSinkContext = createContext<TooltipSink | null>(null);

export function useInfoTooltip(subject: TooltipSubject | null): HoverHandlers {
    const tapMode = useContext(TooltipTapContext);
    const sink = useContext(TooltipSinkContext);
    const isTeacher = useAuthStore((s) => s.user?.role === 'teacher') && !tapMode;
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
    const withData = () => withProgress
        ? {
            ...subject,
            progress: subjectProgress(subject, source.completionData, source.progressData),
            basic: subjectBasic(subject, source.completionData),
        }
        : subject;

    if (tapMode) {
        return {
            onClick: (event: MouseEvent) => {
                event.preventDefault();
                event.stopPropagation();
                useTooltipStore.setState({ active: withData(), editing: false, pinned: true });
            },
        };
    }

    if (sink) {
        return {
            'data-tip': '',
            onMouseEnter: () => sink.request(withData()),
            onMouseLeave: sink.release,
        };
    }

    return {
        'data-tip': '',
        onMouseEnter: (event: MouseEvent) => requestTooltip(withData(), tooltipSide(event.clientX)),
        onMouseLeave: releaseTooltip,
    };
}
