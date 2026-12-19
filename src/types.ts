export type ThemeMode = 'matrix' | 'dark' | 'light';

export type TemplateId = 'blank' | 'ieee' | 'lab' | 'thesis' | 'beamer';

export type FileKind = 'tex' | 'bib' | 'other';

export interface ProjectFile {
  id: string;
  /** Full virtual path inside the project, e.g. "main.tex" or "sections/intro.tex" */
  path: string;
  content: string;
  kind: FileKind;
  updatedAt: number;
}

export interface ProjectAsset {
  id: string;
  /** Full virtual path inside the project, e.g. "diagram.png" or "figures/plot.png" */
  path: string;
  mimeType: string;
  /** Data URL (base64) persisted in IndexedDB */
  dataUrl: string;
  size: number;
  updatedAt: number;
}

export interface Snapshot {
  id: string;
  projectId: string;
  label: string;
  createdAt: number;
  auto: boolean;
  files: ProjectFile[];
  folders: string[];
}

export interface Project {
  id: string;
  name: string;
  academicMode: boolean;
  activeFilePath: string;
  openTabPaths: string[];
  files: ProjectFile[];
  assets: ProjectAsset[];
  folders: string[];
  notes: string;
  createdAt: number;
  updatedAt: number;
}

export interface AppSettings {
  theme: ThemeMode;
  previewDarkInvert: boolean;
  autoCompile: boolean;
  compileDebounceMs: number;
  autoSwitchSlowCompile: boolean;
  editorFontSize: number;
  editorTabSize: 2 | 4;
  editorWordWrap: boolean;
  activeProjectId: string;
}

export interface BibEntry {
  key: string;
  type: string;
  fields: Record<string, string>;
  filePath: string;
  line: number;
}

export interface Diagnostic {
  id: string;
  severity: 'error' | 'warning' | 'info';
  message: string;
  file: string;
  line: number;
}

export interface OutlineItem {
  id: string;
  level: 1 | 2 | 3;
  title: string;
  file: string;
  line: number;
}

export interface CompileBlock {
  id: string;
  html: string;
  sourceFile: string;
  sourceLine: number;
  isPageBreak?: boolean;
  isSlide?: boolean;
}

export interface CompileResult {
  blocks: CompileBlock[];
  diagnostics: Diagnostic[];
  outline: OutlineItem[];
  compileTimeMs: number;
  documentTitle?: string;
  isBeamer?: boolean;
  citedKeys: string[];
}
