import { Suspense } from 'react';
import ProblemPageClient from '@/components/level-page/ProblemPageClient';
import { loadViewer } from '@/lib/server/bootstrap';
import { serverFetchProblemsByLevel } from '@/lib/utils/serverApi';
import { taskIdOf, taskNumberOf } from '@/lib/utils/tasks';

export default async function ProblemPage({
    params,
}: {
    params: Promise<{ id: string, VariationOrder: string, level: string }>
}) {
    const { id, VariationOrder, level } = await params;
    const viewer = await loadViewer();
    const problemsMap = await serverFetchProblemsByLevel(
        taskNumberOf(taskIdOf(id)),
        parseInt(VariationOrder),
        parseInt(level),
        viewer.effectiveUserId,
    );

    return (
        <Suspense>
            <ProblemPageClient
                id={id}
                VariationOrder={VariationOrder}
                level={level}
                initialProblemsMap={problemsMap}
                initialUserId={viewer.effectiveUserId}
            />
        </Suspense>
    );
}
