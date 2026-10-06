'use client'
import ProblemContent from "@/components/level-page/ProblemContent"
import ProblemInformation from "@/components/level-page/ProblemInformation"
import ProblemNavigation from "@/components/level-page/ProblemNavigation"
import SolutionPanel from "@/components/level-page/SolutionPanel"
import PanelSplitter, { CollapsedPanel } from "@/components/level-page/PanelSplitter"
import { useProgressStore } from "@/lib/stores/useProgressStore"
import { useAuthStore } from "@/lib/stores/useAuthStore"
import { useViewedUserId } from "@/lib/stores/useViewStore"
import { useSyncStore } from "@/lib/stores/useSyncStore"
import { apiFetch, updateLastLocation } from "@/lib/utils/api"
import { useContentKey } from "@/lib/stores/useStagingStore"
import { AttemptData, attemptLabels } from "@/lib/utils/level"
import { taskIdOf, taskNumberOf } from "@/lib/utils/tasks"
import { produce } from "immer"
import { useSearchParams } from 'next/navigation'
import { useEffect, useState, useRef } from 'react'

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8000';

const draftKey = (userId: number, problemId: number, position: number) =>
    `answer-draft:${userId}:${problemId}:${position}`;

function readDraft(userId: number, problemId: number, position: number): string[] | null {
    try {
        const raw = sessionStorage.getItem(draftKey(userId, problemId, position));
        const parsed = raw ? JSON.parse(raw) : null;
        return Array.isArray(parsed) ? parsed : null;
    } catch {
        return null;
    }
}

