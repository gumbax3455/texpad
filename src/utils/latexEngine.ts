import katex from 'katex';
import {
  BibEntry,
  CompileBlock,
  CompileResult,
  Diagnostic,
  OutlineItem,
  ProjectAsset,
  ProjectFile,
} from '../types';
import { formatBibReferenceHtml, parseAllBibFiles } from './bibtex';

interface SourceLine {
  text: string;
  file: string;
  line: number;
}

interface EngineState {
  files: ProjectFile[];
  assets: ProjectAsset[];
  bibMap: Map<string, BibEntry>;
  academicMode: boolean;
  macros: Record<string, string>;
  diagnostics: Diagnostic[];
  outline: OutlineItem[];
  labels: Map<string, string>;
  citationOrder: string[];
  citationMap: Map<string, number>;
  secNum: number;
  subsecNum: number;
  subsubsecNum: number;
  eqNum: number;
  figNum: number;
  tabNum: number;
  thmNum: number;
  isBeamer: boolean;
  title: string;
  author: string;
  date: string;
  hasToc: boolean;
  renderedBibliography: boolean;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function stripLatexComments(line: string): string {
  let out = '';
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '%' && (i === 0 || line[i - 1] !== '\\')) {
      break;
    }
    out += line[i];
  }
  return out;
}

/**
 * Extract braced argument starting at index of '{'. Returns [content, nextIndexAfterCloseBrace] or null.
 */
function readBraced(str: string, openIdx: number): [string, number] | null {
  if (str[openIdx] !== '{') return null;
  let depth = 1;
  let i = openIdx + 1;
  while (i < str.length && depth > 0) {
    if (str[i] === '\\') {
      i += 2;
      continue;
    }
    if (str[i] === '{') depth++;
    else if (str[i] === '}') depth--;
    i++;
  }
  if (depth !== 0) return null;
  return [str.slice(openIdx + 1, i - 1), i];
}

function readBracketed(str: string, openIdx: number): [string, number] | null {
  if (str[openIdx] !== '[') return null;
  let depth = 1;
  let i = openIdx + 1;
  while (i < str.length && depth > 0) {
    if (str[i] === '[') depth++;
    else if (str[i] === ']') depth--;
    i++;
  }
  if (depth !== 0) return null;
  return [str.slice(openIdx + 1, i - 1), i];
}

function extractCommandArg(source: string, cmd: string): string | null {
  const idx = source.indexOf(`\\${cmd}`);
  if (idx === -1) return null;
  let pos = idx + cmd.length + 1;
  while (pos < source.length && /\s/.test(source[pos])) pos++;
  if (source[pos] === '[') {
    const opt = readBracketed(source, pos);
    if (opt) pos = opt[1];
    while (pos < source.length && /\s/.test(source[pos])) pos++;
  }
  const res = readBraced(source, pos);
  return res ? res[0] : null;
}

function extractMacros(source: string): Record<string, string> {
  const macros: Record<string, string> = {};
  const re = /\\(?:re)?newcommand\*?\s*\{\\([a-zA-Z]+)\}(?:\[(\d+)\])?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source)) !== null) {
    const name = `\\${m[1]}`;
    let pos = re.lastIndex;
    while (pos < source.length && /\s/.test(source[pos])) pos++;
    const body = readBraced(source, pos);
    if (body) {
      macros[name] = body[0];
    }
  }
  return macros;
}

