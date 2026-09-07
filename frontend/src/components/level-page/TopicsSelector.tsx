'use client'

import { useState, useEffect, useMemo, useRef } from 'react';
import { ChevronDown, Plus } from 'lucide-react';
import { getCategorizedTopics, getProblemTopics, updateProblemTopics, CategorizedTopics } from '@/lib/utils/api';

interface Topic {
    id: number;
    title: string;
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
    const [loading, setLoading] = useState(false);

    const onTopicsChangeRef = useRef(onTopicsChange);
    onTopicsChangeRef.current = onTopicsChange;

    const titleMap = useMemo(() => {
        const map = new Map<number, string>();
        if (categories) {
            [
                ...categories.orphaned,
                ...categories.current_level,
                ...categories.same_variation,
                ...categories.same_task,
                ...categories.other,
            ].forEach(t => map.set(t.id, t.title));
        }
        return map;
    }, [categories]);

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
                const map = new Map<number, string>();
                [
                    ...cats.orphaned,
                    ...cats.current_level,
                    ...cats.same_variation,
                    ...cats.same_task,
                    ...cats.other,
                ].forEach(t => map.set(t.id, t.title));
                emitSelected(selected, map);
            }
        };
        loadData();
        return () => { cancelled = true; };
    }, [taskId, variationOrder, level, problemId]);

    const handleToggleTopic = async (topicId: number) => {
        const newSelected = new Set(selectedTopics);
        if (newSelected.has(topicId)) {
            newSelected.delete(topicId);
        } else {
            newSelected.add(topicId);
        }
        setSelectedTopics(newSelected);
        emitSelected(newSelected, titleMap);

        setLoading(true);
        const success = await updateProblemTopics(problemId, Array.from(newSelected));
        if (success) {
            onUpdate?.();
        }
        setLoading(false);
    };

    const renderTopicCategory = (title: string, topics: Topic[]) => {
        if (topics.length === 0) return null;
        return (
            <div key={title} className="mb-3">
                <div className="text-xs font-semibold text-gray-500 uppercase px-2 py-1">{title}</div>
                {topics.map(topic => (
                    <label key={topic.id} className="flex items-center gap-2 px-2 py-1.5 hover:bg-gray-100 cursor-pointer">
                        <input
                            type="checkbox"
                            checked={selectedTopics.has(topic.id)}
                            onChange={() => handleToggleTopic(topic.id)}
                            className="w-4 h-4"
                        />
                        <span className="text-sm flex-1">{topic.title}</span>
                    </label>
                ))}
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
                <div className="absolute top-full left-0 mt-1 bg-white border border-gray-300 rounded shadow-lg z-50 w-64 max-h-96 overflow-y-auto">
                    {categories && (
                        <>
                            {renderTopicCategory('Сиротские темы', categories.orphaned)}
                            {renderTopicCategory('Текущий уровень', categories.current_level)}
                            {renderTopicCategory('Другие уровни вариации', categories.same_variation)}
                            {renderTopicCategory('Другие вариации задачи', categories.same_task)}
                            {renderTopicCategory('Другие задачи', categories.other)}
                        </>
                    )}
                    <div className="border-t p-2">
                        <div className="text-xs font-semibold text-gray-500 uppercase mb-2">Новая тема</div>
                        <div className="flex gap-1">
                            <input
                                type="text"
                                value={newTopicTitle}
                                onChange={(e) => setNewTopicTitle(e.target.value)}
                                placeholder="Название"
                                className="flex-1 px-2 py-1 text-sm border border-gray-300 rounded"
                                disabled={loading}
                            />
                            <button
                                onClick={() => {
                                    // TODO: Implement add new topic
                                    setNewTopicTitle('');
                                }}
                                className="p-1 bg-green-100 hover:bg-green-200 rounded text-green-700 disabled:opacity-50"
                                disabled={!newTopicTitle.trim() || loading}
                            >
                                <Plus size={16} />
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
