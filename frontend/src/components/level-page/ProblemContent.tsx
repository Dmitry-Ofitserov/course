'use client'

import { AttemptData, ConditionFile } from "@/lib/utils/level"
import { taskAnswersCount, taskTypeOf } from "@/lib/utils/tasks";
import { useAuthStore } from "@/lib/stores/useAuthStore";
import { useStagingStore } from "@/lib/stores/useStagingStore";
import { saveVariationContent, uploadContentFile, uploadConditionFile, cleanupContentFiles, type CorrectSolutions, type SpreadsheetEntry, type VariationContent } from "@/lib/utils/api";
import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from 'next/dynamic';
import { Pencil, Save, X, Plus, Paperclip, RotateCcw, Trash2 } from 'lucide-react';
import MathHtml from '@/components/MathHtml';
import RichPageEditor, { editorHtml } from '@/components/editor/RichPageEditor';
import SolutionPages, { SolutionPagesEditor } from '@/components/theory/SolutionPages';
import { pagesHtml, type AnalyticalPage } from '@/lib/utils/richPage';
import ConditionFiles, { conditionFileIcon } from '@/components/ConditionFiles';
import { useAnswerCounts } from '@/lib/stores/useAnswerCounts';
import CopyGuard, { useCopyLocked } from '@/components/CopyGuard';
import { FileTiles } from './SolutionPanel';
import { ANALYTICAL_BASE, SPREADSHEET_BASE, useSolutionEditing } from './useSolutionEditing';
import { codeTabCount, spreadsheetName, spreadsheetUrl, visibleToStudents } from '@/lib/utils/solutions';
import { registerLeaveGuard } from '@/lib/utils/leaveGuard';
import { SECRET_TYPE, secretFiles } from '@/components/board/widgetTypes';

const CodeEditor = dynamic(() => import('./CodeEditor'), { ssr: false });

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

const AnalyticalTab = ({ content }: { content: AnalyticalPage[] }) => (
    <SolutionPages pages={pagesHtml(content, ANALYTICAL_BASE)} />
);

