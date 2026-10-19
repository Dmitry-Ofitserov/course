'use client';

import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { closeTooltipNow, useTooltipStore } from '@/lib/stores/useTooltipStore';
import { useShownTooltipEntry } from '@/components/tooltips/useShownTooltipEntry';
import { useProgressStore } from '@/lib/stores/useProgressStore';
import { variationPending } from '@/lib/utils/tooltips';
import TooltipView from '@/components/tooltips/TooltipView';

export default function ParentTooltipSheet() {
    const active = useTooltipStore((s) => s.active);
    const { entry } = useShownTooltipEntry(active);
    const completionData = useProgressStore((s) => s.completionData);
    if (!active) return null;
    const notice = active.type === 'variation' ? variationPending(completionData, active.key) : [];

    return createPortal(
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 pt-[12dvh]" onClick={closeTooltipNow}>
            <div
                data-e2e="parent-tooltip"
                className="w-full max-w-[560px] max-h-[88dvh] overflow-y-auto overscroll-contain rounded-2xl bg-white"
                onClick={(event) => event.stopPropagation()}
            >
                <TooltipView
                    subject={active}
                    blocks={entry?.blocks ?? []}
                    hideEmpty={notice.length > 0 || Boolean(active.progress)}
                    notice={notice}
                    className="border-0! shadow-none! rounded-none!"
                    corner={
                        <button
                            onClick={closeTooltipNow}
                            aria-label="Закрыть"
                            className="-mt-1 -mr-1 p-1 rounded-lg text-gray-500 active:bg-gray-100"
                        >
                            <X size={20} />
                        </button>
                    }
                />
            </div>
        </div>,
        document.body,
    );
}
