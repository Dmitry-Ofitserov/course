import { create } from 'zustand';
import { CONVERSION_TABLE } from '@/lib/constants';
import { fetchScoreConversion } from '@/lib/utils/api';
import { useProgressStore } from '@/lib/stores/useProgressStore';
import { calculateOverallProgress } from '@/lib/utils/progressCalculator';

interface ConversionStore {
    table: [number, number][];
    key: string | null;
    hydrate: (values: number[]) => void;
    ensure: (key: string) => Promise<void>;
}

let inflight: string | null = null;

function toTable(values: number[]): [number, number][] | null {
    if (values.length !== CONVERSION_TABLE.length) return null;
    return values.map((secondary, primary) => [primary, secondary]);
}

export const useConversionStore = create<ConversionStore>((set, get) => ({
    table: CONVERSION_TABLE,
    key: null,
    hydrate: (values) => {
        const table = toTable(values);
        if (!table) return;
        if (JSON.stringify(table) === JSON.stringify(get().table)) return;
        set({ table });
        const { progressData } = useProgressStore.getState();
        if (progressData) useProgressStore.setState({ progressData: calculateOverallProgress(progressData) });
    },
    ensure: async (key) => {
        if (get().key === key || inflight === key) return;
        inflight = key;
        const data = await fetchScoreConversion();
        if (inflight === key) inflight = null;
        if (!data) return;
        set({ key });
        get().hydrate(data.values);
    },
}));
