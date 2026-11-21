'use client';
import { useProgressStore, type VariationCompletion } from '@/lib/stores/useProgressStore'
import { useAuthStore } from '@/lib/stores/useAuthStore';
import { useViewedUserId } from '@/lib/stores/useViewStore';
import { setNodeHidden, createProblem, moveProblem, deleteProblem, patchInteractiveLesson } from '@/lib/utils/api';
import { useHomeworkStore, useHomeworkFlags } from '@/lib/stores/useHomeworkStore';
import { useRouter } from 'next/navigation';
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { Eye, EyeOff, Plus, BookmarkPlus, BookmarkX, ChevronLeft, ChevronRight, Trash2, X } from 'lucide-react';
import Medal from '../Medal';
import { getLevelMedal } from '@/lib/utils/level';
import { taskTypeOf } from '@/lib/utils/tasks';
import { confirmLeave } from '@/lib/utils/leaveGuard';
import { ProblemLink, useProblemPlace } from './problemLocation';
import ProblemPanelHeader from './ProblemPanelHeader';
import SpawnButton from '@/components/board/SpawnButton';
import { useInteractiveLessons, useTaskLessons, type InteractiveLesson } from '@/lib/stores/useInteractiveLessons';

const STRIP_MARGIN = 24;

type Problem = VariationCompletion['levels'][string]['problems'][number];

function levelNumbers(levels: VariationCompletion['levels'] | undefined): number[] {
    return Object.keys(levels ?? {})
        .map((key) => parseInt(key.replace('lvl', '')))
        .filter((n) => !Number.isNaN(n))
        .sort((a, b) => a - b);
}

