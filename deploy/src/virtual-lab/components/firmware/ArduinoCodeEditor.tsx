import { useEffect, useRef } from 'react';
import {
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  closeCompletion,
  completionKeymap,
  completionStatus,
} from '@codemirror/autocomplete';
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
} from '@codemirror/commands';
import { cpp } from '@codemirror/lang-cpp';
import {
  bracketMatching,
  indentOnInput,
  indentRange,
  indentUnit,
} from '@codemirror/language';
import { lintGutter, setDiagnostics, type Diagnostic } from '@codemirror/lint';
import { EditorState } from '@codemirror/state';
import {
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
} from '@codemirror/view';
import type { EditorDiagnostic } from '../../simulation/avr/SketchTypes';
import { arduinoUnoCompletionSource } from '../../simulation/avr/editor/arduinoCompletions';
import {
  arduinoEditorTheme,
  arduinoSyntaxHighlighting,
} from '../../simulation/avr/editor/arduinoTheme';

export interface ArduinoCodeEditorProps {
  value: string;
  diagnostics: EditorDiagnostic[];
  jumpToLine?: { line: number; column?: number; nonce: number } | null;
  onChange: (nextCode: string) => void;
  onSaveShortcut?: () => void;
  formatTriggerCount?: number;
}

function toCmDiagnostics(doc: EditorState['doc'], items: EditorDiagnostic[]): Diagnostic[] {
  const out: Diagnostic[] = [];
  for (const item of items) {
    const safeLine = Math.max(1, Math.min(doc.lines, item.line));
    const lineObj = doc.line(safeLine);
    const colOffset = item.column ? Math.max(0, item.column - 1) : 0;
    const from = Math.min(lineObj.to, lineObj.from + colOffset);
    const to = Math.max(from, lineObj.to);
    out.push({
      from,
      to,
      severity: item.severity,
      message: item.message,
    });
  }
  return out;
}

export default function ArduinoCodeEditor({
  value,
  diagnostics,
  jumpToLine,
  onChange,
  onSaveShortcut,
  formatTriggerCount = 0,
}: ArduinoCodeEditorProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onSaveRef = useRef(onSaveShortcut);
  onSaveRef.current = onSaveShortcut;

  useEffect(() => {
    const parent = containerRef.current;
    if (!parent) return;

    const saveShortcutKeymap = keymap.of([
      {
        key: 'Mod-s',
        preventDefault: true,
        run: () => {
          onSaveRef.current?.();
          return true;
        },
      },
      {
        key: 'Escape',
        run: (view) => {
          if (completionStatus(view.state) !== null) {
            return closeCompletion(view);
          }
          return false;
        },
      },
    ]);

    const state = EditorState.create({
      doc: value,
      extensions: [
        lineNumbers(),
        highlightActiveLineGutter(),
        highlightActiveLine(),
        history(),
        bracketMatching(),
        closeBrackets(),
        indentOnInput(),
        indentUnit.of('  '),
        cpp(),
        autocompletion({
          override: [arduinoUnoCompletionSource],
          activateOnTyping: true,
        }),
        lintGutter(),
        arduinoEditorTheme,
        arduinoSyntaxHighlighting,
        saveShortcutKeymap,
        keymap.of([
          indentWithTab,
          ...closeBracketsKeymap,
          ...completionKeymap,
          ...historyKeymap,
          ...defaultKeymap,
        ]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            onChangeRef.current(update.state.doc.toString());
          }
        }),
        EditorView.domEventHandlers({
          keydown: (event, view) => {
            if (event.key === 'Escape' && completionStatus(view.state) !== null) {
              closeCompletion(view);
              event.stopPropagation();
            }
          },
        }),
      ],
    });

    const view = new EditorView({ state, parent });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // Mount CodeMirror once per editor lifecycle; external text changes sync below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync external document replacements (New, Open, Reset Template, Draft recovery)
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (value !== current) {
      view.dispatch({
        changes: { from: 0, to: current.length, insert: value },
      });
    }
  }, [value]);

  // Map compiler diagnostics cleanly into @codemirror/lint markers
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const mapped = toCmDiagnostics(view.state.doc, diagnostics);
    view.dispatch(setDiagnostics(view.state, mapped));
  }, [diagnostics]);

  // Apply syntax-driven C++ indentation when Format button triggers
  useEffect(() => {
    if (formatTriggerCount <= 0) return;
    const view = viewRef.current;
    if (!view) return;
    const changes = indentRange(view.state, 0, view.state.doc.length);
    if (!changes.empty) {
      view.dispatch({ changes });
    }
  }, [formatTriggerCount]);

  // Navigate cursor and scroll when a clickable compiler diagnostic is selected
  useEffect(() => {
    if (!jumpToLine) return;
    const view = viewRef.current;
    if (!view) return;
    const safeLine = Math.max(1, Math.min(view.state.doc.lines, jumpToLine.line));
    const lineObj = view.state.doc.line(safeLine);
    const colOffset = jumpToLine.column ? Math.max(0, jumpToLine.column - 1) : 0;
    const anchor = Math.min(lineObj.to, lineObj.from + colOffset);
    view.dispatch({
      selection: { anchor },
      effects: EditorView.scrollIntoView(anchor, { y: 'center' }),
    });
    view.focus();
  }, [jumpToLine]);

  return (
    <div
      data-arduino-code-editor="true"
      onKeyDownCapture={(e) => {
        if (
          e.key === 'Escape' &&
          viewRef.current &&
          completionStatus(viewRef.current.state) !== null
        ) {
          closeCompletion(viewRef.current);
          e.preventDefault();
          e.stopPropagation();
        }
      }}
      className="h-full min-h-[260px] w-full overflow-hidden rounded-xl border border-[rgba(186,230,253,0.16)] bg-[#07111F] shadow-inner focus-within:border-[#38BDF8]"
    >
      <div ref={containerRef} className="h-full w-full" />
    </div>
  );
}
