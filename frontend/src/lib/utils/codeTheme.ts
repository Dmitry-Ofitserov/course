import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { EditorView } from '@codemirror/view';
import { tags } from '@lezer/highlight';

// Цвета стандартной тёмной темы VS Code (Dark Modern). Те же значения — у классов .code-* в globals.css.
export const CODE = {
    bg: '#1f1f1f', fg: '#d4d4d4', dim: '#6e7681', line: '#2a2d2e', selection: '#264f78', cursor: '#aeafad', rule: '#2b2b2b',
    control: '#c586c0', keyword: '#569cd6', string: '#ce9178', escape: '#d7ba7d', number: '#b5cea8', comment: '#6a9955',
    call: '#dcdcaa', variable: '#9cdcfe', type: '#4ec9b0', invalid: '#f44747',
};

const theme = EditorView.theme({
    '&': { backgroundColor: CODE.bg, color: CODE.fg },
    '.cm-content': { caretColor: CODE.cursor },
    '.cm-cursor, .cm-dropCursor': { borderLeftColor: CODE.cursor },
    '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': { backgroundColor: CODE.selection },
    '.cm-gutters': { backgroundColor: CODE.bg, color: CODE.dim, borderRight: `1px solid ${CODE.rule}` },
    '.cm-activeLine': { backgroundColor: CODE.line },
    '.cm-activeLineGutter': { backgroundColor: CODE.line, color: '#cccccc' },
    '.cm-selectionMatch': { backgroundColor: '#3a3d41' },
    '&.cm-focused .cm-matchingBracket, &.cm-focused .cm-nonmatchingBracket': { backgroundColor: '#3a3d41', outline: '1px solid #888888' },
    '.cm-foldPlaceholder': { backgroundColor: 'transparent', border: 'none', color: CODE.dim },
    '.cm-tooltip': { backgroundColor: '#252526', color: CODE.fg, border: `1px solid ${CODE.rule}` },
    '.cm-panels': { backgroundColor: '#252526', color: CODE.fg },
    '.cm-searchMatch': { backgroundColor: '#623315' },
}, { dark: true });

const highlight = HighlightStyle.define([
    { tag: tags.keyword, color: CODE.keyword },
    { tag: [tags.controlKeyword, tags.moduleKeyword], color: CODE.control },
    { tag: [tags.atom, tags.bool, tags.null, tags.self], color: CODE.keyword },
    { tag: [tags.number, tags.literal], color: CODE.number },
    { tag: tags.string, color: CODE.string },
    { tag: [tags.regexp, tags.escape, tags.special(tags.string)], color: CODE.escape },
    { tag: [tags.variableName, tags.propertyName], color: CODE.variable },
    { tag: [tags.function(tags.variableName), tags.function(tags.propertyName), tags.definition(tags.variableName)], color: CODE.call },
    { tag: [tags.typeName, tags.className, tags.namespace], color: CODE.type },
    { tag: tags.comment, color: CODE.comment },
    { tag: tags.invalid, color: CODE.invalid },
]);

export const codeDark = [theme, syntaxHighlighting(highlight)];
