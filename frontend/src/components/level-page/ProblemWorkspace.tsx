'use client'
import ProblemContent from "@/components/level-page/ProblemContent"
import ProblemNavigation from "@/components/level-page/ProblemNavigation"
import SolutionPanel from "@/components/level-page/SolutionPanel"
import ProblemTopics from "@/components/level-page/ProblemTopics"
import AnswerPanel from "@/components/level-page/AnswerPanel"
import AttemptBar, { problemLabelOf } from "@/components/level-page/AttemptBar"
import Grip from "@/components/level-page/Grip"
import type { CollapsedPanel } from "@/components/level-page/PanelSplitter"
import { hydrateSolveLayout, useSolveLayout } from "@/lib/stores/useSolveLayout"
import { problemClosed } from "@/lib/utils/topics"
import { useProgressStore } from "@/lib/stores/useProgressStore"
import { useAuthStore } from "@/lib/stores/useAuthStore"
import { useViewedUserId } from "@/lib/stores/useViewStore"
import { useSyncStore } from "@/lib/stores/useSyncStore"
import { apiFetch } from "@/lib/utils/api"
import { useContentKey } from "@/lib/stores/useStagingStore"
import { AttemptData, attemptLabels } from "@/lib/utils/level"
import { taskIdOf, taskNumberOf } from "@/lib/utils/tasks"
import { produce } from "immer"
import { useEffect, useState, useRef } from 'react'
import { useProblemPlace } from "./problemLocation"
import LessonPlayer from "./LessonPlayer"
import { useTaskLessons } from "@/lib/stores/useInteractiveLessons"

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
                // Черновик живёт, пока попытка не закрыта: после неверного ответа в режиме повтора тоже.
                if (!data?.content || (data.content.submissionTime && (data.content.correctAnswer?.length ?? 0) > 0)) return;
                const stored = readDraft(userId, Number(id), index);
                if (stored) data.content.userAnswer = stored;
            });
        });
    });
}

