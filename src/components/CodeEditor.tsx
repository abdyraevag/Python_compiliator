import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { Compartment, EditorState } from '@codemirror/state';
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
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
  redo,
  undo,
} from '@codemirror/commands';
import {
  bracketMatching,
  defaultHighlightStyle,
  foldGutter,
  foldKeymap,
  indentOnInput,
  indentUnit,
  syntaxHighlighting,
} from '@codemirror/language';
import {
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  completionKeymap,
} from '@codemirror/autocomplete';
import { highlightSelectionMatches, openSearchPanel, search, searchKeymap } from '@codemirror/search';
import { python } from '@codemirror/lang-python';
import { oneDark } from '@codemirror/theme-one-dark';
import type { CursorPosition, ThemeMode } from '../types/ide';

export interface CodeEditorHandle {
  undo: () => void;
  redo: () => void;
  openSearch: () => void;
  jumpToLine: (line: number) => void;
  focus: () => void;
}

interface CodeEditorProps {
  tabId: string;
  code: string;
  theme: ThemeMode;
  fontSize: number;
  initialCursor: CursorPosition;
  onChange: (value: string) => void;
  onCursorChange: (cursor: CursorPosition) => void;
  onRunShortcut: () => void;
}

const lightEditorTheme = EditorView.theme(
  {
    '&': {
      backgroundColor: '#FFFFFF',
      color: '#0F172A',
    },
    '.cm-content': {
      caretColor: '#2563EB',
    },
    '.cm-cursor, .cm-dropCursor': {
      borderLeftColor: '#2563EB',
    },
    '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection':
      {
        backgroundColor: '#DBEAFE',
      },
    '.cm-gutters': {
      backgroundColor: '#F8FAFC',
      color: '#64748B',
      borderRight: '1px solid #E2E8F0',
    },
    '.cm-activeLine': {
      backgroundColor: '#F1F5F9',
    },
    '.cm-activeLineGutter': {
      backgroundColor: '#E2E8F0',
      color: '#0F172A',
      fontWeight: '600',
    },
    '.cm-panels': {
      backgroundColor: '#F8FAFC',
      color: '#0F172A',
      borderTop: '1px solid #E2E8F0',
      borderBottom: '1px solid #E2E8F0',
    },
    '.cm-textfield': {
      backgroundColor: '#FFFFFF',
      border: '1px solid #CBD5E1',
      borderRadius: '4px',
      padding: '2px 6px',
    },
    '.cm-button': {
      backgroundImage: 'none',
      backgroundColor: '#E2E8F0',
      color: '#0F172A',
      border: '1px solid #CBD5E1',
      borderRadius: '4px',
    },
  },
  { dark: false }
);

const darkEditorBase = EditorView.theme(
  {
    '&': {
      backgroundColor: '#0D1117',
    },
    '.cm-gutters': {
      backgroundColor: '#0D1117',
      borderRight: '1px solid #1E293B',
    },
    '.cm-activeLine': {
      backgroundColor: 'rgba(30, 41, 59, 0.45)',
    },
    '.cm-activeLineGutter': {
      backgroundColor: 'rgba(30, 41, 59, 0.7)',
      color: '#E2E8F0',
      fontWeight: '600',
    },
  },
  { dark: true }
);

function createFontSizeTheme(size: number) {
  return EditorView.theme({
    '&': {
      fontSize: `${size}px`,
    },
    '.cm-scroller': {
      fontSize: `${size}px`,
    },
  });
}

