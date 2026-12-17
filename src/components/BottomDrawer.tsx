import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Clock,
  History,
  Info,
  Plus,
  RotateCcw,
  Terminal,
  Trash2,
} from 'lucide-react';
import { BibEntry, Diagnostic, Snapshot } from '../types';

export type DrawerTab = 'logs' | 'bib' | 'snapshots';

interface BottomDrawerProps {
  open: boolean;
  activeTab: DrawerTab;
  academicMode: boolean;
  diagnostics: Diagnostic[];
  compileTimeMs: number;
  bibEntries: BibEntry[];
  snapshots: Snapshot[];
  onToggleOpen: () => void;
  onSelectTab: (tab: DrawerTab) => void;
  onJumpToLocation: (file: string, line: number) => void;
  onInsertCite: (key: string) => void;
  onOpenAddBibEntry: () => void;
  onDeleteBibEntry: (entry: BibEntry) => void;
  onCreateSnapshot: () => void;
  onRestoreSnapshot: (snapshot: Snapshot) => void;
  onDeleteSnapshot: (snapshotId: string) => void;
}

export const BottomDrawer: React.FC<BottomDrawerProps> = ({
  open,
  activeTab,
  academicMode,
  diagnostics,
  compileTimeMs,
  bibEntries,
  snapshots,
  onToggleOpen,
  onSelectTab,
  onJumpToLocation,
  onInsertCite,
  onOpenAddBibEntry,
  onDeleteBibEntry,
  onCreateSnapshot,
  onRestoreSnapshot,
  onDeleteSnapshot,
}) => {
  const [bibFilter, setBibFilter] = useState('');

  const errorCount = diagnostics.filter((d) => d.severity === 'error').length;
  const warnCount = diagnostics.filter((d) => d.severity === 'warning').length;

  const filteredBib = useMemo(() => {
    const q = bibFilter.trim().toLowerCase();
    if (!q) return bibEntries;
    return bibEntries.filter(
      (e) =>
        e.key.toLowerCase().includes(q) ||
        (e.fields.title ?? '').toLowerCase().includes(q) ||
        (e.fields.author ?? '').toLowerCase().includes(q)
    );
  }, [bibEntries, bibFilter]);

  const effectiveTab: DrawerTab = !academicMode && activeTab !== 'logs' ? 'logs' : activeTab;

  return (
    <section className={`bottom-drawer ${open ? 'is-open' : 'is-collapsed'}`} aria-label="Bibliography Manager and Logs">
      <div className="drawer-header">
        <div className="drawer-tabs">
          <button
            type="button"
            className={`drawer-tab ${effectiveTab === 'logs' ? 'active' : ''}`}
            onClick={() => {
              onSelectTab('logs');
              if (!open) onToggleOpen();
            }}
          >
            <Terminal size={13} />
            <span>Logs & Diagnostics</span>
            {errorCount > 0 && <span className="badge-err">{errorCount}</span>}
            {warnCount > 0 && <span className="badge-warn">{warnCount}</span>}
            {errorCount === 0 && warnCount === 0 && (
              <span className="badge-ok">Clean · {compileTimeMs}ms</span>
            )}
          </button>

          {academicMode && (
            <>
              <button
                type="button"
                className={`drawer-tab ${effectiveTab === 'bib' ? 'active' : ''}`}
                onClick={() => {
                  onSelectTab('bib');
                  if (!open) onToggleOpen();
                }}
              >
                <BookOpen size={13} />
                <span>Bibliography ({bibEntries.length})</span>
              </button>

              <button
                type="button"
                className={`drawer-tab ${effectiveTab === 'snapshots' ? 'active' : ''}`}
                onClick={() => {
                  onSelectTab('snapshots');
                  if (!open) onToggleOpen();
                }}
              >
                <History size={13} />
                <span>Snapshots ({snapshots.length})</span>
              </button>
            </>
          )}
        </div>

        <button
          type="button"
          className="drawer-toggle-btn"
          onClick={onToggleOpen}
          title={open ? 'Collapse panel' : 'Expand panel'}
        >
          <span>{open ? 'Collapse' : 'Expand'}</span>
          {open ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
        </button>
      </div>

      {open && (
        <div className="drawer-body scroller">
          {effectiveTab === 'logs' && (
            <div className="logs-list">
              {diagnostics.length === 0 ? (
                <div className="drawer-empty">
                  Compiled cleanly in <strong>{compileTimeMs} ms</strong> using client-side KaTeX + HTML pagination. Zero errors or warnings.
                </div>
              ) : (
                diagnostics.map((d) => (
                  <div key={d.id} className={`diag-row diag-${d.severity}`}>
                    <span className="diag-icon">
                      {d.severity === 'error' ? (
                        <AlertCircle size={14} />
                      ) : d.severity === 'warning' ? (
                        <AlertTriangle size={14} />
                      ) : (
                        <Info size={14} />
                      )}
                    </span>
                    <span className="diag-msg">{d.message}</span>
                    <button
                      type="button"
                      className="diag-loc-btn"
                      onClick={() => onJumpToLocation(d.file, d.line)}
                      title={`Jump to ${d.file} line ${d.line}`}
                    >
                      {d.file}:{d.line}
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {effectiveTab === 'bib' && academicMode && (
            <div className="bib-manager">
              <div className="bib-toolbar">
                <input
                  type="text"
                  className="bib-search-input"
                  placeholder="Filter by key, author, or title..."
                  value={bibFilter}
                  onChange={(e) => setBibFilter(e.target.value)}
                />
                <button type="button" className="btn-primary-green btn-xs" onClick={onOpenAddBibEntry}>
                  <Plus size={13} /> Add Entry
                </button>
              </div>
              {filteredBib.length === 0 ? (
                <div className="drawer-empty">
                  No matching bibliography entries. Click <strong>+ Add Entry</strong> to append one to your <code>.bib</code> file.
                </div>
              ) : (
                <div className="bib-table-wrap">
                  <table className="bib-table">
                    <thead>
                      <tr>
                        <th>Key</th>
                        <th>Type</th>
                        <th>Title / Author</th>
                        <th>Year</th>
                        <th style={{ textAlign: 'right' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredBib.map((entry) => (
                        <tr key={`${entry.filePath}-${entry.key}`}>
                          <td>
                            <code className="bib-key-chip">{entry.key}</code>
                          </td>
                          <td className="bib-type">@{entry.type}</td>
                          <td>
                            <div className="bib-title">{entry.fields.title ?? '—'}</div>
                            <div className="bib-author">{entry.fields.author ?? '—'}</div>
                          </td>
                          <td>{entry.fields.year ?? '—'}</td>
                          <td className="bib-actions-cell">
                            <button
                              type="button"
                              className="btn-xs-ghost"
                              onClick={() => onInsertCite(entry.key)}
                              title="Insert \\cite{key} at cursor"
                            >
                              Insert \cite
                            </button>
                            <button
                              type="button"
                              className="btn-xs-ghost"
                              onClick={() => onJumpToLocation(entry.filePath, entry.line)}
                              title={`Edit in ${entry.filePath}:${entry.line}`}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="icon-btn-xs danger"
                              onClick={() => onDeleteBibEntry(entry)}
                              title="Delete entry"
                            >
                              <Trash2 size={12} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {effectiveTab === 'snapshots' && academicMode && (
            <div className="snapshots-panel">
              <div className="bib-toolbar">
                <span className="snap-hint">
                  Saved in IndexedDB. Press <kbd>Ctrl/Cmd+S</kbd> anytime to create a checkpoint.
                </span>
                <button type="button" className="btn-primary-green btn-xs" onClick={onCreateSnapshot}>
                  <Plus size={13} /> Save Snapshot
                </button>
              </div>
              {snapshots.length === 0 ? (
                <div className="drawer-empty">
                  No snapshots yet. Click <strong>Save Snapshot</strong> or press <kbd>Ctrl/Cmd+S</kbd> to capture the current files.
                </div>
              ) : (
                <div className="snap-list">
                  {snapshots.map((snap) => (
                    <div key={snap.id} className="snap-row">
                      <div className="snap-meta">
                        <div className="snap-title">
                          <Clock size={13} />
                          <span>{snap.label}</span>
                          {snap.auto && <span className="snap-auto-tag">auto</span>}
                        </div>
                        <div className="snap-sub">
                          {new Date(snap.createdAt).toLocaleString()} · {snap.files.length} file(s)
                        </div>
                      </div>
                      <div className="snap-actions">
                        <button
                          type="button"
                          className="btn-xs-ghost"
                          onClick={() => onRestoreSnapshot(snap)}
                        >
                          <RotateCcw size={12} /> Restore
                        </button>
                        <button
                          type="button"
                          className="icon-btn-xs danger"
                          onClick={() => onDeleteSnapshot(snap.id)}
                          title="Delete snapshot"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