function applyDrafts(
    map: Record<number, AttemptData[]>,
    userId: number | null,
): Record<number, AttemptData[]> {
    if (userId == null) return map;
    return produce(map, (draft) => {
        Object.entries(draft).forEach(([id, attempts]) => {
            attempts.forEach((data, index) => {
                if (!data?.content || data.content.submissionTime) return;
                const stored = readDraft(userId, Number(id), index);
                if (stored) data.content.userAnswer = stored;
            });
        });
    });
}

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
    const { completionData } = useProgressStore();
    const setLastLocation = useAuthStore((s) => s.setLastLocation);
    const isTeacher = useAuthStore((s) => s.user?.role === 'teacher');
    const effectiveUserId = useViewedUserId();
    const contentKey = useContentKey();
    const solutionPulse = useSyncStore((s) => s.solution);
    const [ problemsMap, setProblemsMap ] = useState<Record<number, AttemptData[]>>(initialProblemsMap);

    useEffect(() => {
        setProblemsMap((prev) => applyDrafts(prev, initialUserId));
    }, [initialUserId]);
    const [ reloadKey, setReloadKey ] = useState(0);
    const [ collapsedPanel, setCollapsedPanel ] = useState<CollapsedPanel>(null);
    const fetchedKeyRef = useRef<string | null>(
        initialUserId != null ? `${initialUserId}:${id}:${VariationOrder}:${level}` : null
    );

    const searchParams = useSearchParams();
    const problemPosition = searchParams.get('problem');

    useEffect(() => {
        const level4 = [
            parseInt(id),
            parseInt(VariationOrder),
            parseInt(level),
            parseInt(problemPosition || '1'),
        ];
        updateLastLocation({ level: level4 });
        setLastLocation({ level: level4 });
    }, [id, VariationOrder, level, problemPosition, setLastLocation]);
    let attempt = parseInt(searchParams.get("attempt") || "1000");

    useEffect(() => {
        if (effectiveUserId == null) return

        const key = `${effectiveUserId}:${id}:${VariationOrder}:${level}:${contentKey}:${solutionPulse}`;
        if (fetchedKeyRef.current === key) return
        fetchedKeyRef.current = key;

        const fetchProblem = async () => {
            try {
                const response = await apiFetch(`${API_BASE_URL}/api/problems/batch`, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                        task: taskNumberOf(taskIdOf(id)),
                        variation: parseInt(VariationOrder),
                        level: parseInt(level),
                        user_id: effectiveUserId,
                    })
                });
                const data = await response.json();
                setProblemsMap(applyDrafts(data.problems, effectiveUserId));

            } catch (error) {
                console.error("Failed to load problem:", error);
                fetchedKeyRef.current = null;
            }
        }
        fetchProblem();
    }, [id, VariationOrder, level, effectiveUserId, reloadKey, contentKey, solutionPulse])

    const taskId = parseInt(id);
    const variationOrder = parseInt(VariationOrder);
    const levelNum = parseInt(level);

    const levelData = completionData?.tasks?.[id]?.variations?.[VariationOrder]?.levels?.[`lvl${level}`]
    const allProblems = levelData ? [
        ...(levelData.problems || []),
        ...(levelData.controls || [])
    ] : []
    const currentProblem = allProblems[parseInt(problemPosition || '1') - 1]
    const currentProblemData = currentProblem ? problemsMap[currentProblem.id] : null

    const reloadProblems = () => {
        fetchedKeyRef.current = null;
        setReloadKey(k => k + 1);
    };

    const totalAttempts = problemsMap[currentProblem?.id]?.length || 0;
    const currentLastAttempt = isTeacher ? totalAttempts : Math.min(currentProblem?.progress || 0, totalAttempts);
    attempt = Math.min(attempt, currentLastAttempt, totalAttempts) - 1;
    // console.log("calculated attempt:", attempt, currentLastAttempt, totalAttempts, problemsMap, currentProblem?.id)

    const updateProblemsMap = (problemId: number, attemptPosition: number, updatedAttemptData: AttemptData) => {
        setProblemsMap(prevMap => ({
            ...prevMap,
            [problemId]: prevMap[problemId].map((attempt, position) =>
            position === attemptPosition ? updatedAttemptData : attempt
            )
        }));
    }

    const updateAnswer = (problemId: number, attemptPosition: number, answer: string[]) => { 
        if (effectiveUserId != null) {
            try {
                sessionStorage.setItem(
                    draftKey(effectiveUserId, problemId, attemptPosition),
                    JSON.stringify(answer),
                );
            } catch {
                /* приватный режим — черновик просто не сохранится */
            }
        }
        setProblemsMap(prevMap => 
            produce(prevMap, draft => {
            draft[problemId][attemptPosition].content.userAnswer = answer;
        }));
    }

    return (
        <div className="flex h-full p-[40px] overflow-hidden">
            <div className="flex flex-col h-full min-w-0 flex-1">
                <ProblemNavigation
                    taskId={taskId}
                    variationOrder={variationOrder}
                    levelNum={levelNum}
                    attemptCounts={Object.fromEntries(
                        Object.entries(problemsMap).map(([id, attempts]) => [id, attempts.length])
                    )}
                    onReload={reloadProblems}
                />
                <div className="flex-1 min-h-0 flex flex-col" style={{ containerType: 'size' }}>
                    <div
                        onClick={collapsedPanel === 'top' ? () => setCollapsedPanel(null) : undefined}
                        title={collapsedPanel === 'top' ? 'Показать верхнюю панель' : undefined}
                        style={{ '--frame-max-h': `calc(${collapsedPanel === 'bottom' ? '100cqh - 62px' : '(100cqh - 28px) / 2'} - 52px)` } as React.CSSProperties}
                        className={`min-h-0 flex flex-col ${collapsedPanel === 'top' ? 'shrink-0 h-[30px] cursor-pointer' : collapsedPanel === 'bottom' ? 'flex-1 *:flex-1' : 'shrink-0 h-[calc(50%-14px)]'}`}
                    >
                        <ProblemContent taskId={taskId} currentAttemptData={(currentProblemData?.[attempt] || {}) as AttemptData} onReload={reloadProblems}/>
                    </div>
                    <PanelSplitter collapsed={collapsedPanel} onChange={setCollapsedPanel} />
                    <div
                        onClick={collapsedPanel === 'bottom' ? () => setCollapsedPanel(null) : undefined}
                        title={collapsedPanel === 'bottom' ? 'Показать нижнюю панель' : undefined}
                        style={{ '--frame-max-h': `calc(${collapsedPanel === 'top' ? '100cqh - 58px' : '(100cqh - 28px) / 2'} - 110px)` } as React.CSSProperties}
                        className={`min-h-0 ${collapsedPanel === 'bottom' ? 'shrink-0 h-[34px] cursor-pointer' : 'flex-1'}`}
                    >
                        {currentProblem && (
                            <SolutionPanel
                                taskId={taskId}
                                variationOrder={variationOrder}
                                levelNum={levelNum}
                                problemPosition={parseInt(problemPosition || '1')}
                                attempt={attempt + 1}
                                problemId={currentProblem.id}
                                currentAttemptData={(currentProblemData?.[attempt] || {}) as AttemptData}
                            />
                        )}
                    </div>
                </div>
            </div>
            <ProblemInformation taskId={taskId} variationOrder={variationOrder} levelNum={levelNum} problemPosition={parseInt(problemPosition || "1")} problemId={currentProblem?.id} attempt={attempt+1} attemptLabel={attemptLabels(currentProblemData ?? [])[attempt] ?? `${attempt + 1}`} currentLastAttempt={currentLastAttempt} totalAttempts={totalAttempts} currentAttemptData={(currentProblemData?.[attempt] || {}) as AttemptData} updateProblemsMap={updateProblemsMap} updateAnswer={updateAnswer} onReloadProblems={reloadProblems} />
        </div>
    )
}
