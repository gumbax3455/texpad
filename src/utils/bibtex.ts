import { BibEntry, ProjectFile } from '../types';

/**
 * Parse all .bib files in a project into structured BibEntry records.
 */
export function parseAllBibFiles(files: ProjectFile[]): BibEntry[] {
  const entries: BibEntry[] = [];
  for (const file of files) {
    if (file.kind === 'bib' || file.path.toLowerCase().endsWith('.bib')) {
      entries.push(...parseBibtex(file.content, file.path));
    }
  }
  return entries;
}

export function parseBibtex(source: string, filePath = 'bibliography.bib'): BibEntry[] {
  const entries: BibEntry[] = [];
  let i = 0;
  const len = source.length;

  const lineAt = (idx: number): number => {
    let line = 1;
    for (let k = 0; k < idx && k < len; k++) {
      if (source[k] === '\n') line++;
    }
    return line;
  };

  while (i < len) {
    const atIdx = source.indexOf('@', i);
    if (atIdx === -1) break;
    const entryLine = lineAt(atIdx);

    // Match @type{key,
    const headerMatch = /@([a-zA-Z]+)\s*[{(]\s*([^,\s]+)\s*,/y;
    headerMatch.lastIndex = atIdx;
    const hm = headerMatch.exec(source);
    if (!hm) {
      i = atIdx + 1;
      continue;
    }

    const type = hm[1].toLowerCase();
    const key = hm[2].trim();
    const openChar = source[source.indexOf(hm[2], atIdx) - 1] === '(' ? '(' : '{';
    let pos = headerMatch.lastIndex;

    // Find matching closing brace/paren for the entire entry
    let depth = 1;
    let bodyEnd = pos;
    let inQuotes = false;
    while (bodyEnd < len && depth > 0) {
      const ch = source[bodyEnd];
      if (ch === '"' && source[bodyEnd - 1] !== '\\') {
        inQuotes = !inQuotes;
      } else if (!inQuotes) {
        if (ch === '{' || (openChar === '(' && ch === '(')) depth++;
        else if (ch === '}' || (openChar === '(' && ch === ')')) depth--;
      }
      bodyEnd++;
    }

    const body = source.slice(pos, Math.max(pos, bodyEnd - 1));
    const fields = parseBibFields(body);
    entries.push({ key, type, fields, filePath, line: entryLine });
    i = bodyEnd;
  }

  return entries;
}

function parseBibFields(body: string): Record<string, string> {
  const fields: Record<string, string> = {};
  let idx = 0;
  const len = body.length;

  const skipWsAndComma = () => {
    while (idx < len && /[\s,]/.test(body[idx])) idx++;
  };

  while (idx < len) {
    skipWsAndComma();
    if (idx >= len) break;

    const nameMatch = /([a-zA-Z0-9_-]+)\s*=\s*/y;
    nameMatch.lastIndex = idx;
    const nm = nameMatch.exec(body);
    if (!nm) {
      idx++;
      continue;
    }

    const fieldName = nm[1].toLowerCase();
    idx = nameMatch.lastIndex;
    while (idx < len && /\s/.test(body[idx])) idx++;
    if (idx >= len) break;

    let value = '';
    const opener = body[idx];
    if (opener === '{') {
      let depth = 1;
      idx++;
      const start = idx;
      while (idx < len && depth > 0) {
        if (body[idx] === '{' && body[idx - 1] !== '\\') depth++;
        else if (body[idx] === '}' && body[idx - 1] !== '\\') depth--;
        idx++;
      }
      value = body.slice(start, Math.max(start, idx - 1));
    } else if (opener === '"') {
      idx++;
      const start = idx;
      while (idx < len && !(body[idx] === '"' && body[idx - 1] !== '\\')) {
        idx++;
      }
      value = body.slice(start, idx);
      if (body[idx] === '"') idx++;
    } else {
      const start = idx;
      while (idx < len && body[idx] !== ',' && body[idx] !== '\n') {
        idx++;
      }
      value = body.slice(start, idx);
    }

    fields[fieldName] = value.replace(/\s+/g, ' ').trim();
  }

  return fields;
}

export function serializeBibEntry(
  type: string,
  key: string,
  fields: Record<string, string>
): string {
  const lines = [`@${type.toLowerCase()}{${key.trim()},`];
  const entries = Object.entries(fields).filter(([, v]) => v.trim().length > 0);
  entries.forEach(([k, v], idx) => {
    const comma = idx < entries.length - 1 ? ',' : '';
    lines.push(`  ${k} = {${v.trim()}}${comma}`);
  });
  lines.push('}');
  return lines.join('\n');
}

export function formatBibReferenceHtml(entry: BibEntry): string {
  const author = escapeHtml(entry.fields.author ?? 'Unknown Author');
  const title = escapeHtml(entry.fields.title ?? 'Untitled');
  const year = escapeHtml(entry.fields.year ?? 'n.d.');
  const venue = entry.fields.journal || entry.fields.booktitle || entry.fields.publisher || '';
  const extraParts: string[] = [];
  if (entry.fields.volume) extraParts.push(`vol. ${escapeHtml(entry.fields.volume)}`);
  if (entry.fields.number) extraParts.push(`no. ${escapeHtml(entry.fields.number)}`);
  if (entry.fields.pages) extraParts.push(`pp. ${escapeHtml(entry.fields.pages.replace('--', '–'))}`);
  const venueHtml = venue ? ` <em>${escapeHtml(venue)}</em>,` : '';
  const extraHtml = extraParts.length > 0 ? ` ${extraParts.join(', ')},` : '';
  return `${author}. "${title}."${venueHtml}${extraHtml} ${year}.`;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
