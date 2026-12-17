import React, { useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Edit3,
  FileCode2,
  FileImage,
  FilePlus2,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  GraduationCap,
  HardDrive,
  ListTree,
  MoreHorizontal,
  PanelLeftClose,
  Plus,
  Search,
  Settings,
  Share2,
  Trash2,
  Upload,
} from 'lucide-react';
import { OutlineItem, Project, ProjectAsset, ProjectFile } from '../types';
import { formatBytes } from '../utils/storage';

interface SidebarProps {
  projects: Project[];
  activeProject: Project;
  outline: OutlineItem[];
  storageUsedBytes: number;
  onSelectProject: (projectId: string) => void;
  onOpenNewProject: () => void;
  onOpenShareExport: () => void;
  onRenameProject: (projectId: string) => void;
  onDuplicateProject: (projectId: string) => void;
  onDeleteProject: (projectId: string) => void;
  onOpenFile: (path: string) => void;
  onCreateFile: (kind: 'tex' | 'bib' | 'folder') => void;
  onRenameFile: (oldPath: string, isAsset: boolean) => void;
  onDeleteFile: (path: string, isAsset: boolean) => void;
  onDeleteFolder: (folderPath: string) => void;
  onInsertIncludeGraphics: (assetPath: string) => void;
  onUploadFiles: (files: FileList) => void;
  onImportZip: (file: File) => void;
  onJumpToOutline: (item: OutlineItem) => void;
  onUpdateNotes: (notes: string) => void;
  onToggleAcademicMode: () => void;
  onOpenSettings: () => void;
  onCollapse: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  projects,
  activeProject,
  outline,
  storageUsedBytes,
  onSelectProject,
  onOpenNewProject,
  onOpenShareExport,
  onRenameProject,
  onDuplicateProject,
  onDeleteProject,
  onOpenFile,
  onCreateFile,
  onRenameFile,
  onDeleteFile,
  onDeleteFolder,
  onInsertIncludeGraphics,
  onUploadFiles,
  onImportZip,
  onJumpToOutline,
  onUpdateNotes,
  onToggleAcademicMode,
  onOpenSettings,
  onCollapse,
}) => {
  const [sidebarTab, setSidebarTab] = useState<'files' | 'outline'>('files');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedFolders, setExpandedFolders] = useState<Record<string, boolean>>({
    chapters: true,
    figures: true,
  });
  const [showAddMenu, setShowAddMenu] = useState(false);
  const [showProjMenu, setShowProjMenu] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [previewAsset, setPreviewAsset] = useState<ProjectAsset | null>(null);

  const assetInputRef = useRef<HTMLInputElement | null>(null);
  const zipInputRef = useRef<HTMLInputElement | null>(null);

  const filteredFiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeProject.files.filter((f) =>
      q ? f.path.toLowerCase().includes(q) : true
    );
  }, [activeProject.files, searchQuery]);

  const filteredAssets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeProject.assets.filter((a) =>
      q ? a.path.toLowerCase().includes(q) : true
    );
  }, [activeProject.assets, searchQuery]);

  const allFolders = useMemo(() => {
    const set = new Set<string>(activeProject.folders);
    for (const f of filteredFiles) {
      const parts = f.path.split('/');
      for (let i = 1; i < parts.length; i++) set.add(parts.slice(0, i).join('/'));
    }
    for (const a of filteredAssets) {
      const parts = a.path.split('/');
      for (let i = 1; i < parts.length; i++) set.add(parts.slice(0, i).join('/'));
    }
    return Array.from(set).sort();
  }, [activeProject.folders, filteredFiles, filteredAssets]);

  const toggleFolder = (folder: string) => {
    setExpandedFolders((prev) => ({ ...prev, [folder]: !(prev[folder] ?? true) }));
  };

  const isFolderVisible = (itemPath: string): boolean => {
    if (searchQuery.trim()) return true;
    const parts = itemPath.split('/');
    for (let i = 1; i < parts.length; i++) {
      const ancestor = parts.slice(0, i).join('/');
      if ((expandedFolders[ancestor] ?? true) === false) return false;
    }
    return true;
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const dtFiles = e.dataTransfer.files;
    if (!dtFiles || dtFiles.length === 0) return;
    const first = dtFiles[0];
    if (dtFiles.length === 1 && first.name.toLowerCase().endsWith('.zip') && activeProject.academicMode) {
      onImportZip(first);
      return;
    }
    onUploadFiles(dtFiles);
  };

  // Storage bar percentage relative to a comfortable 10MB visual budget
  const storagePct = Math.min(100, Math.max(4, Math.round((storageUsedBytes / (10 * 1024 * 1024)) * 100)));

  const renderFileRow = (file: ProjectFile, depth: number) => {
    const isActive = activeProject.activeFilePath === file.path;
    const name = file.path.split('/').pop() ?? file.path;
    return (
      <div
        key={file.id}
        className={`tree-row ${isActive ? 'active' : ''}`}
        style={{ paddingLeft: `${10 + depth * 14}px` }}
        onClick={() => onOpenFile(file.path)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpenFile(file.path);
          }
        }}
      >
        <span className="tree-icon">
          {file.kind === 'bib' ? <BookOpen size={14} /> : <FileCode2 size={14} />}
        </span>
        <span className="tree-name" title={file.path}>
          {name}
        </span>
        <div className="tree-actions" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            className="tree-act-btn"
            title="Rename file"
            onClick={() => onRenameFile(file.path, false)}
          >
            <Edit3 size={12} />
          </button>
          {activeProject.files.length > 1 && (
            <button
              type="button"
              className="tree-act-btn danger"
              title="Delete file"
              onClick={() => onDeleteFile(file.path, false)}
            >
              <Trash2 size={12} />
            </button>
          )}
        </div>
      </div>
    );
  };

  const renderAssetRow = (asset: ProjectAsset, depth: number) => {
    const name = asset.path.split('/').pop() ?? asset.path;
    return (
      <div
        key={asset.id}
        className="tree-row tree-asset"
        style={{ paddingLeft: `${10 + depth * 14}px` }}
        onClick={() => setPreviewAsset(asset)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setPreviewAsset(asset);
          }
        }}
      >
        <span className="tree-icon">
          <FileImage size={14} />
        </span>
        <span className="tree-name" title={`${asset.path} (${formatBytes(asset.size)})`}>
          {name}
        </span>
        <div className="tree-actions" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            className="tree-act-btn"
            title={`Insert \\includegraphics{${asset.path}}`}
            onClick={() => onInsertIncludeGraphics(asset.path)}
          >
            <Plus size={12} />
          </button>
          <button
            type="button"
            className="tree-act-btn"
            title="Rename asset"
            onClick={() => onRenameFile(asset.path, true)}
          >
            <Edit3 size={12} />
          </button>
          <button
            type="button"
            className="tree-act-btn danger"
            title="Delete asset"
            onClick={() => onDeleteFile(asset.path, true)}
          >
            <Trash2 size={12} />
          </button>
        </div>
      </div>
    );
  };

  // Build ordered flat tree items respecting folder hierarchy
  const rootFiles = filteredFiles.filter((f) => !f.path.includes('/'));
  const rootAssets = filteredAssets.filter((a) => !a.path.includes('/'));

  return (
    <aside className="sidebar-pane" aria-label="Project explorer">
      {/* Top Header: Brand + Collapse */}
      <div className="sidebar-brand-row">
        <div className="brand-mark">
          <span className="brand-dot" />
          <span className="brand-name">TeXPad</span>
          <span className="brand-badge">Prism</span>
        </div>
        <button
          type="button"
          className="icon-btn-sm"
          title="Collapse sidebar"
          onClick={onCollapse}
        >
          <PanelLeftClose size={15} />
        </button>
      </div>

      {/* Project Switcher & Actions */}
      <div className="sidebar-project-box">
        <div className="project-select-row">
          <div className="select-wrap">
            <select
              aria-label="Active project"
              className="project-select"
              value={activeProject.id}
              onChange={(e) => onSelectProject(e.target.value)}
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <ChevronDown size={14} className="select-caret" />
          </div>

          <div className="proj-menu-wrap">
            <button
              type="button"
              className="icon-btn-sm"
              title="Project options"
              onClick={() => setShowProjMenu((v) => !v)}
            >
              <MoreHorizontal size={15} />
            </button>
            {showProjMenu && (
              <div className="dropdown-menu" onMouseLeave={() => setShowProjMenu(false)}>
                <button
                  type="button"
                  className="dropdown-item"
                  onClick={() => {
                    setShowProjMenu(false);
                    onRenameProject(activeProject.id);
                  }}
                >
                  <Edit3 size={13} /> Rename Project
                </button>
                <button
                  type="button"
                  className="dropdown-item"
                  onClick={() => {
                    setShowProjMenu(false);
                    onDuplicateProject(activeProject.id);
                  }}
                >
                  <Copy size={13} /> Duplicate Project
                </button>
                {projects.length > 1 && (
                  <button
                    type="button"
                    className="dropdown-item danger"
                    onClick={() => {
                      setShowProjMenu(false);
                      onDeleteProject(activeProject.id);
                    }}
                  >
                    <Trash2 size={13} /> Delete Project
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="project-cta-row">
          <button
            type="button"
            className="btn-primary-green btn-sm-full"
            onClick={onOpenNewProject}
          >
            <Plus size={14} /> New Project
          </button>
          <button
            type="button"
            className="btn-secondary btn-sm-icon"
            title="Share & Export Project"
            onClick={onOpenShareExport}
          >
            <Share2 size={14} />
            <span>Share</span>
          </button>
        </div>
      </div>

      {/* Tabs: Files | Outline / Notes */}
      <div className="sidebar-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={sidebarTab === 'files'}
          className={`sidebar-tab ${sidebarTab === 'files' ? 'active' : ''}`}
          onClick={() => setSidebarTab('files')}
        >
          <Folder size={13} />
          <span>Files</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={sidebarTab === 'outline'}
          className={`sidebar-tab ${sidebarTab === 'outline' ? 'active' : ''}`}
          onClick={() => setSidebarTab('outline')}
        >
          <ListTree size={13} />
          <span>Outline & Notes</span>
        </button>
      </div>

      {sidebarTab === 'files' ? (
        <div
          className={`sidebar-files-panel ${isDragging ? 'drag-over' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
        >
          {/* Search + Add File */}
          <div className="file-search-row">
            <div className="search-input-wrap">
              <Search size={13} className="search-icon" />
              <input
                type="text"
                className="search-input"
                placeholder="Search files..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <div className="add-file-wrap">
              <button
                type="button"
                className="icon-btn-accent"
                title="Add file or folder"
                onClick={() => setShowAddMenu((v) => !v)}
              >
                <Plus size={14} />
              </button>
              {showAddMenu && (
                <div className="dropdown-menu" onMouseLeave={() => setShowAddMenu(false)}>
                  <button
                    type="button"
                    className="dropdown-item"
                    onClick={() => {
                      setShowAddMenu(false);
                      onCreateFile('tex');
                    }}
                  >
                    <FilePlus2 size={13} /> New .tex File
                  </button>
                  {activeProject.academicMode && (
                    <button
                      type="button"
                      className="dropdown-item"
                      onClick={() => {
                        setShowAddMenu(false);
                        onCreateFile('bib');
                      }}
                    >
                      <BookOpen size={13} /> New .bib File
                    </button>
                  )}
                  <button
                    type="button"
                    className="dropdown-item"
                    onClick={() => {
                      setShowAddMenu(false);
                      onCreateFile('folder');
                    }}
                  >
                    <FolderPlus size={13} /> New Folder
                  </button>
                  <div className="dropdown-divider" />
                  <button
                    type="button"
                    className="dropdown-item"
                    onClick={() => {
                      setShowAddMenu(false);
                      assetInputRef.current?.click();
                    }}
                  >
                    <Upload size={13} /> Upload Image / File
                  </button>
                  {activeProject.academicMode && (
                    <button
                      type="button"
                      className="dropdown-item"
                      onClick={() => {
                        setShowAddMenu(false);
                        zipInputRef.current?.click();
                      }}
                    >
                      <Upload size={13} /> Import .zip Project
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          <input
            ref={assetInputRef}
            type="file"
            multiple
            accept=".png,.jpg,.jpeg,.svg,.gif,.webp,.pdf,.tex,.bib"
            style={{ display: 'none' }}
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                onUploadFiles(e.target.files);
                e.target.value = '';
              }
            }}
          />
          <input
            ref={zipInputRef}
            type="file"
            accept=".zip"
            style={{ display: 'none' }}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) {
                onImportZip(f);
                e.target.value = '';
              }
            }}
          />

          {/* File Tree */}
          <div className="file-tree scroller">
            {allFolders.map((folder) => {
              const depth = folder.split('/').length - 1;
              const expanded = expandedFolders[folder] ?? true;
              const folderFiles = filteredFiles.filter(
                (f) => f.path.startsWith(`${folder}/`) && !f.path.slice(folder.length + 1).includes('/')
              );
              const folderAssets = filteredAssets.filter(
                (a) => a.path.startsWith(`${folder}/`) && !a.path.slice(folder.length + 1).includes('/')
              );

              if (!isFolderVisible(folder)) return null;

              return (
                <React.Fragment key={folder}>
                  <div
                    className="tree-row tree-folder"
                    style={{ paddingLeft: `${10 + depth * 14}px` }}
                    onClick={() => toggleFolder(folder)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        toggleFolder(folder);
                      }
                    }}
                  >
                    <span className="tree-chevron">
                      {expanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                    </span>
                    <span className="tree-icon">
                      {expanded ? <FolderOpen size={14} /> : <Folder size={14} />}
                    </span>
                    <span className="tree-name">{folder.split('/').pop()}</span>
                    <div className="tree-actions" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        className="tree-act-btn danger"
                        title="Delete folder"
                        onClick={() => onDeleteFolder(folder)}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                  {expanded && (
                    <>
                      {folderFiles.map((f) => renderFileRow(f, depth + 1))}
                      {folderAssets.map((a) => renderAssetRow(a, depth + 1))}
                    </>
                  )}
                </React.Fragment>
              );
            })}

            {rootFiles.map((f) => renderFileRow(f, 0))}
            {rootAssets.map((a) => renderAssetRow(a, 0))}

            {filteredFiles.length === 0 && filteredAssets.length === 0 && (
              <div className="tree-empty">No files match "{searchQuery}".</div>
            )}
          </div>

          {/* Quick Asset Drop Hint & Preview Card */}
          {previewAsset && (
            <div className="asset-mini-preview">
              <div className="asset-mini-header">
                <span>{previewAsset.path}</span>
                <button
                  type="button"
                  className="icon-btn-xs"
                  onClick={() => setPreviewAsset(null)}
                >
                  ×
                </button>
              </div>
              {previewAsset.mimeType.startsWith('image/') ? (
                <img src={previewAsset.dataUrl} alt={previewAsset.path} className="asset-mini-img" />
              ) : (
                <div className="asset-mini-pdf">PDF Asset ({formatBytes(previewAsset.size)})</div>
              )}
              <button
                type="button"
                className="btn-secondary btn-xs-full"
                onClick={() => onInsertIncludeGraphics(previewAsset.path)}
              >
                Insert \includegraphics
              </button>
            </div>
          )}

          <div className="drop-hint-bar">
            <span>Drop images, .tex, .bib{activeProject.academicMode ? ', or .zip' : ''}</span>
            <button
              type="button"
              className="link-btn"
              onClick={() => assetInputRef.current?.click()}
            >
              Upload
            </button>
          </div>
        </div>
      ) : (
        <div className="sidebar-outline-panel scroller">
          <div className="outline-section">
            <div className="outline-heading">Document Outline</div>
            {outline.length === 0 ? (
              <div className="tree-empty">Add \section{'{...}'} headings to build an outline.</div>
            ) : (
              <div className="outline-list">
                {outline.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`outline-item level-${item.level}`}
                    onClick={() => onJumpToOutline(item)}
                  >
                    <span className="outline-title">{item.title}</span>
                    <span className="outline-loc">L{item.line}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="notes-section">
            <div className="outline-heading">
              <FileText size={13} />
              <span>Project Notes (Local)</span>
            </div>
            <textarea
              className="notes-textarea"
              placeholder="Write project scratchpad notes, equations to verify, or TODOs..."
              value={activeProject.notes}
              onChange={(e) => onUpdateNotes(e.target.value)}
            />
          </div>
        </div>
      )}

      {/* Bottom Compact Utility Area */}
      <div className="sidebar-footer">
        <button
          type="button"
          className={`academic-pill ${activeProject.academicMode ? 'on' : 'off'}`}
          onClick={onToggleAcademicMode}
          title="Toggle Academic Mode for this project"
        >
          <GraduationCap size={14} />
          <span>Academic Mode</span>
          <span className="pill-state">
            {activeProject.academicMode ? (
              <>
                <Check size={11} /> ON
              </>
            ) : (
              'OFF'
            )}
          </span>
        </button>

        <div className="storage-meter">
          <div className="storage-label-row">
            <span className="storage-lbl">
              <HardDrive size={12} /> Local Storage
            </span>
            <span className="storage-val">{formatBytes(storageUsedBytes)}</span>
          </div>
          <div className="storage-bar-track">
            <div className="storage-bar-fill" style={{ width: `${storagePct}%` }} />
          </div>
        </div>

        <button type="button" className="settings-footer-btn" onClick={onOpenSettings}>
          <Settings size={14} />
          <span>Workspace Settings</span>
        </button>
      </div>
    </aside>
  );
};
