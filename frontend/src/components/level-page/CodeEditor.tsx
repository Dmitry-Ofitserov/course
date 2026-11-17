'use client';
import { useMemo, useRef } from 'react';
import CodeMirror from '@uiw/react-codemirror';
import { python } from '@codemirror/lang-python';
import { EditorView, keymap } from '@codemirror/view';
import { Prec, type Extension } from '@codemirror/state';
import { codeDark } from '@/lib/utils/codeTheme';

const PLAIN = [python(), codeDark];

export default function CodeEditor({
    value,
    onChange,
    readOnly,
    height = '100%',
    autoFocus,
    wrap,
    fontSize = 14,
    onRun,
}: {
    value: string;
    onChange: (value: string) => void;
    readOnly: boolean;
    height?: string;
    autoFocus?: boolean;
    wrap?: boolean;
    fontSize?: number;
    onRun?: () => void;
}) {
    const runRef = useRef(onRun);
    runRef.current = onRun;
    const runnable = !!onRun;
    const extensions = useMemo(() => {
        const list: Extension[] = [...PLAIN];
        if (wrap) list.push(EditorView.lineWrapping);
        if (runnable) {
            list.push(Prec.highest(keymap.of([{
                key: 'Mod-Enter',
                run: () => { runRef.current?.(); return true; },
            }])));
        }
        return list;
    }, [wrap, runnable]);

    return (
        <CodeMirror
            value={value}
            height={height}
            theme="none"
            extensions={extensions}
            editable={!readOnly}
            readOnly={readOnly}
            autoFocus={autoFocus}
            onChange={onChange}
            basicSetup={{ highlightActiveLine: !readOnly, highlightActiveLineGutter: !readOnly, autocompletion: false }}
            style={{ height: height === 'auto' ? undefined : height, fontSize: `${fontSize}px` }}
        />
    );
}
