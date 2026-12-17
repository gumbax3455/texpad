import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  FileCode2,
  PanelLeftOpen,
  PanelRightOpen,
  X,
} from 'lucide-react';
import {
  AppSettings,
  BibEntry,
  CompileResult,
  OutlineItem,
  Project,
  ProjectAsset,
  ProjectFile,
  Snapshot,
  TemplateId,
} from './types';
import {
  clearAllDbData,
  DEFAULT_SETTINGS,
  deleteProjectFromDb,
  deleteSnapshotFromDb,
  estimateStorageUsage,
  loadAllData,
  saveProjectToDb,
  saveSettingsToDb,
  saveSnapshotToDb,
} from './utils/storage';
import {
  buildProjectFromTemplate,
  createInitialSampleProject,
  inferFileKind,
  uid,
} from './utils/templates';
import { parseAllBibFiles, serializeBibEntry } from './utils/bibtex';
import { compileLatexProject, countWordsAndChars } from './utils/latexEngine';
import { exportProjectAsZip, importProjectFromZip } from './utils/zipWorkflow';
import { Sidebar } from './components/Sidebar';
import { Toolbar } from './components/Toolbar';
import { CodeMirrorEditor, EditorHandle } from './components/CodeMirrorEditor';
import { BottomDrawer, DrawerTab } from './components/BottomDrawer';
import { PreviewPane } from './components/PreviewPane';
import { SettingsView } from './components/SettingsView';
import {
  AddBibModal,
  NewProjectModal,
  PromptModal,
  ShareExportModal,
} from './components/Modals';

type ModalState =
  | null
  | { type: 'newProject' }
  | { type: 'shareExport' }
  | { type: 'addBib' }
  | { type: 'renameProject'; projectId: string; initial: string }
  | { type: 'createFile'; kind: 'tex' | 'bib' | 'folder' }
  | { type: 'renameFile'; oldPath: string; isAsset: boolean };

