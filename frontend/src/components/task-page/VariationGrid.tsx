'use client';
import { useProgressStore } from '@/lib/stores/useProgressStore';
import Link from 'next/link';

function getFirstUnsolvedProblemId(level: any): number {
    if (!level?.problems) return 1;     
    const problems = Object.entries(level.problems) as Array<[string, number]>;  
    const sortedProblems = problems.sort(([a], [b]) => parseInt(a) - parseInt(b));  
    const firstUnsolved = sortedProblems.find(([_, score]) => score % 1 === 0);
    if (firstUnsolved) {
        return parseInt(firstUnsolved[0]);     
    } 
    const lastProblem = sortedProblems[sortedProblems.length - 1];
    return lastProblem ? parseInt(lastProblem[0]) : 1;
}

function getFirstUnsolvedTopicProblemId(topic: any, levelProblems: any): number {
    if (!topic?.problems || !levelProblems) return 1;
    
    const topicProblems = topic.problems;     
    const solvedProblems = levelProblems;     
    if (topicProblems.length === 0) return 1;
    const sortedProblems = [...topicProblems].sort((a, b) => a - b);
    
    const firstUnsolved = sortedProblems.find(problemId => {
        const score = solvedProblems[problemId];
        return typeof score === 'number' && score % 1 === 0;     
    });
    
    if (firstUnsolved) {
        return firstUnsolved;
    }
        
    return sortedProblems[sortedProblems.length - 1];
}

export default function VariationGrid({ 
    taskId, 
    taskType,
}: {
    taskId: number, 
    taskType: string
}) {
    const { completionData, progressData } = useProgressStore();
    const variations = completionData?.tasks?.[taskId]?.variations || {};
    console.log("variations:")
    const variationKeys = Object.keys(variations).sort();
    
    if (variationKeys.length === 0) {
        return (
            <div className="text-center py-8 text-gray-500">
                Loading variations...
            </div>
        );
    }

    return (
        <div 
            className={`type-${"code"} grid justify-center`}
            style={{
                gridTemplateColumns: `repeat(${variationKeys.length}, 450px)`,     
                columnGap: '40px',
                rowGap: '15px',
            }}
        >
            {variationKeys.map((variationKey, colIndex) => {
                const variation = variations[variationKey];
                const levels = variation?.levels || {};
                const currentLevel = parseInt(variation?.curlvl || "-1");
                
                return (
                    <div key={variationKey} className="contents">
                        <div 
                            className={`common-container bg-[var(--type-color)] rounded-[25px] overflow-hidden`}
                            style={{
                                gridColumn: colIndex + 1,
                                gridRow: '1 / 5'
                            }}
                        />
                        
                        <div
                            className="bg-[var(--type-color-dark)] font-bold text-lg text-center text-white rounded-t-[25px] py-2 mb-[5px]"
                            style={{
                                gridColumn: colIndex + 1,
                                gridRow: 1
                            }}
                        >
                            <div className="flex px-[10px]">
                                <h2 className="w-full">
                                    {variation?.title || `Variation ${variationKey.slice(1)}`}
                                </h2>
                                <div className="text-green-500">
                                    {`${((progressData?.tasksProgress[taskId].variationsProgress[variationKey] || 0) * 100).toFixed(1)}%`}
                                </div>
                            </div>
                            <div className="flex justify-center">
                                <div className="w-[90%] h-[8px] bg-gray-300 rounded">
                                    <div 
                                        className="h-full bg-[var(--success-dark)] rounded" 
                                        style={{ width: `${(progressData?.tasksProgress[taskId].variationsProgress[variationKey] || 0) * 100}%` }} 
                                    />
                                </div>
                            </div>
                            
                        </div>

                        
                        {[1, 2, 3].map((levelNum) => {
                            const levelKey = `lvl${levelNum}`;
                            const level = levels[levelKey];
                            const isLevelSolved = currentLevel >= levelNum;
                            const firstUnsolvedProblemId = getFirstUnsolvedProblemId(level);
                            const variationOrder = variationKey; 

                            return (
                                <div
                                    key={levelKey}
                                    className={`common-container mx-[20px] p-[20px] rounded-[25px] flex flex-col ${levelNum === 3 ? 'mb-[20px]' : ''}`}
                                    style={{
                                        gridColumn: colIndex + 1,
                                        gridRow: levelNum + 1,
                                        backgroundColor: isLevelSolved
                                            ? 'var(--success-light)' 
                                            : 'var(--bg-light)',
                                        border: `2px solid ${isLevelSolved
                                            ? 'var(--success-dark)' 
                                            : 'var(--bg-dark)'}`
                                    }}
                                >
                                    <div className="flex flex-col gap-2">
                                        {level?.topics && Object.values(level.topics).map((topic, i) => {
                                            const isTopicSolved = topic.completion >= 1;
                                            const firstUnsolvedTopicProblemId = getFirstUnsolvedTopicProblemId(topic, level.problems);
                                             console.log("topic:", topic)
                                            return (
                                                <Link
                                                    key={i} 
                                                    className="interactable-element h-[30px] px-2 flex items-center rounded-[10px] cursor-pointer"
                                                    style={{
                                                        backgroundColor: isTopicSolved || isLevelSolved
                                                            ? 'var(--success)' 
                                                            : 'var(--bg-dark)',
                                                    }}
                                                    href={`/tasks/${taskId}/variations/${variationOrder}/levels/${levelNum}?problem=${firstUnsolvedTopicProblemId}`}
                                                    aria-label={`task ${taskId} variation ${variationOrder} level ${levelNum} problem ${firstUnsolvedTopicProblemId}`}
                                                >
                                                    {topic.title}
                                                </Link>
                                            );
                                        })}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                );
            })}
        </div>
    );
}