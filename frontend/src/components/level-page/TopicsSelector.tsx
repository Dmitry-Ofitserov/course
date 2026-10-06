'use client'

import { useState, useEffect, useMemo, useRef } from 'react';
import { Check, ChevronDown, Pencil, Plus, X } from 'lucide-react';
import { getCategorizedTopics, getProblemTopics, updateProblemTopics, createTopic, renameTopic, CategorizedTopics, CategorizedTopic } from '@/lib/utils/api';

interface Topic {
    id: number;
    title: string;
}

function allTopics(categories: CategorizedTopics): CategorizedTopic[] {
    return [
        ...categories.orphaned,
        ...categories.current_level,
        ...categories.same_variation,
        ...categories.same_task,
        ...categories.other,
    ];
}

function withFreshCounts(current: CategorizedTopics, fresh: CategorizedTopics): CategorizedTopics {
    const byId = new Map(allTopics(fresh).map(t => [t.id, t]));
    const update = (topics: CategorizedTopic[]) => topics.map(t => {
        const next = byId.get(t.id);
        return next ? { ...t, places: next.places, problems: next.problems, controls: next.controls } : t;
    });
    return {
        orphaned: update(current.orphaned),
        current_level: update(current.current_level),
        same_variation: update(current.same_variation),
        same_task: update(current.same_task),
        other: update(current.other),
    };
}

function titlesOf(categories: CategorizedTopics | null): Map<number, string> {
    const map = new Map<number, string>();
    if (categories) allTopics(categories).forEach(t => map.set(t.id, t.title));
    return map;
}

