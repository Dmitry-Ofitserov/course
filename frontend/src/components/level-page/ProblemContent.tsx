'use client'

import { AttemptData, ConditionFile } from "@/lib/utils/level"
import { taskAnswersCount, taskTypeOf } from "@/lib/utils/tasks";
import { useAuthStore } from "@/lib/stores/useAuthStore";
import { saveVariationContent, uploadContentFile, uploadConditionFile, cleanupContentFiles, conditionFileUrl } from "@/lib/utils/api";
import { useEffect, useRef, useState } from "react";
import dynamic from 'next/dynamic';
import { Pencil, Save, X, Plus, ImagePlus, Paperclip, FileSpreadsheet, FileText, File as FileIcon } from 'lucide-react';
import FrameViewer, { FrameGrid, FramedImage, VIEWER_IMAGE_STYLE } from '@/components/FrameViewer';
import MathHtml from '@/components/MathHtml';
import SymbolPanel from '@/components/editor/SymbolPanel';

const CodeEditor = dynamic(() => import('./CodeEditor'), { ssr: false });

const API_URL = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8000';

const SPREADSHEET_FILE_EXTENSIONS = ['.xlsx', '.xls', '.csv', '.ods'];
const TEXT_FILE_EXTENSIONS = ['.txt'];

const CONDITION_FILE_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

function conditionFileLabel(file: ConditionFile, index: number, count: number): string {
    if (!file.base) return file.name;
    const suffix = count > 1 && index < CONDITION_FILE_LETTERS.length ? `.${CONDITION_FILE_LETTERS[index]}` : '';
    return `${file.base}${suffix}${file.ext ?? ''}`;
}

function conditionFileIcon(name: string) {
    const lower = name.toLowerCase();
    if (SPREADSHEET_FILE_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
        return <FileSpreadsheet size={20} className="text-green-700 shrink-0" />;
    }
    if (TEXT_FILE_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
        return <FileText size={20} className="text-blue-700 shrink-0" />;
    }
    return <FileIcon size={20} className="text-gray-500 shrink-0" />;
}

const ConditionFiles = ({ files }: { files: ConditionFile[] }) => {
    if (!files.length) return null;
    return (
        <div className="not-prose flex flex-wrap gap-2 mt-3">
            {files.map((file) => (
                <a
                    key={file.filename}
                    href={conditionFileUrl(file)}
                    download={file.name}
                    className="flex items-center gap-2 px-3 py-2 rounded-lg border border-gray-300 bg-white text-sm text-[#000] no-underline hover:bg-gray-100 transition-colors max-w-full"
                >
                    {conditionFileIcon(file.name)}
                    <span className="truncate font-mono">{file.name}</span>
                </a>
            ))}
        </div>
    );
};

const DescriptionTab = ({ content }: { content: { text: string; files: ConditionFile[] } }) => (
    <>
        <MathHtml html={content.text} />
        <ConditionFiles files={content.files} />
    </>
);

const analyticalUrl = (filename: string) => `${API_URL}/uploads/correct-solutions/analytical/${filename}`;

