import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  GalleryHorizontalEnd,
  List,
  Loader2,
  Minus,
  MoveVertical,
  Plus,
  RotateCcw,
  Search,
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
  ReaderFontFamily,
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
  backHandlerRef?: React.MutableRefObject<(() => boolean) | null>;
  onChangePrefs: (patch: Partial<ReaderPreferences>) => void;
  onUpdateProgress: (bookId: string, progress: BookProgress) => void;
  onCacheRemotePdf?: (bookId: string, pdfBlob: Blob) => void;
  onBackToShelf: () => void;
}

interface ReaderThemeTokens {
  label: string;
  subtitle: string;
  bg: string;
  header: string;
  drawer: string;
  card: string;
  elevated: string;
  ink: string;
  inkSecondary: string;
  muted: string;
  border: string;
  borderStrong: string;
  accent: string;
  accentSoft: string;
  activeSegBg: string;
  activeSegInk: string;
  codeBg: string;
  codeInk: string;
  swatchBorder: string;
}

const THEME_CONFIG: Record<ReaderTheme, ReaderThemeTokens> = {
  light: {
    label: '素宣',
    subtitle: '温润棉宣',
    bg: '#FBF9F4',
    header: 'rgba(251, 249, 244, 0.92)',
    drawer: '#FFFFFF',
    card: 'rgba(28, 25, 23, 0.045)',
    elevated: 'rgba(28, 25, 23, 0.085)',
    ink: '#1C1917',
    inkSecondary: '#44403C',
    muted: '#78716C',
    border: 'rgba(28, 25, 23, 0.095)',
    borderStrong: 'rgba(28, 25, 23, 0.18)',
    accent: '#9A5226',
    accentSoft: 'rgba(154, 82, 38, 0.1)',
    activeSegBg: '#1C1917',
    activeSegInk: '#FBF9F4',
    codeBg: '#F2EFE8',
    codeInk: '#292524',
    swatchBorder: 'rgba(28, 25, 23, 0.2)',
  },
  sepia: {
    label: '羊皮',
    subtitle: '复古手稿',
    bg: '#F3EAD8',
    header: 'rgba(243, 234, 216, 0.92)',
    drawer: '#F9F3E6',
    card: 'rgba(46, 35, 24, 0.055)',
    elevated: 'rgba(46, 35, 24, 0.1)',
    ink: '#2B2118',
    inkSecondary: '#4E3E2E',
    muted: '#7A6855',
    border: 'rgba(46, 35, 24, 0.115)',
    borderStrong: 'rgba(46, 35, 24, 0.22)',
    accent: '#A65E2E',
    accentSoft: 'rgba(166, 94, 46, 0.13)',
    activeSegBg: '#2B2118',
    activeSegInk: '#F9F3E6',
    codeBg: '#EAE0CC',
    codeInk: '#2B2118',
    swatchBorder: 'rgba(46, 35, 24, 0.24)',
  },
  sage: {
    label: '青茗',
    subtitle: '松烟护眼',
    bg: '#E8EFEA',
    header: 'rgba(232, 239, 234, 0.92)',
    drawer: '#F1F6F2',
    card: 'rgba(24, 42, 34, 0.055)',
    elevated: 'rgba(24, 42, 34, 0.1)',
    ink: '#1A2821',
    inkSecondary: '#364B40',
    muted: '#5E7468',
    border: 'rgba(24, 42, 34, 0.11)',
    borderStrong: 'rgba(24, 42, 34, 0.2)',
    accent: '#276B53',
    accentSoft: 'rgba(39, 107, 83, 0.12)',
    activeSegBg: '#1D3128',
    activeSegInk: '#F1F6F2',
    codeBg: '#DCE6DF',
    codeInk: '#1A2821',
    swatchBorder: 'rgba(24, 42, 34, 0.22)',
  },
  dark: {
    label: '玄墨',
    subtitle: '低眩暗夜',
    bg: '#141619',
    header: 'rgba(20, 22, 25, 0.92)',
    drawer: '#1B1E23',
    card: 'rgba(255, 250, 240, 0.055)',
    elevated: 'rgba(255, 250, 240, 0.1)',
    ink: '#DFDCD5',
    inkSecondary: '#B5B1A8',
    muted: '#858179',
    border: 'rgba(255, 250, 240, 0.095)',
    borderStrong: 'rgba(255, 250, 240, 0.18)',
    accent: '#DCA66E',
    accentSoft: 'rgba(220, 166, 110, 0.15)',
    activeSegBg: '#EAE6DF',
    activeSegInk: '#141619',
    codeBg: '#0E1013',
    codeInk: '#E2DFD7',
    swatchBorder: 'rgba(255, 250, 240, 0.24)',
  },
};

const FONT_FAMILY_OPTIONS: {
  key: ReaderFontFamily;
  label: string;
  sampleClass: string;
}[] = [
  { key: 'serif', label: '书卷衬线', sampleClass: 'reader-font-serif' },
  { key: 'sans', label: '清朗黑体', sampleClass: 'reader-font-sans' },
  { key: 'kai', label: '温润楷书', sampleClass: 'reader-font-kai' },
];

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
 * Uses IntersectionObserver so even a 300-page PDF stays light in GPU memory.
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
        <span className="font-mono-tabular mt-2 text-[11px] opacity-45">
          Page {pageNumber}
        </span>
      </div>
    );
  }
);

