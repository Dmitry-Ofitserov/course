'use client';

import { useEffect } from 'react';
import { useAnswerCountsStore } from '@/lib/stores/useAnswerCountsStore';
import { useContentKey } from '@/lib/stores/useStagingStore';

export function useAnswerCounts(): Record<number, number> {
    const counts = useAnswerCountsStore((s) => s.counts);
    const key = useContentKey();
    useEffect(() => {
        useAnswerCountsStore.getState().ensure(key);
    }, [key]);
    return counts;
}
