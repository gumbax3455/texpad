import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Contrast,
  Download,
  FileDown,
  Maximize2,
  PanelRightClose,
  RefreshCw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { CompileBlock, CompileResult } from '../types';

interface PreviewPaneProps {
  compileResult: CompileResult;
  autoCompile: boolean;
  isCompiling: boolean;
  slowCompileNotice: boolean;
  previewDarkInvert: boolean;
  academicMode: boolean;
  onCompileNow: () => void;
  onToggleAutoCompile: () => void;
  onDismissSlowNotice: () => void;
  onToggleDarkInvert: () => void;
  onExportPdf: () => void;
  onExportZip: () => void;
  onDownloadTex: () => void;
  onJumpToSource: (file: string, line: number) => void;
  onCollapse: () => void;
}

const PAGE_WIDTH_PX = 794; // A4 @ 96dpi proportion
const PAGE_HEIGHT_PX = 1123;
const PAGE_PAD_TOP_PX = 68;
const PAGE_PAD_BOTTOM_PX = 64;
const PAGE_FOOTER_RESERVE_PX = 36;
const PAGE_BODY_MAX_HEIGHT_PX =
  PAGE_HEIGHT_PX - PAGE_PAD_TOP_PX - PAGE_PAD_BOTTOM_PX - PAGE_FOOTER_RESERVE_PX - 16; // ~939px safe printable body height