function renderKatex(
  tex: string,
  displayMode: boolean,
  state: EngineState,
  file: string,
  line: number
): string {
  const trimmed = tex.trim();
  if (!trimmed) return '';
  try {
    return katex.renderToString(trimmed, {
      displayMode,
      throwOnError: true,
      strict: false,
      trust: false,
      macros: state.macros,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'KaTeX syntax error';
    state.diagnostics.push({
      id: `diag_${state.diagnostics.length}`,
      severity: 'error',
      message: `Math error: ${msg.replace(/^KaTeX parse error:\s*/, '')}`,
      file,
      line,
    });
    return katex.renderToString(trimmed, {
      displayMode,
      throwOnError: false,
      strict: false,
      macros: state.macros,
    });
  }
}

function resolveFile(files: ProjectFile[], target: string): ProjectFile | undefined {
  const clean = target.trim().replace(/^\.\//, '');
  return (
    files.find((f) => f.path === clean) ||
    files.find((f) => f.path === `${clean}.tex`) ||
    files.find((f) => f.path.endsWith(`/${clean}`)) ||
    files.find((f) => f.path.endsWith(`/${clean}.tex`))
  );
}

function resolveAsset(assets: ProjectAsset[], target: string): ProjectAsset | undefined {
  const clean = target.trim().replace(/^\.\//, '');
  return (
    assets.find((a) => a.path === clean) ||
    assets.find((a) => a.path.endsWith(`/${clean}`)) ||
    assets.find((a) => a.path.replace(/\.[^.]+$/, '') === clean)
  );
}

function expandInputs(
  file: ProjectFile,
  files: ProjectFile[],
  diagnostics: Diagnostic[],
  visited: Set<string>
): SourceLine[] {
  if (visited.has(file.path)) {
    diagnostics.push({
      id: `diag_${diagnostics.length}`,
      severity: 'warning',
      message: `Circular \\input detected for "${file.path}"`,
      file: file.path,
      line: 1,
    });
    return [];
  }
  const nextVisited = new Set(visited);
  nextVisited.add(file.path);

  const rawLines = file.content.split(/\r?\n/);
  const result: SourceLine[] = [];

  for (let i = 0; i < rawLines.length; i++) {
    const clean = stripLatexComments(rawLines[i]);
    const inputMatch = /^\s*\\(?:input|include)\s*\{([^}]+)\}\s*$/.exec(clean);
    if (inputMatch) {
      const targetName = inputMatch[1].trim();
      const targetFile = resolveFile(files, targetName);
      if (targetFile) {
        result.push(...expandInputs(targetFile, files, diagnostics, nextVisited));
      } else {
        diagnostics.push({
          id: `diag_${diagnostics.length}`,
          severity: 'warning',
          message: `Included file not found: "${targetName}"`,
          file: file.path,
          line: i + 1,
        });
      }
      continue;
    }
    result.push({ text: clean, file: file.path, line: i + 1 });
  }
  return result;
}

function registerCitation(key: string, state: EngineState, file: string, line: number): number | null {
  const cleanKey = key.trim();
  if (!cleanKey) return null;
  if (!state.bibMap.has(cleanKey)) {
    state.diagnostics.push({
      id: `diag_${state.diagnostics.length}`,
      severity: 'warning',
      message: `Undefined citation key "${cleanKey}"`,
      file,
      line,
    });
    return null;
  }
  let num = state.citationMap.get(cleanKey);
  if (num === undefined) {
    state.citationOrder.push(cleanKey);
    num = state.citationOrder.length;
    state.citationMap.set(cleanKey, num);
  }
  return num;
}

function renderInlineLatex(
  raw: string,
  state: EngineState,
  file: string,
  line: number
): string {
  // Replace inline/escaped punctuation first? No, parse character-by-character so math isn't mangled.
  let out = '';
  let i = 0;
  const len = raw.length;

  while (i < len) {
    const ch = raw[i];

    // Escaped characters
    if (ch === '\\' && i + 1 < len) {
      const next = raw[i + 1];
      if (next === '(') {
        const endIdx = raw.indexOf('\\)', i + 2);
        if (endIdx !== -1) {
          out += renderKatex(raw.slice(i + 2, endIdx), false, state, file, line);
          i = endIdx + 2;
          continue;
        }
      }
      if (next === '[') {
        const endIdx = raw.indexOf('\\]', i + 2);
        if (endIdx !== -1) {
          out += `<div class="tex-math-display">${renderKatex(
            raw.slice(i + 2, endIdx),
            true,
            state,
            file,
            line
          )}</div>`;
          i = endIdx + 2;
          continue;
        }
      }
      if (next === '\\') {
        out += '<br />';
        i += 2;
        continue;
      }
      if ('$%&#_{}'.includes(next)) {
        out += escapeHtml(next);
        i += 2;
        continue;
      }
      if (next === '"' || next === "'" || next === '`' || next === '^' || next === '~') {
        // Accent commands like \"{o} or \"o
        let charIdx = i + 2;
        let baseChar = '';
        if (raw[charIdx] === '{') {
          const b = readBraced(raw, charIdx);
          if (b) {
            baseChar = b[0];
            i = b[1];
          } else {
            i += 2;
          }
        } else if (charIdx < len) {
          baseChar = raw[charIdx];
          i = charIdx + 1;
        } else {
          i += 2;
        }
        const umlauts: Record<string, string> = {
          o: 'ö', O: 'Ö', a: 'ä', A: 'Ä', u: 'ü', U: 'Ü', e: 'ë', i: 'ï',
        };
        const acute: Record<string, string> = {
          e: 'é', a: 'á', i: 'í', o: 'ó', u: 'ú', E: 'É',
        };
        if (next === '"' && umlauts[baseChar]) out += umlauts[baseChar];
        else if (next === "'" && acute[baseChar]) out += acute[baseChar];
        else out += escapeHtml(baseChar);
        continue;
      }
      if (next === ' ') {
        out += '&nbsp;';
        i += 2;
        continue;
      }

      // Named command
      const cmdMatch = /^([a-zA-Z]+\*?)/.exec(raw.slice(i + 1));
      if (cmdMatch) {
        const cmd = cmdMatch[1];
        let pos = i + 1 + cmd.length;
        while (pos < len && raw[pos] === ' ') pos++;

        // Optional arg
        let optArg: string | null = null;
        if (raw[pos] === '[') {
          const opt = readBracketed(raw, pos);
          if (opt) {
            optArg = opt[0];
            pos = opt[1];
            while (pos < len && raw[pos] === ' ') pos++;
          }
        }

        const arg1 = raw[pos] === '{' ? readBraced(raw, pos) : null;

        if (cmd === 'textbf' && arg1) {
          out += `<strong>${renderInlineLatex(arg1[0], state, file, line)}</strong>`;
          i = arg1[1];
          continue;
        }
        if ((cmd === 'textit' || cmd === 'emph') && arg1) {
          out += `<em>${renderInlineLatex(arg1[0], state, file, line)}</em>`;
          i = arg1[1];
          continue;
        }
        if (cmd === 'underline' && arg1) {
          out += `<span class="tex-underline">${renderInlineLatex(arg1[0], state, file, line)}</span>`;
          i = arg1[1];
          continue;
        }
        if (cmd === 'texttt' && arg1) {
          out += `<code class="tex-tt">${escapeHtml(arg1[0])}</code>`;
          i = arg1[1];
          continue;
        }
        if (cmd === 'textsc' && arg1) {
          out += `<span class="tex-sc">${renderInlineLatex(arg1[0], state, file, line)}</span>`;
          i = arg1[1];
          continue;
        }
        if (cmd === 'textsf' && arg1) {
          out += `<span class="tex-sf">${renderInlineLatex(arg1[0], state, file, line)}</span>`;
          i = arg1[1];
          continue;
        }
        if ((cmd === 'cite' || cmd === 'citep' || cmd === 'citet') && arg1) {
          const keys = arg1[0].split(',').map((k) => k.trim()).filter(Boolean);
          const badges = keys.map((k) => {
            const num = registerCitation(k, state, file, line);
            if (num === null) return `<span class="tex-cite-missing">[?]</span>`;
            return `<a href="#ref-${escapeHtml(k)}" class="tex-cite" data-cite-key="${escapeHtml(k)}">${num}</a>`;
          });
          const prefix = optArg ? `${escapeHtml(optArg)}, ` : '';
          out += `<span class="tex-cite-group">[${prefix}${badges.join(', ')}]</span>`;
          i = arg1[1];
          continue;
        }
        if ((cmd === 'ref' || cmd === 'eqref') && arg1) {
          const key = arg1[0].trim();
          const token = `@@REF[${key}]::${cmd === 'eqref' ? '1' : '0'}@@`;
          out += token;
          i = arg1[1];
          continue;
        }
        if (cmd === 'label' && arg1) {
          // Inline label ignored in text output
          i = arg1[1];
          continue;
        }
        if (cmd === 'href' && arg1) {
          const nextPos = arg1[1];
          const arg2 = raw[nextPos] === '{' ? readBraced(raw, nextPos) : null;
          if (arg2) {
            const href = escapeHtml(arg1[0]);
            out += `<a class="tex-link" href="${href}" target="_blank" rel="noopener noreferrer">${renderInlineLatex(arg2[0], state, file, line)}</a>`;
            i = arg2[1];
            continue;
          }
        }
        if (cmd === 'url' && arg1) {
          const href = escapeHtml(arg1[0]);
          out += `<a class="tex-link" href="${href}" target="_blank" rel="noopener noreferrer">${href}</a>`;
          i = arg1[1];
          continue;
        }
        if (cmd === 'footnote' && arg1) {
          out += `<span class="tex-footnote" title="${escapeHtml(arg1[0])}">[note: ${renderInlineLatex(arg1[0], state, file, line)}]</span>`;
          i = arg1[1];
          continue;
        }
        if (cmd === 'includegraphics' && arg1) {
          out += renderGraphicHtml(arg1[0], optArg, state, file, line);
          i = arg1[1];
          continue;
        }
        if (cmd === 'textcolor' && arg1) {
          const arg2 = raw[arg1[1]] === '{' ? readBraced(raw, arg1[1]) : null;
          if (arg2) {
            out += `<span style="color:${escapeHtml(arg1[0])}">${renderInlineLatex(arg2[0], state, file, line)}</span>`;
            i = arg2[1];
            continue;
          }
        }
        if (cmd === 'LaTeX') {
          out += '<span class="tex-logo">L<sup>A</sup>T<sub>E</sub>X</span>';
          i = i + 1 + cmd.length;
          continue;
        }
        if (cmd === 'TeX') {
          out += '<span class="tex-logo">T<sub>E</sub>X</span>';
          i = i + 1 + cmd.length;
          continue;
        }
        if (cmd === 'quad') {
          out += '&emsp;';
          i = i + 1 + cmd.length;
          continue;
        }
        if (cmd === 'qquad') {
          out += '&emsp;&emsp;';
          i = i + 1 + cmd.length;
          continue;
        }
        if (cmd === 'titlepage') {
          out += renderTitleBlockHtml(state);
          i = i + 1 + cmd.length;
          continue;
        }
        if (cmd === 'centering' || cmd === 'noindent' || cmd === 'par') {
          i = i + 1 + cmd.length;
          continue;
        }

        // Unknown command with braced arg: render inner content cleanly
        if (arg1 && !['usepackage', 'documentclass', 'bibliographystyle', 'vspace', 'hspace'].includes(cmd)) {
          out += renderInlineLatex(arg1[0], state, file, line);
          i = arg1[1];
          continue;
        }
        if (arg1) {
          i = arg1[1];
          continue;
        }
        i = i + 1 + cmd.length;
        continue;
      }
    }

    // Inline math $...$ or $$...$$
    if (ch === '$') {
      if (raw[i + 1] === '$') {
        const endIdx = raw.indexOf('$$', i + 2);
        if (endIdx !== -1) {
          out += `<div class="tex-math-display">${renderKatex(
            raw.slice(i + 2, endIdx),
            true,
            state,
            file,
            line
          )}</div>`;
          i = endIdx + 2;
          continue;
        }
      } else {
        let endIdx = i + 1;
        while (endIdx < len) {
          if (raw[endIdx] === '$' && raw[endIdx - 1] !== '\\') break;
          endIdx++;
        }
        if (endIdx < len && raw[endIdx] === '$') {
          out += renderKatex(raw.slice(i + 1, endIdx), false, state, file, line);
          i = endIdx + 1;
          continue;
        } else {
          state.diagnostics.push({
            id: `diag_${state.diagnostics.length}`,
            severity: 'warning',
            message: 'Unclosed inline math delimiter "$"',
            file,
            line,
          });
        }
      }
    }

    // Non-breaking space ~
    if (ch === '~') {
      out += '&nbsp;';
      i++;
      continue;
    }

    // TeX quotes & dashes
    if (raw.startsWith('---', i)) {
      out += '—';
      i += 3;
      continue;
    }
    if (raw.startsWith('--', i)) {
      out += '–';
      i += 2;
      continue;
    }
    if (raw.startsWith('``', i)) {
      out += '“';
      i += 2;
      continue;
    }
    if (raw.startsWith("''", i)) {
      out += '”';
      i += 2;
      continue;
    }

    // Stray braces inside text
    if (ch === '{' || ch === '}') {
      i++;
      continue;
    }

    out += escapeHtml(ch);
    i++;
  }

  return out;
}

function renderGraphicHtml(
  assetName: string,
  optArg: string | null,
  state: EngineState,
  file: string,
  line: number
): string {
  const asset = resolveAsset(state.assets, assetName);
  let widthStyle = 'max-width: 100%;';
  if (optArg) {
    const wMatch = /width\s*=\s*([0-9.]+)\s*\\(?:textwidth|linewidth|columnwidth)/.exec(optArg);
    if (wMatch) {
      const pct = Math.min(100, Math.max(10, parseFloat(wMatch[1]) * 100));
      widthStyle = `width: ${pct}%; max-width: 100%;`;
    } else {
      const pxMatch = /width\s*=\s*([0-9.]+(?:px|cm|mm|pt|in|em|%))/.exec(optArg);
      if (pxMatch) {
        widthStyle = `width: ${pxMatch[1]}; max-width: 100%;`;
      }
    }
  }

  if (!asset) {
    state.diagnostics.push({
      id: `diag_${state.diagnostics.length}`,
      severity: 'warning',
      message: `Image asset not found: "${assetName}"`,
      file,
      line,
    });
    return `<div class="tex-missing-asset">Missing asset: <code>${escapeHtml(assetName)}</code></div>`;
  }

  if (asset.mimeType === 'application/pdf') {
    return `<div class="tex-pdf-embed"><div class="tex-pdf-badge">Embedded PDF: ${escapeHtml(asset.path)}</div></div>`;
  }

  return `<img class="tex-figure-img" src="${asset.dataUrl}" alt="${escapeHtml(asset.path)}" style="${widthStyle}" />`;
}

function renderTitleBlockHtml(state: EngineState): string {
  const titleHtml = renderInlineLatex(state.title || 'Untitled Document', state, 'main.tex', 1);
  const authorHtml = state.author ? renderInlineLatex(state.author, state, 'main.tex', 1) : '';
  const dateHtml = state.date ? renderInlineLatex(state.date, state, 'main.tex', 1) : '';
  return `
    <header class="tex-title-block">
      <h1 class="tex-doc-title">${titleHtml}</h1>
      ${authorHtml ? `<div class="tex-doc-author">${authorHtml}</div>` : ''}
      ${dateHtml ? `<div class="tex-doc-date">${dateHtml}</div>` : ''}
    </header>
  `;
}

function renderTabularHtml(
  body: string,
  state: EngineState,
  file: string,
  line: number
): string {
  let inner = body.trim();
  let colSpec = '';
  if (inner.startsWith('{')) {
    const spec = readBraced(inner, 0);
    if (spec) {
      colSpec = spec[0];
      inner = inner.slice(spec[1]).trim();
    }
  }

  const alignments: ('left' | 'center' | 'right')[] = [];
  for (const ch of colSpec) {
    if (ch === 'l') alignments.push('left');
    else if (ch === 'c') alignments.push('center');
    else if (ch === 'r') alignments.push('right');
    else if (ch === 'p') alignments.push('left');
  }

  // Split rows on \\ outside braces
  const rawRows = inner.split(/\\\\(?:\[[^\]]*\])?/);
  const rowsHtml: string[] = [];
  let seenTopRule = false;
  let seenMidRule = false;

  for (let rIdx = 0; rIdx < rawRows.length; rIdx++) {
    let row = rawRows[rIdx].trim();
    if (!row) continue;

    const hasTop = /\\(toprule|hline)/.test(row);
    const hasMid = /\\midrule/.test(row);
    const hasBottom = /\\bottomrule/.test(row);
    if (hasTop) seenTopRule = true;
    if (hasMid) seenMidRule = true;

    row = row
      .replace(/\\(toprule|midrule|bottomrule|hline|cline\{[^}]*\})/g, '')
      .trim();
    if (!row) continue;

    const cells = splitTableCells(row);
    const isHeader = seenTopRule && !seenMidRule && rowsHtml.length === 0;
    const tag = isHeader ? 'th' : 'td';
    const cellsHtml = cells
      .map((cell, cIdx) => {
        const align = alignments[cIdx] ?? 'left';
        return `<${tag} style="text-align:${align}">${renderInlineLatex(
          cell.trim(),
          state,
          file,
          line
        )}</${tag}>`;
      })
      .join('');
    rowsHtml.push(
      `<tr class="${hasBottom ? 'tex-tr-bottom' : ''} ${isHeader ? 'tex-tr-head' : ''}">${cellsHtml}</tr>`
    );
  }

  return `<div class="tex-table-scroll"><table class="tex-tabular">${rowsHtml.join('')}</table></div>`;
}

function splitTableCells(row: string): string[] {
  const cells: string[] = [];
  let cur = '';
  let braceDepth = 0;
  let inMath = false;
  for (let i = 0; i < row.length; i++) {
    const ch = row[i];
    if (ch === '$' && row[i - 1] !== '\\') inMath = !inMath;
    if (ch === '{' && row[i - 1] !== '\\') braceDepth++;
    if (ch === '}' && row[i - 1] !== '\\') braceDepth = Math.max(0, braceDepth - 1);
    if (ch === '&' && row[i - 1] !== '\\' && braceDepth === 0 && !inMath) {
      cells.push(cur);
      cur = '';
      continue;
    }
    cur += ch;
  }
  cells.push(cur);
  return cells;
}

function renderListHtml(
  env: 'itemize' | 'enumerate' | 'description',
  body: string,
  state: EngineState,
  file: string,
  line: number
): string {
  const items = body.split(/\\item\b/).slice(1);
  if (items.length === 0) {
    return `<p class="tex-p">${renderInlineLatex(body, state, file, line)}</p>`;
  }
  const tag = env === 'enumerate' ? 'ol' : 'ul';
  const itemsHtml = items
    .map((itemRaw) => {
      let item = itemRaw.trim();
      let labelPrefix = '';
      if (item.startsWith('[')) {
        const opt = readBracketed(item, 0);
        if (opt) {
          labelPrefix = `<strong>${renderInlineLatex(opt[0], state, file, line)}</strong> `;
          item = item.slice(opt[1]).trim();
        }
      }
      return `<li>${labelPrefix}${renderInlineLatex(item, state, file, line)}</li>`;
    })
    .join('');
  return `<${tag} class="tex-list tex-list-${env}">${itemsHtml}</${tag}>`;
}

function renderBibliographyBlock(state: EngineState, file: string, line: number): CompileBlock | null {
  if (state.citationOrder.length === 0 && state.bibMap.size === 0) return null;
  const keys =
    state.citationOrder.length > 0
      ? state.citationOrder
      : Array.from(state.bibMap.keys());

  const rows = keys
    .map((k, idx) => {
      const entry = state.bibMap.get(k);
      if (!entry) return '';
      const num = state.citationMap.get(k) ?? idx + 1;
      return `<li id="ref-${escapeHtml(k)}" class="tex-bib-item"><span class="tex-bib-num">[${num}]</span><span>${formatBibReferenceHtml(entry)}</span></li>`;
    })
    .filter(Boolean)
    .join('');

  if (!rows) return null;
  state.renderedBibliography = true;
  return {
    id: `blk_bib_${line}`,
    sourceFile: file,
    sourceLine: line,
    html: `<section class="tex-bibliography"><h2 class="tex-h2">References</h2><ol class="tex-bib-list">${rows}</ol></section>`,
  };
}

export function compileLatexProject(
  files: ProjectFile[],
  assets: ProjectAsset[],
  academicMode: boolean,
  entryFilePath = 'main.tex'
): CompileResult {
  const startTime = performance.now();
  const diagnostics: Diagnostic[] = [];

  const mainFile =
    files.find((f) => f.path === entryFilePath) ||
    files.find((f) => f.path === 'main.tex') ||
    files.find((f) => f.kind === 'tex') ||
    files[0];

  if (!mainFile) {
    return {
      blocks: [],
      diagnostics: [{ id: 'd0', severity: 'error', message: 'No .tex file found in project.', file: 'main.tex', line: 1 }],
      outline: [],
      compileTimeMs: 0,
      citedKeys: [],
    };
  }

  // Parse .bib files
  const bibEntries = academicMode ? parseAllBibFiles(files) : [];
  const bibMap = new Map<string, BibEntry>();
  for (const e of bibEntries) {
    bibMap.set(e.key, e);
  }

  // Check brace balance across main .tex for helpful diagnostics
  checkBraceBalance(mainFile, diagnostics);

  const expandedLines = expandInputs(mainFile, files, diagnostics, new Set());
  const fullJoined = expandedLines.map((l) => l.text).join('\n');

  const isBeamer = /\\documentclass(?:\[[^\]]*\])?\{beamer\}/.test(fullJoined);
  const title = extractCommandArg(fullJoined, 'title') ?? '';
  const author = extractCommandArg(fullJoined, 'author') ?? '';
  const date = extractCommandArg(fullJoined, 'date') ?? '';
  const macros = extractMacros(fullJoined);

  const state: EngineState = {
    files,
    assets,
    bibMap,
    academicMode,
    macros,
    diagnostics,
    outline: [],
    labels: new Map(),
    citationOrder: [],
    citationMap: new Map(),
    secNum: 0,
    subsecNum: 0,
    subsubsecNum: 0,
    eqNum: 0,
    figNum: 0,
    tabNum: 0,
    thmNum: 0,
    isBeamer,
    title,
    author,
    date,
    hasToc: false,
    renderedBibliography: false,
  };

  // Locate \begin{document} ... \end{document}
  let bodyStartIdx = expandedLines.findIndex((l) => /\\begin\{document\}/.test(l.text));
  let bodyEndIdx = expandedLines.findIndex((l) => /\\end\{document\}/.test(l.text));

  if (bodyStartIdx === -1) {
    diagnostics.push({
      id: `diag_${diagnostics.length}`,
      severity: 'info',
      message: 'No \\begin{document} found; rendering entire file body.',
      file: mainFile.path,
      line: 1,
    });
    bodyStartIdx = 0;
  } else {
    bodyStartIdx += 1;
  }

  if (bodyEndIdx === -1 || bodyEndIdx < bodyStartIdx) {
    bodyEndIdx = expandedLines.length;
  }

  const bodyLines = expandedLines.slice(bodyStartIdx, bodyEndIdx);
  const blocks: CompileBlock[] = [];
  let tocInsertIndex = -1;

  let i = 0;
  let paragraphBuf: { lines: string[]; file: string; line: number } | null = null;

  const flushParagraph = () => {
    if (!paragraphBuf) return;
    const joined = paragraphBuf.lines.join(' ').trim();
    const firstFile = paragraphBuf.file;
    const firstLine = paragraphBuf.line;
    paragraphBuf = null;
    if (!joined) return;
    const html = renderInlineLatex(joined, state, firstFile, firstLine);
    if (html.trim()) {
      blocks.push({
        id: `blk_${blocks.length}`,
        sourceFile: firstFile,
        sourceLine: firstLine,
        html: `<p class="tex-p">${html}</p>`,
      });
    }
  };

  while (i < bodyLines.length) {
    const cur = bodyLines[i];
    const trimmed = cur.text.trim();

    if (!trimmed) {
      flushParagraph();
      i++;
      continue;
    }

    // \maketitle
    if (/^\\maketitle\b/.test(trimmed)) {
      flushParagraph();
      blocks.push({
        id: `blk_${blocks.length}`,
        sourceFile: cur.file,
        sourceLine: cur.line,
        html: renderTitleBlockHtml(state),
      });
      i++;
      continue;
    }

    // \tableofcontents
    if (/^\\tableofcontents\b/.test(trimmed)) {
      flushParagraph();
      state.hasToc = true;
      tocInsertIndex = blocks.length;
      blocks.push({
        id: `blk_toc`,
        sourceFile: cur.file,
        sourceLine: cur.line,
        html: '',
      });
      i++;
      continue;
    }

    // \newpage / \clearpage / \pagebreak
    if (/^\\(newpage|clearpage|pagebreak)\b/.test(trimmed)) {
      flushParagraph();
      blocks.push({
        id: `blk_${blocks.length}`,
        sourceFile: cur.file,
        sourceLine: cur.line,
        html: '',
        isPageBreak: true,
      });
      i++;
      continue;
    }

    // \bibliography{...}
    if (/^\\bibliography\{/.test(trimmed)) {
      flushParagraph();
      if (academicMode) {
        const bibBlk = renderBibliographyBlock(state, cur.file, cur.line);
        if (bibBlk) blocks.push(bibBlk);
      }
      i++;
      continue;
    }

    // Headings: \section, \subsection, \subsubsection
    const secMatch = /^\\(section|subsection|subsubsection)(\*?)\s*(?:\[[^\]]*\])?\s*\{(.+)\}\s*$/.exec(trimmed);
    if (secMatch) {
      flushParagraph();
      const kind = secMatch[1];
      const starred = secMatch[2] === '*';
      const rawTitle = secMatch[3];
      let numStr = '';
      let level: 1 | 2 | 3 = 1;
      if (kind === 'section') {
        level = 1;
        if (!starred) {
          state.secNum++;
          state.subsecNum = 0;
          state.subsubsecNum = 0;
          numStr = `${state.secNum}. `;
        }
      } else if (kind === 'subsection') {
        level = 2;
        if (!starred) {
          state.subsecNum++;
          state.subsubsecNum = 0;
          numStr = `${state.secNum}.${state.subsecNum} `;
        }
      } else {
        level = 3;
        if (!starred) {
          state.subsubsecNum++;
          numStr = `${state.secNum}.${state.subsecNum}.${state.subsubsecNum} `;
        }
      }

      // Check if next line has \label{...}
      const nextLine = bodyLines[i + 1]?.text.trim() ?? '';
      const lblMatch = /^\\label\{([^}]+)\}/.exec(nextLine);
      if (lblMatch && numStr) {
        state.labels.set(lblMatch[1].trim(), numStr.trim().replace(/\.$/, ''));
      }

      const plainTitle = rawTitle.replace(/\\[a-zA-Z]+\{([^}]*)\}/g, '$1').replace(/[$\\{}]/g, '');
      state.outline.push({
        id: `out_${state.outline.length}`,
        level,
        title: `${numStr}${plainTitle}`,
        file: cur.file,
        line: cur.line,
      });

      const tag = level === 1 ? 'h2' : level === 2 ? 'h3' : 'h4';
      const cls = level === 1 ? 'tex-h2' : level === 2 ? 'tex-h3' : 'tex-h4';
      blocks.push({
        id: `blk_${blocks.length}`,
        sourceFile: cur.file,
        sourceLine: cur.line,
        html: `<${tag} class="${cls}"><span class="tex-sec-num">${escapeHtml(numStr)}</span>${renderInlineLatex(rawTitle, state, cur.file, cur.line)}</${tag}>`,
      });
      i++;
      continue;
    }

    // Standalone \label{...} outside environments
    if (/^\\label\{[^}]+\}\s*$/.test(trimmed)) {
      i++;
      continue;
    }

    // Display math \[ ... \]
    if (trimmed.startsWith('\\[')) {
      flushParagraph();
      const mathLines: string[] = [];
      let foundEnd = false;
      const startLine = cur.line;
      const startFile = cur.file;
      let firstRest = trimmed.slice(2);
      if (firstRest.includes('\\]')) {
        const endPos = firstRest.indexOf('\\]');
        mathLines.push(firstRest.slice(0, endPos));
        foundEnd = true;
      } else {
        mathLines.push(firstRest);
        i++;
        while (i < bodyLines.length) {
          const lt = bodyLines[i].text;
          const endPos = lt.indexOf('\\]');
          if (endPos !== -1) {
            mathLines.push(lt.slice(0, endPos));
            foundEnd = true;
            break;
          }
          mathLines.push(lt);
          i++;
        }
      }
      if (!foundEnd) {
        diagnostics.push({
          id: `diag_${diagnostics.length}`,
          severity: 'error',
          message: 'Unclosed display math "\\["',
          file: startFile,
          line: startLine,
        });
      }
      blocks.push({
        id: `blk_${blocks.length}`,
        sourceFile: startFile,
        sourceLine: startLine,
        html: `<div class="tex-math-display">${renderKatex(mathLines.join('\n'), true, state, startFile, startLine)}</div>`,
      });
      i++;
      continue;
    }

    // Display math $$ ... $$
    if (trimmed.startsWith('$$')) {
      flushParagraph();
      const startLine = cur.line;
      const startFile = cur.file;
      const rest = trimmed.slice(2);
      const mathLines: string[] = [];
      let foundEnd = false;
      if (rest.includes('$$')) {
        mathLines.push(rest.slice(0, rest.indexOf('$$')));
        foundEnd = true;
      } else {
        mathLines.push(rest);
        i++;
        while (i < bodyLines.length) {
          const lt = bodyLines[i].text;
          if (lt.includes('$$')) {
            mathLines.push(lt.slice(0, lt.indexOf('$$')));
            foundEnd = true;
            break;
          }
          mathLines.push(lt);
          i++;
        }
      }
      if (!foundEnd) {
        diagnostics.push({
          id: `diag_${diagnostics.length}`,
          severity: 'error',
          message: 'Unclosed display math "$$"',
          file: startFile,
          line: startLine,
        });
      }
      blocks.push({
        id: `blk_${blocks.length}`,
        sourceFile: startFile,
        sourceLine: startLine,
        html: `<div class="tex-math-display">${renderKatex(mathLines.join('\n'), true, state, startFile, startLine)}</div>`,
      });
      i++;
      continue;
    }

    // Environments: \begin{env} ... \end{env}
    const envBegin = /^\\begin\{([a-zA-Z*]+)\}(.*)$/.exec(trimmed);
    if (envBegin) {
      flushParagraph();
      const envName = envBegin[1];
      const trailingAfterBegin = envBegin[2];
      const startLine = cur.line;
      const startFile = cur.file;

      // Collect lines until matching \end{envName}
      let depth = 1;
      const envBodyLines: string[] = [];
      if (trailingAfterBegin.trim()) {
        // Check if \end{env} is on same line
        const sameLineEnd = trailingAfterBegin.indexOf(`\\end{${envName}}`);
        if (sameLineEnd !== -1) {
          envBodyLines.push(trailingAfterBegin.slice(0, sameLineEnd));
          depth = 0;
        } else {
          envBodyLines.push(trailingAfterBegin);
        }
      }

      while (depth > 0 && i + 1 < bodyLines.length) {
        i++;
        const lt = bodyLines[i].text;
        const beginRe = new RegExp(`\\\\begin\\{${escapeRegExp(envName)}\\}`, 'g');
        const endRe = new RegExp(`\\\\end\\{${escapeRegExp(envName)}\\}`, 'g');
        const begins = lt.match(beginRe)?.length ?? 0;
        const ends = lt.match(endRe)?.length ?? 0;
        depth += begins - ends;
        if (depth <= 0) {
          const idx = lt.indexOf(`\\end{${envName}}`);
          if (idx > 0) envBodyLines.push(lt.slice(0, idx));
          break;
        }
        envBodyLines.push(lt);
      }

      if (depth > 0) {
        diagnostics.push({
          id: `diag_${diagnostics.length}`,
          severity: 'error',
          message: `Unclosed environment \\begin{${envName}}`,
          file: startFile,
          line: startLine,
        });
      }

      const envBody = envBodyLines.join('\n');
      const renderedEnv = renderEnvironment(envName, envBody, state, startFile, startLine);
      if (renderedEnv) {
        blocks.push(renderedEnv);
      }
      i++;
      continue;
    }

    // Default: accumulate paragraph text
    if (!paragraphBuf) {
      paragraphBuf = { lines: [trimmed], file: cur.file, line: cur.line };
    } else {
      paragraphBuf.lines.push(trimmed);
    }
    i++;
  }

  flushParagraph();

  // Populate Table of Contents if \tableofcontents was present
  if (state.hasToc && tocInsertIndex >= 0) {
    const tocItems = state.outline
      .map(
        (item) =>
          `<div class="tex-toc-row tex-toc-lvl-${item.level}">${escapeHtml(item.title)}</div>`
      )
      .join('');
    blocks[tocInsertIndex].html = `<nav class="tex-toc"><div class="tex-toc-title">Contents</div>${tocItems}</nav>`;
  }

  // Auto-append bibliography at end if academicMode and citations exist and \bibliography wasn't placed
  if (academicMode && !state.renderedBibliography && state.citationOrder.length > 0) {
    const bibBlk = renderBibliographyBlock(state, mainFile.path, bodyLines.length);
    if (bibBlk) blocks.push(bibBlk);
  }

  // Second pass: resolve @@REF[key]::isEq@@ tokens
  for (const blk of blocks) {
    if (blk.html.includes('@@REF[')) {
      blk.html = blk.html.replace(/@@REF\[([^\]]+)\]::(0|1)@@/g, (_m, key: string, isEq: string) => {
        const val = state.labels.get(key);
        if (!val) {
          state.diagnostics.push({
            id: `diag_${state.diagnostics.length}`,
            severity: 'warning',
            message: `Unresolved reference label "${key}"`,
            file: blk.sourceFile,
            line: blk.sourceLine,
          });
          return '<span class="tex-ref-missing">??</span>';
        }
        return isEq === '1'
          ? `<span class="tex-ref">(${escapeHtml(val)})</span>`
          : `<span class="tex-ref">${escapeHtml(val)}</span>`;
      });
    }
  }

  const compileTimeMs = Math.round(performance.now() - startTime);
  return {
    blocks,
    diagnostics,
    outline: state.outline,
    compileTimeMs,
    documentTitle: state.title || mainFile.path,
    isBeamer,
    citedKeys: state.citationOrder,
  };
}

