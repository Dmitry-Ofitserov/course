'use client';
import { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { BookOpen, Code2, Image as ImageIcon, Table2, Plus, X } from 'lucide-react';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import { registerPendingWork } from '@/lib/utils/pendingWork';
import { useViewStore, useViewedUserId } from '@/lib/stores/useViewStore';
import { taskTypeOf } from '@/lib/utils/tasks';
import {
    TestUserSolutions,
    saveTestSolutionCode,
    uploadTestSolutionFile,
    updateTestSolutionFiles,
} from '@/lib/utils/api';
import TheorySlides from '@/components/theory/TheorySlides';

const CodeEditor = dynamic(() => import('@/components/level-page/CodeEditor'), { ssr: false });
const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8000';

type Tab = 'theory' | 'code' | 'analytical' | 'spreadsheet';

const TABS: { key: Tab; Icon: typeof BookOpen; label: string }[] = [
    { key: 'theory', Icon: BookOpen, label: 'Теория' },
    { key: 'code', Icon: Code2, label: 'Код' },
    { key: 'analytical', Icon: ImageIcon, label: 'Аналитическое решение' },
    { key: 'spreadsheet', Icon: Table2, label: 'Электронные таблицы' },
];

function FileTiles({
    type,
    files,
    viewOnly,
    accept,
    fileUrl,
    onUpload,
    onDelete,
    onReorder,
}: {
    type: 'analytical' | 'spreadsheet';
    files: string[];
    viewOnly: boolean;
    accept: string;
    fileUrl: (name: string) => string;
    onUpload: (files: FileList | null) => void;
    onDelete: (name: string) => void;
    onReorder: (from: number, to: number) => void;
}) {
    const dragIndex = useRef<number | null>(null);
    const inputRef = useRef<HTMLInputElement>(null);

    return (
        <div className="flex flex-wrap gap-3">
            {files.map((name, i) => (
                <div
                    key={name}
                    draggable={!viewOnly}
                    onDragStart={() => { dragIndex.current = i; }}
                    onDragOver={(e) => { if (!viewOnly) e.preventDefault(); }}
                    onDrop={(e) => {
                        e.preventDefault();
                        if (!viewOnly && dragIndex.current !== null && dragIndex.current !== i) {
                            onReorder(dragIndex.current, i);
                        }
                        dragIndex.current = null;
                    }}
                    title={name}
                    className="relative w-24 h-24 rounded-lg border border-gray-300 bg-white overflow-hidden group"
                >
                    {type === 'analytical' ? (
                        <a href={fileUrl(name)} target="_blank" rel="noreferrer">
                            <img src={fileUrl(name)} alt={name} className="w-full h-full object-cover" />
                        </a>
                    ) : (
                        <a
                            href={fileUrl(name)}
                            download
                            className="w-full h-full flex flex-col items-center justify-center p-1 text-center"
                        >
                            <Table2 size={28} className="text-gray-500" />
                            <span className="mt-1 text-[10px] text-gray-600 truncate w-full">{name}</span>
                        </a>
                    )}
                    {!viewOnly && (
                        <button
                            onClick={() => onDelete(name)}
                            aria-label="Удалить"
                            className="absolute top-0.5 right-0.5 w-5 h-5 flex items-center justify-center rounded-full bg-black/50 text-white opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                            <X size={12} />
                        </button>
                    )}
                </div>
            ))}
            {!viewOnly && (
                <div
                    onClick={() => inputRef.current?.click()}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => { e.preventDefault(); onUpload(e.dataTransfer.files); }}
                    title="Добавить файл"
                    className="w-24 h-24 rounded-lg border-2 border-dashed border-gray-400 flex items-center justify-center text-gray-400 cursor-pointer hover:border-green-500 hover:text-green-500"
                >
                    <Plus size={24} />
                    <input
                        ref={inputRef}
                        type="file"
                        accept={accept}
                        multiple
                        className="hidden"
                        onChange={(e) => onUpload(e.target.files)}
                    />
                </div>
            )}
        </div>
    );
}

