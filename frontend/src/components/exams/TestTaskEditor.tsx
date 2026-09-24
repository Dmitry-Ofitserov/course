'use client'

import { useEffect, useRef, useState } from 'react';
import { Pencil, Save, X, Plus, ImagePlus, Paperclip } from 'lucide-react';
import SymbolPanel from '@/components/editor/SymbolPanel';
import { conditionFileIcon } from '@/components/ConditionFiles';
import type { ConditionFile } from '@/lib/utils/level';
import { getTestTaskContent, saveTestTaskContent, uploadTestTaskFile, uploadTestConditionFile, testFileUrl } from '@/lib/utils/api';
import { useAnswerCounts } from '@/lib/stores/useAnswerCounts';

const API_URL = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8000';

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

export default function TestTaskEditor({
    testId,
    taskNumber,
    onSaved,
    onCancel,
}: {
    testId: number;
    taskNumber: number;
    onSaved: () => void;
    onCancel: () => void;
}) {
    const answerCounts = useAnswerCounts();
    const editorRef = useRef<HTMLDivElement>(null);
    const imageInputRef = useRef<HTMLInputElement>(null);
    const conditionInputRef = useRef<HTMLInputElement>(null);
    const [loaded, setLoaded] = useState(false);
    const [saving, setSaving] = useState(false);
    const [answer, setAnswer] = useState<string[]>([]);
    const [code, setCode] = useState<string[]>([]);
    const [analytical, setAnalytical] = useState<string[]>([]);
    const [spreadsheet, setSpreadsheet] = useState<string[]>([]);
    const [conditionFiles, setConditionFiles] = useState<ConditionFile[]>([]);
    const [initialText, setInitialText] = useState('');
    const [selectedImage, setSelectedImage] = useState<HTMLImageElement | null>(null);
    const [imageWidth, setImageWidth] = useState(300);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            const c = await getTestTaskContent(testId, taskNumber);
            if (cancelled) return;
            setAnswer((c?.answer || []).map((v) => String(v)));
            setCode((c?.solutions?.code as string[]) || []);
            setAnalytical((c?.solutions?.analytical as string[]) || []);
            setSpreadsheet((c?.solutions?.spreadsheet as string[]) || []);
            setConditionFiles(c?.files || []);
            setInitialText(c?.text || '');
            setLoaded(true);
        })();
        return () => { cancelled = true; };
    }, [testId, taskNumber]);

    useEffect(() => {
        if (loaded && editorRef.current) {
            editorRef.current.innerHTML = initialText;
        }
    }, [loaded, initialText]);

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
        if (!files || !files[0]) return;
        const filename = await uploadTestTaskFile(testId, taskNumber, 'analytical', files[0]);
        if (!filename) return;
        const url = `${API_URL}/uploads/test-solutions/analytical/${filename}`;
        editorRef.current?.focus();
        document.execCommand('insertHTML', false, `<img src="${url}" style="width:300px; max-width:100%;" />`);
    };

    const addSolutionFiles = async (type: 'analytical' | 'spreadsheet', files: FileList | null) => {
        if (!files) return;
        for (const file of Array.from(files)) {
            const filename = await uploadTestTaskFile(testId, taskNumber, type, file);
            if (filename) {
                if (type === 'analytical') setAnalytical((p) => [...p, filename]);
                else setSpreadsheet((p) => [...p, filename]);
            }
        }
    };

    const addConditionFiles = async (files: FileList | null) => {
        if (!files) return;
        for (const file of Array.from(files)) {
            const uploaded = await uploadTestConditionFile(testId, taskNumber, file);
            if (uploaded) setConditionFiles((p) => [...p, uploaded]);
        }
        if (conditionInputRef.current) conditionInputRef.current.value = '';
    };

    const answersCount = answerCounts[taskNumber] || 1;
    const isTask25 = taskNumber === 25;
    const fieldsToCheck = isTask25 ? Math.min(2, answersCount) : answersCount;
    const answerFieldsFilled = Array.from({ length: fieldsToCheck }).every((_, i) => String(answer[i] ?? '').trim() !== '');

    const handleSave = async () => {
        if (!answerFieldsFilled) return;
        setSaving(true);
        const text = editorRef.current?.innerHTML ?? '';
        const parsedAnswer = answer.map((a) => {
            const t = a.trim();
            return /^-?\d+$/.test(t) ? parseInt(t, 10) : a;
        });
        const ok = await saveTestTaskContent(testId, taskNumber, {
            text,
            answer: parsedAnswer,
            solutions: { analytical, spreadsheet, code },
            files: conditionFiles,
        });
        setSaving(false);
        if (ok) onSaved();
    };

    if (!loaded) {
        return <div className="p-6 text-gray-400">Загрузка...</div>;
    }

    const numberOfRows = Math.ceil(answersCount / 2);

    return (
        <div className="p-6 flex flex-col gap-5 overflow-auto h-full">
            <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold">Задание {taskNumber} — редактирование</h2>
                <div className="flex gap-2">
                    <button onClick={onCancel} className="px-3 py-1 rounded-lg bg-gray-200 hover:bg-gray-300 text-gray-800 text-sm font-semibold flex items-center gap-1">
                        <X size={16} /> Отмена
                    </button>
                    <button
                        onClick={handleSave}
                        disabled={saving || !answerFieldsFilled}
                        className="px-3 py-1 rounded-lg text-white text-sm font-semibold flex items-center gap-1 disabled:opacity-60"
                        style={{ backgroundColor: '#16a34a' }}
                    >
                        <Save size={16} /> {saving ? 'Сохранение...' : 'Сохранить'}
                    </button>
                </div>
            </div>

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
                            <input type="range" min={50} max={800} value={imageWidth} onChange={(e) => handleImageWidth(parseInt(e.target.value))} />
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
                    className="kege-content min-h-[160px] border-2 border-gray-200 rounded p-3 focus:outline-none focus:border-green-400 prose max-w-none"
                />
            </section>

            <section>
                <h3 className="font-bold mb-2">Файлы к условию</h3>
                <div className="flex flex-wrap gap-2">
                    {conditionFiles.map((file) => (
                        <div key={file.filename} className="flex items-center gap-2 px-3 py-2 rounded-lg border border-gray-300 bg-white text-sm max-w-full">
                            {conditionFileIcon(file.name)}
                            <a href={testFileUrl(file)} download={file.name} className="truncate font-mono text-[#000] no-underline hover:underline">
                                {file.name}
                            </a>
                            <button
                                onClick={() => setConditionFiles((p) => p.filter((f) => f.filename !== file.filename))}
                                title="Убрать файл"
                                className="text-gray-400 hover:text-red-500"
                            >
                                <X size={14} />
                            </button>
                        </div>
                    ))}
                    <button
                        onClick={() => conditionInputRef.current?.click()}
                        className="px-3 py-2 rounded-lg border-2 border-dashed border-gray-300 text-gray-500 hover:border-green-400 hover:text-green-600 text-sm flex items-center gap-1"
                    >
                        <Paperclip size={14} /> Прикрепить файл
                    </button>
                    <input ref={conditionInputRef} type="file" multiple className="hidden" onChange={(e) => addConditionFiles(e.target.files)} />
                </div>
            </section>

            <section>
                <h3 className="font-bold mb-2">Правильный ответ</h3>
                {answersCount === 1 ? (
                    <input
                        type="text"
                        value={answer[0] || ''}
                        onChange={(e) => { const a = [...answer]; a[0] = e.target.value; setAnswer(a); }}
                        className="border border-gray-800 w-full h-6 text-center text-sm focus:outline-none bg-transparent hover:bg-blue-50"
                        placeholder="Введите ответ"
                    />
                ) : (
                    <div className="px-[10px]">
                        <table className="border-collapse table-fixed">
                            <tbody>
                                <tr>
                                    <td className="w-8 h-6 bg-[#e7edf9] text-center text-sm font-medium border border-gray-800" />
                                    <td className="bg-[#e7edf9] text-center text-sm font-medium border border-gray-800" style={{ width: '140px' }}>
                                        <div className="h-6 flex items-center justify-center">1</div>
                                    </td>
                                    <td className="bg-[#e7edf9] text-center text-sm font-medium border border-gray-800" style={{ width: '140px' }}>
                                        <div className="h-6 flex items-center justify-center">2</div>
                                    </td>
                                </tr>
                                {Array.from({ length: numberOfRows }).map((_, rowIndex) => (
                                    <tr key={rowIndex}>
                                        <td className="w-8 h-6 bg-[#e7edf9] text-center text-sm font-medium border border-gray-800">
                                            <div className="h-6 flex items-center justify-center">{rowIndex + 1}</div>
                                        </td>
                                        <td className="p-0 border border-gray-800" style={{ width: '140px' }}>
                                            <input
                                                value={answer[rowIndex * 2] || ''}
                                                onChange={(e) => { const a = [...answer]; a[rowIndex * 2] = e.target.value; setAnswer(a); }}
                                                className="w-full h-6 text-center text-sm border-none focus:outline-none bg-transparent"
                                            />
                                        </td>
                                        {rowIndex * 2 + 1 < answersCount ? (
                                            <td className="p-0 border border-gray-800" style={{ width: '140px' }}>
                                                <input
                                                    value={answer[rowIndex * 2 + 1] || ''}
                                                    onChange={(e) => { const a = [...answer]; a[rowIndex * 2 + 1] = e.target.value; setAnswer(a); }}
                                                    className="w-full h-6 text-center text-sm border-none focus:outline-none bg-transparent"
                                                />
                                            </td>
                                        ) : (
                                            <td className="p-0 border border-gray-800 bg-gray-50" style={{ width: '140px' }}> </td>
                                        )}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>

            <section>
                <h3 className="font-bold mb-2">Решение — код</h3>
                <div className="flex flex-col gap-2">
                    {code.map((c, i) => (
                        <div key={i} className="flex gap-2 items-start">
                            <textarea
                                value={c}
                                onChange={(e) => setCode((p) => p.map((v, j) => (j === i ? e.target.value : v)))}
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
                urlBase={`${API_URL}/uploads/test-solutions/analytical`}
                accept="image/*"
                onAdd={(files) => addSolutionFiles('analytical', files)}
                onRemove={(name) => setAnalytical((p) => p.filter((f) => f !== name))}
            />

            <SolutionFilesEditor
                title="Решение — электронные таблицы"
                type="spreadsheet"
                files={spreadsheet}
                urlBase={`${API_URL}/uploads/test-solutions/spreadsheet`}
                accept=".xlsx,.xls,.csv,.ods"
                onAdd={(files) => addSolutionFiles('spreadsheet', files)}
                onRemove={(name) => setSpreadsheet((p) => p.filter((f) => f !== name))}
            />
        </div>
    );
}
