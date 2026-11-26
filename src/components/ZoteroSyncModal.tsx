import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  FileJson,
  FolderTree,
  Loader2,
  RefreshCw,
  Sparkles,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import {
  parseExportedZoteroJson,
  type BridgeZoteroItemPayload,
} from '../parsers/zoteroParser';

interface ZoteroCollectionNode {
  key: string;
  name: string;
  parentKey: string | null;
}

interface ZoteroLibraryInfo {
  id: string;
  libraryType: 'user' | 'group';
  groupId?: number;
  name: string;
  collections: ZoteroCollectionNode[];
}

interface ZoteroSyncModalProps {
  open: boolean;
  hasSamplePapers: boolean;
  onClose: () => void;
  onSyncItems: (
    items: BridgeZoteroItemPayload[],
    options: { removeSamples: boolean }
  ) => Promise<{ added: number; updated: number }>;
  onRemoveSamplePapers: () => Promise<void>;
}

function buildOrderedCollections(
  cols: ZoteroCollectionNode[]
): { key: string; label: string }[] {
  const byParent = new Map<string | null, ZoteroCollectionNode[]>();
  const keySet = new Set(cols.map((c) => c.key));

  for (const c of cols) {
    const parent = c.parentKey && keySet.has(c.parentKey) ? c.parentKey : null;
    const list = byParent.get(parent) ?? [];
    list.push(c);
    byParent.set(parent, list);
  }

  const out: { key: string; label: string }[] = [];
  const walk = (parent: string | null, depth: number) => {
    const children = byParent.get(parent) ?? [];
    children.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
    for (const ch of children) {
      const prefix = depth > 0 ? `${'　'.repeat(depth)}└ ` : '📁 ';
      out.push({ key: ch.key, label: `${prefix}${ch.name}` });
      walk(ch.key, depth + 1);
    }
  };
  walk(null, 0);
  return out;
}