export const CodeEditor = forwardRef<CodeEditorHandle, CodeEditorProps>(function CodeEditor(
  { tabId, code, theme, fontSize, initialCursor, onChange, onCursorChange, onRunShortcut },
  ref
) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const themeCompartment = useRef(new Compartment());
  const fontSizeCompartment = useRef(new Compartment());

  const onChangeRef = useRef(onChange);
  const onCursorChangeRef = useRef(onCursorChange);
  const onRunShortcutRef = useRef(onRunShortcut);

  onChangeRef.current = onChange;
  onCursorChangeRef.current = onCursorChange;
  onRunShortcutRef.current = onRunShortcut;

  useEffect(() => {
    const parent = containerRef.current;
    if (!parent) return;

    const state = EditorState.create({
      doc: code,
      extensions: [
        lineNumbers(),
        highlightActiveLineGutter(),
        highlightSpecialChars(),
        history(),
        foldGutter(),
        drawSelection(),
        dropCursor(),
        EditorState.allowMultipleSelections.of(true),
        indentOnInput(),
        indentUnit.of('    '),
        syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
        bracketMatching(),
        closeBrackets(),
        autocompletion(),
        rectangularSelection(),
        crosshairCursor(),
        highlightActiveLine(),
        highlightSelectionMatches(),
        search({ top: true }),
        python(),
        themeCompartment.current.of(
          theme === 'dark' ? [oneDark, darkEditorBase] : [lightEditorTheme]
        ),
        fontSizeCompartment.current.of(createFontSizeTheme(fontSize)),
        keymap.of([
          {
            key: 'Mod-Enter',
            run: () => {
              onRunShortcutRef.current();
              return true;
            },
          },
          {
            key: 'F5',
            run: () => {
              onRunShortcutRef.current();
              return true;
            },
          },
          ...closeBracketsKeymap,
          ...defaultKeymap,
          ...searchKeymap,
          ...historyKeymap,
          ...foldKeymap,
          ...completionKeymap,
          indentWithTab,
        ]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            onChangeRef.current(update.state.doc.toString());
          }
          if (update.selectionSet || update.docChanged) {
            const head = update.state.selection.main.head;
            const lineObj = update.state.doc.lineAt(head);
            onCursorChangeRef.current({
              line: lineObj.number,
              col: head - lineObj.from + 1,
            });
          }
        }),
      ],
    });

    const view = new EditorView({
      state,
      parent,
    });

    viewRef.current = view;

    // Restore initial cursor position safely
    try {
      const clampedLine = Math.min(Math.max(1, initialCursor.line), view.state.doc.lines);
      const lineInfo = view.state.doc.line(clampedLine);
      const pos = Math.min(lineInfo.from + Math.max(0, initialCursor.col - 1), lineInfo.to);
      view.dispatch({
        selection: { anchor: pos },
        scrollIntoView: true,
      });
    } catch {
      // Ignore invalid cursor restore
    }

    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // Re-create editor cleanly when switching tabId so each tab retains independent undo/redo history
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tabId]);

  // Sync external code changes (e.g., loading a file or resetting tab) without losing editor if already matched
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const currentDoc = view.state.doc.toString();
    if (currentDoc !== code) {
      view.dispatch({
        changes: { from: 0, to: currentDoc.length, insert: code },
      });
    }
  }, [code]);

  // Update theme dynamically
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: themeCompartment.current.reconfigure(
        theme === 'dark' ? [oneDark, darkEditorBase] : [lightEditorTheme]
      ),
    });
  }, [theme]);

  // Update font size dynamically
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: fontSizeCompartment.current.reconfigure(createFontSizeTheme(fontSize)),
    });
  }, [fontSize]);

  useImperativeHandle(ref, () => ({
    undo: () => {
      if (viewRef.current) undo(viewRef.current);
    },
    redo: () => {
      if (viewRef.current) redo(viewRef.current);
    },
    openSearch: () => {
      if (viewRef.current) openSearchPanel(viewRef.current);
    },
    jumpToLine: (line: number) => {
      const view = viewRef.current;
      if (!view) return;
      const clamped = Math.min(Math.max(1, line), view.state.doc.lines);
      const lineInfo = view.state.doc.line(clamped);
      view.dispatch({
        selection: { anchor: lineInfo.from, head: lineInfo.to },
        scrollIntoView: true,
      });
      view.focus();
    },
    focus: () => {
      viewRef.current?.focus();
    },
  }));

  return (
    <div
      ref={containerRef}
      className="h-full w-full overflow-hidden bg-white dark:bg-[#0D1117]"
      aria-label="Python код редактору"
    />
  );
});
