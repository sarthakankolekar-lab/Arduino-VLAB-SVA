import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { EditorView } from '@codemirror/view';
import { tags } from '@lezer/highlight';

export const arduinoEditorTheme = EditorView.theme(
  {
    '&': {
      color: '#EAF4FF',
      backgroundColor: '#07111F',
      fontSize: '13px',
      fontFamily: "var(--font-mono, 'JetBrains Mono', ui-monospace, monospace)",
      height: '100%',
    },
    '.cm-scroller': {
      overflow: 'auto',
      fontFamily: "var(--font-mono, 'JetBrains Mono', ui-monospace, monospace)",
      lineHeight: '1.62',
    },
    '.cm-content': {
      caretColor: '#38BDF8',
      padding: '14px 4px',
      minHeight: '100%',
    },
    '.cm-cursor, .cm-dropCursor': {
      borderLeftColor: '#38BDF8',
      borderLeftWidth: '2px',
    },
    '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection':
      {
        backgroundColor: 'rgba(56, 189, 248, 0.24)',
      },
    '.cm-gutters': {
      backgroundColor: '#060E1A',
      color: '#64748B',
      borderRight: '1px solid rgba(186, 230, 253, 0.1)',
      minWidth: '38px',
    },
    '.cm-lineNumbers .cm-gutterElement': {
      padding: '0 10px 0 8px',
      fontSize: '11.5px',
    },
    '.cm-activeLine': {
      backgroundColor: 'rgba(56, 189, 248, 0.06)',
    },
    '.cm-activeLineGutter': {
      backgroundColor: 'rgba(56, 189, 248, 0.12)',
      color: '#BAE6FD',
    },
    '&.cm-focused .cm-matchingBracket, &.cm-focused .cm-nonmatchingBracket': {
      backgroundColor: 'rgba(56, 189, 248, 0.22)',
      outline: '1px solid rgba(56, 189, 248, 0.65)',
      borderRadius: '2px',
    },
    '.cm-tooltip': {
      backgroundColor: '#0A1628',
      border: '1px solid rgba(56, 189, 248, 0.35)',
      borderRadius: '8px',
      color: '#EAF4FF',
      boxShadow: '0 12px 28px rgba(2, 6, 14, 0.78)',
    },
    '.cm-tooltip-autocomplete > ul': {
      fontFamily: "var(--font-mono, 'JetBrains Mono', ui-monospace, monospace)",
      fontSize: '12px',
    },
    '.cm-tooltip-autocomplete > ul > li[aria-selected]': {
      backgroundColor: 'rgba(37, 99, 235, 0.38)',
      color: '#EAF4FF',
    },
    '.cm-completionDetail': {
      color: '#94A3B8',
      fontStyle: 'normal',
      marginLeft: '8px',
    },
    '.cm-diagnostic-error': {
      borderLeft: '3px solid #EF4444',
      padding: '4px 8px',
      backgroundColor: 'rgba(127, 29, 29, 0.25)',
    },
    '.cm-diagnostic-warning': {
      borderLeft: '3px solid #F59E0B',
      padding: '4px 8px',
      backgroundColor: 'rgba(120, 53, 15, 0.25)',
    },
  },
  { dark: true },
);

const arduinoHighlightStyle = HighlightStyle.define([
  { tag: [tags.keyword, tags.modifier, tags.controlKeyword], color: '#38BDF8', fontWeight: '600' },
  { tag: [tags.typeName, tags.className, tags.standard(tags.typeName)], color: '#7DD3FC' },
  { tag: [tags.function(tags.variableName), tags.function(tags.propertyName)], color: '#BAE6FD' },
  { tag: [tags.string, tags.special(tags.string)], color: '#34D399' },
  { tag: [tags.number, tags.bool, tags.atom], color: '#FBBF24' },
  { tag: [tags.comment, tags.lineComment, tags.blockComment], color: '#64748B', fontStyle: 'italic' },
  { tag: [tags.meta, tags.processingInstruction], color: '#A78BFA' },
  { tag: [tags.operator, tags.punctuation], color: '#94A3B8' },
]);

export const arduinoSyntaxHighlighting = syntaxHighlighting(arduinoHighlightStyle);
