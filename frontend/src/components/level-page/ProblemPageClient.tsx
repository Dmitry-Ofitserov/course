'use client'
import ProblemWorkspace from "@/components/level-page/ProblemWorkspace"
import { useAuthStore } from "@/lib/stores/useAuthStore"
import { updateLastLocation } from "@/lib/utils/api"
import { AttemptData } from "@/lib/utils/level"
import { navigate } from "@/lib/utils/softNavigation"
import { useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useMemo } from 'react'
import { ProblemPlaceContext, type ProblemLocation, type ProblemPlace } from "./problemLocation"

export default function ProblemPageClient({
    id,
    VariationOrder,
    level,
    initialProblemsMap,
    initialUserId,
}: {
    id: string,
    VariationOrder: string,
    level: string,
    initialProblemsMap: Record<number, AttemptData[]>,
    initialUserId: number | null,
}) {
    const router = useRouter();
    const setLastLocation = useAuthStore((s) => s.setLastLocation);
    const searchParams = useSearchParams();
    const problemPosition = parseInt(searchParams.get('problem') || '1');
    const attemptParam = searchParams.get('attempt');

    useEffect(() => {
        const level4 = [parseInt(id), parseInt(VariationOrder), parseInt(level), problemPosition];
        updateLastLocation({ level: level4 });
        setLastLocation({ level: level4 });
    }, [id, VariationOrder, level, problemPosition, setLastLocation]);

    const place = useMemo<ProblemPlace>(() => {
        const loc: ProblemLocation = {
            task: parseInt(id),
            variation: parseInt(VariationOrder),
            level: parseInt(level),
            problem: problemPosition,
            attempt: attemptParam ? parseInt(attemptParam) : null,
        };
        const href = (target: Partial<ProblemLocation>) => {
            const next = { ...loc, attempt: null, ...target };
            const taskPart = next.task === loc.task ? id : String(next.task);
            const attemptPart = next.attempt != null ? `&attempt=${next.attempt}` : '';
            return `/tasks/${taskPart}/variations/${next.variation}/levels/${next.level}?problem=${next.problem}${attemptPart}`;
        };
        return {
            loc,
            embedded: false,
            secret: false,
            href,
            go: (target, replace = false) => navigate(router, href(target), replace),
            changed: () => {},
        };
    }, [id, VariationOrder, level, problemPosition, attemptParam, router]);

    return (
        <ProblemPlaceContext.Provider value={place}>
            <ProblemWorkspace initialProblemsMap={initialProblemsMap} initialUserId={initialUserId} />
        </ProblemPlaceContext.Provider>
    );
}
