import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignLeft,
  BookOpen,
  BookText,
  CheckCircle2,
  Clock,
  Edit3,
  ExternalLink,
  FileCode2,
  FileText,
  ImagePlus,
  Layers,
  LayoutGrid,
  Library,
  Moon,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import {
  computeRarityAndStars,
  formatZoteroMetricLabel,
  isZoteroPaper,
  RARITY_CONFIG,
  triggerZoteroDeepLink,
  type BridgeZoteroItemPayload,
} from '../parsers/zoteroParser';
import type {
  BookMeta,
  BookStatus,
  ShelfFilter,
  ShelfMode,
  WorkspaceGrade,
} from '../types';
import { Book3DStage } from './Book3DStage';
import { PaperDuelCard3D } from './PaperDuelCard3D';
import { PolarBlueprintBg, type SpaceBackdropTheme } from './PolarBlueprintBg';
import { RunwayBookSlot } from './RunwayBookSlot';
import { SpatialMargin3D } from './SpatialMargin3D';
import { ZoteroSyncModal } from './ZoteroSyncModal';
import { useIsMobileViewport } from '../utils/platform';

interface ExpoBookshelfProps {
  books: BookMeta[];
  coverUrls: Record<string, string>;
  selectedId: string | null;
  mode: ShelfMode;
  grade: WorkspaceGrade;
  importing: boolean;
  backHandlerRef?: React.MutableRefObject<(() => boolean) | null>;
  onSelectBook: (id: string) => void;
  onToggleMode: () => void;
  onToggleGrade: () => void;
  onImportFiles: (files: FileList | File[]) => void;
  onSyncZoteroItems: (
    items: BridgeZoteroItemPayload[],
    options: { removeSamples: boolean }
  ) => Promise<{ added: number; updated: number }>;
  onRemoveZoteroSamples: () => Promise<void>;
  onOpenReader: (book: BookMeta) => void;
  onUploadCustomCover: (book: BookMeta, file: File) => void;
  onRestoreOriginalCover: (book: BookMeta) => void;
  onUpdateMeta: (id: string, patch: Partial<BookMeta>) => void;
  onDeleteBook: (book: BookMeta) => void;
}

const STATUS_FILTER_ITEMS: { key: ShelfFilter; label: string; icon: typeof Library }[] = [
  { key: 'all', label: '全部藏书', icon: Library },
  { key: 'reading', label: '正在阅读', icon: BookOpen },
  { key: 'unread', label: '未读新书', icon: Clock },
  { key: 'finished', label: '已读完结', icon: CheckCircle2 },
];

const FORMAT_FILTER_ITEMS: { key: ShelfFilter; label: string; icon: typeof Library }[] = [
  { key: 'epub', label: 'EPUB 典藏', icon: BookText },
  { key: 'pdf', label: 'PDF 原文', icon: FileText },
  { key: 'txt', label: 'TXT 纯文本', icon: AlignLeft },
  { key: 'md', label: 'Markdown', icon: FileCode2 },
];

const BOOK_FILTER_ITEMS = [...STATUS_FILTER_ITEMS, ...FORMAT_FILTER_ITEMS];

const BACKDROP_KEY = 'expo_3d_reader_backdrop_v2';
const LEFT_NAV_KEY = 'expo_3d_reader_left_nav_v1';
const BACKDROP_OPTIONS: { key: SpaceBackdropTheme; label: string; swatch: string }[] = [
  { key: 'davinci', label: '手稿金棕', swatch: '#DCA66E' },
  { key: 'cobalt', label: '星轨蓝图', swatch: '#56C4FF' },
  { key: 'aurora', label: '极光青黛', swatch: '#38D9C0' },
  { key: 'amber', label: '暗金星盘', swatch: '#F5AE38' },
];

type ZoteroSubFilter = 'all' | 'top-cas1' | 'q1-ccfa' | `col:${string}`;

const RUNWAY_COLS = 3;
const ROW_PITCH = 260;

