import { create } from 'zustand';
import { useSyncStore } from '@/lib/stores/useSyncStore';

export interface PresenceUser {
    id: number;
    login?: string;
    online: boolean;
    focused: boolean;
    route: string | null;
    anonymous?: boolean;
    lessonActive?: boolean;
    followed?: boolean;
}

type Sender = (payload: Record<string, unknown>) => void;

interface PresenceState {
    connected: boolean;
    students: PresenceUser[];
    teacher: PresenceUser | null;
    lessonActive: boolean;
    followWith: number | null;
    lessonPulse: number;
    send: Sender | null;
    onFollow: ((route: string) => void | Promise<void>) | null;
    setSend: (send: Sender | null) => void;
    setOnFollow: (handler: ((route: string) => void | Promise<void>) | null) => void;
    apply: (message: Record<string, unknown>) => void;
    reset: () => void;
    startFollow: (userId: number) => void;
    stopFollow: () => void;
    refresh: () => void;
}

export const usePresenceStore = create<PresenceState>((set, get) => ({
    connected: false,
    students: [],
    teacher: null,
    lessonActive: false,
    followWith: null,
    lessonPulse: 0,
    send: null,
    onFollow: null,

    setSend: (send) => set({ send, connected: send != null }),
    setOnFollow: (onFollow) => set({ onFollow }),

    apply: (message) => {
        if (message.type === 'presence') {
            const prev = get();
            const students = (message.students as PresenceUser[]) ?? prev.students;
            const lessonActive =
                typeof message.lessonActive === 'boolean' ? message.lessonActive : prev.lessonActive;
            const marks = (list: PresenceUser[]) =>
                list.map((entry) => `${entry.id}:${entry.lessonActive ? 1 : 0}`).join(',');
            const flipped =
                lessonActive !== prev.lessonActive || marks(students) !== marks(prev.students);
            set({
                students,
                teacher: (message.teacher as PresenceUser) ?? null,
                lessonActive,
                followWith: (message.followWith as number | null) ?? null,
                lessonPulse: prev.lessonPulse + (flipped ? 1 : 0),
            });
        } else if (message.type === 'invalidate') {
            useSyncStore.getState().receive(message);
        } else if (message.type === 'follow_go') {
            const route = message.route as string;
            const handler = get().onFollow;
            if (route && handler) handler(route);
        }
    },

    reset: () => set({ connected: false, send: null, followWith: null }),

    startFollow: (userId) => get().send?.({ type: 'follow_start', userId }),
    stopFollow: () => get().send?.({ type: 'follow_stop' }),
    refresh: () => get().send?.({ type: 'refresh' }),
}));

export function useStudentPresence(userId: number | null | undefined): PresenceUser | null {
    return usePresenceStore((s) => s.students.find((student) => student.id === userId) ?? null);
}