function renderEnvironment(
  envName: string,
  body: string,
  state: EngineState,
  file: string,
  line: number
): CompileBlock | null {
  // Abstract
  if (envName === 'abstract') {
    return {
      id: `blk_${Math.random()}`,
      sourceFile: file,
      sourceLine: line,
      html: `<section class="tex-abstract"><div class="tex-abstract-title">Abstract</div><p class="tex-p">${renderInlineLatex(body.trim(), state, file, line)}</p></section>`,
    };
  }

  // Beamer frame
  if (envName === 'frame') {
    let inner = body.trim();
    let frameTitle = '';
    if (inner.startsWith('{')) {
      const t = readBraced(inner, 0);
      if (t) {
        frameTitle = t[0];
        inner = inner.slice(t[1]).trim();
      }
    }
    const titleArg = extractCommandArg(inner, 'frametitle');
    if (titleArg) {
      frameTitle = titleArg;
      inner = inner.replace(/\\frametitle\{[^}]*\}/, '').trim();
    }
    const innerResult = compileFragment(inner, state, file, line);
    return {
      id: `blk_frame_${line}`,
      sourceFile: file,
      sourceLine: line,
      isSlide: true,
      html: `<div class="tex-slide">${frameTitle ? `<div class="tex-slide-header">${renderInlineLatex(frameTitle, state, file, line)}</div>` : ''}<div class="tex-slide-body">${innerResult}</div></div>`,
    };
  }

  // Math environments
  if (['equation', 'equation*', 'align', 'align*', 'gather', 'gather*'].includes(envName)) {
    const isStarred = envName.endsWith('*');
    const lblMatch = /\\label\{([^}]+)\}/.exec(body);
    const cleanedMath = body.replace(/\\label\{[^}]+\}/g, '').trim();
    const isAligned = envName.startsWith('align') || envName.startsWith('gather');
    const katexInput = isAligned
      ? `\\begin{${envName.startsWith('align') ? 'aligned' : 'gathered'}}\n${cleanedMath}\n\\end{${envName.startsWith('align') ? 'aligned' : 'gathered'}}`
      : cleanedMath;

    let eqNumberHtml = '';
    if (!isStarred) {
      state.eqNum++;
      if (lblMatch) {
        state.labels.set(lblMatch[1].trim(), String(state.eqNum));
      }
      eqNumberHtml = `<span class="tex-eq-num">(${state.eqNum})</span>`;
    }

    return {
      id: `blk_eq_${line}`,
      sourceFile: file,
      sourceLine: line,
      html: `<div class="tex-eq-row"><div class="tex-eq-math">${renderKatex(katexInput, true, state, file, line)}</div>${eqNumberHtml}</div>`,
    };
  }

  // Lists
  if (envName === 'itemize' || envName === 'enumerate' || envName === 'description') {
    return {
      id: `blk_list_${line}`,
      sourceFile: file,
      sourceLine: line,
      html: renderListHtml(envName, body, state, file, line),
    };
  }

  // Verbatim / lstlisting
  if (envName === 'verbatim' || envName === 'lstlisting') {
    return {
      id: `blk_verb_${line}`,
      sourceFile: file,
      sourceLine: line,
      html: `<pre class="tex-verbatim"><code>${escapeHtml(body.replace(/^\n+|\n+$/g, ''))}</code></pre>`,
    };
  }

  // Quote
  if (envName === 'quote' || envName === 'quotation') {
    return {
      id: `blk_quote_${line}`,
      sourceFile: file,
      sourceLine: line,
      html: `<blockquote class="tex-quote">${renderInlineLatex(body.trim(), state, file, line)}</blockquote>`,
    };
  }

  // Theorem-like environments
  if (['theorem', 'lemma', 'definition', 'proposition', 'corollary', 'remark', 'proof'].includes(envName)) {
    let titleOpt = '';
    let inner = body.trim();
    if (inner.startsWith('[')) {
      const opt = readBracketed(inner, 0);
      if (opt) {
        titleOpt = ` (${renderInlineLatex(opt[0], state, file, line)})`;
        inner = inner.slice(opt[1]).trim();
      }
    }
    const labelName = envName.charAt(0).toUpperCase() + envName.slice(1);
    let header = '';
    if (envName === 'proof') {
      header = `<span class="tex-proof-head">Proof${titleOpt}.</span> `;
    } else {
      state.thmNum++;
      header = `<strong class="tex-thm-head">${labelName} ${state.thmNum}${titleOpt}.</strong> `;
    }
    const qed = envName === 'proof' ? '<span class="tex-qed">□</span>' : '';
    return {
      id: `blk_thm_${line}`,
      sourceFile: file,
      sourceLine: line,
      html: `<div class="tex-theorem tex-env-${envName}">${header}${renderInlineLatex(inner, state, file, line)}${qed}</div>`,
    };
  }

  // Figure
  if (envName === 'figure' || envName === 'figure*') {
    state.figNum++;
    const lblMatch = /\\label\{([^}]+)\}/.exec(body);
    if (lblMatch) {
      state.labels.set(lblMatch[1].trim(), String(state.figNum));
    }
    const caption = extractCommandArg(body, 'caption');
    const cleanBody = body
      .replace(/\\caption\{[\s\S]*?\}/, '')
      .replace(/\\label\{[^}]*\}/, '')
      .replace(/\\centering\b/, '')
      .trim();

    return {
      id: `blk_fig_${line}`,
      sourceFile: file,
      sourceLine: line,
      html: `<figure class="tex-figure"><div class="tex-figure-media">${renderInlineLatex(cleanBody, state, file, line)}</div>${
        caption
          ? `<figcaption class="tex-figcaption"><strong>Figure ${state.figNum}:</strong> ${renderInlineLatex(
              caption,
              state,
              file,
              line
            )}</figcaption>`
          : ''
      }</figure>`,
    };
  }

  // Table
  if (envName === 'table' || envName === 'table*') {
    state.tabNum++;
    const lblMatch = /\\label\{([^}]+)\}/.exec(body);
    if (lblMatch) {
      state.labels.set(lblMatch[1].trim(), String(state.tabNum));
    }
    const caption = extractCommandArg(body, 'caption');
    const tabularMatch = /\\begin\{tabular\}([\s\S]*?)\\end\{tabular\}/.exec(body);
    const tabularHtml = tabularMatch
      ? renderTabularHtml(tabularMatch[1], state, file, line)
      : renderInlineLatex(body, state, file, line);

    return {
      id: `blk_tab_${line}`,
      sourceFile: file,
      sourceLine: line,
      html: `<div class="tex-table-wrapper">${
        caption
          ? `<div class="tex-table-caption"><strong>Table ${state.tabNum}:</strong> ${renderInlineLatex(
              caption,
              state,
              file,
              line
            )}</div>`
          : ''
      }${tabularHtml}</div>`,
    };
  }

  if (envName === 'tabular') {
    return {
      id: `blk_tabular_${line}`,
      sourceFile: file,
      sourceLine: line,
      html: renderTabularHtml(body, state, file, line),
    };
  }

  if (envName === 'center') {
    return {
      id: `blk_center_${line}`,
      sourceFile: file,
      sourceLine: line,
      html: `<div class="tex-center">${renderInlineLatex(body.trim(), state, file, line)}</div>`,
    };
  }

  // Fallback for unknown environments
  return {
    id: `blk_env_${line}`,
    sourceFile: file,
    sourceLine: line,
    html: `<div class="tex-env-generic">${renderInlineLatex(body.trim(), state, file, line)}</div>`,
  };
}

