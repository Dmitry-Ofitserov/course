import { Suspense } from 'react';
import StagingTabs from '@/components/staging/StagingTabs';

export default function StagingPage() {
    return (
        <Suspense>
            <StagingTabs />
        </Suspense>
    );
}
