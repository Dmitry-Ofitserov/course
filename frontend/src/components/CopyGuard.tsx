'use client';

import type { ReactNode } from 'react';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import { usePresenceStore } from '@/lib/stores/usePresenceStore';

export function useCopyLocked(lessonActive?: boolean): boolean {
    const isTeacher = useAuthStore((s) => s.user?.role === 'teacher');
    const ownLesson = usePresenceStore((s) => s.lessonActive);
    return !isTeacher && !(lessonActive ?? ownLesson);
}

export default function CopyGuard({
    locked,
    className = '',
    children,
}: {
    locked: boolean;
    className?: string;
    children: ReactNode;
}) {
    const block = locked
        ? (event: { preventDefault: () => void; stopPropagation: () => void }) => {
            event.preventDefault();
            event.stopPropagation();
        }
        : undefined;
    return (
        <div
            className={`${className} ${locked ? 'no-copy' : ''}`}
            title={locked ? 'Копировать можно только во время урока' : undefined}
            onCopyCapture={block}
            onCutCapture={block}
            onDragStartCapture={block}
            onContextMenuCapture={block}
        >
            {children}
        </div>
    );
}