function compileFragment(
  fragment: string,
  state: EngineState,
  file: string,
  baseLine: number
): string {
  const lines = fragment.split(/\r?\n/);
  const parts: string[] = [];
  let i = 0;
  let buf: string[] = [];

  const flush = () => {
    const joined = buf.join(' ').trim();
    buf = [];
    if (joined) {
      parts.push(`<p class="tex-p">${renderInlineLatex(joined, state, file, baseLine + i)}</p>`);
    }
  };

  while (i < lines.length) {
    const t = lines[i].trim();
    if (!t) {
      flush();
      i++;
      continue;
    }
    const envM = /^\\begin\{([a-zA-Z*]+)\}(.*)$/.exec(t);
    if (envM) {
      flush();
      const envName = envM[1];
      const innerLines: string[] = [];
      let depth = 1;
      if (envM[2].includes(`\\end{${envName}}`)) {
        innerLines.push(envM[2].slice(0, envM[2].indexOf(`\\end{${envName}}`)));
        depth = 0;
      } else if (envM[2].trim()) {
        innerLines.push(envM[2]);
      }
      while (depth > 0 && i + 1 < lines.length) {
        i++;
        const lt = lines[i];
        if (lt.includes(`\\begin{${envName}}`)) depth++;
        if (lt.includes(`\\end{${envName}}`)) {
          depth--;
          if (depth <= 0) {
            innerLines.push(lt.slice(0, lt.indexOf(`\\end{${envName}}`)));
            break;
          }
        }
        innerLines.push(lt);
      }
      const blk = renderEnvironment(envName, innerLines.join('\n'), state, file, baseLine + i);
      if (blk) parts.push(blk.html);
      i++;
      continue;
    }
    buf.push(t);
    i++;
  }
  flush();
  return parts.join('');
}

