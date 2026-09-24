'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { EyeOff, Loader2, X } from 'lucide-react';
import { StudentOverview, fetchStudentOverview } from '@/lib/utils/api';
import { useTaskConfigStore } from '@/lib/stores/useTaskConfigStore';
import {
    calculateAllTasksProgress,
    calculateAllTopicsCompletion,
    calculateOverallProgress,
} from '@/lib/utils/progressCalculator';
import { useProgressPulse } from '@/lib/utils/progressPulse';
import { ProgressBar } from '@/components/ProgressBar';
import TaskColumn from '@/components/home-page/TaskColumn';
import MockResultsPanel from '@/components/home-page/MockResultsPanel';
import { ProgressSourceProvider } from '@/components/home-page/ProgressSource';
import { CANVAS_HEIGHT, CANVAS_WIDTH, ICON_SPACE, PANELS_GAP } from '@/components/home-page/TaskBoard';

const PANEL_WIDTH = 260;
const noop = () => {};

function OverviewBody({ overview }: { overview: StudentOverview }) {
    const groups = useTaskConfigStore((s) => s.groups);
    const area = useRef<HTMLDivElement>(null);
    const [measured, setMeasured] = useState<number | null>(null);
    const scale = measured ?? 1;

    const source = useMemo(() => {
        const completionData = calculateAllTopicsCompletion(overview.userProgress);
        const progressData = calculateOverallProgress(calculateAllTasksProgress(completionData));
        return { completionData, progressData, userId: overview.id, readOnly: true };
    }, [overview]);

    const secondary = useProgressPulse(source.progressData.secondaryScore / 100, overview.id);
    const primary = useProgressPulse(source.progressData.primaryScore / 29, overview.id);

    useLayoutEffect(() => {
        const update = () => {
            if (!area.current) return;
            const width = area.current.offsetWidth - PANEL_WIDTH - PANELS_GAP;
            const height = area.current.offsetHeight;
            setMeasured(Math.max(0.3, Math.min(width / CANVAS_WIDTH, height / (CANVAS_HEIGHT + ICON_SPACE))));
        };
        update();
        const observer = new ResizeObserver(update);
        if (area.current) observer.observe(area.current);
        return () => observer.disconnect();
    }, []);

    return (
        <ProgressSourceProvider value={source}>
            <div className="flex items-center gap-4 px-6 pt-4">
                <ProgressBar
                    pulse={secondary}
                    height={26}
                    className="flex-1"
                    label={
                        <span className="font-bold text-[25px] leading-none tabular-nums inline-block min-w-[6ch] text-center">
                            {(secondary.shown * 100).toFixed(2)}
                        </span>
                    }
                />
                <span className="w-[110px] text-center text-brown-800 font-semibold text-lg whitespace-nowrap tabular-nums">
                    {(primary.shown * 29).toFixed(1)}/29
                </span>
            </div>
            <div className="flex-1 min-h-0 px-6 pb-6 pt-4">
                <div
                    ref={area}
                    className="flex h-full items-start justify-center"
                    style={{ gap: PANELS_GAP, visibility: measured == null ? 'hidden' : undefined }}
                >
                    <div
                        className="relative shrink-0"
                        style={{ width: CANVAS_WIDTH * scale, height: (CANVAS_HEIGHT + ICON_SPACE) * scale }}
                    >
                        <div
                            className="absolute left-0 top-0 origin-top-left"
                            style={{
                                width: CANVAS_WIDTH,
                                height: CANVAS_HEIGHT + ICON_SPACE,
                                transform: `scale(${scale})`,
                            }}
                        >
                            <div className="relative" style={{ width: CANVAS_WIDTH, height: CANVAS_HEIGHT, marginTop: ICON_SPACE }}>
                                {groups.map((group) => (
                                    <div key={group.id} className="absolute" style={{ left: group.x, top: group.y }}>
                                        {group.icon && (
                                            <img
                                                src={group.icon}
                                                alt=""
                                                className="absolute left-1/2 w-8 -translate-x-1/2 -translate-y-9"
                                            />
                                        )}
                                        <TaskColumn
                                            group={group}
                                            editing={false}
                                            onGroupPointerDown={noop}
                                            onRenameGroup={noop}
                                            onDeleteGroup={noop}
                                            onTaskDragStart={noop}
                                            onTaskDrop={noop}
                                            onRenameTask={noop}
                                        />
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                    <div className="shrink-0 h-full" style={{ marginTop: ICON_SPACE * scale }}>
                        <MockResultsPanel results={overview.mockResults} linked={false} />
                    </div>
                </div>
            </div>
        </ProgressSourceProvider>
    );
}

export default function StudentOverviewModal({
    studentId,
    fallbackName,
    onClose,
}: {
    studentId: number;
    fallbackName: string;
    onClose: () => void;
}) {
    const [overview, setOverview] = useState<StudentOverview | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let active = true;
        setOverview(null);
        setError(null);
        fetchStudentOverview(studentId)
            .then((data) => active && setOverview(data))
            .catch((err) => active && setError(err instanceof Error ? err.message : 'Ошибка'));
        return () => {
            active = false;
        };
    }, [studentId]);

    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') onClose();
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [onClose]);

    const name = overview?.login ?? fallbackName;

    return createPortal(
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-6"
            onMouseDown={(event) => {
                if (event.target === event.currentTarget) onClose();
            }}
        >
            <div className="flex flex-col w-full max-w-[1600px] h-full max-h-[900px] rounded-2xl bg-gray-100 shadow-xl overflow-hidden">
                <div className="flex items-center gap-2 px-6 py-3 bg-white border-b border-gray-200">
                    <h2 className={`text-lg font-bold truncate ${overview?.redacted ? 'text-gray-500 italic' : 'text-gray-800'}`}>
                        {name}
                    </h2>
                    {overview?.redacted && <EyeOff size={16} className="shrink-0 text-gray-400" />}
                    <span className="text-sm text-gray-400 shrink-0">— прогресс</span>
                    <button
                        onClick={onClose}
                        title="Закрыть"
                        className="ml-auto p-1 rounded-lg text-gray-500 hover:bg-gray-100"
                    >
                        <X size={20} />
                    </button>
                </div>
                {overview ? (
                    <OverviewBody overview={overview} />
                ) : (
                    <div className="flex-1 flex items-center justify-center text-sm text-gray-400">
                        {error ?? <Loader2 size={20} className="animate-spin" />}
                    </div>
                )}
            </div>
        </div>,
        document.body,
    );
}
