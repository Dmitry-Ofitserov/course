'use client'

import { AttemptData, ConditionFile } from "@/lib/utils/level"
import { taskAnswersCount, taskTypeOf } from "@/lib/utils/tasks";
import { useAuthStore } from "@/lib/stores/useAuthStore";
import { useStagingStore } from "@/lib/stores/useStagingStore";
import { saveVariationContent, uploadContentFile, uploadConditionFile, cleanupContentFiles, type VariationContent } from "@/lib/utils/api";
import { useEffect, useRef, useState } from "react";
import dynamic from 'next/dynamic';
import { Pencil, Save, X, Plus, Paperclip, BookOpenCheck } from 'lucide-react';
import MathHtml from '@/components/MathHtml';
import RichPageEditor, { editorHtml } from '@/components/editor/RichPageEditor';
import SolutionPages, { SolutionPagesEditor, pagesForSave, toEditablePages, type EditablePage } from '@/components/theory/SolutionPages';
import { pagesHtml, type AnalyticalPage } from '@/lib/utils/richPage';
import ConditionFiles, { conditionFileIcon } from '@/components/ConditionFiles';
import { useAnswerCounts } from '@/lib/stores/useAnswerCounts';
import CopyGuard, { useCopyLocked } from '@/components/CopyGuard';

const CodeEditor = dynamic(() => import('./CodeEditor'), { ssr: false });

const API_URL = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8000';
const DRAFT_FIRST = 'Сначала откройте черновик — иначе правка перезапишет его';

const CONDITION_FILE_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

function conditionFileLabel(file: ConditionFile, index: number, count: number): string {
    if (!file.base) return file.name;
    const suffix = count > 1 && index < CONDITION_FILE_LETTERS.length ? `.${CONDITION_FILE_LETTERS[index]}` : '';
    return `${file.base}${suffix}${file.ext ?? ''}`;
}

const DescriptionTab = ({ content }: { content: { text: string; files: ConditionFile[] } }) => (
    <>
        <MathHtml html={content.text} />
        <ConditionFiles files={content.files} />
    </>
);

const ANALYTICAL_BASE = `${API_URL}/uploads/correct-solutions/analytical`;

const AnalyticalTab = ({ content }: { content: AnalyticalPage[] }) => (
    <SolutionPages pages={pagesHtml(content, ANALYTICAL_BASE)} />
);

const SpreadsheetTab = ({ content }: { content: string[] }) => (
    <div className="space-y-2">
        {content.map((filename, idx) => (
            <a
                key={idx}
                href={`${API_URL}/uploads/correct-solutions/spreadsheet/${filename}`}
                download
                className="flex items-center gap-2 p-3 bg-gray-100 rounded hover:bg-gray-200 transition-colors"
            >
                <span className="text-xl">📊</span>
                <span className="flex-1">{filename}</span>
            </a>
        ))}
    </div>
);

const CodeTab = ({ content }: { content: string }) => {
    const locked = useCopyLocked();
    return (
        <CopyGuard locked={locked}>
            <CodeEditor value={content} onChange={() => {}} readOnly height="auto" />
        </CopyGuard>
    );
};

const tabComponents = {
    description: DescriptionTab,
    code: CodeTab,
    analytical: AnalyticalTab,
    spreadsheet: SpreadsheetTab,
}

