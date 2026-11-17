'use client'

import { useCallback, useEffect, useRef, useState } from 'react';
import { getPythonRunner } from '@/components/board/pythonRunner';
import { loadConditionMounts } from '@/components/board/conditionMounts';

export type Stream = 'out' | 'err' | 'in';
export type Chunk = { stream: Stream; text: string };

const LIMIT = 200_000;

function append(prev: Chunk[], added: Chunk[]): Chunk[] {
    const chunks = [...prev];
    for (const chunk of added) {
        const last = chunks[chunks.length - 1];
        if (last && last.stream === chunk.stream) chunks[chunks.length - 1] = { ...last, text: last.text + chunk.text };
        else chunks.push(chunk);
    }
    let total = chunks.reduce((sum, c) => sum + c.text.length, 0);
    while (total > LIMIT && chunks.length) {
        const excess = total - LIMIT;
        const first = chunks[0];
        if (first.text.length <= excess) {
            chunks.shift();
            total -= first.text.length;
        } else {
            chunks[0] = { ...first, text: first.text.slice(excess) };
            total -= excess;
        }
    }
    return chunks;
}

// Python ученика на странице задачи: выполняется в его же браузере, в вывод попадает только напечатанное.
export function useLocalPython() {
    const [output, setOutput] = useState<Chunk[]>([]);
    const [running, setRunning] = useState(false);
    const [awaitingInput, setAwaitingInput] = useState(false);
    const runningRef = useRef(false);
    const pending = useRef<Chunk[]>([]);
    const frame = useRef<number | null>(null);

    const flush = useCallback(() => {
        frame.current = null;
        const added = pending.current;
        pending.current = [];
        if (added.length) setOutput((prev) => append(prev, added));
    }, []);

    const print = useCallback((stream: Stream, text: string) => {
        if (!text) return;
        pending.current.push({ stream, text });
        if (frame.current == null) frame.current = requestAnimationFrame(flush);
    }, [flush]);

    const run = useCallback(async (code: string) => {
        if (runningRef.current) return;
        const runner = getPythonRunner();
        if (runner.busy) return;
        runningRef.current = true;
        setRunning(true);
        pending.current = [];
        setOutput([]);
        const mounts = await loadConditionMounts(code);
        for (const note of mounts.notes) if (note.stream === 'err') print('err', note.text);
        await runner.run(code, {
            onOutput: (text, stream) => print(stream, text),
            onInput: () => setAwaitingInput(true),
            onDone: (result) => {
                if (result.error) print('err', `${result.error}\n`);
                runningRef.current = false;
                setRunning(false);
                setAwaitingInput(false);
            },
        }, mounts.files);
    }, [print]);

    const stop = useCallback(() => {
        if (runningRef.current) getPythonRunner().stop();
    }, []);

    const sendInput = useCallback((text: string) => {
        setAwaitingInput(false);
        print('in', `${text}\n`);
        getPythonRunner().sendInput(text);
    }, [print]);

    useEffect(() => () => {
        if (runningRef.current) getPythonRunner().stop();
        if (frame.current != null) cancelAnimationFrame(frame.current);
    }, []);

    return { output, running, awaitingInput, run, stop, sendInput };
}
