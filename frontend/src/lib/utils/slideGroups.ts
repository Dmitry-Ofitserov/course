import type { CSSProperties } from 'react';
import type { SlideGroup, TheorySlide } from '@/lib/utils/api';

export const SLIDE_GROUP_COLORS = [
    '#ef4444', '#f97316', '#eab308', '#22c55e',
    '#14b8a6', '#3b82f6', '#8b5cf6', '#ec4899',
    '#6b7280', '#0f172a',
];

export function groupOf(groups: SlideGroup[], slide: TheorySlide): SlideGroup | null {
    return groups.find((group) => group.id === slide.group_id) ?? null;
}

export function slideOutlineStyle(group: SlideGroup | null): CSSProperties {
    if (!group) return {};
    return { borderColor: group.color, borderWidth: 2 };
}

export function sortSlides(slides: TheorySlide[]): TheorySlide[] {
    return [...slides].sort(
        (a, b) => a.task_id - b.task_id || a.position - b.position || a.id - b.id,
    );
}