function getIcon(type: string) {
    switch (type) {
        case 'description':
            return <svg width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M8.5 17.5H15.5V16.5H8.5V17.5ZM8.5 13.5H15.5V12.5H8.5V13.5ZM6.6155 21C6.15517 21 5.77083 20.8458 5.4625 20.5375C5.15417 20.2292 5 19.8448 5 19.3845V4.6155C5 4.15517 5.15417 3.77083 5.4625 3.4625C5.77083 3.15417 6.15517 3 6.6155 3H14.5L19 7.5V19.3845C19 19.8448 18.8458 20.2292 18.5375 20.5375C18.2292 20.8458 17.8448 21 17.3845 21H6.6155ZM14 8V4H6.6155C6.4615 4 6.32042 4.06408 6.19225 4.19225C6.06408 4.32042 6 4.4615 6 4.6155V19.3845C6 19.5385 6.06408 19.6796 6.19225 19.8078C6.32042 19.9359 6.4615 20 6.6155 20H17.3845C17.5385 20 17.6796 19.9359 17.8078 19.8078C17.9359 19.6796 18 19.5385 18 19.3845V8H14Z" fill="black"/></svg>;
        case 'analytical':
            return <svg xmlns="http://www.w3.org/2000/svg" height="24px" viewBox="0 -960 960 960" width="24px" fill="#000000"><path d="M80 0v-80h800V0H80Zm160-286.92h42.92l352-351.77-21.3-22.08-21.85-21.08-351.77 352v42.93Zm-40 40v-100l448.77-448.54q6.38-6.39 13.96-9.31 7.58-2.92 15.44-2.92 7.86 0 15.23 2.92t13.98 9.54l41.16 41.38q6.61 6.39 9.42 13.82 2.81 7.44 2.81 15.37 0 7.43-2.93 15.13-2.92 7.7-9.3 14.07L300-246.92H200Z"/></svg>;
        case 'spreadsheet':
            return <span className="text-[18px]">📊</span>;
        case 'code':
            return <span className="text-[16px] font-mono font-bold">{'</>'}</span>;
        default:
            return null;
    }
}

type EditMode = 'condition' | 'solutions';

interface Baseline {
    text: string;
    answer: string[];
    files: string[];
    code: string[];
    analytical: string[];
    spreadsheet: string[];
}

function sameList(a: string[], b: string[]): boolean {
    return a.length === b.length && a.every((value, i) => value === b[i]);
}

