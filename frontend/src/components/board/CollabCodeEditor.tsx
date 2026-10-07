'use client'

import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import { ChangeSet, Compartment, EditorState, Prec } from '@codemirror/state';
import CopyGuard from '@/components/CopyGuard';
import {
    EditorView,
    crosshairCursor,
    drawSelection,
    dropCursor,
    highlightActiveLine,
    highlightActiveLineGutter,
    highlightSpecialChars,
    keymap,
    lineNumbers,
    rectangularSelection,
} from '@codemirror/view';
import { bracketMatching, defaultHighlightStyle, foldGutter, foldKeymap, indentOnInput, syntaxHighlighting } from '@codemirror/language';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { highlightSelectionMatches, searchKeymap } from '@codemirror/search';
import { python } from '@codemirror/lang-python';
import { collab, getSyncedVersion, receiveUpdates, sendableUpdates } from '@codemirror/collab';
import { useBoardChannel } from './boardChannel';
import { conditionFileCompletion } from './conditionCompletion';
import { newId } from '@/lib/utils/newId';

const PUSH_RETRY_MS = 1500;

const editorTheme = EditorView.theme({
    '&': { height: '100%', fontSize: '14px' },
    '.cm-scroller': { overflow: 'auto' },
    '.cm-gutters': { backgroundColor: '#e5e7eb', borderRight: '1px solid #d1d5db', color: '#6b7280' },
});

const editorSetup = [
    lineNumbers(),
    highlightActiveLineGutter(),
    highlightSpecialChars(),
    history(),
    foldGutter(),
    drawSelection(),
    dropCursor(),
    EditorState.allowMultipleSelections.of(true),
    indentOnInput(),
    syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
    bracketMatching(),
    rectangularSelection(),
    crosshairCursor(),
    highlightActiveLine(),
    highlightSelectionMatches(),
    keymap.of([...defaultKeymap, ...searchKeymap, ...historyKeymap, ...foldKeymap, indentWithTab]),
];

type WireUpdate ={ clientID: string; changes: unknown };

export default function CollabCodeEditor({
    widgetId,
    codeRef,
    onRun,
    onDocChange,
    locked = false,
}: {
    widgetId: string;
    codeRef: MutableRefObject<(() => string) | null>;
    onRun: () => void;
    onDocChange?: (code: string) => void;
    locked?: boolean;
}) {
    const { channel, connected } = useBoardChannel();
    const parentRef = useRef<HTMLDivElement>(null);
    const onRunRef = useRef(onRun);
    const onDocChangeRef = useRef(onDocChange);
    const [loaded, setLoaded] = useState(false);
    const viewRef = useRef<EditorView | null>(null);
    const lockRef = useRef(locked);
    const lockCompartment = useRef(new Compartment());

    const lockExtensions = (value: boolean) => [EditorState.readOnly.of(value), EditorView.editable.of(!value)];

    useEffect(() => {
        lockRef.current = locked;
        viewRef.current?.dispatch({ effects: lockCompartment.current.reconfigure(lockExtensions(locked)) });
    }, [locked]);

    useEffect(() => {
        onDocChangeRef.current = onDocChange;
    }, [onDocChange]);

    useEffect(() => {
        onRunRef.current = onRun;
    }, [onRun]);

    useEffect(() => {
        if (!channel || !connected) return;
        let view: EditorView | null = null;
        let pushing = false;
        const releaseCode = channel.provideCode(widgetId, () => view?.state.doc.toString() ?? '');
        let retry: ReturnType<typeof setTimeout> | undefined;

        const push = () => {
            if (!view || pushing) return;
            const updates = sendableUpdates(view.state);
            if (!updates.length) return;
            pushing = true;
            channel.send({
                type: 'code_push',
                id: widgetId,
                version: getSyncedVersion(view.state),
                updates: updates.map((u) => ({ clientID: u.clientID, changes: u.changes.toJSON() })),
            });
            clearTimeout(retry);
            retry = setTimeout(() => { pushing = false; push(); }, PUSH_RETRY_MS);
        };

        const unsubscribe = channel.subscribe(widgetId, (message) => {
            if (message.type === 'code_doc') {
                view?.destroy();
                view = new EditorView({
                    parent: parentRef.current!,
                    state: EditorState.create({
                        doc: message.doc,
                        extensions: [
                            Prec.highest(keymap.of([{ key: 'Mod-Enter', run: () => { onRunRef.current(); return true; } }])),
                            editorSetup,
                            conditionFileCompletion,
                            python(),
                            editorTheme,
                            lockCompartment.current.of(lockExtensions(lockRef.current)),
                            collab({ startVersion: message.version, clientID: newId() }),
                            EditorView.updateListener.of((update) => {
                                if (!update.docChanged) return;
                                push();
                                onDocChangeRef.current?.(update.state.doc.toString());
                            }),
                        ],
                    }),
                });
                viewRef.current = view;
                codeRef.current = () => view?.state.doc.toString() ?? '';
                onDocChangeRef.current?.(message.doc);
                setLoaded(true);
            } else if (message.type === 'code_updates' && view) {
                const synced = getSyncedVersion(view.state);
                if (message.version > synced) {
                    channel.send({ type: 'code_pull', id: widgetId, version: synced });
                    return;
                }
                const fresh = (message.updates as WireUpdate[]).slice(synced - message.version);
                if (fresh.length) {
                    view.dispatch(receiveUpdates(
                        view.state,
                        fresh.map((u) => ({ clientID: u.clientID, changes: ChangeSet.fromJSON(u.changes) })),
                    ));
                }
                pushing = false;
                clearTimeout(retry);
                push();
            }
        });

        channel.send({ type: 'code_join', id: widgetId });

        return () => {
            unsubscribe();
            releaseCode();
            clearTimeout(retry);
            view?.destroy();
            viewRef.current = null;
            codeRef.current = null;
            setLoaded(false);
        };
    }, [channel, connected, widgetId, codeRef]);

    return (
        <CopyGuard locked={locked} className="relative h-full">
            <div ref={parentRef} className="h-full" />
            {!loaded && (
                <div className="absolute inset-0 flex items-center justify-center text-sm text-gray-400">
                    {connected ? 'Загрузка кода…' : 'Нет связи с доской'}
                </div>
            )}
        </CopyGuard>
    );
}
