import { TooltipEntry, TooltipSubject, entryKey, useTooltipStore } from '@/lib/stores/useTooltipStore';
import { useProgressStore } from '@/lib/stores/useProgressStore';
import { soleVariationTaskKey } from '@/lib/utils/tooltips';

export function useShownTooltipEntry(subject: TooltipSubject | null): { entry: TooltipEntry | null; borrowed: boolean } {
    const own = useTooltipStore((s) => (subject ? s.entries[entryKey(subject.type, subject.key)] ?? null : null));
    const taskKey = useProgressStore((s) =>
        subject?.type === 'variation' ? soleVariationTaskKey(s.completionData, subject.key) : null,
    );
    const borrowed = useTooltipStore((s) => (!own && taskKey ? s.entries[entryKey('task', taskKey)] ?? null : null));
    return own ? { entry: own, borrowed: false } : { entry: borrowed, borrowed: !!borrowed };
}
