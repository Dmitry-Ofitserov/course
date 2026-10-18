import { Suspense } from 'react';
import BoardPage from '@/components/board/BoardPage';

export default function Board() {
    return (
        <Suspense>
            <BoardPage />
        </Suspense>
    );
}
