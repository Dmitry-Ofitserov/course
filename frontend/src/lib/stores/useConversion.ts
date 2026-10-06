'use client';

import { useEffect } from 'react';
import { useConversionStore } from '@/lib/stores/useConversionStore';
import { useContentKey } from '@/lib/stores/useStagingStore';

export function useConversion(): [number, number][] {
    const table = useConversionStore((s) => s.table);
    const key = useContentKey();
    useEffect(() => {
        useConversionStore.getState().ensure(key);
    }, [key]);
    return table;
}