const SpreadsheetTab = ({ content }: { content: SpreadsheetEntry[] }) => (
    <div className="space-y-2">
        {content.map((entry, idx) => (
            <a
                key={idx}
                href={spreadsheetUrl(entry, SPREADSHEET_BASE)}
                download
                className="flex items-center gap-2 p-3 bg-gray-100 rounded hover:bg-gray-200 transition-colors"
            >
                <span className="text-xl">📊</span>
                <span className="flex-1">{spreadsheetName(entry)}</span>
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

type TabKey = 'description' | 'analytical' | 'spreadsheet' | `code:${number}`;

const TAB_LABELS: Record<string, string> = {
    description: 'Описание',
    analytical: 'Аналитическое решение',
    spreadsheet: 'Решение в электронных таблицах',
};

function tabLabel(tab: TabKey, codeCount: number): string {
    if (!tab.startsWith('code:')) return TAB_LABELS[tab];
    return codeCount > 1 ? `Решение кодом ${Number(tab.slice(5)) + 1}` : 'Решение кодом';
}

interface Baseline {
    text: string;
    answer: string[];
    files: string[];
}

function sameList(a: string[], b: string[]): boolean {
    return a.length === b.length && a.every((value, i) => value === b[i]);
}

export default function ProblemContent({
    taskId,
    currentAttemptData,
    onReload,
    secret = false,
}: {
    taskId: number,
    currentAttemptData: AttemptData,
    onReload: () => void,
    secret?: boolean,
}) {
    const answerCounts = useAnswerCounts();
    const [ activeTab, setActiveTab ] = useState<TabKey>('description');
    const [ editing, setEditing ] = useState(false);
    const [ saving, setSaving ] = useState(false);
    const [ savedSolutions, setSavedSolutions ] = useState<{ id: number; solutions: CorrectSolutions } | null>(null);
    const isTeacher = useAuthStore((s) => s.user?.role === 'teacher');

    const editorRef = useRef<HTMLDivElement>(null);
    const conditionInputRef = useRef<HTMLInputElement>(null);
    const sessionUploads = useRef<{ analytical: string[]; spreadsheet: string[]; condition: string[] }>({ analytical: [], spreadsheet: [], condition: [] });
    const baseline = useRef<Baseline | null>(null);
    const [ answer, setAnswer ] = useState<string[]>([]);
    const [ conditionFiles, setConditionFiles ] = useState<ConditionFile[]>([]);

    const taskType = secret ? SECRET_TYPE : taskTypeOf(taskId);
    const content = currentAttemptData?.content;
    const attemptId = currentAttemptData?.id;
    const isSolved = isTeacher || (content?.correctAnswer?.length ?? 0) > 0;

    const correctSolutions = content?.correctSolutions;
    const solutions = useMemo<CorrectSolutions>(() => {
        if (savedSolutions && savedSolutions.id === attemptId) return savedSolutions.solutions;
        return {
            code: (correctSolutions?.code?.content as string[]) ?? [],
            analytical: (correctSolutions?.analytical?.content as AnalyticalPage[]) ?? [],
            spreadsheet: (correctSolutions?.spreadsheet?.content as SpreadsheetEntry[]) ?? [],
        };
    }, [savedSolutions, attemptId, correctSolutions]);
    const solutionEditing = useSolutionEditing(attemptId, solutions, (next) => {
        if (attemptId) setSavedSolutions({ id: attemptId, solutions: next });
    });

    const shownAttempt = useRef(attemptId);
    useEffect(() => {
        if (attemptId === undefined || attemptId === shownAttempt.current) return;
        shownAttempt.current = attemptId;
        setActiveTab('description');
        setEditing(false);
        discardUploads();
    }, [attemptId]);

    useEffect(() => {
        setSavedSolutions(null);
    }, [currentAttemptData]);

    useEffect(() => {
        if (editing && baseline.current) baseline.current.text = editorHtml(editorRef.current);
    }, [editing]);

    const startEditing = () => {
        baseline.current = {
            text: '',
            answer: (content?.correctAnswer || []).map((v: any) => String(v)),
            files: (content?.files || []).map((f: ConditionFile) => f.filename),
        };
        setAnswer(baseline.current.answer);
        setConditionFiles(content?.files || []);
        sessionUploads.current = { analytical: [], spreadsheet: [], condition: [] };
        setEditing(true);
    };

    const discardUploads = async () => {
        const uploaded = sessionUploads.current;
        sessionUploads.current = { analytical: [], spreadsheet: [], condition: [] };
        if (attemptId && (uploaded.analytical.length || uploaded.condition.length)) {
            await cleanupContentFiles(attemptId, uploaded);
        }
    };

    const cancelEditing = async () => {
        setEditing(false);
        await discardUploads();
    };

    const changes = (): VariationContent => {
        const base = baseline.current!;
        const patch: VariationContent = {};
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
        return patch;
    };

    const unsavedRef = useRef<() => boolean>(() => false);
    unsavedRef.current = () => editing && Object.keys(changes()).length > 0;
    useEffect(() => (editing ? registerLeaveGuard(() => unsavedRef.current()) : undefined), [editing]);

    const handleSave = async () => {
        if (!attemptId || !editing || !answerFieldsFilled) return;
        const patch = changes();
        if (Object.keys(patch).length === 0) {
            await cancelEditing();
            return;
        }
        setSaving(true);
        const ok = await saveVariationContent(attemptId, { ...patch, session_uploads: sessionUploads.current });
        setSaving(false);
        if (ok) {
            sessionUploads.current = { analytical: [], spreadsheet: [], condition: [] };
            setEditing(false);
            onReload();
        }
    };

    const uploadImage = async (file: File) => {
        if (!attemptId) return null;
        const filename = await uploadContentFile(attemptId, 'analytical', file);
        if (!filename) return null;
        sessionUploads.current.analytical.push(filename);
        return `${ANALYTICAL_BASE}/${filename}`;
    };

    const addConditionFiles = async (files: FileList | null) => {
        if (!files || !attemptId) return;
        for (const file of Array.from(files)) {
            const uploaded = await uploadConditionFile(attemptId, file);
            if (uploaded) {
                sessionUploads.current.condition.push(uploaded.filename);
                setConditionFiles((p) => [...p, uploaded]);
            }
        }
    };

    const canEdit = isTeacher && !!attemptId;
    const codeCount = canEdit ? codeTabCount(solutions.code) : solutions.code.length;
    const tabs: TabKey[] = ['description'];
    if (isSolved) {
        for (let i = 0; i < codeCount; i++) tabs.push(`code:${i}`);
        if (canEdit || solutions.analytical.length > 0) tabs.push('analytical');
        if (canEdit || solutions.spreadsheet.length > 0) tabs.push('spreadsheet');
    }
    const tab: TabKey = tabs.includes(activeTab) ? activeTab : 'description';
    const codeIndex = tab.startsWith('code:') ? Number(tab.slice(5)) : -1;
    const visible = visibleToStudents(solutions);
    const tabVisible = (key: TabKey) =>
        key === 'description' ? true
            : key === 'analytical' ? visible.analytical
            : key === 'spreadsheet' ? visible.spreadsheet
            : visible.code[Number(key.slice(5))] ?? false;
    const tabDirty = (key: TabKey) =>
        key === 'analytical' ? solutionEditing.pagesDirty
            : key.startsWith('code:') ? solutionEditing.codeDirty(Number(key.slice(5)))
            : false;

    const addCodeTab = async () => {
        const index = await solutionEditing.addCode();
        if (index !== null) setActiveTab(`code:${index}`);
    };

    const removeCodeTab = async (index: number) => {
        const written = solutionEditing.codeOf(index).trim() !== '';
        if (written && !window.confirm('Удалить это решение кодом?')) return;
        if (await solutionEditing.removeCode(index)) setActiveTab(`code:${Math.max(0, index - 1)}`);
    };

    const setContentView = useStagingStore((s) => s.setView);
    const contentViewMode = useStagingStore((s) => s.view);
    const hiddenDraft = !!currentAttemptData?.hasDraft && contentViewMode === 'live' && !editing;

    const answersCount = taskAnswersCount(taskId, answerCounts);
    const isTask25 = taskId === 25;
    const fieldsToCheck = isTask25 ? Math.min(2, answersCount) : answersCount;
    const answerFieldsFilled = Array.from({ length: fieldsToCheck }).every((_, i) => String(answer[i] ?? '').trim() !== '');

    const actionButton = 'h-6 px-2 rounded-md text-sm font-semibold flex items-center gap-1 disabled:opacity-60 whitespace-nowrap';
    const saveButton = (dirty: boolean, onSave: () => void, onRevert: () => void) => (
        <>
            {dirty && (
                <button
                    onClick={onRevert}
                    disabled={solutionEditing.busy}
                    title="Вернуть последнюю сохранённую версию"
                    className={`${actionButton} bg-gray-200 hover:bg-gray-300 text-gray-800`}
                >
                    <RotateCcw size={14} /> Вернуть
                </button>
            )}
            <button
                onClick={onSave}
                disabled={!dirty || solutionEditing.busy}
                className={`${actionButton} text-white`}
                style={{ backgroundColor: 'var(--success)' }}
            >
                <Save size={14} /> {solutionEditing.busy ? 'Сохранение...' : dirty ? 'Сохранить' : 'Сохранено'}
            </button>
        </>
    );

    const renderTab = () => {
        if (tab === 'description') {
            return <DescriptionTab content={{ text: content?.text || '', files: secret ? secretFiles(content?.files) : content?.files || [] }} />;
        }
        if (codeIndex >= 0) {
            if (!canEdit) return <CodeTab content={solutions.code[codeIndex] ?? ''} />;
            return (
                <div className="h-full flex flex-col">
                    <div className="flex-1 min-h-0">
                        <CodeEditor
                            value={solutionEditing.codeOf(codeIndex)}
                            onChange={(value) => solutionEditing.editCode(codeIndex, value)}
                            readOnly={false}
                        />
                    </div>
                </div>
            );
        }
        if (tab === 'analytical') {
            if (!canEdit) return <AnalyticalTab content={solutions.analytical} />;
            return (
                <SolutionPagesEditor
                    key={solutionEditing.epoch}
                    pages={solutionEditing.pages}
                    onChange={solutionEditing.editPages}
                    uploadImage={solutionEditing.uploadImage}
                    hideable
                />
            );
        }
        if (!canEdit) return <SpreadsheetTab content={solutions.spreadsheet} />;
        return (
            <div className="not-prose">
                <FileTiles
                    type="spreadsheet"
                    files={solutionEditing.spreadsheetNames}
                    viewOnly={solutionEditing.busy}
                    accept=".xlsx,.xls,.csv,.ods"
                    fileUrl={(name) => `${SPREADSHEET_BASE}/${name}`}
                    onUpload={solutionEditing.uploadSpreadsheets}
                    onDelete={solutionEditing.deleteSpreadsheet}
                    onReorder={solutionEditing.reorderSpreadsheet}
                    isHidden={solutionEditing.spreadsheetHidden}
                    onToggleHidden={solutionEditing.toggleSpreadsheet}
                />
            </div>
        );
    };

    return (
        <div data-e2e="problem-content" className={`type-${taskType} common-container text-[#000] bg-[var(--bg-light)] rounded-[10px] prose max-w-none min-h-[30px] max-h-full ${canEdit && codeIndex >= 0 && !editing ? 'h-full' : ''} flex flex-col overflow-hidden relative`}>
            <div className="shrink-0 flex items-center gap-2 h-[30px] not-prose">
                {!editing && (
                    <div
                        className={`type-${taskType} self-start flex h-[30px] w-fit rounded-br-[20px] overflow-hidden`}
                        style={{ backgroundColor: isSolved ? "var(--type-color-light)" : "transparent" }}
                    >
                        {tabs.map((key) => {
                            const label = tabLabel(key, codeCount);
                            const hiddenFromStudents = canEdit && !tabVisible(key);
                            return (
                                <button
                                    key={key}
                                    onClick={() => setActiveTab(key)}
                                    aria-label={label}
                                    title={hiddenFromStudents ? `${label} — не видно ученикам` : label}
                                    className="relative px-[10px] font-medium transition-colors whitespace-nowrap flex items-center"
                                    style={{ backgroundColor: tab === key ? "var(--type-color)" : "" }}
                                >
                                    <span className={`flex items-center ${hiddenFromStudents ? 'opacity-35' : ''}`}>
                                        {getIcon(key.startsWith('code:') ? 'code' : key)}
                                        {key.startsWith('code:') && codeCount > 1 && (
                                            <span className="ml-0.5 text-[11px] font-bold">{Number(key.slice(5)) + 1}</span>
                                        )}
                                    </span>
                                    {tabDirty(key) && (
                                        <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-amber-500" aria-hidden />
                                    )}
                                </button>
                            );
                        })}
                        {canEdit && (
                            <button
                                onClick={addCodeTab}
                                disabled={solutionEditing.busy}
                                aria-label="Добавить решение кодом"
                                title="Добавить решение кодом"
                                className="px-[8px] flex items-center text-gray-700 hover:bg-[var(--type-color)] transition-colors disabled:opacity-50"
                            >
                                <Plus size={16} />
                            </button>
                        )}
                    </div>
                )}

                {canEdit && (
                    <div className="ml-auto mr-2 flex items-center gap-2">
                        {solutionEditing.error && !editing && tab !== 'description' && (
                            <span className="text-xs text-red-600">{solutionEditing.error}</span>
                        )}
                        {editing ? (
                            <>
                                <button onClick={cancelEditing} className={`${actionButton} bg-gray-200 hover:bg-gray-300 text-gray-800`}>
                                    <X size={14} /> Отмена
                                </button>
                                <button
                                    onClick={handleSave}
                                    disabled={saving || !answerFieldsFilled}
                                    className={`${actionButton} text-white`}
                                    style={{ backgroundColor: 'var(--success)' }}
                                >
                                    <Save size={14} /> {saving ? 'Сохранение...' : 'Сохранить'}
                                </button>
                            </>
                        ) : tab === 'description' ? (
                            <>
                                {currentAttemptData?.hasDraft && contentViewMode === 'live' && (
                                    <button
                                        onClick={() => setContentView('draft')}
                                        title="У этой задачи есть неопубликованные изменения — показать их"
                                        className={`${actionButton} bg-amber-100 border-2 border-amber-300 text-amber-900`}
                                    >
                                        Есть черновик
                                    </button>
                                )}
                                <button
                                    onClick={startEditing}
                                    disabled={hiddenDraft}
                                    title={hiddenDraft ? DRAFT_FIRST : 'Изменить условие, ответ и файлы условия'}
                                    className={`${actionButton} text-white`}
                                    style={{ backgroundColor: 'var(--type-color-dark)' }}
                                >
                                    <Pencil size={14} /> Условие
                                </button>
                            </>
                        ) : codeIndex >= 0 ? (
                            <>
                                {(codeCount > 1 || solutions.code.length > 0) && (
                                    <button
                                        onClick={() => removeCodeTab(codeIndex)}
                                        disabled={solutionEditing.busy}
                                        aria-label="Удалить решение кодом"
                                        title="Удалить решение кодом"
                                        className={`${actionButton} text-gray-500 hover:text-red-600`}
                                    >
                                        <Trash2 size={14} />
                                    </button>
                                )}
                                {saveButton(
                                    solutionEditing.codeDirty(codeIndex),
                                    () => solutionEditing.saveCode(codeIndex),
                                    () => solutionEditing.revertCode(codeIndex),
                                )}
                            </>
                        ) : tab === 'analytical' ? (
                            saveButton(solutionEditing.pagesDirty, solutionEditing.savePages, solutionEditing.revertPages)
                        ) : null}
                    </div>
                )}
            </div>

            {!editing ? (
                <div className={`flex-1 min-h-0 ${codeIndex >= 0 && canEdit ? 'overflow-hidden' : 'overflow-auto [scrollbar-gutter:stable]'} ${codeIndex >= 0 ? '' : 'p-[10px]'}`}>
                    {renderTab()}
                </div>
            ) : (
                <div className="flex-1 min-h-0 p-[10px] flex flex-col gap-5 overflow-auto">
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
            )}
        </div>
    );
}
