import { create } from 'zustand';
import {
    ContentView,
    PendingGroup,
    ScheduledBundle,
    cancelScheduled,
    discardChanges,
    fetchPendingChanges,
    fetchScheduled,
    onContentVersion,
    onPendingCount,
    onDraftStaged,
    publishChanges,
    scheduleChanges,
    setContentView,
} from '@/lib/utils/api';

interface StagingState {
    view: ContentView;
    count: number;
    groups: PendingGroup[];
    scheduled: ScheduledBundle[];
    version: number;
    loaded: boolean;
    setView: (view: ContentView) => void;
    forceLive: () => void;
    load: () => Promise<void>;
    publish: (revisionIds: number[]) => Promise<boolean>;
    discard: (revisionIds: number[]) => Promise<boolean>;
    schedule: (revisionIds: number[], at: string) => Promise<boolean>;
    cancelSchedule: (changesetId: number) => Promise<boolean>;
    noteVersion: (version: number) => void;
    noteCount: (count: number) => void;
}

export const useStagingStore = create<StagingState>((set, get) => ({
    view: 'live',
    count: 0,
    groups: [],
    scheduled: [],
    version: 0,
    loaded: false,

    setView: (view) => {
        setContentView(view);
        set({ view });
    },

    forceLive: () => {
        if (get().view === 'live') return;
        setContentView('live');
        set({ view: 'live' });
    },

    load: async () => {
        const [data, scheduled] = await Promise.all([fetchPendingChanges(), fetchScheduled()]);
        set({
            count: data.count,
            groups: data.groups,
            scheduled,
            version: data.version,
            loaded: true,
        });
    },

    publish: async (revisionIds) => {
        const ok = await publishChanges(revisionIds);
        if (ok) await get().load();
        return ok;
    },

    discard: async (revisionIds) => {
        const ok = await discardChanges(revisionIds);
        if (ok) await get().load();
        return ok;
    },

    schedule: async (revisionIds, at) => {
        const ok = await scheduleChanges(revisionIds, at);
        if (ok) await get().load();
        return ok;
    },

    cancelSchedule: async (changesetId) => {
        const ok = await cancelScheduled(changesetId);
        if (ok) await get().load();
        return ok;
    },

    noteVersion: (version) => {
        const current = get().version;
        if (version > current) set({ version });
    },

    noteCount: (count) => {
        if (get().count !== count) set({ count });
    },
}));

onContentVersion((version) => useStagingStore.getState().noteVersion(version));
onPendingCount((count) => useStagingStore.getState().noteCount(count));
onDraftStaged(() => {
    if (typeof window !== 'undefined' && window.location.pathname.startsWith('/board')) return;
    const state = useStagingStore.getState();
    if (state.view !== 'draft') state.setView('draft');
});

export function useContentKey(): string {
    const view = useStagingStore((s) => s.view);
    const version = useStagingStore((s) => s.version);
    return `${view}:${version}`;
}
