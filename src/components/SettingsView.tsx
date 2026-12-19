import React, { useState } from 'react';
import {
  ArrowLeft,
  Contrast,
  Cpu,
  GraduationCap,
  HardDrive,
  Moon,
  RotateCcw,
  Sun,
  Trash2,
  Type,
} from 'lucide-react';
import { AppSettings, Project } from '../types';
import { formatBytes } from '../utils/storage';

interface SettingsViewProps {
  settings: AppSettings;
  activeProject: Project;
  projectCount: number;
  snapshotCount: number;
  storageBackend: 'indexeddb' | 'localstorage';
  storageStats: {
    totalBytes: number;
    filesBytes: number;
    assetsBytes: number;
    snapshotsBytes: number;
  };
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onToggleAcademicMode: () => void;
  onResetAllData: () => void;
  onBack: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  activeProject,
  projectCount,
  snapshotCount,
  storageBackend,
  storageStats,
  onUpdateSettings,
  onToggleAcademicMode,
  onResetAllData,
  onBack,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <div className="settings-page scroller">
      <div className="settings-container">
        <div className="settings-top">
          <button type="button" className="btn-secondary" onClick={onBack}>
            <ArrowLeft size={15} />
            <span>Back to Workspace</span>
          </button>
          <div>
            <h1 className="settings-title">Workspace Settings</h1>
            <p className="settings-subtitle">
              Configure appearance, compilation behavior, CodeMirror editor preferences, and local browser storage.
            </p>
          </div>
        </div>

        {/* Appearance */}
        <section className="settings-card">
          <div className="settings-card-head">
            <Moon size={16} />
            <h2>Appearance & Preview</h2>
          </div>

          <div className="setting-row">
            <div className="setting-info">
              <div className="setting-label">Workspace Color Theme</div>
              <div className="setting-desc">
                Choose between Light, Matrix Green, or neutral Dark mode.
              </div>
            </div>
            <div className="segmented-ctrl" role="radiogroup" aria-label="Workspace color theme">
              <button
                type="button"
                className={settings.theme === 'light' ? 'active' : ''}
                onClick={() => onUpdateSettings({ theme: 'light' })}
              >
                <Sun size={13} /> Light
              </button>
              <button
                type="button"
                className={settings.theme === 'matrix' ? 'active' : ''}
                onClick={() => onUpdateSettings({ theme: 'matrix' })}
              >
                Matrix Green
              </button>
              <button
                type="button"
                className={settings.theme === 'dark' ? 'active' : ''}
                onClick={() => onUpdateSettings({ theme: 'dark' })}
              >
                <Moon size={13} /> Dark
              </button>
            </div>
          </div>

