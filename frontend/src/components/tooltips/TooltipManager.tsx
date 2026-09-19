'use client';

import { useMemo, useState } from 'react';
import { EyeOff, Trash2 } from 'lucide-react';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import { useProgressStore } from '@/lib/stores/useProgressStore';
import { TooltipSubject, entryKey, useTooltipStore } from '@/lib/stores/useTooltipStore';
import { TooltipSubjectType } from '@/lib/utils/api';
import { useTaskConfigStore } from '@/lib/stores/useTaskConfigStore';
import {
    SUBJECT_LABELS,
    groupSubject,
    resolveSubject,
    taskSubject,
    topicSubject,
    variationSubject,
} from '@/lib/utils/tooltips';
import TooltipCard from './TooltipCard';

const TYPE_ORDER: TooltipSubjectType[] = ['group', 'task', 'variation', 'topic'];

interface ManagerRow {
    subject: TooltipSubject;
    exists: boolean;
}

export default function TooltipManager() {
    const isTeacher = useAuthStore((s) => s.user?.role === 'teacher');
    const completionData = useProgressStore((s) => s.completionData);
    const configuredGroups = useTaskConfigStore((s) => s.groups);
    const entries = useTooltipStore((s) => s.entries);
    const remove = useTooltipStore((s) => s.remove);

    const [selectedKey, setSelectedKey] = useState<string | null>(null);
    const [editing, setEditing] = useState(false);
    const [typeFilter, setTypeFilter] = useState<TooltipSubjectType | 'all'>('all');
    const [search, setSearch] = useState('');

    const rows = useMemo<ManagerRow[]>(() => {
        const collected: ManagerRow[] = [];
        const seen = new Set<string>();

        const push = (subject: TooltipSubject, exists: boolean) => {
            const key = entryKey(subject.type, subject.key);
            if (seen.has(key)) return;
            seen.add(key);
            collected.push({ subject, exists });
        };

        configuredGroups.forEach((group) => {
            push(groupSubject(group.slug, group.title, group.type), true);
            group.tasks.forEach((task) => {
                push(taskSubject(task.id, completionData?.tasks?.[task.id]?.title || task.title), true);
            });
        });

        Object.entries(completionData?.tasks || {}).forEach(([taskId, task]) => {
            push(taskSubject(taskId, task.title), true);
            Object.entries(task.variations || {}).forEach(([variationOrder, variation]) => {
                if (variation.id != null) {
                    push(variationSubject(variation.id, taskId, variationOrder, variation.title, task.variations), true);
                }
                Object.values(variation.levels || {}).forEach((level) => {
                    Object.values(level.topics || {}).forEach((topic) => {
                        if (topic.id != null) {
                            push(topicSubject(topic.id, taskId, variationOrder, topic.title, task.variations), true);
                        }
                    });
                });
            });
        });

        Object.keys(entries).forEach((key) => {
            if (seen.has(key)) return;
            const separator = key.indexOf(':');
            const type = key.slice(0, separator) as TooltipSubjectType;
            const subjectId = key.slice(separator + 1);
            if (!TYPE_ORDER.includes(type)) return;
            push(resolveSubject(type, subjectId, completionData).subject, false);
        });

        return collected;
    }, [completionData, entries, configuredGroups]);

    const visibleRows = useMemo(() => {
        const query = search.trim().toLowerCase();
        return rows
            .filter((row) => (typeFilter === 'all' ? true : row.subject.type === typeFilter))
            .filter((row) => (isTeacher ? true : Boolean(entries[entryKey(row.subject.type, row.subject.key)])))
            .filter((row) => (query ? row.subject.title.toLowerCase().includes(query) : true))
            .sort((a, b) => {
                const byType = TYPE_ORDER.indexOf(a.subject.type) - TYPE_ORDER.indexOf(b.subject.type);
                if (byType !== 0) return byType;
                return a.subject.title.localeCompare(b.subject.title, 'ru');
            });
    }, [rows, typeFilter, search, isTeacher, entries]);

    const selected = visibleRows.find(
        (row) => entryKey(row.subject.type, row.subject.key) === selectedKey,
    ) ?? null;

    const handleSelect = (row: ManagerRow) => {
        setSelectedKey(entryKey(row.subject.type, row.subject.key));
        setEditing(false);
    };

    const handleDeleteOrphan = async (row: ManagerRow) => {
        if (!window.confirm('Удалить подсказку без объекта?')) return;
        await remove(row.subject);
        if (entryKey(row.subject.type, row.subject.key) === selectedKey) setSelectedKey(null);
    };

    const filterButton = (value: TooltipSubjectType | 'all', label: string) => (
        <button
            key={value}
            onClick={() => setTypeFilter(value)}
            className={`font-content px-[10px] py-[4px] rounded-[8px] ${
                typeFilter === value ? 'bg-gray-800 text-white' : 'bg-gray-100 hover:bg-gray-200'
            }`}
        >
            {label}
        </button>
    );

    return (
        <div className="flex gap-[20px] items-start">
            <div className="w-[420px] shrink-0 flex flex-col gap-[10px]">
                <div className="flex flex-wrap gap-[6px]">
                    {filterButton('all', 'Все')}
                    {TYPE_ORDER.map((type) => filterButton(type, SUBJECT_LABELS[type]))}
                </div>
                <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Поиск по названию"
                    className="font-content px-[10px] py-[6px] rounded-[8px] border-2 border-gray-200 outline-none focus:border-gray-400"
                />
                <div className="flex flex-col gap-[6px] max-h-[70vh] overflow-y-auto pr-[4px]">
                    {visibleRows.length === 0 && (
                        <div className="font-content text-[var(--text-muted)]">Ничего не найдено</div>
                    )}
                    {visibleRows.map((row) => {
                        const key = entryKey(row.subject.type, row.subject.key);
                        const entry = entries[key];
                        return (
                            <div
                                key={key}
                                onClick={() => handleSelect(row)}
                                className={`type-${row.subject.taskType} cursor-pointer rounded-[10px] px-[10px] py-[8px] border-2 flex items-center gap-[8px] ${
                                    key === selectedKey ? 'border-gray-800' : 'border-gray-200'
                                }`}
                                style={{ backgroundColor: entry ? 'var(--type-color-light)' : 'var(--bg-light)' }}
                            >
                                <span className="font-muted text-[var(--text-muted)] w-[105px] shrink-0">
                                    {row.subject.label}
                                </span>
                                <span className="font-content flex-1 min-w-0 truncate">{row.subject.title}</span>
                                {entry?.isHidden && <EyeOff size={15} className="text-gray-500 shrink-0" />}
                                {!row.exists && (
                                    <span className="font-muted text-red-500 shrink-0">объект не найден</span>
                                )}
                                {!row.exists && isTeacher && (
                                    <button
                                        onClick={(e) => { e.stopPropagation(); handleDeleteOrphan(row); }}
                                        title="Удалить подсказку"
                                        className="p-1 rounded-[6px] hover:bg-gray-100 shrink-0"
                                    >
                                        <Trash2 size={15} />
                                    </button>
                                )}
                                {!entry && row.exists && (
                                    <span className="font-muted text-[var(--text-muted)] shrink-0">нет</span>
                                )}
                            </div>
                        );
                    })}
                </div>
            </div>

            <div className="flex-1 min-w-0 max-w-[560px]">
                {selected ? (
                    <TooltipCard
                        subject={selected.subject}
                        editing={editing}
                        onEditingChange={setEditing}
                    />
                ) : (
                    <div className="font-content text-[var(--text-muted)]">
                        Выберите объект слева, чтобы посмотреть подсказку
                    </div>
                )}
            </div>
        </div>
    );
}
