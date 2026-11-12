'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Check, Eraser, Play, Square, X } from 'lucide-react';
import CollabCodeEditor from './CollabCodeEditor';
import { useBoardChannel } from './boardChannel';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import { getPythonRunner, type RunResult } from './pythonRunner';
import { checkConditionNames, conditionNamesIn, loadConditionMounts, type ConditionCheck } from './conditionMounts';
import { WIDGET_NAV_BUTTON } from './widgetTypes';

type Stream = 'out' | 'err' | 'in' | 'info';
type Chunk = { stream: Stream; text: string };
type WidgetEvent =
    | { kind: 'start' }
    | { kind: 'out'; chunks: Chunk[] }
    | { kind: 'input' }
    | { kind: 'done'; status: string }
    | { kind: 'stop' };

const TERMINAL_LIMIT = 200_000;
const BROADCAST_LIMIT = 20_000;
const BROADCAST_INTERVAL_MS = 150;
const REMOTE_STOP_TIMEOUT_MS = 4000;
const CHECK_DEBOUNCE_MS = 500;
const RECHECK_MISSING_MS = 10_000;

const STREAM_CLASS: Record<Stream, string> = {
    out: '',
    err: 'text-red-400',
    in: 'text-emerald-300',
    info: 'text-gray-500',
};

function appendChunks(prev: Chunk[], added: Chunk[], limit: number): { chunks: Chunk[]; trimmed: boolean } {
    const chunks = [...prev];
    for (const chunk of added) {
        const last = chunks[chunks.length - 1];
        if (last && last.stream === chunk.stream) chunks[chunks.length - 1] = { ...last, text: last.text + chunk.text };
        else chunks.push(chunk);
    }
    let total = chunks.reduce((sum, c) => sum + c.text.length, 0);
    let trimmed = false;
    while (total > limit && chunks.length) {
        const excess = total - limit;
        const first = chunks[0];
        if (first.text.length <= excess) {
            chunks.shift();
            total -= first.text.length;
        } else {
            chunks[0] = { ...first, text: first.text.slice(excess) };
            total -= excess;
        }
        trimmed = true;
    }
    return { chunks, trimmed };
}

function formatDuration(ms: number): string {
    return ms < 1000 ? `${Math.round(ms)} мс` : `${(ms / 1000).toFixed(2)} с`;
}

function describe(result: RunResult): string {
    if (result.stopped) return 'Остановлено';
    if (result.ok) return `Готово за ${formatDuration(result.ms ?? 0)}`;
    return 'Ошибка';
}

export default function PythonWidget({ widgetId }: { widgetId: string }) {
    return <PythonPanel docId={widgetId} />;
}

