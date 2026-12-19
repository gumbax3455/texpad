import React, { useEffect, useImperativeHandle, useRef } from 'react';
import { EditorState, Compartment, StateEffect, StateField } from '@codemirror/state';
import {
  Decoration,
  DecorationSet,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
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
  foldGutter,
  foldKeymap,
  HighlightStyle,
  indentUnit,
  StreamLanguage,
  syntaxHighlighting,
} from '@codemirror/language';
import {
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  Completion,
  CompletionContext,
  CompletionResult,
} from '@codemirror/autocomplete';
import { openSearchPanel, search, searchKeymap } from '@codemirror/search';
import { tags } from '@lezer/highlight';
import { BibEntry, FileKind, ThemeMode } from '../types';

export interface EditorHandle {
  wrapSelection: (prefix: string, suffix: string, placeholder?: string) => void;
  insertSnippet: (snippet: string) => void;
  undo: () => void;
  redo: () => void;
  jumpToLine: (line: number) => void;
  openSearch: () => void;
  focus: () => void;
}

interface CodeMirrorEditorProps {
  fileKey: string;
  value: string;
  kind: FileKind;
  theme: ThemeMode;
  fontSize: number;
  tabSize: 2 | 4;
  wordWrap: boolean;
  academicMode: boolean;
  bibEntries: BibEntry[];
  labelKeys: string[];
  onChange: (nextValue: string) => void;
  onCursorChange: (line: number, col: number) => void;
  onSaveShortcut: () => void;
  onCompileShortcut: () => void;
}

interface LatexStreamState {
  inMath: 'none' | 'inline' | 'display';
}

