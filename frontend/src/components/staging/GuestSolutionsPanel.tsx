'use client';

import { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import { SolutionPagesEditor, pageShape, pagesForSave, toEditablePages, type EditablePage } from '@/components/theory/SolutionPages';
import { fetchGuestSolutions, saveGuestSolutions, uploadGuestSolutionImage, uploadGuestSolutionSpreadsheet, type GuestSolutions } from '@/lib/utils/api';
import { FileTiles } from '@/components/level-page/SolutionPanel';
import { GUEST_SOLUTIONS_BASE } from '@/lib/utils/solutions';
import { registerLeaveGuard } from '@/lib/utils/leaveGuard';

const CodeEditor = dynamic(() => import('@/components/level-page/CodeEditor'), { ssr: false });

const MAX_CODE = 10;

const shapeOf = (code: string[], pages: EditablePage[], sheets: string[]) => JSON.stringify([code, pageShape(pages), sheets]);

export default function GuestSolutionsPanel() {
    const [saved, setSaved] = useState<GuestSolutions | null>(null);
    const [code, setCode] = useState<string[]>([]);
    const [pages, setPages] = useState<EditablePage[]>([]);
    const [sheets, setSheets] = useState<string[]>([]);
    const [uploading, setUploading] = useState(false);
    const [savedShape, setSavedShape] = useState('');
    const [epoch, setEpoch] = useState(0);
    const [error, setError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [done, setDone] = useState(false);

    const adopt = (value: GuestSolutions) => {
        const nextCode = value.code.length ? value.code : [''];
        const nextPages = toEditablePages(value.analytical);
        setSaved(value);
        setCode(nextCode);
        setPages(nextPages);
        setSheets(value.spreadsheet);
        setSavedShape(shapeOf(nextCode, nextPages, value.spreadsheet));
        setEpoch((n) => n + 1);
    };

    useEffect(() => {
        let active = true;
        fetchGuestSolutions().then((value) => {
            if (!active) return;
            if (value == null) setError('Не удалось загрузить решения пробного аккаунта');
            else adopt(value);
        });
        return () => { active = false; };
    }, []);

    const changed = saved !== null && shapeOf(code, pages, sheets) !== savedShape;
    const changedRef = useRef(changed);
    changedRef.current = changed;
    useEffect(() => registerLeaveGuard(() => changedRef.current), []);

    const touch = () => {
        setError(null);
        setDone(false);
    };

    const editCode = (index: number, value: string) => {
        touch();
        setCode((list) => list.map((item, i) => (i === index ? value : item)));
    };

    const save = async () => {
        setSaving(true);
        touch();
        const result = await saveGuestSolutions({ code, analytical: pagesForSave(pages).map(({ html, board }) => ({ html, ...(board ? { board } : {}) })), spreadsheet: sheets });
        setSaving(false);
        if (!result.ok) {
            setError(result.error);
            return;
        }
        adopt(result.data);
        setDone(true);
    };

    const uploadSheets = async (files: FileList | null) => {
        if (!files?.length) return;
        touch();
        setUploading(true);
        for (const file of Array.from(files)) {
            const result = await uploadGuestSolutionSpreadsheet(file);
            if (result.ok) setSheets((list) => [...list, result.data]);
            else setError(`${file.name}: ${result.error}`);
        }
        setUploading(false);
    };

    const moveSheet = (from: number, to: number) => {
        touch();
        setSheets((list) => {
            const next = [...list];
            next.splice(to, 0, ...next.splice(from, 1));
            return next;
        });
    };

    const revert = () => {
        if (saved) adopt(saved);
        touch();
    };

    return (
        <div className="p-6 max-w-5xl mx-auto">
            <h1 className="text-2xl font-bold text-gray-800">Решения для пробного аккаунта</h1>
            <p className="text-sm text-gray-500 mt-0.5 max-w-3xl">
                Гость никогда не видит настоящих эталонных решений: после ответа на любую задачу и в разборе
                пробников ему показываются эти. Они одни на все задачи и меняются сразу, без публикации.
                Пустой код не показывается.
            </p>

            {saved === null ? (
                !error && <div className="flex justify-center py-10 text-gray-400"><Loader2 size={20} className="animate-spin" /></div>
            ) : (
                <div className="mt-5 flex flex-col gap-6">
                    <section data-e2e="guest-code">
                        <h3 className="font-bold mb-2">Решение кодом</h3>
                        <div className="flex flex-col gap-3">
                            {code.map((value, index) => (
                                <div key={index} className="rounded-lg border border-gray-200 bg-gray-50 p-3">
                                    <div className="flex items-center mb-2">
                                        <span className="text-sm font-semibold text-gray-700 mr-auto">
                                            {code.length > 1 ? `Решение ${index + 1}` : 'Код'}
                                        </span>
                                        {code.length > 1 && (
                                            <button
                                                type="button"
                                                aria-label={`Удалить решение ${index + 1}`}
                                                onClick={() => { touch(); setCode((list) => list.filter((_, i) => i !== index)); }}
                                                className="p-1 rounded hover:bg-gray-200 text-gray-600"
                                            >
                                                <Trash2 size={16} />
                                            </button>
                                        )}
                                    </div>
                                    <div className="rounded-md overflow-hidden border border-gray-200 bg-white">
                                        <CodeEditor value={value} onChange={(next) => editCode(index, next)} readOnly={false} height="auto" />
                                    </div>
                                </div>
                            ))}
                        </div>
                        {code.length < MAX_CODE && (
                            <button
                                type="button"
                                onClick={() => { touch(); setCode((list) => [...list, '']); }}
                                className="mt-2 px-3 py-1.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-100 text-sm text-gray-700 flex items-center gap-1.5"
                            >
                                <Plus size={16} /> Ещё решение кодом
                            </button>
                        )}
                    </section>

                    <SolutionPagesEditor
                        key={epoch}
                        title="Аналитическое решение"
                        pages={pages}
                        onChange={(next) => { touch(); setPages(next); }}
                        uploadImage={uploadGuestSolutionImage}
                    />

                    <section data-e2e="guest-spreadsheets">
                        <h3 className="font-bold mb-2">Электронные таблицы</h3>
                        <FileTiles
                            type="spreadsheet"
                            files={sheets}
                            viewOnly={uploading || saving}
                            accept=".xlsx,.xls,.csv,.ods"
                            fileUrl={(name) => `${GUEST_SOLUTIONS_BASE}/${name}`}
                            onUpload={uploadSheets}
                            onDelete={(name) => { touch(); setSheets((list) => list.filter((other) => other !== name)); }}
                            onReorder={moveSheet}
                        />
                    </section>

                    <div className="flex items-center gap-3">
                        <button
                            type="button"
                            onClick={save}
                            disabled={!changed || saving || uploading}
                            className="px-3 py-1.5 rounded-lg bg-green-600 hover:bg-green-700 text-white text-sm font-semibold disabled:opacity-50 flex items-center gap-1.5"
                        >
                            {saving && <Loader2 size={14} className="animate-spin" />}
                            Сохранить
                        </button>
                        <button
                            type="button"
                            onClick={revert}
                            disabled={!changed || saving}
                            className="px-3 py-1.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-100 text-sm text-gray-700 disabled:opacity-50"
                        >
                            Вернуть
                        </button>
                        {done && <span className="text-sm text-green-700">Сохранено</span>}
                    </div>
                </div>
            )}
            {error && <div className="mt-3 text-sm text-red-600">{error}</div>}
        </div>
    );
}