export const Reader2DView: React.FC<Reader2DViewProps> = ({
  book,
  prefs,
  backHandlerRef,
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

  // UI Drawers & TOC Search
  const [tocOpen, setTocOpen] = useState(false);
  const [tocQuery, setTocQuery] = useState('');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const activeTocItemRef = useRef<HTMLButtonElement | null>(null);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const chapterElsRef = useRef<Map<number, HTMLElement>>(new Map());
  const bottomSentinelRef = useRef<HTMLDivElement | null>(null);
  const prependAnchorHeightRef = useRef<number | null>(null);
  const currentScrollRatioRef = useRef<number>(book.progress.scrollRatio || 0);
  const pendingScrollRatioRef = useRef<number | null>(book.progress.scrollRatio || 0);
  const pendingChapterScrollRef = useRef<{
    idx: number;
    ratio: number;
    smooth?: boolean;
  } | null>({
    idx: Math.max(0, book.progress.chapterIndex || 0),
    ratio: book.progress.scrollRatio || 0,
    smooth: false,
  });
  const pendingInitialPdfScrollRef = useRef(true);
  const saveTimerRef = useRef<number | null>(null);
  const [scrollWinStart, setScrollWinStart] = useState(0);
  const [scrollWinEnd, setScrollWinEnd] = useState(0);

  const pageTurnMode: PageTurnMode = prefs.pageTurnMode || 'scroll';
  const fontFamily: ReaderFontFamily = prefs.fontFamily || 'serif';
  const fontFamilyClass =
    fontFamily === 'sans'
      ? 'reader-font-sans'
      : fontFamily === 'kai'
        ? 'reader-font-kai'
        : 'reader-font-serif';
  const isPaginatedMode = pageTurnMode === 'slide' || pageTurnMode === 'flip';
  const themeCfg = THEME_CONFIG[prefs.theme] ?? THEME_CONFIG.light;
  const isPaper = isZoteroPaper(book) && Boolean(book.zotero);

  // Auto-scroll active chapter into view when opening the TOC drawer
  useEffect(() => {
    if (!tocOpen) return;
    const raf = requestAnimationFrame(() => {
      activeTocItemRef.current?.scrollIntoView({ block: 'center' });
    });
    return () => cancelAnimationFrame(raf);
  }, [tocOpen]);

  // Register Android Back handler so open TOC / Settings drawers close before exiting Reader
  useEffect(() => {
    if (!backHandlerRef) return;
    backHandlerRef.current = () => {
      if (tocOpen) {
        setTocOpen(false);
        return true;
      }
      if (settingsOpen) {
        setSettingsOpen(false);
        return true;
      }
      return false;
    };
    return () => {
      backHandlerRef.current = null;
    };
  }, [backHandlerRef, tocOpen, settingsOpen]);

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

  const registerChapterEl = useCallback((idx: number, el: HTMLElement | null) => {
    if (el) chapterElsRef.current.set(idx, el);
    else chapterElsRef.current.delete(idx);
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
          chapterElsRef.current.clear();
          setParsedBook(parsed);
          setTocChapters(parsed.chapters);
          const lastChapIdx = Math.max(0, parsed.chapters.length - 1);
          const safeIdx = Math.min(Math.max(0, book.progress.chapterIndex || 0), lastChapIdx);
          if (parsed.chapters.length <= 80) {
            setScrollWinStart(0);
            setScrollWinEnd(lastChapIdx);
          } else {
            setScrollWinStart(Math.max(0, safeIdx - 5));
            setScrollWinEnd(Math.min(lastChapIdx, safeIdx + 12));
          }
          setChapterIndex(safeIdx);
          const initRatio = book.progress.scrollRatio || 0;
          currentScrollRatioRef.current = initRatio;
          pendingScrollRatioRef.current = initRatio;
          pendingChapterScrollRef.current = {
            idx: safeIdx,
            ratio: initRatio,
            smooth: false,
          };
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

  // Compute CSS multi-column page count whenever chapter, typography, font family, or stage size changes
  useEffect(() => {
    if (!isPaginatedMode || book.format === 'pdf' || loading) return;
    const colsEl = paginatedColsRef.current;
    if (!colsEl) return;

    const recalcPages = () => {
      const stride = stageBox.w + COLUMN_GAP;
      const rawTotal = Math.max(
        1,
        Math.round((colsEl.scrollWidth + COLUMN_GAP) / Math.max(1, stride))
      );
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
    fontFamily,
  ]);

  // Preserve exact visual scroll position when earlier chapters are prepended above viewport
  useLayoutEffect(() => {
    const prevHeight = prependAnchorHeightRef.current;
    if (prevHeight === null) return;
    prependAnchorHeightRef.current = null;
    const el = scrollContainerRef.current;
    if (!el) return;
    const delta = el.scrollHeight - prevHeight;
    if (delta > 0) {
      el.scrollTop += delta;
    }
  }, [scrollWinStart]);

  // Auto-append subsequent chapters ahead of the viewport during continuous downward scrolling
  useEffect(() => {
    if (loading || book.format === 'pdf' || isPaginatedMode || !parsedBook) return;
    const lastIdx = parsedBook.chapters.length - 1;
    if (scrollWinEnd >= lastIdx) return;
    const rootEl = scrollContainerRef.current;
    const sentinel = bottomSentinelRef.current;
    if (!rootEl || !sentinel) return;

    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setScrollWinEnd((prev) => Math.min(lastIdx, prev + 12));
        }
      },
      { root: rootEl, rootMargin: '1800px 0px' }
    );
    io.observe(sentinel);
    return () => io.disconnect();
  }, [loading, book.format, isPaginatedMode, parsedBook, scrollWinEnd]);

  // Restore / jump to exact chapter & intra-chapter offset in continuous `scroll` mode
  // (Only runs on initial load, switching from paginated -> scroll, or explicit TOC/keyboard jump!)
  const prevPaginatedRef = useRef(isPaginatedMode);
  useEffect(() => {
    if (prevPaginatedRef.current && !isPaginatedMode && book.format !== 'pdf') {
      pendingChapterScrollRef.current = {
        idx: chapterIndex,
        ratio: currentScrollRatioRef.current,
        smooth: false,
      };
    }
    prevPaginatedRef.current = isPaginatedMode;
  }, [isPaginatedMode, book.format, chapterIndex]);

  useEffect(() => {
    if (loading || book.format === 'pdf' || isPaginatedMode || !parsedBook) return;
    const target = pendingChapterScrollRef.current;
    if (!target) return;

    const raf = requestAnimationFrame(() => {
      const container = scrollContainerRef.current;
      const chapEl = chapterElsRef.current.get(target.idx);
      if (!container || !chapEl) return;

      pendingChapterScrollRef.current = null;
      const containerRect = container.getBoundingClientRect();
      const chapRect = chapEl.getBoundingClientRect();
      const chapTopInScroll = container.scrollTop + (chapRect.top - containerRect.top);
      const offsetWithinChap =
        target.ratio > 0.01 ? Math.max(0, chapRect.height * target.ratio) : 0;
      const destTop = Math.max(0, chapTopInScroll + offsetWithinChap - 12);

      if (target.smooth) {
        container.scrollTo({ top: destTop, behavior: 'smooth' });
      } else {
        container.scrollTop = destTop;
      }
    });

    return () => cancelAnimationFrame(raf);
  }, [loading, book.format, isPaginatedMode, parsedBook, scrollWinStart, scrollWinEnd, chapterIndex]);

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
      Math.round(
        ((chapterIndex + (subPageIdx + 1) / Math.max(1, totalSubPages)) / totalChapters) * 100
      )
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
    const totalChapters = Math.max(1, parsedBook.chapters.length);

    // Prepend earlier chapters seamlessly if user scrolls near the top of a windowed book
    if (scrollWinStart > 0 && el.scrollTop < 900 && prependAnchorHeightRef.current === null) {
      prependAnchorHeightRef.current = el.scrollHeight;
      setScrollWinStart((prev) => Math.max(0, prev - 10));
    }

    // Detect active chapter & intra-chapter ratio at the viewport reading line
    const containerRect = el.getBoundingClientRect();
    const readingLineY = containerRect.top + el.clientHeight * 0.32;
    let activeIdx = chapterIndex;
    let intraRatio = 0;
    let matched = false;

    const sortedEntries = Array.from(chapterElsRef.current.entries()).sort((a, b) => a[0] - b[0]);
    for (const [idx, node] of sortedEntries) {
      const r = node.getBoundingClientRect();
      if (r.top <= readingLineY && r.bottom >= readingLineY) {
        activeIdx = idx;
        intraRatio = Math.min(1, Math.max(0, (readingLineY - r.top) / Math.max(1, r.height)));
        matched = true;
        break;
      }
      if (r.top <= readingLineY) {
        activeIdx = idx;
        intraRatio = 1;
        matched = true;
      }
    }
    if (!matched && sortedEntries.length > 0) {
      activeIdx = sortedEntries[0][0];
      intraRatio = 0;
    }

    currentScrollRatioRef.current = intraRatio;
    if (activeIdx !== chapterIndex) {
      setChapterIndex(activeIdx);
    }

    const atVeryEnd =
      scrollWinEnd >= totalChapters - 1 &&
      el.scrollTop + el.clientHeight >= el.scrollHeight - 24;
    const pct = atVeryEnd
      ? 100
      : Math.min(100, Math.round(((activeIdx + intraRatio) / totalChapters) * 100));

    onUpdateProgress(book.id, {
      percentage: pct,
      chapterIndex: activeIdx,
      scrollRatio: intraRatio,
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
    scrollWinStart,
    scrollWinEnd,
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
      const lastChapIdx = Math.max(0, parsedBook.chapters.length - 1);
      const clamped = Math.max(0, Math.min(lastChapIdx, nextIdx));
      currentScrollRatioRef.current = jumpToLastPage ? 1 : 0;
      pendingScrollRatioRef.current = jumpToLastPage ? null : 0;
      pendingJumpLastSubPageRef.current = jumpToLastPage;
      setSubPageIdx(0);

      if (!isPaginatedMode) {
        setScrollWinStart((prev) => (clamped < prev ? Math.max(0, clamped - 5) : prev));
        setScrollWinEnd((prev) =>
          clamped > prev ? Math.min(lastChapIdx, clamped + 12) : prev
        );
        pendingChapterScrollRef.current = {
          idx: clamped,
          ratio: 0,
          smooth: chapterElsRef.current.has(clamped),
        };
      }
      setChapterIndex(clamped);
    },
    [parsedBook, isPaginatedMode]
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

  // Unified Previous / Next Page Stepper for `slide` & `flip` modes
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
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input, select')) return;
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

  const liveProgressPct =
    book.format === 'pdf'
      ? Math.min(100, Math.round((pdfPage / Math.max(1, pdfTotalPages)) * 100))
      : Math.min(100, Math.max(0, Math.round(book.progress.percentage)));

  const filteredTocItems = useMemo(() => {
    const q = tocQuery.trim().toLowerCase();
    return tocChapters
      .map((ch, idx) => ({ ch, idx }))
      .filter(({ ch }) => !q || ch.title.toLowerCase().includes(q));
  }, [tocChapters, tocQuery]);

  const readerRootVars = {
    '--reader-bg': themeCfg.bg,
    '--reader-ink': themeCfg.ink,
    '--reader-ink-secondary': themeCfg.inkSecondary,
    '--reader-muted': themeCfg.muted,
    '--reader-border': themeCfg.border,
    '--reader-border-strong': themeCfg.borderStrong,
    '--reader-card': themeCfg.card,
    '--reader-accent': themeCfg.accent,
    '--reader-accent-soft': themeCfg.accentSoft,
    '--reader-code-bg': themeCfg.codeBg,
    '--reader-code-ink': themeCfg.codeInk,
    backgroundColor: themeCfg.bg,
    color: themeCfg.ink,
  } as React.CSSProperties;

  return (
    <div
      style={readerRootVars}
      className="safe-top safe-bottom relative flex h-[100dvh] w-screen flex-col transition-colors duration-200"
    >
      {/* Curatorial Reading Header with Live Progress Hairline */}
      <header
        style={{
          backgroundColor: themeCfg.header,
          borderColor: themeCfg.border,
        }}
        className="relative z-30 flex h-14 shrink-0 items-center justify-between border-b px-4 backdrop-blur-md sm:px-6"
      >
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onBackToShelf}
            style={{
              borderColor: themeCfg.borderStrong,
              backgroundColor: themeCfg.card,
              color: themeCfg.ink,
            }}
            className="flex h-8 shrink-0 items-center gap-1.5 rounded-[7px] border px-3 text-[12.5px] font-medium transition hover:opacity-85"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{isPaper ? '返回文献架' : '返回书架'}</span>
          </button>

          <div
            style={{ backgroundColor: themeCfg.borderStrong }}
            className="hidden h-4 w-px sm:block"
          />

          <div className="min-w-0">
            <h1 className="font-editorial truncate text-[15px] font-semibold tracking-[0.01em]">
              {book.title}
            </h1>
            <p
              style={{ color: themeCfg.muted }}
              className="font-mono-tabular truncate text-[11px]"
            >
              {book.format === 'pdf'
                ? `第 ${pdfPage} / ${pdfTotalPages} 页${isPaper && book.zotero?.publicationTitle ? ` · ${book.zotero.publicationTitle}` : ''}`
                : `${currentChapter?.title || book.author}${isPaginatedMode ? ` · 本节 ${subPageIdx + 1}/${totalSubPages} 页` : ` · ${liveProgressPct}%`}`}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {/* Unified Segmented Page-Turn Switcher */}
          <div
            style={{
              borderColor: themeCfg.border,
              backgroundColor: themeCfg.card,
            }}
            className="hidden items-center gap-0.5 rounded-[7px] border p-0.5 md:flex"
            role="group"
            aria-label="翻页方式切换"
          >
            {PAGE_TURN_OPTIONS.map(({ key, shortLabel, icon: Icon }) => {
              const active = pageTurnMode === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    if (key !== 'scroll' && pageTurnMode === 'scroll') {
                      pendingScrollRatioRef.current = currentScrollRatioRef.current;
                    }
                    onChangePrefs({ pageTurnMode: key });
                  }}
                  style={
                    active
                      ? { backgroundColor: themeCfg.activeSegBg, color: themeCfg.activeSegInk }
                      : { color: themeCfg.muted }
                  }
                  className="flex h-7 items-center gap-1.5 rounded-[5px] px-2.5 text-[12px] font-medium transition hover:opacity-100"
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{shortLabel}</span>
                </button>
              );
            })}
          </div>

          {isPaper && (
            <button
              type="button"
              onClick={handleOpenInZotero}
              title={`唤醒桌面端 Zotero 并同步打开第 ${pdfPage} 页`}
              style={{
                borderColor: themeCfg.borderStrong,
                backgroundColor: themeCfg.card,
                color: themeCfg.ink,
              }}
              className="flex h-8 items-center gap-1.5 rounded-[7px] border px-3 text-[12.5px] font-medium transition hover:opacity-85"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Zotero 打开 (P.{pdfPage})</span>
              <span className="sm:hidden">Zotero</span>
            </button>
          )}

          <button
            type="button"
            aria-expanded={tocOpen}
            onClick={() => {
              setTocOpen((v) => !v);
              setSettingsOpen(false);
            }}
            style={
              tocOpen
                ? {
                    backgroundColor: themeCfg.activeSegBg,
                    color: themeCfg.activeSegInk,
                    borderColor: themeCfg.activeSegBg,
                  }
                : {
                    borderColor: themeCfg.borderStrong,
                    backgroundColor: themeCfg.card,
                    color: themeCfg.ink,
                  }
            }
            className="flex h-8 items-center gap-1.5 rounded-[7px] border px-3 text-[12.5px] font-medium transition hover:opacity-90"
          >
            <List className="h-3.5 w-3.5" />
            <span>目录</span>
          </button>

          <button
            type="button"
            aria-expanded={settingsOpen}
            onClick={() => {
              setSettingsOpen((v) => !v);
              setTocOpen(false);
            }}
            style={
              settingsOpen
                ? {
                    backgroundColor: themeCfg.activeSegBg,
                    color: themeCfg.activeSegInk,
                    borderColor: themeCfg.activeSegBg,
                  }
                : {
                    borderColor: themeCfg.borderStrong,
                    backgroundColor: themeCfg.card,
                    color: themeCfg.ink,
                  }
            }
            className="flex h-8 items-center gap-1.5 rounded-[7px] border px-3 text-[12.5px] font-medium transition hover:opacity-90"
          >
            <Settings2 className="h-3.5 w-3.5" />
            <span>排版</span>
          </button>
        </div>

        {/* Peripheral Reading Progress Hairline */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[1.5px] overflow-hidden"
        >
          <div
            style={{
              width: `${liveProgressPct}%`,
              backgroundColor: themeCfg.accent,
            }}
            className="h-full transition-all duration-300"
          />
        </div>
      </header>

      {/* TOC Left Slide-Out Curatorial Drawer */}
      {tocOpen && (
        <div className="fixed inset-0 z-40 flex">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-[2px]"
            onClick={() => setTocOpen(false)}
          />
          <aside
            style={{
              backgroundColor: themeCfg.drawer,
              borderColor: themeCfg.borderStrong,
              color: themeCfg.ink,
            }}
            className="ts-drawer-left relative z-10 flex h-full w-84 max-w-[86vw] flex-col border-r shadow-2xl"
          >
            {/* Drawer Header with Book Summary & Progress */}
            <div
              style={{ borderColor: themeCfg.border }}
              className="space-y-3 border-b px-5 py-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-[14px] font-semibold">章节目录</h2>
                    <span
                      style={{
                        backgroundColor: themeCfg.accentSoft,
                        color: themeCfg.accent,
                      }}
                      className="font-mono-tabular rounded-full px-2 py-0.5 text-[10.5px] font-semibold"
                    >
                      {liveProgressPct}%
                    </span>
                  </div>
                  <p
                    style={{ color: themeCfg.muted }}
                    className="font-mono-tabular mt-0.5 truncate text-[11px]"
                  >
                    共 {tocChapters.length} 节 · {book.author}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="关闭目录"
                  onClick={() => setTocOpen(false)}
                  style={{ color: themeCfg.muted }}
                  className="rounded-[6px] p-1.5 transition hover:opacity-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Quick Chapter Search for Multi-Chapter Books */}
              {tocChapters.length > 6 && (
                <div className="relative flex items-center">
                  <Search
                    style={{ color: themeCfg.muted }}
                    className="pointer-events-none absolute left-2.5 h-3.5 w-3.5"
                  />
                  <input
                    type="search"
                    value={tocQuery}
                    onChange={(e) => setTocQuery(e.target.value)}
                    placeholder="检索章节标题..."
                    style={{
                      backgroundColor: themeCfg.card,
                      borderColor: themeCfg.borderStrong,
                      color: themeCfg.ink,
                    }}
                    className="h-8 w-full rounded-[6px] border pl-8 pr-7 text-[12px] outline-none"
                  />
                  {tocQuery && (
                    <button
                      type="button"
                      aria-label="清空检索"
                      onClick={() => setTocQuery('')}
                      style={{ color: themeCfg.muted }}
                      className="absolute right-2"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Chapter List */}
            <div className="flex-1 overflow-y-auto p-3">
              {filteredTocItems.length === 0 ? (
                <div
                  style={{ color: themeCfg.muted }}
                  className="py-10 text-center text-[12.5px]"
                >
                  未找到匹配的章节
                </div>
              ) : (
                filteredTocItems.map(({ ch, idx }) => {
                  const isActive =
                    book.format === 'pdf' ? ch.pdfPage === pdfPage : idx === chapterIndex;
                  return (
                    <button
                      key={ch.id}
                      ref={isActive ? activeTocItemRef : undefined}
                      type="button"
                      onClick={() => {
                        if (book.format === 'pdf' && ch.pdfPage) {
                          jumpToPdfPage(ch.pdfPage);
                        } else {
                          goToChapter(idx, false);
                        }
                        setTocOpen(false);
                      }}
                      style={{
                        paddingLeft: `${(ch.level - 1) * 14 + 12}px`,
                        backgroundColor: isActive ? themeCfg.accentSoft : 'transparent',
                        color: isActive ? themeCfg.ink : themeCfg.inkSecondary,
                      }}
                      className={`relative mb-0.5 flex w-full items-center justify-between gap-2 rounded-[7px] py-2.5 pr-3 text-left text-[13px] transition ${
                        isActive ? 'font-semibold' : 'hover:opacity-100'
                      }`}
                    >
                      {isActive && (
                        <span
                          style={{ backgroundColor: themeCfg.accent }}
                          className="absolute left-0 top-2 bottom-2 w-[2.5px] rounded-full"
                        />
                      )}
                      <span className="flex min-w-0 items-baseline gap-2">
                        <span
                          style={{ color: isActive ? themeCfg.accent : themeCfg.muted }}
                          className="font-mono-tabular shrink-0 text-[10.5px]"
                        >
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <span className="truncate">{ch.title}</span>
                      </span>
                      {ch.pdfPage && (
                        <span
                          style={{ color: themeCfg.muted }}
                          className="font-mono-tabular shrink-0 text-[11px]"
                        >
                          P.{ch.pdfPage}
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Typography, Font Family, Page-Turn Mode & Paper Palette Inspector */}
      {settingsOpen && (
        <>
          <div
            aria-hidden="true"
            className="fixed inset-0 z-30"
            onClick={() => setSettingsOpen(false)}
          />
          <div
            style={{
              backgroundColor: themeCfg.drawer,
              borderColor: themeCfg.borderStrong,
              color: themeCfg.ink,
            }}
            className="ts-popover-enter safe-bottom fixed z-40 max-h-[calc(100dvh-5rem)] overflow-y-auto rounded-[14px] border p-5 shadow-2xl max-sm:inset-x-3 max-sm:bottom-3 sm:right-4 sm:top-16 sm:w-[336px]"
          >
            <div className="mb-4 flex items-center justify-between">
              <div>
                <span className="text-[13.5px] font-semibold">阅读排版与护眼配色</span>
                <p style={{ color: themeCfg.muted }} className="text-[11px]">
                  实时保存阅读偏好
                </p>
              </div>
              <button
                type="button"
                aria-label="关闭排版设置"
                onClick={() => setSettingsOpen(false)}
                style={{ color: themeCfg.muted }}
                className="rounded-[6px] p-1 transition hover:opacity-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* 1. Paper Color Swatches (4 Curated Themes) */}
            <div className="mb-4">
              <div style={{ color: themeCfg.muted }} className="mb-2 text-[11.5px] font-medium">
                纸张底色
              </div>
              <div className="grid grid-cols-4 gap-2">
                {(Object.keys(THEME_CONFIG) as ReaderTheme[]).map((tKey) => {
                  const item = THEME_CONFIG[tKey];
                  const active = prefs.theme === tKey;
                  return (
                    <button
                      key={tKey}
                      type="button"
                      onClick={() => onChangePrefs({ theme: tKey })}
                      style={{
                        backgroundColor: item.bg,
                        color: item.ink,
                        borderColor: active ? item.accent : item.swatchBorder,
                        boxShadow: active ? `0 0 0 2px ${item.accentSoft}` : 'none',
                      }}
                      className="relative flex flex-col items-center justify-center gap-0.5 rounded-[8px] border py-2 transition"
                    >
                      {active && (
                        <span
                          style={{ backgroundColor: item.accent, color: '#fff' }}
                          className="absolute right-1 top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full"
                        >
                          <Check className="h-2.5 w-2.5" />
                        </span>
                      )}
                      <span className="font-editorial text-[14px] font-semibold leading-none">
                        Aa
                      </span>
                      <span className="text-[11px] font-medium">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Page-Turn Mode Selector */}
            <div className="mb-4">
              <div style={{ color: themeCfg.muted }} className="mb-2 text-[11.5px] font-medium">
                翻页交互
              </div>
              <div
                style={{
                  borderColor: themeCfg.border,
                  backgroundColor: themeCfg.card,
                }}
                className="grid grid-cols-3 gap-1 rounded-[8px] border p-1"
              >
                {PAGE_TURN_OPTIONS.map(({ key, shortLabel, icon: Icon }) => {
                  const active = pageTurnMode === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                    if (key !== 'scroll' && pageTurnMode === 'scroll') {
                      pendingScrollRatioRef.current = currentScrollRatioRef.current;
                    }
                    onChangePrefs({ pageTurnMode: key });
                  }}
                      style={
                        active
                          ? { backgroundColor: themeCfg.activeSegBg, color: themeCfg.activeSegInk }
                          : { color: themeCfg.inkSecondary }
                      }
                      className="flex h-8 items-center justify-center gap-1 rounded-[6px] text-[12px] font-medium transition"
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{shortLabel}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {book.format === 'pdf' ? (
              <div className="space-y-4">
                <div>
                  <div
                    style={{ color: themeCfg.muted }}
                    className="mb-2 flex justify-between text-[11.5px] font-medium"
                  >
                    <span>页面缩放</span>
                    <span style={{ color: themeCfg.ink }} className="font-mono-tabular font-semibold">
                      {Math.round(pdfScale * 100)}%
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label="缩小页面"
                      onClick={() =>
                        setPdfScale((s) => Math.max(0.6, Number((s - 0.15).toFixed(2))))
                      }
                      style={{
                        borderColor: themeCfg.borderStrong,
                        backgroundColor: themeCfg.card,
                      }}
                      className="flex h-9 flex-1 items-center justify-center rounded-[7px] border"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPdfScale(1.0)}
                      style={{
                        borderColor: themeCfg.borderStrong,
                        backgroundColor: themeCfg.card,
                      }}
                      className="font-mono-tabular h-9 rounded-[7px] border px-3 text-[12px]"
                    >
                      100%
                    </button>
                    <button
                      type="button"
                      aria-label="放大页面"
                      onClick={() =>
                        setPdfScale((s) => Math.min(2.4, Number((s + 0.15).toFixed(2))))
                      }
                      style={{
                        borderColor: themeCfg.borderStrong,
                        backgroundColor: themeCfg.card,
                      }}
                      className="flex h-9 flex-1 items-center justify-center rounded-[7px] border"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {prefs.theme === 'dark' && (
                  <label className="flex cursor-pointer items-center justify-between text-[12.5px]">
                    <span>PDF 暗夜智能反色</span>
                    <input
                      type="checkbox"
                      checked={prefs.pdfInvertDark}
                      onChange={(e) => onChangePrefs({ pdfInvertDark: e.target.checked })}
                      className="h-4 w-4 accent-current"
                    />
                  </label>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {/* 3. Literary Font Family Switcher */}
                <div>
                  <div
                    style={{ color: themeCfg.muted }}
                    className="mb-2 text-[11.5px] font-medium"
                  >
                    正文字体
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {FONT_FAMILY_OPTIONS.map((opt) => {
                      const active = fontFamily === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => onChangePrefs({ fontFamily: opt.key })}
                          style={{
                            borderColor: active ? themeCfg.accent : themeCfg.borderStrong,
                            backgroundColor: active ? themeCfg.accentSoft : themeCfg.card,
                            color: themeCfg.ink,
                          }}
                          className={`flex flex-col items-center justify-center gap-0.5 rounded-[7px] border py-2 transition ${opt.sampleClass}`}
                        >
                          <span className="text-[14px] font-semibold leading-tight">文A</span>
                          <span className="text-[11px] font-medium opacity-85">{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 4. Font Size Stepper + Slider */}
                <div>
                  <div
                    style={{ color: themeCfg.muted }}
                    className="mb-2 flex items-center justify-between text-[11.5px] font-medium"
                  >
                    <span>正文字号</span>
                    <div className="flex items-center gap-2">
                      <span
                        style={{ color: themeCfg.ink }}
                        className="font-mono-tabular font-semibold"
                      >
                        {prefs.fontSize}px
                      </span>
                      {prefs.fontSize !== 18 && (
                        <button
                          type="button"
                          onClick={() => onChangePrefs({ fontSize: 18 })}
                          title="重置为 18px"
                          style={{ color: themeCfg.accent }}
                          className="inline-flex items-center gap-0.5 text-[11px]"
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>默认</span>
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onChangePrefs({ fontSize: Math.max(14, prefs.fontSize - 1) })}
                      style={{
                        borderColor: themeCfg.borderStrong,
                        backgroundColor: themeCfg.card,
                      }}
                      className="flex h-8 w-10 shrink-0 items-center justify-center rounded-[6px] border text-[12px] font-semibold"
                    >
                      A-
                    </button>
                    <input
                      type="range"
                      min={14}
                      max={28}
                      step={1}
                      value={prefs.fontSize}
                      onChange={(e) => onChangePrefs({ fontSize: Number(e.target.value) })}
                      aria-label="正文字号调节"
                      style={{ accentColor: themeCfg.accent }}
                      className="h-1.5 flex-1 cursor-pointer"
                    />
                    <button
                      type="button"
                      onClick={() => onChangePrefs({ fontSize: Math.min(28, prefs.fontSize + 1) })}
                      style={{
                        borderColor: themeCfg.borderStrong,
                        backgroundColor: themeCfg.card,
                      }}
                      className="flex h-8 w-10 shrink-0 items-center justify-center rounded-[6px] border text-[12px] font-semibold"
                    >
                      A+
                    </button>
                  </div>
                </div>

                {/* 5. Line Height */}
                <div>
                  <div
                    style={{ color: themeCfg.muted }}
                    className="mb-2 text-[11.5px] font-medium"
                  >
                    行距呼吸感
                  </div>
                  <div
                    style={{
                      borderColor: themeCfg.border,
                      backgroundColor: themeCfg.card,
                    }}
                    className="grid grid-cols-3 gap-1 rounded-[8px] border p-1"
                  >
                    {[
                      { v: 1.6, label: '紧凑' },
                      { v: 1.85, label: '标准' },
                      { v: 2.15, label: '舒朗' },
                    ].map((item) => {
                      const active = Math.abs(prefs.lineHeight - item.v) < 0.05;
                      return (
                        <button
                          key={item.v}
                          type="button"
                          onClick={() => onChangePrefs({ lineHeight: item.v })}
                          style={
                            active
                              ? {
                                  backgroundColor: themeCfg.activeSegBg,
                                  color: themeCfg.activeSegInk,
                                }
                              : { color: themeCfg.inkSecondary }
                          }
                          className="h-7 rounded-[6px] text-[12px] font-medium transition"
                        >
                          {item.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 6. Measure / Column Width */}
                <div>
                  <div
                    style={{ color: themeCfg.muted }}
                    className="mb-2 text-[11.5px] font-medium"
                  >
                    版心宽度
                  </div>
                  <div
                    style={{
                      borderColor: themeCfg.border,
                      backgroundColor: themeCfg.card,
                    }}
                    className="grid grid-cols-3 gap-1 rounded-[8px] border p-1"
                  >
                    {[
                      { v: 660, label: '窄栏' },
                      { v: 780, label: '适中' },
                      { v: 940, label: '宽屏' },
                    ].map((item) => {
                      const active = prefs.maxWidth === item.v;
                      return (
                        <button
                          key={item.v}
                          type="button"
                          onClick={() => onChangePrefs({ maxWidth: item.v })}
                          style={
                            active
                              ? {
                                  backgroundColor: themeCfg.activeSegBg,
                                  color: themeCfg.activeSegInk,
                                }
                              : { color: themeCfg.inkSecondary }
                          }
                          className="h-7 rounded-[6px] text-[12px] font-medium transition"
                        >
                          {item.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        </>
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
        style={!isPaginatedMode ? { WebkitOverflowScrolling: 'touch' } : undefined}
        className={`relative min-h-0 flex-1 ${
          isPaginatedMode
            ? 'flex flex-col items-center justify-between overflow-hidden px-4 py-5 select-none sm:px-8'
            : 'touch-pan-y overflow-y-auto overscroll-y-contain px-5 py-9 sm:px-10 sm:py-14'
        }`}
      >
        {loading ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 opacity-60">
            <Loader2 className="h-6 w-6 animate-spin" />
            <span className="text-[13px]">{loadingLabel}</span>
          </div>
        ) : error ? (
          <div
            style={{
              borderColor: themeCfg.borderStrong,
              backgroundColor: themeCfg.drawer,
            }}
            className="mx-auto my-20 max-w-md rounded-[12px] border p-6 text-center"
          >
            <p className="text-[14px] font-medium leading-relaxed">{error}</p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              {isPaper && (
                <button
                  type="button"
                  onClick={handleOpenInZotero}
                  style={{
                    backgroundColor: themeCfg.activeSegBg,
                    color: themeCfg.activeSegInk,
                  }}
                  className="flex h-9 items-center gap-1.5 rounded-[7px] px-4 text-[12.5px] font-medium"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>在桌面 Zotero 中打开</span>
                </button>
              )}
              <button
                type="button"
                onClick={onBackToShelf}
                style={{
                  borderColor: themeCfg.borderStrong,
                  backgroundColor: themeCfg.card,
                }}
                className="h-9 rounded-[7px] border px-4 text-[12.5px] font-medium"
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
                  className={`overflow-hidden rounded-[6px] shadow-xl ring-1 ring-black/10 ${flipAnimClass} ${
                    prefs.theme === 'dark' && prefs.pdfInvertDark
                      ? 'invert hue-rotate-180 contrast-95'
                      : ''
                  }`}
                >
                  <canvas ref={pdfCanvasRef} className="block max-w-full" />
                </div>
              </div>

              <div
                style={{
                  borderColor: themeCfg.borderStrong,
                  backgroundColor: themeCfg.header,
                }}
                className="mt-4 flex shrink-0 items-center gap-4 rounded-full border px-4 py-1.5 text-[12.5px] shadow-sm backdrop-blur-md"
              >
                <button
                  type="button"
                  disabled={!canGoPrevPaginated}
                  onClick={() => stepPage(-1)}
                  className="flex items-center gap-1 font-medium transition hover:opacity-80 disabled:opacity-35"
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span>上一页</span>
                </button>

                <span
                  style={{ color: themeCfg.muted }}
                  className="font-mono-tabular text-[12px]"
                >
                  {pdfPage} / {pdfTotalPages}
                </span>

                <button
                  type="button"
                  disabled={!canGoNextPaginated}
                  onClick={() => stepPage(1)}
                  className="flex items-center gap-1 font-medium transition hover:opacity-80 disabled:opacity-35"
                >
                  <span>下一页</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </>
          ) : (
            /* ================= PDF CONTINUOUS VERTICAL SCROLL MODE ================= */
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
                    className={`reader-paginated-columns select-text ${fontFamilyClass}`}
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
                        <h2
                          style={{ borderColor: themeCfg.border }}
                          className="font-editorial mb-6 border-b pb-3 text-2xl font-bold tracking-wide"
                        >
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

              {/* Bottom Paginated Floating Pill */}
              <div
                style={{
                  borderColor: themeCfg.borderStrong,
                  backgroundColor: themeCfg.header,
                }}
                className="mt-3 flex shrink-0 items-center gap-4 rounded-full border px-4 py-1.5 text-[12.5px] shadow-sm backdrop-blur-md"
              >
                <button
                  type="button"
                  disabled={!canGoPrevPaginated}
                  onClick={() => stepPage(-1)}
                  className="flex items-center gap-1 font-medium transition hover:opacity-80 disabled:opacity-35"
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span>上一页</span>
                </button>

                <span
                  style={{ color: themeCfg.muted }}
                  className="font-mono-tabular text-[11.5px]"
                >
                  第 {subPageIdx + 1} / {totalSubPages} 页 · 章节 {chapterIndex + 1}/
                  {parsedBook?.chapters.length ?? 1}
                </span>

                <button
                  type="button"
                  disabled={!canGoNextPaginated}
                  onClick={() => stepPage(1)}
                  className="flex items-center gap-1 font-medium transition hover:opacity-80 disabled:opacity-35"
                >
                  <span>下一页</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </>
          ) : (
            /* ================= EPUB / TXT / MD CONTINUOUS VERTICAL SCROLL STREAM ================= */
            <div
              className={`mx-auto pb-20 transition-all duration-150 ${fontFamilyClass}`}
              style={{
                maxWidth: `${prefs.maxWidth}px`,
                fontSize: `${prefs.fontSize}px`,
                lineHeight: prefs.lineHeight,
              }}
            >
              {parsedBook &&
                parsedBook.chapters
                  .slice(scrollWinStart, scrollWinEnd + 1)
                  .map((chap, sliceOffset) => {
                    const realIdx = scrollWinStart + sliceOffset;
                    const isFirstRendered = sliceOffset === 0 && scrollWinStart === 0;
                    return (
                      <section
                        key={chap.id || `chap-${realIdx}`}
                        ref={(el) => registerChapterEl(realIdx, el)}
                        data-chapter-index={realIdx}
                        style={{ borderColor: themeCfg.border }}
                        className={isFirstRendered ? '' : 'mt-14 border-t pt-12'}
                      >
                        {!isFirstRendered && (
                          <div
                            style={{ color: themeCfg.muted }}
                            className="font-mono-tabular mb-4 flex items-center gap-2 text-[11px] tracking-widest opacity-70"
                          >
                            <span>
                              § {String(realIdx + 1).padStart(2, '0')} /{' '}
                              {String(parsedBook.chapters.length).padStart(2, '0')}
                            </span>
                          </div>
                        )}

                        {book.format === 'txt' ? (
                          <div>
                            <h2
                              style={{ borderColor: themeCfg.border }}
                              className="font-editorial mb-7 border-b pb-3.5 text-2xl font-bold tracking-wide"
                            >
                              {chap.title}
                            </h2>
                            <div className="space-y-4">
                              {(chap.textParagraphs ?? []).map((para, pIdx) => (
                                <p key={pIdx} className="indent-8 text-justify leading-[inherit]">
                                  {para}
                                </p>
                              ))}
                            </div>
                          </div>
                        ) : (
                          <div
                            className="reader-prose"
                            dangerouslySetInnerHTML={{ __html: chap.html ?? '' }}
                          />
                        )}
                      </section>
                    );
                  })}

              {/* Auto-load sentinel for large multi-hundred-chapter books */}
              <div ref={bottomSentinelRef} aria-hidden="true" className="h-4 w-full" />

              {/* Quiet End-of-Book Colophon */}
              {parsedBook && scrollWinEnd >= parsedBook.chapters.length - 1 && (
                <div
                  style={{ color: themeCfg.muted, borderColor: themeCfg.border }}
                  className="font-mono-tabular mt-16 border-t pt-8 text-center text-[11.5px] tracking-widest opacity-65"
                >
                  — 全书完 · 共 {parsedBook.chapters.length} 节 —
                </div>
              )}
            </div>
          )
        ) : null}
      </div>
    </div>
  );
};