const latexLanguage = StreamLanguage.define<LatexStreamState>({
  name: 'latex',
  startState: () => ({ inMath: 'none' }),
  token(stream, state) {
    if (stream.match(/^%.*/)) return 'comment';

    // Escaped characters
    if (stream.match(/^\\[$%&#_{}\\]/)) return 'escape';

    // Display math $$
    if (stream.match('$$')) {
      state.inMath = state.inMath === 'display' ? 'none' : 'display';
      return 'keyword';
    }
    if (stream.match('\\[') || stream.match('\\]')) {
      state.inMath = stream.current() === '\\[' ? 'display' : 'none';
      return 'keyword';
    }
    if (stream.match('\\(') || stream.match('\\)')) {
      state.inMath = stream.current() === '\\(' ? 'inline' : 'none';
      return 'keyword';
    }
    if (stream.peek() === '$') {
      stream.next();
      state.inMath = state.inMath === 'inline' ? 'none' : 'inline';
      return 'keyword';
    }

    // \begin{env} / \end{env}
    if (stream.match(/^\\(?:begin|end)\b/)) return 'keyword';

    // Sectioning commands
    if (
      stream.match(
        /^\\(?:documentclass|usepackage|title|author|date|maketitle|tableofcontents|section|subsection|subsubsection|paragraph|input|include|bibliography|bibliographystyle|newcommand|renewcommand)\*?\b/
      )
    ) {
      return 'definitionKeyword';
    }

    // General LaTeX commands
    if (stream.match(/^\\[a-zA-Z@]+\*?/)) {
      return state.inMath !== 'none' ? 'variableName' : 'tagName';
    }

    if (stream.match(/^[{}[\]]/)) return 'bracket';
    if (stream.match(/^[0-9]+(?:\.[0-9]+)?/)) return 'number';

    if (state.inMath !== 'none') {
      stream.next();
      return 'string';
    }

    stream.next();
    return null;
  },
  languageData: {
    commentTokens: { line: '%' },
    closeBrackets: { brackets: ['{', '[', '(', '$'] },
  },
});

const bibtexLanguage = StreamLanguage.define({
  name: 'bibtex',
  startState: () => ({}),
  token(stream) {
    if (stream.match(/^%.*/)) return 'comment';
    if (stream.match(/^@[a-zA-Z]+/)) return 'keyword';
    if (stream.match(/^[a-zA-Z0-9_-]+(?=\s*=)/)) return 'propertyName';
    if (stream.match(/^"[^"]*"/)) return 'string';
    if (stream.match(/^[{}(),=]/)) return 'bracket';
    if (stream.match(/^[0-9]+/)) return 'number';
    stream.next();
    return null;
  },
  languageData: {
    closeBrackets: { brackets: ['{', '"', '('] },
  },
});

const darkHighlightStyle = HighlightStyle.define([
  { tag: tags.comment, color: '#6b8778', fontStyle: 'italic' },
  { tag: tags.keyword, color: '#47d192', fontWeight: '600' },
  { tag: tags.definitionKeyword, color: '#70e0aa', fontWeight: '600' },
  { tag: tags.tagName, color: '#7dcfa4' },
  { tag: tags.propertyName, color: '#84d9b0' },
  { tag: tags.string, color: '#d7c27d' },
  { tag: tags.number, color: '#e5a97c' },
  { tag: tags.bracket, color: '#8fa99b' },
  { tag: tags.variableName, color: '#9ee6c2' },
  { tag: tags.escape, color: '#c4b5fd' },
]);

const lightHighlightStyle = HighlightStyle.define([
  { tag: tags.comment, color: '#6c8577', fontStyle: 'italic' },
  { tag: tags.keyword, color: '#146c43', fontWeight: '600' },
  { tag: tags.definitionKeyword, color: '#0f5132', fontWeight: '600' },
  { tag: tags.tagName, color: '#196946' },
  { tag: tags.propertyName, color: '#145338' },
  { tag: tags.string, color: '#8c5a14' },
  { tag: tags.number, color: '#9c4221' },
  { tag: tags.bracket, color: '#587064' },
  { tag: tags.variableName, color: '#0c5c38' },
  { tag: tags.escape, color: '#6b3fa0' },
]);

const STATIC_LATEX_COMMANDS: Completion[] = [
  { label: '\\section{}', apply: '\\section{}', detail: 'Section heading', type: 'keyword' },
  { label: '\\subsection{}', apply: '\\subsection{}', detail: 'Subsection heading', type: 'keyword' },
  { label: '\\subsubsection{}', apply: '\\subsubsection{}', detail: 'Subsubsection heading', type: 'keyword' },
  { label: '\\textbf{}', apply: '\\textbf{}', detail: 'Bold text', type: 'function' },
  { label: '\\textit{}', apply: '\\textit{}', detail: 'Italic text', type: 'function' },
  { label: '\\emph{}', apply: '\\emph{}', detail: 'Emphasized text', type: 'function' },
  { label: '\\texttt{}', apply: '\\texttt{}', detail: 'Monospace text', type: 'function' },
  { label: '\\cite{}', apply: '\\cite{}', detail: 'Citation reference', type: 'function' },
  { label: '\\ref{}', apply: '\\ref{}', detail: 'Cross-reference', type: 'function' },
  { label: '\\eqref{}', apply: '\\eqref{}', detail: 'Equation reference', type: 'function' },
  { label: '\\label{}', apply: '\\label{}', detail: 'Define label', type: 'function' },
  { label: '\\includegraphics{}', apply: '\\includegraphics[width=0.85\\textwidth]{}', detail: 'Insert image', type: 'function' },
  { label: '\\begin{equation}', apply: '\\begin{equation}\n  \n\\end{equation}', detail: 'Numbered equation', type: 'keyword' },
  { label: '\\begin{align}', apply: '\\begin{align}\n  \n\\end{align}', detail: 'Aligned equations', type: 'keyword' },
  { label: '\\begin{itemize}', apply: '\\begin{itemize}\n  \\item \n\\end{itemize}', detail: 'Bulleted list', type: 'keyword' },
  { label: '\\begin{enumerate}', apply: '\\begin{enumerate}\n  \\item \n\\end{enumerate}', detail: 'Numbered list', type: 'keyword' },
  { label: '\\begin{figure}', apply: '\\begin{figure}\n  \\centering\n  \\includegraphics[width=0.85\\textwidth]{}\n  \\caption{}\n\\end{figure}', detail: 'Figure float', type: 'keyword' },
  { label: '\\begin{table}', apply: '\\begin{table}\n  \\centering\n  \\caption{}\n  \\begin{tabular}{l r}\n    \\toprule\n    A & B \\\\\n    \\midrule\n    1 & 2 \\\\\n    \\bottomrule\n  \\end{tabular}\n\\end{table}', detail: 'Table float', type: 'keyword' },
  { label: '\\frac{}{}', apply: '\\frac{}{}', detail: 'Fraction', type: 'function' },
  { label: '\\sum_{}^{}', apply: '\\sum_{i=1}^{n}', detail: 'Summation', type: 'function' },
  { label: '\\int_{}^{}', apply: '\\int_{a}^{b}', detail: 'Integral', type: 'function' },
  { label: '\\sqrt{}', apply: '\\sqrt{}', detail: 'Square root', type: 'function' },
];

// Line flash highlight effect for jumpToLine
const setFlashLine = StateEffect.define<number | null>();
const flashLineField = StateField.define<DecorationSet>({
  create() {
    return Decoration.none;
  },
  update(decos, tr) {
    for (const e of tr.effects) {
      if (e.is(setFlashLine)) {
        if (e.value === null) return Decoration.none;
        const lineCount = tr.state.doc.lines;
        const lineNum = Math.min(Math.max(1, e.value), lineCount);
        const line = tr.state.doc.line(lineNum);
        return Decoration.set([
          Decoration.line({ class: 'cm-flash-line' }).range(line.from),
        ]);
      }
    }
    return decos.map(tr.changes);
  },
  provide: (f) => EditorView.decorations.from(f),
});

function buildEditorTheme(theme: ThemeMode, fontSize: number) {
  const isLight = theme === 'light';
  const isMatrix = theme === 'matrix';
  const isDark = !isLight;

  const editorBg = isLight ? '#ffffff' : isMatrix ? '#0d1310' : '#111114';
  const editorText = isLight ? '#132019' : isMatrix ? '#e3ede7' : '#e6e6eb';
  const gutterBg = isLight ? '#f4f8f5' : isMatrix ? '#0b100d' : '#0d0d10';
  const gutterText = isLight ? '#7b9285' : isMatrix ? '#546b5e' : '#63636e';
  const gutterBorder = isLight ? '#dce7e0' : isMatrix ? '#1e2b24' : '#25252b';
  const activeGutterBg = isLight ? '#e4efe9' : isMatrix ? '#14241c' : '#1b1b20';
  const activeGutterText = isLight ? '#145338' : isMatrix ? '#9fd8ba' : '#a1a1aa';
  const activeLineBg = isLight
    ? 'rgba(20, 83, 56, 0.05)'
    : isMatrix
    ? 'rgba(34, 139, 91, 0.08)'
    : 'rgba(255, 255, 255, 0.035)';
  const tooltipBg = isLight ? '#ffffff' : isMatrix ? '#141c18' : '#18181c';
  const tooltipBorder = isLight ? '#c9dbd1' : isMatrix ? '#25382e' : '#2c2c34';

  return EditorView.theme(
    {
      '&': {
        height: '100%',
        fontSize: `${fontSize}px`,
        backgroundColor: editorBg,
        color: editorText,
      },
      '.cm-scroller': {
        fontFamily: "'JetBrains Mono', 'Fira Code', ui-monospace, SFMono-Regular, Menlo, monospace",
        lineHeight: '1.6',
        overflow: 'auto',
      },
      '.cm-content': {
        padding: '14px 0',
        caretColor: '#2ea86f',
      },
      '.cm-gutters': {
        backgroundColor: gutterBg,
        color: gutterText,
        borderRight: `1px solid ${gutterBorder}`,
        paddingRight: '4px',
      },
      '.cm-activeLineGutter': {
        backgroundColor: activeGutterBg,
        color: activeGutterText,
      },
      '.cm-activeLine': {
        backgroundColor: activeLineBg,
      },
      '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
        backgroundColor: isDark ? 'rgba(46, 168, 111, 0.25)' : 'rgba(34, 139, 91, 0.18)',
      },
      '.cm-matchingBracket': {
        backgroundColor: isDark ? 'rgba(46, 168, 111, 0.28)' : 'rgba(34, 139, 91, 0.22)',
        outline: `1px solid ${isDark ? '#2ea86f' : '#195c3f'}`,
        borderRadius: '2px',
      },
      '.cm-flash-line': {
        backgroundColor: isDark ? 'rgba(46, 168, 111, 0.28)' : 'rgba(46, 168, 111, 0.22)',
        transition: 'background-color 0.6s ease',
      },
      '.cm-tooltip.cm-tooltip-autocomplete': {
        backgroundColor: tooltipBg,
        border: `1px solid ${tooltipBorder}`,
        borderRadius: '8px',
        boxShadow: '0 10px 30px rgba(0, 0, 0, 0.28)',
      },
      '.cm-tooltip-autocomplete ul li[aria-selected]': {
        backgroundColor: '#195c3f',
        color: '#ffffff',
      },
      '.cm-panels': {
        backgroundColor: 'var(--bg-elevated)',
        color: 'var(--text-primary)',
        borderBottom: '1px solid var(--border)',
      },
      '.cm-searchMatch': {
        backgroundColor: 'rgba(234, 179, 8, 0.28)',
      },
      '.cm-searchMatch.cm-searchMatch-selected': {
        backgroundColor: 'rgba(46, 168, 111, 0.42)',
      },
    },
    { dark: isDark }
  );
}

export const CodeMirrorEditor = React.forwardRef<EditorHandle, CodeMirrorEditorProps>(
  function CodeMirrorEditor(
    {
      fileKey,
      value,
      kind,
      theme,
      fontSize,
      tabSize,
      wordWrap,
      academicMode,
      bibEntries,
      labelKeys,
      onChange,
      onCursorChange,
      onSaveShortcut,
      onCompileShortcut,
    },
    ref
  ) {
    const hostRef = useRef<HTMLDivElement | null>(null);
    const viewRef = useRef<EditorView | null>(null);

    const themeCompartment = useRef(new Compartment()).current;
    const syntaxCompartment = useRef(new Compartment()).current;
    const langCompartment = useRef(new Compartment()).current;
    const wrapCompartment = useRef(new Compartment()).current;
    const tabCompartment = useRef(new Compartment()).current;

    const latestRefs = useRef({
      onChange,
      onCursorChange,
      onSaveShortcut,
      onCompileShortcut,
      academicMode,
      bibEntries,
      labelKeys,
      kind,
    });
    latestRefs.current = {
      onChange,
      onCursorChange,
      onSaveShortcut,
      onCompileShortcut,
      academicMode,
      bibEntries,
      labelKeys,
      kind,
    };

    const flashTimerRef = useRef<number | null>(null);

    useEffect(() => {
      if (!hostRef.current) return;

      const latexCompletionSource = (context: CompletionContext): CompletionResult | null => {
        if (latestRefs.current.kind !== 'tex') return null;

        // 1. \cite{...} autocomplete in Academic Mode
        const citeMatch = context.matchBefore(/\\cite[pt]?\{[^}]*/);
        if (citeMatch && latestRefs.current.academicMode) {
          const braceIdx = citeMatch.text.indexOf('{');
          const afterBrace = citeMatch.text.slice(braceIdx + 1);
          const lastComma = afterBrace.lastIndexOf(',');
          const tokenStart =
            citeMatch.from + braceIdx + 1 + (lastComma >= 0 ? lastComma + 1 : 0);
          const rawPrefix = citeMatch.text.slice(
            braceIdx + 1 + (lastComma >= 0 ? lastComma + 1 : 0)
          );
          const leadingWs = /^\s*/.exec(rawPrefix)?.[0].length ?? 0;

          const options: Completion[] = latestRefs.current.bibEntries.map((b) => ({
            label: b.key,
            detail: b.fields.year ?? b.type,
            info: `${b.fields.author ?? ''} — ${b.fields.title ?? ''}`.trim(),
            type: 'variable',
          }));

          return {
            from: tokenStart + leadingWs,
            options,
            validFor: /^[a-zA-Z0-9_:-]*$/,
          };
        }

        // 2. \ref{...} / \eqref{...} autocomplete
        const refMatch = context.matchBefore(/\\(?:eq)?ref\{[^}]*/);
        if (refMatch) {
          const braceIdx = refMatch.text.indexOf('{');
          return {
            from: refMatch.from + braceIdx + 1,
            options: latestRefs.current.labelKeys.map((k) => ({
              label: k,
              detail: 'label',
              type: 'constant',
            })),
            validFor: /^[a-zA-Z0-9_:-]*$/,
          };
        }

        // 3. Static LaTeX commands starting with "\"
        const cmdMatch = context.matchBefore(/\\[a-zA-Z]*/);
        if (cmdMatch) {
          return {
            from: cmdMatch.from,
            options: STATIC_LATEX_COMMANDS,
            validFor: /^\\[a-zA-Z]*$/,
          };
        }

        return null;
      };

      // Environment auto-closer when user types '}' on \begin{env}
      const envAutoCloser = EditorView.inputHandler.of((view, from, to, text) => {
        if (text !== '}' || latestRefs.current.kind !== 'tex') return false;
        const line = view.state.doc.lineAt(from);
        const before = line.text.slice(0, from - line.from) + '}';
        const after = line.text.slice(to - line.from);
        const beginMatch = /\\begin\{([a-zA-Z*]+)\}$/.exec(before);
        if (!beginMatch || after.trim().length > 0) return false;

        const envName = beginMatch[1];
        if (envName === 'document') return false;

        // Avoid duplicating if \end{envName} already appears on next lines
        const remaining = view.state.doc.sliceString(to, Math.min(view.state.doc.length, to + 200));
        if (remaining.trimStart().startsWith(`\\end{${envName}}`)) return false;

        const indentMatch = /^(\s*)/.exec(line.text);
        const indent = indentMatch ? indentMatch[1] : '';
        const innerIndent = indent + '  ';
        const insertText = `}\n${innerIndent}\n${indent}\\end{${envName}}`;
        const cursorPos = from + 2 + innerIndent.length;

        view.dispatch({
          changes: { from, to, insert: insertText },
          selection: { anchor: cursorPos },
        });
        return true;
      });

      const customShortcuts = keymap.of([
        {
          key: 'Mod-b',
          run: (view) => {
            wrapRangeInView(view, '\\textbf{', '}', 'bold text');
            return true;
          },
        },
        {
          key: 'Mod-i',
          run: (view) => {
            wrapRangeInView(view, '\\textit{', '}', 'italic text');
            return true;
          },
        },
        {
          key: 'Mod-s',
          run: () => {
            latestRefs.current.onSaveShortcut();
            return true;
          },
        },
        {
          key: 'Mod-Enter',
          run: () => {
            latestRefs.current.onCompileShortcut();
            return true;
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
          foldGutter(),
          bracketMatching(),
          closeBrackets(),
          search({ top: true }),
          flashLineField,
          autocompletion({
            override: [latexCompletionSource],
            activateOnTyping: true,
          }),
          envAutoCloser,
          customShortcuts,
          keymap.of([
            ...closeBracketsKeymap,
            ...defaultKeymap,
            ...searchKeymap,
            ...historyKeymap,
            ...foldKeymap,
            indentWithTab,
          ]),
          themeCompartment.of(buildEditorTheme(theme, fontSize)),
          syntaxCompartment.of(
            syntaxHighlighting(theme === 'light' ? lightHighlightStyle : darkHighlightStyle)
          ),
          langCompartment.of(kind === 'bib' ? bibtexLanguage : latexLanguage),
          wrapCompartment.of(wordWrap ? EditorView.lineWrapping : []),
          tabCompartment.of([
            EditorState.tabSize.of(tabSize),
            indentUnit.of(' '.repeat(tabSize)),
          ]),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) {
              latestRefs.current.onChange(update.state.doc.toString());
            }
            if (update.selectionSet || update.docChanged) {
              const head = update.state.selection.main.head;
              const line = update.state.doc.lineAt(head);
              latestRefs.current.onCursorChange(line.number, head - line.from + 1);
            }
          }),
        ],
      });

      const view = new EditorView({ state, parent: hostRef.current });
      viewRef.current = view;

      return () => {
        if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
        view.destroy();
        viewRef.current = null;
      };
      // Recreate editor cleanly when switching active fileKey
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [fileKey]);

    // Sync external value edits (e.g. snapshot restore or BibTeX add entry)
    useEffect(() => {
      const view = viewRef.current;
      if (!view) return;
      const current = view.state.doc.toString();
      if (current !== value) {
        view.dispatch({
          changes: { from: 0, to: current.length, insert: value },
        });
      }
    }, [value]);

    // Reconfigure theme / font / wrap / tab / language without losing undo history
    useEffect(() => {
      const view = viewRef.current;
      if (!view) return;
      view.dispatch({
        effects: [
          themeCompartment.reconfigure(buildEditorTheme(theme, fontSize)),
          syntaxCompartment.reconfigure(
            syntaxHighlighting(theme === 'light' ? lightHighlightStyle : darkHighlightStyle)
          ),
          langCompartment.reconfigure(kind === 'bib' ? bibtexLanguage : latexLanguage),
          wrapCompartment.reconfigure(wordWrap ? EditorView.lineWrapping : []),
          tabCompartment.reconfigure([
            EditorState.tabSize.of(tabSize),
            indentUnit.of(' '.repeat(tabSize)),
          ]),
        ],
      });
    }, [theme, fontSize, kind, wordWrap, tabSize, themeCompartment, syntaxCompartment, langCompartment, wrapCompartment, tabCompartment]);

    useImperativeHandle(ref, () => ({
      wrapSelection(prefix, suffix, placeholder = '') {
        const view = viewRef.current;
        if (!view) return;
        wrapRangeInView(view, prefix, suffix, placeholder);
        view.focus();
      },
      insertSnippet(snippet) {
        const view = viewRef.current;
        if (!view) return;
        const { from, to } = view.state.selection.main;
        view.dispatch({
          changes: { from, to, insert: snippet },
          selection: { anchor: from + snippet.length },
        });
        view.focus();
      },
      undo() {
        const view = viewRef.current;
        if (view) {
          undo(view);
          view.focus();
        }
      },
      redo() {
        const view = viewRef.current;
        if (view) {
          redo(view);
          view.focus();
        }
      },
      jumpToLine(lineNumber: number) {
        const view = viewRef.current;
        if (!view) return;
        const safeLine = Math.min(Math.max(1, lineNumber), view.state.doc.lines);
        const line = view.state.doc.line(safeLine);
        view.dispatch({
          selection: { anchor: line.from },
          effects: [
            EditorView.scrollIntoView(line.from, { y: 'center' }),
            setFlashLine.of(safeLine),
          ],
        });
        view.focus();
        if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
        flashTimerRef.current = window.setTimeout(() => {
          viewRef.current?.dispatch({ effects: setFlashLine.of(null) });
        }, 1200);
      },
      openSearch() {
        const view = viewRef.current;
        if (view) {
          openSearchPanel(view);
        }
      },
      focus() {
        viewRef.current?.focus();
      },
    }));

    return <div ref={hostRef} className="cm-host" />;
  }
);

function wrapRangeInView(
  view: EditorView,
  prefix: string,
  suffix: string,
  placeholder: string
): void {
  const { from, to } = view.state.selection.main;
  const selected = view.state.sliceDoc(from, to);
  const content = selected || placeholder;
  const insert = `${prefix}${content}${suffix}`;
  view.dispatch({
    changes: { from, to, insert },
    selection: {
      anchor: from + prefix.length,
      head: from + prefix.length + content.length,
    },
  });
}