export default function TopicsSelector({
    taskId,
    variationOrder,
    level,
    problemId,
    onUpdate,
    onTopicsChange,
}: {
    taskId: number;
    variationOrder: number;
    level: number;
    problemId: number;
    onUpdate?: () => void;
    onTopicsChange?: (topics: Topic[]) => void;
}) {
    const [isOpen, setIsOpen] = useState(false);
    const [categories, setCategories] = useState<CategorizedTopics | null>(null);
    const [selectedTopics, setSelectedTopics] = useState<Set<number>>(new Set());
    const [newTopicTitle, setNewTopicTitle] = useState('');
    const [createError, setCreateError] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const [renaming, setRenaming] = useState<{ id: number; title: string; error: string | null } | null>(null);

    const onTopicsChangeRef = useRef(onTopicsChange);
    onTopicsChangeRef.current = onTopicsChange;

    const titleMap = useMemo(() => titlesOf(categories), [categories]);

    const emitSelected = (ids: Set<number>, map: Map<number, string>) => {
        const topics = Array.from(ids)
            .map(id => ({ id, title: map.get(id) ?? '' }))
            .filter(t => t.title);
        onTopicsChangeRef.current?.(topics);
    };

    useEffect(() => {
        let cancelled = false;
        const loadData = async () => {
            const [cats, topics] = await Promise.all([
                getCategorizedTopics(taskId, variationOrder, level),
                getProblemTopics(problemId),
            ]);
            if (cancelled) return;

            const selected = new Set(topics);
            setSelectedTopics(selected);
            if (cats) {
                setCategories(cats);
                emitSelected(selected, titlesOf(cats));
            }
        };
        loadData();
        return () => { cancelled = true; };
    }, [taskId, variationOrder, level, problemId]);

    const saveSelection = async (next: Set<number>, map: Map<number, string>, refresh = false) => {
        setSelectedTopics(next);
        emitSelected(next, map);
        setLoading(true);
        const success = await updateProblemTopics(problemId, Array.from(next));
        if (success) {
            onUpdate?.();
        }
        const cats = await getCategorizedTopics(taskId, variationOrder, level);
        if (cats) setCategories((current) => (refresh || !current ? cats : withFreshCounts(current, cats)));
        setLoading(false);
    };

    const handleToggleTopic = (topicId: number) => {
        const next = new Set(selectedTopics);
        if (next.has(topicId)) {
            next.delete(topicId);
        } else {
            next.add(topicId);
        }
        saveSelection(next, titleMap);
    };

    const handleCreateTopic = async () => {
        const title = newTopicTitle.trim();
        if (!title || loading) return;
        setLoading(true);
        setCreateError(null);
        const created = await createTopic(title);
        setLoading(false);
        if ('error' in created) {
            setCreateError(created.error);
            return;
        }
        setNewTopicTitle('');
        const map = new Map(titleMap);
        map.set(created.id, created.title);
        await saveSelection(new Set(selectedTopics).add(created.id), map, true);
    };

    const commitRename = async () => {
        if (!renaming) return;
        const title = renaming.title.trim();
        if (!title || title === titleMap.get(renaming.id)) {
            setRenaming(null);
            return;
        }
        const result = await renameTopic(renaming.id, title);
        if ('error' in result) {
            setRenaming({ ...renaming, error: result.error });
            return;
        }
        setRenaming(null);
        if (!categories) return;
        const rename = (topics: CategorizedTopic[]) => topics.map(t => (t.id === result.id ? { ...t, title: result.title } : t));
        const next: CategorizedTopics = {
            orphaned: rename(categories.orphaned),
            current_level: rename(categories.current_level),
            same_variation: rename(categories.same_variation),
            same_task: rename(categories.same_task),
            other: rename(categories.other),
        };
        setCategories(next);
        emitSelected(selectedTopics, titlesOf(next));
        onUpdate?.();
    };

    const renderTopicCategory = (title: string, topics: CategorizedTopic[]) => {
        if (topics.length === 0) return null;
        return (
            <div key={title} className="mb-3">
                <div className="text-xs font-semibold text-gray-500 uppercase px-2 py-1">{title}</div>
                {topics.map(topic => {
                    const editing = renaming?.id === topic.id;
                    return (
                        <div key={topic.id} className="group flex items-center gap-2 px-2 py-1.5 hover:bg-gray-100">
                            <span className="shrink-0 w-[96px] flex flex-wrap justify-end gap-1">
                                {topic.places.map(place => (
                                    <span
                                        key={place}
                                        className="px-1.5 rounded bg-gray-100 border border-gray-200 text-[11px] leading-[18px] text-gray-600 tabular-nums whitespace-nowrap"
                                    >
                                        {place}
                                    </span>
                                ))}
                            </span>
                            <input
                                type="checkbox"
                                checked={selectedTopics.has(topic.id)}
                                onChange={() => handleToggleTopic(topic.id)}
                                className="w-4 h-4 shrink-0 cursor-pointer"
                            />
                            {editing ? (
                                <div className="flex-1 min-w-0 flex flex-col">
                                    <div className="flex items-center gap-1">
                                        <input
                                            autoFocus
                                            value={renaming.title}
                                            onChange={(e) => setRenaming({ ...renaming, title: e.target.value, error: null })}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter') commitRename();
                                                if (e.key === 'Escape') { e.stopPropagation(); setRenaming(null); }
                                            }}
                                            className="flex-1 min-w-0 px-1.5 py-0.5 text-sm border border-gray-300 rounded"
                                        />
                                        <button onClick={commitRename} title="Сохранить" className="p-0.5 rounded text-green-700 hover:bg-green-100">
                                            <Check size={15} />
                                        </button>
                                        <button onClick={() => setRenaming(null)} title="Отмена" className="p-0.5 rounded text-gray-500 hover:bg-gray-200">
                                            <X size={15} />
                                        </button>
                                    </div>
                                    {renaming.error && <span className="text-xs text-red-600">{renaming.error}</span>}
                                </div>
                            ) : (
                                <span
                                    className="text-sm flex-1 min-w-0 cursor-pointer"
                                    onClick={() => handleToggleTopic(topic.id)}
                                >
                                    {topic.title}
                                </span>
                            )}
                            <span
                                className="shrink-0 flex items-center gap-[5px] px-1.5 rounded bg-gray-100 border border-gray-200 text-[11px] leading-[18px] font-semibold tabular-nums"
                                title={`Задач с этой темой: ${topic.problems}, контрольных: ${topic.controls}`}
                            >
                                <span className="text-gray-600">{topic.problems}</span>
                                <span className="w-px h-[10px] bg-gray-400/60" />
                                <span className="text-gray-900">{topic.controls}</span>
                            </span>
                            {!editing && (
                                <button
                                    onClick={() => setRenaming({ id: topic.id, title: topic.title, error: null })}
                                    title="Переименовать тему"
                                    className="shrink-0 p-0.5 rounded text-gray-400 hover:text-gray-800 hover:bg-gray-200"
                                >
                                    <Pencil size={14} />
                                </button>
                            )}
                        </div>
                    );
                })}
            </div>
        );
    };

    const selectedCount = selectedTopics.size;

    return (
        <div className="relative">
            <button
                onClick={() => setIsOpen(!isOpen)}
                className="flex items-center gap-2 px-3 py-2 bg-gray-100 hover:bg-gray-200 rounded text-sm transition-colors"
            >
                <span>Темы ({selectedCount})</span>
                <ChevronDown size={16} style={{ transform: isOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />
            </button>

            {isOpen && (
                <div className="absolute top-full right-0 mt-1 bg-white border border-gray-300 rounded shadow-lg z-50 w-[560px] max-w-[calc(100vw-32px)] max-h-[70vh] overflow-y-auto">
                    <div className="sticky top-0 z-10 bg-white border-b p-2">
                        <div className="text-xs font-semibold text-gray-500 uppercase mb-2">Новая тема</div>
                        <div className="flex gap-1">
                            <input
                                type="text"
                                value={newTopicTitle}
                                onChange={(e) => { setNewTopicTitle(e.target.value); setCreateError(null); }}
                                onKeyDown={(e) => { if (e.key === 'Enter') handleCreateTopic(); }}
                                placeholder="Название — тема сразу отметится у этой задачи"
                                className="flex-1 px-2 py-1 text-sm border border-gray-300 rounded"
                                disabled={loading}
                            />
                            <button
                                onClick={handleCreateTopic}
                                title="Создать тему"
                                className="p-1 bg-green-100 hover:bg-green-200 rounded text-green-700 disabled:opacity-50"
                                disabled={!newTopicTitle.trim() || loading}
                            >
                                <Plus size={16} />
                            </button>
                        </div>
                        {createError && <div className="mt-1 text-xs text-red-600">{createError}</div>}
                    </div>
                    {categories && (
                        <div className="pt-2">
                            {renderTopicCategory('Сиротские темы', categories.orphaned)}
                            {renderTopicCategory('Текущий уровень', categories.current_level)}
                            {renderTopicCategory('Другие уровни вариации', categories.same_variation)}
                            {renderTopicCategory('Другие вариации задачи', categories.same_task)}
                            {renderTopicCategory('Другие задачи', categories.other)}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
