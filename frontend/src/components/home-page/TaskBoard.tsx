'use client';
import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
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

const CANVAS_WIDTH = 1350;
const CANVAS_HEIGHT = 541;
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
        x: snap(group.x + moveEvent.clientX - startX, CANVAS_WIDTH - COLUMN_WIDTH),
        y: snap(group.y + moveEvent.clientY - startY, CANVAS_HEIGHT - 40),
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
    <div className="relative">
      {isTeacher && (
        <div className="absolute left-0 top-full z-10 mt-2 flex items-center gap-2">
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

      <div className="relative h-[541px] w-[1350px]">
        {groups.map((group) => (
          <div key={group.id} className="absolute" style={{ left: group.x, top: group.y }}>
            {group.icon && !editing && (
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
        <div className="absolute left-[1090px] top-[0px]">
          <HomeSidePanels />
        </div>
      </div>
    </div>
  );
}
