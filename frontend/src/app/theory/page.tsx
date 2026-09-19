import TheoryPageClient from '@/components/theory/TheoryPageClient';
import { bootstrapTasks, loadBootstrap } from '@/lib/server/bootstrap';
import { serverFetchTheorySlides } from '@/lib/utils/serverApi';

export default async function TheoryPage() {
    const [bootstrap, slides] = await Promise.all([
        loadBootstrap(),
        serverFetchTheorySlides(),
    ]);

    return (
        <TheoryPageClient
            initialSlides={slides}
            initialTasks={bootstrapTasks(bootstrap.userProgress)}
            initialIsTeacher={bootstrap.user?.role === 'teacher'}
        />
    );
}
