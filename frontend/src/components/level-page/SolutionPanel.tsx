'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { BookOpen, ChevronsDown, ChevronsUp, Code2, Eye, EyeOff, Image as ImageIcon, Play, Square, Table2, Plus, WrapText, X } from 'lucide-react';
import { useCodeStore } from '@/lib/stores/useCodeStore';
import { registerPendingWork } from '@/lib/utils/pendingWork';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import { useViewStore, useViewedUserId } from '@/lib/stores/useViewStore';
import { typeClassOf, useProblemPlace, type SolutionTab } from './problemLocation';
import { uploadSolutionFile, updateSolutionFiles, SolutionFileParams } from '@/lib/utils/api';
import { useLevelLock } from '@/lib/stores/useLevelLock';
import { AttemptData } from '@/lib/utils/level';
import TheorySlides from '@/components/theory/TheorySlides';
import { CODE_FONT_MAX, CODE_FONT_MIN, useSolveLayout } from '@/lib/stores/useSolveLayout';
import { useLocalPython, type Stream } from './useLocalPython';

const STREAM_CLASS: Record<Stream, string> = { out: '', err: 'text-red-400', in: 'text-emerald-300' };

function OutputPane({ python, share }: { python: ReturnType<typeof useLocalPython>; share: number }) {
    const ref = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const stick = useRef(true);
    const [value, setValue] = useState('');
    const fontSize = useSolveLayout((s) => s.codeFontSize);

    useLayoutEffect(() => {
        const el = ref.current;
        if (el && stick.current) el.scrollTop = el.scrollHeight;
    }, [python.output, python.awaitingInput]);

    useEffect(() => {
        if (python.awaitingInput) inputRef.current?.focus({ preventScroll: true });
    }, [python.awaitingInput]);

    return (
        <div
            ref={ref}
            data-e2e="python-output"
            onScroll={(e) => {
                const el = e.currentTarget;
                stick.current = el.scrollTop + el.clientHeight >= el.scrollHeight - 8;
            }}
            onClick={() => inputRef.current?.focus({ preventScroll: true })}
            className="min-h-0 overflow-auto bg-[#181818] px-3.5 py-2 font-mono leading-[1.6] text-[#d4d4d4] whitespace-pre-wrap break-words"
            style={{ flex: share, fontSize: Math.max(CODE_FONT_MIN, fontSize - 0.5) }}
        >
            {python.output.map((chunk, i) => (
                <span key={i} className={STREAM_CLASS[chunk.stream]}>{chunk.text}</span>
            ))}
            {python.awaitingInput && (
                <input
                    ref={inputRef}
                    value={value}
                    onChange={(e) => setValue(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key !== 'Enter') return;
                        e.preventDefault();
                        python.sendInput(value);
                        setValue('');
                    }}
                    spellCheck={false}
                    aria-label="Ввод для программы"
                    className="inline-block w-1/2 min-w-[6rem] bg-transparent text-emerald-300 caret-emerald-300 outline-none"
                />
            )}
        </div>
    );
}

