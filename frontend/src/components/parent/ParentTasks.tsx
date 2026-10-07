'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { useTaskConfigStore } from '@/lib/stores/useTaskConfigStore';
import TaskColumn from '@/components/home-page/TaskColumn';

const COLUMN_WIDTH = 196;
const MAX_ZOOM = 1.4;
const noop = () => {};

export default function ParentTasks() {
    const groups = useTaskConfigStore((s) => s.groups);
    const area = useRef<HTMLDivElement>(null);
    const [zoom, setZoom] = useState(1);
    const ordered = [...groups].sort((a, b) => a.x - b.x || a.y - b.y);

    useLayoutEffect(() => {
        const update = () => {
            const width = area.current?.clientWidth ?? 0;
            setZoom(Math.max(1, Math.min(MAX_ZOOM, (width - 32) / COLUMN_WIDTH)));
        };
        update();
        const observer = new ResizeObserver(update);
        if (area.current) observer.observe(area.current);
        return () => observer.disconnect();
    }, []);

    return (
        <div ref={area} className="flex flex-col items-center gap-3 px-4 pt-3 pb-4">
            {ordered.map((group) => (
                <div key={group.id} data-e2e="parent-group" className="flex flex-col items-center gap-1" style={{ zoom }}>
                    {group.icon && <img src={group.icon} alt="" className="w-7" />}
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
    );
}
