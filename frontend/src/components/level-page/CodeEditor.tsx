'use client';
import CodeMirror from '@uiw/react-codemirror';
import { python } from '@codemirror/lang-python';
import { EditorView } from '@codemirror/view';
import { codeDark } from '@/lib/utils/codeTheme';

const PLAIN = [python(), codeDark];
const WRAPPED = [...PLAIN, EditorView.lineWrapping];

export default function CodeEditor({
    value,
    onChange,
    readOnly,
    height = '100%',
    autoFocus,
    wrap,
}: {
    value: string;
    onChange: (value: string) => void;
    readOnly: boolean;
    height?: string;
    autoFocus?: boolean;
    wrap?: boolean;
}) {
    return (
        <CodeMirror
            value={value}
            height={height}
            theme="none"
            extensions={wrap ? WRAPPED : PLAIN}
            editable={!readOnly}
            readOnly={readOnly}
            autoFocus={autoFocus}
            onChange={onChange}
            basicSetup={{ highlightActiveLine: !readOnly, highlightActiveLineGutter: !readOnly, autocompletion: false }}
            style={{ height: height === 'auto' ? undefined : height, fontSize: '14px' }}
        />
    );
}