export function App() {
  const [ready, setReady] = useState(false);
  const [projects, setProjects] = useState<Project[]>([]);
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [storageBackend, setStorageBackend] = useState<'indexeddb' | 'localstorage'>('indexeddb');

  const [viewMode, setViewMode] = useState<'workspace' | 'settings'>('workspace');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [previewCollapsed, setPreviewCollapsed] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState(264);
  const [previewWidthRatio, setPreviewWidthRatio] = useState(0.47);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('logs');

  const [cursorLine, setCursorLine] = useState(1);
  const [cursorCol, setCursorCol] = useState(1);
  const [isCompiling, setIsCompiling] = useState(false);
  const [slowCompileNotice, setSlowCompileNotice] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [modal, setModal] = useState<ModalState>(null);

  const [compileResult, setCompileResult] = useState<CompileResult>({
    blocks: [],
    diagnostics: [],
    outline: [],
    compileTimeMs: 0,
    citedKeys: [],
  });

  const editorRef = useRef<EditorHandle | null>(null);
  const workspaceRef = useRef<HTMLDivElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2800);
  }, []);

  // Load persisted IndexedDB data on mount
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const data = await loadAllData();
      if (cancelled) return;

      let loadedProjects = data.projects;
      let loadedSettings = data.settings;

      if (loadedProjects.length === 0) {
        const sample = createInitialSampleProject();
        loadedProjects = [sample];
        loadedSettings = { ...loadedSettings, activeProjectId: sample.id };
        await saveProjectToDb(sample);
        await saveSettingsToDb(loadedSettings);
      } else if (!loadedProjects.some((p) => p.id === loadedSettings.activeProjectId)) {
        loadedSettings = { ...loadedSettings, activeProjectId: loadedProjects[0].id };
        await saveSettingsToDb(loadedSettings);
      }

      setProjects(loadedProjects);
      setSnapshots(data.snapshots);
      setSettings(loadedSettings);
      setStorageBackend(data.backend);
      setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Sync theme to document root for native controls, scrollbars, and CSS tokens
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = settings.theme;
    root.style.colorScheme = settings.theme;
  }, [settings.theme]);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === settings.activeProjectId) ?? projects[0],
    [projects, settings.activeProjectId]
  );

  const activeFile = useMemo(() => {
    if (!activeProject) return undefined;
    return (
      activeProject.files.find((f) => f.path === activeProject.activeFilePath) ??
      activeProject.files[0]
    );
  }, [activeProject]);

  const projectSnapshots = useMemo(
    () =>
      snapshots
        .filter((s) => s.projectId === activeProject?.id)
        .sort((a, b) => b.createdAt - a.createdAt),
    [snapshots, activeProject?.id]
  );

  const bibEntries = useMemo(() => {
    if (!activeProject || !activeProject.academicMode) return [];
    return parseAllBibFiles(activeProject.files);
  }, [activeProject]);

  const labelKeys = useMemo(() => {
    if (!activeProject) return [];
    const keys = new Set<string>();
    const re = /\\label\{([^}]+)\}/g;
    for (const f of activeProject.files) {
      if (f.kind !== 'tex') continue;
      let m: RegExpExecArray | null;
      while ((m = re.exec(f.content)) !== null) {
        keys.add(m[1].trim());
      }
    }
    return Array.from(keys);
  }, [activeProject]);

  const wordStats = useMemo(
    () => countWordsAndChars(activeFile?.content ?? ''),
    [activeFile?.content]
  );

  const storageStats = useMemo(
    () => estimateStorageUsage(projects, snapshots),
    [projects, snapshots]
  );

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      void saveSettingsToDb(next);
      return next;
    });
  }, []);

  const updateProject = useCallback(
    (projectId: string, updater: (p: Project) => Project) => {
      setProjects((prev) =>
        prev.map((p) => {
          if (p.id !== projectId) return p;
          const updated = updater({ ...p, updatedAt: Date.now() });
          void saveProjectToDb(updated);
          return updated;
        })
      );
    },
    []
  );

  // Compilation runner
  const runCompile = useCallback(
    (proj: Project | undefined, isAutoPass = false) => {
      if (!proj) return;
      setIsCompiling(true);
      const res = compileLatexProject(proj.files, proj.assets, proj.academicMode, 'main.tex');
      setCompileResult(res);
      setIsCompiling(false);

      if (
        isAutoPass &&
        res.compileTimeMs > 250 &&
        settings.autoSwitchSlowCompile &&
        settings.autoCompile
      ) {
        updateSettings({ autoCompile: false });
        setSlowCompileNotice(true);
      }
    },
    [settings.autoSwitchSlowCompile, settings.autoCompile, updateSettings]
  );

  // Initial compile once loaded or when switching project
  useEffect(() => {
    if (!ready || !activeProject) return;
    runCompile(activeProject, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, activeProject?.id, activeProject?.academicMode]);

  // Debounced auto-compile on file/asset changes
  useEffect(() => {
    if (!ready || !activeProject || !settings.autoCompile) return;
    const timer = window.setTimeout(() => {
      runCompile(activeProject, true);
    }, settings.compileDebounceMs);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeProject?.files, activeProject?.assets, settings.autoCompile, settings.compileDebounceMs]);

  // Global keyboard shortcuts (fallback outside CodeMirror)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      if (e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSaveShortcut();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (activeProject) runCompile(activeProject, false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const createSnapshot = useCallback(
    (label?: string, auto = false) => {
      if (!activeProject || !activeProject.academicMode) return;
      const snap: Snapshot = {
        id: uid('snap'),
        projectId: activeProject.id,
        label: label ?? `Snapshot #${projectSnapshots.length + 1}`,
        createdAt: Date.now(),
        auto,
        files: activeProject.files.map((f) => ({ ...f })),
        folders: [...activeProject.folders],
      };
      setSnapshots((prev) => [snap, ...prev]);
      void saveSnapshotToDb(snap);
    },
    [activeProject, projectSnapshots.length]
  );

  const handleSaveShortcut = useCallback(() => {
    if (!activeProject) return;
    void saveProjectToDb(activeProject);
    if (activeProject.academicMode) {
      createSnapshot(`Checkpoint (${new Date().toLocaleTimeString()})`, false);
      showToast('Saved to IndexedDB & created snapshot checkpoint');
    } else {
      showToast('Project saved locally');
    }
  }, [activeProject, createSnapshot, showToast]);

  const handleOpenFile = (path: string) => {
    if (!activeProject) return;
    updateProject(activeProject.id, (p) => ({
      ...p,
      activeFilePath: path,
      openTabPaths: p.openTabPaths.includes(path) ? p.openTabPaths : [...p.openTabPaths, path],
    }));
  };

  const handleCloseTab = (path: string) => {
    if (!activeProject) return;
    updateProject(activeProject.id, (p) => {
      const nextTabs = p.openTabPaths.filter((t) => t !== path);
      if (nextTabs.length === 0) return p;
      const nextActive =
        p.activeFilePath === path ? nextTabs[nextTabs.length - 1] : p.activeFilePath;
      return { ...p, openTabPaths: nextTabs, activeFilePath: nextActive };
    });
  };

  const handleEditorChange = (nextContent: string) => {
    if (!activeProject || !activeFile) return;
    updateProject(activeProject.id, (p) => ({
      ...p,
      files: p.files.map((f) =>
        f.path === activeFile.path ? { ...f, content: nextContent, updatedAt: Date.now() } : f
      ),
    }));
  };

  const handleJumpToLocation = useCallback(
    (filePath: string, line: number) => {
      if (!activeProject) return;
      if (activeProject.activeFilePath !== filePath) {
        const exists = activeProject.files.some((f) => f.path === filePath);
        if (!exists) return;
        updateProject(activeProject.id, (p) => ({
          ...p,
          activeFilePath: filePath,
          openTabPaths: p.openTabPaths.includes(filePath)
            ? p.openTabPaths
            : [...p.openTabPaths, filePath],
        }));
        window.setTimeout(() => {
          editorRef.current?.jumpToLine(line);
        }, 60);
      } else {
        editorRef.current?.jumpToLine(line);
      }
    },
    [activeProject, updateProject]
  );

  const handleCreateProject = (name: string, templateId: TemplateId, academicMode: boolean) => {
    const proj = buildProjectFromTemplate(name, templateId, academicMode);
    setProjects((prev) => [...prev, proj]);
    void saveProjectToDb(proj);
    updateSettings({ activeProjectId: proj.id });
    setModal(null);
    setViewMode('workspace');
    showToast(`Created project "${proj.name}"`);
  };

  const handleDuplicateProject = (projectId: string) => {
    const orig = projects.find((p) => p.id === projectId);
    if (!orig) return;
    const now = Date.now();
    const copy: Project = {
      ...orig,
      id: uid('proj'),
      name: `${orig.name} (Copy)`,
      files: orig.files.map((f) => ({ ...f, id: uid('file') })),
      assets: orig.assets.map((a) => ({ ...a, id: uid('asset') })),
      folders: [...orig.folders],
      createdAt: now,
      updatedAt: now,
    };
    setProjects((prev) => [...prev, copy]);
    void saveProjectToDb(copy);
    updateSettings({ activeProjectId: copy.id });
    showToast(`Duplicated "${orig.name}"`);
  };

  const handleDeleteProject = (projectId: string) => {
    if (projects.length <= 1) return;
    const remaining = projects.filter((p) => p.id !== projectId);
    setProjects(remaining);
    setSnapshots((prev) => prev.filter((s) => s.projectId !== projectId));
    void deleteProjectFromDb(projectId);
    if (settings.activeProjectId === projectId) {
      updateSettings({ activeProjectId: remaining[0].id });
    }
    showToast('Project deleted');
  };

  const handleCreateFileOrFolder = (rawName: string, kind: 'tex' | 'bib' | 'folder') => {
    if (!activeProject) return;
    let clean = rawName.trim().replace(/^\/+|\/+$/g, '');
    if (!clean) return;

    if (kind === 'folder') {
      updateProject(activeProject.id, (p) => ({
        ...p,
        folders: p.folders.includes(clean) ? p.folders : [...p.folders, clean],
      }));
      showToast(`Created folder "${clean}"`);
      return;
    }

    if (kind === 'tex' && !clean.endsWith('.tex')) clean += '.tex';
    if (kind === 'bib' && !clean.endsWith('.bib')) clean += '.bib';

    if (activeProject.files.some((f) => f.path === clean)) {
      showToast(`File "${clean}" already exists`);
      return;
    }

    const parentParts = clean.split('/');
    const parentFolders: string[] = [];
    for (let i = 1; i < parentParts.length; i++) {
      parentFolders.push(parentParts.slice(0, i).join('/'));
    }

    const newFile: ProjectFile = {
      id: uid('file'),
      path: clean,
      kind,
      content:
        kind === 'bib'
          ? `@article{key2026,\n  author = {Author Name},\n  title = {Article Title},\n  journal = {Journal Name},\n  year = {2026}\n}\n`
          : `% ${clean}\n\\section{New Section}\n`,
      updatedAt: Date.now(),
    };

    updateProject(activeProject.id, (p) => ({
      ...p,
      folders: Array.from(new Set([...p.folders, ...parentFolders])),
      files: [...p.files, newFile],
      activeFilePath: clean,
      openTabPaths: [...p.openTabPaths, clean],
    }));
  };

  const handleRenameItem = (oldPath: string, newPathRaw: string, isAsset: boolean) => {
    if (!activeProject) return;
    const newPath = newPathRaw.trim().replace(/^\/+|\/+$/g, '');
    if (!newPath || newPath === oldPath) return;

    if (isAsset) {
      updateProject(activeProject.id, (p) => ({
        ...p,
        assets: p.assets.map((a) => (a.path === oldPath ? { ...a, path: newPath } : a)),
      }));
    } else {
      updateProject(activeProject.id, (p) => ({
        ...p,
        files: p.files.map((f) =>
          f.path === oldPath ? { ...f, path: newPath, kind: inferFileKind(newPath) } : f
        ),
        openTabPaths: p.openTabPaths.map((t) => (t === oldPath ? newPath : t)),
        activeFilePath: p.activeFilePath === oldPath ? newPath : p.activeFilePath,
      }));
    }
  };

  const handleDeleteItem = (path: string, isAsset: boolean) => {
    if (!activeProject) return;
    if (isAsset) {
      updateProject(activeProject.id, (p) => ({
        ...p,
        assets: p.assets.filter((a) => a.path !== path),
      }));
    } else {
      if (activeProject.files.length <= 1) return;
      updateProject(activeProject.id, (p) => {
        const nextFiles = p.files.filter((f) => f.path !== path);
        const nextTabs = p.openTabPaths.filter((t) => t !== path);
        const safeTabs = nextTabs.length > 0 ? nextTabs : [nextFiles[0].path];
        const nextActive =
          p.activeFilePath === path ? safeTabs[0] : p.activeFilePath;
        return {
          ...p,
          files: nextFiles,
          openTabPaths: safeTabs,
          activeFilePath: nextActive,
        };
      });
    }
  };

  const handleDeleteFolder = (folderPath: string) => {
    if (!activeProject) return;
    updateProject(activeProject.id, (p) => {
      const nextFiles = p.files.filter((f) => !f.path.startsWith(`${folderPath}/`));
      const safeFiles = nextFiles.length > 0 ? nextFiles : p.files;
      const nextTabs = p.openTabPaths.filter((t) => safeFiles.some((f) => f.path === t));
      const safeTabs = nextTabs.length > 0 ? nextTabs : [safeFiles[0].path];
      return {
        ...p,
        folders: p.folders.filter((f) => f !== folderPath && !f.startsWith(`${folderPath}/`)),
        files: safeFiles,
        assets: p.assets.filter((a) => !a.path.startsWith(`${folderPath}/`)),
        openTabPaths: safeTabs,
        activeFilePath: safeFiles.some((f) => f.path === p.activeFilePath)
          ? p.activeFilePath
          : safeFiles[0].path,
      };
    });
  };

  const handleUploadFiles = async (fileList: FileList) => {
    if (!activeProject) return;
    const addedFiles: ProjectFile[] = [];
    const addedAssets: ProjectAsset[] = [];

    for (const file of Array.from(fileList)) {
      const lower = file.name.toLowerCase();
      if (lower.endsWith('.tex') || lower.endsWith('.bib')) {
        const content = await file.text();
        addedFiles.push({
          id: uid('file'),
          path: file.name,
          content,
          kind: inferFileKind(file.name),
          updatedAt: Date.now(),
        });
      } else if (/\.(png|jpe?g|svg|gif|webp|pdf)$/i.test(lower)) {
        const dataUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result ?? ''));
          reader.readAsDataURL(file);
        });
        addedAssets.push({
          id: uid('asset'),
          path: file.name,
          mimeType: file.type || (lower.endsWith('.pdf') ? 'application/pdf' : 'image/png'),
          dataUrl,
          size: file.size,
          updatedAt: Date.now(),
        });
      }
    }

    if (addedFiles.length === 0 && addedAssets.length === 0) {
      showToast('Unsupported file type. Upload .tex, .bib, .png, .jpg, .svg, or .pdf.');
      return;
    }

    updateProject(activeProject.id, (p) => {
      const mergedFiles = [...p.files];
      for (const nf of addedFiles) {
        const idx = mergedFiles.findIndex((f) => f.path === nf.path);
        if (idx >= 0) mergedFiles[idx] = nf;
        else mergedFiles.push(nf);
      }
      const mergedAssets = [...p.assets];
      for (const na of addedAssets) {
        const idx = mergedAssets.findIndex((a) => a.path === na.path);
        if (idx >= 0) mergedAssets[idx] = na;
        else mergedAssets.push(na);
      }
      return {
        ...p,
        files: mergedFiles,
        assets: mergedAssets,
      };
    });

    showToast(`Uploaded ${addedFiles.length + addedAssets.length} item(s)`);
  };

  const handleImportZip = async (file: File) => {
    try {
      const imported = await importProjectFromZip(file);
      const now = Date.now();
      const newProj: Project = {
        ...imported,
        id: uid('proj'),
        createdAt: now,
        updatedAt: now,
      };
      setProjects((prev) => [...prev, newProj]);
      void saveProjectToDb(newProj);
      updateSettings({ activeProjectId: newProj.id });
      showToast(`Imported "${newProj.name}" (${newProj.files.length} files, ${newProj.assets.length} assets)`);
    } catch (err) {
      showToast(`ZIP import failed: ${err instanceof Error ? err.message : 'Invalid archive'}`);
    }
  };

  const handleExportZip = async () => {
    if (!activeProject) return;
    const blob = await exportProjectAsZip(activeProject);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeProject.name.replace(/[^a-z0-9_-]+/gi, '_')}.zip`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported project .zip archive');
  };

  const handleDownloadActiveTex = () => {
    if (!activeFile) return;
    const blob = new Blob([activeFile.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeFile.path.split('/').pop() ?? 'main.tex';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportPdf = () => {
    window.print();
  };

  const handleAddBibEntry = (type: string, key: string, fields: Record<string, string>) => {
    if (!activeProject) return;
    const serialized = serializeBibEntry(type, key, fields);
    const bibFile = activeProject.files.find((f) => f.kind === 'bib');
    if (bibFile) {
      updateProject(activeProject.id, (p) => ({
        ...p,
        files: p.files.map((f) =>
          f.path === bibFile.path
            ? {
                ...f,
                content: (f.content.trim() ? f.content.trimEnd() + '\n\n' : '') + serialized + '\n',
                updatedAt: Date.now(),
              }
            : f
        ),
      }));
    } else {
      const newBib: ProjectFile = {
        id: uid('file'),
        path: 'bibliography.bib',
        kind: 'bib',
        content: serialized + '\n',
        updatedAt: Date.now(),
      };
      updateProject(activeProject.id, (p) => ({
        ...p,
        files: [...p.files, newBib],
      }));
    }
    showToast(`Added @${type}{${key}} to bibliography`);
  };

  const handleDeleteBibEntry = (entry: BibEntry) => {
    if (!activeProject) return;
    const file = activeProject.files.find((f) => f.path === entry.filePath);
    if (!file) return;
    const lines = file.content.split(/\r?\n/);
    const startIdx = Math.max(0, entry.line - 1);
    let endIdx = startIdx;
    let depth = 0;
    let started = false;
    for (let i = startIdx; i < lines.length; i++) {
      for (const ch of lines[i]) {
        if (ch === '{') {
          depth++;
          started = true;
        } else if (ch === '}') {
          depth--;
        }
      }
      endIdx = i;
      if (started && depth <= 0) break;
    }
    lines.splice(startIdx, endIdx - startIdx + 1);
    updateProject(activeProject.id, (p) => ({
      ...p,
      files: p.files.map((f) =>
        f.path === file.path ? { ...f, content: lines.join('\n').replace(/\n{3,}/g, '\n\n'), updatedAt: Date.now() } : f
      ),
    }));
    showToast(`Removed "${entry.key}"`);
  };

  const handleRestoreSnapshot = (snap: Snapshot) => {
    if (!activeProject) return;
    updateProject(activeProject.id, (p) => ({
      ...p,
      files: snap.files.map((f) => ({ ...f })),
      folders: [...snap.folders],
      activeFilePath: snap.files.some((f) => f.path === p.activeFilePath)
        ? p.activeFilePath
        : snap.files[0]?.path ?? 'main.tex',
      openTabPaths: snap.files.slice(0, 3).map((f) => f.path),
    }));
    showToast(`Restored "${snap.label}"`);
  };

  const handleResetAllData = async () => {
    await clearAllDbData();
    const fresh = createInitialSampleProject();
    const freshSettings: AppSettings = { ...DEFAULT_SETTINGS, activeProjectId: fresh.id };
    await saveProjectToDb(fresh);
    await saveSettingsToDb(freshSettings);
    setProjects([fresh]);
    setSnapshots([]);
    setSettings(freshSettings);
    setViewMode('workspace');
    showToast('Cleared local data and restored initial sample workspace');
  };

  // Resizable Splitters
  const startSidebarResize = (e: React.PointerEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = sidebarWidth;
    document.body.classList.add('is-resizing');
    const onMove = (ev: PointerEvent) => {
      const next = Math.min(400, Math.max(200, startW + (ev.clientX - startX)));
      setSidebarWidth(next);
    };
    const onUp = () => {
      document.body.classList.remove('is-resizing');
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startPreviewResize = (e: React.PointerEvent) => {
    e.preventDefault();
    const container = workspaceRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const activeLeftOffset = sidebarCollapsed ? 0 : sidebarWidth;
    const centerPlusPreviewWidth = rect.width - activeLeftOffset;
    document.body.classList.add('is-resizing');

    const onMove = (ev: PointerEvent) => {
      const rightEdgeDist = rect.right - ev.clientX;
      const ratio = rightEdgeDist / Math.max(400, centerPlusPreviewWidth);
      setPreviewWidthRatio(Math.min(0.68, Math.max(0.26, ratio)));
    };
    const onUp = () => {
      document.body.classList.remove('is-resizing');
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  if (!ready || !activeProject || !activeFile) {
    return (
      <div className="loading-screen">
        <div className="loading-spinner" />
        <span>Loading TeXPad Workspace...</span>
      </div>
    );
  }

  return (
    <div className="app-shell">
      {viewMode === 'settings' ? (
        <SettingsView
          settings={settings}
          activeProject={activeProject}
          projectCount={projects.length}
          snapshotCount={snapshots.length}
          storageBackend={storageBackend}
          storageStats={storageStats}
          onUpdateSettings={updateSettings}
          onToggleAcademicMode={() =>
            updateProject(activeProject.id, (p) => ({ ...p, academicMode: !p.academicMode }))
          }
          onResetAllData={handleResetAllData}
          onBack={() => setViewMode('workspace')}
        />
      ) : (
        <div ref={workspaceRef} className="workspace-grid">
          {/* Left Pane: Sidebar */}
          {!sidebarCollapsed && (
            <>
              <div className="pane-sidebar-wrap" style={{ width: `${sidebarWidth}px` }}>
                <Sidebar
                  projects={projects}
                  activeProject={activeProject}
                  outline={compileResult.outline}
                  storageUsedBytes={storageStats.totalBytes}
                  onSelectProject={(id) => updateSettings({ activeProjectId: id })}
                  onOpenNewProject={() => setModal({ type: 'newProject' })}
                  onOpenShareExport={() => setModal({ type: 'shareExport' })}
                  onRenameProject={(id) => {
                    const p = projects.find((pr) => pr.id === id);
                    if (p) setModal({ type: 'renameProject', projectId: id, initial: p.name });
                  }}
                  onDuplicateProject={handleDuplicateProject}
                  onDeleteProject={handleDeleteProject}
                  onOpenFile={handleOpenFile}
                  onCreateFile={(kind) => setModal({ type: 'createFile', kind })}
                  onRenameFile={(oldPath, isAsset) =>
                    setModal({ type: 'renameFile', oldPath, isAsset })
                  }
                  onDeleteFile={handleDeleteItem}
                  onDeleteFolder={handleDeleteFolder}
                  onInsertIncludeGraphics={(assetPath) => {
                    editorRef.current?.insertSnippet(
                      `\n\\begin{figure}\n  \\centering\n  \\includegraphics[width=0.88\\textwidth]{${assetPath}}\n  \\caption{Figure caption}\n\\end{figure}\n`
                    );
                    showToast(`Inserted figure snippet for ${assetPath}`);
                  }}
                  onUploadFiles={handleUploadFiles}
                  onImportZip={handleImportZip}
                  onJumpToOutline={(item: OutlineItem) =>
                    handleJumpToLocation(item.file, item.line)
                  }
                  onUpdateNotes={(notes) =>
                    updateProject(activeProject.id, (p) => ({ ...p, notes }))
                  }
                  onToggleAcademicMode={() => {
                    const next = !activeProject.academicMode;
                    updateProject(activeProject.id, (p) => ({ ...p, academicMode: next }));
                    showToast(next ? 'Academic Mode enabled' : 'Switched to Normal Mode');
                  }}
                  onOpenSettings={() => setViewMode('settings')}
                  onCollapse={() => setSidebarCollapsed(true)}
                />
              </div>
              <div
                className="pane-splitter"
                onPointerDown={startSidebarResize}
                role="separator"
                aria-orientation="vertical"
                aria-label="Resize sidebar"
              />
            </>
          )}

          {/* Center Pane: Tabs + Toolbar + CodeMirror 6 + Bottom Drawer */}
          <main className="center-pane">
            {/* Multi-tab bar */}
            <div className="editor-tabs-bar">
              {sidebarCollapsed && (
                <button
                  type="button"
                  className="pane-expand-btn"
                  title="Expand sidebar"
                  onClick={() => setSidebarCollapsed(false)}
                >
                  <PanelLeftOpen size={15} />
                </button>
              )}

              <div className="tabs-scroll scroller" role="tablist">
                {activeProject.openTabPaths.map((tabPath) => {
                  const file = activeProject.files.find((f) => f.path === tabPath);
                  if (!file) return null;
                  const active = activeProject.activeFilePath === tabPath;
                  const label = tabPath.split('/').pop() ?? tabPath;
                  return (
                    <div
                      key={tabPath}
                      role="tab"
                      aria-selected={active}
                      className={`editor-tab ${active ? 'active' : ''}`}
                      onClick={() => handleOpenFile(tabPath)}
                    >
                      <span className="tab-icon">
                        {file.kind === 'bib' ? <BookOpen size={13} /> : <FileCode2 size={13} />}
                      </span>
                      <span className="tab-label" title={tabPath}>
                        {label}
                      </span>
                      {activeProject.openTabPaths.length > 1 && (
                        <button
                          type="button"
                          className="tab-close-btn"
                          title={`Close ${label}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleCloseTab(tabPath);
                          }}
                        >
                          <X size={12} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {previewCollapsed && (
                <button
                  type="button"
                  className="pane-expand-btn right"
                  title="Show Live Preview"
                  onClick={() => setPreviewCollapsed(false)}
                >
                  <PanelRightOpen size={15} />
                  <span>Preview</span>
                </button>
              )}
            </div>

            {/* Formatting Toolbar */}
            <Toolbar
              academicMode={activeProject.academicMode}
              bibEntries={bibEntries}
              assets={activeProject.assets}
              wordCount={wordStats.words}
              charCount={wordStats.chars}
              cursorLine={cursorLine}
              cursorCol={cursorCol}
              onWrapSelection={(pre, suf, ph) => editorRef.current?.wrapSelection(pre, suf, ph)}
              onInsertSnippet={(snip) => editorRef.current?.insertSnippet(snip)}
              onUndo={() => editorRef.current?.undo()}
              onRedo={() => editorRef.current?.redo()}
              onOpenSearch={() => editorRef.current?.openSearch()}
            />

            {/* CodeMirror 6 Surface */}
            <div className="editor-surface">
              <CodeMirrorEditor
                ref={editorRef}
                fileKey={`${activeProject.id}::${activeFile.path}`}
                value={activeFile.content}
                kind={activeFile.kind}
                theme={settings.theme}
                fontSize={settings.editorFontSize}
                tabSize={settings.editorTabSize}
                wordWrap={settings.editorWordWrap}
                academicMode={activeProject.academicMode}
                bibEntries={bibEntries}
                labelKeys={labelKeys}
                onChange={handleEditorChange}
                onCursorChange={(line, col) => {
                  setCursorLine(line);
                  setCursorCol(col);
                }}
                onSaveShortcut={handleSaveShortcut}
                onCompileShortcut={() => runCompile(activeProject, false)}
              />
            </div>

            {/* Collapsible Bottom Drawer */}
            <BottomDrawer
              open={drawerOpen}
              activeTab={drawerTab}
              academicMode={activeProject.academicMode}
              diagnostics={compileResult.diagnostics}
              compileTimeMs={compileResult.compileTimeMs}
              bibEntries={bibEntries}
              snapshots={projectSnapshots}
              onToggleOpen={() => setDrawerOpen((v) => !v)}
              onSelectTab={setDrawerTab}
              onJumpToLocation={handleJumpToLocation}
              onInsertCite={(key) => editorRef.current?.insertSnippet(`\\cite{${key}}`)}
              onOpenAddBibEntry={() => setModal({ type: 'addBib' })}
              onDeleteBibEntry={handleDeleteBibEntry}
              onCreateSnapshot={() => {
                createSnapshot();
                showToast('Snapshot saved');
              }}
              onRestoreSnapshot={handleRestoreSnapshot}
              onDeleteSnapshot={(id) => {
                setSnapshots((prev) => prev.filter((s) => s.id !== id));
                void deleteSnapshotFromDb(id);
              }}
            />
          </main>

          {/* Right Pane: Live Paginated Preview */}
          {!previewCollapsed && (
            <>
              <div
                className="pane-splitter"
                onPointerDown={startPreviewResize}
                role="separator"
                aria-orientation="vertical"
                aria-label="Resize preview pane"
              />
              <div
                className="pane-preview-wrap"
                style={{ width: `${Math.round(previewWidthRatio * 100)}%` }}
              >
                <PreviewPane
                  compileResult={compileResult}
                  autoCompile={settings.autoCompile}
                  isCompiling={isCompiling}
                  slowCompileNotice={slowCompileNotice}
                  previewDarkInvert={settings.previewDarkInvert}
                  academicMode={activeProject.academicMode}
                  onCompileNow={() => runCompile(activeProject, false)}
                  onToggleAutoCompile={() => {
                    setSlowCompileNotice(false);
                    updateSettings({ autoCompile: !settings.autoCompile });
                  }}
                  onDismissSlowNotice={() => setSlowCompileNotice(false)}
                  onToggleDarkInvert={() =>
                    updateSettings({ previewDarkInvert: !settings.previewDarkInvert })
                  }
                  onExportPdf={handleExportPdf}
                  onExportZip={handleExportZip}
                  onDownloadTex={handleDownloadActiveTex}
                  onJumpToSource={handleJumpToLocation}
                  onCollapse={() => setPreviewCollapsed(true)}
                />
              </div>
            </>
          )}
        </div>
      )}

      {/* Modals */}
      {modal?.type === 'newProject' && (
        <NewProjectModal
          defaultAcademicMode={activeProject.academicMode}
          onClose={() => setModal(null)}
          onCreate={handleCreateProject}
        />
      )}

      {modal?.type === 'shareExport' && (
        <ShareExportModal
          project={activeProject}
          onClose={() => setModal(null)}
          onExportPdf={handleExportPdf}
          onExportZip={handleExportZip}
          onDownloadMainTex={handleDownloadActiveTex}
        />
      )}

      {modal?.type === 'addBib' && (
        <AddBibModal onClose={() => setModal(null)} onAdd={handleAddBibEntry} />
      )}

      {modal?.type === 'renameProject' && (
        <PromptModal
          title="Rename Project"
          label="Project Name"
          initialValue={modal.initial}
          confirmLabel="Save Name"
          onClose={() => setModal(null)}
          onConfirm={(nextName) => {
            updateProject(modal.projectId, (p) => ({ ...p, name: nextName }));
            showToast(`Renamed project to "${nextName}"`);
          }}
        />
      )}

      {modal?.type === 'createFile' && (
        <PromptModal
          title={
            modal.kind === 'folder'
              ? 'New Folder'
              : modal.kind === 'bib'
              ? 'New BibTeX File'
              : 'New LaTeX File'
          }
          label={modal.kind === 'folder' ? 'Folder Path' : 'File Path'}
          initialValue={
            modal.kind === 'folder'
              ? 'sections'
              : modal.kind === 'bib'
              ? 'references.bib'
              : 'section2.tex'
          }
          confirmLabel="Create"
          onClose={() => setModal(null)}
          onConfirm={(val) => handleCreateFileOrFolder(val, modal.kind)}
        />
      )}

      {modal?.type === 'renameFile' && (
        <PromptModal
          title={modal.isAsset ? 'Rename Asset' : 'Rename File'}
          label="New Path"
          initialValue={modal.oldPath}
          confirmLabel="Rename"
          onClose={() => setModal(null)}
          onConfirm={(val) => handleRenameItem(modal.oldPath, val, modal.isAsset)}
        />
      )}

      {toast && (
        <div className="toast-pill" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