function OutputSplit({ onShare }: { onShare: (share: number) => void }) {
    const origin = useRef<{ y: number; total: number; top: number } | null>(null);
    return (
        <div
            role="separator"
            aria-orientation="horizontal"
            title="Потяните, чтобы изменить высоту вывода"
            onPointerDown={(e) => {
                const parent = e.currentTarget.parentElement;
                if (!parent || e.button !== 0) return;
                e.preventDefault();
                e.currentTarget.setPointerCapture(e.pointerId);
                const box = parent.getBoundingClientRect();
                origin.current = { y: e.clientY, total: box.height, top: box.top };
            }}
            onPointerMove={(e) => {
                const o = origin.current;
                if (!o || o.total <= 0) return;
                onShare(Math.max(0.1, Math.min(0.85, (o.top + o.total - e.clientY) / o.total)));
            }}
            onPointerUp={() => { origin.current = null; }}
            onPointerCancel={() => { origin.current = null; }}
            className="shrink-0 h-[8px] bg-[#2b2b2b] grid place-items-center cursor-row-resize touch-none"
        >
            <i className="w-10 h-[3px] rounded-full bg-[#555]" />
        </div>
    );
}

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
    folded = false,
    onFold,
}: {
    taskId: number;
    variationOrder: number;
    levelNum: number;
    problemPosition: number;
    attempt: number;
    problemId: number;
    currentAttemptData: AttemptData;
    folded?: boolean;
    onFold?: (folded: boolean) => void;
}) {
    const place = useProblemPlace();
    const [ownTab, setOwnTab] = useState<Tab>('code');
    const tab = place.setTab ? (place.tab ?? 'code') : ownTab;
    const setTab = place.setTab ?? setOwnTab;
    const sharedCode = !!place.codePanel;
    const layout = useSolveLayout();
    const python = useLocalPython();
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

    const run = () => python.run(useCodeStore.getState().code);
    const tool = 'h-[26px] min-w-[26px] px-[7px] rounded-[7px] border border-transparent text-[13px] font-semibold flex items-center justify-center hover:bg-black/[0.07] disabled:opacity-35 disabled:hover:bg-transparent';
    const codeTools = tab === 'code' && !sharedCode;

    return (
        <div className={`${folded ? 'shrink-0' : 'flex-1'} min-h-0 flex flex-col text-black`}>
            <div className={`${typeClassOf(place, taskId)} shrink-0 h-[34px] flex items-center gap-1.5 pr-2`} style={{ backgroundColor: 'var(--type-color-light)' }}>
                <div className="flex h-full">
                    {tabs.map(({ key, Icon, label }) => (
                        <button
                            key={key}
                            onClick={() => { setTab(key); if (folded) onFold?.(false); }}
                            title={label}
                            aria-label={label}
                            className="px-[12px] flex items-center justify-center transition-colors"
                            style={{
                                backgroundColor: tab === key && !folded ? 'var(--type-color)' : '',
                                color: tab === key ? '#000' : 'var(--type-color-dark)',
                            }}
                        >
                            <Icon size={18} />
                        </button>
                    ))}
                </div>
                <span className="flex-1" />
                {codeTools && !readOnly && !folded && (
                    <button
                        onClick={save}
                        disabled={!dirty}
                        className="h-[26px] px-2.5 rounded-[7px] text-[12px] font-medium whitespace-nowrap"
                        style={dirty
                            ? { backgroundColor: 'var(--success)', color: 'white', cursor: 'pointer' }
                            : { backgroundColor: 'var(--success-light)', color: 'var(--success-text)', cursor: 'default' }}
                    >
                        {dirty ? `Сохранить · ${secondsLeft}с` : 'Сохранено'}
                    </button>
                )}
                {codeTools && !folded && (
                    <>
                        <button
                            className={tool}
                            onClick={() => layout.set({ codeFontSize: Math.max(CODE_FONT_MIN, layout.codeFontSize - 1) })}
                            disabled={layout.codeFontSize <= CODE_FONT_MIN}
                            title="Уменьшить шрифт"
                            aria-label="Уменьшить шрифт"
                        >
                            A−
                        </button>
                        <button
                            className={tool}
                            onClick={() => layout.set({ codeFontSize: Math.min(CODE_FONT_MAX, layout.codeFontSize + 1) })}
                            disabled={layout.codeFontSize >= CODE_FONT_MAX}
                            title="Увеличить шрифт"
                            aria-label="Увеличить шрифт"
                        >
                            A+
                        </button>
                        <button
                            className={`${tool} ${layout.codeWrap ? '!bg-white !border-[var(--type-color-dark)]' : ''}`}
                            onClick={() => layout.set({ codeWrap: !layout.codeWrap })}
                            title={layout.codeWrap ? 'Не переносить строки' : 'Переносить строки'}
                            aria-label="Перенос строк"
                            aria-pressed={layout.codeWrap}
                        >
                            <WrapText size={16} />
                        </button>
                        {python.running && (
                            <button
                                onClick={python.stop}
                                title="Остановить"
                                aria-label="Остановить"
                                className="h-[26px] w-[34px] rounded-[8px] bg-white border-[1.5px] border-red-200 text-red-700 flex items-center justify-center"
                            >
                                <Square size={12} fill="currentColor" />
                            </button>
                        )}
                        <button
                            onClick={run}
                            disabled={python.running}
                            title="Запустить (Ctrl+Enter)"
                            aria-label="Запустить"
                            className="h-[26px] w-[34px] rounded-[8px] flex items-center justify-center disabled:opacity-50"
                            style={{ backgroundColor: 'var(--success-dark)', color: '#052e16' }}
                        >
                            <Play size={13} fill="currentColor" />
                        </button>
                    </>
                )}
                {onFold && (
                    <button
                        className={tool}
                        onClick={() => onFold(!folded)}
                        title={folded ? 'Развернуть' : 'Свернуть'}
                        aria-label={folded ? 'Развернуть панель решения' : 'Свернуть панель решения'}
                    >
                        {folded ? <ChevronsDown size={16} /> : <ChevronsUp size={16} />}
                    </button>
                )}
            </div>
            {conflict && codeTools && !folded && (
                <div className="shrink-0 flex items-center gap-2 px-3 py-2 bg-red-50 border-b border-red-200 text-xs text-red-700">
                    <span className="flex-1">Код изменён в другом окне — сохранить не удалось</span>
                    <button onClick={takeRemote} className="px-2 py-1 rounded bg-white border border-red-300 hover:bg-red-100 whitespace-nowrap">
                        Взять актуальный
                    </button>
                    <button onClick={keepMine} className="px-2 py-1 rounded bg-red-600 text-white hover:bg-red-700 whitespace-nowrap">
                        Оставить мой
                    </button>
                </div>
            )}

            <div className={`flex-1 min-h-0 ${folded ? 'hidden' : ''}`}>
                {tab === 'theory' && !place.secret && (
                    <div className="h-full overflow-auto [scrollbar-gutter:stable] p-4">
                        <TheorySlides taskId={taskId} isTeacher={viewOnly} heading="" />
                    </div>
                )}

                {tab === 'code' && place.codePanel?.(problemId, attempt, levelLock.locked)}

                {tab === 'code' && !sharedCode && (
                    <div className="h-full flex flex-col bg-[#1f1f1f]">
                        <div className="min-h-0 overflow-hidden" style={{ flex: 1 - layout.outputShare }}>
                            <CodeEditor
                                value={code}
                                onChange={setCode}
                                readOnly={readOnly}
                                fontSize={layout.codeFontSize}
                                wrap={layout.codeWrap}
                                onRun={run}
                            />
                        </div>
                        <OutputSplit onShare={(share) => layout.set({ outputShare: share })} />
                        <OutputPane python={python} share={layout.outputShare} />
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