export const PreviewPane: React.FC<PreviewPaneProps> = ({
  compileResult,
  autoCompile,
  isCompiling,
  slowCompileNotice,
  previewDarkInvert,
  academicMode,
  onCompileNow,
  onToggleAutoCompile,
  onDismissSlowNotice,
  onToggleDarkInvert,
  onExportPdf,
  onExportZip,
  onDownloadTex,
  onJumpToSource,
  onCollapse,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const measureHostRef = useRef<HTMLDivElement | null>(null);

  const [pages, setPages] = useState<CompileBlock[][]>(() =>
    compileResult.blocks.length > 0 ? [compileResult.blocks] : [[]]
  );
  const [currentPage, setCurrentPage] = useState(1);
  const [zoomMode, setZoomMode] = useState<'fit' | 'manual'>('fit');
  const [zoomScale, setZoomScale] = useState(0.85);
  const [fitScale, setFitScale] = useState(0.82);

  // Compute Zoom-to-Fit scale dynamically when preview pane resizes
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;

    const updateFit = () => {
      const avail = el.clientWidth - 48;
      if (avail > 100) {
        const next = Math.min(1.15, Math.max(0.42, avail / PAGE_WIDTH_PX));
        setFitScale(Number(next.toFixed(2)));
      }
    };
    updateFit();

    const ro = new ResizeObserver(updateFit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const effectiveScale = zoomMode === 'fit' ? fitScale : zoomScale;

  // Paginate blocks by measuring actual rendered heights in an offscreen measurement host
  const computePages = useCallback(() => {
    const blocks = compileResult.blocks;
    if (blocks.length === 0) {
      setPages([[]]);
      return;
    }

    if (compileResult.isBeamer) {
      // Each \begin{frame} becomes its own slide page
      const slidePages: CompileBlock[][] = [];
      let current: CompileBlock[] = [];
      for (const blk of blocks) {
        if (blk.isSlide) {
          if (current.length > 0) slidePages.push(current);
          slidePages.push([blk]);
          current = [];
        } else {
          current.push(blk);
        }
      }
      if (current.length > 0) slidePages.push(current);
      setPages(slidePages.length > 0 ? slidePages : [[]]);
      return;
    }

    const host = measureHostRef.current;
    if (!host) {
      setPages([blocks]);
      return;
    }

    const children = Array.from(host.children) as HTMLElement[];
    const resultPages: CompileBlock[][] = [];
    let currentPageBlocks: CompileBlock[] = [];
    let usedHeight = 0;

    for (let i = 0; i < blocks.length; i++) {
      const blk = blocks[i];
      if (blk.isPageBreak) {
        if (currentPageBlocks.length > 0) {
          resultPages.push(currentPageBlocks);
          currentPageBlocks = [];
          usedHeight = 0;
        }
        continue;
      }

      const childEl = children[i];
      let h = 36;
      if (childEl) {
        const style = window.getComputedStyle(childEl);
        const mt = parseFloat(style.marginTop) || 0;
        const mb = parseFloat(style.marginBottom) || 0;
        h = childEl.getBoundingClientRect().height + mt + mb;
      }

      if (currentPageBlocks.length > 0 && usedHeight + h > PAGE_BODY_MAX_HEIGHT_PX) {
        resultPages.push(currentPageBlocks);
        currentPageBlocks = [blk];
        usedHeight = h;
      } else {
        currentPageBlocks.push(blk);
        usedHeight += h;
      }
    }

    if (currentPageBlocks.length > 0) {
      resultPages.push(currentPageBlocks);
    }

    setPages(resultPages.length > 0 ? resultPages : [[]]);
  }, [compileResult]);

  useLayoutEffect(() => {
    computePages();
    const raf = requestAnimationFrame(computePages);

    const host = measureHostRef.current;
    let ro: ResizeObserver | null = null;
    if (host) {
      ro = new ResizeObserver(() => {
        computePages();
      });
      ro.observe(host);
    }

    let cancelled = false;
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (!cancelled) computePages();
      });
    }

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      ro?.disconnect();
    };
  }, [computePages]);

  // Keep currentPage within valid bounds
  useEffect(() => {
    setCurrentPage((prev) => Math.min(Math.max(1, prev), Math.max(1, pages.length)));
  }, [pages.length]);

  // Update active page indicator as the user scrolls vertically
  const handleScroll = useCallback(() => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const pageEls = Array.from(container.querySelectorAll<HTMLElement>('.preview-page-slot'));
    if (pageEls.length === 0) return;

    const viewMid = container.scrollTop + container.clientHeight * 0.35;
    let bestIdx = 1;
    let bestDist = Infinity;

    for (let i = 0; i < pageEls.length; i++) {
      const el = pageEls[i];
      const top = el.offsetTop;
      const bottom = top + el.offsetHeight;
      if (viewMid >= top && viewMid <= bottom) {
        bestIdx = i + 1;
        break;
      }
      const dist = Math.min(Math.abs(viewMid - top), Math.abs(viewMid - bottom));
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i + 1;
      }
    }
    setCurrentPage(bestIdx);
  }, []);

  const scrollToPage = (targetPage: number) => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const clamped = Math.min(Math.max(1, targetPage), pages.length);
    const targetEl = container.querySelector<HTMLElement>(`[data-page-slot="${clamped}"]`);
    if (targetEl) {
      targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setCurrentPage(clamped);
    }
  };

  const handleBlockClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    // Handle citation anchor jump within preview
    const citeLink = target.closest<HTMLAnchorElement>('a.tex-cite');
    if (citeLink) {
      e.preventDefault();
      const href = citeLink.getAttribute('href');
      if (href && href.startsWith('#')) {
        const refEl = scrollContainerRef.current?.querySelector(href);
        refEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      return;
    }

    const blockEl = target.closest<HTMLElement>('.preview-block');
    if (blockEl) {
      const file = blockEl.dataset.sourceFile;
      const line = Number(blockEl.dataset.sourceLine);
      if (file && Number.isFinite(line) && line > 0) {
        onJumpToSource(file, line);
      }
    }
  };

  const totalPages = Math.max(1, pages.length);

  return (
    <section className="preview-pane" aria-label="Document live preview">
      {/* Top Preview Toolbar */}
      <div className="preview-toolbar">
        <div className="preview-tb-left">
          <button
            type="button"
            className="btn-compile"
            onClick={onCompileNow}
            title="Compile now (Ctrl/Cmd+Enter)"
          >
            <RefreshCw size={14} className={isCompiling ? 'spin' : ''} />
            <span>Compile</span>
          </button>

          <button
            type="button"
            className={`auto-pill ${autoCompile ? 'is-auto' : 'is-manual'}`}
            onClick={onToggleAutoCompile}
            title="Toggle Auto-Compile vs Manual Compile"
          >
            {autoCompile ? 'Auto' : 'Manual'}
          </button>
        </div>

        {/* Pagination Controls */}
        <div className="preview-tb-center">
          <button
            type="button"
            className="icon-btn-sm"
            disabled={currentPage <= 1}
            onClick={() => scrollToPage(currentPage - 1)}
            title="Previous page"
          >
            <ChevronLeft size={15} />
          </button>
          <div className="page-indicator">
            <span>Page</span>
            <select
              aria-label="Jump to page"
              className="page-jump-select"
              value={currentPage}
              onChange={(e) => scrollToPage(Number(e.target.value))}
            >
              {Array.from({ length: totalPages }, (_, idx) => (
                <option key={idx + 1} value={idx + 1}>
                  {idx + 1}
                </option>
              ))}
            </select>
            <span>of {totalPages}</span>
          </div>
          <button
            type="button"
            className="icon-btn-sm"
            disabled={currentPage >= totalPages}
            onClick={() => scrollToPage(currentPage + 1)}
            title="Next page"
          >
            <ChevronRight size={15} />
          </button>
        </div>

        {/* Zoom + Dark-Invert + Export PDF */}
        <div className="preview-tb-right">
          <div className="zoom-controls">
            <button
              type="button"
              className="icon-btn-sm"
              title="Zoom out"
              onClick={() => {
                setZoomMode('manual');
                setZoomScale((s) => Math.max(0.45, Number((s - 0.1).toFixed(2))));
              }}
            >
              <ZoomOut size={14} />
            </button>
            <select
              aria-label="Preview zoom"
              className="zoom-select"
              value={zoomMode === 'fit' ? 'fit' : String(Math.round(zoomScale * 100))}
              onChange={(e) => {
                const v = e.target.value;
                if (v === 'fit') {
                  setZoomMode('fit');
                } else {
                  setZoomMode('manual');
                  setZoomScale(Number(v) / 100);
                }
              }}
            >
              <option value="fit">Fit ({Math.round(fitScale * 100)}%)</option>
              <option value="75">75%</option>
              <option value="100">100%</option>
              <option value="125">125%</option>
              <option value="150">150%</option>
            </select>
            <button
              type="button"
              className="icon-btn-sm"
              title="Zoom in"
              onClick={() => {
                setZoomMode('manual');
                setZoomScale((s) => Math.min(1.6, Number((s + 0.1).toFixed(2))));
              }}
            >
              <ZoomIn size={14} />
            </button>
            <button
              type="button"
              className={`icon-btn-sm ${zoomMode === 'fit' ? 'active' : ''}`}
              title="Zoom to Fit Width"
              onClick={() => setZoomMode('fit')}
            >
              <Maximize2 size={13} />
            </button>
          </div>

          <button
            type="button"
            className={`icon-btn-sm ${previewDarkInvert ? 'active' : ''}`}
            title="Dark-Invert Paper Preview"
            onClick={onToggleDarkInvert}
          >
            <Contrast size={15} />
          </button>

          {academicMode ? (
            <button
              type="button"
              className="icon-btn-sm"
              title="Export Project as .zip"
              onClick={onExportZip}
            >
              <Download size={15} />
            </button>
          ) : (
            <button
              type="button"
              className="icon-btn-sm"
              title="Download main .tex"
              onClick={onDownloadTex}
            >
              <Download size={15} />
            </button>
          )}

          <button
            type="button"
            className="btn-export-pdf"
            onClick={onExportPdf}
            title="Print / Export PDF"
          >
            <FileDown size={14} />
            <span>Export PDF</span>
          </button>

          <button
            type="button"
            className="icon-btn-sm"
            title="Collapse preview pane"
            onClick={onCollapse}
          >
            <PanelRightClose size={15} />
          </button>
        </div>
      </div>

      {slowCompileNotice && (
        <div className="slow-compile-banner">
          <span>
            Render took {compileResult.compileTimeMs}ms (&gt;250ms). Switched to Manual compile for smoother typing.
          </span>
          <div className="slow-banner-actions">
            <button type="button" className="link-btn" onClick={onToggleAutoCompile}>
              Re-enable Auto
            </button>
            <button type="button" className="icon-btn-xs" onClick={onDismissSlowNotice}>
              ×
            </button>
          </div>
        </div>
      )}

      {/* Hidden offscreen measurement container matching exact paper column width */}
      <div
        ref={measureHostRef}
        className="preview-measure-host tex-paper-typography"
        aria-hidden="true"
        style={{ width: `${PAGE_WIDTH_PX - 136}px` }}
        onLoadCapture={computePages}
      >
        {compileResult.blocks.map((blk) => (
          <div
            key={blk.id}
            className="preview-block"
            dangerouslySetInnerHTML={{ __html: blk.html }}
          />
        ))}
      </div>

      {/* Continuous Vertical Multi-Page Scroll Viewport */}
      <div
        ref={scrollContainerRef}
        className="preview-scroll-viewport scroller"
        onScroll={handleScroll}
      >
        <div className="preview-pages-stack">
          {pages.map((pageBlocks, idx) => {
            const pageNum = idx + 1;
            const scaledW = Math.round(PAGE_WIDTH_PX * effectiveScale);
            const pageH = compileResult.isBeamer ? 580 : PAGE_HEIGHT_PX;
            const scaledH = Math.round(pageH * effectiveScale);

            return (
              <div
                key={`page-${pageNum}`}
                className="preview-page-slot"
                data-page-slot={pageNum}
                style={{
                  width: `${scaledW}px`,
                  height: `${scaledH}px`,
                }}
              >
                <article
                  className={`preview-page tex-paper-typography ${
                    previewDarkInvert ? 'dark-inverted' : ''
                  } ${compileResult.isBeamer ? 'is-slide-page' : ''}`}
                  style={{
                    width: `${PAGE_WIDTH_PX}px`,
                    height: `${pageH}px`,
                    transform: `scale(${effectiveScale})`,
                    transformOrigin: 'top left',
                  }}
                  onClick={handleBlockClick}
                >
                  <div className="preview-page-body">
                    {pageBlocks.length === 0 ? (
                      <div className="preview-empty-page">
                        Start writing LaTeX in the editor to see your live paginated document.
                      </div>
                    ) : (
                      pageBlocks.map((blk) => (
                        <div
                          key={blk.id}
                          className="preview-block"
                          data-source-file={blk.sourceFile}
                          data-source-line={blk.sourceLine}
                          title={`Click to jump to ${blk.sourceFile}:${blk.sourceLine}`}
                          dangerouslySetInnerHTML={{ __html: blk.html }}
                        />
                      ))
                    )}
                  </div>
                  <footer className="preview-page-footer">
                    <span>{pageNum}</span>
                  </footer>
                </article>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
