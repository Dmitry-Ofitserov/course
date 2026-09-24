'use client';
import { Suspense, useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import PresenceSocket from '@/components/presence/PresenceSocket';
import SyncRefresher from '@/components/presence/SyncRefresher';

export default function AuthProvider({ children }: { children: React.ReactNode }) {
    const status = useAuthStore((s) => s.status);
    const loadMe = useAuthStore((s) => s.loadMe);
    const pathname = usePathname();
    const router = useRouter();

    useEffect(() => {
        if (useAuthStore.getState().status === 'loading') loadMe();
    }, [loadMe]);

    useEffect(() => {
        if (status === 'unauthenticated' && pathname !== '/login') {
            router.replace('/login');
        }
    }, [status, pathname, router]);

    return (
        <>
            <Suspense>
                <PresenceSocket />
                <SyncRefresher />
            </Suspense>
            {children}
        </>
    );
}
