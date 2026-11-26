import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Clock,
  Edit3,
  ExternalLink,
  ImagePlus,
  Layers,
  Palette,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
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
import type { BookMeta, BookStatus, ShelfFilter, ShelfMode } from '../types';
import { Book3DStage } from './Book3DStage';
import { PaperDuelCard3D } from './PaperDuelCard3D';
import { PolarBlueprintBg, type SpaceBackdropTheme } from './PolarBlueprintBg';
import { RunwayBookSlot } from './RunwayBookSlot';
import { SpatialMargin3D } from './SpatialMargin3D';
import { ZoteroSyncModal } from './ZoteroSyncModal';

interface ExpoBookshelfProps {
  books: BookMeta[];
  coverUrls: Record<string, string>;
  selectedId: string | null;
  mode: ShelfMode;
  importing: boolean;
  onSelectBook: (id: string) => void;
  onToggleMode: () => void;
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

const BOOK_FILTER_ITEMS: { key: ShelfFilter; code: string; label: string }[] = [
  { key: 'all', code: '01', label: '全部藏书' },
  { key: 'reading', code: '02', label: '正在阅读' },
  { key: 'unread', code: '03', label: '未读新书' },
  { key: 'finished', code: '04', label: '已读完结' },
  { key: 'epub', code: '05', label: 'EPUB 专架' },
  { key: 'pdf', code: '06', label: 'PDF 专架' },
  { key: 'txt', code: '07', label: 'TXT 专架' },
  { key: 'md', code: '08', label: 'Markdown' },
];

type ZoteroSubFilter = 'all' | 'top-cas1' | 'q1-ccfa' | `col:${string}`;

const RUNWAY_COLS = 3;
const ROW_PITCH = 264;
const BACKDROP_KEY = 'expo_3d_reader_backdrop_v2';

const BACKDROP_OPTIONS: { key: SpaceBackdropTheme; label: string }[] = [
  { key: 'davinci', label: '达芬奇手稿' },
  { key: 'cobalt', label: '星轨蓝图' },
  { key: 'aurora', label: '极光青空' },
  { key: 'amber', label: '暗金星盘' },
];

function formatFileSize(bytes: number): string {
  if (bytes <= 0) return 'ZOTERO LINK';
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
  importing,
  onSelectBook,
  onToggleMode,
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
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  // Edit Modal State (supports both regular books & Zotero academic quartile/IF fields)
  const [editingBook, setEditingBook] = useState<BookMeta | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editAuthor, setEditAuthor] = useState('');
  const [editVenue, setEditVenue] = useState('');
  const [editCas, setEditCas] = useState('');
  const [editJcr, setEditJcr] = useState('');
  const [editCcf, setEditCcf] = useState('');
  const [editIf, setEditIf] = useState('');
  const [editIsTop, setEditIsTop] = useState(false);

  // Single-Track GPU Runway Architecture
  const targetRowRef = useRef(0);
  const currentRowRef = useRef(0);
  const isScrollingRef = useRef(false);
  const wheelIdleTimerRef = useRef<number | null>(null);
  const runwayTrackRef = useRef<HTMLDivElement | null>(null);
  const rowDomRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const scrubberRef = useRef<HTMLInputElement | null>(null);
  const rowReadoutRef = useRef<HTMLSpanElement | null>(null);

  // Direct DOM refs for zero-React-render 120fps SVG Leader Line tracking
  const leaderSvgGroupRef = useRef<SVGGElement | null>(null);
  const leaderPathRef = useRef<SVGPathElement | null>(null);
  const leaderStartRef = useRef<SVGCircleElement | null>(null);
  const leaderEndRef = useRef<SVGCircleElement | null>(null);
  const leaderTextRef = useRef<SVGTextElement | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const runwaySectionRef = useRef<HTMLElement | null>(null);
  const activeBookAnchorRef = useRef<HTMLDivElement | null>(null);
  const stageAnchorRef = useRef<HTMLDivElement | null>(null);

  // Strictly partitioned regular books vs Zotero papers!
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

    // Regular shelves NEVER include `category === 'zotero'` items!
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

  // Strict Read-First, Write-Second 120fps GPU Compositor Loop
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

      let leaderData: {
        x1: number;
        y1: number;
        x2: number;
        y2: number;
      } | null = null;

      const highSpeedFlick = Math.abs(diff) > 0.35;
      const selectedNearViewport = !highSpeedFlick && Math.abs(selectedRowRef.current - cur) < 2.2;

      if (selectedNearViewport && window.innerWidth >= 1024) {
        const cardEl = activeBookAnchorRef.current;
        const stageEl = stageAnchorRef.current;
        if (cardEl && stageEl) {
          const cardRect = cardEl.getBoundingClientRect();
          const stageRect = stageEl.getBoundingClientRect();
          if (
            cardRect.width > 0 &&
            stageRect.width > 0 &&
            cardRect.bottom >= 86 &&
            cardRect.top <= window.innerHeight - 64
          ) {
            leaderData = {
              x1: Math.round(cardRect.right - 4),
              y1: Math.round(cardRect.top + cardRect.height * 0.42),
              x2: Math.round(stageRect.left + 8),
              y2: Math.round(stageRect.top + stageRect.height * 0.46),
            };
          }
        }
      }

