'use client';
import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import Sidebar from '@/components/home-page/Sidebar';
import ImpersonationExit from '@/components/impersonation/ImpersonationExit';
import GuestBanner from '@/components/auth/GuestBanner';
import Topbar from '@/components/home-page/Topbar';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import { useViewStore, useViewedUserId } from '@/lib/stores/useViewStore';
import { useProgressStore } from '@/lib/stores/useProgressStore';
import { useHomeworkStore } from '@/lib/stores/useHomeworkStore';
import { useTooltipStore } from '@/lib/stores/useTooltipStore';
import { useTaskConfigStore } from '@/lib/stores/useTaskConfigStore';
import { useStagingStore } from '@/lib/stores/useStagingStore';
import { useImpersonationStore } from '@/lib/stores/useImpersonationStore';
import { useSyncStore } from '@/lib/stores/useSyncStore';
import InfoTooltipLayer from '@/components/tooltips/InfoTooltipLayer';
import { isParentPage } from '@/lib/utils/parent';

function DataBootstrap() {
    const pathname = usePathname();
    const role = useAuthStore((s) => s.user?.role);
    const loadStudents = useViewStore((s) => s.loadStudents);
    const effectiveUserId = useViewedUserId();
    const initializeProgress = useProgressStore((s) => s.initializeProgress);
    const loadHomework = useHomeworkStore((s) => s.load);
    const loadTooltips = useTooltipStore((s) => s.load);
    const loadTaskGroups = useTaskConfigStore((s) => s.load);
    const userId = useAuthStore((s) => s.user?.id);
    const loadPending = useStagingStore((s) => s.load);
    const loadImpersonation = useImpersonationStore((s) => s.load);
    const contentVersion = useStagingStore((s) => s.version);
    const draftView = useStagingStore((s) => s.view);
    const progressPulse = useSyncStore((s) => s.progress);
    const homeworkPulse = useSyncStore((s) => s.homework);
    const handled = useRef({ progress: 0, homework: 0 });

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

    useEffect(() => {
        if (role === 'teacher' && !useStagingStore.getState().loaded) loadPending();
    }, [role, loadPending]);

    useEffect(() => {
        if (pathname.startsWith('/board')) useStagingStore.getState().forceLive();
    }, [pathname]);

    useEffect(() => {
        if (userId != null && !useImpersonationStore.getState().loaded) loadImpersonation();
    }, [userId, loadImpersonation]);

    useEffect(() => {
        if (contentVersion === 0 || userId == null) return;
        if (effectiveUserId != null) {
            initializeProgress(effectiveUserId);
            loadHomework(effectiveUserId);
        }
        loadTooltips();
        loadTaskGroups();
    }, [contentVersion, draftView, userId, effectiveUserId, initializeProgress, loadHomework, loadTooltips, loadTaskGroups]);

    useEffect(() => {
        if (effectiveUserId == null || progressPulse === handled.current.progress) return;
        handled.current.progress = progressPulse;
        initializeProgress(effectiveUserId);
    }, [progressPulse, effectiveUserId, initializeProgress]);

    useEffect(() => {
        if (effectiveUserId == null || homeworkPulse === handled.current.homework) return;
        handled.current.homework = homeworkPulse;
        loadHomework(effectiveUserId);
    }, [homeworkPulse, effectiveUserId, loadHomework]);

    return null;
}

export default function AppShell({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();

    if (isParentPage(pathname)) return <>{children}</>;
    const fullScreen = pathname === '/login' || /^\/exams\/[^/]+/.test(pathname);
    if (fullScreen) {
        return (
            <>
                {children}
                <div className="fixed left-3 bottom-3 z-[60] flex flex-col gap-2">
                    <ImpersonationExit />
                    {pathname !== '/login' && <GuestBanner />}
                </div>
            </>
        );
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
