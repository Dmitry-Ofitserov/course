import ExamsPageClient from '@/components/exams/ExamsPageClient';
import { loadBootstrap } from '@/lib/server/bootstrap';
import { serverFetchMockResults, serverFetchTestBoard } from '@/lib/utils/serverApi';

export default async function ExamsPage() {
    const bootstrap = await loadBootstrap();
    const studentId = bootstrap.effectiveUserId;
    const [board, results] = await Promise.all([
        serverFetchTestBoard(studentId),
        serverFetchMockResults(studentId),
    ]);

    return (
        <ExamsPageClient
            initialPanels={board.panels}
            initialResults={results}
            initialStudentId={studentId}
            initialIsTeacher={bootstrap.user?.role === 'teacher'}
        />
    );
}
