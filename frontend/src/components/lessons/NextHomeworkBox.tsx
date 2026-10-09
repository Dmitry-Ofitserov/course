'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import HoverCard from '@/components/HoverCard';
import { ProgressBar } from '@/components/ProgressBar';
import { fetchNextHomework, type NextHomeworkForecast } from '@/lib/utils/api';
import { formatPoints } from '@/lib/utils/lessons';
import { goalHue } from '@/lib/utils/parent';
import { staticPulse } from '@/lib/utils/progressPulse';
import { forecastNote } from '@/lib/utils/forecast';
import { useViewedUserId } from '@/lib/stores/useViewStore';
import { useSyncStore } from '@/lib/stores/useSyncStore';
import { useHomeworkStore } from '@/lib/stores/useHomeworkStore';
import { usePresenceStore } from '@/lib/stores/usePresenceStore';
import { useGoalStore } from '@/lib/stores/useGoalStore';
import { useStagingStore } from '@/lib/stores/useStagingStore';

export default function NextHomeworkBox() {
    const studentId = useViewedUserId();
    const progressPulse = useSyncStore((s) => s.progress);
    const homeworkPulse = useSyncStore((s) => s.homework);
    const homework = useHomeworkStore((s) => s.tasks);
    const lessonPulse = usePresenceStore((s) => s.lessonPulse);
    const goalRevision = useGoalStore((s) => s.revision);
    const version = useStagingStore((s) => s.version);
    const [forecast, setForecast] = useState<NextHomeworkForecast | null>(null);
    const [anchor, setAnchor] = useState<DOMRect | null>(null);

    useEffect(() => {
        if (studentId == null) {
            setForecast(null);
            return;
        }
        let active = true;
        fetchNextHomework(studentId).then((next) => active && setForecast(next));
        return () => { active = false; };
    }, [studentId, progressPulse, homeworkPulse, homework, lessonPulse, goalRevision, version]);

    if (!forecast) return null;
    const { count, gainSecondary, targetSecondary } = forecast;
    const ratio = targetSecondary ? gainSecondary / targetSecondary : 0;
    const reached = targetSecondary !== null && gainSecondary >= targetSecondary - 0.05;

    return (
        <>
            <div
                data-e2e="next-homework"
                onMouseEnter={(event) => setAnchor(event.currentTarget.getBoundingClientRect())}
                onMouseLeave={() => setAnchor(null)}
                className="w-12 flex flex-col items-center gap-1 rounded-lg bg-gray-100 px-1 py-1.5 cursor-default"
            >
                <span className="text-[9px] leading-none text-gray-500">след. дз</span>
                <span className="text-[14px] leading-none font-semibold tabular-nums text-gray-800">{count}</span>
                <span className="text-[11px] leading-none font-semibold tabular-nums text-gray-800">+{formatPoints(gainSecondary, 1)}</span>
                <span className="text-[10px] leading-none tabular-nums text-gray-400">
                    {targetSecondary === null ? 'без цели' : `/${formatPoints(targetSecondary, 1)}`}
                </span>
                {targetSecondary !== null && (
                    <span className="block w-full">
                        <ProgressBar
                            pulse={staticPulse(reached ? 1 : Math.min(1, Math.max(0, ratio)))}
                            fill={`hsl(${goalHue(ratio)} 78% 48%)`}
                            height={6}
                        />
                    </span>
                )}
            </div>
            {anchor && createPortal(
                <HoverCard anchorRect={anchor}>
                    <div className="max-w-[260px] text-[12px] leading-snug text-gray-100 space-y-0.5">
                        {forecastNote(forecast).map((line) => <div key={line}>{line}</div>)}
                    </div>
                </HoverCard>,
                document.body,
            )}
        </>
    );
}
