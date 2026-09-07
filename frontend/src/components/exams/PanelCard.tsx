'use client'

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Pencil, Trash2, Plus, ChevronUp, ChevronDown, Eye, EyeOff, Check, X } from 'lucide-react';
import {
    TestPanel,
    TestRow,
    renameTestPanel,
    deleteTestPanel,
    createTest,
    renameTest,
    deleteTest,
    setTestHidden,
    moveTest,
} from '@/lib/utils/api';

function InlineEdit({
    value,
    isTeacher,
    onSave,
    textClass = '',
    inputClass = '',
    href,
}: {
    value: string;
    isTeacher: boolean;
    onSave: (v: string) => void;
    textClass?: string;
    inputClass?: string;
    href?: string;
}) {
    const [editing, setEditing] = useState(false);
    const [draft, setDraft] = useState(value);
    const inputRef = useRef<HTMLInputElement>(null);

    useEffect(() => setDraft(value), [value]);
    useEffect(() => {
        if (editing) inputRef.current?.focus();
    }, [editing]);

    const commit = () => {
        const v = draft.trim();
        setEditing(false);
        if (v && v !== value) onSave(v);
        else setDraft(value);
    };

    if (editing) {
        return (
            <span className="inline-flex items-center gap-1">
                <input
                    ref={inputRef}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter') commit();
                        if (e.key === 'Escape') { setDraft(value); setEditing(false); }
                    }}
                    className={`border border-gray-300 rounded px-1.5 py-0.5 text-sm ${inputClass}`}
                />
                <button onClick={commit} className="text-green-600 hover:text-green-700"><Check size={14} /></button>
                <button onClick={() => { setDraft(value); setEditing(false); }} className="text-gray-400 hover:text-gray-600"><X size={14} /></button>
            </span>
        );
    }

    return (
        <span className={`inline-flex items-center gap-1 ${textClass}`}>
            {href ? (
                <Link href={href} className="hover:underline hover:text-[#16345b]">{value}</Link>
            ) : (
                value
            )}
            {isTeacher && (
                <button onClick={() => setEditing(true)} className="text-gray-400 hover:text-gray-700">
                    <Pencil size={13} />
                </button>
            )}
        </span>
    );
}

function Badge({ value, variant }: { value: string; variant: 'solved' | 'average' | 'your' | 'empty' }) {
    const styles: Record<string, string> = {
        solved: 'bg-gray-200 text-gray-600',
        average: 'bg-orange-400 text-white',
        your: 'bg-green-400 text-white',
        empty: 'bg-gray-100 text-gray-400',
    };
    return (
        <span className={`inline-flex items-center justify-center min-w-[34px] px-2 py-0.5 rounded text-sm font-medium ${styles[variant]}`}>
            {value}
        </span>
    );
}

export default function PanelCard({
    panel,
    isTeacher,
    onReload,
}: {
    panel: TestPanel;
    isTeacher: boolean;
    onReload: () => void;
}) {
    const [adding, setAdding] = useState(false);
    const [newTitle, setNewTitle] = useState('');

    const handleAddTest = async () => {
        const title = newTitle.trim();
        if (!title) return;
        await createTest(panel.id, title);
        setNewTitle('');
        setAdding(false);
        onReload();
    };

    return (
        <div className="bg-white rounded-xl border border-gray-200 p-4">
            <div className="flex items-center justify-between gap-2 mb-3">
                <h2 className="font-semibold text-gray-800 flex-1 text-center">
                    <InlineEdit
                        value={panel.title}
                        isTeacher={isTeacher}
                        onSave={async (v) => { await renameTestPanel(panel.id, v); onReload(); }}
                    />
                </h2>
                {isTeacher && (
                    <div className="flex items-center gap-1 shrink-0">
                        <button
                            onClick={async () => {
                                if (confirm(`Удалить панель «${panel.title}» со всеми тестами?`)) {
                                    await deleteTestPanel(panel.id);
                                    onReload();
                                }
                            }}
                            title="Удалить панель"
                            className="p-1 rounded hover:bg-red-50 text-red-500"
                        >
                            <Trash2 size={15} />
                        </button>
                    </div>
                )}
            </div>

            {panel.tests.length > 0 && (
                <table className="w-full border-collapse">
                    <thead>
                        <tr className="text-[11px] text-gray-400 align-bottom">
                            <th />
                            <th className="font-normal px-1 pb-1 text-center">Решило<br />учеников</th>
                            <th className="font-normal px-1 pb-1 text-center">Средний<br />балл</th>
                            <th className="font-normal px-1 pb-1 text-center">Твой<br />результат</th>
                            {isTeacher && <th />}
                        </tr>
                    </thead>
                    <tbody>
                        {panel.tests.map((test, idx) => (
                            <TestRowView
                                key={test.id}
                                test={test}
                                isTeacher={isTeacher}
                                canMoveUp={idx > 0}
                                canMoveDown={idx < panel.tests.length - 1}
                                onReload={onReload}
                            />
                        ))}
                    </tbody>
                </table>
            )}

            {panel.tests.length === 0 && !isTeacher && (
                <div className="text-gray-400 text-sm italic text-center py-2">Нет вариантов</div>
            )}

            {isTeacher && (
                <div className="mt-3">
                    {adding ? (
                        <div className="flex items-center gap-1">
                            <input
                                autoFocus
                                value={newTitle}
                                onChange={(e) => setNewTitle(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') handleAddTest();
                                    if (e.key === 'Escape') { setNewTitle(''); setAdding(false); }
                                }}
                                placeholder="Название варианта"
                                className="flex-1 border border-gray-300 rounded px-2 py-1 text-sm"
                            />
                            <button onClick={handleAddTest} className="text-green-600 hover:text-green-700"><Check size={16} /></button>
                            <button onClick={() => { setNewTitle(''); setAdding(false); }} className="text-gray-400 hover:text-gray-600"><X size={16} /></button>
                        </div>
                    ) : (
                        <button
                            onClick={() => setAdding(true)}
                            className="w-full flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg border-2 border-dashed border-gray-300 text-gray-500 hover:border-green-400 hover:text-green-600 text-sm"
                        >
                            <Plus size={15} /> Вариант
                        </button>
                    )}
                </div>
            )}
        </div>
    );
}

