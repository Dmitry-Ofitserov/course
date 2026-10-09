'use client';
import CodeMirror from '@uiw/react-codemirror';
import { python } from '@codemirror/lang-python';
import { EditorView } from '@codemirror/view';

const gutterTheme = EditorView.theme({
    '.cm-gutters': {
        backgroundColor: '#e5e7eb',
        borderRight: '1px solid #d1d5db',
        color: '#6b7280',
    },
});

export default function CodeEditor({
    value,
    onChange,
    readOnly,
    height = '100%',
}: {
    value: string;
    onChange: (value: string) => void;
    readOnly: boolean;
    height?: string;
}) {
    return (
        <CodeMirror
            value={value}
            height={height}
            theme="light"
            extensions={[python(), gutterTheme]}
            editable={!readOnly}
            readOnly={readOnly}
            onChange={onChange}
            basicSetup={{ highlightActiveLine: !readOnly, highlightActiveLineGutter: !readOnly, autocompletion: false }}
            style={{ height: height === 'auto' ? undefined : height, fontSize: '14px' }}
        />
    );
}
