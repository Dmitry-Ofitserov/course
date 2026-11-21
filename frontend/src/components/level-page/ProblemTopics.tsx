'use client'

import { useLayoutEffect, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Lock, Pencil } from 'lucide-react';
import TooltipTarget from '@/components/tooltips/TooltipTarget';
import TopicsModal from '@/components/topics/TopicsModal';
import { TagInfo, TopicInfo, useProgressStore } from '@/lib/stores/useProgressStore';
import { useViewedUserId } from '@/lib/stores/useViewStore';
import { useSolveLayout } from '@/lib/stores/useSolveLayout';
import { tagSubject, topicSubject } from '@/lib/utils/tooltips';
import { problemMarks, solvedSet, tagLearned, topicComplete, useFreshStyle } from '@/lib/utils/topics';
import { variationLayerShown, variationLetter } from '@/lib/utils/level';
import { typeClassOf, useProblemPlace } from './problemLocation';
import Grip from './Grip';
import { lessonTagIds, useTaskLessons } from '@/lib/stores/useInteractiveLessons';

const DEFAULT_MAX = 176;
const MIN_HEIGHT = 48;

// Условие, разобранное на интерактивном уроке, но ещё не решённое, — жёлтое.
function TagChip({ tag, learned, lesson, subject }: { tag: TagInfo; learned: boolean; lesson: boolean; subject: ReturnType<typeof tagSubject> }) {
    const fresh = useFreshStyle(`tag:${tag.id}`);
    return (
        <TooltipTarget
            as="div"
            subject={subject}
            className={`min-w-0 min-h-[22px] px-[7px] rounded-[6px] border-[1.5px] text-[12px] font-medium leading-[1.25] flex items-center gap-1 ${learned ? fresh.className : ''}`}
            style={{
                ...(learned ? fresh.style : {}),
                backgroundColor: learned ? 'var(--success)' : lesson ? 'hsl(50 100% 78%)' : 'white',
                borderColor: learned ? 'var(--success-dark)' : lesson ? 'hsl(44 96% 52%)' : 'hsl(0 0% 80%)',
                color: learned ? 'var(--text)' : '#404040',
            }}
        >
            {learned && <Check size={11} strokeWidth={3} className="shrink-0" />}
            <span className="min-w-0">{tag.title}</span>
        </TooltipTarget>
    );
}

function TopicRow({
    topic,
    tags,
    complete,
    solved,
    lessonTags,
    subjects,
}: {
    topic: TopicInfo;
    tags: TagInfo[];
    complete: boolean;
    solved: Set<number>;
    lessonTags: Set<number>;
    subjects: { topic: ReturnType<typeof topicSubject>; tag: (tag: TagInfo) => ReturnType<typeof tagSubject> };
}) {
    const fresh = useFreshStyle(`topic:${topic.id}`);
    return (
        <div className="shrink-0 grid grid-cols-[118px_minmax(0,1fr)] gap-[3px]">
            <TooltipTarget
                as="div"
                subject={subjects.topic}
                className={`px-2 py-[3px] rounded-[8px] text-[12px] font-semibold leading-[1.2] flex items-center ${complete ? fresh.className : ''}`}
                style={{
                    ...(complete ? fresh.style : {}),
                    backgroundColor: complete ? 'var(--success)' : topic.basic ? 'var(--type-color-light)' : 'var(--type-color-dark)',
                }}
            >
                {complete && <Check size={11} strokeWidth={3} className="shrink-0 mr-1" />}
                {topic.title}
            </TooltipTarget>
            <div
                className="p-[3px] rounded-[8px] grid gap-[3px] content-start grid-cols-[repeat(auto-fill,minmax(180px,1fr))]"
                style={{
                    backgroundColor: complete
                        ? 'var(--success-light)'
                        : topic.basic ? 'color-mix(in srgb, var(--type-color-light) 55%, transparent)' : 'rgb(255 255 255 / 0.65)',
                }}
            >
                {tags.map((tag) => (
                    <TagChip key={tag.id} tag={tag} learned={tagLearned(tag, solved)} lesson={lessonTags.has(tag.id)} subject={subjects.tag(tag)} />
                ))}
            </div>
        </div>
    );
}

