import type { Metadata } from 'next';
import ParentPage from '@/components/parent/ParentPage';

export const metadata: Metadata = {
    title: 'Прогресс ученика',
    robots: { index: false, follow: false },
};

export default async function ParentRoute({ params }: { params: Promise<{ token: string }> }) {
    const { token } = await params;
    return <ParentPage token={token} />;
}
