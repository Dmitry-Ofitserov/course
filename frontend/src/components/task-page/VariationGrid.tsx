'use client';
import { useProgressStore } from '@/lib/stores/useProgressStore';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import { useViewedUserId } from '@/lib/stores/useViewStore';
import { setNodeHidden, createVariation, deleteVariation } from '@/lib/utils/api';
import Medal from '@/components/Medal';
import { Eye, EyeOff, Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';

type LevelItem = { id: number; solvedAttempt: number };

function getLevelItems(level: any): LevelItem[] {
    return [...(level?.problems || []), ...(level?.controls || [])];
}

function getFirstUnsolvedPosition(level: any): number {
    const items = getLevelItems(level);
    if (items.length === 0) return 1;
    const index = items.findIndex(item => !(item.solvedAttempt > 0));
    return index === -1 ? items.length : index + 1;
}

function getFirstUnsolvedTopicPosition(topic: any, level: any): number {
    const items = getLevelItems(level);
    const topicIds = new Set<number>(topic?.problems || []);
    let firstUnsolved: number | null = null;
    let lastPosition = 1;
    items.forEach((item, index) => {
        if (!topicIds.has(item.id)) return;
        lastPosition = index + 1;
        if (firstUnsolved === null && !(item.solvedAttempt > 0)) {
            firstUnsolved = index + 1;
        }
    });
    return firstUnsolved ?? lastPosition;
}

export default function VariationGrid({ 
    taskId, 
    taskType,
}: {
    taskId: number, 
    taskType: string
}) {
    const { completionData, progressData, initializeProgress } = useProgressStore();
    const isTeacher = useAuthStore((s) => s.user?.role === 'teacher');
    const effectiveUserId = useViewedUserId();
    const variations = completionData?.tasks?.[taskId]?.variations || {};
    const variationKeys = Object.keys(variations).sort();

    const toggleVariationHidden = async (variationId: number | undefined, is_hidden: boolean) => {
        if (variationId == null) return;
        await setNodeHidden(variationId, !is_hidden);
        if (effectiveUserId != null) await initializeProgress(effectiveUserId);
    };

    const handleCreateVariation = async () => {
        await createVariation(taskId);
        if (effectiveUserId != null) await initializeProgress(effectiveUserId);
    };

    const handleDeleteVariation = async (variationId: number | undefined) => {
        if (variationId == null) return;
        if (!window.confirm('Удалить вариацию вместе со всеми заданиями? Действие необратимо.')) return;
        await deleteVariation(variationId);
        if (effectiveUserId != null) await initializeProgress(effectiveUserId);
    };
    
    if (variationKeys.length === 0 && !isTeacher) {
        return (
            <div className="text-center py-8 text-gray-500">
                Loading variations...
            </div>
        );
    }

    return (
        <div className="flex justify-center items-stretch gap-[40px] px-4">
            {variationKeys.length > 0 && (
            <div
                className={`type-${taskType} grid`}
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
                                gridRow: 1,
                                opacity: variation?.is_hidden ? 0.5 : 1,
                            }}
                        >
                            <div className="flex items-center px-[10px] gap-2">
                                {isTeacher && (
                                    <button
                                        onClick={() => toggleVariationHidden(variation?.id, !!variation?.is_hidden)}
                                        title={variation?.is_hidden ? 'Показать студентам' : 'Скрыть от студентов'}
                                        className="shrink-0 text-white/80 hover:text-white"
                                    >
                                        {variation?.is_hidden ? <EyeOff size={18} /> : <Eye size={18} />}
                                    </button>
                                )}
                                {isTeacher && (
                                    <button
                                        onClick={() => handleDeleteVariation(variation?.id)}
                                        title="Удалить вариацию"
                                        className="shrink-0 text-white/80 hover:text-white"
                                    >
                                        <Trash2 size={18} />
                                    </button>
                                )}
                                <h2 className="w-full">
                                    {variation?.title || `Variation ${variationKey.slice(1)}`}
                                </h2>
                                <div className="text-[var(--success-light)]">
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
                            const firstUnsolvedPosition = getFirstUnsolvedPosition(level);
                            const variationOrder = variationKey;

                            const levelItems = [
                                ...(level?.problems || []),
                                ...(level?.controls || []),
                            ];
                            const solvedCount = levelItems.filter(p => p.solvedAttempt > 0).length;
                            const totalCount = levelItems.length;

                            return (
                                <div
                                    key={levelKey}
                                    className={`common-container mx-[20px] p-[20px] rounded-[25px] flex gap-3 ${levelNum === 3 ? 'mb-[20px]' : ''}`}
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
                                    <div className="flex flex-col gap-2 flex-1 min-w-0">
                                        {level?.topics && Object.values(level.topics).map((topic, i) => {
                                            const isTopicSolved = topic.completion >= 1;
                                            const firstUnsolvedTopicPosition = getFirstUnsolvedTopicPosition(topic, level);
                                            return (
                                                <Link
                                                    key={i}
                                                    className="interactable-element h-[30px] px-2 flex items-center rounded-[10px] cursor-pointer"
                                                    style={{
                                                        backgroundColor: isTopicSolved || isLevelSolved
                                                            ? 'var(--success)'
                                                            : 'var(--bg-dark)',
                                                    }}
                                                    href={`/tasks/${taskId}/variations/${variationOrder}/levels/${levelNum}?problem=${firstUnsolvedTopicPosition}`}
                                                    aria-label={`task ${taskId} variation ${variationOrder} level ${levelNum} problem ${firstUnsolvedTopicPosition}`}
                                                >
                                                    {topic.title}
                                                </Link>
                                            );
                                        })}
                                    </div>
                                    <Link
                                        className="interactable-element flex flex-col items-center justify-between shrink-0 self-center h-[68px] px-3 py-1 rounded-[15px] cursor-pointer"
                                        style={{
                                            backgroundColor: isLevelSolved
                                                ? 'var(--success)'
                                                : 'var(--bg-dark)',
                                        }}
                                        href={`/tasks/${taskId}/variations/${variationOrder}/levels/${levelNum}?problem=${firstUnsolvedPosition}`}
                                        aria-label={`task ${taskId} variation ${variationOrder} level ${levelNum} problem ${firstUnsolvedPosition}`}
                                    >
                                        <Medal level={levelNum} size={36} />
                                        <span className="font-bold text-[15px] text-gray-700">
                                            {solvedCount}/{totalCount}
                                        </span>
                                    </Link>
                                </div>
                            );
                        })}
                    </div>
                );
            })}
            </div>
            )}
            {isTeacher && (
                <button
                    onClick={handleCreateVariation}
                    title="Добавить вариацию"
                    className="self-stretch min-h-[300px] w-[90px] flex flex-col items-center justify-center gap-2 rounded-[25px] border-2 border-dashed border-gray-300 text-gray-400 hover:border-green-400 hover:text-green-500 transition-colors"
                >
                    <Plus size={32} />
                    <span className="text-sm font-medium">Вариация</span>
                </button>
            )}
        </div>
    );
}