export default function ProblemContent({
    taskId,
    currentAttemptData,
    onReload,
}: {
    taskId: number,
    currentAttemptData: AttemptData,
    onReload: () => void,
}) {
    const answerCounts = useAnswerCounts();
    const [ activeIndex, setActiveIndex ] = useState(0);
    const [ editing, setEditing ] = useState<EditMode | null>(null);
    const [ saving, setSaving ] = useState(false);
    const isTeacher = useAuthStore((s) => s.user?.role === 'teacher');

    const editorRef = useRef<HTMLDivElement>(null);
    const conditionInputRef = useRef<HTMLInputElement>(null);
    const sessionUploads = useRef<{ analytical: string[]; spreadsheet: string[]; condition: string[] }>({ analytical: [], spreadsheet: [], condition: [] });
    const baseline = useRef<Baseline | null>(null);
    const [ answer, setAnswer ] = useState<string[]>([]);
    const [ code, setCode ] = useState<string[]>([]);
    const [ analytical, setAnalytical ] = useState<EditablePage[]>([]);
    const [ spreadsheet, setSpreadsheet ] = useState<string[]>([]);
    const [ conditionFiles, setConditionFiles ] = useState<ConditionFile[]>([]);

    const taskType = taskTypeOf(taskId);
    const content = currentAttemptData?.content;
    const solutionsData = content?.correctSolutions || {};
    const isSolved = isTeacher || (content?.correctAnswer?.length ?? 0) > 0;

    useEffect(() => {
        setActiveIndex(0);
        setEditing(null);
    }, [currentAttemptData]);

    useEffect(() => {
        if (editing === 'condition' && baseline.current) baseline.current.text = editorHtml(editorRef.current);
    }, [editing]);

    const startEditing = (mode: EditMode) => {
        const initial: Baseline = {
            text: '',
            answer: (content?.correctAnswer || []).map((v: any) => String(v)),
            files: (content?.files || []).map((f: ConditionFile) => f.filename),
            code: (solutionsData['code']?.content as string[]) || [],
            analytical: pagesHtml(solutionsData['analytical']?.content as AnalyticalPage[], ANALYTICAL_BASE),
            spreadsheet: (solutionsData['spreadsheet']?.content as string[]) || [],
        };
        baseline.current = initial;
        setAnswer(initial.answer);
        setCode(initial.code);
        setAnalytical(toEditablePages(initial.analytical));
        setSpreadsheet(initial.spreadsheet);
        setConditionFiles(content?.files || []);
        sessionUploads.current = { analytical: [], spreadsheet: [], condition: [] };
        setEditing(mode);
    };

    const discardUploads = async () => {
        const uploaded = sessionUploads.current;
        sessionUploads.current = { analytical: [], spreadsheet: [], condition: [] };
        if (currentAttemptData?.id && (uploaded.analytical.length || uploaded.spreadsheet.length || uploaded.condition.length)) {
            await cleanupContentFiles(currentAttemptData.id, uploaded);
        }
    };

    const cancelEditing = async () => {
        setEditing(null);
        await discardUploads();
    };

    const changes = (): VariationContent => {
        const base = baseline.current!;
        const patch: VariationContent = {};
        if (editing === 'condition') {
            const text = editorHtml(editorRef.current);
            if (text !== base.text) patch.text = text;
            if (!sameList(answer, base.answer)) {
                patch.answer = answer.map((a) => {
                    const t = a.trim();
                    return /^-?\d+$/.test(t) ? parseInt(t, 10) : a;
                });
            }
            const files = conditionFiles.map((f) => f.filename);
            if (!sameList(files, base.files)) patch.files = files;
        } else {
            const pages = analytical.map((page) => page.html);
            const pagesChanged = !sameList(pages, base.analytical);
            if (pagesChanged || !sameList(code, base.code) || !sameList(spreadsheet, base.spreadsheet)) {
                patch.solutions = {
                    analytical: pagesChanged ? pagesForSave(analytical) : (solutionsData['analytical']?.content as AnalyticalPage[]) || [],
                    spreadsheet,
                    code,
                };
            }
        }
        return patch;
    };

    const handleSave = async () => {
        if (!currentAttemptData?.id || !editing) return;
        if (editing === 'condition' && !answerFieldsFilled) return;

        const patch = changes();
        if (Object.keys(patch).length === 0) {
            await cancelEditing();
            return;
        }
        setSaving(true);
        const ok = await saveVariationContent(currentAttemptData.id, { ...patch, session_uploads: sessionUploads.current });
        setSaving(false);
        if (ok) {
            sessionUploads.current = { analytical: [], spreadsheet: [], condition: [] };
            setEditing(null);
            onReload();
        }
    };

    const uploadImage = async (file: File) => {
        if (!currentAttemptData?.id) return null;
        const filename = await uploadContentFile(currentAttemptData.id, 'analytical', file);
        if (!filename) return null;
        sessionUploads.current.analytical.push(filename);
        return `${ANALYTICAL_BASE}/${filename}`;
    };

    const addConditionFiles = async (files: FileList | null) => {
        if (!files || !currentAttemptData?.id) return;
        for (const file of Array.from(files)) {
            const uploaded = await uploadConditionFile(currentAttemptData.id, file);
            if (uploaded) {
                sessionUploads.current.condition.push(uploaded.filename);
                setConditionFiles((p) => [...p, uploaded]);
            }
        }
    };

    const addSpreadsheetFiles = async (files: FileList | null) => {
        if (!files || !currentAttemptData?.id) return;
        for (const file of Array.from(files)) {
            const filename = await uploadContentFile(currentAttemptData.id, 'spreadsheet', file);
            if (filename) {
                sessionUploads.current.spreadsheet.push(filename);
                setSpreadsheet((p) => [...p, filename]);
            }
        }
    };

    const tabsArray: Array<{ type: string; content: any }> = [
        { type: "description", content: { text: content?.text || "", files: content?.files || [] } },
    ];
    if (isSolved && solutionsData['analytical']?.content?.length > 0) {
        tabsArray.push({ type: "analytical", content: solutionsData['analytical'].content });
    }
    if (isSolved && solutionsData['spreadsheet']?.content?.length > 0) {
        tabsArray.push({ type: "spreadsheet", content: solutionsData['spreadsheet'].content });
    }
    if (isSolved && solutionsData['code']?.content) {
        solutionsData['code'].content.forEach((code: string) => {
            tabsArray.push({ type: "code", content: code });
        });
    }
    const safeIndex = activeIndex >= tabsArray.length ? 0 : activeIndex;
    const activeTab = tabsArray[safeIndex];
    const TabComponent = activeTab ? tabComponents[activeTab.type as keyof typeof tabComponents] : null;

    const canEdit = isTeacher && !!currentAttemptData?.id;
    const setContentView = useStagingStore((s) => s.setView);
    const contentViewMode = useStagingStore((s) => s.view);
    const hiddenDraft = !!currentAttemptData?.hasDraft && contentViewMode === 'live' && !editing;

    const answersCount = taskAnswersCount(taskId, answerCounts);
    const isTask25 = taskId === 25;
    const fieldsToCheck = isTask25 ? Math.min(2, answersCount) : answersCount;
    const answerFieldsFilled = Array.from({ length: fieldsToCheck }).every((_, i) => String(answer[i] ?? '').trim() !== '');

    return (
        <div className={`type-${taskType} common-container text-[#000] bg-[var(--bg-light)] rounded-[10px] prose max-w-none min-h-[30px] max-h-full flex flex-col overflow-hidden relative`}>
            {canEdit && (
                <div className="absolute top-2 right-2 z-20 flex gap-2">
                    {currentAttemptData?.hasDraft && !editing && (
                        <button
                            onClick={() => setContentView('draft')}
                            title="У этой задачи есть неопубликованные изменения — показать их"
                            className="px-3 py-1 rounded-lg bg-amber-100 border-2 border-amber-300 text-amber-900 text-sm font-semibold"
                        >
                            Есть черновик
                        </button>
                    )}
                    {editing && (
                        <button
                            onClick={cancelEditing}
                            className="px-3 py-1 rounded-lg bg-gray-200 hover:bg-gray-300 text-gray-800 text-sm font-semibold flex items-center gap-1"
                        >
                            <X size={16} /> Отмена
                        </button>
                    )}
                    {editing ? (
                        <button
                            onClick={handleSave}
                            disabled={saving || (editing === 'condition' && !answerFieldsFilled)}
                            className="px-3 py-1 rounded-lg text-white text-sm font-semibold flex items-center gap-1 disabled:opacity-60"
                            style={{ backgroundColor: 'var(--success)' }}
                        >
                            <Save size={16} /> {saving ? 'Сохранение...' : 'Сохранить'}
                        </button>
                    ) : (
                        <>
                            <button
                                onClick={() => startEditing('solutions')}
                                disabled={hiddenDraft}
                                title={hiddenDraft ? DRAFT_FIRST : 'Изменить решения: код, страницы аналитического решения и таблицы'}
                                className="px-3 py-1 rounded-lg text-white text-sm font-semibold flex items-center gap-1 disabled:opacity-60"
                                style={{ backgroundColor: 'var(--type-color-dark)' }}
                            >
                                <BookOpenCheck size={16} /> Решения
                            </button>
                            <button
                                onClick={() => startEditing('condition')}
                                disabled={hiddenDraft}
                                title={hiddenDraft ? DRAFT_FIRST : 'Изменить условие, ответ и файлы условия'}
                                className="px-3 py-1 rounded-lg text-white text-sm font-semibold flex items-center gap-1 disabled:opacity-60"
                                style={{ backgroundColor: 'var(--type-color-dark)' }}
                            >
                                <Pencil size={16} /> Условие
                            </button>
                        </>
                    )}
                </div>
            )}

            {!editing ? (
                <>
                    <div
                        className={`type-${taskType} shrink-0 flex h-[30px] w-fit rounded-br-[20px] overflow-hidden`}
                        style={{ backgroundColor: isSolved ? "var(--type-color-light)" : "transparent" }}
                    >
                        {tabsArray.map((tab, index) => {
                            const isLocked = !isSolved && index !== 0;
                            return (
                                <button
                                    key={index}
                                    onClick={() => !isLocked && setActiveIndex(index)}
                                    className="px-[10px] font-medium transition-colors whitespace-nowrap"
                                    style={{
                                        backgroundColor: safeIndex === index ? "var(--type-color)" : "",
                                        cursor: isLocked ? "default" : "pointer",
                                        opacity: isLocked ? 0.5 : 1,
                                    }}
                                    disabled={isLocked}
                                >
                                    {getIcon(tab?.type)}
                                </button>
                            );
                        })}
                    </div>
                    <div className={`flex-1 min-h-0 overflow-auto [scrollbar-gutter:stable] ${activeTab?.type === 'code' ? '' : 'p-[10px]'}`}>
                        {TabComponent && activeTab && <TabComponent content={activeTab.content as any} />}
                    </div>
                </>
            ) : editing === 'condition' ? (
                <div className="flex-1 min-h-0 p-[10px] pt-[44px] flex flex-col gap-5 overflow-auto">
                    <section>
                        <h3 className="font-bold mb-2">Условие</h3>
                        <RichPageEditor editorRef={editorRef} initialHtml={content?.text || ''} uploadImage={uploadImage} />
                    </section>

                    <section>
                        <h3 className="font-bold mb-2">Ответ</h3>
                        {(() => {
                            const answersCount = taskAnswersCount(taskId, answerCounts);
                            const numberOfRows = Math.ceil(answersCount / 2);

                            if (answersCount === 1) {
                                return (
                                    <input
                                        type="text"
                                        value={answer[0] || ""}
                                        onChange={(e) => {
                                            const newAnswer = [...answer];
                                            newAnswer[0] = e.target.value;
                                            setAnswer(newAnswer);
                                        }}
                                        className="border border-gray-800 w-full h-6 text-center text-sm focus:outline-none focus:ring-1 focus:ring-[var(--type-color)] bg-transparent hover:bg-blue-50 transition-colors"
                                        placeholder="Введите ответ"
                                    />
                                );
                            }

                            return (
                                <div className="px-[10px]">
                                    <table className="border-collapse table-fixed">
                                        <tbody>
                                            <tr>
                                                <td className="w-8 h-6 bg-[#e7edf9] text-center text-sm font-medium border border-gray-800"/>
                                                <td
                                                    className="bg-[#e7edf9] text-center text-sm font-medium border border-gray-800"
                                                    style={{ width: "140px" }}
                                                >
                                                    <div className="h-6 flex items-center justify-center">1</div>
                                                 </td>
                                                <td
                                                    className="bg-[#e7edf9] text-center text-sm font-medium border border-gray-800"
                                                    style={{ width: "140px" }}
                                                >
                                                    <div className="h-6 flex items-center justify-center">2</div>
                                                 </td>
                                             </tr>

                                            {Array.from({ length: numberOfRows }).map((_, rowIndex) => (
                                                <tr key={`row-${rowIndex}`}>
                                                    <td className="w-8 h-6 bg-[#e7edf9] text-center text-sm font-medium border border-gray-800">
                                                        <div className="h-6 flex items-center justify-center">{rowIndex + 1}</div>
                                                     </td>

                                                    <td className="p-0 border border-gray-800" style={{ width: "140px" }}>
                                                        <input
                                                            type="text"
                                                            value={answer[rowIndex * 2] || ""}
                                                            onChange={(e) => {
                                                                const newAnswer = [...answer];
                                                                newAnswer[rowIndex * 2] = e.target.value;
                                                                setAnswer(newAnswer);
                                                            }}
                                                            className="w-full h-6 text-center text-sm border-none focus:outline-none focus:ring-1 focus:ring-[var(--type-color)] bg-transparent"
                                                            placeholder=""
                                                        />
                                                     </td>

                                                    {rowIndex * 2 + 1 < answersCount && (
                                                        <td className="p-0 border border-gray-800" style={{ width: "140px" }}>
                                                            <input
                                                                type="text"
                                                                value={answer[rowIndex * 2 + 1] || ""}
                                                                onChange={(e) => {
                                                                    const newAnswer = [...answer];
                                                                    newAnswer[rowIndex * 2 + 1] = e.target.value;
                                                                    setAnswer(newAnswer);
                                                                }}
                                                                className="w-full h-6 text-center text-sm border-none focus:outline-none focus:ring-1 focus:ring-[var(--type-color)] bg-transparent"
                                                                placeholder=""
                                                            />
                                                         </td>
                                                    )}

                                                    {rowIndex * 2 + 1 >= answersCount && (
                                                        <td className="p-0 border border-gray-800 bg-gray-50" style={{ width: "140px" }}> </td>
                                                    )}
                                                 </tr>
                                            ))}
                                        </tbody>
                                     </table>
                                </div>
                            );
                        })()}
                    </section>

                    <section>
                        <h3 className="font-bold mb-2">Файлы условия</h3>
                        <div className="not-prose flex flex-wrap gap-2 items-center">
                            {conditionFiles.map((file, index) => (
                                <div key={file.filename} className="flex items-center gap-2 px-3 py-2 rounded-lg border border-gray-300 bg-white text-sm">
                                    {conditionFileIcon(conditionFileLabel(file, index, conditionFiles.length))}
                                    <span className="truncate max-w-[260px] font-mono">{conditionFileLabel(file, index, conditionFiles.length)}</span>
                                    <button
                                        onClick={() => setConditionFiles((p) => p.filter((f) => f.filename !== file.filename))}
                                        className="text-gray-400 hover:text-red-500"
                                    >
                                        <X size={14} />
                                    </button>
                                </div>
                            ))}
                            <button
                                onClick={() => conditionInputRef.current?.click()}
                                className="px-2 py-2 rounded-lg border-2 border-dashed border-gray-400 text-gray-500 hover:border-green-500 hover:text-green-500 text-sm flex items-center gap-1"
                            >
                                <Paperclip size={16} /> Файл
                            </button>
                            <input ref={conditionInputRef} type="file" multiple className="hidden" onChange={(e) => addConditionFiles(e.target.files)} />
                        </div>
                    </section>
                </div>
            ) : (
                <div className="flex-1 min-h-0 p-[10px] pt-[44px] flex flex-col gap-5 overflow-auto">
                    <section>
                        <h3 className="font-bold mb-2">Решение — код</h3>
                        <div className="flex flex-col gap-2">
                            {code.map((c, i) => (
                                <div key={i} className="flex gap-2 items-start">
                                    <textarea
                                        value={c}
                                        onChange={(e) => setCode((p) => p.map((v, j) => j === i ? e.target.value : v))}
                                        rows={4}
                                        className="flex-1 border-2 border-gray-200 rounded p-2 font-mono text-sm"
                                    />
                                    <button onClick={() => setCode((p) => p.filter((_, j) => j !== i))} className="text-gray-400 hover:text-red-500">
                                        <X size={16} />
                                    </button>
                                </div>
                            ))}
                            <button onClick={() => setCode((p) => [...p, ''])} className="self-start px-2 py-1 rounded border-2 border-dashed border-gray-300 text-gray-500 hover:border-green-400 text-sm flex items-center gap-1">
                                <Plus size={14} /> Решение
                            </button>
                        </div>
                    </section>

                    <SolutionPagesEditor
                        title="Решение — аналитическое"
                        pages={analytical}
                        onChange={setAnalytical}
                        uploadImage={uploadImage}
                    />

                    <SolutionFilesEditor
                        title="Решение — электронные таблицы"
                        type="spreadsheet"
                        files={spreadsheet}
                        urlBase={`${API_URL}/uploads/correct-solutions/spreadsheet`}
                        accept=".xlsx,.xls,.csv,.ods"
                        onAdd={addSpreadsheetFiles}
                        onRemove={(name) => setSpreadsheet((p) => p.filter((f) => f !== name))}
                    />
                </div>
            )}
        </div>
    );
}

