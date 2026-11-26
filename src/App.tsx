import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ExpoBookshelf } from './components/ExpoBookshelf';
import { Reader2DView } from './components/Reader2DView';
import { importBookFile } from './parsers/bookImporter';
import {
  isZoteroPaper,
  normalizeBridgeZoteroItem,
  type BridgeZoteroItemPayload,
} from './parsers/zoteroParser';
import { storage } from './storage/storageAdapter';
import type { BookMeta, BookProgress, ReaderPreferences, ShelfMode } from './types';
import { extractDominantColor, normalizeUploadedCover } from './utils/coverGenerator';
import { generateDuelCardCover } from './utils/duelCardGenerator';
import { seedSampleBooksIfEmpty } from './utils/sampleBooks';

const PREFS_KEY = 'expo_3d_reader_prefs_v1';
const MODE_KEY = 'expo_3d_reader_shelf_mode_v1';
const DUEL_ART_VERSION_KEY = 'expo_duel_card_real_covers_v3';

const DEFAULT_PREFS: ReaderPreferences = {
  theme: 'light',
  pageTurnMode: 'scroll',
  fontSize: 18,
  lineHeight: 1.85,
  maxWidth: 780,
  pdfInvertDark: false,
};

function loadInitialPrefs(): ReaderPreferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    return { ...DEFAULT_PREFS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_PREFS;
  }
}

function loadInitialMode(): ShelfMode {
  try {
    const v = localStorage.getItem(MODE_KEY);
    return v === '2d' ? '2d' : '3d';
  } catch {
    return '3d';
  }
}

function makeZoteroBookId(itemKey: string, groupId?: number): string {
  return groupId ? `zotero-g${groupId}-${itemKey}` : `zotero-u0-${itemKey}`;
}

