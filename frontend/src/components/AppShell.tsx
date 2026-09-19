'use client';
import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import Sidebar from '@/components/home-page/Sidebar';
import Topbar from '@/components/home-page/Topbar';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import { useViewStore, useViewedUserId } from '@/lib/stores/useViewStore';
import { useProgressStore } from '@/lib/stores/useProgressStore';
import { useHomeworkStore } from '@/lib/stores/useHomeworkStore';
import { useTooltipStore } from '@/lib/stores/useTooltipStore';
import { useTaskConfigStore } from '@/lib/stores/useTaskConfigStore';
import InfoTooltipLayer from '@/components/tooltips/InfoTooltipLayer';

function DataBootstrap() {
    const role = useAuthStore((s) => s.user?.role);
    const loadStudents = useViewStore((s) => s.loadStudents);
    const effectiveUserId = useViewedUserId();
    const initializeProgress = useProgressStore((s) => s.initializeProgress);
    const loadHomework = useHomeworkStore((s) => s.load);
    const loadTooltips = useTooltipStore((s) => s.load);
    const loadTaskGroups = useTaskConfigStore((s) => s.load);
    const userId = useAuthStore((s) => s.user?.id);

    useEffect(() => {
        if (role === 'teacher' && useViewStore.getState().students.length === 0) loadStudents();
    }, [role, loadStudents]);

    useEffect(() => {
        if (effectiveUserId != null && useProgressStore.getState().loadedUserId !== effectiveUserId)
            initializeProgress(effectiveUserId);
    }, [effectiveUserId, initializeProgress]);

    useEffect(() => {
        if (effectiveUserId != null && useHomeworkStore.getState().studentId !== effectiveUserId)
            loadHomework(effectiveUserId);
    }, [effectiveUserId, loadHomework]);

    useEffect(() => {
        if (userId != null && !useTooltipStore.getState().loaded) loadTooltips();
    }, [userId, loadTooltips]);

    useEffect(() => {
        if (userId != null && !useTaskConfigStore.getState().loaded) loadTaskGroups();
    }, [userId, loadTaskGroups]);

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
            <InfoTooltipLayer />
            <div className="flex flex-col overflow-hidden w-full">
                <Topbar className="border-b-2 border-gray-200" />
                <main className="flex-1 bg-gray-100 overflow-auto">{children}</main>
            </div>
        </div>
    );
}