function checkBraceBalance(file: ProjectFile, diagnostics: Diagnostic[]): void {
  const lines = file.content.split(/\r?\n/);
  let depth = 0;
  let lastOpenLine = 1;
  for (let i = 0; i < lines.length; i++) {
    const line = stripLatexComments(lines[i]);
    for (let c = 0; c < line.length; c++) {
      if (line[c] === '\\') {
        c++;
        continue;
      }
      if (line[c] === '{') {
        if (depth === 0) lastOpenLine = i + 1;
        depth++;
      } else if (line[c] === '}') {
        depth--;
        if (depth < 0) {
          diagnostics.push({
            id: `diag_${diagnostics.length}`,
            severity: 'warning',
            message: 'Extra closing brace "}"',
            file: file.path,
            line: i + 1,
          });
          depth = 0;
        }
      }
    }
  }
  if (depth > 0) {
    diagnostics.push({
      id: `diag_${diagnostics.length}`,
      severity: 'warning',
      message: `${depth} unclosed opening brace(s) "{"`,
      file: file.path,
      line: lastOpenLine,
    });
  }
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function countWordsAndChars(text: string): { words: number; chars: number } {
  const clean = text
    .replace(/%.*$/gm, '')
    .replace(/\\[a-zA-Z]+\*?/g, ' ')
    .replace(/[{}$[\]]/g, ' ')
    .trim();
  const words = clean ? clean.split(/\s+/).filter(Boolean).length : 0;
  return { words, chars: text.length };
}
