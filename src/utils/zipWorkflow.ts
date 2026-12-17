import JSZip from 'jszip';
import { Project, ProjectAsset, ProjectFile } from '../types';
import { inferFileKind, uid } from './templates';

export async function exportProjectAsZip(project: Project): Promise<Blob> {
  const zip = new JSZip();

  for (const folder of project.folders) {
    if (folder.trim()) {
      zip.folder(folder.trim());
    }
  }

  for (const file of project.files) {
    zip.file(file.path, file.content);
  }

  for (const asset of project.assets) {
    const base64Match = /^data:[^;]+;base64,(.+)$/.exec(asset.dataUrl);
    if (base64Match) {
      zip.file(asset.path, base64Match[1], { base64: true });
    } else {
      zip.file(asset.path, asset.dataUrl);
    }
  }

  if (project.notes.trim()) {
    zip.file('NOTES.md', project.notes);
  }

  return zip.generateAsync({ type: 'blob' });
}

const MIME_BY_EXT: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  svg: 'image/svg+xml',
  gif: 'image/gif',
  webp: 'image/webp',
  pdf: 'application/pdf',
};

export async function importProjectFromZip(
  file: File
): Promise<Omit<Project, 'id' | 'createdAt' | 'updatedAt'>> {
  const zip = await JSZip.loadAsync(file);
  const files: ProjectFile[] = [];
  const assets: ProjectAsset[] = [];
  const folderSet = new Set<string>();
  const now = Date.now();
  let notes = '';

  const entryPaths = Object.keys(zip.files).sort();

  // Strip a common single top-level wrapper folder if all entries share one
  const nonEmptyParts = entryPaths
    .filter((p) => !p.startsWith('__MACOSX'))
    .map((p) => p.split('/').filter(Boolean));
  const firstSegment = nonEmptyParts[0]?.[0];
  const hasSharedRoot =
    firstSegment &&
    nonEmptyParts.length > 1 &&
    nonEmptyParts.every((parts) => parts.length > 1 && parts[0] === firstSegment);

  for (const rawPath of entryPaths) {
    if (rawPath.startsWith('__MACOSX') || rawPath.includes('/.')) continue;
    const entry = zip.files[rawPath];
    const cleanPath = hasSharedRoot
      ? rawPath.replace(new RegExp(`^${escapeRegExp(firstSegment)}/`), '')
      : rawPath;
    const normalized = cleanPath.replace(/^\/+|\/+$/g, '');
    if (!normalized) continue;

    if (entry.dir) {
      folderSet.add(normalized);
      continue;
    }

    const slashParts = normalized.split('/');
    for (let i = 1; i < slashParts.length; i++) {
      folderSet.add(slashParts.slice(0, i).join('/'));
    }

    const ext = normalized.split('.').pop()?.toLowerCase() ?? '';
    if (normalized === 'NOTES.md') {
      notes = await entry.async('string');
      continue;
    }

    if (['tex', 'bib', 'sty', 'cls', 'txt', 'md'].includes(ext)) {
      const content = await entry.async('string');
      files.push({
        id: uid('file'),
        path: normalized,
        content,
        kind: inferFileKind(normalized),
        updatedAt: now,
      });
    } else if (MIME_BY_EXT[ext]) {
      const base64 = await entry.async('base64');
      const mimeType = MIME_BY_EXT[ext];
      const dataUrl = `data:${mimeType};base64,${base64}`;
      assets.push({
        id: uid('asset'),
        path: normalized,
        mimeType,
        dataUrl,
        size: Math.round(base64.length * 0.75),
        updatedAt: now,
      });
    }
  }

  if (files.length === 0) {
    files.push({
      id: uid('file'),
      path: 'main.tex',
      kind: 'tex',
      updatedAt: now,
      content: '\\documentclass{article}\n\\begin{document}\nImported archive had no .tex files.\n\\end{document}\n',
    });
  }

  const mainCandidate =
    files.find((f) => f.path === 'main.tex')?.path ??
    files.find((f) => f.kind === 'tex')?.path ??
    files[0].path;

  const projectName = file.name.replace(/\.zip$/i, '') || 'Imported Project';

  return {
    name: projectName,
    academicMode: files.some((f) => f.kind === 'bib') || true,
    activeFilePath: mainCandidate,
    openTabPaths: files.slice(0, 3).map((f) => f.path),
    files,
    assets,
    folders: Array.from(folderSet).sort(),
    notes,
  };
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
