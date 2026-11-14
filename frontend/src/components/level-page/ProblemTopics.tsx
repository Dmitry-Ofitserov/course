'use client'

import { useState } from 'react';
import { Check, Lock, Pencil } from 'lucide-react';
import TooltipTarget from '@/components/tooltips/TooltipTarget';
import TopicsModal from '@/components/topics/TopicsModal';
import { TagInfo, TopicInfo, useProgressStore } from '@/lib/stores/useProgressStore';
import { useViewedUserId } from '@/lib/stores/useViewStore';
import { tagSubject, topicSubject } from '@/lib/utils/tooltips';
import { problemMarks, solvedSet, tagLearned, topicComplete, useFreshStyle } from '@/lib/utils/topics';
import { variationLayerShown, variationLetter } from '@/lib/utils/level';
import { typeClassOf, useProblemPlace } from './problemLocation';

function TagRow({ tag, learned, basic, subject }: { tag: TagInfo; learned: boolean; basic: boolean; subject: ReturnType<typeof tagSubject> }) {
    const fresh = useFreshStyle(`tag:${tag.id}`);
    return (
        <TooltipTarget
            as="div"
            subject={subject}
            className={`rounded-[8px] py-1.5 pr-2.5 text-[13px] font-medium leading-[1.3] flex items-center gap-1.5 ${learned ? 'pl-2' : 'pl-2.5'} ${learned ? fresh.className : ''}`}
            style={{
                ...(learned ? fresh.style : {}),
                backgroundColor: 'white',
                border: learned
                    ? '1.5px solid var(--success-dark)'
                    : `1.5px dashed ${basic ? 'var(--type-color-dark)' : '#8c8c8c'}`,
                color: learned ? 'var(--success-text)' : basic ? '#111827' : '#404040',
            }}
        >
            {learned && <Check size={13} strokeWidth={3} className="shrink-0" />}
            {tag.title}
        </TooltipTarget>
    );
}

function TopicBox({
    topic,
    tags,
    complete,
    solved,
    subjects,
}: {
    topic: TopicInfo;
    tags: TagInfo[];
    complete: boolean;
    solved: Set<number>;
    subjects: { topic: ReturnType<typeof topicSubject>; tag: (tag: TagInfo) => ReturnType<typeof tagSubject> };
}) {
    const fresh = useFreshStyle(`topic:${topic.id}`);
    return (
        <div
            className={`shrink-0 rounded-[10px] ${complete ? fresh.className : ''}`}
            style={{
                ...(complete ? fresh.style : {}),
                backgroundColor: complete ? 'var(--success-light)' : 'color-mix(in srgb, var(--bg-dark) 50%, white)',
                border: '1.5px solid transparent',
            }}
        >
            <TooltipTarget
                as="div"
                subject={subjects.topic}
                className={`px-2.5 py-1.5 text-[13.5px] font-semibold leading-[1.25] ${tags.length > 0 ? 'rounded-t-[8.5px]' : 'rounded-[8.5px]'}`}
                style={{ backgroundColor: complete ? 'var(--success)' : topic.basic ? 'var(--type-color)' : 'var(--bg-dark)' }}
            >
                {topic.title}
            </TooltipTarget>
            {tags.length > 0 && (
                <div className="flex flex-col gap-1.5 p-2">
                    {tags.map((tag) => (
                        <TagRow key={tag.id} tag={tag} learned={tagLearned(tag, solved)} basic={Boolean(topic.basic)} subject={subjects.tag(tag)} />
                    ))}
                </div>
            )}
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

    if (!isTeacher && !closed) {
        return (
            <div className="mx-[10px] px-3 py-3.5 rounded-[10px] bg-[var(--bg-dark)] flex flex-col items-center gap-1.5 text-center">
                <Lock size={22} className="text-gray-600" />
                <div className="font-content font-semibold text-[14px]">Темы задачи и ответы скрыты</div>
                <div className="font-content text-[13px] text-gray-600">Откроются после отправки ответа</div>
            </div>
        );
    }

    const marks = problemMarks(variation, problemId);
    const solved = solvedSet(variation);
    const subjects = (topic: TopicInfo) => ({
        topic: topicSubject(topic.id, taskId, variationOrder, topic.title, variations),
        tag: (tag: TagInfo) => tagSubject(tag.id, taskId, variationOrder, tag.title, variations),
    });

    return (
        <div className={`${typeClass} px-[10px] flex flex-col gap-2`}>
            {isTeacher && variation?.id != null && (
                <button
                    type="button"
                    onClick={() => setEditing(true)}
                    className="shrink-0 self-start flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-[var(--bg-dark)] hover:bg-[var(--bg-super-dark)] text-[13px] font-semibold"
                >
                    <Pencil size={14} /> Темы и условия задачи
                </button>
            )}
            {marks.map(({ topic, tags }) => (
                <TopicBox
                    key={topic.id}
                    topic={topic}
                    tags={tags}
                    complete={topicComplete(topic, solved)}
                    solved={solved}
                    subjects={subjects(topic)}
                />
            ))}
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
        </div>
    );
}
