import TheoryPageClient from '@/components/theory/TheoryPageClient';
import { bootstrapTasks, loadBootstrap } from '@/lib/server/bootstrap';
import { serverFetchTheory } from '@/lib/utils/serverApi';

export default async function TheoryPage() {
    const [bootstrap, theory] = await Promise.all([
        loadBootstrap(),
        serverFetchTheory(),
    ]);

    return (
        <TheoryPageClient
            initialSlides={theory.slides}
            initialGroups={theory.groups}
            initialTasks={bootstrapTasks(bootstrap.userProgress)}
            initialIsTeacher={bootstrap.user?.role === 'teacher'}
        />
    );
}
