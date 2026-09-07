'use client'
import ProblemContent from "@/components/level-page/ProblemContent"
import ProblemInformation from "@/components/level-page/ProblemInformation"
import ProblemNavigation from "@/components/level-page/ProblemNavigation"
import SolutionPanel from "@/components/level-page/SolutionPanel"
import { useProgressStore } from "@/lib/stores/useProgressStore"
import { useAuthStore } from "@/lib/stores/useAuthStore"
import { useViewedUserId } from "@/lib/stores/useViewStore"
import { updateLastLocation } from "@/lib/utils/api"
import { produce } from "immer"
import { useSearchParams, useRouter } from 'next/navigation'
import { useEffect, Suspense, use, useState, useRef } from 'react'

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8000';

export interface AttemptData {
    id: number,
    is_hidden?: boolean,
    content: {
        text: string,
        correctSolutions: CorrectSolutionsContent,
        correctAnswer: string[],
        userSolutions: {
            analytical: string[],
            spreadsheet: string[],
            code: string,
        },
        userAnswer: string[],
        submissionTime: string,
    }
}

interface CorrectSolutionsContent {
    [typeName: string]: {
        len: number,
        content: any[],
    }
}


export function getLevelMedal(levelNum: number): string {
  if (levelNum === 1) return 'bronze';
  if (levelNum === 2) return 'silver';
  return 'gold';
}

export default function ProblemPage({ 
    params 
}: { 
    params: Promise<{ id: string, VariationOrder: string, level: string }>
}) {
    const { completionData } = useProgressStore();
    const setLastLocation = useAuthStore((s) => s.setLastLocation);
    const isTeacher = useAuthStore((s) => s.user?.role === 'teacher');
    const effectiveUserId = useViewedUserId();
    const { id, VariationOrder, level } = use(params);
    const [ problemsMap, setProblemsMap ] = useState<Record<number, AttemptData[]>>({});
    const [ reloadKey, setReloadKey ] = useState(0);
    const fetchedKeyRef = useRef<string | null>(null);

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
        if (!completionData || !problemPosition || effectiveUserId == null) return

        const levelData = completionData.tasks?.[id]?.variations?.[variationOrder]?.levels?.[`lvl${level}`]
        if (!levelData) return

        const allProblems = [
            ...(levelData.problems || []),
            ...(levelData.controls || [])
        ];
        const problemIds = allProblems.map(p => p.id);
        if (problemIds.length === 0) return

        const key = `${effectiveUserId}:${id}:${VariationOrder}:${level}`;
        if (fetchedKeyRef.current === key) return
        fetchedKeyRef.current = key;

        const fetchProblem = async () => {
            try {
                const response = await fetch(`${API_BASE_URL}/api/problems/batch`, {
                    method: "POST",
                    credentials: "include",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({ problem_ids: problemIds, user_id: effectiveUserId })
                });
                const data = await response.json();
                setProblemsMap(data.problems);

            } catch (error) {
                console.error("Failed to load problem:", error);
                fetchedKeyRef.current = null;
            }
        }
        fetchProblem();
    }, [completionData, id, VariationOrder, level, problemPosition, effectiveUserId, reloadKey])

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
        setProblemsMap(prevMap => 
            produce(prevMap, draft => {
            draft[problemId][attemptPosition].content.userAnswer = answer;
        }));
    }

    return (
        <div className="flex h-full p-[40px]">
            <div className="flex flex-col h-full flex-1">
                <ProblemNavigation
                    taskId={taskId}
                    variationOrder={variationOrder}
                    levelNum={levelNum}
                    onReload={reloadProblems}
                />
                <div className="h-full flex flex-col">
                    <div className="flex-1 min-h-0 pb-[15px] overflow-auto">
                        <ProblemContent taskId={taskId} currentAttemptData={(currentProblemData?.[attempt] || {}) as AttemptData} onReload={reloadProblems}/>
                    </div>
                    <div className="flex-1 min-h-0">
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
            <ProblemInformation taskId={taskId} variationOrder={variationOrder} levelNum={levelNum} problemPosition={parseInt(problemPosition || "1")} problemId={currentProblem?.id} attempt={attempt+1} currentLastAttempt={currentLastAttempt} currentAttemptData={(currentProblemData?.[attempt] || {}) as AttemptData} updateProblemsMap={updateProblemsMap} updateAnswer={updateAnswer} onReloadProblems={reloadProblems} />
        </div>
    )
}
