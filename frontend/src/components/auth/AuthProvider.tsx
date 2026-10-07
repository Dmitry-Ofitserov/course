'use client';
import { Suspense, useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import PresenceSocket from '@/components/presence/PresenceSocket';
import SyncRefresher from '@/components/presence/SyncRefresher';
import { isParentPage } from '@/lib/utils/parent';

export default function AuthProvider({ children }: { children: React.ReactNode }) {
    const status = useAuthStore((s) => s.status);
    const loadMe = useAuthStore((s) => s.loadMe);
    const pathname = usePathname();
    const router = useRouter();
    const parentPage = isParentPage(pathname);

    useEffect(() => {
        if (!parentPage && useAuthStore.getState().status === 'loading') loadMe();
    }, [loadMe, parentPage]);

    useEffect(() => {
        if (!parentPage && status === 'unauthenticated' && pathname !== '/login') {
            router.replace('/login');
        }
    }, [status, pathname, router, parentPage]);

    if (parentPage) return <>{children}</>;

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