function SolutionFilesEditor({
    title, type, files, urlBase, accept, onAdd, onRemove,
}: {
    title: string;
    type: 'analytical' | 'spreadsheet';
    files: string[];
    urlBase: string;
    accept: string;
    onAdd: (files: FileList | null) => void;
    onRemove: (name: string) => void;
}) {
    const inputRef = useRef<HTMLInputElement>(null);
    return (
        <section>
            <h3 className="font-bold mb-2">{title}</h3>
            <div className="flex flex-wrap gap-3">
                {files.map((name) => (
                    <div key={name} className="relative w-24 h-24 rounded-lg border border-gray-300 bg-white overflow-hidden group">
                        {type === 'analytical' ? (
                            <img src={`${urlBase}/${name}`} alt={name} className="w-full h-full object-cover" />
                        ) : (
                            <div className="w-full h-full flex flex-col items-center justify-center p-1 text-center">
                                <span className="text-2xl">📊</span>
                                <span className="mt-1 text-[10px] text-gray-600 truncate w-full">{name}</span>
                            </div>
                        )}
                        <button onClick={() => onRemove(name)} className="absolute top-0.5 right-0.5 w-5 h-5 flex items-center justify-center rounded-full bg-black/50 text-white opacity-0 group-hover:opacity-100">
                            <X size={12} />
                        </button>
                    </div>
                ))}
                <div
                    onClick={() => inputRef.current?.click()}
                    className="w-24 h-24 rounded-lg border-2 border-dashed border-gray-400 flex items-center justify-center text-gray-400 cursor-pointer hover:border-green-500 hover:text-green-500"
                >
                    <Plus size={24} />
                    <input ref={inputRef} type="file" accept={accept} multiple className="hidden" onChange={(e) => onAdd(e.target.files)} />
                </div>
            </div>
        </section>
    );
}
