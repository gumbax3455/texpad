import { AppSettings, Project, Snapshot } from '../types';

const DB_NAME = 'texpad_prism_db';
const DB_VERSION = 1;
const STORE_PROJECTS = 'projects';
const STORE_SNAPSHOTS = 'snapshots';
const STORE_META = 'meta';

const LS_FALLBACK_KEY = 'texpad_prism_fallback_v1';

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'matrix',
  previewDarkInvert: false,
  autoCompile: true,
  compileDebounceMs: 350,
  autoSwitchSlowCompile: true,
  editorFontSize: 13.5,
  editorTabSize: 2,
  editorWordWrap: true,
  activeProjectId: '',
};

interface FallbackStore {
  projects: Project[];
  snapshots: Snapshot[];
  settings: AppSettings;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_SNAPSHOTS)) {
        const snapStore = db.createObjectStore(STORE_SNAPSHOTS, { keyPath: 'id' });
        snapStore.createIndex('projectId', 'projectId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

function readFallback(): FallbackStore {
  try {
    const raw = localStorage.getItem(LS_FALLBACK_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<FallbackStore>;
      return {
        projects: parsed.projects ?? [],
        snapshots: parsed.snapshots ?? [],
        settings: { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) },
      };
    }
  } catch {
    // Ignore parse error
  }
  return { projects: [], snapshots: [], settings: { ...DEFAULT_SETTINGS } };
}

function writeFallback(data: FallbackStore): void {
  try {
    localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(data));
  } catch {
    // Storage quota exceeded
  }
}

export async function loadAllData(): Promise<{
  projects: Project[];
  snapshots: Snapshot[];
  settings: AppSettings;
  backend: 'indexeddb' | 'localstorage';
}> {
  try {
    const db = await openDatabase();
    const tx = db.transaction([STORE_PROJECTS, STORE_SNAPSHOTS, STORE_META], 'readonly');

    const projects = await new Promise<Project[]>((resolve, reject) => {
      const req = tx.objectStore(STORE_PROJECTS).getAll();
      req.onsuccess = () => resolve((req.result as Project[]) ?? []);
      req.onerror = () => reject(req.error);
    });

    const snapshots = await new Promise<Snapshot[]>((resolve, reject) => {
      const req = tx.objectStore(STORE_SNAPSHOTS).getAll();
      req.onsuccess = () => resolve((req.result as Snapshot[]) ?? []);
      req.onerror = () => reject(req.error);
    });

    const settingsRecord = await new Promise<{ key: string; value: AppSettings } | undefined>(
      (resolve, reject) => {
        const req = tx.objectStore(STORE_META).get('settings');
        req.onsuccess = () =>
          resolve(req.result as { key: string; value: AppSettings } | undefined);
        req.onerror = () => reject(req.error);
      }
    );

    db.close();
    return {
      projects,
      snapshots,
      settings: { ...DEFAULT_SETTINGS, ...(settingsRecord?.value ?? {}) },
      backend: 'indexeddb',
    };
  } catch {
    const fb = readFallback();
    return { ...fb, backend: 'localstorage' };
  }
}

export async function saveProjectToDb(project: Project): Promise<void> {
  try {
    const db = await openDatabase();
    const tx = db.transaction(STORE_PROJECTS, 'readwrite');
    tx.objectStore(STORE_PROJECTS).put(project);
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    const fb = readFallback();
    const idx = fb.projects.findIndex((p) => p.id === project.id);
    if (idx >= 0) fb.projects[idx] = project;
    else fb.projects.push(project);
    writeFallback(fb);
  }
}

export async function deleteProjectFromDb(projectId: string): Promise<void> {
  try {
    const db = await openDatabase();
    const tx = db.transaction([STORE_PROJECTS, STORE_SNAPSHOTS], 'readwrite');
    tx.objectStore(STORE_PROJECTS).delete(projectId);
    const snapStore = tx.objectStore(STORE_SNAPSHOTS);
    const index = snapStore.index('projectId');
    const req = index.getAllKeys(projectId);
    req.onsuccess = () => {
      for (const key of req.result) {
        snapStore.delete(key);
      }
    };
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    const fb = readFallback();
    fb.projects = fb.projects.filter((p) => p.id !== projectId);
    fb.snapshots = fb.snapshots.filter((s) => s.projectId !== projectId);
    writeFallback(fb);
  }
}

export async function saveSnapshotToDb(snapshot: Snapshot): Promise<void> {
  try {
    const db = await openDatabase();
    const tx = db.transaction(STORE_SNAPSHOTS, 'readwrite');
    tx.objectStore(STORE_SNAPSHOTS).put(snapshot);
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    const fb = readFallback();
    const idx = fb.snapshots.findIndex((s) => s.id === snapshot.id);
    if (idx >= 0) fb.snapshots[idx] = snapshot;
    else fb.snapshots.push(snapshot);
    writeFallback(fb);
  }
}

export async function deleteSnapshotFromDb(snapshotId: string): Promise<void> {
  try {
    const db = await openDatabase();
    const tx = db.transaction(STORE_SNAPSHOTS, 'readwrite');
    tx.objectStore(STORE_SNAPSHOTS).delete(snapshotId);
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    const fb = readFallback();
    fb.snapshots = fb.snapshots.filter((s) => s.id !== snapshotId);
    writeFallback(fb);
  }
}

export async function saveSettingsToDb(settings: AppSettings): Promise<void> {
  try {
    const db = await openDatabase();
    const tx = db.transaction(STORE_META, 'readwrite');
    tx.objectStore(STORE_META).put({ key: 'settings', value: settings });
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    const fb = readFallback();
    fb.settings = settings;
    writeFallback(fb);
  }
}

export async function clearAllDbData(): Promise<void> {
  try {
    const db = await openDatabase();
    const tx = db.transaction([STORE_PROJECTS, STORE_SNAPSHOTS, STORE_META], 'readwrite');
    tx.objectStore(STORE_PROJECTS).clear();
    tx.objectStore(STORE_SNAPSHOTS).clear();
    tx.objectStore(STORE_META).clear();
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore
  }
  try {
    localStorage.removeItem(LS_FALLBACK_KEY);
  } catch {
    // Ignore
  }
}

export function estimateStorageUsage(projects: Project[], snapshots: Snapshot[]): {
  totalBytes: number;
  filesBytes: number;
  assetsBytes: number;
  snapshotsBytes: number;
} {
  let filesBytes = 0;
  let assetsBytes = 0;
  let snapshotsBytes = 0;
  for (const p of projects) {
    for (const f of p.files) {
      filesBytes += f.content.length * 2 + f.path.length * 2;
    }
    for (const a of p.assets) {
      assetsBytes += a.dataUrl.length;
    }
  }
  for (const s of snapshots) {
    for (const f of s.files) {
      snapshotsBytes += f.content.length * 2;
    }
  }
  return {
    totalBytes: filesBytes + assetsBytes + snapshotsBytes,
    filesBytes,
    assetsBytes,
    snapshotsBytes,
  };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