const AnalyticalTab = ({ content }: { content: string[] }) => {
    const [viewed, setViewed] = useState<number | null>(null);
    return (
        <>
            <FrameGrid>
                { content.map((filename, idx) => (
                    <button
                        key={ idx }
                        type="button"
                        onClick={() => setViewed(idx)}
                        className="relative block aspect-[4/3] border rounded overflow-hidden cursor-zoom-in"
                    >
                        <FramedImage src={ analyticalUrl(filename) } alt={ `Решение ${idx+1}` } />
                    </button>
                ))}
            </FrameGrid>
            {viewed !== null && viewed < content.length && (
                <FrameViewer
                    count={content.length}
                    index={viewed}
                    onSelect={setViewed}
                    onClose={() => setViewed(null)}
                    renderThumb={(idx) => <FramedImage src={analyticalUrl(content[idx])} />}
                    renderMain={(idx) => (
                        <img
                            src={analyticalUrl(content[idx])}
                            alt={`Решение ${idx + 1}`}
                            className="block bg-white"
                            style={VIEWER_IMAGE_STYLE}
                        />
                    )}
                />
            )}
        </>
    );
}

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
    const isTeacher = useAuthStore((state) => state.user?.role === 'teacher');
    return (
        <div
            className={isTeacher ? undefined : 'no-copy'}
            onCopy={isTeacher ? undefined : (event) => event.preventDefault()}
            onCut={isTeacher ? undefined : (event) => event.preventDefault()}
            onContextMenu={isTeacher ? undefined : (event) => event.preventDefault()}
        >
            <CodeEditor value={content} onChange={() => {}} readOnly height="auto" />
        </div>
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

export default function ProblemContent({
    taskId,
    currentAttemptData,
    onReload,
}: {
    taskId: number,
    currentAttemptData: AttemptData,
    onReload: () => void,
}) {
    const [ activeIndex, setActiveIndex ] = useState(0);
    const [ editing, setEditing ] = useState(false);
    const [ saving, setSaving ] = useState(false);
    const isTeacher = useAuthStore((s) => s.user?.role === 'teacher');

    const editorRef = useRef<HTMLDivElement>(null);
    const imageInputRef = useRef<HTMLInputElement>(null);
    const conditionInputRef = useRef<HTMLInputElement>(null);
    const sessionUploads = useRef<{ analytical: string[]; spreadsheet: string[]; condition: string[] }>({ analytical: [], spreadsheet: [], condition: [] });
    const [ answer, setAnswer ] = useState<string[]>([]);
    const [ code, setCode ] = useState<string[]>([]);
    const [ analytical, setAnalytical ] = useState<string[]>([]);
    const [ spreadsheet, setSpreadsheet ] = useState<string[]>([]);
    const [ conditionFiles, setConditionFiles ] = useState<ConditionFile[]>([]);
    const [ selectedImage, setSelectedImage ] = useState<HTMLImageElement | null>(null);
    const [ imageWidth, setImageWidth ] = useState(300);

    const taskType = taskTypeOf(taskId);
    const content = currentAttemptData?.content;
    const solutionsData = content?.correctSolutions || {};
    const isSolved = isTeacher || (content?.correctAnswer?.length ?? 0) > 0;

    useEffect(() => {
        setActiveIndex(0);
        setEditing(false);
        setSelectedImage(null);
    }, [currentAttemptData]);

    useEffect(() => {
        if (editing && editorRef.current) {
            editorRef.current.innerHTML = content?.text || '';
        }
    }, [editing]);

    const startEditing = () => {
        setAnswer((content?.correctAnswer || []).map((v: any) => String(v)));
        setCode((solutionsData['code']?.content as string[]) || []);
        setAnalytical((solutionsData['analytical']?.content as string[]) || []);
        setSpreadsheet((solutionsData['spreadsheet']?.content as string[]) || []);
        setConditionFiles(content?.files || []);
        sessionUploads.current = { analytical: [], spreadsheet: [], condition: [] };
        setSelectedImage(null);
        setEditing(true);
    };

    const cancelEditing = async () => {
        const uploaded = sessionUploads.current;
        sessionUploads.current = { analytical: [], spreadsheet: [], condition: [] };
        setSelectedImage(null);
        setEditing(false);
        if (currentAttemptData?.id && (uploaded.analytical.length || uploaded.spreadsheet.length || uploaded.condition.length)) {
            await cleanupContentFiles(currentAttemptData.id, uploaded);
        }
    };

    const handleSave = async () => {
        if (!currentAttemptData?.id) return;

        const answersCount = taskAnswersCount(taskId);
        const isTask25 = taskId === 25;
        const fieldsToCheck = isTask25 ? Math.min(2, answersCount) : answersCount;
        const allFieldsFilled = Array.from({ length: fieldsToCheck }).every((_, i) => String(answer[i] ?? '').trim() !== '');

        if (!allFieldsFilled) return;

        setSaving(true);
        const text = editorRef.current?.innerHTML ?? '';
        const parsedAnswer = answer.map((a) => {
            const t = a.trim();
            return /^-?\d+$/.test(t) ? parseInt(t, 10) : a;
        });
        const ok = await saveVariationContent(currentAttemptData.id, {
            text,
            answer: parsedAnswer,
            solutions: { analytical, spreadsheet, code },
            files: conditionFiles.map((f) => f.filename),
            session_uploads: sessionUploads.current,
        });
        setSaving(false);
        if (ok) {
            sessionUploads.current = { analytical: [], spreadsheet: [], condition: [] };
            setEditing(false);
            onReload();
        }
    };

    const handleEditorClick = (e: React.MouseEvent) => {
        const target = e.target as HTMLElement;
        if (target.tagName === 'IMG') {
            const img = target as HTMLImageElement;
            setSelectedImage(img);
            setImageWidth(parseInt(img.style.width) || img.offsetWidth || 300);
        } else {
            setSelectedImage(null);
        }
    };

    const handleImageWidth = (value: number) => {
        setImageWidth(value);
        if (selectedImage) selectedImage.style.width = `${value}px`;
    };

    const insertImage = async (files: FileList | null) => {
        if (!files || !files[0] || !currentAttemptData?.id) return;
        const filename = await uploadContentFile(currentAttemptData.id, 'analytical', files[0]);
        if (!filename) return;
        sessionUploads.current.analytical.push(filename);
        const url = `${API_URL}/uploads/correct-solutions/analytical/${filename}`;
        editorRef.current?.focus();
        document.execCommand('insertHTML', false, `<img src="${url}" style="width:300px; max-width:100%;" />`);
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

    const addSolutionFiles = async (type: 'analytical' | 'spreadsheet', files: FileList | null) => {
        if (!files || !currentAttemptData?.id) return;
        for (const file of Array.from(files)) {
            const filename = await uploadContentFile(currentAttemptData.id, type, file);
            if (filename) {
                sessionUploads.current[type].push(filename);
                if (type === 'analytical') setAnalytical((p) => [...p, filename]);
                else setSpreadsheet((p) => [...p, filename]);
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

    const answersCount = taskAnswersCount(taskId);
    const isTask25 = taskId === 25;
    const fieldsToCheck = isTask25 ? Math.min(2, answersCount) : answersCount;
    const answerFieldsFilled = Array.from({ length: fieldsToCheck }).every((_, i) => String(answer[i] ?? '').trim() !== '');

    return (
        <div className={`type-${taskType} common-container text-[#000] bg-[var(--bg-light)] rounded-[10px] prose max-w-none min-h-[30px] max-h-full flex flex-col overflow-hidden relative`}>
            {canEdit && (
                <div className="absolute top-2 right-2 z-20 flex gap-2">
                    {editing && (
                        <button
                            onClick={cancelEditing}
                            className="px-3 py-1 rounded-lg bg-gray-200 hover:bg-gray-300 text-gray-800 text-sm font-semibold flex items-center gap-1"
                        >
                            <X size={16} /> Отмена
                        </button>
                    )}
                    <button
                        onClick={editing ? handleSave : startEditing}
                        disabled={saving || (editing && !answerFieldsFilled)}
                        className="px-3 py-1 rounded-lg text-white text-sm font-semibold flex items-center gap-1 disabled:opacity-60"
                        style={{ backgroundColor: editing ? 'var(--success)' : 'var(--type-color-dark)' }}
                    >
                        {editing ? <><Save size={16} /> {saving ? 'Сохранение...' : 'Сохранить'}</> : <><Pencil size={16} /> Редактировать</>}
                    </button>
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
            ) : (
                <div className="flex-1 min-h-0 p-[10px] pt-[44px] flex flex-col gap-5 overflow-auto">
                    <section>
                        <h3 className="font-bold mb-2">Условие</h3>
                        <div className="flex items-center gap-3 mb-2">
                            <button
                                onClick={() => imageInputRef.current?.click()}
                                className="px-2 py-1 rounded-lg border-2 border-gray-200 hover:bg-gray-100 text-sm flex items-center gap-1"
                            >
                                <ImagePlus size={16} /> Изображение
                            </button>
                            <input ref={imageInputRef} type="file" accept="image/*" className="hidden" onChange={(e) => insertImage(e.target.files)} />
                            {selectedImage && (
                                <div className="flex items-center gap-2 text-sm">
                                    <span>Ширина:</span>
                                    <input
                                        type="range" min={50} max={800} value={imageWidth}
                                        onChange={(e) => handleImageWidth(parseInt(e.target.value))}
                                    />
                                    <span className="w-12 text-right">{imageWidth}px</span>
                                </div>
                            )}
                        </div>
                        <SymbolPanel editorRef={editorRef} />
                        <div
                            ref={editorRef}
                            contentEditable
                            suppressContentEditableWarning
                            onClick={handleEditorClick}
                            className="kege-content min-h-[120px] border-2 border-gray-200 rounded p-3 focus:outline-none focus:border-green-400"
                        />
                    </section>

                    <section>
                        <h3 className="font-bold mb-2">Ответ</h3>
                        {(() => {
                            const answersCount = taskAnswersCount(taskId);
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

                    <SolutionFilesEditor
                        title="Решение — аналитическое (изображения)"
                        type="analytical"
                        files={analytical}
                        urlBase={`${API_URL}/uploads/correct-solutions/analytical`}
                        accept="image/*"
                        onAdd={(files) => addSolutionFiles('analytical', files)}
                        onRemove={(name) => setAnalytical((p) => p.filter((f) => f !== name))}
                    />

                    <SolutionFilesEditor
                        title="Решение — электронные таблицы"
                        type="spreadsheet"
                        files={spreadsheet}
                        urlBase={`${API_URL}/uploads/correct-solutions/spreadsheet`}
                        accept=".xlsx,.xls,.csv,.ods"
                        onAdd={(files) => addSolutionFiles('spreadsheet', files)}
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