          <div className="setting-row">
            <div className="setting-info">
              <div className="setting-label">PDF Preview Dark-Invert</div>
              <div className="setting-desc">
                Invert and soften white paper pages in the live preview independently of the overall app theme.
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.previewDarkInvert}
              className={`toggle-switch ${settings.previewDarkInvert ? 'on' : ''}`}
              onClick={() =>
                onUpdateSettings({ previewDarkInvert: !settings.previewDarkInvert })
              }
            >
              <Contrast size={13} />
              <span>{settings.previewDarkInvert ? 'Inverted' : 'Paper White'}</span>
            </button>
          </div>
        </section>

        {/* Project & Academic Mode */}
        <section className="settings-card">
          <div className="settings-card-head">
            <GraduationCap size={16} />
            <h2>Academic Mode ({activeProject.name})</h2>
          </div>

          <div className="setting-row">
            <div className="setting-info">
              <div className="setting-label">Academic Mode for Active Project</div>
              <div className="setting-desc">
                Enables starter templates, <code>.bib</code> Bibliography Manager, <code>\cite{'{...}'}</code> autocomplete, Snapshot Version History, full diagnostics, and <code>.zip</code> project workflows.
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={activeProject.academicMode}
              className={`toggle-switch ${activeProject.academicMode ? 'on' : ''}`}
              onClick={onToggleAcademicMode}
            >
              <span>{activeProject.academicMode ? 'Enabled' : 'Normal Mode'}</span>
            </button>
          </div>
        </section>

        {/* Compilation & Engine */}
        <section className="settings-card">
          <div className="settings-card-head">
            <Cpu size={16} />
            <h2>Client-Side Rendering Engine</h2>
          </div>

          <div className="setting-row">
            <div className="setting-info">
              <div className="setting-label">Compilation Mode</div>
              <div className="setting-desc">
                Auto-compile refreshes the preview as you type; Manual compile waits for the Compile button or <kbd>Ctrl/Cmd+Enter</kbd>.
              </div>
            </div>
            <div className="segmented-ctrl">
              <button
                type="button"
                className={settings.autoCompile ? 'active' : ''}
                onClick={() => onUpdateSettings({ autoCompile: true })}
              >
                Auto-Compile
              </button>
              <button
                type="button"
                className={!settings.autoCompile ? 'active' : ''}
                onClick={() => onUpdateSettings({ autoCompile: false })}
              >
                Manual Only
              </button>
            </div>
          </div>

          <div className="setting-row">
            <div className="setting-info">
              <div className="setting-label">Auto-Compile Debounce ({settings.compileDebounceMs} ms)</div>
              <div className="setting-desc">
                Delay after typing stops before re-compiling the document.
              </div>
            </div>
            <input
              type="range"
              min={150}
              max={1500}
              step={50}
              value={settings.compileDebounceMs}
              onChange={(e) =>
                onUpdateSettings({ compileDebounceMs: Number(e.target.value) })
              }
              className="setting-slider"
            />
          </div>

          <div className="setting-row">
            <div className="setting-info">
              <div className="setting-label">Auto-Switch on High Latency (&gt;250ms)</div>
              <div className="setting-desc">
                Automatically switch to Manual mode and notify you if a render pass takes longer than 250ms.
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.autoSwitchSlowCompile}
              className={`toggle-switch ${settings.autoSwitchSlowCompile ? 'on' : ''}`}
              onClick={() =>
                onUpdateSettings({
                  autoSwitchSlowCompile: !settings.autoSwitchSlowCompile,
                })
              }
            >
              <span>{settings.autoSwitchSlowCompile ? 'Active' : 'Disabled'}</span>
            </button>
          </div>
        </section>

        {/* CodeMirror Editor Settings */}
        <section className="settings-card">
          <div className="settings-card-head">
            <Type size={16} />
            <h2>CodeMirror 6 Editor</h2>
          </div>

          <div className="setting-row">
            <div className="setting-info">
              <div className="setting-label">Editor Font Size ({settings.editorFontSize}px)</div>
              <div className="setting-desc">Adjust monospace code font size in the editor.</div>
            </div>
            <input
              type="range"
              min={11}
              max={20}
              step={0.5}
              value={settings.editorFontSize}
              onChange={(e) =>
                onUpdateSettings({ editorFontSize: Number(e.target.value) })
              }
              className="setting-slider"
            />
          </div>

          <div className="setting-row">
            <div className="setting-info">
              <div className="setting-label">Indentation Width</div>
              <div className="setting-desc">Spaces inserted per Tab level.</div>
            </div>
            <div className="segmented-ctrl">
              <button
                type="button"
                className={settings.editorTabSize === 2 ? 'active' : ''}
                onClick={() => onUpdateSettings({ editorTabSize: 2 })}
              >
                2 Spaces
              </button>
              <button
                type="button"
                className={settings.editorTabSize === 4 ? 'active' : ''}
                onClick={() => onUpdateSettings({ editorTabSize: 4 })}
              >
                4 Spaces
              </button>
            </div>
          </div>

          <div className="setting-row">
            <div className="setting-info">
              <div className="setting-label">Soft Word Wrapping</div>
              <div className="setting-desc">Wrap long LaTeX paragraphs within the editor pane width.</div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.editorWordWrap}
              className={`toggle-switch ${settings.editorWordWrap ? 'on' : ''}`}
              onClick={() =>
                onUpdateSettings({ editorWordWrap: !settings.editorWordWrap })
              }
            >
              <span>{settings.editorWordWrap ? 'Wrapped' : 'Scroll X'}</span>
            </button>
          </div>
        </section>

        {/* Storage & Reset */}
        <section className="settings-card">
          <div className="settings-card-head">
            <HardDrive size={16} />
            <h2>Browser Persistence & Storage</h2>
          </div>

          {activeProject.academicMode && (
            <>
              <div className="storage-breakdown">
                <div className="sb-stat">
                  <span className="sb-lbl">Backend</span>
                  <strong>{storageBackend === 'indexeddb' ? 'IndexedDB' : 'localStorage Fallback'}</strong>
                </div>
                <div className="sb-stat">
                  <span className="sb-lbl">Projects</span>
                  <strong>{projectCount}</strong>
                </div>
                <div className="sb-stat">
                  <span className="sb-lbl">Snapshots</span>
                  <strong>{snapshotCount}</strong>
                </div>
                <div className="sb-stat">
                  <span className="sb-lbl">Total Used</span>
                  <strong>{formatBytes(storageStats.totalBytes)}</strong>
                </div>
              </div>

              <div className="storage-sub-grid">
                <span>Source Files: {formatBytes(storageStats.filesBytes)}</span>
                <span>Uploaded Assets: {formatBytes(storageStats.assetsBytes)}</span>
                <span>Snapshot History: {formatBytes(storageStats.snapshotsBytes)}</span>
              </div>
            </>
          )}

          <div className="setting-row danger-zone">
            <div className="setting-info">
              <div className="setting-label">Reset / Clear All Local Data</div>
              <div className="setting-desc">
                Deletes all projects, uploaded images, snapshots, and settings from IndexedDB and restores the initial sample workspace.
              </div>
            </div>
            {!confirmReset ? (
              <button
                type="button"
                className="btn-danger"
                onClick={() => setConfirmReset(true)}
              >
                <Trash2 size={14} /> Clear Local Data
              </button>
            ) : (
              <div className="confirm-inline">
                <button
                  type="button"
                  className="btn-danger"
                  onClick={() => {
                    setConfirmReset(false);
                    onResetAllData();
                  }}
                >
                  <RotateCcw size={14} /> Confirm Reset
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setConfirmReset(false)}
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