      if (moving) {
        currentRowRef.current = cur;
        isScrollingRef.current = Math.abs(diff) > 0.025;

        if (runwayTrackRef.current) {
          const trackY = 232 - cur * ROW_PITCH;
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
            rowReadoutRef.current.textContent = `ROW ${String(activeRound + 1).padStart(
              2,
              '0'
            )} / ${String(Math.max(1, rowsCountRef.current)).padStart(2, '0')}`;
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
          const span = Math.max(40, x2 - x1);
          const bendStart = Math.round(x1 + span * 0.35);
          const bendEnd = Math.min(x2 - 28, bendStart + 28);
          const labelX = Math.round((bendEnd + x2) / 2);

          if (grp.style.opacity !== '1') grp.style.opacity = '1';
          leaderPathRef.current?.setAttribute(
            'd',
            `M ${x1} ${y1} L ${bendStart} ${y1} L ${bendEnd} ${y2} L ${x2} ${y2}`
          );
          leaderStartRef.current?.setAttribute('cx', String(x1));
          leaderStartRef.current?.setAttribute('cy', String(y1));
          leaderEndRef.current?.setAttribute('cx', String(x2));
          leaderEndRef.current?.setAttribute('cy', String(y2));
          if (leaderTextRef.current) {
            leaderTextRef.current.setAttribute('x', String(labelX));
            leaderTextRef.current.setAttribute('y', String(y2 - 8));
            leaderTextRef.current.style.opacity = x2 - bendEnd > 44 ? '1' : '0';
          }
        }
      }

