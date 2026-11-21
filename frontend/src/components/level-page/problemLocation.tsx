'use client'

import { createContext, useContext, type ComponentProps, type ReactNode } from 'react';
import QueryLink from '@/components/QueryLink';
import { SECRET_TYPE } from '@/components/board/widgetTypes';
import { taskTypeOf } from '@/lib/utils/tasks';
import type { CollapsedPanel } from './PanelSplitter';

export interface ProblemLocation {
    task: number;
    variation: number;
    level: number;
    problem: number;
    attempt: number | null;
    // Открытый интерактивный урок (его ключ) вместо задачи; у виджета на доске уроков нет.
    lesson?: string | null;
}

export type SolutionTab = 'theory' | 'code' | 'analytical' | 'spreadsheet';

// Страница задачи берёт место из адреса, виджет на доске — из своего состояния.
// Всё, что внутри, читает место и ходит только через этот контекст.
export interface ProblemPlace {
    loc: ProblemLocation;
    embedded: boolean;
    secret: boolean;
    href: (target: Partial<ProblemLocation>) => string;
    go: (target: Partial<ProblemLocation>, replace?: boolean) => void;
    changed: () => void;
    spawn?: (target: Partial<ProblemLocation>) => void;
    picker?: ReactNode;
    codePanel?: (problemId: number, attempt: number, readOnly: boolean) => ReactNode;
    tab?: SolutionTab;
    setTab?: (tab: SolutionTab) => void;
    collapsed?: CollapsedPanel;
    setCollapsed?: (value: CollapsedPanel) => void;
    filter?: PlaceFilter;
}

// Виджет, открытый по теме или условию: остальные задачи уровня видны, но перейти к ним нельзя.
export interface PlaceFilter {
    kind: 'topic' | 'tag';
    title: string;
    allowed: Set<number>;
    clear: () => void;
}

export const ProblemPlaceContext = createContext<ProblemPlace | null>(null);

export function useProblemPlace(): ProblemPlace {
    const place = useContext(ProblemPlaceContext);
    if (!place) throw new Error('ProblemPlaceContext не задан');
    return place;
}

export function typeClassOf(place: ProblemPlace, taskId: number): string {
    return `type-${place.secret ? SECRET_TYPE : taskTypeOf(taskId)}`;
}

export function ProblemLink({ to, className, style, title, label, children }: {
    to: Partial<ProblemLocation>;
    className?: string;
    style?: ComponentProps<'a'>['style'];
    title?: string;
    label?: string;
    children: ReactNode;
}) {
    const place = useProblemPlace();
    if (place.embedded) {
        return (
            <button type="button" onClick={() => place.go(to)} className={className} style={style} title={title} aria-label={label}>
                {children}
            </button>
        );
    }
    return <QueryLink href={place.href(to)} className={className} style={style} title={title} aria-label={label}>{children}</QueryLink>;
}
