'use client';
import { useProgressStore } from '@/lib/stores/useProgressStore'
import { useAuthStore } from '@/lib/stores/useAuthStore';
import { useViewedUserId } from '@/lib/stores/useViewStore';
import { setNodeHidden, createProblem, moveProblem, deleteProblem } from '@/lib/utils/api';
import { useHomeworkStore, useHomeworkFlags } from '@/lib/stores/useHomeworkStore';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, Plus, BookmarkPlus, BookmarkX, ChevronLeft, ChevronRight, Trash2, X } from 'lucide-react';
import Medal from '../Medal';
import { getLevelMedal } from '@/lib/utils/level';
import { confirmLeave } from '@/lib/utils/leaveGuard';
import { ProblemLink, useProblemPlace } from './problemLocation';
import SpawnButton from '@/components/board/SpawnButton';


const STRIP_MARGIN = 24;

export default function ProblemNavigation({
    taskId,
    variationOrder,
    levelNum,
    attemptCounts,
    onReload,
}: {
    taskId: number,
    variationOrder: number,
    levelNum: number,
    attemptCounts?: Record<string, number>,
    onReload: () => void,
}) {
    const router = useRouter();
    const stripRef = useRef<HTMLDivElement>(null);
    const place = useProblemPlace();
    const currentProblemPosition = String(place.loc.problem);
    const [pickerOpen, setPickerOpen] = useState(false);
    const placeKey = `${place.loc.task}:${place.loc.variation}:${place.loc.level}`;
    useEffect(() => { setPickerOpen(false); }, [placeKey]);
    const { completionData, initializeProgress } = useProgressStore();
    const isTeacher = useAuthStore((s) => s.user?.role === 'teacher');
    const effectiveUserId = useViewedUserId();
    const { find } = useHomeworkFlags(effectiveUserId);
    const toggleHomework = useHomeworkStore((s) => s.toggle);
    const loadHomework = useHomeworkStore((s) => s.load);
    const [pending, setPending] = useState<number | null>(null);

    useEffect(() => {
        if (!place.embedded) router.prefetch(`/tasks/${taskId}`);
    }, [router, taskId, place.embedded]);

    const homeworkOf = (position: number) =>
        find({ task: taskId, variation: variationOrder, level: levelNum, problem: position });

    const handleToggleHomework = async (position: number) => {
        if (effectiveUserId == null) return;
        setPending(position);
        try {
            await toggleHomework(effectiveUserId, {
                task: taskId, variation: variationOrder, level: levelNum, problem: position,
            });
        } finally {
            setPending(null);
        }
    };

    const shownTry = (problem: { id: number }, value: number) => {
        const total = attemptCounts?.[problem.id];
        return total ? Math.min(value, total) : value;
    };

    const canAssign = (problem: { id: number; progress: number }) => {
        const total = attemptCounts?.[problem.id];
        return total == null || problem.progress <= total;
    };

    const HomeworkToggle = ({ position, assignable }: { position: number; assignable: boolean }) => {
        const item = homeworkOf(position);
        if (!item && !assignable) return null;
        const assigned = !!item && !item.carried;
        return (
            <button
                onClick={() => handleToggleHomework(position)}
                disabled={pending === position || (!!item && item.carried)}
                title={item
                    ? (item.carried ? 'Задано в прошлом уроке' : 'Убрать из домашнего задания')
                    : 'Добавить в домашнее задание'}
                className={`absolute -top-2 left-1/2 -translate-x-1/2 z-20 w-5 h-5 flex items-center justify-center rounded-full border bg-white shadow-sm disabled:opacity-60 ${
                    assigned ? 'border-red-400 text-red-500 hover:text-red-600' : 'border-gray-300 text-gray-500 hover:border-green-500 hover:text-green-600'
                }`}
            >
                {assigned ? <BookmarkX size={12} /> : <BookmarkPlus size={12} />}
            </button>
        );
    };

    const HomeworkMark = ({ position }: { position: number }) => {
        const item = homeworkOf(position);
        if (!item) return null;
        return (
            <span
                title={item.solved ? 'Домашнее задание выполнено' : item.closed ? 'Решена на уроке, а не дома' : item.next ? 'Задана к следующему уроку' : 'Входит в домашнее задание'}
                className={`absolute -bottom-1.5 left-1 right-1 h-[3px] rounded-full ${item.solved ? 'bg-green-500' : item.closed ? 'bg-gray-400' : 'bg-red-500'}`}
            />
        );
    };

    const toggleProblemHidden = async (problemId: number, is_hidden: boolean) => {
        await setNodeHidden(problemId, !is_hidden);
        if (effectiveUserId != null) await initializeProgress(effectiveUserId);
        place.changed();
    };

    const handleCreateProblem = async (nodeId: number, before: boolean) => {
        await createProblem(nodeId, before);
        if (effectiveUserId != null) await initializeProgress(effectiveUserId);
        onReload();
        place.changed();
    };

    const refreshAfterEdit = async () => {
        if (effectiveUserId != null) {
            await initializeProgress(effectiveUserId);
            await loadHomework(effectiveUserId);
        }
        onReload();
        place.changed();
    };

    const handleMoveProblem = async (problemId: number, direction: 'up' | 'down') => {
        let result = await moveProblem(problemId, direction);
        if (!result.ok && result.needsConfirm) {
            if (!window.confirm(result.error)) return;
            result = await moveProblem(problemId, direction, true);
        }
        if (!result.ok) {
            window.alert(result.error);
            return;
        }
        await refreshAfterEdit();
        place.go({ level: result.data.level, problem: result.data.problem }, true);
    };

    const handleDeleteProblem = async (problemId: number, position: number) => {
        if (!confirmLeave()) return;
        if (!window.confirm('Удалить задачу со всеми попытками и ответами учеников? Действие необратимо.')) return;
        const result = await deleteProblem(problemId);
        if (!result.ok) {
            window.alert(result.error);
            return;
        }
        await refreshAfterEdit();
        place.go({ problem: Math.max(1, position - 1) }, true);
    };

    const editButtonClass = 'absolute z-20 w-4 h-4 flex items-center justify-center rounded-full bg-white border border-gray-300 text-gray-600';

    const EditControls = ({ id, position }: { id: number; position: number }) => (
        <>
            <button
                onClick={() => handleMoveProblem(id, 'up')}
                title="Переместить левее"
                className={`${editButtonClass} top-1/2 -left-2.5 -translate-y-1/2 hover:text-black`}
            >
                <ChevronLeft size={11} />
            </button>
            <button
                onClick={() => handleMoveProblem(id, 'down')}
                title="Переместить правее"
                className={`${editButtonClass} top-1/2 -right-2.5 -translate-y-1/2 hover:text-black`}
            >
                <ChevronRight size={11} />
            </button>
            <button
                onClick={() => handleDeleteProblem(id, position)}
                title="Удалить задачу"
                className={`${editButtonClass} -bottom-1.5 -left-1.5 hover:text-red-600 hover:border-red-400`}
            >
                <Trash2 size={10} />
            </button>
        </>
    );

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

    useEffect(() => {
        const strip = stripRef.current;
        const current = strip?.querySelector<HTMLElement>('[data-current-problem]');
        if (!strip || !current) return;
        const box = strip.getBoundingClientRect();
        const item = current.getBoundingClientRect();
        if (item.left - STRIP_MARGIN < box.left) strip.scrollLeft -= box.left - item.left + STRIP_MARGIN;
        else if (item.right + STRIP_MARGIN > box.right) strip.scrollLeft += item.right + STRIP_MARGIN - box.right;
    }, [currentProblemPosition, levelData]);

    const CurrentProblemIndicator = () => (
        <svg width="17" height="16" viewBox="0 0 17 16" fill="none" xmlns="http://www.w3.org/2000/svg" className={`absolute left-1/2 -translate-x-1/2 ${isTeacher ? '-top-[26px]' : '-top-3'}`}>
            <path d="M0.271053 2.99997C-0.498747 1.66663 0.463502 -3.7335e-05 2.0031 -3.72132e-05L14.9307 -3.71815e-05C16.4703 -3.71789e-05 17.4325 1.66663 16.6627 2.99996L10.1989 14.1956C9.42915 15.5289 7.50464 15.5289 6.73484 14.1956L0.271053 2.99997Z" fill="#FF0000"/>
        </svg>
    );

    const filter = place.filter;
    const filteredOut = (id: number) => !!filter && !filter.allowed.has(id);

    const FilteredOut = ({ value, solved, current }: { value: number; solved: boolean; current: boolean }) => (
        <div
            data-current-problem={current || undefined}
            data-e2e="filtered-out"
            title={`Не относится к ${filter?.kind === 'tag' ? 'условию' : 'теме'} «${filter?.title}»`}
            className="relative w-[40px] h-[40px] flex items-center justify-center rounded-[6px] border-2 text-sm font-medium opacity-35 grayscale cursor-not-allowed select-none"
            style={{
                backgroundColor: solved ? 'var(--success-light)' : 'var(--bg-light)',
                borderColor: solved ? 'var(--success-dark)' : 'var(--bg-dark)',
                color: solved ? 'var(--success-dark)' : 'var(--text)',
            }}
        >
            {current && <CurrentProblemIndicator />}
            {value}
        </div>
    );

    return (
        <div className="h-[60px] flex items-center gap-4 mb-[15px]">
            <div className="relative flex-shrink-0">
                <button
                    onClick={() => (place.picker ? setPickerOpen((open) => !open) : confirmLeave() && router.push(`/tasks/${taskId}`))}
                    title={place.picker ? 'Выбрать задание, вариацию и уровень' : undefined}
                    className="interactable-element w-[60px] h-[60px] p-[10px] rounded-[50px] bg-[color:var(--bg-light)]"
                >
                    <svg xmlns="http://www.w3.org/2000/svg" height="40px" viewBox="0 -960 960 960" width="40px" fill="#999">
                        <path d="M360-240 120-480l240-240 56 56-144 144h488v-160h80v240H272l144 144-56 56Z"/>
                    </svg>
                </button>
                {pickerOpen && place.picker && (
                    <>
                        <div className="fixed inset-0 z-30" onClick={() => setPickerOpen(false)} />
                        <div
                            className="absolute left-0 top-[66px] z-40 w-[320px] p-3 rounded-xl bg-white shadow-xl ring-1 ring-black/10"
                        >
                            {place.picker}
                        </div>
                    </>
                )}
            </div>

            <div
                ref={stripRef}
                data-e2e="problem-strip"
                className="thin-scroll-x self-start flex-1 min-w-0 h-[95px] -mt-[20px] -ml-1 pl-1 pr-1 pt-[20px] pb-[15px] overflow-x-auto overflow-y-hidden"
            >
            <div className="flex gap-4 w-max h-[60px]">
            {filter && (
                <div
                    data-e2e="problem-filter"
                    className="h-[60px] max-w-[220px] flex items-center gap-2 pl-3 pr-1.5 rounded-lg border-2 text-[13px] leading-tight"
                    style={{ backgroundColor: 'var(--bg-light)', borderColor: 'var(--bg-dark)' }}
                >
                    <span className="min-w-0">
                        <span className="block text-[11px] text-gray-500">{filter.kind === 'tag' ? 'Условие' : 'Тема'}</span>
                        <span className="block font-semibold line-clamp-2">{filter.title}</span>
                    </span>
                    <button
                        type="button"
                        onClick={filter.clear}
                        title="Показать все задачи уровня"
                        aria-label="Снять отбор"
                        className="shrink-0 w-6 h-6 flex items-center justify-center rounded-md text-gray-500 hover:bg-white hover:text-black"
                    >
                        <X size={14} />
                    </button>
                </div>
            )}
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
                    const tryNumber = shownTry(problem, solved ? problem.solvedAttempt : problem.progress);
                    const isCurrentProblem = currentProblemPosition === position.toString();
                    if (filteredOut(problem.id)) {
                        return <FilteredOut key={problem.id} value={tryNumber} solved={solved} current={isCurrentProblem} />;
                    }

                    return (
                        <div key={problem.id} data-current-problem={isCurrentProblem || undefined} className="interactable-element group/nav rounded-[6px] relative" style={{ opacity: problem.is_hidden ? 0.5 : 1 }}>
                            {isCurrentProblem && <CurrentProblemIndicator />}
                            <ProblemLink
                                to={{ problem: position }}
                                label={`Задача ${position}`}
                                className="w-[40px] h-[40px] flex items-center justify-center rounded-[6px] border-2 text-sm font-medium hover:scale-110 transition-transform"
                                style={{
                                    backgroundColor: solved ? 'var(--success-light)' : 'var(--bg-light)',
                                    borderColor: solved ? 'var(--success-dark)' : 'var(--bg-dark)',
                                    color: solved ? 'var(--success-dark)' : 'var(--text)',
                                }}
                            >
                                {tryNumber}
                            </ProblemLink>
                            <HomeworkMark position={position} />
                            {isTeacher && <HomeworkToggle position={position} assignable={canAssign(problem)} />}
                            {isTeacher && <HiddenToggle id={problem.id} is_hidden={!!problem.is_hidden} />}
                            {isTeacher && place.spawn && <SpawnButton className="-bottom-2 left-1/2 -translate-x-1/2 z-30" onClick={() => place.spawn?.({ problem: position })} />}
                            {isTeacher && isCurrentProblem && <EditControls id={problem.id} position={position} />}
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
                    const tryNumber = shownTry(problem, solved ? problem.solvedAttempt : problem.progress);
                    const isCurrentProblem = currentProblemPosition === globalPosition.toString();
                    if (filteredOut(problem.id)) {
                        return <FilteredOut key={problem.id} value={tryNumber} solved={solved} current={isCurrentProblem} />;
                    }

                    return (
                        <div key={problem.id} data-current-problem={isCurrentProblem || undefined} className="interactable-element group/nav rounded-[6px] relative" style={{ opacity: problem.is_hidden ? 0.5 : 1 }}>
                            {isCurrentProblem && <CurrentProblemIndicator />}
                            <ProblemLink
                                to={{ problem: globalPosition }}
                                label={`Задача ${globalPosition}`}
                                className="w-[40px] h-[40px] flex items-center justify-center rounded-[6px] border-2 text-sm font-medium hover:scale-110 transition-transform"
                                style={{
                                    backgroundColor: solved ? 'var(--success-light)' : `var(--${medalType}-light)`,
                                    borderColor: solved ? 'var(--success-dark)' : 'var(--bg-super-dark)',
                                    color: solved ? 'var(--success-dark)' : 'var(--text)',
                                }}
                            >
                                {tryNumber}
                            </ProblemLink>
                            <HomeworkMark position={globalPosition} />
                            {isTeacher && <HomeworkToggle position={globalPosition} assignable={canAssign(problem)} />}
                            {isTeacher && <HiddenToggle id={problem.id} is_hidden={!!problem.is_hidden} />}
                            {isTeacher && place.spawn && <SpawnButton className="-bottom-2 left-1/2 -translate-x-1/2 z-30" onClick={() => place.spawn?.({ problem: globalPosition })} />}
                            {isTeacher && isCurrentProblem && <EditControls id={problem.id} position={globalPosition} />}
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
            </div>
        </div>
    );
}