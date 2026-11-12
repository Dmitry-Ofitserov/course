'use client';
import { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { BookOpen, Code2, Eye, EyeOff, Image as ImageIcon, Table2, Plus, X } from 'lucide-react';
import { useCodeStore } from '@/lib/stores/useCodeStore';
import { registerPendingWork } from '@/lib/utils/pendingWork';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import { useViewStore, useViewedUserId } from '@/lib/stores/useViewStore';
import { typeClassOf, useProblemPlace, type SolutionTab } from './problemLocation';
import { uploadSolutionFile, updateSolutionFiles, SolutionFileParams } from '@/lib/utils/api';
import { useLevelLock } from '@/lib/stores/useLevelLock';
import { AttemptData } from '@/lib/utils/level';
import TheorySlides from '@/components/theory/TheorySlides';

const CodeEditor = dynamic(() => import('./CodeEditor'), { ssr: false });
const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8000';

type Tab = SolutionTab;

const TABS: { key: Tab; Icon: typeof BookOpen; label: string }[] = [
    { key: 'theory', Icon: BookOpen, label: 'Теория' },
    { key: 'code', Icon: Code2, label: 'Код' },
    { key: 'analytical', Icon: ImageIcon, label: 'Аналитическое решение' },
    { key: 'spreadsheet', Icon: Table2, label: 'Электронные таблицы' },
];

export function FileTiles({
    type,
    files,
    viewOnly,
    accept,
    fileUrl,
    onUpload,
    onDelete,
    onReorder,
    isHidden,
    onToggleHidden,
}: {
    type: 'analytical' | 'spreadsheet';
    files: string[];
    viewOnly: boolean;
    accept: string;
    fileUrl: (name: string) => string;
    onUpload: (files: FileList | null) => void;
    onDelete: (name: string) => void;
    onReorder: (from: number, to: number) => void;
    isHidden?: (name: string) => boolean;
    onToggleHidden?: (name: string) => void;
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
                    title={isHidden?.(name) ? `${name} — скрыт от учеников` : name}
                    className={`relative w-24 h-24 rounded-lg border bg-white overflow-hidden group ${isHidden?.(name) ? 'border-dashed border-gray-400 opacity-60' : 'border-gray-300'}`}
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
                    {!viewOnly && onToggleHidden && (
                        <button
                            onClick={() => onToggleHidden(name)}
                            aria-label={isHidden?.(name) ? 'Показать ученикам' : 'Скрыть от учеников'}
                            title={isHidden?.(name) ? 'Показать ученикам' : 'Скрыть от учеников'}
                            className="absolute top-0.5 left-0.5 w-5 h-5 flex items-center justify-center rounded-full bg-black/50 text-white"
                        >
                            {isHidden?.(name) ? <EyeOff size={12} /> : <Eye size={12} />}
                        </button>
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

export default function SolutionPanel({
    taskId,
    variationOrder,
    levelNum,
    problemPosition,
    attempt,
    problemId,
    currentAttemptData,
}: {
    taskId: number;
    variationOrder: number;
    levelNum: number;
    problemPosition: number;
    attempt: number;
    problemId: number;
    currentAttemptData: AttemptData;
}) {
    const place = useProblemPlace();
    const [ownTab, setOwnTab] = useState<Tab>('code');
    const tab = place.setTab ? (place.tab ?? 'code') : ownTab;
    const setTab = place.setTab ?? setOwnTab;
    const sharedCode = !!place.codePanel;
    const tabs = place.secret ? TABS.filter(({ key }) => key !== 'theory') : TABS;
    const isTeacher = useAuthStore((s) => s.user?.role === 'teacher');
    const authLogin = useAuthStore((s) => s.user?.login);
    const viewedLogin = useViewStore((s) => s.viewedLogin);
    const viewedId = useViewedUserId();
    const studentId = isTeacher ? viewedId : null;
    const viewOnly = isTeacher && studentId == null;
    const levelLock = useLevelLock(taskId, variationOrder, levelNum);
    const readOnly = viewOnly || levelLock.locked;
    const ownerLogin = isTeacher ? viewedLogin : authLogin;

    const { code, savedCode, setContext, setCode, save, conflict, takeRemote, keepMine } = useCodeStore();
    const dirty = code !== savedCode;
    const [secondsLeft, setSecondsLeft] = useState(0);

    const userSolutions = currentAttemptData?.content?.userSolutions;
    const initialCode = userSolutions?.code ?? '';
    const initialCodeStamp = userSolutions?.codeUpdatedAt ?? null;

    const [analyticalFiles, setAnalyticalFiles] = useState<string[]>([]);
    const [spreadsheetFiles, setSpreadsheetFiles] = useState<string[]>([]);
    const [uploadError, setUploadError] = useState<string | null>(null);
    const uploadingRef = useRef(0);

    useEffect(
        () =>
            registerPendingWork({
                flush: () => (readOnly || sharedCode ? undefined : useCodeStore.getState().save()),
                busy: () => uploadingRef.current > 0,
            }),
        [readOnly, sharedCode],
    );

    useEffect(() => {
        if (readOnly || sharedCode) return;
        return () => {
            useCodeStore.getState().save();
        };
    }, [readOnly, sharedCode]);

    useEffect(() => {
        if (sharedCode) return;
        setContext(problemId, attempt, initialCode, studentId, initialCodeStamp);
    }, [problemId, attempt, initialCode, studentId, initialCodeStamp, setContext, sharedCode]);

    useEffect(() => {
        setAnalyticalFiles(userSolutions?.analytical ?? []);
        setSpreadsheetFiles(userSolutions?.spreadsheet ?? []);
    }, [problemId, attempt, userSolutions]);

    useEffect(() => {
        if (readOnly || !dirty || sharedCode) {
            setSecondsLeft(0);
            return;
        }
        setSecondsLeft(10);
        const interval = setInterval(() => setSecondsLeft((s) => Math.max(0, s - 1)), 1000);
        const timeout = setTimeout(() => { save(); }, 10000);
        return () => { clearInterval(interval); clearTimeout(timeout); };
    }, [code, savedCode, readOnly, dirty, save, sharedCode]);

    const handleFiles = async (files: FileList | null, type: 'analytical' | 'spreadsheet') => {
        if (!files || readOnly) return;
        setUploadError(null);
        const params: SolutionFileParams = {
            solutionType: type,
            attemptPosition: attempt,
            task: taskId,
            variation: variationOrder,
            level: levelNum,
            position: problemPosition,
        };
        uploadingRef.current += 1;
        try {
            for (const file of Array.from(files)) {
                const res = await uploadSolutionFile(problemId, params, file, studentId);
                if (res.ok && res.files) {
                    if (type === 'analytical') setAnalyticalFiles(res.files);
                    else setSpreadsheetFiles(res.files);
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
        const result = await updateSolutionFiles(problemId, type, attempt, list, studentId);
        if (result) {
            if (type === 'analytical') setAnalyticalFiles(result);
            else setSpreadsheetFiles(result);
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
        <div className="h-full flex flex-col bg-[var(--bg-light)] text-black rounded-[10px] overflow-hidden" style={{ boxShadow: 'var(--shadow-s)' }}>
            <div className="flex items-start justify-between">
                <div className={`${typeClassOf(place, taskId)} flex h-[34px] w-fit rounded-br-[20px] overflow-hidden`}>
                    {tabs.map(({ key, Icon, label }) => (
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
                {tab === 'code' && !readOnly && !sharedCode && (
                    <button
                        onClick={save}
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
                {tab === 'theory' && !place.secret && (
                    <div className="h-full overflow-auto [scrollbar-gutter:stable] p-4">
                        <TheorySlides taskId={taskId} isTeacher={viewOnly} heading="" />
                    </div>
                )}

                {tab === 'code' && place.codePanel?.(problemId, attempt, levelLock.locked)}

                {tab === 'code' && !sharedCode && (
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
                            <CodeEditor value={code} onChange={setCode} readOnly={readOnly} />
                        </div>
                    </div>
                )}

                {tab === 'analytical' && (
                    <div className="p-4 flex flex-col gap-3 overflow-auto h-full">
                        {uploadError && <p className="text-sm text-red-500">{uploadError}</p>}
                        <FileTiles
                            type="analytical"
                            files={analyticalFiles}
                            viewOnly={readOnly}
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
                            viewOnly={readOnly}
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
