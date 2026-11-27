import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  FileJson,
  Loader2,
  RefreshCw,
  Smartphone,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import {
  parseExportedZoteroJson,
  type BridgeZoteroItemPayload,
} from '../parsers/zoteroParser';
import { isCapacitorNative, useIsMobileViewport } from '../utils/platform';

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
      const prefix = depth > 0 ? `${'　'.repeat(depth)}└ ` : '';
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
    zoteroVersion?: string;
    message?: string;
  } | null>(null);

  const [libraries, setLibraries] = useState<ZoteroLibraryInfo[]>([]);
  const [selectedLibraryId, setSelectedLibraryId] = useState('user:0');
  const [selectedCollectionKey, setSelectedCollectionKey] = useState('');
  const [limit, setLimit] = useState<'30' | '100' | 'all'>('30');
  const [removeSamples, setRemoveSamples] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const isMobile = useIsMobileViewport(700);
  const isMobileOrNative = isMobile || isCapacitorNative();

  const jsonInputRef = useRef<HTMLInputElement | null>(null);

  const probeLocalZotero = useCallback(async () => {
    if (isMobileOrNative) {
      setStatus({ online: false, apiEnabled: false });
      return;
    }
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
        zoteroVersion?: string;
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

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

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
        setErrorMsg('所选分类下暂无文献条目，请切换其他分类重试');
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
    <div
      className="ts-modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="ts-modal max-w-lg p-6"
        role="dialog"
        aria-modal="true"
        aria-labelledby="zotero-modal-title"
      >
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
          <div>
            <h3 id="zotero-modal-title" className="text-[16px] font-semibold">
              同步本地 Zotero 文献库
            </h3>
            <p style={{ color: 'var(--muted)' }} className="mt-1 text-[12.5px]">
              只读连接本机 Zotero (127.0.0.1:23119)，自动识别中科院分区、JCR、CCF 与 IF
            </p>
          </div>
          <button
            type="button"
            aria-label="关闭同步弹窗"
            onClick={onClose}
            className="ts-icon-btn"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Live Connection Status (Desktop) vs Clean Offline Import Guide (Mobile / Android) */}
        {isMobileOrNative ? (
          <div
            style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--line)' }}
            className="mt-4 rounded-[10px] border p-3.5"
          >
            <div className="flex items-center gap-2 text-[12.5px] font-medium">
              <Smartphone style={{ color: 'var(--accent)' }} className="h-4 w-4 shrink-0" />
              <span>移动端离线导入模式</span>
            </div>
            <p
              style={{ color: 'var(--muted)' }}
              className="mt-1.5 text-[12px] leading-relaxed"
            >
              手机端支持导入从电脑 Zotero 导出的 CSL-JSON 文件批量铸造全息学术卡牌；若需直接阅读论文原文，可在主书架点击「导入书籍」选择手机本地 PDF 文件。
            </p>
          </div>
        ) : (
          <div
            style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--line)' }}
            className="mt-4 rounded-[10px] border p-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[12.5px] font-medium">
                {checking ? (
                  <>
                    <Loader2 style={{ color: 'var(--muted)' }} className="h-4 w-4 animate-spin" />
                    <span>正在检测本机 Zotero 桌面端...</span>
                  </>
                ) : isReady ? (
                  <>
                    <CheckCircle2 style={{ color: 'var(--success)' }} className="h-4 w-4" />
                    <span>
                      Zotero {status?.zoteroVersion ? `${status.zoteroVersion} ` : ''}已连接
                      {typeof status?.totalItems === 'number'
                        ? ` · 库内共 ${status.totalItems} 项`
                        : ''}
                    </span>
                  </>
                ) : (
                  <>
                    <WifiOff style={{ color: 'var(--muted)' }} className="h-4 w-4" />
                    <span>
                      {status?.online && !status?.apiEnabled
                        ? 'Zotero 已启动，需开启本地通信开关'
                        : '未检测到运行中的 Zotero 桌面端'}
                    </span>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={probeLocalZotero}
                disabled={checking}
                className="ts-btn ts-btn--secondary ts-btn--sm"
              >
                <RefreshCw className={`h-3 w-3 ${checking ? 'animate-spin' : ''}`} />
                <span>重新检测</span>
              </button>
            </div>

            {!checking && !isReady && (
              <p
                style={{ color: 'var(--muted)' }}
                className="mt-2 text-[12px] leading-relaxed"
              >
                {status?.online && !status?.apiEnabled
                  ? '请在桌面 Zotero 打开「设置 → 高级」，勾选「允许此电脑上的其他应用程序与 Zotero 通信」后重新检测。'
                  : '请先启动桌面端 Zotero 并开启本地通信权限，或直接点击左下角导入导出的 CSL-JSON 文件。'}
              </p>
            )}
          </div>
        )}

        {/* Form Controls */}
        <div className="mt-4 space-y-4">
          {libraries.length > 1 && (
            <div>
              <label
                htmlFor="zotero-library-select"
                style={{ color: 'var(--ink-secondary)' }}
                className="mb-1.5 block text-[12.5px] font-medium"
              >
                文献库
              </label>
              <select
                id="zotero-library-select"
                value={selectedLibraryId}
                onChange={(e) => {
                  setSelectedLibraryId(e.target.value);
                  setSelectedCollectionKey('');
                }}
                disabled={!isReady || syncing}
                className="ts-select"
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
            <label
              htmlFor="zotero-collection-select"
              style={{ color: 'var(--ink-secondary)' }}
              className="mb-1.5 block text-[12.5px] font-medium"
            >
              同步分类范围
            </label>
            <select
              id="zotero-collection-select"
              value={selectedCollectionKey}
              onChange={(e) => setSelectedCollectionKey(e.target.value)}
              disabled={!isReady || syncing}
              className="ts-select"
            >
              <option value="">全部文献（按最近修改时间排序）</option>
              {orderedCollections.map((col) => (
                <option key={col.key} value={col.key}>
                  {col.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <span
              style={{ color: 'var(--ink-secondary)' }}
              className="mb-1.5 block text-[12.5px] font-medium"
            >
              单次同步上限（增量合并，保留既有阅读进度）
            </span>
            <div className="ts-seg grid w-full grid-cols-3" role="group" aria-label="同步数量上限">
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
                  data-active={limit === opt.v}
                  onClick={() => setLimit(opt.v)}
                  className="ts-seg__item w-full"
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {hasSamplePapers && (
            <div
              style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--line)' }}
              className="flex items-center justify-between rounded-[8px] border px-3.5 py-2.5 text-[12.5px]"
            >
              <label
                style={{ color: 'var(--ink-secondary)' }}
                className="flex cursor-pointer items-center gap-2"
              >
                <input
                  type="checkbox"
                  checked={removeSamples}
                  onChange={(e) => setRemoveSamples(e.target.checked)}
                  className="h-4 w-4 accent-[var(--ink)]"
                />
                <span>同步成功后自动移除 4 篇内置示例文献</span>
              </label>
              <button
                type="button"
                onClick={async () => {
                  await onRemoveSamplePapers();
                }}
                style={{ color: 'var(--danger)' }}
                className="flex shrink-0 items-center gap-1 text-[12px] hover:opacity-80"
              >
                <Trash2 className="h-3 w-3" />
                <span>立即移除</span>
              </button>
            </div>
          )}
        </div>

        {errorMsg && (
          <div
            style={{
              backgroundColor: 'var(--danger-soft)',
              borderColor: 'var(--danger)',
              color: 'var(--danger)',
            }}
            className="mt-4 rounded-[8px] border px-3.5 py-2.5 text-[12.5px]"
          >
            {errorMsg}
          </div>
        )}

        {/* Footer Actions */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            disabled={syncing}
            onClick={() => jsonInputRef.current?.click()}
            title="导入从 Zotero 导出的 CSL-JSON 或 API JSON 文件"
            className="ts-btn ts-btn--secondary"
          >
            <FileJson className="h-3.5 w-3.5" />
            <span>导入 JSON 文件</span>
          </button>

          <div className="flex items-center gap-2">
            <button type="button" onClick={onClose} className="ts-btn ts-btn--subtle">
              取消
            </button>
            <button
              type="button"
              disabled={!isReady || syncing}
              onClick={handleRunSync}
              className="ts-btn ts-btn--primary"
            >
              {syncing ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>正在同步...</span>
                </>
              ) : (
                <span>开始增量同步</span>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
