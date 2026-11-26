import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  GalleryHorizontalEnd,
  List,
  Loader2,
  Minus,
  MoveVertical,
  Plus,
  Settings2,
  X,
} from 'lucide-react';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import type {
  BookMeta,
  BookProgress,
  PageTurnMode,
  ParsedBook,
  ParsedChapter,
  ReaderPreferences,
  ReaderTheme,
} from '../types';
import { openTextBasedBook } from '../parsers/bookImporter';
import { openPdfForReading } from '../parsers/pdfParser';
import { isZoteroPaper, triggerZoteroDeepLink } from '../parsers/zoteroParser';
import { storage } from '../storage/storageAdapter';

interface Reader2DViewProps {
  book: BookMeta;
  prefs: ReaderPreferences;
  onChangePrefs: (patch: Partial<ReaderPreferences>) => void;
  onUpdateProgress: (bookId: string, progress: BookProgress) => void;
  onCacheRemotePdf?: (bookId: string, pdfBlob: Blob) => void;
  onBackToShelf: () => void;
}

const THEME_STYLES: Record<
  ReaderTheme,
  {
    pageBg: string;
    headerBg: string;
    drawerBg: string;
    text: string;
    muted: string;
    border: string;
    cardBg: string;
  }
> = {
  light: {
    pageBg: 'bg-[#FAF9F5]',
    headerBg: 'bg-[#FAF9F5]/92',
    drawerBg: 'bg-[#FFFFFF]',
    text: 'text-[#1D2025]',
    muted: 'text-[#646B75]',
    border: 'border-black/10',
    cardBg: 'bg-black/[0.04]',
  },
  sepia: {
    pageBg: 'bg-[#F3EAD8]',
    headerBg: 'bg-[#F3EAD8]/92',
    drawerBg: 'bg-[#F8F1E3]',
    text: 'text-[#382E22]',
    muted: 'text-[#786855]',
    border: 'border-[#382E22]/12',
    cardBg: 'bg-[#382E22]/[0.06]',
  },
  dark: {
    pageBg: 'bg-[#13161B]',
    headerBg: 'bg-[#13161B]/92',
    drawerBg: 'bg-[#191D24]',
    text: 'text-[#DCE1E8]',
    muted: 'text-[#8B94A3]',
    border: 'border-white/10',
    cardBg: 'bg-white/[0.06]',
  },
};

const PAGE_TURN_OPTIONS: {
  key: PageTurnMode;
  label: string;
  shortLabel: string;
  icon: typeof MoveVertical;
}[] = [
  { key: 'scroll', label: '上下滚动', shortLabel: '滚动', icon: MoveVertical },
  { key: 'slide', label: '左右滑动', shortLabel: '滑动', icon: GalleryHorizontalEnd },
  { key: 'flip', label: '仿真翻页', shortLabel: '翻页', icon: BookOpen },
];

const COLUMN_GAP = 64;

interface PdfContinuousPageSlotProps {
  pdf: PDFDocumentProxy;
  pageNumber: number;
  pdfScale: number;
  containerWidth: number;
  invertDark: boolean;
  registerEl: (pageNumber: number, el: HTMLDivElement | null) => void;
}

/**
 * Lazy-rendered PDF page slot for continuous vertical scrolling mode (`scroll`).
 * Uses IntersectionObserver so even a 300-page PDF stays light in GPU memory!
 */
const PdfContinuousPageSlot: React.FC<PdfContinuousPageSlotProps> = React.memo(
  ({ pdf, pageNumber, pdfScale, containerWidth, invertDark, registerEl }) => {
    const wrapperRef = useRef<HTMLDivElement | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const [inView, setInView] = useState(pageNumber <= 2);
    const [dimensions, setDimensions] = useState<{ w: number; h: number }>({
      w: Math.min(760, containerWidth),
      h: Math.round(Math.min(760, containerWidth) * 1.414),
    });

    useEffect(() => {
      const el = wrapperRef.current;
      if (!el) return;
      const io = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              setInView(true);
            }
          }
        },
        { rootMargin: '900px 0px' }
      );
      io.observe(el);
      return () => io.disconnect();
    }, []);

    useEffect(() => {
      if (!inView) return;
      let cancelled = false;
      let task: RenderTask | null = null;

      const render = async () => {
        try {
          const page = await pdf.getPage(pageNumber);
          if (cancelled) return;
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          const unscaled = page.getViewport({ scale: 1 });
          const fitScale = Math.min(1.35, containerWidth / Math.max(1, unscaled.width));
          const effectiveScale = fitScale * pdfScale;
          const cssW = Math.floor(unscaled.width * effectiveScale);
          const cssH = Math.floor(unscaled.height * effectiveScale);
          setDimensions({ w: cssW, h: cssH });

          const canvas = canvasRef.current;
          if (!canvas) return;
          const viewport = page.getViewport({ scale: effectiveScale * dpr });
          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);
          canvas.style.width = `${cssW}px`;
          canvas.style.height = `${cssH}px`;

          const ctx = canvas.getContext('2d');
          if (!ctx) return;
          task = page.render({ canvasContext: ctx, viewport });
          await task.promise;
        } catch (err) {
          if ((err as { name?: string })?.name !== 'RenderingCancelledException') {
            console.warn('PDF continuous page warning:', err);
          }
        }
      };

      render();
      return () => {
        cancelled = true;
        task?.cancel();
      };
    }, [inView, pdf, pageNumber, pdfScale, containerWidth]);

    return (
      <div
        ref={(el) => {
          wrapperRef.current = el;
          registerEl(pageNumber, el);
        }}
        data-pdf-page={pageNumber}
        style={{ minHeight: `${dimensions.h}px` }}
        className="flex flex-col items-center"
      >
        <div
          style={{ width: `${dimensions.w}px`, minHeight: `${dimensions.h}px` }}
          className={`relative overflow-hidden rounded-lg bg-white shadow-xl ring-1 ring-black/10 transition ${
            invertDark ? 'invert hue-rotate-180 contrast-95' : ''
          }`}
        >
          {inView && <canvas ref={canvasRef} className="block max-w-full" />}
        </div>
        <span className="mt-2 font-mono text-[11px] opacity-45">
          Page {pageNumber}
        </span>
      </div>
    );
  }
);