      raf = requestAnimationFrame(tick);
    };

    if (runwayTrackRef.current) {
      runwayTrackRef.current.style.transform = `translate3d(0px, ${(
        232 -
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
        232 -
        currentRowRef.current * ROW_PITCH
      ).toFixed(2)}px, 0px)`;
    }
  }, [rows.length, mode]);

  // Keyboard 2D Spatial Navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (zoteroSyncOpen || editingBook) return;

      if (e.key === '`' || e.key === '~') {
        e.preventDefault();
        onToggleMode();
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
    const onWheel = (e: WheelEvent) => {
      if (mode !== '3d' || rows.length === 0) return;
      e.preventDefault();
      isScrollingRef.current = true;
      if (wheelIdleTimerRef.current) {
        window.clearTimeout(wheelIdleTimerRef.current);
      }
      wheelIdleTimerRef.current = window.setTimeout(() => {
        isScrollingRef.current = false;
      }, 140);

      const maxRow = Math.max(0, rows.length - 1);
      targetRowRef.current = Math.max(
        -0.25,
        Math.min(maxRow + 0.25, targetRowRef.current + e.deltaY * 0.0042)
      );
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', onWheel);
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

  const currentBackdropLabel =
    BACKDROP_OPTIONS.find((o) => o.key === backdropTheme)?.label ?? '达芬奇手稿';
  const is3D = mode === '3d';
  const isZoteroView = filter === 'zotero';
  const selectedIsZotero = Boolean(selectedBook && isZoteroPaper(selectedBook));

  return (
    <div
      className="relative flex min-h-screen w-screen flex-col overflow-x-hidden overflow-y-auto bg-[#1E150F] text-white lg:h-screen lg:overflow-hidden"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingOver(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDraggingOver(false);
      }}
      onDrop={handleDrop}
    >
      <PolarBlueprintBg
        mode={mode}
        scrollOffset={0}
        accentColor={selectedBook?.accentColor}
        backdropTheme={backdropTheme}
      />

      {/* Hidden File Inputs */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".epub,.pdf,.txt,.md,.markdown"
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

      {/* Top Navigation HUD */}
      <header className="relative z-30 flex h-16 shrink-0 items-center justify-between border-b border-white/12 bg-slate-950/45 px-5 backdrop-blur-md lg:px-8">
        <div className="flex items-center gap-3.5">
          <div className="font-editorial flex h-8 w-8 items-center justify-center rounded border border-amber-200/35 bg-amber-100/10 text-sm font-bold tracking-tight text-amber-100">
            書
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-editorial text-[15px] font-bold tracking-wide text-amber-50">
                Expo · 立体藏书阁
              </span>
              <span className="hidden rounded border border-amber-300/30 bg-amber-500/10 px-1.5 py-0.5 font-mono text-[10px] text-amber-200 sm:inline-block">
                {isZoteroView ? 'ZOTERO DUEL DECK' : 'CODEX EDITION'}
              </span>
            </div>
            <p className="hidden font-mono text-[10px] text-white/45 sm:block">
              {regularBooks.length} VOLUMES · {zoteroPapers.length} ZOTERO CARDS · 120FPS RUNWAY
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 sm:gap-3">
          <label className="relative hidden items-center md:flex">
            <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-white/40" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                targetRowRef.current = 0;
              }}
              placeholder={isZoteroView ? '搜索论文标题、学者或期刊...' : '搜索书名或作者...'}
              className="h-9 w-48 rounded-full border border-white/12 bg-white/5 pl-8 pr-3 text-xs text-white placeholder:text-white/35 focus:border-white/35 focus:bg-white/10 focus:outline-none lg:w-60"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-2.5 text-white/40 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </label>

          <button
            type="button"
            onClick={cycleBackdropTheme}
            className="hidden h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-amber-200/25 bg-white/[0.08] px-3 text-xs font-medium text-amber-100 transition hover:border-amber-200/50 hover:bg-white/15 sm:flex"
            title="切换空间背景风格（达芬奇手稿 / 星轨蓝图 / 极光青空 / 暗金星盘）"
          >
            <Palette className="h-3.5 w-3.5 text-amber-300" />
            <span>{currentBackdropLabel}</span>
          </button>

          <button
            type="button"
            onClick={onToggleMode}
            className={`group flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-3.5 text-xs font-medium transition-all ${
              is3D
                ? 'border-sky-400/50 bg-sky-500/15 text-sky-200 shadow-[0_0_20px_rgba(56,189,248,0.18)]'
                : 'border-white/15 bg-white/5 text-white/75 hover:border-white/30 hover:text-white'
            }`}
            title="按键盘 ~ 键也可随时切换 2D 网格与 3D 透视跑道"
          >
            <Layers className="h-3.5 w-3.5" />
            <span>{is3D ? '3D EXPO 跑道' : '2D 平铺书架'}</span>
            <kbd className="rounded border border-white/20 bg-black/40 px-1.5 py-0.2 font-mono text-[10px] text-white/60">
              ~
            </kbd>
          </button>

          {isZoteroView ? (
            <button
              type="button"
              onClick={() => setZoteroSyncOpen(true)}
              className="flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-gradient-to-r from-amber-300 to-amber-500 px-4 text-xs font-bold text-slate-950 shadow-md transition hover:brightness-105 active:scale-[0.98]"
            >
              <RefreshCw className="h-3.5 w-3.5 stroke-[2.4]" />
              <span>同步本机 Zotero</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={importing}
              onClick={() => fileInputRef.current?.click()}
              className="flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-white px-4 text-xs font-semibold text-slate-950 transition hover:bg-slate-200 active:scale-[0.98] disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
              <span>{importing ? '导入解析中...' : '导入书籍'}</span>
            </button>
          )}
        </div>
      </header>

      {/* Zero-Re-Render Direct-DOM Dynamic Bent SVG Leader Line */}
      {is3D && selectedBook && (
        <svg
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-20 hidden h-full w-full lg:block"
        >
          <defs>
            <linearGradient id="leaderGlow" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
              <stop offset="60%" stopColor={selectedBook.accentColor} stopOpacity="0.9" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.75" />
            </linearGradient>
          </defs>
          <g ref={leaderSvgGroupRef} style={{ opacity: 0, transition: 'opacity 120ms ease-out' }}>
            <path ref={leaderPathRef} fill="none" stroke="url(#leaderGlow)" strokeWidth="1.5" />
            <circle ref={leaderStartRef} r="3.5" fill="#FFFFFF" />
            <circle ref={leaderEndRef} r="3" fill="#FFFFFF" />
            <text
              ref={leaderTextRef}
              textAnchor="middle"
              fill="rgba(255,255,255,0.68)"
              fontSize="9.5"
              fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
            >
              {selectedIsZotero
                ? selectedBook.zotero?.quartile || 'DUEL CARD'
                : selectedBook.format.toUpperCase()}
            </text>
          </g>
        </svg>
      )}

      {/* Main Spatial Grid */}
      <main className="relative z-10 grid min-h-0 flex-1 grid-cols-1 lg:h-[calc(100vh-4rem)] lg:max-h-[calc(100vh-4rem)] lg:grid-cols-[210px_minmax(0,1fr)_390px] lg:grid-rows-[minmax(0,1fr)] lg:overflow-hidden xl:grid-cols-[230px_minmax(0,1fr)_420px]">
        {/* Left Floating Shelf Index with Strict Zotero Isolation */}
        <aside className="hidden min-h-0 flex-col justify-between overflow-y-auto border-r border-white/10 bg-slate-950/30 px-5 py-6 backdrop-blur-[3px] lg:flex">
          <div>
            <div className="mb-3 font-mono text-[10px] tracking-[0.2em] text-white/40">
              INDEX // 书架索引
            </div>
            <nav className="space-y-1">
              {BOOK_FILTER_ITEMS.map((item) => {
                const active = filter === item.key;
                const count = countForBookFilter(item.key);
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => switchFilter(item.key)}
                    className={`group flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition ${
                      active
                        ? 'bg-white/10 font-semibold text-white'
                        : 'text-white/50 hover:bg-white/5 hover:text-white/85'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <span
                        className={`h-1.5 w-1.5 rounded-full transition-all ${
                          active ? 'scale-125 bg-white shadow-[0_0_8px_#fff]' : 'bg-white/20'
                        }`}
                      />
                      <span className="font-mono text-[10px] text-white/35">{item.code}</span>
                      <span>{item.label}</span>
                    </span>
                    <span className="font-mono text-[10px] text-white/35">{count}</span>
                  </button>
                );
              })}

              {/* Dedicated Isolated 09 · Zotero Academic Duel Shelf */}
              <div className="my-2.5 border-t border-white/10 pt-2.5">
                <button
                  type="button"
                  onClick={() => switchFilter('zotero')}
                  className={`group flex w-full items-center justify-between rounded-xl border px-2.5 py-2.5 text-left text-xs transition ${
                    isZoteroView
                      ? 'border-amber-300/60 bg-gradient-to-r from-amber-500/25 to-amber-300/10 font-bold text-amber-100 shadow-[0_0_18px_rgba(251,191,36,0.16)]'
                      : 'border-amber-300/20 bg-amber-500/[0.06] text-amber-100/80 hover:border-amber-300/45 hover:bg-amber-500/15'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span
                      className={`h-2 w-2 rounded-sm rotate-45 transition-all ${
                        isZoteroView
                          ? 'bg-amber-300 shadow-[0_0_8px_#fde047]'
                          : 'bg-amber-300/55'
                      }`}
                    />
                    <span className="font-mono text-[10px] text-amber-200/60">09</span>
                    <span>Zotero 论文</span>
                  </span>
                  <span className="rounded bg-amber-300/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-200">
                    {zoteroPapers.length}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    switchFilter('zotero');
                    setZoteroSyncOpen(true);
                  }}
                  className="mt-1.5 flex w-full items-center justify-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] py-1.5 text-[11px] font-medium text-white/75 transition hover:border-amber-300/40 hover:text-amber-100"
                >
                  <RefreshCw className="h-3 w-3 text-amber-300" />
                  <span>同步本机 Zotero</span>
                </button>
              </div>
            </nav>
          </div>

          <div className="space-y-2 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-[11px] text-white/55">
            <div className="flex items-center gap-1.5 font-mono text-[10px] text-white/75">
              <Sparkles className="h-3 w-3 text-amber-300" />
              <span>{isZoteroView ? 'YU-GI-OH! DUEL DECK' : 'SPATIAL INTERACTION'}</span>
            </div>
            <p className="leading-relaxed">
              {isZoteroView
                ? '自动提取中科院分区、JCR、CCF 与影响因子铸造全息稀有度卡牌；支持站内批阅或一键唤醒桌面 Zotero 跳转同页。'
                : '滚轮丝滑穿梭全部书排，点击任意书封原位立起；支持 ↑↓←→ 选书与 ~ 切换 2D/3D。'}
            </p>
          </div>
        </aside>

        {/* Center Viewport */}
        <section
          ref={runwaySectionRef}
          className="relative flex h-[540px] min-h-0 min-w-0 flex-col items-center justify-center overflow-hidden px-3 sm:px-6 lg:h-full lg:max-h-full"
        >
          <SpatialMargin3D
            mode={mode}
            scrollRowPosRef={currentRowRef}
            backdropTheme={backdropTheme}
            accentColor={selectedBook?.accentColor}
          />

          {/* Mobile filter strip */}
          <div className="z-20 flex w-full gap-1.5 overflow-x-auto py-2.5 lg:hidden">
            <button
              type="button"
              onClick={() => switchFilter('zotero')}
              className={`shrink-0 rounded-full border px-3 py-1 text-xs font-semibold ${
                isZoteroView
                  ? 'border-amber-300/70 bg-amber-400/20 text-amber-100'
                  : 'border-amber-300/25 bg-amber-500/10 text-amber-200/80'
              }`}
            >
              ★ Zotero 论文 ({zoteroPapers.length})
            </button>
            {BOOK_FILTER_ITEMS.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => switchFilter(item.key)}
                className={`shrink-0 rounded-full border px-3 py-1 text-xs ${
                  filter === item.key
                    ? 'border-white/40 bg-white/15 text-white'
                    : 'border-white/10 bg-white/5 text-white/55'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* Zotero Shelf Top Sub-Filter Capsule Bar (`全部论文` / `1区 TOP` / `Q1 CCF-A` / Synced Collections) */}
          {isZoteroView && (
            <div className="z-30 mt-2 flex w-full max-w-2xl flex-wrap items-center justify-center gap-1.5 px-2">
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
                  onClick={() => {
                    setZoteroSubFilter(pill.key);
                    targetRowRef.current = 0;
                  }}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                    zoteroSubFilter === pill.key
                      ? 'border-amber-300/70 bg-amber-400/25 text-amber-100 shadow-sm'
                      : 'border-white/12 bg-black/45 text-white/65 hover:border-white/30 hover:text-white'
                  }`}
                >
                  {pill.label}
                </button>
              ))}

              {zoteroCollectionNames.map((colName) => {
                const colKey: ZoteroSubFilter = `col:${colName}`;
                return (
                  <button
                    key={colKey}
                    type="button"
                    onClick={() => {
                      setZoteroSubFilter(colKey);
                      targetRowRef.current = 0;
                    }}
                    className={`rounded-full border px-2.5 py-1 text-[11px] transition ${
                      zoteroSubFilter === colKey
                        ? 'border-amber-300/70 bg-amber-400/25 font-medium text-amber-100'
                        : 'border-white/12 bg-black/45 text-white/60 hover:text-white'
                    }`}
                  >
                    📁 {colName}
                  </button>
                );
              })}

              {hasRealZoteroPapers && hasSampleZoteroPapers && (
                <button
                  type="button"
                  onClick={onRemoveZoteroSamples}
                  className="rounded-full border border-rose-300/30 bg-rose-950/60 px-2.5 py-1 text-[11px] text-rose-200 hover:border-rose-300/60"
                >
                  隐藏 4 张示例卡
                </button>
              )}
            </div>
          )}

          {filteredBooks.length === 0 ? (
            <div className="relative z-20 my-auto flex max-w-sm flex-col items-center rounded-2xl border border-dashed border-white/20 bg-white/[0.03] p-8 text-center backdrop-blur-sm">
              <BookOpen className="mb-3 h-9 w-9 text-amber-200/50" />
              <h2 className="text-base font-semibold">
                {isZoteroView ? '当前筛选下暂无论文卡牌' : '当前分类暂无书籍'}
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-white/55">
                {isZoteroView
                  ? '点击「同步本机 Zotero」可选择桌面 Zotero 的指定分类文件夹增量生成 3D 全息学术决斗卡。'
                  : '支持拖入或点击右上角导入本地 EPUB、PDF、TXT、Markdown 电子书；无封面的书也能随时自定义封面。'}
              </p>
              <button
                type="button"
                onClick={() =>
                  isZoteroView ? setZoteroSyncOpen(true) : fileInputRef.current?.click()
                }
                className="mt-5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-slate-200"
              >
                {isZoteroView ? '同步本机 Zotero 文献库' : '+ 选择本地书籍导入'}
              </button>
            </div>
          ) : is3D ? (
            /* ================= 3D MULTI-COLUMN POP-UP RUNWAY MODE ================= */
            <div className="relative z-20 flex h-full w-full items-center justify-center overflow-hidden">
              {!isZoteroView && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-3 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center"
                >
                  <div className="flex items-center gap-3 rounded-full border border-amber-200/25 bg-[#16100B]/90 px-3.5 py-0.5 font-mono text-[9.5px] tracking-[0.22em] text-amber-100/70">
                    <span>HORIZON // 1000M</span>
                    <span className="h-1 w-1 rounded-full bg-amber-300" />
                    <span>PROPORTIO DIVINA</span>
                  </div>
                  <div
                    className="h-16 w-72 opacity-55"
                    style={{
                      background: `radial-gradient(ellipse at 50% 0%, ${selectedBook?.accentColor ?? '#D8A46F'}55 0%, transparent 72%)`,
                    }}
                  />
                </div>
              )}

              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 z-10 h-44"
                style={{
                  background:
                    'linear-gradient(180deg, rgba(24,16,11,0.88) 0%, rgba(24,16,11,0.48) 38%, transparent 100%)',
                }}
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-28"
                style={{
                  background:
                    'linear-gradient(0deg, rgba(18,12,8,0.88) 0%, rgba(18,12,8,0.36) 55%, transparent 100%)',
                }}
              />

              <div
                className="relative flex h-full w-full max-w-[520px] items-center justify-center"
                style={{ perspective: '1360px', perspectiveOrigin: '50% 21%' }}
              >
                <div
                  className="relative h-[700px] w-full"
                  style={{
                    transform: 'rotateX(47deg) translateY(28px)',
                    transformStyle: 'preserve-3d',
                  }}
                >
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-[-520px] bottom-[-520px] border-x-2"
                    style={{
                      borderColor: isZoteroView
                        ? 'rgba(251, 191, 36, 0.52)'
                        : backdropTheme === 'davinci'
                          ? 'rgba(224, 122, 95, 0.48)'
                          : `${selectedBook?.accentColor ?? '#38BDF8'}66`,
                      boxShadow:
                        backdropTheme === 'davinci'
                          ? 'inset 0 0 80px rgba(212, 163, 115, 0.18), 0 0 50px rgba(212, 163, 115, 0.14)'
                          : `inset 0 0 80px ${selectedBook?.accentColor ?? '#38BDF8'}22, 0 0 50px ${selectedBook?.accentColor ?? '#38BDF8'}1F`,
                      background:
                        backdropTheme === 'davinci'
                          ? `
                            repeating-linear-gradient(0deg, rgba(243,227,198,0.06) 0px, rgba(243,227,198,0.06) 1px, transparent 1px, transparent 44px),
                            repeating-linear-gradient(90deg, rgba(243,227,198,0.045) 0px, rgba(243,227,198,0.045) 1px, transparent 1px, transparent 44px),
                            linear-gradient(180deg, rgba(52, 36, 24, 0.18) 0%, rgba(58, 40, 26, 0.64) 38%, rgba(38, 26, 18, 0.72) 75%, rgba(26, 18, 12, 0.25) 100%)
                          `
                          : `
                            repeating-linear-gradient(0deg, rgba(255,255,255,0.05) 0px, rgba(255,255,255,0.05) 1px, transparent 1px, transparent 44px),
                            repeating-linear-gradient(90deg, rgba(255,255,255,0.035) 0px, rgba(255,255,255,0.035) 1px, transparent 1px, transparent 44px),
                            linear-gradient(180deg, rgba(15, 28, 56, 0.15) 0%, rgba(18, 35, 68, 0.62) 38%, rgba(12, 24, 48, 0.72) 75%, rgba(10, 18, 36, 0.25) 100%)
                          `,
                    }}
                  />

                  <div
                    ref={runwayTrackRef}
                    className="absolute inset-x-0 top-0 will-change-transform"
                    style={{
                      transform: `translate3d(0px, ${(
                        232 -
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
                          className="absolute inset-x-5"
                          style={{
                            top: 0,
                            zIndex: isCurrentRow ? 40 : rowIdx + 1,
                            transform: `translate3d(0px, ${staticRowY}px, 0px)`,
                            transformStyle: 'preserve-3d',
                          }}
                        >
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute -inset-x-5 -bottom-4 -top-4 border-b border-white/10"
                            style={{
                              background: isCurrentRow
                                ? `linear-gradient(90deg, transparent 0%, ${selectedBook?.accentColor ?? '#1D4ED8'}18 50%, transparent 100%)`
                                : 'transparent',
                            }}
                          >
                            <span className="absolute -left-1 top-2 font-mono text-[9px] tracking-widest text-white/35">
                              {isZoteroView ? 'DECK' : 'ROW'} // {String(rowIdx + 1).padStart(2, '0')}
                            </span>
                          </div>

                          <div
                            className="grid grid-cols-3 gap-4 sm:gap-6"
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

              {/* Smooth Continuous Row Scrubber Bar */}
              <div className="absolute bottom-4 left-1/2 z-30 flex -translate-x-1/2 items-center gap-3 whitespace-nowrap rounded-full border border-white/15 bg-[#120D09]/92 px-4 py-1.5 font-mono text-[11px] text-white/75 shadow-lg">
                <span ref={rowReadoutRef}>
                  ROW {String(selectedRowIndex + 1).padStart(2, '0')} /{' '}
                  {String(Math.max(1, rows.length)).padStart(2, '0')}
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
                    className="h-1 w-28 cursor-pointer accent-amber-200"
                  />
                )}
                <span className="hidden text-[10px] text-white/45 sm:inline">
                  {filteredBooks.length} {isZoteroView ? 'CARDS' : 'BOOKS'}
                </span>
              </div>
            </div>
          ) : (
            /* ================= 2D FLAT BOOKSHELF / DUEL DECK GRID MODE ================= */
            <div className="relative z-20 min-h-0 w-full max-w-3xl flex-1 overflow-y-auto py-5 pr-1">
              <div className="mb-4 flex items-center justify-between font-mono text-[11px] text-white/45">
                <span>
                  2D {isZoteroView ? 'DUEL CARD DECK' : 'SHELF GRID'} · 共 {filteredBooks.length}{' '}
                  {isZoteroView ? '张卡牌' : '本'}
                </span>
                <span>单击检视 3D 全息立体面 · 双击进入阅读</span>
              </div>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
                {filteredBooks.map((book, idx) => {
                  const isSelected = selectedBook?.id === book.id;
                  const thumbUrl = coverUrls[book.id];
                  const isCard = isZoteroPaper(book);
                  return (
                    <div
                      key={book.id}
                      onClick={() => onSelectBook(book.id)}
                      onDoubleClick={() => onOpenReader(book)}
                      className={`group flex cursor-pointer flex-col rounded-xl border p-3 transition ${
                        isSelected
                          ? isCard
                            ? 'border-amber-300/80 bg-amber-500/[0.12] shadow-xl'
                            : 'border-white/65 bg-white/[0.11] shadow-xl'
                          : 'border-white/10 bg-white/[0.03] hover:border-white/30 hover:bg-white/[0.06]'
                      }`}
                    >
                      <div className="relative aspect-[1/1.4] w-full overflow-hidden rounded-lg border border-white/15 bg-black/50">
                        {thumbUrl && (
                          <img
                            src={thumbUrl}
                            alt={book.title}
                            loading="lazy"
                            className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                          />
                        )}
                        <span className="absolute left-2 top-2 rounded bg-black/70 px-1.5 py-0.5 font-mono text-[9.5px] uppercase text-amber-100">
                          {isCard
                            ? `★${book.zotero?.starLevel ?? 4} · ${book.zotero?.quartile ?? 'PAPER'}`
                            : `${String(idx + 1).padStart(2, '0')} · ${book.format}`}
                        </span>
                      </div>
                      <h3 className="mt-2.5 truncate text-xs font-semibold">{book.title}</h3>
                      <div className="mt-1 flex items-center justify-between text-[11px] text-white/50">
                        <span className="truncate pr-2">
                          {isCard ? book.zotero?.publicationTitle || book.author : book.author}
                        </span>
                        <span className="shrink-0 font-mono">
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
        </section>

        {/* Right Margin: Dynamic 3D Stage (Switches between Hardcover Tome & 3D Yu-Gi-Oh! Holographic Duel Card!) */}
        <aside className="relative flex min-h-0 flex-col justify-between overflow-y-auto border-t border-white/12 bg-slate-950/32 px-6 py-5 backdrop-blur-[4px] lg:border-l lg:border-t-0">
          {selectedBook ? (
            <>
              <div className="flex items-center justify-between font-mono text-[10px] tracking-widest text-white/45">
                <span>
                  {selectedIsZotero
                    ? '3D DUEL CARD // 全息学术卡'
                    : '3D COVER STAGE // 立体封面'}
                </span>
                <span className={selectedIsZotero ? 'text-amber-300/90' : ''}>
                  {selectedIsZotero && selectedBook.zotero
                    ? RARITY_CONFIG[selectedBook.zotero.rarity].shortLabel
                    : formatFileSize(selectedBook.fileSize)}
                </span>
              </div>

              <div
                ref={stageAnchorRef}
                className="relative my-1 h-[260px] w-full shrink-0 sm:h-[310px] lg:h-[360px]"
              >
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

              <div className="space-y-3.5">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="font-editorial line-clamp-3 text-xl font-bold leading-snug tracking-wide text-amber-50 sm:text-[21px]">
                      {selectedBook.title}
                    </h2>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditModal(selectedBook)}
                        className="rounded-lg p-1.5 text-white/45 hover:bg-white/10 hover:text-white"
                        title={selectedIsZotero ? '编辑论文分区与影响因子 IF' : '修改书名与作者'}
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteBook(selectedBook)}
                        className="rounded-lg p-1.5 text-white/45 hover:bg-rose-500/20 hover:text-rose-300"
                        title="从本地书架移除"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="mt-1 truncate text-[13px] font-medium text-white/75">
                    {selectedBook.author}
                  </p>

                  {/* Zotero Academic Quartile / IF / Star Rarity Badges */}
                  {selectedIsZotero && selectedBook.zotero ? (
                    <div className="mt-3 flex flex-wrap items-center gap-2 font-mono text-xs sm:text-[13px]">
                      {selectedBook.zotero.publicationTitle && (
                        <span className="rounded-lg border border-white/25 bg-white/[0.10] px-2.5 py-1 font-semibold text-white">
                          {selectedBook.zotero.publicationTitle}
                          {selectedBook.zotero.year ? ` · ${selectedBook.zotero.year}` : ''}
                        </span>
                      )}
                      {selectedBook.zotero.quartile && (
                        <span className="rounded-lg border border-amber-300/70 bg-amber-500/25 px-2.5 py-1 font-extrabold text-amber-100 shadow-sm">
                          ★ {selectedBook.zotero.quartile}
                        </span>
                      )}
                      {typeof selectedBook.zotero.impactFactor === 'number' && (
                        <span className="rounded-lg border border-sky-300/65 bg-sky-500/25 px-2.5 py-1 font-extrabold text-sky-100 shadow-sm">
                          IF {selectedBook.zotero.impactFactor.toFixed(1)}
                        </span>
                      )}
                    </div>
                  ) : (
                    <p className="mt-0.5 text-[11px] text-white/45">{selectedBook.metricLabel}</p>
                  )}

                  <div className="mt-3">
                    <div className="mb-1 flex items-center justify-between font-mono text-[11px] text-white/60">
                      <span>READING PROGRESS</span>
                      <span>
                        {selectedIsZotero && selectedBook.progress.pdfPage > 1
                          ? `P.${selectedBook.progress.pdfPage} · ${Math.round(selectedBook.progress.percentage)}%`
                          : `${Math.round(selectedBook.progress.percentage)}%`}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${Math.min(100, Math.max(2, selectedBook.progress.percentage))}%`,
                          backgroundColor: selectedBook.accentColor,
                        }}
                      />
                    </div>
                  </div>

                  <div className="mt-3 flex items-center gap-1.5">
                    {(
                      [
                        { key: 'unread', label: '未读', icon: Clock },
                        { key: 'reading', label: '在读', icon: BookOpen },
                        { key: 'finished', label: '已读完', icon: CheckCircle2 },
                      ] as { key: BookStatus; label: string; icon: typeof Clock }[]
                    ).map(({ key, label, icon: Icon }) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => onUpdateMeta(selectedBook.id, { status: key })}
                        className={`flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] transition ${
                          selectedBook.status === key
                            ? 'border-white/50 bg-white/15 font-medium text-white'
                            : 'border-white/10 bg-white/[0.03] text-white/45 hover:text-white/80'
                        }`}
                      >
                        <Icon className="h-3 w-3" />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="space-y-2 pt-1">
                  {selectedIsZotero && selectedBook.zotero ? (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenReader(selectedBook)}
                        className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-white text-xs font-bold text-slate-950 shadow-lg transition hover:bg-slate-200 active:scale-[0.99]"
                      >
                        <BookOpen className="h-3.5 w-3.5" />
                        <span>
                          {selectedBook.progress.percentage > 0 ? '继续网页阅读' : '网页阅读'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => openBookInZotero(selectedBook)}
                        className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-amber-300/50 bg-amber-500/15 text-xs font-bold text-amber-100 transition hover:bg-amber-500/25 active:scale-[0.99]"
                        title={`通过 zotero:// 协议唤醒桌面 Zotero 并跳转到第 ${selectedBook.progress.pdfPage || 1} 页`}
                      >
                        <ExternalLink className="h-3.5 w-3.5 text-amber-300" />
                        <span>在 Zotero 打开</span>
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onOpenReader(selectedBook)}
                      className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-white text-sm font-semibold text-slate-950 shadow-lg transition hover:bg-slate-200 active:scale-[0.99]"
                    >
                      <BookOpen className="h-4 w-4" />
                      <span>
                        {selectedBook.progress.percentage > 0 ? '继续阅读' : '开始阅读'}
                      </span>
                    </button>
                  )}

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => coverInputRef.current?.click()}
                      className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] text-xs font-medium text-white/90 transition hover:border-white/35 hover:bg-white/12"
                    >
                      <ImagePlus className="h-3.5 w-3.5" />
                      <span>
                        {selectedIsZotero
                          ? selectedBook.hasCustomCover
                            ? '更换自定义卡图'
                            : '自定义论文卡图'
                          : selectedBook.hasCustomCover
                            ? '更换自定义封面'
                            : '自定义导入封面'}
                      </span>
                    </button>

                    {selectedBook.hasCustomCover && (
                      <button
                        type="button"
                        onClick={() => onRestoreOriginalCover(selectedBook)}
                        className="flex h-9 items-center justify-center gap-1 rounded-xl border border-white/15 bg-white/[0.04] px-3 text-xs text-white/65 transition hover:border-white/30 hover:text-white"
                        title="恢复默认封面/卡图"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>还原</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="my-auto text-center text-xs text-white/40">
              导入或选择一本书后，此处将立体呈现 3D 精装封面或全息决斗卡
            </div>
          )}
        </aside>
      </main>

      {/* Drag-and-Drop Fullscreen Overlay */}
      {isDraggingOver && (
        <div className="pointer-events-none fixed inset-4 z-50 flex flex-col items-center justify-center rounded-3xl border-2 border-dashed border-sky-400 bg-[#050608]/85 backdrop-blur-md">
          <Plus className="mb-3 h-12 w-12 text-sky-300" />
          <p className="text-lg font-bold">松开鼠标即可导入电子书</p>
          <p className="mt-1 font-mono text-xs text-white/60">
            支持 EPUB · PDF · TXT · Markdown
          </p>
        </div>
      )}

      {/* Zotero Local Folder & Incremental Sync Modal */}
      <ZoteroSyncModal
        open={zoteroSyncOpen}
        hasSamplePapers={hasSampleZoteroPapers}
        onClose={() => setZoteroSyncOpen(false)}
        onSyncItems={onSyncZoteroItems}
        onRemoveSamplePapers={onRemoveZoteroSamples}
      />

      {/* Metadata & Academic Quartile / IF Edit Modal */}
      {editingBook && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <form
            onSubmit={saveEditModal}
            className="w-full max-w-md rounded-2xl border border-white/15 bg-[#0D111A] p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">
                {isZoteroPaper(editingBook) ? '编辑论文卡牌信息与罕贵度指标' : '编辑书籍信息'}
              </h3>
              <button
                type="button"
                onClick={() => setEditingBook(null)}
                className="rounded-lg p-1 text-white/50 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs text-white/60">
                  {isZoteroPaper(editingBook) ? '论文标题' : '书名'}
                </label>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-sm text-white focus:border-white/40 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-white/60">作者</label>
                <input
                  type="text"
                  value={editAuthor}
                  onChange={(e) => setEditAuthor(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-sm text-white focus:border-white/40 focus:outline-none"
                />
              </div>

              {isZoteroPaper(editingBook) && (
                <>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="mb-1 block text-xs text-white/60">期刊 / 会议简称</label>
                      <input
                        type="text"
                        value={editVenue}
                        onChange={(e) => setEditVenue(e.target.value)}
                        placeholder="如 Nature / CVPR"
                        className="w-full rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs text-white focus:border-amber-300/50 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-white/60">影响因子 (IF)</label>
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        value={editIf}
                        onChange={(e) => setEditIf(e.target.value)}
                        placeholder="如 64.8"
                        className="w-full rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs text-white focus:border-amber-300/50 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="mb-1 block text-xs text-white/60">中科院分区</label>
                      <select
                        value={editCas}
                        onChange={(e) => setEditCas(e.target.value)}
                        className="w-full rounded-xl border border-white/15 bg-[#141925] px-2.5 py-2 text-xs text-white"
                      >
                        <option value="">无</option>
                        <option value="1区">1区</option>
                        <option value="2区">2区</option>
                        <option value="3区">3区</option>
                        <option value="4区">4区</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-white/60">JCR 分区</label>
                      <select
                        value={editJcr}
                        onChange={(e) => setEditJcr(e.target.value)}
                        className="w-full rounded-xl border border-white/15 bg-[#141925] px-2.5 py-2 text-xs text-white"
                      >
                        <option value="">无</option>
                        <option value="Q1">Q1</option>
                        <option value="Q2">Q2</option>
                        <option value="Q3">Q3</option>
                        <option value="Q4">Q4</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-white/60">CCF 等级</label>
                      <select
                        value={editCcf}
                        onChange={(e) => setEditCcf(e.target.value)}
                        className="w-full rounded-xl border border-white/15 bg-[#141925] px-2.5 py-2 text-xs text-white"
                      >
                        <option value="">无</option>
                        <option value="CCF-A">CCF-A</option>
                        <option value="CCF-B">CCF-B</option>
                        <option value="CCF-C">CCF-C</option>
                      </select>
                    </div>
                  </div>

                  <label className="flex cursor-pointer items-center gap-2 pt-1 text-xs text-amber-200/90">
                    <input
                      type="checkbox"
                      checked={editIsTop}
                      onChange={(e) => setEditIsTop(e.target.checked)}
                      className="h-3.5 w-3.5 accent-amber-400"
                    />
                    <span>标记为 TOP 顶刊 / 顶会（解锁 ★6 鎏金碎钻罕贵度闪膜）</span>
                  </label>
                </>
              )}
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingBook(null)}
                className="rounded-xl border border-white/15 px-4 py-2 text-xs text-white/70 hover:text-white"
              >
                取消
              </button>
              <button
                type="submit"
                className="rounded-xl bg-white px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-slate-200"
              >
                保存并刷新卡面
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