const CurrentProblemIndicator = ({ high }: { high: boolean }) => (
    <svg width="17" height="16" viewBox="0 0 17 16" fill="none" xmlns="http://www.w3.org/2000/svg" className={`absolute left-1/2 -translate-x-1/2 pointer-events-none ${high ? '-top-[26px]' : '-top-[15px]'}`}>
        <path d="M0.271053 2.99997C-0.498747 1.66663 0.463502 -3.7335e-05 2.0031 -3.72132e-05L14.9307 -3.71815e-05C16.4703 -3.71789e-05 17.4325 1.66663 16.6627 2.99996L10.1989 14.1956C9.42915 15.5289 7.50464 15.5289 6.73484 14.1956L0.271053 2.99997Z" fill="#FF0000"/>
    </svg>
);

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
    const currentProblemPosition = place.loc.problem;
    const [pickerOpen, setPickerOpen] = useState(false);
    const placeKey = `${place.loc.task}:${place.loc.variation}:${place.loc.level}`;
    useEffect(() => { setPickerOpen(false); }, [placeKey]);
    const { completionData, initializeProgress } = useProgressStore();
    const isTeacher = useAuthStore((s) => s.user?.role === 'teacher');
    const effectiveUserId = useViewedUserId();
    const { find, findLesson } = useHomeworkFlags(effectiveUserId);
    const toggleHomework = useHomeworkStore((s) => s.toggle);
    const toggleLessonHomework = useHomeworkStore((s) => s.toggleLesson);
    const reloadLessons = useInteractiveLessons((s) => s.load);
    const loadHomework = useHomeworkStore((s) => s.load);
    const [pending, setPending] = useState<string | null>(null);

    useEffect(() => {
        if (!place.embedded) router.prefetch(`/tasks/${taskId}`);
    }, [router, taskId, place.embedded]);

    const homeworkOf = (level: number, position: number) =>
        find({ task: taskId, variation: variationOrder, level, problem: position });

    const handleToggleHomework = async (level: number, position: number) => {
        if (effectiveUserId == null) return;
        setPending(`${level}:${position}`);
        try {
            await toggleHomework(effectiveUserId, {
                task: taskId, variation: variationOrder, level, problem: position,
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

    const variationId = completionData?.tasks?.[taskId]?.variations?.[variationOrder]?.id;
    const allLessons = useTaskLessons(taskId);
    const openLesson = place.loc.lesson ?? null;
    const lessonsOf = (level: number) => place.embedded ? [] : allLessons.filter((lesson) => lesson.variationId === variationId && lesson.level === level);
    const levels = completionData?.tasks?.[taskId]?.variations?.[variationOrder]?.levels;
    const levelData = levels?.[`lvl${levelNum}`];

    useEffect(() => {
        const strip = stripRef.current;
        const current = strip?.querySelector<HTMLElement>('[data-current-problem]');
        if (!strip || !current) return;
        const box = strip.getBoundingClientRect();
        const item = current.getBoundingClientRect();
        if (item.left - STRIP_MARGIN < box.left) strip.scrollLeft -= box.left - item.left + STRIP_MARGIN;
        else if (item.right + STRIP_MARGIN > box.right) strip.scrollLeft += item.right + STRIP_MARGIN - box.right;
    }, [currentProblemPosition, levelNum, levelData, openLesson]);

    const filter = place.filter;
    const editButtonClass = 'absolute z-20 w-4 h-4 flex items-center justify-center rounded-full bg-white border border-gray-300 text-gray-600';

    const box = (problem: Problem, level: number, position: number, control: boolean, first: boolean): ReactNode => {
        const solved = problem.solvedAttempt > 0;
        const tryNumber = level === levelNum
            ? shownTry(problem, solved ? problem.solvedAttempt : problem.progress)
            : solved ? problem.solvedAttempt : problem.progress;
        const current = level === levelNum && currentProblemPosition === position && !openLesson;
        const medal = getLevelMedal(level);
        const colours = {
            backgroundColor: solved ? 'var(--success-light)' : control ? `var(--${medal}-light)` : 'var(--bg-light)',
            borderColor: solved ? 'var(--success-dark)' : control ? 'var(--bg-super-dark)' : 'hsl(0 0% 76%)',
            color: solved ? 'var(--success-dark)' : 'var(--text)',
        };
        const boxClass = 'w-[32px] h-[32px] flex items-center justify-center rounded-[6px] border-2 text-[13px] font-medium';

        if (level === levelNum && filter && !filter.allowed.has(problem.id)) {
            return (
                <div
                    key={problem.id}
                    data-current-problem={current || undefined}
                    data-e2e="filtered-out"
                    title={`Не относится к ${filter.kind === 'tag' ? 'условию' : 'теме'} «${filter.title}»`}
                    className={`relative ${boxClass} opacity-35 grayscale cursor-not-allowed select-none`}
                    style={colours}
                >
                    {current && <CurrentProblemIndicator high={false} />}
                    {tryNumber}
                </div>
            );
        }

        const homework = homeworkOf(level, position);
        const assigned = !!homework && !homework.carried;
        return (
            <div
                key={problem.id}
                data-current-problem={current || undefined}
                className="interactable-element group/nav rounded-[6px] relative"
                style={{ opacity: problem.is_hidden ? 0.5 : 1 }}
            >
                {current && <CurrentProblemIndicator high={isTeacher} />}
                <ProblemLink
                    to={{ level, problem: position }}
                    label={level === levelNum ? `Задача ${position}` : `Уровень ${level}, задача ${position}`}
                    className={`${boxClass} hover:scale-110 transition-transform`}
                    style={colours}
                >
                    {tryNumber}
                </ProblemLink>
                {homework && (
                    <span
                        title={homework.solved ? 'Домашнее задание выполнено' : homework.closed ? 'Решена на уроке, а не дома' : homework.next ? 'Задана к следующему уроку' : 'Входит в домашнее задание'}
                        className={`absolute -bottom-1.5 left-1 right-1 h-[3px] rounded-full ${homework.solved ? 'bg-green-500' : homework.closed ? 'bg-gray-400' : 'bg-red-500'}`}
                    />
                )}
                {isTeacher && (homework || canAssign(problem)) && (
                    <button
                        onClick={() => handleToggleHomework(level, position)}
                        disabled={pending === `${level}:${position}` || (!!homework && homework.carried)}
                        title={homework
                            ? (homework.carried ? 'Задано в прошлом уроке' : 'Убрать из домашнего задания')
                            : 'Добавить в домашнее задание'}
                        className={`absolute -top-2.5 left-1/2 -translate-x-1/2 z-20 w-[18px] h-[18px] flex items-center justify-center rounded-full border bg-white shadow-sm disabled:opacity-60 ${
                            assigned ? 'border-red-400 text-red-500 hover:text-red-600' : 'border-gray-300 text-gray-500 hover:border-green-500 hover:text-green-600'
                        }`}
                    >
                        {assigned ? <BookmarkX size={11} /> : <BookmarkPlus size={11} />}
                    </button>
                )}
                {isTeacher && (
                    <button
                        onClick={() => toggleProblemHidden(problem.id, !!problem.is_hidden)}
                        title={problem.is_hidden ? 'Показать студентам' : 'Скрыть от студентов'}
                        className="absolute -bottom-1.5 -right-1.5 z-10 w-4 h-4 flex items-center justify-center rounded-full bg-white border border-gray-300 text-gray-600 hover:text-black"
                    >
                        {problem.is_hidden ? <EyeOff size={10} /> : <Eye size={10} />}
                    </button>
                )}
                {isTeacher && place.spawn && (
                    <SpawnButton className="-bottom-2 left-1/2 -translate-x-1/2 z-30" onClick={() => place.spawn?.({ level, problem: position })} />
                )}
                {isTeacher && current && (
                    <>
                        <button onClick={() => handleMoveProblem(problem.id, 'up')} title="Переместить левее" className={`${editButtonClass} top-1/2 -left-2.5 -translate-y-1/2 hover:text-black`}>
                            <ChevronLeft size={11} />
                        </button>
                        <button onClick={() => handleMoveProblem(problem.id, 'down')} title="Переместить правее" className={`${editButtonClass} top-1/2 -right-2.5 -translate-y-1/2 hover:text-black`}>
                            <ChevronRight size={11} />
                        </button>
                        <button onClick={() => handleDeleteProblem(problem.id, position)} title="Удалить задачу" className={`${editButtonClass} -bottom-1.5 -left-1.5 hover:text-red-600 hover:border-red-400`}>
                            <Trash2 size={10} />
                        </button>
                    </>
                )}
                {isTeacher && level === levelNum && first && <AddProblemButton nodeId={problem.id} before onAdd={handleCreateProblem} />}
                {isTeacher && level === levelNum && <AddProblemButton nodeId={problem.id} onAdd={handleCreateProblem} />}
            </div>
        );
    };

    // Порядок уроков уровня в полосе: группы «перед задачей», в группе — по position; в конце — уроки без своей задачи.
    const lessonGroups = (level: number) => {
        const normal = levels?.[`lvl${level}`]?.problems ?? [];
        const mine = lessonsOf(level);
        const sorted = (list: InteractiveLesson[]) => [...list].sort((a, b) => a.position - b.position || a.id - b.id);
        const groups = normal.map((problem) => ({ before: problem.id as number | null, lessons: sorted(mine.filter((l) => l.beforeId === problem.id)) }));
        groups.push({ before: null, lessons: sorted(mine.filter((l) => !normal.some((problem) => problem.id === l.beforeId))) });
        return groups;
    };

    const reloadAfterLessonEdit = async () => {
        if (effectiveUserId != null) await reloadLessons(taskId, effectiveUserId);
        place.changed();
    };

    const moveLesson = async (lesson: InteractiveLesson, level: number, direction: -1 | 1) => {
        const groups = lessonGroups(level);
        const gi = groups.findIndex((g) => g.lessons.some((l) => l.id === lesson.id));
        if (gi < 0) return;
        const group = groups[gi].lessons, at = group.findIndex((l) => l.id === lesson.id);
        const renumber = async (list: InteractiveLesson[], before: number | null) => {
            for (let i = 0; i < list.length; i++) {
                const l = list[i];
                if (l.position !== i || l.beforeId !== before) await patchInteractiveLesson(l.id, { before_id: before, position: i });
            }
        };
        if (group[at + direction]) {
            const list = [...group];
            [list[at], list[at + direction]] = [list[at + direction], list[at]];
            await renumber(list, groups[gi].before);
        } else {
            const target = groups[gi + direction];
            if (!target) return;
            const rest = target.lessons.filter((l) => l.id !== lesson.id);
            await renumber(direction < 0 ? [...rest, lesson] : [lesson, ...rest], target.before);
        }
        await reloadAfterLessonEdit();
    };

    const toggleLessonHidden = async (lesson: InteractiveLesson) => {
        await patchInteractiveLesson(lesson.id, { is_hidden: !lesson.hidden });
        await reloadAfterLessonEdit();
    };

    const handleLessonHomework = async (lesson: InteractiveLesson) => {
        if (effectiveUserId == null) return;
        setPending(`lesson:${lesson.id}`);
        try {
            await toggleLessonHomework(effectiveUserId, lesson.id);
        } finally {
            setPending(null);
        }
    };

    // Интерактивный урок в полосе: стоит перед своей задачей; пройденный — зелёный. У учителя — те же кнопки, что у задачи.
    const lessonBox = (lesson: InteractiveLesson, level: number): ReactNode => {
        const current = openLesson === lesson.key && level === levelNum;
        const homework = findLesson(lesson.id);
        const assigned = !!homework && !homework.carried;
        const groups = isTeacher && current ? lessonGroups(level) : [];
        const gi = groups.findIndex((g) => g.lessons.some((l) => l.id === lesson.id));
        const canLeft = gi > 0 || (gi === 0 && groups[0].lessons[0]?.id !== lesson.id);
        const canRight = gi >= 0 && (gi < groups.length - 1 || groups[gi].lessons[groups[gi].lessons.length - 1]?.id !== lesson.id);
        const done = !!lesson.progress?.finished;
        const fill = done ? 'var(--success-light)' : '#fff';
        const stroke = done ? 'var(--success-dark)' : 'hsl(0 0% 76%)';
        const mark = done ? 'var(--success-dark)' : 'hsl(0 0% 40%)';
        return (
            <div
                key={`lesson-${lesson.id}`}
                data-current-problem={current || undefined}
                data-e2e="lesson-box"
                className="interactable-element group/nav relative rounded-[6px]"
                style={{ opacity: lesson.hidden ? 0.5 : 1 }}
            >
                {current && <CurrentProblemIndicator high={isTeacher} />}
                <ProblemLink
                    to={{ level, lesson: lesson.key }}
                    title={`Урок: ${lesson.title}${done ? ' (пройден)' : ''}`}
                    label={`Урок: ${lesson.title}`}
                    className="w-[32px] h-[32px] grid place-items-center hover:scale-110 transition-transform"
                >
                    <svg width="32" height="28.8" viewBox="0 0 32 28.8" aria-hidden="true" className="overflow-visible">
                        <path d="M7.5 1Q16 -.5 24.5 1Q29.5 1.6 31 7Q32 14.4 31 21.8Q29.5 27.2 24.5 27.8Q16 29.3 7.5 27.8Q2.5 27.2 1 21.8Q0 14.4 1 7Q2.5 1.6 7.5 1Z" fill={fill} stroke={stroke} strokeWidth="2" />
                        <path d="M12.6 10.4V18.4L20 14.4Z" fill={mark} stroke={mark} strokeWidth="3.4" strokeLinejoin="round" />
                    </svg>
                </ProblemLink>
                {homework && (
                    <span
                        title={homework.solved ? 'Урок из домашнего задания пройден' : homework.next ? 'Задан к следующему уроку' : 'Входит в домашнее задание'}
                        className={`absolute -bottom-1.5 left-1 right-1 h-[3px] rounded-full ${homework.solved ? 'bg-green-500' : 'bg-red-500'}`}
                    />
                )}
                {isTeacher && (
                    <button
                        onClick={() => handleLessonHomework(lesson)}
                        disabled={pending === `lesson:${lesson.id}` || (!!homework && homework.carried)}
                        title={homework ? (homework.carried ? 'Задан в прошлом уроке' : 'Убрать из домашнего задания') : 'Добавить урок в домашнее задание'}
                        data-e2e="lesson-homework"
                        className={`absolute -top-2.5 left-1/2 -translate-x-1/2 z-20 w-[18px] h-[18px] flex items-center justify-center rounded-full border bg-white shadow-sm disabled:opacity-60 ${
                            assigned ? 'border-red-400 text-red-500 hover:text-red-600' : 'border-gray-300 text-gray-500 hover:border-green-500 hover:text-green-600'
                        }`}
                    >
                        {assigned ? <BookmarkX size={11} /> : <BookmarkPlus size={11} />}
                    </button>
                )}
                {isTeacher && (
                    <button
                        onClick={() => toggleLessonHidden(lesson)}
                        title={lesson.hidden ? 'Показать урок ученикам' : 'Скрыть урок от учеников'}
                        className="absolute -bottom-1.5 -right-1.5 z-10 w-4 h-4 flex items-center justify-center rounded-full bg-white border border-gray-300 text-gray-600 hover:text-black"
                    >
                        {lesson.hidden ? <EyeOff size={10} /> : <Eye size={10} />}
                    </button>
                )}
                {isTeacher && current && canLeft && (
                    <button onClick={() => moveLesson(lesson, level, -1)} title="Переместить урок левее" className={`${editButtonClass} top-1/2 -left-2.5 -translate-y-1/2 hover:text-black`}>
                        <ChevronLeft size={11} />
                    </button>
                )}
                {isTeacher && current && canRight && (
                    <button onClick={() => moveLesson(lesson, level, 1)} title="Переместить урок правее" className={`${editButtonClass} top-1/2 -right-2.5 -translate-y-1/2 hover:text-black`}>
                        <ChevronRight size={11} />
                    </button>
                )}
            </div>
        );
    };

    return (
        <div className="shrink-0 flex items-end gap-3 mb-[10px]">
            <div className="relative shrink-0 self-center">
                <button
                    onClick={() => (place.picker ? setPickerOpen((open) => !open) : confirmLeave() && router.push(`/tasks/${taskId}`))}
                    title={place.picker ? 'Выбрать задание, вариацию и уровень' : 'К заданию'}
                    aria-label={place.picker ? 'Выбрать задание' : 'К заданию'}
                    className={`type-${taskTypeOf(taskId)} w-[40px] h-[40px] rounded-[10px] grid place-items-center border border-[var(--type-color-dark)] bg-[var(--type-color)] text-gray-800 hover:-translate-x-0.5 transition-transform`}
                >
                    <ChevronLeft size={24} strokeWidth={3.2} />
                </button>
                {pickerOpen && place.picker && (
                    <>
                        <div className="fixed inset-0 z-30" onClick={() => setPickerOpen(false)} />
                        <div className="absolute left-0 top-[46px] z-40 w-[320px] p-3 rounded-xl bg-white shadow-xl ring-1 ring-black/10">
                            {place.picker}
                        </div>
                    </>
                )}
            </div>

            <div
                ref={stripRef}
                data-e2e="problem-strip"
                className={`thin-scroll-x self-stretch flex-1 min-w-0 -ml-1 pl-1 pr-1 flex items-center overflow-x-auto overflow-y-hidden ${isTeacher ? 'pt-[22px] pb-[10px]' : 'pt-[10px] pb-[4px]'}`}
            >
                <div className="flex items-center gap-[10px] w-max">
                    {filter && (
                        <div
                            data-e2e="problem-filter"
                            className="h-[48px] max-w-[220px] flex items-center gap-2 pl-3 pr-1.5 rounded-lg border-2 text-[13px] leading-tight"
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
                    {levelNumbers(levels).map((level) => {
                        const data = levels?.[`lvl${level}`];
                        const normal = data?.problems ?? [];
                        const controls = data?.controls ?? [];
                        const medal = getLevelMedal(level);
                        return (
                            <div key={level} data-e2e={`strip-level-${level}`} className="flex h-[48px] shrink-0">
                                {normal.length > 0 && (
                                    <div
                                        className="flex items-center gap-[6px] p-[6px] border-2 border-r-0 rounded-l-[8px]"
                                        style={{ backgroundColor: 'var(--bg-light)', borderColor: 'hsl(0 0% 76%)' }}
                                    >
                                        {normal.map((problem, index) => (
                                            <Fragment key={problem.id}>
                                                {lessonGroups(level)[index].lessons.map((lesson) => lessonBox(lesson, level))}
                                                {box(problem, level, index + 1, false, index === 0)}
                                            </Fragment>
                                        ))}
                                        {lessonGroups(level)[normal.length].lessons.map((lesson) => lessonBox(lesson, level))}
                                    </div>
                                )}
                                <div
                                    className={`flex items-center gap-[6px] p-[6px] border-2 ${normal.length > 0 ? 'rounded-r-[8px]' : 'rounded-[8px]'}`}
                                    style={{ backgroundColor: `var(--${medal}-light)`, borderColor: `var(--${medal}-dark)` }}
                                >
                                    {controls.map((problem, index) => box(problem, level, normal.length + index + 1, true, index === 0))}
                                    <Medal level={level} size={32} />
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>

            <div className="shrink-0 self-center">
                <ProblemPanelHeader taskId={taskId} variationOrder={variationOrder} />
            </div>
        </div>
    );
}

function AddProblemButton({ nodeId, before = false, onAdd }: {
    nodeId: number;
    before?: boolean;
    onAdd: (nodeId: number, before: boolean) => void;
}) {
    return (
        <button
            onClick={() => onAdd(nodeId, before)}
            title="Добавить задачу"
            className="absolute z-20 w-4 h-4 flex items-center justify-center rounded-full bg-white border border-gray-300 text-gray-500 hover:text-black hover:border-green-500"
            style={{
                top: '50%',
                left: before ? '0%' : '100%',
                transform: before
                    ? 'translate(calc(-4px - 50%), calc(-50% - 21px))'
                    : 'translate(calc(4px - 50%), calc(-50% - 21px))',
            }}
        >
            <Plus size={11} />
        </button>
    );
}