export const Reader2DView: React.FC<Reader2DViewProps> = ({
  book,
  prefs,
  onChangePrefs,
  onUpdateProgress,
  onCacheRemotePdf,
  onBackToShelf,
}) => {
  const [loading, setLoading] = useState(true);
  const [loadingLabel, setLoadingLabel] = useState('正在排版加载书籍内容...');
  const [error, setError] = useState<string | null>(null);

  const [parsedBook, setParsedBook] = useState<ParsedBook | null>(null);
  const [tocChapters, setTocChapters] = useState<ParsedChapter[]>([]);
  const [chapterIndex, setChapterIndex] = useState(book.progress.chapterIndex || 0);

  // PDF specific state
  const pdfDocRef = useRef<PDFDocumentProxy | null>(null);
  const pdfRenderTaskRef = useRef<RenderTask | null>(null);
  const pdfCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const pdfPageElsRef = useRef<Map<number, HTMLDivElement>>(new Map());
  const [pdfPage, setPdfPage] = useState(Math.max(1, book.progress.pdfPage || 1));
  const [pdfTotalPages, setPdfTotalPages] = useState(1);
  const [pdfScale, setPdfScale] = useState(book.progress.pdfScale || 1.2);
  const [viewerWidth, setViewerWidth] = useState(860);

  // Paginated (`slide` / `flip`) specific state for reflowable text + swipe gestures
  const paginatedStageRef = useRef<HTMLDivElement | null>(null);
  const paginatedColsRef = useRef<HTMLDivElement | null>(null);
  const [stageBox, setStageBox] = useState<{ w: number; h: number }>({ w: 740, h: 600 });
  const [subPageIdx, setSubPageIdx] = useState(0);
  const [totalSubPages, setTotalSubPages] = useState(1);
  const pendingJumpLastSubPageRef = useRef(false);

  // Interactive Horizontal Swipe & Flip Animation State
  const [dragOffsetX, setDragOffsetX] = useState(0);
  const [isSwiping, setIsSwiping] = useState(false);
  const [flipDirection, setFlipDirection] = useState<'next' | 'prev' | null>(null);
  const [flipTick, setFlipTick] = useState(0);
  const swipeStartRef = useRef<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });
  const wheelCooldownRef = useRef(0);

  // UI Drawers
  const [tocOpen, setTocOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const pendingScrollRatioRef = useRef<number | null>(book.progress.scrollRatio || 0);
  const pendingInitialPdfScrollRef = useRef(true);
  const saveTimerRef = useRef<number | null>(null);

  const pageTurnMode: PageTurnMode = prefs.pageTurnMode || 'scroll';
  const isPaginatedMode = pageTurnMode === 'slide' || pageTurnMode === 'flip';
  const themeStyle = THEME_STYLES[prefs.theme];
  const isPaper = isZoteroPaper(book) && Boolean(book.zotero);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, []);

  const triggerFlipAnim = useCallback(
    (dir: 'next' | 'prev') => {
      if (pageTurnMode === 'flip') {
        setFlipDirection(dir);
        setFlipTick((t) => t + 1);
      }
    },
    [pageTurnMode]
  );

  const handleOpenInZotero = useCallback(() => {
    if (!book.zotero) return;
    void triggerZoteroDeepLink(book.zotero, pdfPage, Boolean(book.isSample));
  }, [book.zotero, book.isSample, pdfPage]);

  const registerPdfPageEl = useCallback((pageNum: number, el: HTMLDivElement | null) => {
    if (el) pdfPageElsRef.current.set(pageNum, el);
    else pdfPageElsRef.current.delete(pageNum);
  }, []);

  // Measure viewer container width for responsive PDF & multi-column sizing
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const updateSize = () => {
      setViewerWidth(Math.max(300, el.clientWidth - 48));
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [loading, pageTurnMode]);

  // Measure paginated stage box (`slide` / `flip` mode for EPUB / TXT / MD)
  useEffect(() => {
    if (!isPaginatedMode || book.format === 'pdf' || loading) return;
    const stage = paginatedStageRef.current;
    if (!stage) return;

    const measureStage = () => {
      const w = Math.max(280, Math.min(prefs.maxWidth, stage.clientWidth - 48));
      const h = Math.max(280, stage.clientHeight - 40);
      setStageBox({ w, h });
    };
    measureStage();
    const ro = new ResizeObserver(measureStage);
    ro.observe(stage);
    return () => ro.disconnect();
  }, [isPaginatedMode, book.format, loading, prefs.maxWidth]);

  // Load book file from IndexedDB (or stream on-demand from local Zotero bridge & cache)
  useEffect(() => {
    let cancelled = false;
    let cleanupFn: (() => void) | undefined;

    const load = async () => {
      setLoading(true);
      setLoadingLabel('正在排版加载书籍内容...');
      setError(null);
      try {
        let blob = await storage.getBookFile(book.id);

        if ((!blob || blob.size < 32) && isZoteroPaper(book) && book.zotero) {
          if (!book.zotero.attachmentKey) {
            throw new Error(
              '该 Zotero 文献条目下暂无本地 PDF 附件，可点击下方按钮在桌面 Zotero 中查看详情'
            );
          }
          setLoadingLabel('正在从本机 Zotero 拉取论文 PDF 原文并缓存至本地...');
          const params = new URLSearchParams();
          if (book.zotero.libraryType === 'group' && book.zotero.groupId) {
            params.set('libraryType', 'group');
            params.set('groupId', String(book.zotero.groupId));
          }
          const qs = params.toString();
          const url = `/api/zotero/file/${encodeURIComponent(book.zotero.attachmentKey)}${qs ? `?${qs}` : ''}`;
          const res = await fetch(url);
          if (!res.ok) {
            const errJson = (await res.json().catch(() => null)) as { error?: string } | null;
            throw new Error(
              errJson?.error ||
                '无法从本机 Zotero 读取该 PDF（请确认桌面端 Zotero 正在运行，或直接唤醒 Zotero 打开）'
            );
          }
          const fetchedBlob = await res.blob();
          if (fetchedBlob.size < 32) {
            throw new Error('从本机 Zotero 获取到的 PDF 内容为空');
          }
          await storage.saveBookFile(book.id, fetchedBlob);
          onCacheRemotePdf?.(book.id, fetchedBlob);
          blob = fetchedBlob;
        }

        if (!blob || blob.size === 0) {
          throw new Error('未找到本地书籍文件，可能已被清理');
        }

        if (book.format === 'pdf') {
          const { pdf, chapters } = await openPdfForReading(blob);
          if (cancelled) {
            await pdf.destroy();
            return;
          }
          pdfDocRef.current = pdf;
          setPdfTotalPages(pdf.numPages);
          setTocChapters(chapters);
          const initialPage = Math.min(pdf.numPages, Math.max(1, book.progress.pdfPage || 1));
          setPdfPage(initialPage);
          pendingInitialPdfScrollRef.current = true;
        } else {
          const parsed = await openTextBasedBook(book, blob);
          if (cancelled) {
            parsed.cleanup?.();
            return;
          }
          cleanupFn = parsed.cleanup;
          setParsedBook(parsed);
          setTocChapters(parsed.chapters);
          const safeIdx = Math.min(
            Math.max(0, book.progress.chapterIndex || 0),
            Math.max(0, parsed.chapters.length - 1)
          );
          setChapterIndex(safeIdx);
          pendingScrollRatioRef.current = book.progress.scrollRatio || 0;
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : '解析书籍失败');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();

    return () => {
      cancelled = true;
      cleanupFn?.();
      if (pdfRenderTaskRef.current) {
        pdfRenderTaskRef.current.cancel();
      }
      if (pdfDocRef.current) {
        pdfDocRef.current.destroy();
        pdfDocRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book.id]);

  // Compute CSS multi-column page count whenever chapter, typography, or stage size changes
  useEffect(() => {
    if (!isPaginatedMode || book.format === 'pdf' || loading) return;
    const colsEl = paginatedColsRef.current;
    if (!colsEl) return;

    const recalcPages = () => {
      const stride = stageBox.w + COLUMN_GAP;
      const rawTotal = Math.max(1, Math.round((colsEl.scrollWidth + COLUMN_GAP) / Math.max(1, stride)));
      setTotalSubPages(rawTotal);

      if (pendingJumpLastSubPageRef.current) {
        pendingJumpLastSubPageRef.current = false;
        setSubPageIdx(rawTotal - 1);
      } else if (pendingScrollRatioRef.current !== null) {
        const target = Math.min(
          rawTotal - 1,
          Math.max(0, Math.round(pendingScrollRatioRef.current * (rawTotal - 1)))
        );
        pendingScrollRatioRef.current = null;
        setSubPageIdx(target);
      } else {
        setSubPageIdx((prev) => Math.min(rawTotal - 1, Math.max(0, prev)));
      }
    };

    const raf = requestAnimationFrame(recalcPages);
    return () => cancelAnimationFrame(raf);
  }, [
    isPaginatedMode,
    book.format,
    loading,
    chapterIndex,
    stageBox.w,
    stageBox.h,
    prefs.fontSize,
    prefs.lineHeight,
  ]);

  // Restore scroll position in `scroll` mode for EPUB / TXT / MD
  useEffect(() => {
    if (loading || book.format === 'pdf' || isPaginatedMode) return;
    const el = scrollContainerRef.current;
    if (!el) return;

    const ratio = pendingScrollRatioRef.current ?? 0;
    pendingScrollRatioRef.current = null;

    requestAnimationFrame(() => {
      const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
      el.scrollTop = maxScroll * ratio;
    });
  }, [loading, chapterIndex, book.format, isPaginatedMode]);

  // Scroll initial PDF page into view when opening PDF in continuous `scroll` mode
  useEffect(() => {
    if (loading || book.format !== 'pdf' || isPaginatedMode) return;
    if (!pendingInitialPdfScrollRef.current) return;
    pendingInitialPdfScrollRef.current = false;
    if (pdfPage <= 1) return;
    requestAnimationFrame(() => {
      const targetEl = pdfPageElsRef.current.get(pdfPage);
      targetEl?.scrollIntoView({ block: 'start' });
    });
  }, [loading, book.format, isPaginatedMode, pdfPage]);

  // Render single active PDF page when in `slide` / `flip` mode
  useEffect(() => {
    if (loading || book.format !== 'pdf' || !isPaginatedMode) return;
    const pdf = pdfDocRef.current;
    const canvas = pdfCanvasRef.current;
    if (!pdf || !canvas) return;

    let cancelled = false;

    const renderPage = async () => {
      try {
        if (pdfRenderTaskRef.current) {
          pdfRenderTaskRef.current.cancel();
          pdfRenderTaskRef.current = null;
        }
        const page = await pdf.getPage(pdfPage);
        if (cancelled) return;

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const containerW = Math.max(300, (scrollContainerRef.current?.clientWidth || 900) - 64);
        const containerH = Math.max(320, (scrollContainerRef.current?.clientHeight || 760) - 86);
        const unscaledViewport = page.getViewport({ scale: 1 });
        const fitW = containerW / Math.max(1, unscaledViewport.width);
        const fitH = containerH / Math.max(1, unscaledViewport.height);
        const baseFit = Math.min(1.35, fitW, fitH * 1.08);
        const effectiveScale = baseFit * (pdfScale / 1.15);
        const viewport = page.getViewport({ scale: effectiveScale * dpr });

        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        canvas.style.width = `${Math.floor(viewport.width / dpr)}px`;
        canvas.style.height = `${Math.floor(viewport.height / dpr)}px`;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const task = page.render({ canvasContext: ctx, viewport });
        pdfRenderTaskRef.current = task;
        await task.promise;

        const pct = Math.min(100, Math.round((pdfPage / Math.max(1, pdf.numPages)) * 100));
        onUpdateProgress(book.id, {
          percentage: pct,
          chapterIndex: 0,
          scrollRatio: 0,
          pdfPage,
          pdfScale,
          updatedAt: Date.now(),
        });
      } catch (err) {
        if ((err as { name?: string })?.name !== 'RenderingCancelledException') {
          console.warn('PDF render warning:', err);
        }
      }
    };

    renderPage();
    return () => {
      cancelled = true;
    };
  }, [loading, book.id, book.format, isPaginatedMode, pdfPage, pdfScale, onUpdateProgress]);

  // Persist paginated text progress whenever `subPageIdx` or `chapterIndex` changes
  useEffect(() => {
    if (loading || !isPaginatedMode || book.format === 'pdf' || !parsedBook) return;
    const ratio =
      totalSubPages <= 1 ? 1 : Math.min(1, Math.max(0, subPageIdx / (totalSubPages - 1)));
    const totalChapters = Math.max(1, parsedBook.chapters.length);
    const pct = Math.min(
      100,
      Math.round(((chapterIndex + (subPageIdx + 1) / Math.max(1, totalSubPages)) / totalChapters) * 100)
    );
    onUpdateProgress(book.id, {
      percentage: pct,
      chapterIndex,
      scrollRatio: ratio,
      pdfPage: 1,
      updatedAt: Date.now(),
    });
  }, [
    loading,
    isPaginatedMode,
    book.id,
    book.format,
    parsedBook,
    chapterIndex,
    subPageIdx,
    totalSubPages,
    onUpdateProgress,
  ]);

  const persistVerticalScroll = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el || isPaginatedMode) return;

    if (book.format === 'pdf') {
      // Detect which PDF page is closest to the viewport reading line
      const viewportMid = el.getBoundingClientRect().top + el.clientHeight * 0.38;
      let bestPage = pdfPage;
      let bestDist = Infinity;
      pdfPageElsRef.current.forEach((node, pNum) => {
        const r = node.getBoundingClientRect();
        const center = (r.top + r.bottom) / 2;
        const dist = Math.abs(center - viewportMid);
        if (dist < bestDist) {
          bestDist = dist;
          bestPage = pNum;
        }
      });
      if (bestPage !== pdfPage) {
        setPdfPage(bestPage);
      }
      const pct = Math.min(100, Math.round((bestPage / Math.max(1, pdfTotalPages)) * 100));
      onUpdateProgress(book.id, {
        percentage: pct,
        chapterIndex: 0,
        scrollRatio: 0,
        pdfPage: bestPage,
        pdfScale,
        updatedAt: Date.now(),
      });
      return;
    }

    if (!parsedBook) return;
    const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
    const ratio = maxScroll <= 4 ? 1 : Math.min(1, Math.max(0, el.scrollTop / maxScroll));
    const totalChapters = Math.max(1, parsedBook.chapters.length);
    const pct = Math.min(100, Math.round(((chapterIndex + ratio) / totalChapters) * 100));

    onUpdateProgress(book.id, {
      percentage: pct,
      chapterIndex,
      scrollRatio: ratio,
      pdfPage: 1,
      updatedAt: Date.now(),
    });
  }, [
    isPaginatedMode,
    book.id,
    book.format,
    pdfPage,
    pdfTotalPages,
    pdfScale,
    parsedBook,
    chapterIndex,
    onUpdateProgress,
  ]);

  const handleScroll = () => {
    if (isPaginatedMode) return;
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      persistVerticalScroll();
    }, 180);
  };

  const goToChapter = useCallback(
    (nextIdx: number, jumpToLastPage = false) => {
      if (!parsedBook) return;
      const clamped = Math.max(0, Math.min(parsedBook.chapters.length - 1, nextIdx));
      pendingScrollRatioRef.current = jumpToLastPage ? null : 0;
      pendingJumpLastSubPageRef.current = jumpToLastPage;
      setSubPageIdx(0);
      setChapterIndex(clamped);
    },
    [parsedBook]
  );

  const jumpToPdfPage = useCallback(
    (targetPage: number, dir?: 'next' | 'prev') => {
      const clamped = Math.max(1, Math.min(pdfTotalPages, targetPage));
      if (clamped === pdfPage && isPaginatedMode) return;
      if (dir) triggerFlipAnim(dir);
      setPdfPage(clamped);
      if (!isPaginatedMode) {
        const el = pdfPageElsRef.current.get(clamped);
        el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    },
    [pdfTotalPages, pdfPage, isPaginatedMode, triggerFlipAnim]
  );

  // Unified Previous / Next Page Stepper for `slide` & `flip` modes!
  const stepPage = useCallback(
    (delta: 1 | -1) => {
      const dir = delta > 0 ? 'next' : 'prev';
      if (book.format === 'pdf') {
        jumpToPdfPage(pdfPage + delta, dir);
        return;
      }
      if (!parsedBook) return;

      if (delta > 0) {
        if (subPageIdx < totalSubPages - 1) {
          triggerFlipAnim('next');
          setSubPageIdx((p) => p + 1);
        } else if (chapterIndex < parsedBook.chapters.length - 1) {
          triggerFlipAnim('next');
          goToChapter(chapterIndex + 1, false);
        }
      } else {
        if (subPageIdx > 0) {
          triggerFlipAnim('prev');
          setSubPageIdx((p) => p - 1);
        } else if (chapterIndex > 0) {
          triggerFlipAnim('prev');
          goToChapter(chapterIndex - 1, true);
        }
      }
    },
    [
      book.format,
      pdfPage,
      parsedBook,
      subPageIdx,
      totalSubPages,
      chapterIndex,
      jumpToPdfPage,
      goToChapter,
      triggerFlipAnim,
    ]
  );

  // Pointer / Touch Horizontal Swipe Handlers (`slide` & `flip` modes)
  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isPaginatedMode) return;
    // Ignore clicks on buttons or links
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input, select')) return;
    // Do not hijack text selection if user double-clicks; only track primary pointer
    if (e.button !== 0) return;

    swipeStartRef.current = { x: e.clientX, y: e.clientY, active: true };
    setIsSwiping(false);
    setDragOffsetX(0);
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isPaginatedMode || !swipeStartRef.current.active) return;
    const dx = e.clientX - swipeStartRef.current.x;
    const dy = e.clientY - swipeStartRef.current.y;

    if (!isSwiping) {
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        setIsSwiping(true);
      } else if (Math.abs(dy) > 18) {
        swipeStartRef.current.active = false;
        return;
      } else {
        return;
      }
    }

    setDragOffsetX(Math.max(-220, Math.min(220, dx * 0.85)));
  };

  const handleStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isPaginatedMode || !swipeStartRef.current.active) return;
    const dx = e.clientX - swipeStartRef.current.x;
    const dy = e.clientY - swipeStartRef.current.y;
    const wasSwiping = isSwiping;

    swipeStartRef.current.active = false;
    setIsSwiping(false);
    setDragOffsetX(0);

    if (wasSwiping) {
      if (dx <= -48) {
        stepPage(1);
      } else if (dx >= 48) {
        stepPage(-1);
      }
      return;
    }

    // Tap left 18% or right 18% margin to turn page cleanly (provided user didn't select text)
    if (Math.abs(dx) < 8 && Math.abs(dy) < 8) {
      const sel = window.getSelection()?.toString() || '';
      if (sel.length > 0) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
      if (relX <= 0.18) {
        stepPage(-1);
      } else if (relX >= 0.82) {
        stepPage(1);
      }
    }
  };

  // Trackpad / Mouse Wheel Page Turning in `slide` & `flip` modes (1 clean page per gesture!)
  const handlePaginatedWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!isPaginatedMode) return;
    const primaryDelta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (Math.abs(primaryDelta) < 18) return;

    const now = performance.now();
    if (now - wheelCooldownRef.current < 340) return;
    wheelCooldownRef.current = now;

    if (primaryDelta > 0) {
      stepPage(1);
    } else {
      stepPage(-1);
    }
  };

  // Keyboard navigation (`←` / `→` / `Space` / `PageUp` / `PageDown` / `Esc`)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.key === 'Escape') {
        if (tocOpen || settingsOpen) {
          setTocOpen(false);
          setSettingsOpen(false);
        } else {
          onBackToShelf();
        }
        return;
      }

      if (isPaginatedMode) {
        if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
          e.preventDefault();
          stepPage(-1);
        } else if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') {
          e.preventDefault();
          stepPage(1);
        }
        return;
      }

      if (e.key === 'ArrowLeft') {
        if (book.format === 'pdf') {
          jumpToPdfPage(pdfPage - 1);
        } else if (chapterIndex > 0) {
          goToChapter(chapterIndex - 1);
        }
      } else if (e.key === 'ArrowRight') {
        if (book.format === 'pdf') {
          jumpToPdfPage(pdfPage + 1);
        } else if (parsedBook && chapterIndex < parsedBook.chapters.length - 1) {
          goToChapter(chapterIndex + 1);
        }
      }
    };

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    isPaginatedMode,
    book.format,
    chapterIndex,
    pdfPage,
    parsedBook,
    tocOpen,
    settingsOpen,
    stepPage,
    jumpToPdfPage,
    goToChapter,
    onBackToShelf,
  ]);

  const currentChapter = parsedBook?.chapters[chapterIndex];
  const flipAnimClass =
    pageTurnMode === 'flip' && flipDirection
      ? flipDirection === 'next'
        ? 'animate-page-flip-next'
        : 'animate-page-flip-prev'
      : '';

  const canGoPrevPaginated =
    book.format === 'pdf' ? pdfPage > 1 : chapterIndex > 0 || subPageIdx > 0;
  const canGoNextPaginated =
    book.format === 'pdf'
      ? pdfPage < pdfTotalPages
      : Boolean(
          parsedBook &&
            (subPageIdx < totalSubPages - 1 || chapterIndex < parsedBook.chapters.length - 1)
        );

  return (
    <div
      className={`relative flex h-screen w-screen flex-col ${themeStyle.pageBg} ${themeStyle.text} transition-colors duration-200`}
    >
      {/* Clean Top Bar */}
      <header
        className={`z-30 flex h-14 shrink-0 items-center justify-between border-b px-4 backdrop-blur-md sm:px-6 ${themeStyle.headerBg} ${themeStyle.border}`}
      >
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onBackToShelf}
            className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition hover:opacity-80 ${themeStyle.border} ${themeStyle.cardBg}`}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{isPaper ? '返回论文专架' : '返回书架'}</span>
          </button>

          <div className="min-w-0">
            <h1 className="font-editorial truncate text-sm font-bold tracking-wide">{book.title}</h1>
            <p className={`truncate text-[11px] ${themeStyle.muted}`}>
              {book.format === 'pdf'
                ? `第 ${pdfPage} / ${pdfTotalPages} 页${isPaper && book.zotero?.publicationTitle ? ` · ${book.zotero.publicationTitle}` : ''}`
                : `${currentChapter?.title || book.author}${isPaginatedMode ? ` · 本节 ${subPageIdx + 1}/${totalSubPages} 页` : ''}`}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {/* Quick Page-Turn Mode Segmented Switcher (`上下滚动` / `左右滑动` / `仿真翻页`) */}
          <div
            className={`hidden items-center rounded-full border p-0.5 md:flex ${themeStyle.border} ${themeStyle.cardBg}`}
            role="group"
            aria-label="翻页方式切换"
          >
            {PAGE_TURN_OPTIONS.map(({ key, label, icon: Icon }) => {
              const active = pageTurnMode === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => onChangePrefs({ pageTurnMode: key })}
                  className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                    active
                      ? 'bg-sky-500 text-white shadow-sm'
                      : 'opacity-70 hover:opacity-100'
                  }`}
                >
                  <Icon className="h-3 w-3" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {isPaper && (
            <button
              type="button"
              onClick={handleOpenInZotero}
              title={`唤醒桌面端 Zotero 并同步打开第 ${pdfPage} 页`}
              className="flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-700 transition hover:bg-amber-500/25 dark:text-amber-200"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">在 Zotero 中打开 (P.{pdfPage})</span>
              <span className="sm:hidden">Zotero</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setTocOpen((v) => !v);
              setSettingsOpen(false);
            }}
            className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${themeStyle.border} ${
              tocOpen ? 'ring-2 ring-sky-500/40' : ''
            } ${themeStyle.cardBg}`}
          >
            <List className="h-3.5 w-3.5" />
            <span>目录</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSettingsOpen((v) => !v);
              setTocOpen(false);
            }}
            className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${themeStyle.border} ${
              settingsOpen ? 'ring-2 ring-sky-500/40' : ''
            } ${themeStyle.cardBg}`}
          >
            <Settings2 className="h-3.5 w-3.5" />
            <span>阅读设置</span>
          </button>
        </div>
      </header>

      {/* TOC Left Slide-Out Drawer */}
      {tocOpen && (
        <div className="fixed inset-0 z-40 flex">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-[1px]"
            onClick={() => setTocOpen(false)}
          />
          <aside
            className={`relative z-10 flex h-full w-80 max-w-[85vw] flex-col border-r shadow-2xl ${themeStyle.drawerBg} ${themeStyle.border}`}
          >
            <div className={`flex items-center justify-between border-b px-5 py-4 ${themeStyle.border}`}>
              <div>
                <h2 className="text-sm font-bold">章节目录</h2>
                <p className={`text-[11px] ${themeStyle.muted}`}>共 {tocChapters.length} 项</p>
              </div>
              <button
                type="button"
                onClick={() => setTocOpen(false)}
                className="rounded-lg p-1 opacity-60 hover:opacity-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3">
              {tocChapters.map((ch, idx) => {
                const isActive =
                  book.format === 'pdf' ? ch.pdfPage === pdfPage : idx === chapterIndex;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => {
                      if (book.format === 'pdf' && ch.pdfPage) {
                        jumpToPdfPage(ch.pdfPage);
                      } else {
                        goToChapter(idx, false);
                      }
                      setTocOpen(false);
                    }}
                    style={{ paddingLeft: `${(ch.level - 1) * 14 + 12}px` }}
                    className={`mb-0.5 flex w-full items-center justify-between rounded-lg py-2.5 pr-3 text-left text-xs transition ${
                      isActive ? `${themeStyle.cardBg} font-semibold` : 'opacity-75 hover:opacity-100'
                    }`}
                  >
                    <span className="truncate">{ch.title}</span>
                    {ch.pdfPage && (
                      <span className={`ml-2 shrink-0 font-mono text-[10px] ${themeStyle.muted}`}>
                        P.{ch.pdfPage}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </aside>
        </div>
      )}

      {/* Typography, Page-Turn Mode & Theme Settings Popover */}
      {settingsOpen && (
        <div
          className={`fixed right-4 top-16 z-40 w-80 rounded-2xl border p-5 shadow-2xl ${themeStyle.drawerBg} ${themeStyle.border}`}
        >
          <div className="mb-4 flex items-center justify-between">
            <span className="text-xs font-bold tracking-wide">阅读偏好设置</span>
            <button
              type="button"
              onClick={() => setSettingsOpen(false)}
              className="rounded p-0.5 opacity-60 hover:opacity-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Page-Turn Mode Selector */}
          <div className="mb-4">
            <div className={`mb-2 text-[11px] ${themeStyle.muted}`}>
              翻页交互方式（支持拖拽滑动 / 滚轮 / 点击两侧）
            </div>
            <div className="grid grid-cols-3 gap-2">
              {PAGE_TURN_OPTIONS.map(({ key, label, icon: Icon }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => onChangePrefs({ pageTurnMode: key })}
                  className={`flex items-center justify-center gap-1 rounded-xl border py-2 text-xs font-medium transition ${themeStyle.border} ${
                    pageTurnMode === key
                      ? 'ring-2 ring-sky-500 font-semibold'
                      : `${themeStyle.cardBg} opacity-80 hover:opacity-100`
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Reading Theme */}
          <div className="mb-4">
            <div className={`mb-2 text-[11px] ${themeStyle.muted}`}>背景主题</div>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { key: 'light', label: '亮白', sample: 'bg-[#FAF9F5] text-[#1D2025] border-black/15' },
                  { key: 'sepia', label: '暖纸', sample: 'bg-[#F3EAD8] text-[#382E22] border-[#382E22]/20' },
                  { key: 'dark', label: '暗夜', sample: 'bg-[#13161B] text-[#DCE1E8] border-white/20' },
                ] as { key: ReaderTheme; label: string; sample: string }[]
              ).map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => onChangePrefs({ theme: t.key })}
                  className={`rounded-xl border py-2 text-xs font-medium transition ${t.sample} ${
                    prefs.theme === t.key ? 'ring-2 ring-sky-500' : 'opacity-80 hover:opacity-100'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {book.format === 'pdf' ? (
            <div className="space-y-4">
              <div>
                <div className={`mb-2 flex justify-between text-[11px] ${themeStyle.muted}`}>
                  <span>页面缩放</span>
                  <span className="font-mono">{Math.round(pdfScale * 100)}%</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPdfScale((s) => Math.max(0.6, Number((s - 0.15).toFixed(2))))}
                    className={`flex h-9 flex-1 items-center justify-center rounded-xl border ${themeStyle.border} ${themeStyle.cardBg}`}
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPdfScale(1.0)}
                    className={`h-9 rounded-xl border px-3 font-mono text-xs ${themeStyle.border} ${themeStyle.cardBg}`}
                  >
                    100%
                  </button>
                  <button
                    type="button"
                    onClick={() => setPdfScale((s) => Math.min(2.4, Number((s + 0.15).toFixed(2))))}
                    className={`flex h-9 flex-1 items-center justify-center rounded-xl border ${themeStyle.border} ${themeStyle.cardBg}`}
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {prefs.theme === 'dark' && (
                <label className="flex cursor-pointer items-center justify-between text-xs">
                  <span>PDF 暗夜智能反色护眼</span>
                  <input
                    type="checkbox"
                    checked={prefs.pdfInvertDark}
                    onChange={(e) => onChangePrefs({ pdfInvertDark: e.target.checked })}
                    className="h-4 w-4 accent-sky-500"
                  />
                </label>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <div className={`mb-2 flex justify-between text-[11px] ${themeStyle.muted}`}>
                  <span>正文字号</span>
                  <span className="font-mono">{prefs.fontSize}px</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onChangePrefs({ fontSize: Math.max(14, prefs.fontSize - 1) })}
                    className={`flex h-9 flex-1 items-center justify-center rounded-xl border text-xs font-semibold ${themeStyle.border} ${themeStyle.cardBg}`}
                  >
                    A-
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangePrefs({ fontSize: Math.min(28, prefs.fontSize + 1) })}
                    className={`flex h-9 flex-1 items-center justify-center rounded-xl border text-xs font-semibold ${themeStyle.border} ${themeStyle.cardBg}`}
                  >
                    A+
                  </button>
                </div>
              </div>

              <div>
                <div className={`mb-2 text-[11px] ${themeStyle.muted}`}>行距舒适度</div>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { v: 1.6, label: '紧凑' },
                    { v: 1.85, label: '标准' },
                    { v: 2.15, label: '宽松' },
                  ].map((item) => (
                    <button
                      key={item.v}
                      type="button"
                      onClick={() => onChangePrefs({ lineHeight: item.v })}
                      className={`rounded-xl border py-1.5 text-xs ${themeStyle.border} ${
                        Math.abs(prefs.lineHeight - item.v) < 0.05
                          ? 'ring-2 ring-sky-500 font-semibold'
                          : themeStyle.cardBg
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className={`mb-2 text-[11px] ${themeStyle.muted}`}>版心宽度</div>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { v: 660, label: '窄栏' },
                    { v: 780, label: '适中' },
                    { v: 940, label: '宽屏' },
                  ].map((item) => (
                    <button
                      key={item.v}
                      type="button"
                      onClick={() => onChangePrefs({ maxWidth: item.v })}
                      className={`rounded-xl border py-1.5 text-xs ${themeStyle.border} ${
                        prefs.maxWidth === item.v
                          ? 'ring-2 ring-sky-500 font-semibold'
                          : themeStyle.cardBg
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Main Reading Viewport */}
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        onWheel={handlePaginatedWheel}
        onPointerDown={handleStagePointerDown}
        onPointerMove={handleStagePointerMove}
        onPointerUp={handleStagePointerUp}
        onPointerCancel={handleStagePointerUp}
        className={`relative flex-1 ${
          isPaginatedMode
            ? 'flex flex-col items-center justify-between overflow-hidden px-4 py-5 select-none sm:px-8'
            : 'overflow-y-auto px-5 py-8 sm:px-10 sm:py-12'
        }`}
      >
        {loading ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 opacity-60">
            <Loader2 className="h-7 w-7 animate-spin" />
            <span className="text-xs">{loadingLabel}</span>
          </div>
        ) : error ? (
          <div className="mx-auto my-20 max-w-md rounded-2xl border border-amber-500/30 bg-amber-500/10 p-6 text-center">
            <p className="text-sm font-semibold">{error}</p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              {isPaper && (
                <button
                  type="button"
                  onClick={handleOpenInZotero}
                  className="flex items-center gap-1.5 rounded-full bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>唤醒桌面 Zotero 打开该文献</span>
                </button>
              )}
              <button
                type="button"
                onClick={onBackToShelf}
                className="rounded-full border border-current/25 px-4 py-2 text-xs font-semibold opacity-80 hover:opacity-100"
              >
                返回书架
              </button>
            </div>
          </div>
        ) : book.format === 'pdf' ? (
          isPaginatedMode ? (
            /* ================= PDF HORIZONTAL SLIDE / 3D FLIP MODE ================= */
            <>
              <div className="flex min-h-0 flex-1 items-center justify-center">
                <div
                  key={`pdf-flip-${flipTick}`}
                  style={{
                    transform: `translate3d(${dragOffsetX}px, 0, 0)`,
                    transition: isSwiping
                      ? 'none'
                      : 'transform 320ms cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                  className={`overflow-hidden rounded-lg shadow-2xl ring-1 ring-black/10 ${flipAnimClass} ${
                    prefs.theme === 'dark' && prefs.pdfInvertDark
                      ? 'invert hue-rotate-180 contrast-95'
                      : ''
                  }`}
                >
                  <canvas ref={pdfCanvasRef} className="block max-w-full" />
                </div>
              </div>

              <div
                className={`mt-4 flex shrink-0 items-center gap-3 rounded-full border px-4 py-1.5 text-xs shadow-sm ${themeStyle.border} ${themeStyle.drawerBg}`}
              >
                <button
                  type="button"
                  disabled={!canGoPrevPaginated}
                  onClick={() => stepPage(-1)}
                  className="flex items-center gap-1 disabled:opacity-35"
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span>上一页</span>
                </button>

                <span className={`font-mono ${themeStyle.muted}`}>
                  {pdfPage} / {pdfTotalPages}
                </span>

                <button
                  type="button"
                  disabled={!canGoNextPaginated}
                  onClick={() => stepPage(1)}
                  className="flex items-center gap-1 disabled:opacity-35"
                >
                  <span>下一页</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </>
          ) : (
            /* ================= PDF CONTINUOUS VERTICAL SCROLL MODE (`上下滚动`) ================= */
            <div className="mx-auto flex flex-col items-center gap-7 pb-16">
              {pdfDocRef.current &&
                Array.from({ length: pdfTotalPages }, (_, idx) => idx + 1).map((pageNum) => (
                  <PdfContinuousPageSlot
                    key={`pdf-scroll-${pageNum}`}
                    pdf={pdfDocRef.current!}
                    pageNumber={pageNum}
                    pdfScale={pdfScale}
                    containerWidth={viewerWidth}
                    invertDark={prefs.theme === 'dark' && prefs.pdfInvertDark}
                    registerEl={registerPdfPageEl}
                  />
                ))}
            </div>
          )
        ) : currentChapter ? (
          isPaginatedMode ? (
            /* ================= EPUB / TXT / MD HORIZONTAL SLIDE & 3D FLIP MODE ================= */
            <>
              <div
                ref={paginatedStageRef}
                className="relative flex min-h-0 w-full flex-1 items-center justify-center overflow-hidden"
              >
                <div
                  key={`text-flip-${flipTick}`}
                  className={`overflow-hidden ${flipAnimClass}`}
                  style={{
                    width: `${stageBox.w}px`,
                    height: `${stageBox.h}px`,
                  }}
                >
                  <div
                    ref={paginatedColsRef}
                    className="reader-paginated-columns select-text"
                    style={{
                      height: `${stageBox.h}px`,
                      columnWidth: `${stageBox.w}px`,
                      columnGap: `${COLUMN_GAP}px`,
                      columnFill: 'auto',
                      fontSize: `${prefs.fontSize}px`,
                      lineHeight: prefs.lineHeight,
                      transform: `translate3d(${-(subPageIdx * (stageBox.w + COLUMN_GAP)) + dragOffsetX}px, 0, 0)`,
                      transition: isSwiping
                        ? 'none'
                        : pageTurnMode === 'slide'
                          ? 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1)'
                          : 'none',
                    }}
                  >
                    {book.format === 'txt' ? (
                      <div>
                        <h2 className="font-editorial mb-6 text-2xl font-bold tracking-wide">
                          {currentChapter.title}
                        </h2>
                        <div className="space-y-4">
                          {(currentChapter.textParagraphs ?? []).map((para, pIdx) => (
                            <p key={pIdx} className="indent-8 text-justify leading-[inherit]">
                              {para}
                            </p>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div
                        className="reader-prose"
                        dangerouslySetInnerHTML={{ __html: currentChapter.html ?? '' }}
                      />
                    )}
                  </div>
                </div>
              </div>

              {/* Bottom Paginated Bar */}
              <div
                className={`mt-3 flex shrink-0 items-center gap-4 rounded-full border px-4 py-1.5 text-xs shadow-sm ${themeStyle.border} ${themeStyle.drawerBg}`}
              >
                <button
                  type="button"
                  disabled={!canGoPrevPaginated}
                  onClick={() => stepPage(-1)}
                  className="flex items-center gap-1 disabled:opacity-35"
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span>上一页</span>
                </button>

                <span className={`font-mono text-[11px] ${themeStyle.muted}`}>
                  第 {subPageIdx + 1} / {totalSubPages} 页 · 章节 {chapterIndex + 1}/
                  {parsedBook?.chapters.length ?? 1}
                </span>

                <button
                  type="button"
                  disabled={!canGoNextPaginated}
                  onClick={() => stepPage(1)}
                  className="flex items-center gap-1 disabled:opacity-35"
                >
                  <span>下一页</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </>
          ) : (
            /* ================= EPUB / TXT / MD VERTICAL SCROLL MODE (`上下滚动`) ================= */
            <article
              className="mx-auto transition-all duration-150"
              style={{
                maxWidth: `${prefs.maxWidth}px`,
                fontSize: `${prefs.fontSize}px`,
                lineHeight: prefs.lineHeight,
              }}
            >
              {book.format === 'txt' ? (
                <div>
                  <h2 className="font-editorial mb-8 text-2xl font-bold tracking-wide">
                    {currentChapter.title}
                  </h2>
                  <div className="space-y-4">
                    {(currentChapter.textParagraphs ?? []).map((para, pIdx) => (
                      <p key={pIdx} className="indent-8 text-justify leading-[inherit]">
                        {para}
                      </p>
                    ))}
                  </div>
                </div>
              ) : (
                <div
                  className="reader-prose"
                  dangerouslySetInnerHTML={{ __html: currentChapter.html ?? '' }}
                />
              )}

              {parsedBook && parsedBook.chapters.length > 1 && (
                <div
                  className={`mt-16 flex items-center justify-between border-t pt-8 text-sm ${themeStyle.border}`}
                >
                  <button
                    type="button"
                    disabled={chapterIndex <= 0}
                    onClick={() => goToChapter(chapterIndex - 1)}
                    className={`flex items-center gap-1.5 rounded-xl border px-4 py-2.5 text-xs font-medium transition disabled:opacity-35 ${themeStyle.border} ${themeStyle.cardBg}`}
                  >
                    <ChevronLeft className="h-4 w-4" />
                    <span>上一章</span>
                  </button>

                  <span className={`font-mono text-xs ${themeStyle.muted}`}>
                    {chapterIndex + 1} / {parsedBook.chapters.length}
                  </span>

                  <button
                    type="button"
                    disabled={chapterIndex >= parsedBook.chapters.length - 1}
                    onClick={() => goToChapter(chapterIndex + 1)}
                    className={`flex items-center gap-1.5 rounded-xl border px-4 py-2.5 text-xs font-medium transition disabled:opacity-35 ${themeStyle.border} ${themeStyle.cardBg}`}
                  >
                    <span>下一章</span>
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              )}
            </article>
          )
        ) : null}
      </div>
    </div>
  );
};
