import { create } from 'zustand';
import { TaskGroupConfig, fetchTaskGroups } from '@/lib/utils/api';

interface TaskConfigStore {
    groups: TaskGroupConfig[];
    loaded: boolean;
    hydrate: (groups: TaskGroupConfig[]) => void;
    load: () => Promise<void>;
    setGroups: (groups: TaskGroupConfig[]) => void;
}

export const useTaskConfigStore = create<TaskConfigStore>((set) => ({
    groups: [],
    loaded: false,
    hydrate: (groups) => set({ groups, loaded: true }),
    load: async () => {
        const groups = await fetchTaskGroups();
        set({ groups, loaded: true });
    },
    setGroups: (groups) => set({ groups }),
}));