export default function ProblemWorkspace({
    initialProblemsMap = {},
    initialUserId = null,
    reloadSignal = 0,
}: {
    initialProblemsMap?: Record<number, AttemptData[]>,
    initialUserId?: number | null,
    reloadSignal?: number,
}) {
    const place = useProblemPlace();
    const { task: taskId, variation: variationOrder, level: levelNum, problem: problemPosition } = place.loc;
    const { completionData } = useProgressStore();
    const isTeacher = useAuthStore((s) => s.user?.role === 'teacher');
    const effectiveUserId = useViewedUserId();
    const contentKey = useContentKey();
    const solutionPulse = useSyncStore((s) => s.solution);
    const [ problemsMap, setProblemsMap ] = useState<Record<number, AttemptData[]>>(initialProblemsMap);

    useEffect(() => {
        setProblemsMap((prev) => applyDrafts(prev, initialUserId));
    }, [initialUserId]);
    const [ reloadKey, setReloadKey ] = useState(0);
    const [ ownCollapsed, setOwnCollapsed ] = useState<CollapsedPanel>(null);
    const collapsedPanel = place.setCollapsed ? (place.collapsed ?? null) : ownCollapsed;
    const setCollapsedPanel = place.setCollapsed ?? setOwnCollapsed;
    const split = useSolveLayout((s) => s.split);
    const setLayout = useSolveLayout((s) => s.set);
    const columnsRef = useRef<HTMLDivElement>(null);
    const splitDrag = useRef<{ start: number; width: number } | null>(null);
    useEffect(() => { hydrateSolveLayout(); }, []);
    const fetchedKeyRef = useRef<string | null>(
        initialUserId != null ? `${initialUserId}:${taskId}:${variationOrder}:${levelNum}` : null
    );

    useEffect(() => {
        if (effectiveUserId == null) return

        const key = `${effectiveUserId}:${taskId}:${variationOrder}:${levelNum}:${contentKey}:${solutionPulse}:${reloadSignal}`;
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
                        task: taskNumberOf(taskIdOf(taskId)),
                        variation: variationOrder,
                        level: levelNum,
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
    }, [taskId, variationOrder, levelNum, effectiveUserId, reloadKey, contentKey, solutionPulse, reloadSignal])

    const levelData = completionData?.tasks?.[taskId]?.variations?.[variationOrder]?.levels?.[`lvl${levelNum}`]
    const allProblems = levelData ? [
        ...(levelData.problems || []),
        ...(levelData.controls || [])
    ] : []
    const currentProblem = allProblems[problemPosition - 1]
    const currentProblemData = currentProblem ? problemsMap[currentProblem.id] : null

    const reloadProblems = () => {
        fetchedKeyRef.current = null;
        setReloadKey(k => k + 1);
    };

    // На доске учитель и ученик видят одну и ту же попытку: дальше рубежа ученика не пройти никому.
    const totalAttempts = problemsMap[currentProblem?.id]?.length || 0;
    const studentLast = Math.min(Math.max(1, currentProblem?.progress || 0), totalAttempts);
    const currentLastAttempt = isTeacher && !place.embedded ? totalAttempts : studentLast;
    const attempt = Math.min(place.loc.attempt ?? 1000, currentLastAttempt, totalAttempts) - 1;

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

    const attemptData = (currentProblemData?.[attempt] || {}) as AttemptData;
    const hidden = place.secret;

    const folded = collapsedPanel === 'bottom';
    const variations = completionData?.tasks?.[taskId]?.variations;
    const lessons = useTaskLessons(taskId);
    const openLesson = place.loc.lesson && !place.embedded ? lessons.find((lesson) => lesson.key === place.loc.lesson) : undefined;
    // После урока — к задаче, перед которой он стоит (или к первой контрольной, если он в конце уровня).
    const afterLesson = () => {
        if (!openLesson) return;
        const level = completionData?.tasks?.[taskId]?.variations?.[variationOrder]?.levels?.[`lvl${openLesson.level}`];
        const normal = level?.problems ?? [];
        const index = normal.findIndex((problem) => problem.id === openLesson.beforeId);
        place.go({ level: openLesson.level, problem: index >= 0 ? index + 1 : normal.length + 1 });
    };

    return (
        <div className={`flex flex-col h-full ${place.embedded ? 'p-[12px]' : 'px-[24px] pt-[6px] pb-[16px]'} overflow-hidden`}>
            {!hidden && (
                <ProblemNavigation
                    taskId={taskId}
                    variationOrder={variationOrder}
                    levelNum={levelNum}
                    attemptCounts={Object.fromEntries(
                        Object.entries(problemsMap).map(([id, attempts]) => [id, attempts.length])
                    )}
                    onReload={reloadProblems}
                />
            )}
            {openLesson ? (
                <LessonPlayer taskId={taskId} lesson={openLesson} onAfter={afterLesson} />
            ) : (
            <div ref={columnsRef} className="flex-1 min-h-0 flex" style={{ containerType: 'size' }}>
                <div
                    data-e2e="problem-column"
                    className="min-w-0 min-h-0 flex flex-col"
                    style={{ width: `${split * 100}%`, '--frame-max-h': 'calc(100cqh - 60px)' } as React.CSSProperties}
                >
                    <div className="flex-1 min-h-0 flex flex-col">
                        <ProblemContent
                            taskId={taskId}
                            currentAttemptData={attemptData}
                            onReload={reloadProblems}
                            secret={hidden}
                            headerExtra={!hidden && currentProblem ? (
                                <AttemptBar
                                    taskId={taskId}
                                    variationOrder={variationOrder}
                                    levelNum={levelNum}
                                    problemPosition={problemPosition}
                                    problemId={currentProblem.id}
                                    attempt={attempt + 1}
                                    attemptLabel={attemptLabels(currentProblemData ?? [])[attempt] ?? `${attempt + 1}`}
                                    currentLastAttempt={currentLastAttempt}
                                    totalAttempts={totalAttempts}
                                    currentAttemptData={attemptData}
                                    onReloadProblems={reloadProblems}
                                />
                            ) : null}
                        />
                    </div>
                    {!hidden && currentProblem && (
                        <ProblemTopics
                            taskId={taskId}
                            variationOrder={variationOrder}
                            problemId={currentProblem.id}
                            problemLabel={problemLabelOf(variations, taskId, variationOrder, levelNum, problemPosition)}
                            closed={problemClosed(currentProblem)}
                            isTeacher={isTeacher}
                        />
                    )}
                </div>
                <Grip
                    axis="x"
                    title="Потяните, чтобы изменить ширину. Двойной щелчок сбрасывает"
                    onStart={() => {
                        const width = columnsRef.current?.getBoundingClientRect().width ?? 0;
                        splitDrag.current = { start: split, width };
                    }}
                    onDrag={(delta) => {
                        const d = splitDrag.current;
                        if (!d || d.width <= 0) return;
                        setLayout({ split: Math.max(0.28, Math.min(0.72, d.start + delta / d.width)) });
                    }}
                    onReset={() => setLayout({ split: 0.5 })}
                />
                <div
                    data-e2e="solution-column"
                    className="flex-1 min-w-0 min-h-0 flex flex-col"
                    style={{ '--frame-max-h': 'calc(100cqh - 120px)' } as React.CSSProperties}
                >
                    <div className={`solve-card overflow-hidden flex flex-col ${folded ? '' : 'flex-1 min-h-0'}`}>
                        {currentProblem && (
                            <>
                                <SolutionPanel
                                    taskId={taskId}
                                    variationOrder={variationOrder}
                                    levelNum={levelNum}
                                    problemPosition={problemPosition}
                                    attempt={attempt + 1}
                                    problemId={currentProblem.id}
                                    currentAttemptData={attemptData}
                                    folded={folded}
                                    onFold={(value) => setCollapsedPanel(value ? 'bottom' : null)}
                                />
                                <AnswerPanel
                                    taskId={taskId}
                                    variationOrder={variationOrder}
                                    levelNum={levelNum}
                                    problemPosition={problemPosition}
                                    problemId={currentProblem.id}
                                    attempt={attempt + 1}
                                    totalAttempts={totalAttempts}
                                    currentAttemptData={attemptData}
                                    updateProblemsMap={updateProblemsMap}
                                    updateAnswer={updateAnswer}
                                    onReloadProblems={reloadProblems}
                                />
                            </>
                        )}
                    </div>
                </div>
            </div>
            )}
        </div>
    )
}
