'use client';
import { useEffect } from 'react';
import { useProgressStore } from '@/lib/stores/useProgressStore';

export default function DataInitializer({ children }: { children: React.ReactNode }) {
    const { completionData, initializeProgress } = useProgressStore();
        useEffect(() => {
            if (!completionData) {
                initializeProgress(1);
                console.log("initializing progress because it's not initialized yet")
            }
        }, [completionData, initializeProgress]);
    return <>{children}</>;
}
