'use client'

import { useState } from 'react';
import { Plus, Trash2, ChevronLeft, ChevronRight } from 'lucide-react';
import {
    SlideGroup,
    createSlideGroup,
    updateSlideGroup,
    moveSlideGroup,
    deleteSlideGroup,
} from '@/lib/utils/api';
import { SLIDE_GROUP_COLORS } from '@/lib/utils/slideGroups';

export default function SlideGroupsEditor({
    groups,
    onReload,
}: {
    groups: SlideGroup[];
    onReload: () => void;
}) {
    const [titles, setTitles] = useState<Record<number, string>>({});
    const [colors, setColors] = useState<Record<number, string>>({});
    const [error, setError] = useState('');

    const titleOf = (group: SlideGroup) => titles[group.id] ?? group.title;
    const colorOf = (group: SlideGroup) => colors[group.id] ?? group.color;

    const saveTitle = async (group: SlideGroup) => {
        const title = titleOf(group).trim();
        setTitles((prev) => {
            const next = { ...prev };
            delete next[group.id];
            return next;
        });
        if (!title || title === group.title) return;
        if (!(await updateSlideGroup(group.id, { title }))) {
            setError('Не удалось сохранить название группы');
            return;
        }
        setError('');
        onReload();
    };

    const saveColor = async (group: SlideGroup) => {
        const color = colorOf(group);
        setColors((prev) => {
            const next = { ...prev };
            delete next[group.id];
            return next;
        });
        if (color === group.color) return;
        await updateSlideGroup(group.id, { color });
        onReload();
    };

    const add = async () => {
        const color = SLIDE_GROUP_COLORS[groups.length % SLIDE_GROUP_COLORS.length];
        await createSlideGroup('Новая группа', color);
        onReload();
    };

    const move = async (group: SlideGroup, direction: 'up' | 'down') => {
        await moveSlideGroup(group.id, direction);
        onReload();
    };

    const remove = async (group: SlideGroup) => {
        await deleteSlideGroup(group.id);
        onReload();
    };

    const btn = 'p-1.5 rounded-lg flex items-center justify-center';

    return (
        <div className="mb-6 rounded-[10px] border border-gray-200 bg-white p-[14px]">
            <div className="flex items-center justify-between mb-3">
                <h2 className="text-base font-semibold">Группы слайдов</h2>
                <button
                    onClick={add}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-sm text-gray-700"
                >
                    <Plus size={16} /> Группа
                </button>
            </div>
            {error && <div className="mb-2 text-sm text-red-600">{error}</div>}
            {groups.length === 0 ? (
                <div className="text-gray-400 text-sm italic">Групп пока нет</div>
            ) : (
                <div className="flex flex-wrap gap-2">
                    {groups.map((group, index) => (
                        <div
                            key={group.id}
                            className="flex items-center gap-1 rounded-lg border-2 bg-gray-50 pl-2 pr-1 py-1"
                            style={{ borderColor: colorOf(group) }}
                        >
                            <input
                                type="color"
                                value={colorOf(group)}
                                onChange={(e) => setColors((prev) => ({ ...prev, [group.id]: e.target.value }))}
                                onBlur={() => saveColor(group)}
                                title="Цвет группы"
                                className="w-6 h-6 rounded cursor-pointer bg-transparent"
                            />
                            <input
                                value={titleOf(group)}
                                onChange={(e) => setTitles((prev) => ({ ...prev, [group.id]: e.target.value }))}
                                onBlur={() => saveTitle(group)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') e.currentTarget.blur();
                                }}
                                className="w-[160px] bg-transparent text-sm px-1 py-0.5 rounded focus:outline-none focus:bg-white"
                            />
                            <button
                                onClick={() => move(group, 'up')}
                                disabled={index === 0}
                                title="Переместить раньше"
                                className={`${btn} bg-gray-100 hover:bg-gray-200 text-gray-700 disabled:opacity-30 disabled:cursor-default`}
                            >
                                <ChevronLeft size={14} />
                            </button>
                            <button
                                onClick={() => move(group, 'down')}
                                disabled={index === groups.length - 1}
                                title="Переместить позже"
                                className={`${btn} bg-gray-100 hover:bg-gray-200 text-gray-700 disabled:opacity-30 disabled:cursor-default`}
                            >
                                <ChevronRight size={14} />
                            </button>
                            <button
                                onClick={() => remove(group)}
                                title="Удалить группу"
                                className={`${btn} bg-red-50 hover:bg-red-100 text-red-600`}
                            >
                                <Trash2 size={14} />
                            </button>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
