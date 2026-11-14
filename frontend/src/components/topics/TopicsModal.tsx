'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { ArrowDown, ArrowUp, Info, Pencil, Plus, Trash2, X } from 'lucide-react';
import {
    EditableTag,
    EditableTopic,
    VariationTopics,
    createTag,
    createTopic,
    deleteTag,
    deleteTopic,
    fetchVariationTopics,
    moveTag,
    moveTopic,
    renameTopic,
    setProblemMarks,
    setTopicBasic,
    updateTag,
} from '@/lib/utils/api';
import { useTooltipStore } from '@/lib/stores/useTooltipStore';
import { tagSubject, topicSubject } from '@/lib/utils/tooltips';
import type { LetteredVariations } from '@/lib/utils/level';

type Selection = { kind: 'topic' | 'tag'; id: number } | null;
type Pending = { message: string; apply: () => Promise<void> } | null;

function homeLevel(problems: number[], levelOf: Map<number, number>): number | null {
    const levels = problems.map((id) => levelOf.get(id)).filter((level): level is number => level != null);
    return levels.length ? Math.min(...levels) : null;
}

function levelText(level: number | null): string {
    return level == null ? 'не используется' : `уровень ${level}`;
}

function TitleInput({ value, onSave, label }: { value: string; onSave: (title: string) => Promise<boolean>; label: string }) {
    const [draft, setDraft] = useState(value);
    useEffect(() => setDraft(value), [value]);
    const commit = async () => {
        if (draft.trim() === value || !draft.trim()) {
            setDraft(value);
            return;
        }
        if (!(await onSave(draft))) setDraft(value);
    };
    return (
        <label className="flex flex-col gap-1 text-[12.5px] font-semibold text-gray-700">
            {label}
            <input
                value={draft}
                maxLength={200}
                onChange={(e) => setDraft(e.target.value)}
                onBlur={commit}
                onKeyDown={(e) => {
                    if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                    if (e.key === 'Escape') { e.stopPropagation(); setDraft(value); }
                }}
                className="h-9 px-2.5 rounded-lg border-[1.5px] border-gray-300 text-[14px] font-medium text-gray-900 outline-none focus:border-gray-500"
            />
        </label>
    );
}

function AddInput({ placeholder, onAdd }: { placeholder: string; onAdd: (title: string) => Promise<boolean> }) {
    const [open, setOpen] = useState(false);
    const [title, setTitle] = useState('');
    if (!open) {
        return (
            <button
                type="button"
                onClick={() => setOpen(true)}
                className="h-8 px-2.5 rounded-lg border-[1.5px] border-dashed border-gray-300 text-[13px] font-semibold text-[#2f4fa8] hover:border-gray-400"
            >
                <Plus size={14} className="inline -mt-0.5" /> {placeholder}
            </button>
        );
    }
    const submit = async () => {
        if (!title.trim()) { setOpen(false); return; }
        if (await onAdd(title)) { setTitle(''); setOpen(false); }
    };
    return (
        <input
            autoFocus
            value={title}
            maxLength={200}
            placeholder={`Название: ${placeholder.replace('+ ', '')}`}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={submit}
            onKeyDown={(e) => {
                if (e.key === 'Enter') submit();
                if (e.key === 'Escape') { e.stopPropagation(); setTitle(''); setOpen(false); }
            }}
            className="h-8 px-2.5 rounded-lg border-[1.5px] border-gray-400 text-[13px] outline-none"
        />
    );
}