export const ZoteroSyncModal: React.FC<ZoteroSyncModalProps> = ({
  open,
  hasSamplePapers,
  onClose,
  onSyncItems,
  onRemoveSamplePapers,
}) => {
  const [checking, setChecking] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [status, setStatus] = useState<{
    online: boolean;
    apiEnabled: boolean;
    totalItems?: number;
    message?: string;
  } | null>(null);

  const [libraries, setLibraries] = useState<ZoteroLibraryInfo[]>([]);
  const [selectedLibraryId, setSelectedLibraryId] = useState('user:0');
  const [selectedCollectionKey, setSelectedCollectionKey] = useState('');
  const [limit, setLimit] = useState<'30' | '100' | 'all'>('30');
  const [removeSamples, setRemoveSamples] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const jsonInputRef = useRef<HTMLInputElement | null>(null);

  const probeLocalZotero = useCallback(async () => {
    setChecking(true);
    setErrorMsg(null);
    try {
      const pingRes = await fetch('/api/zotero/ping');
      const contentType = pingRes.headers.get('content-type') || '';
      if (!pingRes.ok || !contentType.includes('application/json')) {
        setStatus({ online: false, apiEnabled: false });
        return;
      }
      const pingData = (await pingRes.json()) as {
        online: boolean;
        apiEnabled: boolean;
        totalItems?: number;
        message?: string;
      };
      setStatus(pingData);

      if (pingData.online && pingData.apiEnabled) {
        const colsRes = await fetch('/api/zotero/collections');
        if (colsRes.ok) {
          const colsData = (await colsRes.json()) as { libraries?: ZoteroLibraryInfo[] };
          if (colsData.libraries && colsData.libraries.length > 0) {
            setLibraries(colsData.libraries);
            setSelectedLibraryId((prev) =>
              colsData.libraries!.some((l) => l.id === prev) ? prev : colsData.libraries![0].id
            );
          }
        }
      }
    } catch {
      setStatus({ online: false, apiEnabled: false });
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      probeLocalZotero();
    }
  }, [open, probeLocalZotero]);

  const activeLibrary = useMemo(
    () => libraries.find((l) => l.id === selectedLibraryId) ?? libraries[0] ?? null,
    [libraries, selectedLibraryId]
  );

  const orderedCollections = useMemo(
    () => (activeLibrary ? buildOrderedCollections(activeLibrary.collections) : []),
    [activeLibrary]
  );

  const handleRunSync = async () => {
    if (!status?.online || !status?.apiEnabled) return;
    setSyncing(true);
    setErrorMsg(null);
    try {
      const params = new URLSearchParams();
      params.set('libraryType', activeLibrary?.libraryType ?? 'user');
      if (activeLibrary?.libraryType === 'group' && activeLibrary.groupId) {
        params.set('groupId', String(activeLibrary.groupId));
      }
      if (selectedCollectionKey) {
        params.set('collectionKey', selectedCollectionKey);
      }
      params.set('limit', limit);

      const res = await fetch(`/api/zotero/items?${params.toString()}`);
      const payload = (await res.json()) as { items?: BridgeZoteroItemPayload[]; error?: string };
      if (!res.ok || !payload.items) {
        throw new Error(payload.error || '拉取 Zotero 文献条目失败');
      }

      if (payload.items.length === 0) {
        setErrorMsg('所选分类文件夹下暂无文献条目，请切换其他分类重试');
        setSyncing(false);
        return;
      }

      await onSyncItems(payload.items, { removeSamples });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '同步本机 Zotero 失败');
    } finally {
      setSyncing(false);
    }
  };

  const handleImportJsonFile = async (file: File) => {
    setSyncing(true);
    setErrorMsg(null);
    try {
      const text = await file.text();
      const parsedItems = parseExportedZoteroJson(text);
      if (parsedItems.length === 0) {
        throw new Error('未在 JSON 文件中识别到有效的 Zotero / CSL-JSON 文献条目');
      }
      await onSyncItems(parsedItems, { removeSamples });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '解析 Zotero JSON 文件失败');
    } finally {
      setSyncing(false);
    }
  };

  if (!open) return null;

  const isReady = Boolean(status?.online && status?.apiEnabled);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl border border-amber-300/25 bg-[#0D111A] p-6 text-white shadow-2xl">
        <input
          ref={jsonInputRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) {
              handleImportJsonFile(f);
              e.target.value = '';
            }
          }}
        />

        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-300/35 bg-amber-500/15 font-mono text-sm font-bold text-amber-200">
              Z
            </div>
            <div>
              <h3 className="text-base font-bold text-amber-50">
                同步本机 Zotero 论文库 · 铸造学术卡牌
              </h3>
              <p className="text-xs text-white/55">
                只读安全连接 `127.0.0.1:23119` · 自动识别中科院分区 / JCR / CCF / IF
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-white/45 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Live Connection Banner */}
        <div className="mt-4 rounded-xl border border-white/10 bg-white/[0.04] p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-medium">
              {checking ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin text-amber-300" />
                  <span>正在探测本机 Zotero 桌面端 (127.0.0.1:23119)...</span>
                </>
              ) : isReady ? (
                <>
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  <span className="text-emerald-200">
                    Zotero 桌面端已连接
                    {typeof status?.totalItems === 'number' ? ` · 库内共 ${status.totalItems} 项` : ''}
                  </span>
                </>
              ) : (
                <>
                  <WifiOff className="h-4 w-4 text-amber-300" />
                  <span className="text-amber-200">
                    {status?.online && !status?.apiEnabled
                      ? '检测到 Zotero 已启动，需开启本地通信开关'
                      : '未检测到运行中的 Zotero 桌面端'}
                  </span>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={probeLocalZotero}
              disabled={checking}
              className="flex shrink-0 items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] text-white/75 hover:border-white/30 hover:text-white disabled:opacity-50"
            >
              <RefreshCw className={`h-3 w-3 ${checking ? 'animate-spin' : ''}`} />
              <span>重新检测</span>
            </button>
          </div>

          {!checking && !isReady && (
            <p className="mt-2 text-[11px] leading-relaxed text-white/55">
              {status?.online && !status?.apiEnabled
                ? '请在桌面 Zotero 顶部菜单打开「设置 → 高级」，勾选「允许此电脑上的其他应用程序与 Zotero 通信」后点击重新检测。'
                : '请先启动桌面端 Zotero 7（并在「设置 → 高级」勾选允许本地应用程序通信），或直接点击下方按钮导入导出的 Zotero CSL-JSON 文件。'}
            </p>
          )}
        </div>

        {/* Collection & Limit Controls */}
        <div className="mt-4 space-y-3.5">
          {libraries.length > 1 && (
            <div>
              <label className="mb-1 block text-xs text-white/65">选择文献库（个人库 / 群组库）</label>
              <select
                value={selectedLibraryId}
                onChange={(e) => {
                  setSelectedLibraryId(e.target.value);
                  setSelectedCollectionKey('');
                }}
                disabled={!isReady || syncing}
                className="w-full rounded-xl border border-white/15 bg-[#141925] px-3 py-2 text-xs text-white focus:border-amber-300/50 focus:outline-none disabled:opacity-50"
              >
                {libraries.map((lib) => (
                  <option key={lib.id} value={lib.id}>
                    {lib.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="mb-1 flex items-center gap-1.5 text-xs text-white/65">
              <FolderTree className="h-3.5 w-3.5 text-amber-300" />
              <span>选择同步范围（指定 Zotero 分类文件夹或全库最近更新）</span>
            </label>
            <select
              value={selectedCollectionKey}
              onChange={(e) => setSelectedCollectionKey(e.target.value)}
              disabled={!isReady || syncing}
              className="w-full rounded-xl border border-white/15 bg-[#141925] px-3 py-2 text-xs text-white focus:border-amber-300/50 focus:outline-none disabled:opacity-50"
            >
              <option value="">📚 全部文献（按最近修改时间排序）</option>
              {orderedCollections.map((col) => (
                <option key={col.key} value={col.key}>
                  {col.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs text-white/65">单次同步数量上限（增量合并，保留既有阅读进度）</label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { v: '30', label: '最近 30 篇' },
                  { v: '100', label: '最近 100 篇' },
                  { v: 'all', label: '全部文献' },
                ] as { v: '30' | '100' | 'all'; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.v}
                  type="button"
                  onClick={() => setLimit(opt.v)}
                  className={`rounded-xl border py-2 text-xs font-medium transition ${
                    limit === opt.v
                      ? 'border-amber-300/60 bg-amber-500/20 text-amber-100'
                      : 'border-white/12 bg-white/[0.03] text-white/60 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {hasSamplePapers && (
            <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-xs">
              <label className="flex cursor-pointer items-center gap-2 text-white/75">
                <input
                  type="checkbox"
                  checked={removeSamples}
                  onChange={(e) => setRemoveSamples(e.target.checked)}
                  className="h-3.5 w-3.5 accent-amber-400"
                />
                <span>同步成功后自动移除内置的 4 张顶刊示例卡</span>
              </label>
              <button
                type="button"
                onClick={async () => {
                  await onRemoveSamplePapers();
                }}
                className="flex shrink-0 items-center gap-1 text-[11px] text-rose-300/80 hover:text-rose-200"
              >
                <Trash2 className="h-3 w-3" />
                <span>立即移除示例</span>
              </button>
            </div>
          )}
        </div>

        {errorMsg && (
          <div className="mt-3 rounded-xl border border-rose-400/35 bg-rose-950/60 px-3 py-2 text-xs text-rose-200">
            {errorMsg}
          </div>
        )}

        {/* Footer Actions */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            disabled={syncing}
            onClick={() => jsonInputRef.current?.click()}
            className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.05] px-3.5 py-2 text-xs text-white/80 transition hover:border-white/30 hover:text-white disabled:opacity-50"
            title="支持导入从 Zotero 导出的 CSL-JSON 或 API JSON 文件"
          >
            <FileJson className="h-3.5 w-3.5 text-amber-300" />
            <span>导入 Zotero JSON</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-white/15 px-4 py-2 text-xs text-white/70 hover:text-white"
            >
              取消
            </button>
            <button
              type="button"
              disabled={!isReady || syncing}
              onClick={handleRunSync}
              className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-300 to-amber-500 px-4 py-2 text-xs font-bold text-slate-950 shadow-lg transition hover:brightness-105 disabled:opacity-40"
            >
              {syncing ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>正在铸造卡牌...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>开始增量同步</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