// docId — общий документ на доске: id виджета Python или `<виджет>#<задача>:<попытка>` для кода ученика в виджете задачи.
export function PythonPanel({ docId: widgetId, readOnly = false }: { docId: string; readOnly?: boolean }) {
    const { channel, connected, lessonActive } = useBoardChannel();
    const isTeacher = useAuthStore((state) => state.user?.role === 'teacher');
    const lessonLocked = !isTeacher && !lessonActive;
    const locked = lessonLocked || readOnly;
    const [engine, setEngine] = useState<'loading' | 'ready' | 'error'>('loading');
    const [running, setRunning] = useState<{ local: boolean; by?: string } | null>(null);
    const [awaitingInput, setAwaitingInput] = useState(false);
    const [remoteAwaiting, setRemoteAwaiting] = useState(false);
    const [status, setStatus] = useState('');
    const [terminal, setTerminal] = useState<{ chunks: Chunk[]; trimmed: boolean }>({ chunks: [], trimmed: false });
    const [inputValue, setInputValue] = useState('');
    const [checks, setChecks] = useState<ConditionCheck[]>([]);

    const codeRef = useRef<(() => string) | null>(null);
    const runningRef = useRef(running);
    const pendingRef = useRef<Chunk[]>([]);
    const frameRef = useRef<number | null>(null);
    const outboxRef = useRef<Chunk[]>([]);
    const outboxTimer = useRef<ReturnType<typeof setInterval> | null>(null);
    const remoteStopTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const terminalRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const stickRef = useRef(true);
    const checkTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const checkedNames = useRef('');

    const setRun = (value: { local: boolean; by?: string } | null) => {
        runningRef.current = value;
        setRunning(value);
    };

    useEffect(() => {
        let cancelled = false;
        getPythonRunner().ensure().then(
            () => { if (!cancelled) setEngine('ready'); },
            () => { if (!cancelled) setEngine('error'); },
        );
        return () => { cancelled = true; };
    }, []);

    const checkNames = useCallback(async (names: string[]) => {
        checkedNames.current = names.join('|');
        setChecks(names.length ? await checkConditionNames(names) : []);
    }, []);

    const handleDocChange = useCallback((code: string) => {
        const names = conditionNamesIn(code);
        if (names.join('|') === checkedNames.current) return;
        if (checkTimer.current) clearTimeout(checkTimer.current);
        checkTimer.current = setTimeout(() => checkNames(names), CHECK_DEBOUNCE_MS);
    }, [checkNames]);

    useEffect(() => {
        if (!checks.some((check) => !check.ok)) return;
        const timer = setInterval(() => {
            checkNames(checks.map((check) => check.requested));
        }, RECHECK_MISSING_MS);
        return () => clearInterval(timer);
    }, [checks, checkNames]);

    const flushTerminal = useCallback(() => {
        frameRef.current = null;
        const added = pendingRef.current;
        pendingRef.current = [];
        if (!added.length) return;
        setTerminal((prev) => {
            const next = appendChunks(prev.chunks, added, TERMINAL_LIMIT);
            return { chunks: next.chunks, trimmed: prev.trimmed || next.trimmed };
        });
    }, []);

    const print = useCallback((stream: Stream, text: string) => {
        if (!text) return;
        pendingRef.current.push({ stream, text });
        if (frameRef.current == null) frameRef.current = requestAnimationFrame(flushTerminal);
    }, [flushTerminal]);

    const clearTerminal = useCallback(() => {
        pendingRef.current = [];
        setTerminal({ chunks: [], trimmed: false });
    }, []);

    const emit = useCallback((event: WidgetEvent) => {
        channel?.send({ type: 'widget_event', id: widgetId, event });
    }, [channel, widgetId]);

    const flushOutbox = useCallback(() => {
        if (!outboxRef.current.length) return;
        const { chunks, trimmed } = appendChunks([], outboxRef.current, BROADCAST_LIMIT);
        outboxRef.current = [];
        emit({ kind: 'out', chunks: trimmed ? [{ stream: 'info', text: '…\n' }, ...chunks] : chunks });
    }, [emit]);

    const stopOutbox = useCallback(() => {
        if (outboxTimer.current) clearInterval(outboxTimer.current);
        outboxTimer.current = null;
        flushOutbox();
    }, [flushOutbox]);

    const run = useCallback(async () => {
        if (runningRef.current) return;
        const runner = getPythonRunner();
        if (runner.busy) {
            setStatus('Код уже выполняется в другом виджете');
            return;
        }
        const code = codeRef.current?.() ?? '';
        clearTerminal();
        setRun({ local: true });
        setStatus('Выполняется…');
        emit({ kind: 'start' });
        outboxTimer.current = setInterval(flushOutbox, BROADCAST_INTERVAL_MS);
        const mounts = await loadConditionMounts(code);
        for (const note of mounts.notes) {
            print(note.stream, note.text);
            outboxRef.current.push({ stream: note.stream, text: note.text });
        }
        await runner.run(code, {
            onOutput: (text, stream) => {
                print(stream, text);
                outboxRef.current.push({ stream, text });
            },
            onInput: () => {
                flushOutbox();
                setAwaitingInput(true);
                emit({ kind: 'input' });
            },
            onDone: (result) => {
                if (result.error) {
                    print('err', `${result.error}\n`);
                    outboxRef.current.push({ stream: 'err', text: `${result.error}\n` });
                }
                stopOutbox();
                const text = describe(result);
                setAwaitingInput(false);
                setRun(null);
                setStatus(text);
                setEngine(result.loadFailed ? 'error' : 'ready');
                emit({ kind: 'done', status: text });
            },
        }, mounts.files);
    }, [clearTerminal, emit, flushOutbox, print, stopOutbox]);

    const stop = () => {
        const current = runningRef.current;
        if (!current) return;
        if (current.local) {
            getPythonRunner().stop();
            return;
        }
        emit({ kind: 'stop' });
        setStatus('Останавливаем…');
        if (remoteStopTimer.current) clearTimeout(remoteStopTimer.current);
        remoteStopTimer.current = setTimeout(() => {
            if (runningRef.current && !runningRef.current.local) {
                setRun(null);
                setRemoteAwaiting(false);
                setStatus('Нет ответа от запустившего');
            }
        }, REMOTE_STOP_TIMEOUT_MS);
    };

    const submitInput = () => {
        const text = `${inputValue}\n`;
        setInputValue('');
        setAwaitingInput(false);
        print('in', text);
        outboxRef.current.push({ stream: 'in', text });
        flushOutbox();
        getPythonRunner().sendInput(inputValue);
    };

    useEffect(() => {
        if (!channel) return;
        return channel.subscribe(widgetId, (message) => {
            if (message.type !== 'widget_event') return;
            const event = message.event as WidgetEvent;
            if (event.kind === 'stop') {
                if (runningRef.current?.local) getPythonRunner().stop();
                return;
            }
            if (runningRef.current?.local) return;
            if (event.kind === 'start') {
                clearTerminal();
                setRun({ local: false, by: message.name });
                setRemoteAwaiting(false);
                setStatus('');
            } else if (event.kind === 'out') {
                setRemoteAwaiting(false);
                event.chunks.forEach((chunk) => print(chunk.stream, chunk.text));
            } else if (event.kind === 'input') {
                setRemoteAwaiting(true);
            } else if (event.kind === 'done') {
                if (remoteStopTimer.current) clearTimeout(remoteStopTimer.current);
                setRun(null);
                setRemoteAwaiting(false);
                setStatus(event.status);
            }
        });
    }, [channel, widgetId, clearTerminal, print]);

    useEffect(() => () => {
        if (runningRef.current?.local) getPythonRunner().stop();
        if (outboxTimer.current) clearInterval(outboxTimer.current);
        if (remoteStopTimer.current) clearTimeout(remoteStopTimer.current);
        if (checkTimer.current) clearTimeout(checkTimer.current);
        if (frameRef.current != null) cancelAnimationFrame(frameRef.current);
    }, []);

    useEffect(() => {
        if (awaitingInput) inputRef.current?.focus({ preventScroll: true });
    }, [awaitingInput]);

    useLayoutEffect(() => {
        const el = terminalRef.current;
        if (el && stickRef.current) el.scrollTop = el.scrollHeight;
    }, [terminal, awaitingInput, remoteAwaiting]);

    const statusText = lessonLocked && !running
        ? 'Урок не идёт: код можно запускать, но не изменять и не копировать'
        : running && !running.local
        ? `Выполняет: ${running.by}`
        : running
            ? status
            : engine === 'loading'
                ? 'Загрузка Python…'
                : engine === 'error'
                    ? 'Не удалось загрузить Python'
                    : status || (getPythonRunner().isolated ? '' : 'Ввод через input() недоступен в этом браузере');

    return (
        <div className="h-full flex flex-col bg-white text-black">
            <div className="shrink-0 flex items-center gap-2 px-2 py-1.5 border-b border-gray-200">
                {running ? (
                    <button
                        onClick={stop}
                        title="Остановить выполнение"
                        className="h-7 px-3 shrink-0 rounded-md bg-red-600 hover:bg-red-700 text-white text-sm font-medium flex items-center gap-1.5"
                    >
                        <Square size={12} fill="currentColor" /> Стоп
                    </button>
                ) : (
                    <button
                        onClick={run}
                        title="Запустить (Ctrl+Enter)"
                        className="h-7 px-3 shrink-0 rounded-md bg-green-600 hover:bg-green-700 text-white text-sm font-medium flex items-center gap-1.5"
                    >
                        <Play size={13} fill="currentColor" /> Запустить
                    </button>
                )}
                <button onClick={clearTerminal} title="Очистить вывод" className={WIDGET_NAV_BUTTON}>
                    <Eraser size={14} />
                </button>
                <span className="min-w-0 truncate text-xs text-gray-500">{statusText}</span>
                {!connected && <span className="ml-auto shrink-0 text-xs text-amber-600">нет связи с доской</span>}
            </div>
            {checks.length > 0 && (
                <div className="shrink-0 flex flex-wrap items-center gap-1.5 px-2 py-1 border-b border-gray-200 bg-gray-50">
                    {checks.map((check) => (
                        <span
                            key={check.requested}
                            title={check.ok
                                ? 'Файл найден — подключится при запуске'
                                : check.suggestions.length
                                    ? `Такого файла нет. Есть: ${check.suggestions.join(', ')}`
                                    : 'Такого файла нет'}
                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded font-mono text-[11px] ${check.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}
                        >
                            {check.ok ? <Check size={11} /> : <X size={11} />}
                            {check.name}
                        </span>
                    ))}
                </div>
            )}
            <div className="flex-[3] min-h-0 border-b border-gray-200">
                <CollabCodeEditor widgetId={widgetId} codeRef={codeRef} onRun={run} onDocChange={handleDocChange} locked={locked} />
            </div>
            <div
                ref={terminalRef}
                onScroll={(e) => {
                    const el = e.currentTarget;
                    stickRef.current = el.scrollTop + el.clientHeight >= el.scrollHeight - 8;
                }}
                onClick={() => inputRef.current?.focus({ preventScroll: true })}
                className="flex-[2] min-h-0 overflow-auto bg-gray-900 px-3 py-2 font-mono text-[13px] leading-5 text-gray-100 whitespace-pre-wrap break-words"
            >
                {terminal.trimmed && <div className="text-gray-500">… начало вывода обрезано</div>}
                {terminal.chunks.map((chunk, i) => (
                    <span key={i} className={STREAM_CLASS[chunk.stream]}>{chunk.text}</span>
                ))}
                {awaitingInput && (
                    <input
                        ref={inputRef}
                        value={inputValue}
                        onChange={(e) => setInputValue(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                                e.preventDefault();
                                submitInput();
                            }
                        }}
                        spellCheck={false}
                        aria-label="Ввод для программы"
                        className="inline-block w-1/2 min-w-[6rem] bg-transparent text-emerald-300 caret-emerald-300 outline-none"
                    />
                )}
                {remoteAwaiting && <span className="text-gray-500">(ждёт ввода от {running?.by})</span>}
                {!terminal.chunks.length && !running && <span className="text-gray-500">Здесь появится вывод программы</span>}
            </div>
        </div>
    );
}
