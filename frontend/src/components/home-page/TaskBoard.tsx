'use client';
import { useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Check, Plus, Settings2 } from 'lucide-react';
import HomeSidePanels from './HomeSidePanels';
import TaskColumn from './TaskColumn';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import { useTaskConfigStore } from '@/lib/stores/useTaskConfigStore';
import {
  TaskGroupConfig,
  createTaskGroup,
  deleteTaskGroup,
  moveTaskCard,
  renameTaskCard,
  updateTaskGroup,
} from '@/lib/utils/api';

export const CANVAS_WIDTH = 1040;
export const CANVAS_HEIGHT = 541;
export const ICON_SPACE = 36;
export const PANELS_GAP = 36;
const PAGE_PADDING = 40;
const TOP_PADDING = 14;
const BOTTOM_PADDING = 12;
const TOOLBAR_SPACE = 40;
const COLUMN_WIDTH = 196;
const GRID = 5;

type GroupType = TaskGroupConfig['type'];

const TYPE_LABELS: Record<GroupType, string> = {
  analytical: 'Аналитическое решение',
  spreadsheet: 'Электронные таблицы',
  code: 'Решение на Python',
};

export default function TaskBoard() {
  const isTeacher = useAuthStore((s) => s.user?.role === 'teacher');
  const groups = useTaskConfigStore((s) => s.groups);
  const setGroups = useTaskConfigStore((s) => s.setGroups);
  const reload = useTaskConfigStore((s) => s.load);

  const [editing, setEditing] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newType, setNewType] = useState<GroupType>('code');
  const draggedTask = useRef<string | null>(null);
  const area = useRef<HTMLDivElement>(null);
  const panels = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState({ scale: 1, height: CANVAS_HEIGHT, measured: false });
  const { scale, height: canvasHeight } = fit;

  useLayoutEffect(() => {
    const update = () => {
      if (!area.current || !panels.current) return;
      const width = area.current.offsetWidth - 2 * PAGE_PADDING - panels.current.offsetWidth - PANELS_GAP;
      const height = area.current.offsetHeight - TOP_PADDING - BOTTOM_PADDING - (isTeacher ? TOOLBAR_SPACE : 0);
      const next = Math.max(1, Math.min(width / CANVAS_WIDTH, height / (CANVAS_HEIGHT + ICON_SPACE)));
      setFit({ scale: next, height: Math.max(CANVAS_HEIGHT, height / next - ICON_SPACE), measured: true });
    };
    update();
    const observer = new ResizeObserver(update);
    if (area.current) observer.observe(area.current);
    if (panels.current) observer.observe(panels.current);
    return () => observer.disconnect();
  }, [isTeacher]);

  const editable = isTeacher && editing;

  const startGroupDrag = (group: TaskGroupConfig, event: ReactPointerEvent<HTMLElement>) => {
    if (!editable || event.button !== 0) return;
    event.preventDefault();
    const handle = event.currentTarget;
    handle.setPointerCapture(event.pointerId);
    const startX = event.clientX;
    const startY = event.clientY;
    let last = { x: group.x, y: group.y };

    const snap = (value: number, limit: number) =>
      Math.round(Math.min(Math.max(0, value), limit) / GRID) * GRID;

    const move = (moveEvent: PointerEvent) => {
      last = {
        x: snap(group.x + (moveEvent.clientX - startX) / scale, CANVAS_WIDTH - COLUMN_WIDTH),
        y: snap(group.y + (moveEvent.clientY - startY) / scale, canvasHeight - 40),
      };
      setGroups(useTaskConfigStore.getState().groups.map((item) => (
        item.id === group.id ? { ...item, ...last } : item
      )));
    };

    const up = () => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', up);
      handle.removeEventListener('pointercancel', up);
      if (last.x !== group.x || last.y !== group.y) updateTaskGroup(group.id, last);
    };

    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', up);
    handle.addEventListener('pointercancel', up);
  };

  const dropTask = async (groupId: number, position: number) => {
    const taskId = draggedTask.current;
    draggedTask.current = null;
    if (!taskId) return;
    await moveTaskCard(taskId, groupId, position);
    reload();
  };

  const renameGroup = async (group: TaskGroupConfig, title: string) => {
    await updateTaskGroup(group.id, { title });
    reload();
  };

  const removeGroup = async (group: TaskGroupConfig) => {
    if (!window.confirm(`Удалить группу «${group.title}»?`)) return;
    const result = await deleteTaskGroup(group.id);
    if (!result.ok) window.alert(result.error);
    reload();
  };

  const renameTask = async (taskId: string, title: string) => {
    await renameTaskCard(taskId, title);
    reload();
  };

  const addGroup = async () => {
    const title = newTitle.trim();
    if (!title) return;
    await createTaskGroup(title, newType);
    setNewTitle('');
    reload();
  };

  return (
    <div ref={area} className="h-full w-full overflow-auto">
      <div
        className="flex min-h-full min-w-full w-fit flex-col"
        style={{ padding: `${TOP_PADDING}px ${PAGE_PADDING}px ${BOTTOM_PADDING}px`, visibility: fit.measured ? undefined : 'hidden' }}
      >
        <div className="flex flex-1 items-start" style={{ gap: PANELS_GAP, justifyContent: 'safe center' }}>
          <div
            className="relative shrink-0"
            style={{ width: CANVAS_WIDTH * scale, height: (canvasHeight + ICON_SPACE) * scale }}
          >
            <div
              className="absolute left-0 top-0 origin-top-left"
              style={{ width: CANVAS_WIDTH, height: canvasHeight + ICON_SPACE, transform: `scale(${scale})` }}
            >
              <div
                className={`relative rounded-[15px] ${editing ? 'outline-dashed outline-1 outline-offset-4 outline-gray-300' : ''}`}
                style={{ width: CANVAS_WIDTH, height: canvasHeight, marginTop: ICON_SPACE }}
              >
                {groups.map((group) => (
                  <div key={group.id} className="absolute" style={{ left: group.x, top: group.y }}>
                    {group.icon && (
                      <img src={group.icon} alt="" className="absolute left-1/2 w-8 -translate-x-1/2 -translate-y-9" />
                    )}
                    <TaskColumn
                      group={group}
                      editing={editable}
                      onGroupPointerDown={(event) => startGroupDrag(group, event)}
                      onRenameGroup={(title) => renameGroup(group, title)}
                      onDeleteGroup={() => removeGroup(group)}
                      onTaskDragStart={(taskId) => { draggedTask.current = taskId; }}
                      onTaskDrop={(position) => dropTask(group.id, position)}
                      onRenameTask={renameTask}
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div ref={panels} data-e2e="lessons-panel" className="shrink-0" style={{ height: canvasHeight * scale, marginTop: ICON_SPACE * scale }}>
            <HomeSidePanels />
          </div>
        </div>
        {isTeacher && (
          <div className="flex items-center gap-2" style={{ marginTop: TOOLBAR_SPACE - 28 }}>
            <button
              onClick={() => setEditing((open) => !open)}
              className={`flex h-7 items-center gap-1.5 rounded-lg border px-3 text-sm ${
                editing ? 'border-gray-800 bg-gray-800 text-white' : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-100'
              }`}
            >
              {editing ? <Check size={14} /> : <Settings2 size={14} />}
              {editing ? 'Готово' : 'Настроить группы'}
            </button>
            {editing && (
              <>
                <input
                  value={newTitle}
                  onChange={(event) => setNewTitle(event.target.value)}
                  onKeyDown={(event) => { if (event.key === 'Enter') addGroup(); }}
                  placeholder="Название новой группы"
                  className="h-7 w-[220px] rounded-lg border border-gray-300 px-2 text-sm"
                />
                <select
                  value={newType}
                  onChange={(event) => setNewType(event.target.value as GroupType)}
                  className="h-7 rounded-lg border border-gray-300 bg-white px-1 text-sm"
                >
                  {(Object.keys(TYPE_LABELS) as GroupType[]).map((type) => (
                    <option key={type} value={type}>{TYPE_LABELS[type]}</option>
                  ))}
                </select>
                <button
                  onClick={addGroup}
                  className="flex h-7 items-center gap-1 rounded-lg bg-green-600 px-3 text-sm text-white hover:bg-green-700"
                >
                  <Plus size={14} /> Группа
                </button>
                <span className="text-xs text-gray-500">перетаскивайте задания между группами и группы по полю</span>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
