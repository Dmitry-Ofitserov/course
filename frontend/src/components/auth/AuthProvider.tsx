'use client';
import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuthStore } from '@/lib/stores/useAuthStore';

export default function AuthProvider({ children }: { children: React.ReactNode }) {
    const { status, loadMe } = useAuthStore();
    const pathname = usePathname();
    const router = useRouter();

    useEffect(() => {
        loadMe();
    }, [loadMe]);

    useEffect(() => {
        if (status === 'unauthenticated' && pathname !== '/login') {
            router.replace('/login');
        }
    }, [status, pathname, router]);

    return <>{children}</>;
}
