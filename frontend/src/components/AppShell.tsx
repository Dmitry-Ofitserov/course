'use client';
import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import Sidebar from '@/components/home-page/Sidebar';
import Topbar from '@/components/home-page/Topbar';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import { useViewStore, useViewedUserId } from '@/lib/stores/useViewStore';
import { useProgressStore } from '@/lib/stores/useProgressStore';

function DataBootstrap() {
    const role = useAuthStore((s) => s.user?.role);
    const loadStudents = useViewStore((s) => s.loadStudents);
    const effectiveUserId = useViewedUserId();
    const initializeProgress = useProgressStore((s) => s.initializeProgress);

    useEffect(() => {
        if (role === 'teacher') loadStudents();
    }, [role, loadStudents]);

    useEffect(() => {
        if (effectiveUserId != null) initializeProgress(effectiveUserId);
    }, [effectiveUserId, initializeProgress]);

    return null;
}

export default function AppShell({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();

    const fullScreen = pathname === '/login' || /^\/exams\/[^/]+/.test(pathname);
    if (fullScreen) {
        return <>{children}</>;
    }

    return (
        <div className="flex flex-1 h-full">
            <DataBootstrap />
            <Sidebar className="border-r-2 border-gray-200" />
            <div className="flex flex-col overflow-hidden w-full">
                <Topbar className="border-b-2 border-gray-200" />
                <main className="flex-1 bg-gray-100 overflow-auto">{children}</main>
            </div>
        </div>
    );
}