export const App: React.FC = () => {
  const [books, setBooks] = useState<BookMeta[]>([]);
  const [coverUrls, setCoverUrls] = useState<Record<string, string>>({});
  const coverUrlsRef = useRef<Record<string, string>>({});

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [shelfMode, setShelfMode] = useState<ShelfMode>(loadInitialMode);
  const [readingBookId, setReadingBookId] = useState<string | null>(null);
  const [openingBook, setOpeningBook] = useState<BookMeta | null>(null);
  const [importing, setImporting] = useState(false);
  const [prefs, setPrefs] = useState<ReaderPreferences>(loadInitialPrefs);
  const [toast, setToast] = useState<{ text: string; tone: 'info' | 'error' } | null>(null);

  const showToast = useCallback((text: string, tone: 'info' | 'error' = 'info') => {
    setToast({ text, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(t);
  }, [toast]);

  const setBookCoverUrl = useCallback((bookId: string, blob: Blob | null) => {
    setCoverUrls((prev) => {
      const next = { ...prev };
      if (next[bookId]) {
        URL.revokeObjectURL(next[bookId]);
        delete next[bookId];
      }
      if (blob) {
        next[bookId] = URL.createObjectURL(blob);
      }
      coverUrlsRef.current = next;
      return next;
    });
  }, []);

  // Boot: seed lightweight sample books & Zotero top-tier duel cards on first run, then load library
  useEffect(() => {
    let mounted = true;

    const boot = async () => {
      await seedSampleBooksIfEmpty();
      const all = await storage.listBooks();
      if (!mounted) return;

      // Auto-upgrade existing Zotero duel cards to the new high-DPI Journal Signature Cover art!
      let needArtUpgrade = false;
      try {
        needArtUpgrade = localStorage.getItem(DUEL_ART_VERSION_KEY) !== '1';
      } catch {
        needArtUpgrade = false;
      }

      if (needArtUpgrade) {
        // Render existing cards immediately so UI opens fast, then upgrade covers in background!
        const zoteroTargets = all.filter(
          (b) => isZoteroPaper(b) && b.zotero && !b.hasCustomCover
        );
        void (async () => {
          let idx = 0;
          const workers = Array.from({ length: Math.min(4, zoteroTargets.length) }, async () => {
            while (idx < zoteroTargets.length) {
              const target = zoteroTargets[idx++];
              if (!target.zotero) continue;
              const { blob: nextBlob } = await generateDuelCardCover({
                title: target.title,
                author: target.author,
                zotero: target.zotero,
              });
              await storage.saveBookCover(target.id, nextBlob, false);
              if (mounted) {
                setBookCoverUrl(target.id, nextBlob);
              }
            }
          });
          await Promise.all(workers);
          try {
            localStorage.setItem(DUEL_ART_VERSION_KEY, '1');
          } catch {
            // ignore
          }
        })();
      }

      const urls: Record<string, string> = {};
      await Promise.all(
        all.map(async (b) => {
          const blob = await storage.getCoverBlob(b.id);
          if (blob) {
            urls[b.id] = URL.createObjectURL(blob);
          }
        })
      );

      if (!mounted) {
        Object.values(urls).forEach((u) => URL.revokeObjectURL(u));
        return;
      }

      coverUrlsRef.current = urls;
      setCoverUrls(urls);
      setBooks(all);
      const firstRegularBook = all.find((b) => !isZoteroPaper(b)) ?? all[0];
      if (firstRegularBook) {
        setSelectedId(firstRegularBook.id);
      }
    };

    boot();

    return () => {
      mounted = false;
      Object.values(coverUrlsRef.current).forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  const handleToggleMode = useCallback(() => {
    setShelfMode((prev) => {
      const next: ShelfMode = prev === '3d' ? '2d' : '3d';
      try {
        localStorage.setItem(MODE_KEY, next);
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const handleChangePrefs = useCallback((patch: Partial<ReaderPreferences>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(PREFS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const handleImportFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;
      setImporting(true);
      let importedCount = 0;
      let lastImported: BookMeta | null = null;

      for (const file of files) {
        try {
          const meta = await importBookFile(file);
          const coverBlob = await storage.getCoverBlob(meta.id);
          setBookCoverUrl(meta.id, coverBlob);
          setBooks((prev) => [meta, ...prev]);
          lastImported = meta;
          importedCount++;
        } catch (err) {
          showToast(err instanceof Error ? err.message : `导入 ${file.name} 失败`, 'error');
        }
      }

      setImporting(false);
      if (lastImported) {
        setSelectedId(lastImported.id);
        showToast(
          importedCount === 1
            ? `已导入《${lastImported.title}》`
            : `已成功导入 ${importedCount} 本书籍`
        );
      }
    },
    [setBookCoverUrl, showToast]
  );

  const handleRemoveZoteroSamples = useCallback(async () => {
    const current = await storage.listBooks();
    const samplePapers = current.filter((b) => isZoteroPaper(b) && b.isSample);
    if (samplePapers.length === 0) return;

    for (const sp of samplePapers) {
      await storage.deleteBook(sp.id);
      setBookCoverUrl(sp.id, null);
    }

    const sampleIds = new Set(samplePapers.map((s) => s.id));
    setBooks((prev) => {
      const remaining = prev.filter((b) => !sampleIds.has(b.id));
      if (selectedId && sampleIds.has(selectedId)) {
        const nextZotero = remaining.find((b) => isZoteroPaper(b)) ?? remaining[0];
        setSelectedId(nextZotero?.id ?? null);
      }
      return remaining;
    });
    showToast(`已移除 ${samplePapers.length} 张内置示例论文卡`);
  }, [selectedId, setBookCoverUrl, showToast]);

  const handleSyncZoteroItems = useCallback(
    async (
      rawItems: BridgeZoteroItemPayload[],
      options: { removeSamples: boolean }
    ): Promise<{ added: number; updated: number }> => {
      const existingAll = await storage.listBooks();
      const byZoteroKey = new Map<string, BookMeta>();
      for (const b of existingAll) {
        if (isZoteroPaper(b) && b.zotero?.itemKey) {
          const mapKey = `${b.zotero.groupId ?? 0}:${b.zotero.itemKey}`;
          byZoteroKey.set(mapKey, b);
        }
      }

      let added = 0;
      let updatedCount = 0;
      let firstSyncedId: string | null = null;
      const now = Date.now();

      for (let i = 0; i < rawItems.length; i++) {
        const norm = normalizeBridgeZoteroItem(rawItems[i]);
        const mapKey = `${norm.zotero.groupId ?? 0}:${norm.zotero.itemKey}`;
        const existing = byZoteroKey.get(mapKey);

        if (existing) {
          // Incremental merge: preserve reading progress, status, cached PDF & custom card art!
          const mergedCollectionNames = Array.from(
            new Set([
              ...(existing.zotero?.collectionNames ?? []),
              ...(norm.zotero.collectionNames ?? []),
            ])
          );
          const mergedZotero = {
            ...norm.zotero,
            collectionNames: mergedCollectionNames,
            remotePdfPending:
              existing.fileSize > 64 ? false : Boolean(norm.zotero.attachmentKey),
          };

          const updatedMeta = await storage.updateBookMeta(existing.id, {
            title: norm.title,
            author: norm.author,
            description: norm.description ?? existing.description,
            metricLabel: norm.metricLabel,
            accentColor: existing.hasCustomCover ? existing.accentColor : norm.accentColor,
            zotero: mergedZotero,
          });

          if (updatedMeta && !existing.hasCustomCover) {
            const { blob: coverBlob } = await generateDuelCardCover({
              title: updatedMeta.title,
              author: updatedMeta.author,
              zotero: mergedZotero,
            });
            await storage.saveBookCover(existing.id, coverBlob, false);
            setBookCoverUrl(existing.id, coverBlob);
          }

          if (!firstSyncedId) firstSyncedId = existing.id;
          updatedCount++;
        } else {
          const newId = makeZoteroBookId(norm.zotero.itemKey, norm.zotero.groupId);
          const { blob: coverBlob, accentColor } = await generateDuelCardCover({
            title: norm.title,
            author: norm.author,
            zotero: norm.zotero,
          });

          const addedAt = now - i * 10;
          const meta: BookMeta = {
            id: newId,
            title: norm.title,
            author: norm.author,
            description: norm.description,
            format: 'pdf',
            category: 'zotero',
            zotero: norm.zotero,
            fileSize: 0,
            metricLabel: norm.metricLabel,
            thicknessRatio: 0.14,
            accentColor,
            hasBuiltInCover: true,
            hasCustomCover: false,
            progress: {
              percentage: 0,
              chapterIndex: 0,
              scrollRatio: 0,
              pdfPage: 1,
              pdfScale: 1.15,
              updatedAt: addedAt,
            },
            status: 'unread',
            isSample: false,
            addedAt,
          };

          await storage.saveBook(
            meta,
            new Blob([], { type: 'application/pdf' }),
            coverBlob
          );
          setBookCoverUrl(meta.id, coverBlob);
          if (!firstSyncedId) firstSyncedId = meta.id;
          added++;
        }
      }

      if (options.removeSamples) {
        const afterSync = await storage.listBooks();
        for (const b of afterSync) {
          if (isZoteroPaper(b) && b.isSample) {
            await storage.deleteBook(b.id);
            setBookCoverUrl(b.id, null);
          }
        }
      }

      const refreshedList = await storage.listBooks();
      setBooks(refreshedList);
      if (firstSyncedId) {
        setSelectedId(firstSyncedId);
      }

      showToast(`已同步 Zotero 论文卡牌（新增 ${added} 篇，更新 ${updatedCount} 篇）`);
      return { added, updated: updatedCount };
    },
    [setBookCoverUrl, showToast]
  );

  const handleUploadCustomCover = useCallback(
    async (book: BookMeta, imageFile: File) => {
      try {
        if (isZoteroPaper(book) && book.zotero) {
          // Frame uploaded paper figure right inside the Yu-Gi-Oh! central Card Art Window!
          const { blob, accentColor } = await generateDuelCardCover({
            title: book.title,
            author: book.author,
            zotero: book.zotero,
            artworkBlob: imageFile,
          });
          const updated = await storage.updateCustomCover(book.id, blob, accentColor);
          if (updated) {
            setBookCoverUrl(book.id, blob);
            setBooks((prev) => prev.map((b) => (b.id === book.id ? updated : b)));
            showToast(`已将自定义架构图镶嵌至《${book.title.slice(0, 18)}》决斗卡窗`);
          }
          return;
        }

        const { blob, accentColor } = await normalizeUploadedCover(imageFile, book.title);
        const updated = await storage.updateCustomCover(book.id, blob, accentColor);
        if (updated) {
          setBookCoverUrl(book.id, blob);
          setBooks((prev) => prev.map((b) => (b.id === book.id ? updated : b)));
          showToast(`已更新《${book.title}》的自定义立体封面`);
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : '自定义封面图片解析失败', 'error');
      }
    },
    [setBookCoverUrl, showToast]
  );

  const handleRestoreOriginalCover = useCallback(
    async (book: BookMeta) => {
      try {
        const origBlob = await storage.getOriginalCoverBlob(book.id);
        if (!origBlob) return;
        const accentColor =
          isZoteroPaper(book) && book.zotero
            ? book.accentColor
            : await extractDominantColor(origBlob, book.title);
        const updated = await storage.restoreOriginalCover(book.id, accentColor);
        if (updated) {
          setBookCoverUrl(book.id, origBlob);
          setBooks((prev) => prev.map((b) => (b.id === book.id ? updated : b)));
          showToast(`已恢复《${book.title.slice(0, 20)}》的默认卡图`);
        }
      } catch {
        showToast('恢复原始封面失败', 'error');
      }
    },
    [setBookCoverUrl, showToast]
  );

  const handleUpdateMeta = useCallback(
    async (id: string, patch: Partial<BookMeta>) => {
      const updated = await storage.updateBookMeta(id, patch);
      if (updated) {
        if (isZoteroPaper(updated) && updated.zotero && patch.zotero && !updated.hasCustomCover) {
          const { blob: nextCardBlob } = await generateDuelCardCover({
            title: updated.title,
            author: updated.author,
            zotero: updated.zotero,
          });
          await storage.saveBookCover(id, nextCardBlob, false);
          setBookCoverUrl(id, nextCardBlob);
        }
        setBooks((prev) => prev.map((b) => (b.id === id ? updated : b)));
      }
    },
    [setBookCoverUrl]
  );

  const handleCacheRemotePdf = useCallback(async (bookId: string, pdfBlob: Blob) => {
    const existingList = await storage.listBooks();
    const target = existingList.find((b) => b.id === bookId);
    if (!target) return;
    const updated = await storage.updateBookMeta(bookId, {
      fileSize: pdfBlob.size,
      zotero: target.zotero ? { ...target.zotero, remotePdfPending: false } : undefined,
    });
    if (updated) {
      setBooks((prev) => prev.map((b) => (b.id === bookId ? updated : b)));
    }
  }, []);

  const handleDeleteBook = useCallback(
    async (book: BookMeta) => {
      await storage.deleteBook(book.id);
      setBookCoverUrl(book.id, null);
      setBooks((prev) => {
        const remaining = prev.filter((b) => b.id !== book.id);
        if (selectedId === book.id) {
          const sameCategory = remaining.find(
            (b) => isZoteroPaper(b) === isZoteroPaper(book)
          );
          setSelectedId((sameCategory ?? remaining[0])?.id ?? null);
        }
        return remaining;
      });
      showToast(`已从本地书架移除《${book.title.slice(0, 24)}》`);
    },
    [selectedId, setBookCoverUrl, showToast]
  );

  const handleOpenReader = useCallback(async (book: BookMeta) => {
    setOpeningBook(book);
    setReadingBookId(book.id);
    window.setTimeout(() => {
      setOpeningBook((cur) => (cur?.id === book.id ? null : cur));
    }, 480);

    const now = Date.now();
    const nextStatus = book.status === 'unread' ? 'reading' : book.status;
    const updated = await storage.updateBookMeta(book.id, {
      status: nextStatus,
      lastReadAt: now,
    });
    if (updated) {
      setBooks((prev) => prev.map((b) => (b.id === book.id ? updated : b)));
    }
  }, []);

  const handleUpdateProgress = useCallback(async (bookId: string, progress: BookProgress) => {
    const nextStatus = progress.percentage >= 98 ? 'finished' : 'reading';
    const updated = await storage.updateBookMeta(bookId, {
      progress,
      status: nextStatus,
      lastReadAt: Date.now(),
    });
    if (updated) {
      setBooks((prev) => prev.map((b) => (b.id === bookId ? updated : b)));
    }
  }, []);

  const activeReadingBook = readingBookId
    ? books.find((b) => b.id === readingBookId) ?? null
    : null;

  return (
    <>
      {activeReadingBook ? (
        <Reader2DView
          book={activeReadingBook}
          prefs={prefs}
          onChangePrefs={handleChangePrefs}
          onUpdateProgress={handleUpdateProgress}
          onCacheRemotePdf={handleCacheRemotePdf}
          onBackToShelf={() => setReadingBookId(null)}
        />
      ) : (
        <ExpoBookshelf
          books={books}
          coverUrls={coverUrls}
          selectedId={selectedId}
          mode={shelfMode}
          importing={importing}
          onSelectBook={setSelectedId}
          onToggleMode={handleToggleMode}
          onImportFiles={handleImportFiles}
          onSyncZoteroItems={handleSyncZoteroItems}
          onRemoveZoteroSamples={handleRemoveZoteroSamples}
          onOpenReader={handleOpenReader}
          onUploadCustomCover={handleUploadCustomCover}
          onRestoreOriginalCover={handleRestoreOriginalCover}
          onUpdateMeta={handleUpdateMeta}
          onDeleteBook={handleDeleteBook}
        />
      )}

      {/* 3D Book-Opening Spatial Transition Portal */}
      {openingBook && (
        <div
          aria-hidden="true"
          className="animate-book-backdrop pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm"
        >
          <div className="relative h-[340px] w-[240px]">
            <div
              className={`animate-book-sheet-expand absolute inset-0 rounded-r-lg shadow-2xl ${
                prefs.theme === 'dark'
                  ? 'bg-[#13161B]'
                  : prefs.theme === 'sepia'
                    ? 'bg-[#F3EAD8]'
                    : 'bg-[#FAF9F5]'
              }`}
            />
            <div className="animate-book-cover-flip absolute inset-0 overflow-hidden rounded-r-lg border border-white/40 bg-[#1B140E] shadow-2xl">
              {coverUrls[openingBook.id] ? (
                <img
                  src={coverUrls[openingBook.id]}
                  alt=""
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="font-editorial flex h-full items-center justify-center p-6 text-center text-lg font-bold text-amber-50">
                  {openingBook.title}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Minimal Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed left-1/2 top-20 z-50 -translate-x-1/2 whitespace-nowrap rounded-full border px-4 py-2 text-xs font-medium shadow-2xl backdrop-blur-md transition ${
            toast.tone === 'error'
              ? 'border-rose-400/40 bg-rose-950/90 text-rose-100'
              : 'border-white/20 bg-slate-900/90 text-white'
          }`}
        >
          {toast.text}
        </div>
      )}
    </>
  );
};

export default App;
