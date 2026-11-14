'use client';
import { useEffect, useState, type DragEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { GripVertical, Trash2 } from 'lucide-react';
import TaskCard from './TaskCard';
import { useInfoTooltip } from '@/components/tooltips/useInfoTooltip';
import { groupSubject } from '@/lib/utils/tooltips';
import type { TaskGroupConfig } from '@/lib/utils/api';

export default function TaskColumn({
  group,
  editing,
  onGroupPointerDown,
  onRenameGroup,
  onDeleteGroup,
  onTaskDragStart,
  onTaskDrop,
  onRenameTask,
}: {
  group: TaskGroupConfig;
  editing: boolean;
  onGroupPointerDown: (event: ReactPointerEvent<HTMLElement>) => void;
  onRenameGroup: (title: string) => void;
  onDeleteGroup: () => void;
  onTaskDragStart: (taskId: string) => void;
  onTaskDrop: (position: number) => void;
  onRenameTask: (taskId: string, title: string) => void;
}) {
  const groupHover = useInfoTooltip(groupSubject(group.slug, group.title, group.type));
  const [draft, setDraft] = useState(group.title);

  useEffect(() => setDraft(group.title), [group.title]);

  const commitTitle = () => {
    const value = draft.trim();
    if (!value || value === group.title) {
      setDraft(group.title);
      return;
    }
    onRenameGroup(value);
  };

  return (
    <div
      data-group-id={group.id}
      className={`type-${group.type} common-container w-[196px] rounded-[15px] bg-[var(--type-color)]`}
    >
      {editing ? (
        <div className="flex h-[25px] items-center gap-1 rounded-t-[15px] bg-[var(--type-color-dark)] px-1">
          <span
            onPointerDown={onGroupPointerDown}
            title="Перетащить группу"
            className="shrink-0 cursor-grab touch-none text-black/60 active:cursor-grabbing"
          >
            <GripVertical size={13} />
          </span>
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={commitTitle}
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.currentTarget.blur();
              if (event.key === 'Escape') { setDraft(group.title); event.currentTarget.blur(); }
            }}
            title="Название группы"
            className="min-w-0 flex-1 border-b border-transparent bg-transparent text-center text-[11px] font-semibold outline-none focus:border-black/40"
          />
          <button
            onClick={onDeleteGroup}
            disabled={group.tasks.length > 0}
            title={group.tasks.length > 0 ? 'Сначала перенесите задания в другие группы' : 'Удалить группу'}
            className="shrink-0 text-black/60 hover:text-red-700 disabled:opacity-30"
          >
            <Trash2 size={12} />
          </button>
        </div>
      ) : (
        <div
          className="flex h-[25px] items-center justify-center rounded-t-[15px] bg-[var(--type-color-dark)] text-[11px] font-semibold [--tip-gap:0px]"
          {...groupHover}
        >
          {group.title}
        </div>
      )}

      <div
        className="flex flex-col gap-[10px] p-[8px]"
        {...(editing ? {
          'data-drop-zone': group.id,
          onDragOver: (event: DragEvent) => event.preventDefault(),
          onDrop: (event: DragEvent) => { event.preventDefault(); onTaskDrop(group.tasks.length + 1); },
        } : {})}
      >
        {group.tasks.map((task, index) => (
          editing ? (
            <div
              key={task.id}
              data-task-id={task.id}
              draggable
              onDragStart={() => onTaskDragStart(task.id)}
              onDragOver={(event: DragEvent) => event.preventDefault()}
              onDrop={(event: DragEvent) => { event.preventDefault(); event.stopPropagation(); onTaskDrop(index + 1); }}
              className="cursor-grab active:cursor-grabbing"
            >
              <TaskCard id={task.id} title={task.title} progress={0} medals={[0, 1, 2]} editing onRename={(title) => onRenameTask(task.id, title)} />
            </div>
          ) : (
            <TaskCard key={task.id} id={task.id} title={task.title} progress={0} medals={[0, 1, 2]} />
          )
        ))}
      </div>
    </div>
  );
}
