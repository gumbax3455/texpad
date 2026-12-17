import React, { useEffect, useRef, useState } from 'react';
import {
  Bold,
  BookOpen,
  ChevronDown,
  Image as ImageIcon,
  Italic,
  List,
  ListOrdered,
  Redo2,
  Search,
  Sigma,
  Table as TableIcon,
  Undo2,
} from 'lucide-react';
import { BibEntry, ProjectAsset } from '../types';

interface ToolbarProps {
  academicMode: boolean;
  bibEntries: BibEntry[];
  assets: ProjectAsset[];
  wordCount: number;
  charCount: number;
  cursorLine: number;
  cursorCol: number;
  onWrapSelection: (prefix: string, suffix: string, placeholder?: string) => void;
  onInsertSnippet: (snippet: string) => void;
  onUndo: () => void;
  onRedo: () => void;
  onOpenSearch: () => void;
}

export const Toolbar: React.FC<ToolbarProps> = ({
  academicMode,
  bibEntries,
  assets,
  wordCount,
  charCount,
  cursorLine,
  cursorCol,
  onWrapSelection,
  onInsertSnippet,
  onUndo,
  onRedo,
  onOpenSearch,
}) => {
  const [openMenu, setOpenMenu] = useState<'section' | 'table' | 'cite' | 'figure' | 'eq' | null>(null);
  const [hoverGrid, setHoverGrid] = useState<[number, number]>([3, 3]);
  const barRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const insertTable = (rows: number, cols: number) => {
    const colSpec = Array.from({ length: cols }, () => 'l').join(' ');
    const header = Array.from({ length: cols }, (_, c) => `Col ${c + 1}`).join(' & ') + ' \\\\';
    const bodyRows = Array.from({ length: Math.max(1, rows - 1) }, () =>
      Array.from({ length: cols }, () => 'Cell').join(' & ') + ' \\\\'
    ).join('\n    ');
    const snippet = `\\begin{table}\n  \\centering\n  \\caption{Table caption}\n  \\begin{tabular}{${colSpec}}\n    \\toprule\n    ${header}\n    \\midrule\n    ${bodyRows}\n    \\bottomrule\n  \\end{tabular}\n\\end{table}\n`;
    onInsertSnippet(snippet);
    setOpenMenu(null);
  };

  return (
    <div ref={barRef} className="editor-toolbar" role="toolbar" aria-label="LaTeX formatting toolbar">
      <div className="toolbar-group">
        <button
          type="button"
          className="tb-btn"
          title="Undo (Ctrl/Cmd+Z)"
          onClick={onUndo}
        >
          <Undo2 size={15} />
        </button>
        <button
          type="button"
          className="tb-btn"
          title="Redo (Ctrl/Cmd+Shift+Z)"
          onClick={onRedo}
        >
          <Redo2 size={15} />
        </button>
      </div>

      <span className="tb-sep" />

      <div className="toolbar-group">
        <button
          type="button"
          className="tb-btn tb-btn-text"
          title="Bold (Ctrl/Cmd+B)"
          onClick={() => onWrapSelection('\\textbf{', '}', 'bold text')}
        >
          <Bold size={15} />
        </button>
        <button
          type="button"
          className="tb-btn tb-btn-text"
          title="Italic (Ctrl/Cmd+I)"
          onClick={() => onWrapSelection('\\textit{', '}', 'italic text')}
        >
          <Italic size={15} />
        </button>

        {/* Section dropdown */}
        <div className="tb-dropdown-wrap">
          <button
            type="button"
            className={`tb-btn tb-btn-label ${openMenu === 'section' ? 'active' : ''}`}
            title="Insert Section Heading"
            onClick={() => setOpenMenu(openMenu === 'section' ? null : 'section')}
          >
            <span>Section</span>
            <ChevronDown size={13} />
          </button>
          {openMenu === 'section' && (
            <div className="tb-popover">
              <button
                type="button"
                className="tb-pop-item"
                onClick={() => {
                  onInsertSnippet('\n\\section{Section Title}\n');
                  setOpenMenu(null);
                }}
              >
                <code>\section{'{...}'}</code>
                <span>Top-level section</span>
              </button>
              <button
                type="button"
                className="tb-pop-item"
                onClick={() => {
                  onInsertSnippet('\n\\subsection{Subsection Title}\n');
                  setOpenMenu(null);
                }}
              >
                <code>\subsection{'{...}'}</code>
                <span>Subsection</span>
              </button>
              <button
                type="button"
                className="tb-pop-item"
                onClick={() => {
                  onInsertSnippet('\n\\subsubsection{Subsubsection Title}\n');
                  setOpenMenu(null);
                }}
              >
                <code>\subsubsection{'{...}'}</code>
                <span>Subsubsection</span>
              </button>
            </div>
          )}
        </div>
      </div>

      <span className="tb-sep" />

      <div className="toolbar-group">
        <button
          type="button"
          className="tb-btn"
          title="Bulleted List (itemize)"
          onClick={() =>
            onInsertSnippet('\n\\begin{itemize}\n  \\item First item\n  \\item Second item\n\\end{itemize}\n')
          }
        >
          <List size={15} />
        </button>
        <button
          type="button"
          className="tb-btn"
          title="Numbered List (enumerate)"
          onClick={() =>
            onInsertSnippet('\n\\begin{enumerate}\n  \\item First item\n  \\item Second item\n\\end{enumerate}\n')
          }
        >
          <ListOrdered size={15} />
        </button>

        {/* Table Grid Picker */}
        <div className="tb-dropdown-wrap">
          <button
            type="button"
            className={`tb-btn ${openMenu === 'table' ? 'active' : ''}`}
            title="Table Generator"
            onClick={() => setOpenMenu(openMenu === 'table' ? null : 'table')}
          >
            <TableIcon size={15} />
          </button>
          {openMenu === 'table' && (
            <div className="tb-popover tb-table-picker">
              <div className="tb-pop-header">
                Insert Table ({hoverGrid[0]} × {hoverGrid[1]})
              </div>
              <div className="table-grid">
                {Array.from({ length: 6 }, (_, r) =>
                  Array.from({ length: 6 }, (_, c) => {
                    const active = r < hoverGrid[0] && c < hoverGrid[1];
                    return (
                      <button
                        key={`${r}-${c}`}
                        type="button"
                        aria-label={`${r + 1} rows by ${c + 1} columns`}
                        className={`table-grid-cell ${active ? 'active' : ''}`}
                        onMouseEnter={() => setHoverGrid([r + 1, c + 1])}
                        onClick={() => insertTable(r + 1, c + 1)}
                      />
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>

        {/* Equation Menu */}
        <div className="tb-dropdown-wrap">
          <button
            type="button"
            className={`tb-btn ${openMenu === 'eq' ? 'active' : ''}`}
            title="Insert Math / Equation"
            onClick={() => setOpenMenu(openMenu === 'eq' ? null : 'eq')}
          >
            <Sigma size={15} />
          </button>
          {openMenu === 'eq' && (
            <div className="tb-popover">
              <button
                type="button"
                className="tb-pop-item"
                onClick={() => {
                  onWrapSelection('$', '$', 'x^2 + y^2 = r^2');
                  setOpenMenu(null);
                }}
              >
                <code>$ ... $</code>
                <span>Inline math</span>
              </button>
              <button
                type="button"
                className="tb-pop-item"
                onClick={() => {
                  onInsertSnippet('\n\\begin{equation}\n  E = mc^2\n\\end{equation}\n');
                  setOpenMenu(null);
                }}
              >
                <code>\begin{'{equation}'}</code>
                <span>Numbered equation</span>
              </button>
              <button
                type="button"
                className="tb-pop-item"
                onClick={() => {
                  onInsertSnippet('\n\\begin{align}\n  a &= b + c \\\\\n  d &= e + f\n\\end{align}\n');
                  setOpenMenu(null);
                }}
              >
                <code>\begin{'{align}'}</code>
                <span>Multi-line aligned</span>
              </button>
            </div>
          )}
        </div>

        {/* Citations Picker */}
        <div className="tb-dropdown-wrap">
          <button
            type="button"
            className={`tb-btn tb-btn-label ${openMenu === 'cite' ? 'active' : ''}`}
            title="Insert Citation"
            onClick={() => setOpenMenu(openMenu === 'cite' ? null : 'cite')}
          >
            <BookOpen size={14} />
            <span>Cite</span>
          </button>
          {openMenu === 'cite' && (
            <div className="tb-popover tb-popover-wide">
              <div className="tb-pop-header">Insert Citation</div>
              {!academicMode ? (
                <div className="tb-pop-empty">
                  Enable <strong>Academic Mode</strong> in the sidebar or Settings to manage <code>.bib</code> citations.
                </div>
              ) : bibEntries.length === 0 ? (
                <div className="tb-pop-empty">
                  No <code>.bib</code> entries found. Add one in the Bibliography Manager below.
                </div>
              ) : (
                <div className="tb-pop-scroll">
                  {bibEntries.map((entry) => (
                    <button
                      key={entry.key}
                      type="button"
                      className="tb-pop-item"
                      onClick={() => {
                        onInsertSnippet(`\\cite{${entry.key}}`);
                        setOpenMenu(null);
                      }}
                    >
                      <code>{entry.key}</code>
                      <span>{entry.fields.title ?? entry.fields.author ?? entry.type}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Insert Figure Picker */}
        <div className="tb-dropdown-wrap">
          <button
            type="button"
            className={`tb-btn tb-btn-label ${openMenu === 'figure' ? 'active' : ''}`}
            title="Insert Figure"
            onClick={() => setOpenMenu(openMenu === 'figure' ? null : 'figure')}
          >
            <ImageIcon size={14} />
            <span>Figure</span>
          </button>
          {openMenu === 'figure' && (
            <div className="tb-popover tb-popover-wide">
              <div className="tb-pop-header">Insert Figure</div>
              {assets.length === 0 ? (
                <button
                  type="button"
                  className="tb-pop-item"
                  onClick={() => {
                    onInsertSnippet(
                      '\n\\begin{figure}\n  \\centering\n  \\includegraphics[width=0.85\\textwidth]{image.png}\n  \\caption{Figure caption}\n\\end{figure}\n'
                    );
                    setOpenMenu(null);
                  }}
                >
                  <code>\begin{'{figure}'}</code>
                  <span>Insert blank figure block</span>
                </button>
              ) : (
                <div className="tb-pop-scroll">
                  {assets.map((asset) => (
                    <button
                      key={asset.id}
                      type="button"
                      className="tb-pop-item"
                      onClick={() => {
                        onInsertSnippet(
                          `\n\\begin{figure}\n  \\centering\n  \\includegraphics[width=0.88\\textwidth]{${asset.path}}\n  \\caption{Caption for ${asset.path}}\n\\end{figure}\n`
                        );
                        setOpenMenu(null);
                      }}
                    >
                      <code>{asset.path}</code>
                      <span>Insert figure environment</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <span className="tb-sep" />

      <button
        type="button"
        className="tb-btn"
        title="Find & Replace (Ctrl/Cmd+F)"
        onClick={onOpenSearch}
      >
        <Search size={15} />
      </button>

      <div className="toolbar-metrics">
        <span>Ln {cursorLine}, Col {cursorCol}</span>
        <span className="dot-sep">·</span>
        <span>{wordCount} words</span>
        <span className="dot-sep">·</span>
        <span>{charCount} chars</span>
      </div>
    </div>
  );
};
