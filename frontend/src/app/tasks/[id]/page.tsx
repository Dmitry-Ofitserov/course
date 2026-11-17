'use client';
import { taskIdOf, taskNumberOf, taskTitleOf, taskTypeOf } from "@/lib/utils/tasks";
import { useProgressStore } from "@/lib/stores/useProgressStore";
import { useAuthStore } from "@/lib/stores/useAuthStore";
import { updateLastLocation } from "@/lib/utils/api";
import VariationGrid from "@/components/task-page/VariationGrid";
import TaskHeader from "@/components/task-page/TaskHeader";
import { use, useEffect } from "react";

export default function TaskPage({ params }: { params: Promise<{ id: string }> }) {
    const completionData = useProgressStore((s) => s.completionData);
    const setLastLocation = useAuthStore((s) => s.setLastLocation);
    const { id: idString } = use(params);
    const id = taskIdOf(idString);
    const taskNumber = taskNumberOf(id);

    useEffect(() => {
        updateLastLocation({ task_id: taskNumber });
        setLastLocation({ task_id: taskNumber });
    }, [taskNumber, setLastLocation]);
    const title = completionData?.tasks?.[taskNumber]?.title || taskTitleOf(id) || '';

    return (
        <>
            <TaskHeader id={id} />
            {completionData ? (
                <VariationGrid taskId={taskNumber} taskType={taskTypeOf(id)} taskTitle={title} />
            ) : (
                <div className="text-center py-8">
                    Loading task data...
                </div>
            )}
        </>
    );
}