export default function TopicsModal({
    taskId,
    variationOrder,
    variationId,
    variations,
    title,
    problemId,
    problemLabel,
    onClose,
    onChanged,
}: {
    taskId: number;
    variationOrder: number | string;
    variationId: number;
    variations: LetteredVariations;
    title: string;
    problemId?: number;
    problemLabel?: string;
    onClose: () => void;
    onChanged: () => void;
}) {
    const [data, setData] = useState<VariationTopics | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [selected, setSelected] = useState<Selection>(null);
    const [pending, setPending] = useState<Pending>(null);
    const [busy, setBusy] = useState(false);

    const reload = useCallback(async () => {
        const result = await fetchVariationTopics(variationId);
        if (result.ok) setData(result.data);
        else setError(result.error);
    }, [variationId]);

    useEffect(() => { reload(); }, [reload]);

    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if (event.key !== 'Escape' || useTooltipStore.getState().active) return;
            if (document.querySelector('[data-e2e="slide-board-editor"]')) return;
            onClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);

    const levelOf = useMemo(() => new Map((data?.problems ?? []).map((p) => [p.id, p.level])), [data]);
    const problemById = useMemo(() => new Map((data?.problems ?? []).map((p) => [p.id, p])), [data]);
    const problemLevel = problemId != null ? levelOf.get(problemId) ?? null : null;

    const run = async <T,>(action: () => Promise<{ ok: true; data: T } | { ok: false; error: string }>) => {
        setBusy(true);
        const result = await action();
        setBusy(false);
        if (!result.ok) {
            setError(result.error);
            return false;
        }
        setError(null);
        await reload();
        onChanged();
        return true;
    };

    const topics = data?.topics ?? [];
    const allTags = topics.flatMap((topic) => topic.tags.map((tag) => ({ tag, topic })));
    const marked = (list: { problems: number[] }) => problemId != null && list.problems.includes(problemId);

    const saveMarks = (topicIds: number[], tagIds: number[]) =>
        run(() => setProblemMarks(problemId as number, topicIds, tagIds));

    const currentTopicIds = () => topics.filter(marked).map((topic) => topic.id);
    const currentTagIds = () => allTags.filter(({ tag }) => marked(tag)).map(({ tag }) => tag.id);

    const levelChanges = (changed: { tag: EditableTag; problems: number[] }[]) =>
        changed
            .map(({ tag, problems }) => ({ tag, before: homeLevel(tag.problems, levelOf), after: homeLevel(problems, levelOf) }))
            .filter(({ before, after }) => before != null && before !== after)
            .map(({ tag, before, after }) => `«${tag.title}»: ${levelText(before)} → ${levelText(after)}`);

    const withConfirm = (changes: string[], apply: () => Promise<void>) => {
        if (changes.length === 0) {
            apply();
            return;
        }
        setPending({ message: changes.join(' · '), apply });
    };

    const toggleTag = (tag: EditableTag) => {
        if (problemId == null) return;
        const on = marked(tag);
        const nextProblems = on ? tag.problems.filter((id) => id !== problemId) : [...tag.problems, problemId];
        const tagIds = on ? currentTagIds().filter((id) => id !== tag.id) : [...currentTagIds(), tag.id];
        withConfirm(levelChanges([{ tag, problems: nextProblems }]), async () => { await saveMarks(currentTopicIds(), tagIds); });
    };

    const toggleTopic = (topic: EditableTopic) => {
        if (problemId == null) return;
        if (!marked(topic)) {
            saveMarks([...currentTopicIds(), topic.id], currentTagIds());
            return;
        }
        const dropped = topic.tags.filter(marked);
        const changes = levelChanges(dropped.map((tag) => ({ tag, problems: tag.problems.filter((id) => id !== problemId) })));
        const dropIds = new Set(dropped.map((tag) => tag.id));
        withConfirm(changes, async () => {
            await saveMarks(currentTopicIds().filter((id) => id !== topic.id), currentTagIds().filter((id) => !dropIds.has(id)));
        });
    };

    const openTooltip = (kind: 'topic' | 'tag', id: number, name: string, basic: boolean) => {
        const make = kind === 'topic' ? topicSubject : tagSubject;
        useTooltipStore.setState({
            active: { ...make(id, taskId, variationOrder, name, variations), basic },
            side: 'left',
            editing: true,
            pinned: true,
        });
    };

    const selectedTopic = selected?.kind === 'topic' ? topics.find((topic) => topic.id === selected.id) : undefined;
    const selectedTag = selected?.kind === 'tag' ? allTags.find(({ tag }) => tag.id === selected.id) : undefined;

    const problemLinks = (ids: number[]) => {
        const items = ids
            .map((id) => problemById.get(id))
            .filter((p): p is NonNullable<typeof p> => p != null)
            .sort((a, b) => a.level - b.level || a.number - b.number);
        if (items.length === 0) return <span className="text-[13px] text-gray-500">Ни одной задачи</span>;
        return (
            <div className="flex flex-wrap gap-[5px]">
                {items.map((p) => (
                    <Link
                        key={p.id}
                        href={`/tasks/${taskId}/variations/${variationOrder}/levels/${p.level}?problem=${p.number}`}
                        onClick={onClose}
                        title={p.control ? 'Контрольная' : undefined}
                        className={`text-[12.5px] font-semibold px-2 py-1 rounded-md border-[1.5px] bg-white no-underline text-gray-900 hover:border-gray-500 ${p.control ? 'border-gray-500' : 'border-gray-300'} ${p.hidden ? 'opacity-50' : ''} ${p.id === problemId ? 'ring-2 ring-[var(--type-code-dark)]' : ''}`}
                    >
                        {p.level}.{p.number}{p.control ? ' к' : ''}
                    </Link>
                ))}
            </div>
        );
    };

    const detail = () => {
        if (selectedTag) {
            const { tag, topic } = selectedTag;
            const index = topic.tags.findIndex((item) => item.id === tag.id);
            return (
                <>
                    <TitleInput
                        label="Условие"
                        value={tag.title}
                        onSave={(name) => run(() => updateTag(tag.id, { title: name }))}
                    />
                    <div className="flex gap-2.5">
                        <label className="flex-1 flex flex-col gap-1 text-[12.5px] font-semibold text-gray-700">
                            Тема
                            <select
                                value={topic.id}
                                onChange={(e) => run(() => updateTag(tag.id, { topic_id: Number(e.target.value) }))}
                                className="h-9 px-2 rounded-lg border-[1.5px] border-gray-300 text-[13.5px] font-medium bg-white"
                            >
                                {topics.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
                            </select>
                        </label>
                        <div className="w-[120px] flex flex-col gap-1 text-[12.5px] font-semibold text-gray-700">
                            Уровень
                            <div className="h-9 flex items-center text-[14px] text-gray-900" title="Самый низкий уровень, на котором условие встречается">
                                {levelText(homeLevel(tag.problems, levelOf))}
                            </div>
                        </div>
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <div className="text-[12.5px] font-semibold text-gray-700">Задачи</div>
                        {problemLinks(tag.problems)}
                    </div>
                    <div className="flex flex-wrap gap-2 pt-1">
                        <button type="button" onClick={() => openTooltip('tag', tag.id, tag.title, topic.basic)} className="h-8 px-2.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-[13px] font-semibold flex items-center gap-1">
                            <Info size={14} /> Подсказка
                        </button>
                        <button type="button" disabled={index <= 0 || busy} onClick={() => run(() => moveTag(tag.id, 'up'))} className="h-8 px-2 rounded-lg bg-gray-100 hover:bg-gray-200 disabled:opacity-40" title="Раньше в теме">
                            <ArrowUp size={14} />
                        </button>
                        <button type="button" disabled={index >= topic.tags.length - 1 || busy} onClick={() => run(() => moveTag(tag.id, 'down'))} className="h-8 px-2 rounded-lg bg-gray-100 hover:bg-gray-200 disabled:opacity-40" title="Позже в теме">
                            <ArrowDown size={14} />
                        </button>
                        <div className="flex-1" />
                        <button
                            type="button"
                            onClick={() => {
                                if (!window.confirm(`Удалить условие «${tag.title}» вместе с его подсказкой? Задачи останутся.`)) return;
                                run(() => deleteTag(tag.id)).then((ok) => ok && setSelected(null));
                            }}
                            className="h-8 px-2.5 rounded-lg bg-gray-100 hover:bg-red-100 text-[13px] font-semibold flex items-center gap-1 text-red-700"
                        >
                            <Trash2 size={14} /> Удалить
                        </button>
                    </div>
                </>
            );
        }
        if (selectedTopic) {
            return (
                <>
                    <TitleInput
                        label="Тема"
                        value={selectedTopic.title}
                        onSave={(name) => run(() => renameTopic(selectedTopic.id, name))}
                    />
                    <label className="flex items-start gap-2 text-[13px] text-gray-700 cursor-pointer">
                        <input
                            type="checkbox"
                            className="mt-[3px]"
                            checked={selectedTopic.basic}
                            disabled={busy}
                            onChange={(e) => run(() => setTopicBasic(selectedTopic.id, e.target.checked))}
                        />
                        <span>
                            <span className="font-semibold text-gray-900">Базовая теория</span>
                            <br />
                            Общие приёмы перед реальными заданиями. Тема и её условия рисуются светлым оттенком цвета задания.
                        </span>
                    </label>
                    <div className="flex flex-col gap-1.5">
                        <div className="text-[12.5px] font-semibold text-gray-700">Задачи с этой темой</div>
                        {problemLinks(selectedTopic.problems)}
                    </div>
                    {selectedTopic.tags.length === 0 && (
                        <p className="m-0 text-[13px] text-gray-600">
                            Тема без условий: она освоена, когда решены все её задачи.
                        </p>
                    )}
                    <div className="flex flex-wrap gap-2 pt-1">
                        <button type="button" onClick={() => openTooltip('topic', selectedTopic.id, selectedTopic.title, selectedTopic.basic)} className="h-8 px-2.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-[13px] font-semibold flex items-center gap-1">
                            <Info size={14} /> Подсказка
                        </button>
                        <div className="flex-1" />
                        <button
                            type="button"
                            onClick={() => {
                                if (!window.confirm(`Удалить тему «${selectedTopic.title}» со всеми её условиями и подсказками? Задачи останутся.`)) return;
                                run(() => deleteTopic(selectedTopic.id)).then((ok) => ok && setSelected(null));
                            }}
                            className="h-8 px-2.5 rounded-lg bg-gray-100 hover:bg-red-100 text-[13px] font-semibold flex items-center gap-1 text-red-700"
                        >
                            <Trash2 size={14} /> Удалить
                        </button>
                    </div>
                </>
            );
        }
        return (
            <p className="m-0 text-[13.5px] text-gray-600 leading-relaxed">
                {problemId != null
                    ? 'Нажмите на условие, чтобы отметить его у задачи или снять отметку. Карандаш открывает условие целиком.'
                    : 'Выберите тему или условие, чтобы переименовать, перенести или заполнить подсказку.'}
                {' '}Уровень условия — самый низкий уровень, на котором оно встречается.
            </p>
        );
    };

    const chipStyle = (tag: EditableTag) => {
        const unused = tag.problems.length === 0;
        if (selected?.kind === 'tag' && selected.id === tag.id) return 'bg-white border-2 border-gray-800';
        if (marked(tag)) return 'bg-[var(--type-code-light)] border-[1.5px] border-[var(--type-code-dark)]';
        if (unused) return 'bg-transparent border-[1.5px] border-dashed border-gray-400 text-gray-600';
        return 'bg-white border-[1.5px] border-gray-300';
    };

    return createPortal(
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/45 p-6" role="presentation">
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="topics-modal-title"
                className="w-[1080px] max-w-full h-[680px] max-h-full bg-white rounded-[18px] shadow-2xl flex flex-col overflow-hidden"
            >
                <div className="shrink-0 flex items-center gap-3 py-3.5 pl-[22px] pr-4 bg-[var(--type-code)]">
                    <h2 id="topics-modal-title" className="m-0 flex-1 min-w-0 truncate text-[17px] font-bold">
                        Темы и условия · {title}
                    </h2>
                    {problemLabel && (
                        <span className="shrink-0 text-[13px] font-semibold px-2.5 py-1 rounded-lg bg-white">Задача {problemLabel}</span>
                    )}
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Закрыть"
                        className="w-9 h-9 rounded-[9px] bg-white/70 hover:bg-white flex items-center justify-center"
                    >
                        <X size={18} />
                    </button>
                </div>

                <div className="flex-1 min-h-0 grid grid-cols-[minmax(0,1fr)_380px]">
                    <div className="min-h-0 overflow-y-auto thin-scroll py-4 px-[18px] flex flex-col gap-3 border-r-2 border-gray-100">
                        {!data && !error && <div className="text-gray-500">Загрузка…</div>}
                        {topics.map((topic, topicIndex) => (
                            <div key={topic.id} className="shrink-0 rounded-[10px] overflow-hidden bg-gray-100">
                                <div className="flex items-center gap-1.5 py-1 pr-1 pl-1.5 bg-gray-200">
                                    <button type="button" disabled={topicIndex === 0 || busy} onClick={() => run(() => moveTopic(topic.id, 'up'))} title="Выше" className="w-7 h-7 rounded-md text-gray-600 hover:bg-white/70 disabled:opacity-30 flex items-center justify-center">
                                        <ArrowUp size={14} />
                                    </button>
                                    <button type="button" disabled={topicIndex === topics.length - 1 || busy} onClick={() => run(() => moveTopic(topic.id, 'down'))} title="Ниже" className="w-7 h-7 rounded-md text-gray-600 hover:bg-white/70 disabled:opacity-30 flex items-center justify-center">
                                        <ArrowDown size={14} />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setSelected({ kind: 'topic', id: topic.id })}
                                        className={`flex-1 min-w-0 text-left text-[14px] font-semibold px-1 rounded ${selected?.kind === 'topic' && selected.id === topic.id ? 'underline underline-offset-4' : ''}`}
                                    >
                                        {topic.title}
                                    </button>
                                    {topic.basic && (
                                        <span className="shrink-0 text-[11px] font-semibold px-1.5 py-0.5 rounded-md bg-[var(--type-code-light)] border border-dashed border-[var(--type-code-dark)]">
                                            базовая теория
                                        </span>
                                    )}
                                    {problemId != null && (
                                        <label className="shrink-0 flex items-center gap-1.5 text-[12.5px] font-semibold px-2 cursor-pointer">
                                            <input type="checkbox" checked={marked(topic)} disabled={busy} onChange={() => toggleTopic(topic)} />
                                            у задачи
                                        </label>
                                    )}
                                </div>
                                <div className="grid grid-cols-3 gap-1.5 p-2">
                                    {topic.tags.map((tag) => {
                                        const level = homeLevel(tag.problems, levelOf);
                                        return (
                                            <div key={tag.id} className={`flex items-center rounded-lg text-[13px] font-medium ${chipStyle(tag)}`}>
                                                <button
                                                    type="button"
                                                    aria-pressed={problemId != null ? marked(tag) : undefined}
                                                    disabled={busy}
                                                    onClick={() => (problemId != null ? toggleTag(tag) : setSelected({ kind: 'tag', id: tag.id }))}
                                                    className="flex-1 min-w-0 flex items-center gap-1.5 text-left py-1.5 pl-2 pr-1"
                                                >
                                                    <span className="flex-1 min-w-0 leading-[1.3]">{tag.title}</span>
                                                    <span className="shrink-0 text-[11px] font-bold text-gray-600 tabular-nums">
                                                        {level == null ? '—' : `ур. ${level} · ${tag.problems.length}`}
                                                    </span>
                                                </button>
                                                {problemId != null && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setSelected({ kind: 'tag', id: tag.id })}
                                                        title="Открыть условие"
                                                        aria-label={`Открыть условие «${tag.title}»`}
                                                        className="shrink-0 w-7 self-stretch flex items-center justify-center text-gray-500 hover:text-gray-900"
                                                    >
                                                        <Pencil size={13} />
                                                    </button>
                                                )}
                                            </div>
                                        );
                                    })}
                                    <AddInput
                                        placeholder="+ условие"
                                        onAdd={async (name) => {
                                            const created = await createTag(topic.id, name);
                                            if (!created.ok) { setError(created.error); return false; }
                                            await reload();
                                            onChanged();
                                            if (problemId == null) setSelected({ kind: 'tag', id: created.data.id });
                                            return true;
                                        }}
                                    />
                                </div>
                            </div>
                        ))}
                        <div className="shrink-0 self-start">
                            <AddInput
                                placeholder="+ тема"
                                onAdd={async (name) => {
                                    const created = await createTopic(variationId, name);
                                    if (!created.ok) { setError(created.error); return false; }
                                    await reload();
                                    onChanged();
                                    setSelected({ kind: 'topic', id: created.data.id });
                                    return true;
                                }}
                            />
                        </div>
                    </div>

                    <div className="min-h-0 overflow-y-auto thin-scroll py-4 px-[18px] flex flex-col gap-3 bg-gray-50">
                        {error && (
                            <div className="rounded-lg border-2 border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-800">{error}</div>
                        )}
                        {detail()}
                        {problemId != null && problemLevel != null && (
                            <p className="m-0 mt-auto text-[12.5px] text-gray-500">Задача на уровне {problemLevel}.</p>
                        )}
                    </div>
                </div>

                {pending && (
                    <div className="shrink-0 flex items-center gap-2.5 py-2.5 pr-4 pl-[22px] bg-[var(--bronze-light)] border-t-2 border-[var(--bronze-dark)]">
                        <span className="flex-1 text-[13.5px] font-medium">{pending.message}</span>
                        <button type="button" onClick={() => setPending(null)} className="h-[34px] px-3 rounded-[9px] border-[1.5px] border-gray-300 bg-white text-[13px] font-semibold">
                            Отмена
                        </button>
                        <button
                            type="button"
                            onClick={async () => { const apply = pending.apply; setPending(null); await apply(); }}
                            className="h-[34px] px-3 rounded-[9px] border-[1.5px] border-[var(--bronze-dark)] bg-[var(--bronze)] text-[13px] font-semibold"
                        >
                            Перенести
                        </button>
                    </div>
                )}
            </div>
        </div>,
        document.body,
    );
}