function TestRowView({
    test,
    isTeacher,
    canMoveUp,
    canMoveDown,
    onReload,
}: {
    test: TestRow;
    isTeacher: boolean;
    canMoveUp: boolean;
    canMoveDown: boolean;
    onReload: () => void;
}) {
    return (
        <tr className="border-t border-gray-100" style={{ opacity: test.is_hidden ? 0.5 : 1 }}>
            <td className="py-1.5 pr-2 text-sm text-gray-700">
                <InlineEdit
                    value={test.title}
                    isTeacher={isTeacher}
                    href={`/exams/${test.id}`}
                    onSave={async (v) => { await renameTest(test.id, v); onReload(); }}
                />
            </td>
            <td className="py-1.5 px-1 text-center">
                <Badge value={String(test.solvedCount)} variant={test.solvedCount > 0 ? 'solved' : 'empty'} />
            </td>
            <td className="py-1.5 px-1 text-center">
                <Badge value={test.averageScore != null ? String(test.averageScore) : '—'} variant={test.averageScore != null ? 'average' : 'empty'} />
            </td>
            <td className="py-1.5 px-1 text-center">
                <Badge value={test.yourScore != null ? String(test.yourScore) : '—'} variant={test.yourScore != null ? 'your' : 'empty'} />
            </td>
            {isTeacher && (
                <td className="py-1.5 pl-1">
                    <div className="flex items-center gap-0.5">
                        <button
                            onClick={async () => { await setTestHidden(test.id, !test.is_hidden); onReload(); }}
                            title={test.is_hidden ? 'Показать студентам' : 'Скрыть от студентов'}
                            className="p-1 rounded hover:bg-gray-100 text-gray-500"
                        >
                            {test.is_hidden ? <EyeOff size={14} /> : <Eye size={14} />}
                        </button>
                        <button
                            onClick={async () => { await moveTest(test.id, 'up'); onReload(); }}
                            disabled={!canMoveUp}
                            title="Выше"
                            className="p-1 rounded hover:bg-gray-100 text-gray-500 disabled:opacity-30"
                        >
                            <ChevronUp size={14} />
                        </button>
                        <button
                            onClick={async () => { await moveTest(test.id, 'down'); onReload(); }}
                            disabled={!canMoveDown}
                            title="Ниже"
                            className="p-1 rounded hover:bg-gray-100 text-gray-500 disabled:opacity-30"
                        >
                            <ChevronDown size={14} />
                        </button>
                        <button
                            onClick={async () => {
                                if (confirm(`Удалить вариант «${test.title}»?`)) {
                                    await deleteTest(test.id);
                                    onReload();
                                }
                            }}
                            title="Удалить"
                            className="p-1 rounded hover:bg-red-50 text-red-500"
                        >
                            <Trash2 size={14} />
                        </button>
                    </div>
                </td>
            )}
        </tr>
    );
}