export default function ProblemTopics({
    taskId,
    variationOrder,
    problemId,
    problemLabel,
    closed,
    isTeacher,
}: {
    taskId: number;
    variationOrder: number;
    problemId: number;
    problemLabel: string;
    closed: boolean;
    isTeacher: boolean;
}) {
    const variations = useProgressStore((s) => s.completionData?.tasks?.[taskId]?.variations);
    const taskTitle = useProgressStore((s) => s.completionData?.tasks?.[taskId]?.title ?? '');
    const initializeProgress = useProgressStore((s) => s.initializeProgress);
    const viewedUserId = useViewedUserId();
    const [editing, setEditing] = useState(false);
    const variation = variations?.[variationOrder];
    const typeClass = typeClassOf(useProblemPlace(), taskId);
    const { topicsHeight, topicsOpen, set } = useSolveLayout();
    const boxRef = useRef<HTMLDivElement>(null);
    const drag = useRef<{ start: number; scale: number; natural: number } | null>(null);
    const locked = !isTeacher && !closed;
    const marks = locked ? [] : problemMarks(variation, problemId);
    const lessonTags = lessonTagIds(useTaskLessons(taskId), variation?.id);

    const naturalHeight = () => {
        const box = boxRef.current;
        if (!box) return Infinity;
        const { height, maxHeight } = box.style;
        box.style.height = 'auto';
        box.style.maxHeight = 'none';
        const natural = box.offsetHeight;
        box.style.height = height;
        box.style.maxHeight = maxHeight;
        return natural;
    };

    // Блок не бывает выше своего содержимого.
    useLayoutEffect(() => {
        if (topicsHeight == null || !topicsOpen) return;
        const natural = naturalHeight();
        if (topicsHeight > natural) set({ topicsHeight: natural });
    });

    if (locked) {
        return (
            <div className="shrink-0 mt-[10px] p-3 rounded-[10px] bg-[var(--bg-dark)] flex items-center justify-center gap-2.5 text-[13px] text-gray-600 font-content">
                <Lock size={18} className="shrink-0" />
                <span><b className="text-gray-800 font-semibold">Темы задачи и ответы скрыты.</b> Откроются после отправки ответа</span>
            </div>
        );
    }

    const solved = solvedSet(variation);
    const subjects = (topic: TopicInfo) => ({
        topic: topicSubject(topic.id, taskId, variationOrder, topic.title, variations),
        tag: (tag: TagInfo) => tagSubject(tag.id, taskId, variationOrder, tag.title, variations),
    });
    const count = marks.reduce((sum, { tags }) => sum + tags.length, 0);

    return (
        <>
            {topicsOpen ? (
                <Grip
                    axis="y"
                    title="Потяните, чтобы изменить высоту блока. Двойной щелчок сбрасывает"
                    onStart={() => {
                        const box = boxRef.current;
                        if (!box) return;
                        drag.current = {
                            start: box.offsetHeight,
                            scale: box.getBoundingClientRect().height / (box.offsetHeight || 1),
                            natural: naturalHeight(),
                        };
                    }}
                    onDrag={(delta) => {
                        const d = drag.current;
                        if (!d) return;
                        const height = d.start - delta / (d.scale || 1);
                        set({ topicsHeight: Math.round(Math.max(MIN_HEIGHT, Math.min(d.natural, height))) });
                    }}
                    onReset={() => set({ topicsHeight: null })}
                />
            ) : (
                <div className="h-[10px] shrink-0" />
            )}
            <div
                ref={boxRef}
                data-e2e="problem-topics"
                className={`${typeClass} shrink-0 flex flex-col gap-[3px] p-1 rounded-[12px] border overflow-y-auto thin-scroll`}
                style={{
                    backgroundColor: 'var(--type-color)',
                    borderColor: 'var(--type-color-dark)',
                    ...(topicsOpen && topicsHeight != null ? { height: topicsHeight } : { maxHeight: DEFAULT_MAX }),
                }}
            >
                <div className="shrink-0 h-[18px] flex items-center gap-1.5 pl-0.5 text-[11px] font-semibold text-[#333]">
                    <button
                        type="button"
                        onClick={() => set({ topicsOpen: !topicsOpen })}
                        title={topicsOpen ? 'Свернуть' : 'Развернуть'}
                        aria-label={topicsOpen ? 'Свернуть темы и условия' : 'Развернуть темы и условия'}
                        className="w-4 h-4 grid place-items-center rounded-[5px] border-[1.5px] border-[#d1d5db] bg-white text-gray-600"
                    >
                        {topicsOpen ? <ChevronUp size={10} strokeWidth={3} /> : <ChevronDown size={10} strokeWidth={3} />}
                    </button>
                    <span>Темы и условия · {count || marks.length}</span>
                    {isTeacher && variation?.id != null && (
                        <button
                            type="button"
                            onClick={() => setEditing(true)}
                            aria-label="Темы и условия задачи"
                            title="Изменить темы и условия задачи"
                            className="ml-auto mr-0.5 h-[18px] px-1.5 flex items-center gap-1 rounded-[6px] bg-white/70 hover:bg-white text-[11px] font-semibold"
                        >
                            <Pencil size={11} /> Изменить
                        </button>
                    )}
                </div>
                {topicsOpen && marks.map(({ topic, tags }) => (
                    <TopicRow
                        key={topic.id}
                        topic={topic}
                        tags={tags}
                        complete={topicComplete(topic, solved)}
                        solved={solved}
                        lessonTags={lessonTags}
                        subjects={subjects(topic)}
                    />
                ))}
            </div>
            {editing && variation?.id != null && (
                <TopicsModal
                    taskId={taskId}
                    variationOrder={variationOrder}
                    variationId={variation.id}
                    variations={variations}
                    title={variationLayerShown(variations, variationOrder)
                        ? `${taskId} ${variationLetter(variations, variationOrder) ?? ''}) ${variation.title || ''}`
                        : `${taskId}. ${taskTitle}`}
                    problemId={problemId}
                    problemLabel={problemLabel}
                    onClose={() => setEditing(false)}
                    onChanged={() => { if (viewedUserId != null) initializeProgress(viewedUserId); }}
                />
            )}
        </>
    );
}
