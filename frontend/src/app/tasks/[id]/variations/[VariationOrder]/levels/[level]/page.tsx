'use client'
import ProblemContent from "@/components/level-page/ProblemContent"
import ProblemInformation from "@/components/level-page/ProblemInformation"
import ProblemNavigation from "@/components/level-page/ProblemNavigation"
import { useProgressStore } from "@/lib/stores/useProgressStore"
import { produce } from "immer"
import { useSearchParams, useRouter } from 'next/navigation'
import { useEffect, Suspense, use, useState } from 'react'


export interface AttemptData {
    id: number, 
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
    const { progressData, completionData, initializeProgress } = useProgressStore();
    const { id, VariationOrder, level } = use(params);
    const [ problemsMap, setProblemsMap ] = useState<Record<number, AttemptData[]>>({});

    const searchParams = useSearchParams();
    const problemPosition = searchParams.get('problem');
    let attempt = parseInt(searchParams.get("attempt") || "1000");
    
    console.log("test:", completionData);
    useEffect(() => {
        if (!completionData) {
            initializeProgress(1);
            console.log("initializing progress because it's not initialized yet")
        }
    }, [completionData, initializeProgress]);

    useEffect(() => {
        if (!completionData || !problemPosition || Object.keys(problemsMap).length > 0) return

        const levelData = completionData.tasks?.[id]?.variations?.[variationOrder]?.levels?.[`lvl${level}`]
        if (!levelData) return

        const allProblems = [
            ...(levelData.problems || []),
            ...(levelData.controls || [])
        ];
        const problemIds = allProblems.map(p => p.id);
        if (problemIds.length === 0) return

        const fetchProblem = async () => {
            try {
                const response = await fetch(`http://localhost:8000/api/problems/batch`, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({ problem_ids: problemIds})
                });
                const data = await response.json();
                console.log("problems data loaded:", data)
                setProblemsMap(data.problems);

            } catch (error) {
                console.error("Failed to load problem:", error);
            }
        }
        fetchProblem();
    }, [completionData, id, VariationOrder, level])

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
    console.log("currentProblemData:", currentProblemData)
    const totalAttempts = problemsMap[currentProblem?.id]?.length || 0;
    const currentLastAttempt = Math.min(currentProblem?.progress || 0, totalAttempts);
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
                />
                <div className="h-full">
                    <div 
                        className="pb-[15px]"
                        style={{ minHeight: '50%' }}
                    >
                        <ProblemContent taskId={taskId} currentAttemptData={(currentProblemData?.[attempt] || {}) as AttemptData}/>
                    </div>
                    <div 
                        className="common-container bg-[var(--bg-light)] rounded-[10px] m-[px] p-[10px] overflow-auto p-[15px]"
                        style={{ minHeight: '50%'  }}
                    >
                        Fuck fuck fuck fuck
                    </div>
                </div>
            </div>
            <ProblemInformation taskId={taskId} variationOrder={variationOrder} levelNum={levelNum} problemPosition={parseInt(problemPosition || "1")} problemId={currentProblem?.id} attempt={attempt+1} currentLastAttempt={currentLastAttempt} currentAttemptData={(currentProblemData?.[attempt] || {}) as AttemptData} updateProblemsMap={updateProblemsMap} updateAnswer={updateAnswer} />
        </div>
    )
}