function formatFileSize(bytes: number): string {
  if (bytes <= 0) return 'Zotero 链接';
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export const ExpoBookshelf: React.FC<ExpoBookshelfProps> = ({
  books,
  coverUrls,
  selectedId,
  mode,
  grade,
  importing,
  backHandlerRef,
  onSelectBook,
  onToggleMode,
  onToggleGrade,
  onImportFiles,
  onSyncZoteroItems,
  onRemoveZoteroSamples,
  onOpenReader,
  onUploadCustomCover,
  onRestoreOriginalCover,
  onUpdateMeta,
  onDeleteBook,
}) => {
  const [filter, setFilter] = useState<ShelfFilter>('all');
  const [zoteroSubFilter, setZoteroSubFilter] = useState<ZoteroSubFilter>('all');
  const [zoteroSyncOpen, setZoteroSyncOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [backdropTheme, setBackdropTheme] = useState<SpaceBackdropTheme>(() => {
    try {
      const saved = localStorage.getItem(BACKDROP_KEY);
      if (saved === 'davinci' || saved === 'aurora' || saved === 'amber' || saved === 'cobalt') {
        return saved;
      }
    } catch {
      // ignore
    }
    return 'davinci';
  });
  const [leftNavOpen, setLeftNavOpen] = useState<boolean>(() => {
    try {
      return localStorage.getItem(LEFT_NAV_KEY) !== '0';
    } catch {
      return true;
    }
  });
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);
  const isMobile = useIsMobileViewport(700);
  const touchDraggedRef = useRef(false);

  // Sync studio atmosphere attribute to <html> so sidebars, cards & hairlines match the 3D stage
  useEffect(() => {
    document.documentElement.dataset.atmosphere = backdropTheme;
  }, [backdropTheme]);

  const toggleLeftNav = () => {
    setLeftNavOpen((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(LEFT_NAV_KEY, next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  };

  // Edit Modal State
  const [editingBook, setEditingBook] = useState<BookMeta | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editAuthor, setEditAuthor] = useState('');
  const [editVenue, setEditVenue] = useState('');
  const [editCas, setEditCas] = useState('');
  const [editJcr, setEditJcr] = useState('');
  const [editCcf, setEditCcf] = useState('');
  const [editIf, setEditIf] = useState('');
  const [editIsTop, setEditIsTop] = useState(false);

  // Register Android hardware Back button handler for open modals / mobile bottom sheet
  useEffect(() => {
    if (!backHandlerRef) return;
    backHandlerRef.current = () => {
      if (editingBook) {
        setEditingBook(null);
        return true;
      }
      if (zoteroSyncOpen) {
        setZoteroSyncOpen(false);
        return true;
      }
      if (mobileInspectorOpen) {
        setMobileInspectorOpen(false);
        return true;
      }
      return false;
    };
    return () => {
      backHandlerRef.current = null;
    };
  }, [backHandlerRef, editingBook, zoteroSyncOpen, mobileInspectorOpen]);

  // Single-Track GPU Runway Architecture
  const targetRowRef = useRef(0);
  const currentRowRef = useRef(0);
  const isScrollingRef = useRef(false);
  const wheelIdleTimerRef = useRef<number | null>(null);
  const runwayTrackRef = useRef<HTMLDivElement | null>(null);
  const rowDomRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const scrubberRef = useRef<HTMLInputElement | null>(null);
  const rowReadoutRef = useRef<HTMLSpanElement | null>(null);

  // Direct-DOM 120fps Stepped Architectural SVG Leader Line (Runway <-> 3D Pedestal)
  const leaderSvgGroupRef = useRef<SVGGElement | null>(null);
  const leaderPathRef = useRef<SVGPathElement | null>(null);
  const leaderStartRef = useRef<SVGCircleElement | null>(null);
  const leaderEndRef = useRef<SVGCircleElement | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const runwaySectionRef = useRef<HTMLElement | null>(null);
  const activeBookAnchorRef = useRef<HTMLDivElement | null>(null);
  const stageAnchorRef = useRef<HTMLDivElement | null>(null);

  // Partition regular books vs Zotero papers
  const regularBooks = useMemo(() => books.filter((b) => !isZoteroPaper(b)), [books]);
  const zoteroPapers = useMemo(() => books.filter((b) => isZoteroPaper(b)), [books]);

  const zoteroCollectionNames = useMemo(() => {
    const names = new Set<string>();
    for (const p of zoteroPapers) {
      for (const col of p.zotero?.collectionNames ?? []) {
        if (col.trim()) names.add(col.trim());
      }
    }
    return Array.from(names);
  }, [zoteroPapers]);

  const hasSampleZoteroPapers = useMemo(
    () => zoteroPapers.some((p) => p.isSample),
    [zoteroPapers]
  );
  const hasRealZoteroPapers = useMemo(
    () => zoteroPapers.some((p) => !p.isSample),
    [zoteroPapers]
  );

  const filteredBooks = useMemo(() => {
    const q = query.trim().toLowerCase();

    if (filter === 'zotero') {
      return zoteroPapers.filter((p) => {
        const z = p.zotero;
        if (zoteroSubFilter === 'top-cas1') {
          if (!z?.isTop && z?.casQuartile !== '1区') return false;
        } else if (zoteroSubFilter === 'q1-ccfa') {
          if (z?.jcrQuartile !== 'Q1' && z?.ccfRank !== 'CCF-A' && z?.casQuartile !== '1区') {
            return false;
          }
        } else if (zoteroSubFilter.startsWith('col:')) {
          const targetCol = zoteroSubFilter.slice(4);
          if (!z?.collectionNames?.includes(targetCol)) return false;
        }

        if (
          q &&
          !p.title.toLowerCase().includes(q) &&
          !p.author.toLowerCase().includes(q) &&
          !(z?.publicationTitle || '').toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      });
    }

    return regularBooks.filter((b) => {
      if (filter === 'reading' && b.status !== 'reading') return false;
      if (filter === 'unread' && b.status !== 'unread') return false;
      if (filter === 'finished' && b.status !== 'finished') return false;
      if (
        (filter === 'epub' || filter === 'pdf' || filter === 'txt' || filter === 'md') &&
        b.format !== filter
      ) {
        return false;
      }
      if (q && !b.title.toLowerCase().includes(q) && !b.author.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [regularBooks, zoteroPapers, filter, zoteroSubFilter, query]);

  const rows = useMemo(() => {
    const grouped: BookMeta[][] = [];
    for (let i = 0; i < filteredBooks.length; i += RUNWAY_COLS) {
      grouped.push(filteredBooks.slice(i, i + RUNWAY_COLS));
    }
    return grouped;
  }, [filteredBooks]);

  const rowsCountRef = useRef(rows.length);
  rowsCountRef.current = rows.length;

  const selectedBook = useMemo(() => {
    if (filteredBooks.length === 0) return null;
    return filteredBooks.find((b) => b.id === selectedId) ?? filteredBooks[0];
  }, [filteredBooks, selectedId]);

  const selectedIndex = useMemo(() => {
    if (!selectedBook) return 0;
    const idx = filteredBooks.findIndex((b) => b.id === selectedBook.id);
    return idx === -1 ? 0 : idx;
  }, [filteredBooks, selectedBook]);

  const selectedRowIndex = Math.floor(selectedIndex / RUNWAY_COLS);
  const selectedRowRef = useRef(selectedRowIndex);
  selectedRowRef.current = selectedRowIndex;

  useEffect(() => {
    targetRowRef.current = selectedRowIndex;
  }, [selectedRowIndex]);

  // Read-First, Write-Second 120fps GPU Runway & Stepped Leader Line Loop
  useEffect(() => {
    let raf = 0;
    let lastRoundedRow = -1;

    const updateVisibilityWindow = (centerRow: number) => {
      if (rowsCountRef.current <= 40) return;
      rowDomRefs.current.forEach((el, rIdx) => {
        const shouldShow = Math.abs(rIdx - centerRow) <= 10;
        const curDisplay = el.style.display;
        if (shouldShow && curDisplay === 'none') {
          el.style.display = '';
        } else if (!shouldShow && curDisplay !== 'none') {
          el.style.display = 'none';
        }
      });
    };

    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const diff = targetRowRef.current - currentRowRef.current;
      const moving = Math.abs(diff) > 0.0005;
      const alpha = 1 - Math.exp(-dt * 11.5);
      const cur = moving ? currentRowRef.current + diff * alpha : currentRowRef.current;

      let leaderData: { x1: number; y1: number; x2: number; y2: number } | null = null;
      const highSpeedFlick = Math.abs(diff) > 0.35;
      const selectedNearViewport = !highSpeedFlick && Math.abs(selectedRowRef.current - cur) < 2.2;

      if (selectedNearViewport && window.innerWidth >= 700) {
        const cardEl = activeBookAnchorRef.current;
        const stageEl = stageAnchorRef.current;
        if (cardEl && stageEl) {
          const cardRect = cardEl.getBoundingClientRect();
          const stageRect = stageEl.getBoundingClientRect();
          if (
            cardRect.width > 0 &&
            stageRect.width > 0 &&
            cardRect.bottom >= 80 &&
            cardRect.top <= window.innerHeight - 60 &&
            stageRect.left > cardRect.right + 12
          ) {
            leaderData = {
              x1: Math.round(cardRect.right - 2),
              y1: Math.round(cardRect.top + cardRect.height * 0.24),
              x2: Math.round(stageRect.left + 14),
              y2: Math.round(stageRect.top + stageRect.height * 0.44),
            };
          }
        }
      }

      if (moving) {
        currentRowRef.current = cur;
        isScrollingRef.current = Math.abs(diff) > 0.025;

        if (runwayTrackRef.current) {
          const trackY = 216 - cur * ROW_PITCH;
          runwayTrackRef.current.style.transform = `translate3d(0px, ${trackY.toFixed(2)}px, 0px)`;
        }

        const activeRound = Math.max(
          0,
          Math.min(Math.max(0, rowsCountRef.current - 1), Math.round(cur))
        );
        if (scrubberRef.current && document.activeElement !== scrubberRef.current) {
          scrubberRef.current.value = cur.toFixed(2);
        }
        if (activeRound !== lastRoundedRow) {
          lastRoundedRow = activeRound;
          updateVisibilityWindow(activeRound);
          if (rowReadoutRef.current) {
            rowReadoutRef.current.textContent = `第 ${String(activeRound + 1).padStart(
              2,
              '0'
            )} / ${String(Math.max(1, rowsCountRef.current)).padStart(2, '0')} 排`;
          }
        }
      } else if (isScrollingRef.current) {
        isScrollingRef.current = false;
      }

      const grp = leaderSvgGroupRef.current;
      if (grp) {
        if (!leaderData) {
          if (grp.style.opacity !== '0') grp.style.opacity = '0';
        } else {
          const { x1, y1, x2, y2 } = leaderData;
          const span = Math.max(24, x2 - x1);
          const bendStart = Math.round(x1 + span * 0.38);
          const bendEnd = Math.min(x2 - 18, bendStart + 24);

          if (grp.style.opacity !== '1') grp.style.opacity = '1';
          leaderPathRef.current?.setAttribute(
            'd',
            `M ${x1} ${y1} L ${bendStart} ${y1} L ${bendEnd} ${y2} L ${x2} ${y2}`
          );
          leaderStartRef.current?.setAttribute('cx', String(x1));
          leaderStartRef.current?.setAttribute('cy', String(y1));
          leaderEndRef.current?.setAttribute('cx', String(x2));
          leaderEndRef.current?.setAttribute('cy', String(y2));
        }
      }

      raf = requestAnimationFrame(tick);
    };

    if (runwayTrackRef.current) {
      runwayTrackRef.current.style.transform = `translate3d(0px, ${(
        216 -
        currentRowRef.current * ROW_PITCH
      ).toFixed(2)}px, 0px)`;
    }
    updateVisibilityWindow(Math.round(currentRowRef.current));

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    if (runwayTrackRef.current) {
      runwayTrackRef.current.style.transform = `translate3d(0px, ${(
        216 -
        currentRowRef.current * ROW_PITCH
      ).toFixed(2)}px, 0px)`;
    }
  }, [rows.length, mode]);

  // Keyboard Spatial Navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
        if (e.key === 'Escape') {
          (e.target as HTMLElement).blur();
        }
        return;
      }
      if (zoteroSyncOpen || editingBook) return;

      if (e.key === '/') {
        e.preventDefault();
        searchInputRef.current?.focus();
        return;
      }

      if (e.key === '`' || e.key === '~') {
        e.preventDefault();
        onToggleMode();
        return;
      }

      if (e.key === '[') {
        e.preventDefault();
        toggleLeftNav();
        return;
      }

      if (filteredBooks.length === 0) return;

      const stepBy = (delta: number) => {
        const nextIdx = Math.max(0, Math.min(filteredBooks.length - 1, selectedIndex + delta));
        targetRowRef.current = Math.floor(nextIdx / RUNWAY_COLS);
        onSelectBook(filteredBooks[nextIdx].id);
      };

      if (e.key === 'ArrowRight' || e.key === 'l') {
        e.preventDefault();
        stepBy(1);
      } else if (e.key === 'ArrowLeft' || e.key === 'h') {
        e.preventDefault();
        stepBy(-1);
      } else if (e.key === 'ArrowDown' || e.key === 'j') {
        e.preventDefault();
        stepBy(mode === '3d' ? RUNWAY_COLS : 1);
      } else if (e.key === 'ArrowUp' || e.key === 'k') {
        e.preventDefault();
        stepBy(mode === '3d' ? -RUNWAY_COLS : -1);
      } else if (e.key === 'Enter' && selectedBook) {
        e.preventDefault();
        onOpenReader(selectedBook);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    filteredBooks,
    selectedIndex,
    selectedBook,
    editingBook,
    zoteroSyncOpen,
    mode,
    onSelectBook,
    onToggleMode,
    onOpenReader,
  ]);

  useEffect(() => {
    const el = runwaySectionRef.current;
    if (!el) return;

    const markScrollingActive = (timeoutMs = 150) => {
      isScrollingRef.current = true;
      if (wheelIdleTimerRef.current) {
        window.clearTimeout(wheelIdleTimerRef.current);
      }
      wheelIdleTimerRef.current = window.setTimeout(() => {
        isScrollingRef.current = false;
      }, timeoutMs);
    };

    const clampRowTarget = (next: number) => {
      const maxRow = Math.max(0, rows.length - 1);
      return Math.max(-0.25, Math.min(maxRow + 0.25, next));
    };

    const onWheel = (e: WheelEvent) => {
      if (mode !== '3d' || rows.length === 0) return;
      e.preventDefault();
      markScrollingActive(140);
      targetRowRef.current = clampRowTarget(targetRowRef.current + e.deltaY * 0.0042);
    };

    // Mobile / Touch Vertical Drag & Inertial Momentum on 3D Runway
    let touchActive = false;
    let startY = 0;
    let startX = 0;
    let lastY = 0;
    let lastTime = 0;
    let velocityRowsPerMs = 0;

    const onTouchStart = (e: TouchEvent) => {
      if (mode !== '3d' || rows.length === 0 || e.touches.length !== 1) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, select, textarea, .mobile-dock-bar, .mobile-top-filters')) {
        touchActive = false;
        return;
      }
      const t = e.touches[0];
      touchActive = true;
      touchDraggedRef.current = false;
      startY = t.clientY;
      startX = t.clientX;
      lastY = t.clientY;
      lastTime = performance.now();
      velocityRowsPerMs = 0;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!touchActive || mode !== '3d' || rows.length === 0 || e.touches.length !== 1) return;
      const t = e.touches[0];
      const totalDy = t.clientY - startY;
      const totalDx = t.clientX - startX;

      if (!touchDraggedRef.current) {
        if (Math.abs(totalDy) < 7 && Math.abs(totalDx) < 7) return;
        if (Math.abs(totalDx) > Math.abs(totalDy) * 1.35) {
          touchActive = false;
          return;
        }
        touchDraggedRef.current = true;
      }

      if (e.cancelable) e.preventDefault();
      const now = performance.now();
      const dt = Math.max(1, now - lastTime);
      const dy = t.clientY - lastY;
      const rowDelta = -dy * 0.0092;

      velocityRowsPerMs = velocityRowsPerMs * 0.65 + (rowDelta / dt) * 0.35;
      lastY = t.clientY;
      lastTime = now;

      markScrollingActive(180);
      targetRowRef.current = clampRowTarget(targetRowRef.current + rowDelta);
    };

    const onTouchEnd = () => {
      if (!touchActive) return;
      touchActive = false;
      if (touchDraggedRef.current && Math.abs(velocityRowsPerMs) > 0.0004) {
        markScrollingActive(240);
        targetRowRef.current = clampRowTarget(targetRowRef.current + velocityRowsPerMs * 155);
      }
      window.setTimeout(() => {
        touchDraggedRef.current = false;
      }, 60);
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', onTouchEnd, { passive: true });
    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
      if (wheelIdleTimerRef.current) window.clearTimeout(wheelIdleTimerRef.current);
    };
  }, [mode, rows.length]);

  const countForBookFilter = (key: ShelfFilter): number => {
    if (key === 'zotero') return zoteroPapers.length;
    if (key === 'all') return regularBooks.length;
    if (key === 'reading') return regularBooks.filter((b) => b.status === 'reading').length;
    if (key === 'unread') return regularBooks.filter((b) => b.status === 'unread').length;
    if (key === 'finished') return regularBooks.filter((b) => b.status === 'finished').length;
    return regularBooks.filter((b) => b.format === key).length;
  };

  const switchFilter = (nextFilter: ShelfFilter) => {
    setFilter(nextFilter);
    targetRowRef.current = 0;
    const pool = nextFilter === 'zotero' ? zoteroPapers : regularBooks;
    if (pool.length > 0 && !pool.some((b) => b.id === selectedId)) {
      onSelectBook(pool[0].id);
    }
  };

  const cycleBackdropTheme = () => {
    const idx = BACKDROP_OPTIONS.findIndex((o) => o.key === backdropTheme);
    const next = BACKDROP_OPTIONS[(idx + 1) % BACKDROP_OPTIONS.length].key;
    setBackdropTheme(next);
    try {
      localStorage.setItem(BACKDROP_KEY, next);
    } catch {
      // ignore
    }
  };

  const openBookInZotero = (book: BookMeta) => {
    if (!book.zotero) return;
    void triggerZoteroDeepLink(
      book.zotero,
      book.progress.pdfPage || 1,
      Boolean(book.isSample)
    );
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onImportFiles(e.dataTransfer.files);
    }
  };

  const openEditModal = (book: BookMeta) => {
    setEditingBook(book);
    setEditTitle(book.title);
    setEditAuthor(book.author);
    if (isZoteroPaper(book) && book.zotero) {
      setEditVenue(book.zotero.publicationTitle || '');
      setEditCas(book.zotero.casQuartile || '');
      setEditJcr(book.zotero.jcrQuartile || '');
      setEditCcf(book.zotero.ccfRank || '');
      setEditIf(
        typeof book.zotero.impactFactor === 'number' ? String(book.zotero.impactFactor) : ''
      );
      setEditIsTop(Boolean(book.zotero.isTop));
    }
  };

  const saveEditModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBook) return;

    if (isZoteroPaper(editingBook) && editingBook.zotero) {
      const parsedIf = parseFloat(editIf);
      const impactFactor =
        Number.isFinite(parsedIf) && parsedIf > 0 ? Number(parsedIf.toFixed(1)) : undefined;
      const casQuartile = editCas || undefined;
      const jcrQuartile = editJcr || undefined;
      const ccfRank = editCcf || undefined;

      const computed = computeRarityAndStars({
        casQuartile,
        jcrQuartile,
        ccfRank,
        impactFactor,
        isTop: editIsTop,
      });

      const nextZotero = {
        ...editingBook.zotero,
        publicationTitle: editVenue.trim() || editingBook.zotero.publicationTitle,
        casQuartile,
        jcrQuartile,
        ccfRank,
        impactFactor,
        isTop: editIsTop,
        rarity: computed.rarity,
        starLevel: computed.starLevel,
        quartile: computed.quartileSummary,
      };

      onUpdateMeta(editingBook.id, {
        title: editTitle.trim() || editingBook.title,
        author: editAuthor.trim() || editingBook.author,
        accentColor: editingBook.hasCustomCover
          ? editingBook.accentColor
          : computed.accentColor,
        metricLabel: formatZoteroMetricLabel(nextZotero),
        zotero: nextZotero,
      });
      setEditingBook(null);
      return;
    }

    onUpdateMeta(editingBook.id, {
      title: editTitle.trim() || editingBook.title,
      author: editAuthor.trim() || editingBook.author,
    });
    setEditingBook(null);
  };

  const currentBackdrop =
    BACKDROP_OPTIONS.find((o) => o.key === backdropTheme) ?? BACKDROP_OPTIONS[0];
  const is3D = mode === '3d';
  const isZoteroView = filter === 'zotero';
  const selectedIsZotero = Boolean(selectedBook && isZoteroPaper(selectedBook));

  return (
    <div
      style={{ backgroundColor: 'var(--bg)', color: 'var(--ink)' }}
      className="ts-enter safe-top relative flex h-[100dvh] w-screen flex-col overflow-hidden"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingOver(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDraggingOver(false);
      }}
      onDrop={handleDrop}
    >
      {/* Curated Codex / Florentine Vellum Studio Backdrop */}
      <PolarBlueprintBg
        mode={mode}
        scrollOffset={0}
        accentColor={selectedBook?.accentColor}
        backdropTheme={backdropTheme}
        grade={grade}
      />

      {/* Hidden File Inputs (includes explicit MIME types for Android SAF DocumentsUI compatibility) */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".epub,.pdf,.txt,.md,.markdown,application/epub+zip,application/pdf,text/plain,text/markdown,application/octet-stream"
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onImportFiles(e.target.files);
            e.target.value = '';
          }
        }}
      />
      <input
        ref={coverInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file && selectedBook) {
            onUploadCustomCover(selectedBook, file);
            e.target.value = '';
          }
        }}
      />

      {/* Top Curatorial Navigation Bar */}
      <header
        style={{
          backgroundColor: 'var(--header-translucent)',
          borderColor: 'var(--line)',
        }}
        className="relative z-30 flex h-14 shrink-0 items-center justify-between border-b px-4 backdrop-blur-md sm:px-5"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={toggleLeftNav}
            aria-label={leftNavOpen ? '收起左侧馆藏索引栏 ([)' : '展开左侧馆藏索引栏 ([)'}
            title={leftNavOpen ? '收起索引边栏 ([)' : '展开索引边栏 ([)'}
            className="ts-icon-btn hidden h-8 w-8 lg:inline-flex"
          >
            {leftNavOpen ? (
              <PanelLeftClose className="h-4 w-4" />
            ) : (
              <PanelLeftOpen className="h-4 w-4" />
            )}
          </button>

          <div
            style={{
              backgroundColor: 'var(--accent-soft)',
              borderColor: 'color-mix(in oklab, var(--accent) 42%, var(--line-strong))',
              color: 'var(--accent)',
            }}
            className="font-editorial flex h-8 w-8 shrink-0 items-center justify-center rounded-[7px] border text-[14.5px] font-bold shadow-xs"
          >
            書
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="font-editorial whitespace-nowrap text-[15.5px] font-bold tracking-[0.02em]">
                Expo · 立体藏书阁
              </h1>
              <span
                className={`ts-badge hidden lg:inline-flex ${isZoteroView ? 'ts-badge--accent' : ''}`}
              >
                {isZoteroView ? 'Zotero 学术卡组' : 'Codex 典藏'}
              </span>
            </div>
            <p
              style={{ color: 'var(--muted)' }}
              className="font-mono-tabular hidden text-[10.5px] sm:block"
            >
              {regularBooks.length} 册藏书 · {zoteroPapers.length} 篇文献
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Desktop Search with Keycap Shortcut */}
          <div className="relative hidden items-center md:flex">
            <Search
              style={{ color: 'var(--muted)' }}
              className="pointer-events-none absolute left-2.5 h-3.5 w-3.5"
            />
            <input
              ref={searchInputRef}
              type="search"
              aria-label="搜索藏书或文献"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                targetRowRef.current = 0;
              }}
              placeholder={isZoteroView ? '搜索论文、作者或期刊...' : '搜索书名或作者...'}
              style={{ height: '34px', paddingLeft: '30px', paddingRight: '30px' }}
              className="ts-input w-44 lg:w-56"
            />
            {query ? (
              <button
                type="button"
                aria-label="清空搜索"
                onClick={() => setQuery('')}
                style={{ color: 'var(--muted)' }}
                className="absolute right-2 hover:opacity-80"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : (
              <kbd aria-hidden="true" className="ts-kbd pointer-events-none absolute right-2">
                /
              </kbd>
            )}
          </div>

          {/* Dark-Grade Studio Atmosphere Switcher with Live Swatch */}
          {grade === 'dark' && (
            <button
              type="button"
              onClick={cycleBackdropTheme}
              title="切换空间光影与边栏色温（手稿金棕 / 星轨蓝图 / 极光青黛 / 暗金星盘）"
              className="ts-btn ts-btn--secondary h-[34px] px-2 sm:px-2.5"
            >
              <span
                aria-hidden="true"
                style={{
                  backgroundColor: currentBackdrop.swatch,
                  boxShadow: `0 0 8px ${currentBackdrop.swatch}88`,
                }}
                className="h-2 w-2 rounded-full"
              />
              <Palette style={{ color: 'var(--muted)' }} className="h-3.5 w-3.5" />
              <span className="hidden text-[12px] sm:inline">{currentBackdrop.label}</span>
            </button>
          )}

          {/* 3D / 2D Segmented View Switcher */}
          <div className="ts-seg" role="group" aria-label="书架视图切换">
            <button
              type="button"
              data-active={is3D}
              onClick={() => {
                if (!is3D) onToggleMode();
              }}
              className="ts-seg__item"
              title="切换至 3D 透视跑道 (~)"
            >
              <Layers className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">3D 跑道</span>
            </button>
            <button
              type="button"
              data-active={!is3D}
              onClick={() => {
                if (is3D) onToggleMode();
              }}
              className="ts-seg__item"
              title="切换至 2D 平铺书架 (~)"
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">2D 书架</span>
            </button>
          </div>

          {/* Daylight Parchment / Evening Walnut Grade Toggle */}
          <button
            type="button"
            onClick={onToggleGrade}
            aria-label={grade === 'dark' ? '切换为羊皮卷浅色模式' : '切换为胡桃木深色模式'}
            title={grade === 'dark' ? '切换昼间羊皮卷浅色' : '切换夜间胡桃木深色'}
            className="ts-icon-btn ts-icon-btn--bordered h-[34px] w-[34px]"
          >
            {grade === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          {/* Primary Action */}
          {isZoteroView ? (
            <button
              type="button"
              onClick={() => setZoteroSyncOpen(true)}
              className="ts-btn ts-btn--gold h-[34px]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>同步 Zotero</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={importing}
              onClick={() => fileInputRef.current?.click()}
              className="ts-btn ts-btn--primary h-[34px]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{importing ? '解析中...' : '导入书籍'}</span>
            </button>
          )}
        </div>
      </header>

      {/* Stepped Architectural SVG Tether Line (Runway Book <-> Right 3D Pedestal) */}
      {is3D && selectedBook && (
        <svg
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-20 hidden h-full w-full min-[700px]:block"
        >
          <defs>
            <linearGradient id="codexLeaderLine" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="var(--leader-stroke-start)" />
              <stop offset="55%" stopColor={selectedBook.accentColor} stopOpacity="0.88" />
              <stop offset="100%" stopColor="var(--leader-stroke-end)" />
            </linearGradient>
          </defs>
          <g ref={leaderSvgGroupRef} style={{ opacity: 0, transition: 'opacity 140ms ease-out' }}>
            <path
              ref={leaderPathRef}
              fill="none"
              stroke="url(#codexLeaderLine)"
              strokeWidth="1.25"
            />
            <circle ref={leaderStartRef} r="3" fill="var(--ink)" />
            <circle ref={leaderEndRef} r="2.5" fill="var(--ink)" />
          </g>
        </svg>
      )}

      {/* Main Responsive Spatial Grid:
          - >= 1024px (lg): Collapsible 3 columns [Left Curatorial Index | Center Runway | Right 3D Inspector]
          - 700px..1023px (min-[700px]): 2 columns side-by-side at full height
          - < 700px: clean mobile stack */}
      <main
        className={`relative z-10 grid min-h-0 flex-1 grid-cols-1 min-[700px]:h-[calc(100vh-3.5rem)] min-[700px]:max-h-[calc(100vh-3.5rem)] min-[700px]:grid-cols-[minmax(0,1fr)_292px] min-[700px]:grid-rows-[minmax(0,1fr)] min-[700px]:overflow-hidden ${
          leftNavOpen
            ? 'lg:grid-cols-[224px_minmax(0,1fr)_372px] xl:grid-cols-[240px_minmax(0,1fr)_404px]'
            : 'lg:grid-cols-[minmax(0,1fr)_380px] xl:grid-cols-[minmax(0,1fr)_412px]'
        }`}
      >
        {/* Left Curatorial Shelf Index (Desktop >= 1024px, Collapsible) */}
        {leftNavOpen && (
          <aside
            style={{
              backgroundColor: 'var(--panel-translucent)',
              borderColor: 'var(--line)',
            }}
            className="hidden min-h-0 flex-col justify-between overflow-y-auto border-r px-3.5 py-4 backdrop-blur-md lg:flex"
          >
            <div className="space-y-4">
              {/* Group 1: Library Reading Status */}
              <div>
                <div className="ts-sidebar-label">
                  <span>馆藏进度</span>
                  <span className="font-mono-tabular opacity-75">{regularBooks.length}</span>
                </div>
                <nav className="space-y-0.5" aria-label="阅读状态分类">
                  {STATUS_FILTER_ITEMS.map((item) => {
                    const active = filter === item.key;
                    const count = countForBookFilter(item.key);
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        data-active={active}
                        onClick={() => switchFilter(item.key)}
                        className="ts-nav-item"
                      >
                        <span className="ts-nav-item__lead">
                          <Icon className="ts-nav-item__icon" />
                          <span className="truncate">{item.label}</span>
                        </span>
                        <span className="ts-nav-count">{count}</span>
                      </button>
                    );
                  })}
                </nav>
              </div>

              {/* Group 2: Format Shelves */}
              <div style={{ borderColor: 'var(--line)' }} className="border-t pt-3.5">
                <div className="ts-sidebar-label">
                  <span>文献载体</span>
                </div>
                <nav className="space-y-0.5" aria-label="书籍格式专架">
                  {FORMAT_FILTER_ITEMS.map((item) => {
                    const active = filter === item.key;
                    const count = countForBookFilter(item.key);
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        data-active={active}
                        onClick={() => switchFilter(item.key)}
                        className="ts-nav-item"
                      >
                        <span className="ts-nav-item__lead">
                          <Icon className="ts-nav-item__icon" />
                          <span className="truncate">{item.label}</span>
                        </span>
                        <span className="ts-nav-count">{count}</span>
                      </button>
                    );
                  })}
                </nav>
              </div>

              {/* Group 3: Dedicated Zotero Holographic Deck */}
              <div style={{ borderColor: 'var(--line)' }} className="border-t pt-3.5">
                <div className="ts-sidebar-label">
                  <span>学术殿堂</span>
                </div>
                <div className="ts-inspector-card p-2">
                  <button
                    type="button"
                    data-active={isZoteroView}
                    onClick={() => switchFilter('zotero')}
                    className="ts-nav-item"
                  >
                    <span className="ts-nav-item__lead">
                      <Sparkles
                        style={{ color: isZoteroView ? 'var(--accent)' : 'var(--accent-gold)' }}
                        className="h-3.5 w-3.5 shrink-0"
                      />
                      <span className="truncate font-medium">Zotero 论文专架</span>
                    </span>
                    <span className="ts-badge ts-badge--accent h-[19px] px-1.5 text-[10.5px]">
                      {zoteroPapers.length}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      switchFilter('zotero');
                      setZoteroSyncOpen(true);
                    }}
                    className="ts-btn ts-btn--subtle mt-1.5 h-[30px] w-full text-[11.5px]"
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span>同步本机 Zotero</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Footer: Tactile Shortcut & Gesture Guide */}
            <div className="ts-inspector-card mt-4 space-y-2.5 p-3 text-[11px] leading-relaxed">
              <div className="flex items-center justify-between">
                <span style={{ color: 'var(--ink-secondary)' }} className="font-semibold">
                  {isZoteroView ? '全息卡组导览' : '空间交互导览'}
                </span>
                <span style={{ color: 'var(--muted)' }} className="font-mono-tabular text-[10px]">
                  KEYMAP
                </span>
              </div>
              <div
                style={{ color: 'var(--muted)' }}
                className="grid grid-cols-2 gap-x-2 gap-y-1.5 text-[11px]"
              >
                <span className="flex items-center justify-between">
                  <span>方向选书</span>
                  <kbd className="ts-kbd">↑↓</kbd>
                </span>
                <span className="flex items-center justify-between">
                  <span>打开阅读</span>
                  <kbd className="ts-kbd">↵</kbd>
                </span>
                <span className="flex items-center justify-between">
                  <span>切换视图</span>
                  <kbd className="ts-kbd">~</kbd>
                </span>
                <span className="flex items-center justify-between">
                  <span>收起边栏</span>
                  <kbd className="ts-kbd">[</kbd>
                </span>
              </div>
              <p style={{ color: 'var(--muted)' }} className="border-t border-[var(--line)] pt-2">
                {isZoteroView
                  ? '自动提取中科院分区、JCR、CCF 与 IF 铸造全息卡面，双击直达原文。'
                  : '滚轮穿梭透视书排，单击原位立起并联动右侧 3D 展台，双击翻阅。'}
              </p>
            </div>
          </aside>
        )}

        {/* Center Spatial Viewport */}
        <section
          ref={runwaySectionRef}
          className="relative flex h-full min-h-0 min-w-0 flex-1 flex-col items-center justify-center overflow-hidden px-3 sm:px-5"
        >
          <SpatialMargin3D
            mode={mode}
            scrollRowPosRef={currentRowRef}
            backdropTheme={backdropTheme}
            accentColor={selectedBook?.accentColor}
            grade={grade}
          />

          {/* Compact Single-Row Filter Bar below lg (< 1024px):
              Takes only 40px height instead of 9 sprawling buttons so the 3D runway never gets crushed! */}
          <div className="mobile-top-filters z-30 flex w-full shrink-0 items-center gap-2 pt-2.5 pb-1 lg:hidden">
            <select
              aria-label="选择书架分类"
              value={filter}
              onChange={(e) => switchFilter(e.target.value as ShelfFilter)}
              style={{ height: '32px', width: 'auto', minWidth: '148px' }}
              className="ts-select text-[12px] font-medium"
            >
              {BOOK_FILTER_ITEMS.map((item) => (
                <option key={item.key} value={item.key}>
                  {item.label} ({countForBookFilter(item.key)})
                </option>
              ))}
              <option value="zotero">★ Zotero 论文 ({zoteroPapers.length})</option>
            </select>

            <div className="relative flex min-w-0 flex-1 items-center md:hidden">
              <Search
                style={{ color: 'var(--muted)' }}
                className="pointer-events-none absolute left-2.5 h-3.5 w-3.5"
              />
              <input
                type="search"
                aria-label="搜索书名或作者"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  targetRowRef.current = 0;
                }}
                placeholder={isZoteroView ? '搜索论文或期刊...' : '搜索书名或作者...'}
                style={{ height: '32px', paddingLeft: '28px' }}
                className="ts-input text-[12px]"
              />
            </div>
          </div>

          {/* Zotero Sub-Filter Capsule Bar */}
          {isZoteroView && (
            <div className="z-30 mt-2 flex w-full max-w-2xl flex-wrap items-center justify-center gap-1.5 px-2">
              <div className="ts-seg" role="group" aria-label="论文分区筛选">
                {(
                  [
                    { key: 'all', label: '全部论文' },
                    { key: 'top-cas1', label: '★ 1区 / TOP' },
                    { key: 'q1-ccfa', label: 'Q1 / CCF-A' },
                  ] as { key: ZoteroSubFilter; label: string }[]
                ).map((pill) => (
                  <button
                    key={pill.key}
                    type="button"
                    data-active={zoteroSubFilter === pill.key}
                    onClick={() => {
                      setZoteroSubFilter(pill.key);
                      targetRowRef.current = 0;
                    }}
                    className="ts-seg__item"
                  >
                    {pill.label}
                  </button>
                ))}
              </div>

              {zoteroCollectionNames.map((colName) => {
                const colKey: ZoteroSubFilter = `col:${colName}`;
                const active = zoteroSubFilter === colKey;
                return (
                  <button
                    key={colKey}
                    type="button"
                    onClick={() => {
                      setZoteroSubFilter(colKey);
                      targetRowRef.current = 0;
                    }}
                    className={`ts-btn ts-btn--sm ${
                      active ? 'ts-btn--primary' : 'ts-btn--secondary'
                    }`}
                  >
                    {colName}
                  </button>
                );
              })}

              {hasRealZoteroPapers && hasSampleZoteroPapers && (
                <button
                  type="button"
                  onClick={onRemoveZoteroSamples}
                  className="ts-btn ts-btn--sm ts-btn--subtle"
                >
                  移除示例卡
                </button>
              )}
            </div>
          )}

          {filteredBooks.length === 0 ? (
            <div className="ts-card relative z-20 my-auto flex max-w-sm flex-col items-center p-8 text-center backdrop-blur-sm">
              <BookOpen style={{ color: 'var(--accent)' }} className="mb-3 h-8 w-8 opacity-80" />
              <h2 className="text-[15px] font-semibold">
                {isZoteroView ? '当前筛选下暂无论文卡牌' : '当前分类暂无藏书'}
              </h2>
              <p
                style={{ color: 'var(--muted)' }}
                className="mt-1.5 text-[12.5px] leading-relaxed"
              >
                {isZoteroView
                  ? '点击「同步 Zotero」可连接桌面端 Zotero 增量生成全息学术决斗卡。'
                  : '支持拖入或点击右上角导入本地 EPUB、PDF、TXT、Markdown 电子书。'}
              </p>
              <button
                type="button"
                onClick={() =>
                  isZoteroView ? setZoteroSyncOpen(true) : fileInputRef.current?.click()
                }
                className="ts-btn ts-btn--primary mt-5"
              >
                {isZoteroView ? '同步本机 Zotero' : '选择本地书籍导入'}
              </button>
            </div>
          ) : is3D ? (
            /* ================= 3D CONVERGING PERSPECTIVE RUNWAY ================= */
            <div className="relative z-20 flex min-h-0 flex-1 w-full items-center justify-center overflow-hidden">
              {/* Soft Horizon Glow */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-2 left-1/2 z-10 h-20 w-72 -translate-x-1/2 opacity-50"
                style={{
                  background: `radial-gradient(ellipse at 50% 0%, ${selectedBook?.accentColor ?? '#D8A46F'}55 0%, transparent 72%)`,
                }}
              />

              {/* Top & Bottom Atmospheric Vignettes */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 z-10 h-32"
                style={{ background: 'var(--runway-vignette-top)' }}
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-24"
                style={{ background: 'var(--runway-vignette-bottom)' }}
              />

              <div
                className="relative flex h-full w-[82%] max-w-[490px] items-center justify-center xl:w-full xl:max-w-[512px]"
                style={{ perspective: '1360px', perspectiveOrigin: '50% 21%' }}
              >
                <div
                  className="relative h-[680px] w-full"
                  style={{
                    transform: 'rotateX(47deg) translateY(20px)',
                    transformStyle: 'preserve-3d',
                  }}
                >
                  {/* Warm Converging Runway Deck & Illuminated Perspective Rails */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-[-520px] bottom-[-520px] border-x-2"
                    style={{
                      borderColor: isZoteroView
                        ? 'rgba(234, 184, 105, 0.54)'
                        : grade === 'light'
                          ? 'rgba(138, 92, 52, 0.38)'
                          : backdropTheme === 'davinci'
                            ? 'rgba(224, 138, 95, 0.5)'
                            : `${selectedBook?.accentColor ?? '#38BDF8'}66`,
                      boxShadow:
                        grade === 'light'
                          ? 'inset 0 0 70px rgba(166, 114, 68, 0.14), 0 0 40px rgba(166, 114, 68, 0.1)'
                          : backdropTheme === 'davinci' || backdropTheme === 'amber'
                            ? 'inset 0 0 80px rgba(212, 163, 115, 0.2), 0 0 52px rgba(212, 163, 115, 0.15)'
                            : `inset 0 0 80px ${selectedBook?.accentColor ?? '#38BDF8'}24, 0 0 52px ${selectedBook?.accentColor ?? '#38BDF8'}20`,
                      background:
                        grade === 'light'
                          ? `
                            repeating-linear-gradient(0deg, var(--runway-rail) 0px, var(--runway-rail) 1px, transparent 1px, transparent 44px),
                            repeating-linear-gradient(90deg, var(--runway-rail) 0px, var(--runway-rail) 1px, transparent 1px, transparent 44px),
                            linear-gradient(180deg, rgba(235, 224, 204, 0.25) 0%, rgba(230, 218, 196, 0.72) 40%, rgba(220, 206, 182, 0.78) 76%, rgba(235, 224, 204, 0.25) 100%)
                          `
                          : backdropTheme === 'davinci' || backdropTheme === 'amber'
                            ? `
                              repeating-linear-gradient(0deg, var(--runway-rail) 0px, var(--runway-rail) 1px, transparent 1px, transparent 44px),
                              repeating-linear-gradient(90deg, var(--runway-rail) 0px, var(--runway-rail) 1px, transparent 1px, transparent 44px),
                              linear-gradient(180deg, rgba(52, 36, 24, 0.18) 0%, rgba(56, 38, 25, 0.62) 38%, rgba(36, 24, 16, 0.72) 75%, rgba(24, 16, 11, 0.24) 100%)
                            `
                            : `
                              repeating-linear-gradient(0deg, rgba(255,255,255,0.05) 0px, rgba(255,255,255,0.05) 1px, transparent 1px, transparent 44px),
                              repeating-linear-gradient(90deg, rgba(255,255,255,0.035) 0px, rgba(255,255,255,0.035) 1px, transparent 1px, transparent 44px),
                              linear-gradient(180deg, rgba(15, 28, 56, 0.15) 0%, rgba(18, 35, 68, 0.6) 38%, rgba(12, 24, 48, 0.7) 75%, rgba(10, 18, 36, 0.24) 100%)
                            `,
                    }}
                  />

                  <div
                    ref={runwayTrackRef}
                    className="absolute inset-x-0 top-0 will-change-transform"
                    style={{
                      transform: `translate3d(0px, ${(
                        216 -
                        currentRowRef.current * ROW_PITCH
                      ).toFixed(2)}px, 0px)`,
                      transformStyle: 'preserve-3d',
                    }}
                  >
                    {rows.map((rowBooks, rowIdx) => {
                      const staticRowY = rowIdx * ROW_PITCH;
                      const isCurrentRow = rowIdx === selectedRowIndex;

                      return (
                        <div
                          key={`row-${rowIdx}`}
                          ref={(el) => {
                            if (el) rowDomRefs.current.set(rowIdx, el);
                            else rowDomRefs.current.delete(rowIdx);
                          }}
                          className="absolute inset-x-4 sm:inset-x-5"
                          style={{
                            top: 0,
                            zIndex: isCurrentRow ? 40 : rowIdx + 1,
                            transform: `translate3d(0px, ${staticRowY}px, 0px)`,
                            transformStyle: 'preserve-3d',
                          }}
                        >
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute -inset-x-5 -bottom-4 -top-4 border-b"
                            style={{
                              borderColor: 'var(--line)',
                              background: isCurrentRow
                                ? `linear-gradient(90deg, transparent 0%, ${selectedBook?.accentColor ?? '#D8A46F'}1A 50%, transparent 100%)`
                                : 'transparent',
                            }}
                          />

                          <div
                            className="grid grid-cols-3 gap-3 sm:gap-5"
                            style={{ transformStyle: 'preserve-3d' }}
                          >
                            {rowBooks.map((book, colIdx) => {
                              const globalIdx = rowIdx * RUNWAY_COLS + colIdx;
                              const isSelected = selectedBook?.id === book.id;
                              return (
                                <RunwayBookSlot
                                  key={book.id}
                                  book={book}
                                  index={globalIdx}
                                  coverUrl={coverUrls[book.id]}
                                  isSelected={isSelected}
                                  isScrollingRef={isScrollingRef}
                                  anchorRef={isSelected ? activeBookAnchorRef : undefined}
                                  onSelect={() => {
                                    if (touchDraggedRef.current) return;
                                    if (isMobile && isSelected) {
                                      onOpenReader(book);
                                      return;
                                    }
                                    targetRowRef.current = rowIdx;
                                    onSelectBook(book.id);
                                  }}
                                  onOpenReader={() => onOpenReader(book)}
                                  onOpenInZotero={
                                    isZoteroPaper(book) ? () => openBookInZotero(book) : undefined
                                  }
                                />
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Sleek Row Scrubber Dock */}
              <div
                style={{
                  backgroundColor: 'var(--header-translucent)',
                  borderColor: 'var(--line-strong)',
                  color: 'var(--ink-secondary)',
                }}
                className={`font-mono-tabular absolute left-1/2 z-30 flex -translate-x-1/2 items-center gap-3 whitespace-nowrap rounded-[6px] border px-3.5 py-1.5 text-[11px] shadow-md backdrop-blur-md ${
                  selectedBook ? 'bottom-[78px] min-[700px]:bottom-3' : 'bottom-3'
                }`}
              >
                <span ref={rowReadoutRef}>
                  第 {String(selectedRowIndex + 1).padStart(2, '0')} /{' '}
                  {String(Math.max(1, rows.length)).padStart(2, '0')} 排
                </span>
                {rows.length > 1 && (
                  <input
                    ref={scrubberRef}
                    type="range"
                    min={0}
                    max={Math.max(0, rows.length - 1)}
                    step={0.02}
                    defaultValue={selectedRowIndex}
                    onChange={(e) => {
                      targetRowRef.current = Number(e.target.value);
                    }}
                    aria-label="书架连续滑动条"
                    className="ts-range w-24 sm:w-28"
                  />
                )}
                <span style={{ color: 'var(--muted)' }} className="hidden sm:inline">
                  共 {filteredBooks.length} {isZoteroView ? '篇' : '册'}
                </span>
              </div>
            </div>
          ) : (
            /* ================= 2D CURATORIAL SHELF GRID ================= */
            <div className="relative z-20 min-h-0 w-full max-w-4xl flex-1 overflow-y-auto py-4 pr-1 pb-24 min-[700px]:py-5 min-[700px]:pb-6">
              <div
                style={{ color: 'var(--muted)' }}
                className="mb-4 flex items-center justify-between text-[12px]"
              >
                <span>
                  共 {filteredBooks.length} {isZoteroView ? '张文献卡牌' : '册藏书'}
                </span>
                <span className="hidden min-[700px]:inline">单击检视立体封面 · 双击进入阅读</span>
                <span className="min-[700px]:hidden">点选书籍 · 再次轻点直接阅读</span>
              </div>
              <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4">
                {filteredBooks.map((book) => {
                  const isSelected = selectedBook?.id === book.id;
                  const thumbUrl = coverUrls[book.id];
                  const isCard = isZoteroPaper(book);
                  return (
                    <div
                      key={book.id}
                      tabIndex={0}
                      data-selected={isSelected}
                      onClick={() => {
                        if (isMobile && isSelected) {
                          onOpenReader(book);
                          return;
                        }
                        onSelectBook(book.id);
                      }}
                      onDoubleClick={() => onOpenReader(book)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') onOpenReader(book);
                        if (e.key === ' ') {
                          e.preventDefault();
                          onSelectBook(book.id);
                        }
                      }}
                      className="ts-card flex cursor-pointer flex-col p-3 backdrop-blur-[2px]"
                    >
                      <div className="ts-cover-frame aspect-[1/1.42] w-full">
                        {thumbUrl ? (
                          <img src={thumbUrl} alt={book.title} loading="lazy" />
                        ) : (
                          <div className="font-editorial flex h-full items-center justify-center p-4 text-center text-sm font-semibold text-[#f5ede0]">
                            {book.title}
                          </div>
                        )}
                      </div>
                      <h3 className="font-editorial mt-2.5 truncate text-[13.5px] font-semibold">
                        {book.title}
                      </h3>
                      <div
                        style={{ color: 'var(--muted)' }}
                        className="mt-1 flex items-center justify-between text-[11.5px]"
                      >
                        <span className="truncate pr-2">
                          {isCard ? book.zotero?.publicationTitle || book.author : book.author}
                        </span>
                        <span className="font-mono-tabular shrink-0 text-[11px]">
                          {isCard && typeof book.zotero?.impactFactor === 'number'
                            ? `IF ${book.zotero.impactFactor}`
                            : `${Math.round(book.progress.percentage)}%`}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          {/* Mobile Single-Handed Curatorial Book Dock (< 700px only; Desktop untouched) */}
          {selectedBook && (
            <div className="mobile-dock-bar safe-bottom absolute inset-x-3 bottom-2.5 z-30 min-[700px]:hidden">
              <div
                style={{
                  backgroundColor: 'var(--header-translucent)',
                  borderColor: 'var(--line-strong)',
                  boxShadow: '0 14px 32px rgba(0, 0, 0, 0.38)',
                }}
                className="flex items-center gap-2.5 rounded-[12px] border p-2 backdrop-blur-lg"
              >
                <button
                  type="button"
                  onClick={() => setMobileInspectorOpen(true)}
                  className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                >
                  <div className="ts-cover-frame h-11 w-8 shrink-0 rounded-[4px]">
                    {coverUrls[selectedBook.id] ? (
                      <img src={coverUrls[selectedBook.id]} alt="" />
                    ) : (
                      <div className="font-editorial flex h-full items-center justify-center text-[9px] text-white">
                        書
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-editorial truncate text-[13.5px] font-semibold">
                      {selectedBook.title}
                    </div>
                    <div
                      style={{ color: 'var(--muted)' }}
                      className="font-mono-tabular mt-0.5 flex items-center gap-1.5 text-[10.5px]"
                    >
                      <span className="truncate">{selectedBook.author}</span>
                      <span>·</span>
                      <span style={{ color: 'var(--accent)' }}>
                        {Math.round(selectedBook.progress.percentage)}%
                      </span>
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setMobileInspectorOpen(true)}
                  className="ts-btn ts-btn--secondary h-9 shrink-0 px-2.5 text-[12px]"
                >
                  <Layers className="h-3.5 w-3.5" />
                  <span>3D 展台</span>
                </button>

                <button
                  type="button"
                  onClick={() => onOpenReader(selectedBook)}
                  className={`ts-btn h-9 shrink-0 px-3.5 text-[12.5px] font-semibold ${
                    selectedIsZotero ? 'ts-btn--gold' : 'ts-btn--primary'
                  }`}
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  <span>{selectedBook.progress.percentage > 0 ? '续读' : '阅读'}</span>
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Right Curatorial Column: Unboxed 3D Pedestal Stage & Book Inspector (Desktop >= 700px) */}
        <aside
          style={{
            backgroundColor: 'var(--panel-translucent)',
            borderColor: 'var(--line)',
          }}
          className="relative hidden min-h-0 flex-col justify-between gap-3 overflow-y-auto border-l px-4 py-4 backdrop-blur-md min-[700px]:flex lg:px-5 lg:py-4.5"
        >
          {selectedBook ? (
            <>
              {/* Top Curatorial Inspector Bar */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className={`ts-badge ${selectedIsZotero ? 'ts-badge--accent' : ''}`}>
                    {selectedIsZotero && selectedBook.zotero
                      ? RARITY_CONFIG[selectedBook.zotero.rarity].shortLabel
                      : selectedBook.format.toUpperCase()}
                  </span>
                  <span
                    style={{ color: 'var(--muted)' }}
                    className="font-mono-tabular truncate text-[11px]"
                  >
                    {selectedIsZotero && selectedBook.zotero?.year
                      ? selectedBook.zotero.year
                      : formatFileSize(selectedBook.fileSize)}
                  </span>
                </div>

                <div
                  style={{ borderColor: 'var(--line)', backgroundColor: 'var(--card)' }}
                  className="flex shrink-0 items-center gap-0.5 rounded-[7px] border p-0.5"
                >
                  <button
                    type="button"
                    aria-label={selectedIsZotero ? '自定义论文卡图' : '自定义封面图片'}
                    title={
                      selectedIsZotero
                        ? selectedBook.hasCustomCover
                          ? '更换自定义卡图'
                          : '上传自定义论文卡图'
                        : selectedBook.hasCustomCover
                          ? '更换自定义封面'
                          : '上传自定义封面'
                    }
                    onClick={() => coverInputRef.current?.click()}
                    className="ts-icon-btn h-7 w-7"
                  >
                    <ImagePlus className="h-3.5 w-3.5" />
                  </button>
                  {selectedBook.hasCustomCover && (
                    <button
                      type="button"
                      aria-label="恢复默认封面"
                      title="恢复默认封面"
                      onClick={() => onRestoreOriginalCover(selectedBook)}
                      className="ts-icon-btn h-7 w-7"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label={selectedIsZotero ? '编辑文献信息' : '编辑书籍信息'}
                    title={selectedIsZotero ? '编辑论文分区与影响因子' : '修改书名与作者'}
                    onClick={() => openEditModal(selectedBook)}
                    className="ts-icon-btn h-7 w-7"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="从本地书架移除"
                    title="从本地书架移除"
                    onClick={() => onDeleteBook(selectedBook)}
                    className="ts-icon-btn ts-icon-btn--danger h-7 w-7"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Unboxed Open-Air 3D Pedestal Stage with Ambient Gallery Halo */}
              <div
                ref={stageAnchorRef}
                className="relative my-auto h-[220px] w-full shrink-0 min-[700px]:h-[238px] lg:h-[308px] xl:h-[336px]"
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-4 rounded-full opacity-55"
                  style={{
                    background: `radial-gradient(circle at 50% 54%, ${selectedBook.accentColor}2E 0%, transparent 68%)`,
                  }}
                />
                {selectedIsZotero ? (
                  <PaperDuelCard3D
                    book={selectedBook}
                    coverUrl={coverUrls[selectedBook.id] ?? null}
                  />
                ) : (
                  <Book3DStage
                    book={selectedBook}
                    coverUrl={coverUrls[selectedBook.id] ?? null}
                  />
                )}
              </div>

              {/* Museum Placard & Reading Telemetry */}
              <div
                style={{ borderColor: 'var(--line)' }}
                className="space-y-3 border-t pt-3.5"
              >
                <div>
                  <h2 className="font-editorial line-clamp-2 text-[18px] font-bold leading-[1.34] tracking-[0.01em] lg:text-[19.5px]">
                    {selectedBook.title}
                  </h2>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <p
                      style={{ color: 'var(--ink-secondary)' }}
                      className="truncate text-[12.5px] font-medium"
                    >
                      {selectedBook.author}
                    </p>
                    {!selectedIsZotero && (
                      <span
                        style={{ color: 'var(--muted)' }}
                        className="font-mono-tabular shrink-0 text-[11px]"
                      >
                        {selectedBook.metricLabel}
                      </span>
                    )}
                  </div>

                  {selectedIsZotero && selectedBook.zotero && (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {selectedBook.zotero.publicationTitle && (
                        <span className="ts-badge">
                          {selectedBook.zotero.publicationTitle}
                        </span>
                      )}
                      {selectedBook.zotero.quartile && (
                        <span className="ts-badge ts-badge--accent">
                          ★ {selectedBook.zotero.quartile}
                        </span>
                      )}
                      {typeof selectedBook.zotero.impactFactor === 'number' && (
                        <span className="ts-badge">
                          IF {selectedBook.zotero.impactFactor.toFixed(1)}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Inset Progress & Status Telemetry Card */}
                <div className="ts-inspector-card space-y-2.5 p-3">
                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-[11.5px]">
                      <span style={{ color: 'var(--muted)' }} className="font-medium">
                        阅读进度
                      </span>
                      <span
                        style={{ color: 'var(--ink)' }}
                        className="font-mono-tabular font-semibold"
                      >
                        {selectedIsZotero && selectedBook.progress.pdfPage > 1
                          ? `P.${selectedBook.progress.pdfPage} · ${Math.round(selectedBook.progress.percentage)}%`
                          : `${Math.round(selectedBook.progress.percentage)}%`}
                      </span>
                    </div>
                    <div
                      style={{ backgroundColor: 'var(--line)' }}
                      className="h-1.5 w-full overflow-hidden rounded-full"
                    >
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.min(100, Math.max(2, selectedBook.progress.percentage))}%`,
                          backgroundColor: selectedBook.accentColor,
                        }}
                      />
                    </div>
                  </div>

                  <div
                    className="ts-seg grid w-full grid-cols-3"
                    role="group"
                    aria-label="阅读状态"
                  >
                    {(
                      [
                        { key: 'unread', label: '未读', icon: Clock },
                        { key: 'reading', label: '在读', icon: BookOpen },
                        { key: 'finished', label: '已读', icon: CheckCircle2 },
                      ] as { key: BookStatus; label: string; icon: typeof Clock }[]
                    ).map(({ key, label, icon: Icon }) => (
                      <button
                        key={key}
                        type="button"
                        data-active={selectedBook.status === key}
                        onClick={() => onUpdateMeta(selectedBook.id, { status: key })}
                        className="ts-seg__item w-full"
                      >
                        <Icon className="h-3 w-3" />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Primary & Secondary Actions */}
                <div className="space-y-2">
                  {selectedIsZotero && selectedBook.zotero ? (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenReader(selectedBook)}
                        className="ts-btn ts-btn--gold ts-btn--lg w-full"
                      >
                        <BookOpen className="h-4 w-4" />
                        <span>
                          {selectedBook.progress.percentage > 0 ? '继续阅读' : '网页阅读'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => openBookInZotero(selectedBook)}
                        title={`通过 zotero:// 唤醒桌面 Zotero 并跳转至第 ${selectedBook.progress.pdfPage || 1} 页`}
                        className="ts-btn ts-btn--secondary ts-btn--lg w-full"
                      >
                        <ExternalLink className="h-4 w-4" />
                        <span>Zotero 打开</span>
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onOpenReader(selectedBook)}
                      className="ts-btn ts-btn--primary ts-btn--lg w-full"
                    >
                      <BookOpen className="h-4 w-4" />
                      <span>
                        {selectedBook.progress.percentage > 0 ? '继续阅读' : '开始阅读'}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div
              style={{ color: 'var(--muted)' }}
              className="my-auto text-center text-[12.5px] leading-relaxed"
            >
              导入或选择一册藏书后，此处将立体呈现 3D 精装封面或全息文献卡。
            </div>
          )}
        </aside>
      </main>

      {/* Mobile 3D Pedestal & Inspector Bottom Sheet (< 700px only) */}
      {isMobile && mobileInspectorOpen && selectedBook && (
        <div className="fixed inset-0 z-40 flex flex-col justify-end min-[700px]:hidden">
          <div
            style={{ backgroundColor: 'var(--backdrop-scrim)' }}
            className="fixed inset-0 backdrop-blur-[3px]"
            onClick={() => setMobileInspectorOpen(false)}
          />
          <div
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--line-strong)',
              color: 'var(--ink)',
            }}
            className="ts-mobile-sheet safe-bottom relative z-10 flex max-h-[88dvh] flex-col overflow-y-auto rounded-t-[18px] border-t px-4 pt-3 pb-5 shadow-2xl"
          >
            <div
              style={{ backgroundColor: 'var(--line-strong)' }}
              className="mx-auto mb-2.5 h-1 w-10 shrink-0 rounded-full"
            />
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className={`ts-badge ${selectedIsZotero ? 'ts-badge--accent' : ''}`}>
                  {selectedIsZotero && selectedBook.zotero
                    ? RARITY_CONFIG[selectedBook.zotero.rarity].shortLabel
                    : selectedBook.format.toUpperCase()}
                </span>
                <span
                  style={{ color: 'var(--muted)' }}
                  className="font-mono-tabular text-[11px]"
                >
                  {selectedIsZotero && selectedBook.zotero?.year
                    ? selectedBook.zotero.year
                    : formatFileSize(selectedBook.fileSize)}
                </span>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="自定义封面"
                  onClick={() => coverInputRef.current?.click()}
                  className="ts-icon-btn h-8 w-8"
                >
                  <ImagePlus className="h-4 w-4" />
                </button>
                {selectedBook.hasCustomCover && (
                  <button
                    type="button"
                    aria-label="恢复默认封面"
                    onClick={() => onRestoreOriginalCover(selectedBook)}
                    className="ts-icon-btn h-8 w-8"
                  >
                    <RotateCcw className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  aria-label="编辑信息"
                  onClick={() => {
                    setMobileInspectorOpen(false);
                    openEditModal(selectedBook);
                  }}
                  className="ts-icon-btn h-8 w-8"
                >
                  <Edit3 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="移除藏书"
                  onClick={() => {
                    setMobileInspectorOpen(false);
                    onDeleteBook(selectedBook);
                  }}
                  className="ts-icon-btn ts-icon-btn--danger h-8 w-8"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="关闭展台"
                  onClick={() => setMobileInspectorOpen(false)}
                  className="ts-icon-btn h-8 w-8"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="relative my-1 h-[228px] w-full shrink-0">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-4 rounded-full opacity-55"
                style={{
                  background: `radial-gradient(circle at 50% 54%, ${selectedBook.accentColor}2E 0%, transparent 68%)`,
                }}
              />
              {selectedIsZotero ? (
                <PaperDuelCard3D
                  book={selectedBook}
                  coverUrl={coverUrls[selectedBook.id] ?? null}
                />
              ) : (
                <Book3DStage
                  book={selectedBook}
                  coverUrl={coverUrls[selectedBook.id] ?? null}
                />
              )}
            </div>

            <div className="space-y-3">
              <div>
                <h2 className="font-editorial line-clamp-2 text-[18px] font-bold leading-[1.34]">
                  {selectedBook.title}
                </h2>
                <p
                  style={{ color: 'var(--ink-secondary)' }}
                  className="mt-1 truncate text-[12.5px]"
                >
                  {selectedBook.author}
                </p>
              </div>

              <div className="ts-inspector-card space-y-2.5 p-3">
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-[11.5px]">
                    <span style={{ color: 'var(--muted)' }}>阅读进度</span>
                    <span className="font-mono-tabular font-semibold">
                      {Math.round(selectedBook.progress.percentage)}%
                    </span>
                  </div>
                  <div
                    style={{ backgroundColor: 'var(--line)' }}
                    className="h-1.5 w-full overflow-hidden rounded-full"
                  >
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${Math.min(100, Math.max(2, selectedBook.progress.percentage))}%`,
                        backgroundColor: selectedBook.accentColor,
                      }}
                    />
                  </div>
                </div>

                <div className="ts-seg grid w-full grid-cols-3" role="group" aria-label="阅读状态">
                  {(
                    [
                      { key: 'unread', label: '未读', icon: Clock },
                      { key: 'reading', label: '在读', icon: BookOpen },
                      { key: 'finished', label: '已读', icon: CheckCircle2 },
                    ] as { key: BookStatus; label: string; icon: typeof Clock }[]
                  ).map(({ key, label, icon: Icon }) => (
                    <button
                      key={key}
                      type="button"
                      data-active={selectedBook.status === key}
                      onClick={() => onUpdateMeta(selectedBook.id, { status: key })}
                      className="ts-seg__item w-full"
                    >
                      <Icon className="h-3 w-3" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setMobileInspectorOpen(false);
                  onOpenReader(selectedBook);
                }}
                className={`ts-btn ts-btn--lg w-full ${
                  selectedIsZotero ? 'ts-btn--gold' : 'ts-btn--primary'
                }`}
              >
                <BookOpen className="h-4 w-4" />
                <span>{selectedBook.progress.percentage > 0 ? '继续阅读' : '开始阅读'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Drag-and-Drop Overlay */}
      {isDraggingOver && (
        <div
          style={{
            backgroundColor: 'var(--backdrop-scrim)',
            borderColor: 'var(--accent)',
            color: 'var(--ink)',
          }}
          className="pointer-events-none fixed inset-4 z-50 flex flex-col items-center justify-center rounded-[14px] border-2 border-dashed backdrop-blur-sm"
        >
          <div
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--line-strong)' }}
            className="flex flex-col items-center rounded-[12px] border px-8 py-6 shadow-2xl"
          >
            <Plus className="mb-2 h-8 w-8" />
            <p className="text-[15px] font-semibold">松开鼠标导入电子书</p>
            <p style={{ color: 'var(--muted)' }} className="mt-1 text-[12.5px]">
              支持 EPUB · PDF · TXT · Markdown
            </p>
          </div>
        </div>
      )}

      {/* Zotero Local Sync Modal */}
      <ZoteroSyncModal
        open={zoteroSyncOpen}
        hasSamplePapers={hasSampleZoteroPapers}
        onClose={() => setZoteroSyncOpen(false)}
        onSyncItems={onSyncZoteroItems}
        onRemoveSamplePapers={onRemoveZoteroSamples}
      />

      {/* Metadata & Quartile Edit Modal */}
      {editingBook && (
        <div
          className="ts-modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditingBook(null);
          }}
        >
          <form
            onSubmit={saveEditModal}
            className="ts-modal max-w-md p-6"
            aria-labelledby="edit-modal-title"
          >
            <div className="flex items-center justify-between">
              <h3 id="edit-modal-title" className="text-[15px] font-semibold">
                {isZoteroPaper(editingBook) ? '编辑文献卡牌与罕贵度指标' : '编辑书籍信息'}
              </h3>
              <button
                type="button"
                aria-label="关闭编辑弹窗"
                onClick={() => setEditingBook(null)}
                className="ts-icon-btn"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3.5">
              <div>
                <label
                  htmlFor="edit-title"
                  style={{ color: 'var(--ink-secondary)' }}
                  className="mb-1.5 block text-[12.5px] font-medium"
                >
                  {isZoteroPaper(editingBook) ? '论文标题' : '书名'}
                </label>
                <input
                  id="edit-title"
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="ts-input"
                />
              </div>

              <div>
                <label
                  htmlFor="edit-author"
                  style={{ color: 'var(--ink-secondary)' }}
                  className="mb-1.5 block text-[12.5px] font-medium"
                >
                  作者
                </label>
                <input
                  id="edit-author"
                  type="text"
                  value={editAuthor}
                  onChange={(e) => setEditAuthor(e.target.value)}
                  className="ts-input"
                />
              </div>

              {isZoteroPaper(editingBook) && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="edit-venue"
                        style={{ color: 'var(--ink-secondary)' }}
                        className="mb-1.5 block text-[12.5px] font-medium"
                      >
                        期刊 / 会议简称
                      </label>
                      <input
                        id="edit-venue"
                        type="text"
                        value={editVenue}
                        onChange={(e) => setEditVenue(e.target.value)}
                        placeholder="如 Nature / CVPR"
                        className="ts-input"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="edit-if"
                        style={{ color: 'var(--ink-secondary)' }}
                        className="mb-1.5 block text-[12.5px] font-medium"
                      >
                        影响因子 (IF)
                      </label>
                      <input
                        id="edit-if"
                        type="number"
                        step="0.1"
                        min="0"
                        value={editIf}
                        onChange={(e) => setEditIf(e.target.value)}
                        placeholder="如 64.8"
                        className="ts-input"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label
                        htmlFor="edit-cas"
                        style={{ color: 'var(--ink-secondary)' }}
                        className="mb-1.5 block text-[12.5px] font-medium"
                      >
                        中科院分区
                      </label>
                      <select
                        id="edit-cas"
                        value={editCas}
                        onChange={(e) => setEditCas(e.target.value)}
                        className="ts-select"
                      >
                        <option value="">无</option>
                        <option value="1区">1区</option>
                        <option value="2区">2区</option>
                        <option value="3区">3区</option>
                        <option value="4区">4区</option>
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="edit-jcr"
                        style={{ color: 'var(--ink-secondary)' }}
                        className="mb-1.5 block text-[12.5px] font-medium"
                      >
                        JCR 分区
                      </label>
                      <select
                        id="edit-jcr"
                        value={editJcr}
                        onChange={(e) => setEditJcr(e.target.value)}
                        className="ts-select"
                      >
                        <option value="">无</option>
                        <option value="Q1">Q1</option>
                        <option value="Q2">Q2</option>
                        <option value="Q3">Q3</option>
                        <option value="Q4">Q4</option>
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="edit-ccf"
                        style={{ color: 'var(--ink-secondary)' }}
                        className="mb-1.5 block text-[12.5px] font-medium"
                      >
                        CCF 等级
                      </label>
                      <select
                        id="edit-ccf"
                        value={editCcf}
                        onChange={(e) => setEditCcf(e.target.value)}
                        className="ts-select"
                      >
                        <option value="">无</option>
                        <option value="CCF-A">CCF-A</option>
                        <option value="CCF-B">CCF-B</option>
                        <option value="CCF-C">CCF-C</option>
                      </select>
                    </div>
                  </div>

                  <label
                    style={{ color: 'var(--ink-secondary)' }}
                    className="flex cursor-pointer items-center gap-2 pt-1 text-[12.5px]"
                  >
                    <input
                      type="checkbox"
                      checked={editIsTop}
                      onChange={(e) => setEditIsTop(e.target.checked)}
                      className="h-4 w-4 accent-[var(--accent)]"
                    />
                    <span>标记为 TOP 顶刊 / 顶会（解锁 ★6 鎏金全息闪膜）</span>
                  </label>
                </>
              )}
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingBook(null)}
                className="ts-btn ts-btn--secondary"
              >
                取消
              </button>
              <button type="submit" className="ts-btn ts-btn--primary">
                保存并刷新卡面
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