export default function TestSolutionPanel({
    testId,
    taskNumber,
    examNumber = taskNumber,
    solutions,
    onChange,
}: {
    testId: number;
    taskNumber: number;
    examNumber?: number;
    solutions: TestUserSolutions;
    onChange: (solutions: TestUserSolutions) => void;
}) {
    const [tab, setTab] = useState<Tab>('code');
    const taskType = taskTypeOf(examNumber);
    const isTeacher = useAuthStore((s) => s.user?.role === 'teacher');
    const authLogin = useAuthStore((s) => s.user?.login);
    const viewedLogin = useViewStore((s) => s.viewedLogin);
    const viewedUserId = useViewedUserId();
    const actingFor = isTeacher ? viewedUserId : null;
    const viewOnly = isTeacher && actingFor == null;
    const ownerLogin = isTeacher ? viewedLogin : authLogin;

    const [code, setCode] = useState(solutions.code ?? '');
    const [savedCode, setSavedCode] = useState(solutions.code ?? '');
    const [conflict, setConflict] = useState<{ code: string; codeUpdatedAt: string } | null>(null);
    const baseStamp = useRef<string | null>(solutions.codeUpdatedAt ?? null);
    const [analyticalFiles, setAnalyticalFiles] = useState<string[]>(solutions.analytical ?? []);
    const [spreadsheetFiles, setSpreadsheetFiles] = useState<string[]>(solutions.spreadsheet ?? []);
    const [secondsLeft, setSecondsLeft] = useState(0);
    const [uploadError, setUploadError] = useState<string | null>(null);

    const dirty = code !== savedCode;

    const saveCode = async () => {
        if (viewOnly || code === savedCode) return;
        const result = await saveTestSolutionCode(testId, taskNumber, code, actingFor, baseStamp.current);
        if (result.ok) {
            baseStamp.current = result.codeUpdatedAt ?? null;
            setConflict(null);
            setSavedCode(code);
            onChange({ code, analytical: analyticalFiles, spreadsheet: spreadsheetFiles });
        } else if (result.conflict) {
            setConflict(result.conflict);
        }
    };

    const takeRemote = () => {
        if (!conflict) return;
        baseStamp.current = conflict.codeUpdatedAt;
        setCode(conflict.code);
        setSavedCode(conflict.code);
        setConflict(null);
    };

    const keepMine = async () => {
        if (!conflict) return;
        baseStamp.current = conflict.codeUpdatedAt;
        setConflict(null);
        const result = await saveTestSolutionCode(testId, taskNumber, code, actingFor, conflict.codeUpdatedAt);
        if (result.ok) {
            baseStamp.current = result.codeUpdatedAt ?? null;
            setSavedCode(code);
            onChange({ code, analytical: analyticalFiles, spreadsheet: spreadsheetFiles });
        }
    };

    useEffect(() => {
        if (viewOnly || !dirty) {
            setSecondsLeft(0);
            return;
        }
        setSecondsLeft(10);
        const interval = setInterval(() => setSecondsLeft((s) => Math.max(0, s - 1)), 1000);
        const timeout = setTimeout(() => { saveCode(); }, 10000);
        return () => { clearInterval(interval); clearTimeout(timeout); };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [code, savedCode, viewOnly, dirty]);

    const latest = useRef({ code, savedCode });
    useEffect(() => { latest.current = { code, savedCode }; });
    useEffect(() => {
        return () => {
            const { code: c, savedCode: s } = latest.current;
            if (!viewOnly && c !== s) saveTestSolutionCode(testId, taskNumber, c, actingFor, baseStamp.current);
        };
    }, [testId, taskNumber, viewOnly]);

    const uploadingRef = useRef(0);
    const saveRef = useRef(saveCode);
    saveRef.current = saveCode;

    useEffect(
        () =>
            registerPendingWork({
                flush: () => saveRef.current(),
                busy: () => uploadingRef.current > 0,
            }),
        [],
    );

    const handleFiles = async (files: FileList | null, type: 'analytical' | 'spreadsheet') => {
        if (!files || viewOnly) return;
        setUploadError(null);
        uploadingRef.current += 1;
        try {
            for (const file of Array.from(files)) {
                const res = await uploadTestSolutionFile(testId, taskNumber, type, file, actingFor);
                if (res.ok && res.files) {
                    if (type === 'analytical') {
                        setAnalyticalFiles(res.files);
                        onChange({ code, analytical: res.files, spreadsheet: spreadsheetFiles });
                    } else {
                        setSpreadsheetFiles(res.files);
                        onChange({ code, analytical: analyticalFiles, spreadsheet: res.files });
                    }
                } else {
                    setUploadError(res.error || 'Ошибка загрузки');
                }
            }
        } finally {
            uploadingRef.current -= 1;
        }
    };

    const persistFiles = async (type: 'analytical' | 'spreadsheet', list: string[]) => {
        if (type === 'analytical') setAnalyticalFiles(list);
        else setSpreadsheetFiles(list);
        const result = await updateTestSolutionFiles(testId, taskNumber, type, list, actingFor);
        const final = result ?? list;
        if (type === 'analytical') {
            setAnalyticalFiles(final);
            onChange({ code, analytical: final, spreadsheet: spreadsheetFiles });
        } else {
            setSpreadsheetFiles(final);
            onChange({ code, analytical: analyticalFiles, spreadsheet: final });
        }
    };

    const deleteFile = (type: 'analytical' | 'spreadsheet', name: string) => {
        const list = (type === 'analytical' ? analyticalFiles : spreadsheetFiles).filter((f) => f !== name);
        persistFiles(type, list);
    };

    const reorderFiles = (type: 'analytical' | 'spreadsheet', from: number, to: number) => {
        const list = [...(type === 'analytical' ? analyticalFiles : spreadsheetFiles)];
        const [moved] = list.splice(from, 1);
        list.splice(to, 0, moved);
        persistFiles(type, list);
    };

    const fileUrl = (filename: string) =>
        `${API_BASE_URL}/uploads/user-solutions/${ownerLogin}/${filename}`;

    return (
        <div className="h-full flex flex-col bg-[var(--bg-light)] text-black rounded-[10px] overflow-hidden border border-gray-200">
            <div className="flex items-start justify-between">
                <div className={`type-${taskType} flex h-[34px] w-fit rounded-br-[20px] overflow-hidden`}>
                    {TABS.map(({ key, Icon, label }) => (
                        <button
                            key={key}
                            onClick={() => setTab(key)}
                            title={label}
                            aria-label={label}
                            className="px-[12px] flex items-center justify-center transition-colors"
                            style={{
                                backgroundColor: tab === key ? 'var(--type-color)' : '',
                                color: tab === key ? '#000' : 'var(--type-color-dark)',
                            }}
                        >
                            <Icon size={18} />
                        </button>
                    ))}
                </div>
                {tab === 'code' && !viewOnly && (
                    <button
                        onClick={saveCode}
                        disabled={!dirty}
                        style={{
                            backgroundColor: 'var(--success)',
                            opacity: dirty ? 1 : 0.5,
                            cursor: dirty ? 'pointer' : 'default',
                        }}
                        className="m-2 px-3 py-1 rounded-lg text-white text-sm font-semibold whitespace-nowrap"
                    >
                        {dirty ? `Сохранить · ${secondsLeft}с` : 'Сохранено'}
                    </button>
                )}
            </div>

            <div className="flex-1 min-h-0">
                {tab === 'theory' && (
                    <div className="h-full overflow-auto p-4">
                        <TheorySlides taskId={examNumber} isTeacher={viewOnly} heading="" />
                    </div>
                )}

                {tab === 'code' && (
                    <div className="h-full flex flex-col">
                        {conflict && (
                            <div className="flex items-center gap-2 px-3 py-2 bg-red-50 border-b border-red-200 text-xs text-red-700">
                                <span className="flex-1">Код изменён в другом окне — сохранить не удалось</span>
                                <button
                                    onClick={takeRemote}
                                    className="px-2 py-1 rounded bg-white border border-red-300 hover:bg-red-100 whitespace-nowrap"
                                >
                                    Взять актуальный
                                </button>
                                <button
                                    onClick={keepMine}
                                    className="px-2 py-1 rounded bg-red-600 text-white hover:bg-red-700 whitespace-nowrap"
                                >
                                    Оставить мой
                                </button>
                            </div>
                        )}
                        <div className="flex-1 min-h-0">
                            <CodeEditor value={code} onChange={setCode} readOnly={viewOnly} />
                        </div>
                    </div>
                )}

                {tab === 'analytical' && (
                    <div className="p-4 flex flex-col gap-3 overflow-auto h-full">
                        {uploadError && <p className="text-sm text-red-500">{uploadError}</p>}
                        <FileTiles
                            type="analytical"
                            files={analyticalFiles}
                            viewOnly={viewOnly}
                            accept="image/*"
                            fileUrl={fileUrl}
                            onUpload={(f) => handleFiles(f, 'analytical')}
                            onDelete={(name) => deleteFile('analytical', name)}
                            onReorder={(from, to) => reorderFiles('analytical', from, to)}
                        />
                    </div>
                )}

                {tab === 'spreadsheet' && (
                    <div className="p-4 flex flex-col gap-3 overflow-auto h-full">
                        {uploadError && <p className="text-sm text-red-500">{uploadError}</p>}
                        <FileTiles
                            type="spreadsheet"
                            files={spreadsheetFiles}
                            viewOnly={viewOnly}
                            accept=".xlsx,.xls,.csv,.ods"
                            fileUrl={fileUrl}
                            onUpload={(f) => handleFiles(f, 'spreadsheet')}
                            onDelete={(name) => deleteFile('spreadsheet', name)}
                            onReorder={(from, to) => reorderFiles('spreadsheet', from, to)}
                        />
                    </div>
                )}
            </div>
        </div>
    );
}
