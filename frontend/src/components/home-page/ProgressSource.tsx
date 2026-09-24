'use client';
import { createContext, useContext } from 'react';
import { CompletionData, ProgressData, useProgressStore } from '@/lib/stores/useProgressStore';
import { useViewedUserId } from '@/lib/stores/useViewStore';

export interface ProgressSource {
    completionData: CompletionData | null;
    progressData: ProgressData | null;
    userId: number | null;
    readOnly: boolean;
}

const ProgressSourceContext = createContext<ProgressSource | null>(null);

export const ProgressSourceProvider = ProgressSourceContext.Provider;

export function useProgressSource(): ProgressSource {
    const override = useContext(ProgressSourceContext);
    const completionData = useProgressStore((s) => s.completionData);
    const progressData = useProgressStore((s) => s.progressData);
    const viewedUserId = useViewedUserId();
    return override ?? { completionData, progressData, userId: viewedUserId, readOnly: false };
}
