'use client';
import { useProgressStore } from '@/lib/stores/useProgressStore'
import { useAuthStore } from '@/lib/stores/useAuthStore';
import { useViewedUserId } from '@/lib/stores/useViewStore';
import { setNodeHidden, createProblem, fetchLessons } from '@/lib/utils/api';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Eye, EyeOff, Plus } from 'lucide-react';
import Medal from '../Medal';
import Link from 'next/link';
import { getLevelMedal } from '@/app/tasks/[id]/variations/[VariationOrder]/levels/[level]/page';


export default function ProblemNavigation({
    taskId,
    variationOrder,
    levelNum,
    onReload,
}: {
    taskId: number,
    variationOrder: number,
    levelNum: number,
    onReload: () => void,
}) {
    const router = useRouter();
    const searchParams = useSearchParams();
    const currentProblemPosition = searchParams.get('problem');
    const { completionData, initializeProgress } = useProgressStore();
    const isTeacher = useAuthStore((s) => s.user?.role === 'teacher');
    const effectiveUserId = useViewedUserId();
    const [homeworkPositions, setHomeworkPositions] = useState<Set<number>>(new Set());

    useEffect(() => {
        let cancelled = false;
        if (effectiveUserId == null) { setHomeworkPositions(new Set()); return; }
        fetchLessons(effectiveUserId).then((lessons) => {
            if (cancelled) return;
            const current = lessons[lessons.length - 1];
            const previous = lessons.length >= 2 ? lessons[lessons.length - 2] : null;
            const collect = (lesson: typeof current | null) => (lesson?.tasks ?? [])
                .filter((t) => t.task === taskId && t.variation === variationOrder && t.level === levelNum)
                .map((t) => t.problem);
            setHomeworkPositions(new Set([...collect(current), ...collect(previous)]));
        });
        return () => { cancelled = true; };
    }, [effectiveUserId, taskId, variationOrder, levelNum]);

    const toggleProblemHidden = async (problemId: number, is_hidden: boolean) => {
        await setNodeHidden(problemId, !is_hidden);
        if (effectiveUserId != null) await initializeProgress(effectiveUserId);
    };

    const handleCreateProblem = async (nodeId: number, before: boolean) => {
        await createProblem(nodeId, before);
        if (effectiveUserId != null) await initializeProgress(effectiveUserId);
        onReload();
    };

    const AddProblemButton = ({ nodeId, before = false }: { nodeId: number; before?: boolean }) => (
        <button
            onClick={() => handleCreateProblem(nodeId, before)}
            title="Добавить задачу"
            className="absolute z-20 w-4 h-4 flex items-center justify-center rounded-full bg-white border border-gray-300 text-gray-500 hover:text-black hover:border-green-500"
            style={{
                top: '50%',
                left: before ? '0%' : '100%',
                transform: before
                    ? 'translate(calc(-4px - 50%), calc(-50% - 25px))'
                    : 'translate(calc(4px - 50%), calc(-50% - 25px))',
            }}
        >
            <Plus size={11} />
        </button>
    );

    const HiddenToggle = ({ id, is_hidden }: { id: number; is_hidden: boolean }) => (
        <button
            onClick={() => toggleProblemHidden(id, is_hidden)}
            title={is_hidden ? 'Показать студентам' : 'Скрыть от студентов'}
            className="absolute -bottom-1.5 -right-1.5 z-10 w-4 h-4 flex items-center justify-center rounded-full bg-white border border-gray-300 text-gray-600 hover:text-black"
        >
            {is_hidden ? <EyeOff size={10} /> : <Eye size={10} />}
        </button>
    );
    
    const taskKey = `${taskId}`;
    const variationKey = `${variationOrder}`;
    const levelKey = `lvl${levelNum}`;
    
    const levelData = completionData?.tasks?.[taskKey]?.variations?.[variationKey]?.levels?.[levelKey];

    const normalProblems = levelData?.problems || [];
    const controlProblems = levelData?.controls || [];
    const medalType = getLevelMedal(levelNum);
    const baseUrl = `/tasks/${taskId}/variations/${variationOrder}/levels/${levelNum}`;

    const CurrentProblemIndicator = () => (
        <svg width="17" height="16" viewBox="0 0 17 16" fill="none" xmlns="http://www.w3.org/2000/svg" className="absolute -top-3 left-1/2 -translate-x-1/2">
            <path d="M0.271053 2.99997C-0.498747 1.66663 0.463502 -3.7335e-05 2.0031 -3.72132e-05L14.9307 -3.71815e-05C16.4703 -3.71789e-05 17.4325 1.66663 16.6627 2.99996L10.1989 14.1956C9.42915 15.5289 7.50464 15.5289 6.73484 14.1956L0.271053 2.99997Z" fill="#FF0000"/>
        </svg>
    );

    return (
        <div className="h-[60px] flex items-center gap-4 mb-[15px]">
            <button
                onClick={() => router.push(`/tasks/${taskId}`)}
                className="interactable-element w-[60px] h-[60px] p-[10px] rounded-[50px] bg-[color:var(--bg-light)] flex-shrink-0"
            >
                <svg xmlns="http://www.w3.org/2000/svg" height="40px" viewBox="0 -960 960 960" width="40px" fill="#999">
                    <path d="M360-240 120-480l240-240 56 56-144 144h488v-160h80v240H272l144 144-56 56Z"/>
                </svg>
            </button>

            <div
                className="flex gap-[8px] p-[8px] rounded-lg border-2 h-[60px] flex items-center justify-center relative"
                style={{
                    backgroundColor: 'var(--bg-light)',
                    borderColor: 'var(--bg-dark)',
                }}
            >
                {normalProblems.map((problem, index) => {
                    const position = index + 1;
                    const solved = problem.solvedAttempt > 0;
                    const tryNumber = solved ? problem.solvedAttempt : problem.progress;
                    const isCurrentProblem = currentProblemPosition === position.toString();
                    const isHomework = homeworkPositions.has(position);

                    return (
                        <div key={problem.id} className="interactable-element rounded-[6px] relative" style={{ opacity: problem.is_hidden ? 0.5 : 1 }}>
                            {isCurrentProblem && <CurrentProblemIndicator />}
                            <Link
                                href={`${baseUrl}?problem=${position}`}
                                title={isHomework ? 'Входит в домашнее задание' : undefined}
                                className="w-[40px] h-[40px] flex items-center justify-center rounded-[6px] border-2 text-sm font-medium hover:scale-110 transition-transform"
                                style={{
                                    backgroundColor: solved ? 'var(--success-light)' : 'var(--bg-light)',
                                    borderColor: solved ? 'var(--success-dark)' : 'var(--bg-dark)',
                                    color: solved ? 'var(--success-dark)' : 'var(--text)',
                                }}
                            >
                                {tryNumber}
                            </Link>
                            {isHomework && <span className="absolute -bottom-1.5 left-1 right-1 h-[3px] rounded-full bg-red-500" />}
                            {isTeacher && <HiddenToggle id={problem.id} is_hidden={!!problem.is_hidden} />}
                            {isTeacher && index === 0 && <AddProblemButton nodeId={problem.id} before />}
                            {isTeacher && <AddProblemButton nodeId={problem.id} />}
                        </div>
                    );
                })}
            </div>

            <div
                className="flex gap-1 items-center p-[8px] rounded-lg border-2 h-[60px] flex items-center justify-center relative"
                style={{
                    backgroundColor: `var(--${medalType}-light)`,
                    borderColor: `var(--${medalType}-dark)`,
                }}
            >
                {controlProblems.map((problem, index) => {
                    const globalPosition = normalProblems.length + index + 1;
                    const solved = problem.solvedAttempt > 0;
                    const tryNumber = solved ? problem.solvedAttempt : problem.progress;
                    const isCurrentProblem = currentProblemPosition === globalPosition.toString();
                    
                    return (
                        <div key={problem.id} className="interactable-element rounded-[6px] relative" style={{ opacity: problem.is_hidden ? 0.5 : 1 }}>
                            {isCurrentProblem && <CurrentProblemIndicator />}
                            <Link
                                href={`${baseUrl}?problem=${globalPosition}`}
                                className="w-[40px] h-[40px] flex items-center justify-center rounded-[6px] border-2 text-sm font-medium hover:scale-110 transition-transform"
                                style={{
                                    backgroundColor: solved ? 'var(--success-light)' : `var(--${medalType}-light)`,
                                    borderColor: solved ? 'var(--success-dark)' : 'var(--bg-super-dark)',
                                    color: solved ? 'var(--success-dark)' : 'var(--text)',
                                }}
                            >
                                {tryNumber}
                            </Link>
                            {isTeacher && <HiddenToggle id={problem.id} is_hidden={!!problem.is_hidden} />}
                            {isTeacher && index === 0 && <AddProblemButton nodeId={problem.id} before />}
                            {isTeacher && <AddProblemButton nodeId={problem.id} />}
                        </div>
                    );
                })}

                <div className="ml-2">
                    <Medal level={levelNum} size={40} />
                </div>
            </div>
        </div>
    );
}