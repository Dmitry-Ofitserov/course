'use client'

import TaskHeader from '@/components/task-page/TaskHeader';
import VariationGrid, { type GridTarget } from '@/components/task-page/VariationGrid';
import { useProgressStore } from '@/lib/stores/useProgressStore';
import { taskIdOf, taskNumberOf, taskTitleOf, taskTypeOf } from '@/lib/utils/tasks';
import type { ProblemWidgetState, TaskWidgetState } from './widgetTypes';

// Страница задания на доске: щелчок по уровню, теме или условию открывает задачу соседним виджетом.
export default function TaskWidget({ state, onState, onOpen }: {
    state: TaskWidgetState;
    onState: (state: TaskWidgetState) => void;
    onOpen: (state: ProblemWidgetState) => void;
}) {
    const completionData = useProgressStore((s) => s.completionData);
    const id = taskIdOf(state.task);
    const title = completionData?.tasks?.[state.task]?.title || taskTitleOf(id) || '';

    const open = ({ variation, level, problem, filter }: GridTarget) => onOpen({
        task: state.task,
        variation,
        level,
        problem,
        attempt: null,
        ...(filter ? { filter } : {}),
    });

    return (
        <div className="h-full overflow-auto thin-scroll bg-gray-100 text-black">
            <TaskHeader id={id} onGo={(next) => onState({ task: taskNumberOf(next) })} />
            {completionData ? (
                <VariationGrid key={state.task} taskId={state.task} taskType={taskTypeOf(id)} taskTitle={title} onOpen={open} />
            ) : (
                <div className="text-center py-8">Загрузка…</div>
            )}
        </div>
    );
}
