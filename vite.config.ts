import { execFile } from 'node:child_process';
import fs from 'node:fs';
import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const ZOTERO_HOST = '127.0.0.1';
const ZOTERO_PORT = 23119;
const KEY_RE = /^[A-Za-z0-9]{8}$/;
const GROUP_ID_RE = /^\d+$/;
const SAFE_ZOTERO_URI_RE =
  /^zotero:\/\/(open-pdf|select)\/(library|groups\/\d+)(\/items\/[A-Za-z0-9]{8})?(\?page=\d+)?$/;

const ZOTERO_HEADERS: Record<string, string> = {
  'Zotero-API-Version': '3',
  'Zotero-Allowed-Request': '1',
  Accept: 'application/json',
};

const COVER_CACHE_DIR = path.join(process.cwd(), 'node_modules', '.cache', 'expo-journal-covers');
const inFlightCoverFetches = new Map<string, Promise<{ buf: Buffer; mime: string } | null>>();

const SPRINGER_JOURNAL_IDS: Record<string, string> = {
  nature: '41586',
  'nature materials': '41563',
  'nat. mater.': '41563',
  'nature communications': '41467',
  'nat. commun.': '41467',
  'scientific reports': '41598',
  'nature machine intelligence': '42256',
  'nat. mach. intell.': '42256',
  'nature methods': '41592',
  'nat. methods': '41592',
  'nature biotechnology': '41587',
  'nat. biotechnol.': '41587',
  'nature physics': '41567',
  'nature energy': '41560',
  'nature photonics': '41566',
  'nature nanotechnology': '41565',
  'nature chemistry': '41557',
  'npj computational materials': '41524',
  'rare metals': '12598',
};

const KNOWN_ELSEVIER_ISSNS: Record<string, string> = {
  'acta materialia': '13596454',
  'scripta materialia': '13596462',
  'journal of alloys and compounds': '09258388',
  'materials letters': '0167577X',
  'materials & design': '02641275',
  intermetallics: '09669795',
  'materials characterization': '10445803',
  'materials today communications': '23524928',
  'physics letters a': '03759601',
  'solid state communications': '00381098',
  'progress in natural science: materials international': '10020071',
  'international journal of refractory metals and hard materials': '02634368',
  cell: '00928674',
  'the lancet': '01406736',
};

const WIKI_TITLE_OVERRIDES: Record<string, string> = {
  science: 'Science_(journal)',
  'sci. adv.': 'Science_Advances',
  'sci. robot.': 'Science_Robotics',
  nature: 'Nature_(journal)',
  cell: 'Cell_(journal)',
  'physical review b': 'Physical_Review_B',
  'applied physics letters': 'Applied_Physics_Letters',
  'advanced materials': 'Advanced_Materials',
  'aip advances': 'AIP_Advances',
  'philosophical magazine': 'Philosophical_Magazine',
  'annual review of materials research': 'Annual_Review_of_Materials_Research',
};

function makeJournalSlug(venue: string, issn: string): string {
  const base = `${venue.toLowerCase().trim()}_${issn.toLowerCase().trim()}`
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 80);
  return base || 'unknown_journal';
}

function extractCleanIssn8(rawIssn: string, venueLower: string): string[] {
  const out: string[] = [];
  if (KNOWN_ELSEVIER_ISSNS[venueLower]) {
    out.push(KNOWN_ELSEVIER_ISSNS[venueLower]);
  }
  const parts = rawIssn.split(/[,;\s]+/);
  for (const p of parts) {
    const cleaned = p.replace(/[^0-9Xx]/g, '').toUpperCase();
    if (cleaned.length === 8 && !out.includes(cleaned)) {
      out.push(cleaned);
    }
  }
  return out;
}

async function fetchImageBuffer(url: string, timeoutMs = 6500): Promise<{ buf: Buffer; mime: string } | null> {
  if (!url.startsWith('https://')) return null;
  const MAX_COVER_BYTES = 5 * 1024 * 1024;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
      },
      redirect: 'follow',
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (!ct.startsWith('image/') || ct.includes('svg')) return null;
    const declaredLen = Number(res.headers.get('content-length') || '0');
    if (declaredLen > MAX_COVER_BYTES) return null;
    const ab = await res.arrayBuffer();
    if (ab.byteLength < 1800 || ab.byteLength > MAX_COVER_BYTES) return null;
    return { buf: Buffer.from(ab), mime: ct.split(';')[0] || 'image/jpeg' };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function resolveAndDownloadJournalCover(
  venue: string,
  issn: string
): Promise<{ buf: Buffer; mime: string } | null> {
  const slug = makeJournalSlug(venue, issn);
  await fs.promises.mkdir(COVER_CACHE_DIR, { recursive: true }).catch(() => {});
  const cacheFile = path.join(COVER_CACHE_DIR, `${slug}.img`);
  const cacheMimeFile = path.join(COVER_CACHE_DIR, `${slug}.mime`);

  try {
    const stat = await fs.promises.stat(cacheFile);
    if (stat.isFile() && stat.size > 1800) {
      const buf = await fs.promises.readFile(cacheFile);
      const mime = (await fs.promises.readFile(cacheMimeFile, 'utf8').catch(() => 'image/jpeg')).trim();
      return { buf, mime: mime || 'image/jpeg' };
    }
  } catch {
    // Cache miss -> download from web
  }

  const existingJob = inFlightCoverFetches.get(slug);
  if (existingJob) return existingJob;

  const job = (async (): Promise<{ buf: Buffer; mime: string } | null> => {
    const venueLower = venue.trim().toLowerCase();
    let result: { buf: Buffer; mime: string } | null = null;

    // Tier 1A: Springer Nature Official Cover CDN
    const springerId = SPRINGER_JOURNAL_IDS[venueLower];
    if (springerId) {
      result =
        (await fetchImageBuffer(
          `https://media.springernature.com/w300/springer-static/cover/journal/${springerId}.jpg`
        )) ??
        (await fetchImageBuffer(
          `https://media.springernature.com/w300/springer-static/cover-hires/journal/${springerId}`
        ));
    }

    // Tier 1B: Elsevier Official ScienceDirect Cover CDN (`ars.els-cdn.com/content/image/X<ISSN>.jpg`)
    if (!result) {
      const issnCandidates = extractCleanIssn8(issn, venueLower);
      for (const code of issnCandidates) {
        result = await fetchImageBuffer(`https://ars.els-cdn.com/content/image/X${code}.jpg`, 4500);
        if (result) break;
      }
    }

    // Tier 2: Wikipedia Official Journal Infobox Cover Image
    if (!result && venue.trim()) {
      const wikiCandidates = [
        WIKI_TITLE_OVERRIDES[venueLower],
        venue.trim().replace(/\s+/g, '_'),
        `${venue.trim().replace(/\s+/g, '_')}_(journal)`,
      ].filter((x): x is string => Boolean(x));

      for (const wt of wikiCandidates) {
        try {
          const sumRes = await fetch(
            `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(wt)}`,
            { headers: { 'User-Agent': 'Expo3DReader/1.0 (https://localhost)' } }
          );
          if (!sumRes.ok) continue;
          const sumJson = (await sumRes.json()) as {
            thumbnail?: { source?: string };
            originalimage?: { source?: string };
          };
          const imgUrl = sumJson.thumbnail?.source || sumJson.originalimage?.source;
          if (imgUrl && !/commons-logo|lock-red|oojs_ui/i.test(imgUrl)) {
            result = await fetchImageBuffer(imgUrl, 5500);
            if (result) break;
          }
        } catch {
          // continue
        }
      }
    }

    // Tier 3: Bing Async Portrait Journal Cover Search (covers PRL, PSSB, Science, CVPR, NeurIPS & any journal!)
    if (!result && venue.trim()) {
      try {
        const searchQuery = /cvpr|iccv|eccv|neurips|icml|iclr|aaai|acl/i.test(venueLower)
          ? `${venue} conference proceedings cover`
          : `"${venue}" journal cover ${issn.split(',')[0] || ''}`.trim();
        const bingUrl = `https://cn.bing.com/images/async?q=${encodeURIComponent(searchQuery)}&first=0&count=10&mmasync=1`;
        const htmlRes = await fetch(bingUrl, {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          },
        });
        if (htmlRes.ok) {
          const html = await htmlRes.text();
          const rawUrls = [
            ...html.matchAll(/https:\/\/tse\d-mm\.cn\.bing\.net\/th\/id\/OIP[^\s"&<>]+/g),
          ].map((m) => m[0].replace(/\?.*$/, ''));
          const uniqueUrls = Array.from(new Set(rawUrls));
          // Prefer portrait book/journal cover aspect ratios (`HaJ*` / `HaK*` / `HaL*` in Bing OIP IDs)
          const sorted = [
            ...uniqueUrls.filter((u) => /Ha[JKL]/i.test(u)),
            ...uniqueUrls.filter((u) => !/Ha[JKL]/i.test(u)),
          ];
          for (const candidateBase of sorted.slice(0, 3)) {
            result = await fetchImageBuffer(`${candidateBase}?w=474`, 5000);
            if (result) break;
          }
        }
      } catch {
        // ignore
      }
    }

    if (result) {
      await fs.promises.writeFile(cacheFile, result.buf).catch(() => {});
      await fs.promises.writeFile(cacheMimeFile, result.mime, 'utf8').catch(() => {});
    }
    return result;
  })();

  inFlightCoverFetches.set(slug, job);
  try {
    return await job;
  } finally {
    inFlightCoverFetches.delete(slug);
  }
}

function isLoopbackAddress(addr: string | undefined): boolean {
  if (!addr) return false;
  return (
    addr === '127.0.0.1' ||
    addr === '::1' ||
    addr === '::ffff:127.0.0.1' ||
    addr === 'localhost'
  );
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

interface DirectHttpResponse {
  status: number;
  headers: http.IncomingHttpHeaders;
  body: Buffer;
}

function zoteroHttpGet(reqPath: string, timeoutMs = 4500): Promise<DirectHttpResponse> {
  return new Promise((resolve, reject) => {
    const req = http.get(
      {
        hostname: ZOTERO_HOST,
        port: ZOTERO_PORT,
        path: reqPath,
        headers: ZOTERO_HEADERS,
        agent: false,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => {
          resolve({
            status: res.statusCode || 500,
            headers: res.headers,
            body: Buffer.concat(chunks),
          });
        });
      }
    );
    req.setTimeout(timeoutMs, () => {
      req.destroy(new Error('Timeout connecting to local Zotero'));
    });
    req.on('error', reject);
  });
}

function readZoteroProfileDirs(): { dataDir: string; baseAttachmentPath: string | null } {
  const home = os.homedir();
  const defaultDataDir = path.join(home, 'Zotero');
  const profileRoots = [
    path.join(home, 'Library', 'Application Support', 'Zotero', 'Profiles'),
    path.join(home, '.zotero', 'zotero'),
    path.join(process.env.APPDATA || '', 'Zotero', 'Zotero', 'Profiles'),
  ];

  let dataDir = defaultDataDir;
  let baseAttachmentPath: string | null = null;

  for (const root of profileRoots) {
    try {
      if (!root || !fs.existsSync(root)) continue;
      const entries = fs
        .readdirSync(root, { withFileTypes: true })
        .filter((e) => e.isDirectory())
        .sort((a, b) => Number(b.name.includes('default')) - Number(a.name.includes('default')));
      for (const ent of entries) {
        const prefsFile = path.join(root, ent.name, 'prefs.js');
        if (!fs.existsSync(prefsFile)) continue;
        const text = fs.readFileSync(prefsFile, 'utf8');
        const baseMatch = text.match(
          /user_pref\("extensions\.zotero\.baseAttachmentPath",\s*"([^"]+)"\)/
        );
        if (baseMatch && baseMatch[1]) {
          baseAttachmentPath = baseMatch[1];
        }
        const dirMatch = text.match(
          /user_pref\("extensions\.zotero\.dataDir",\s*"([^"]+)"\)/
        );
        if (dirMatch && dirMatch[1]) {
          dataDir = dirMatch[1];
        }
        if (baseAttachmentPath) {
          return { dataDir, baseAttachmentPath };
        }
      }
    } catch {
      // ignore unreadable profile roots
    }
  }

  return { dataDir, baseAttachmentPath };
}

function resolveZoteroItemPdfPath(
  attachmentKey: string,
  itemJson: RawZoteroItem
): string | null {
  const enclosureHref = itemJson.links?.enclosure?.href;
  if (typeof enclosureHref === 'string' && enclosureHref.startsWith('file://')) {
    try {
      const p = fileURLToPath(enclosureHref);
      if (p && !p.includes('\0') && p.toLowerCase().endsWith('.pdf') && fs.existsSync(p)) {
        return p;
      }
    } catch {
      // continue
    }
  }

  const rawDataPath = typeof itemJson.data?.path === 'string' ? itemJson.data.path.trim() : '';
  const { dataDir, baseAttachmentPath } = readZoteroProfileDirs();

  if (rawDataPath.startsWith('attachments:')) {
    if (!baseAttachmentPath) return null;
    const rel = rawDataPath.slice('attachments:'.length).replace(/^[\\/]+/, '');
    const resolvedBase = path.resolve(baseAttachmentPath);
    const candidate = path.resolve(resolvedBase, rel);
    if (
      (candidate.startsWith(resolvedBase + path.sep) || candidate === resolvedBase) &&
      !candidate.includes('\0') &&
      candidate.toLowerCase().endsWith('.pdf') &&
      fs.existsSync(candidate)
    ) {
      return candidate;
    }
    return null;
  }

  if (rawDataPath && path.isAbsolute(rawDataPath)) {
    if (
      !rawDataPath.includes('\0') &&
      rawDataPath.toLowerCase().endsWith('.pdf') &&
      fs.existsSync(rawDataPath)
    ) {
      return rawDataPath;
    }
  }

  const storageItemDir = path.join(dataDir, 'storage', attachmentKey);
  try {
    if (fs.existsSync(storageItemDir)) {
      const files = fs.readdirSync(storageItemDir);
      const pdfFile = files.find((f) => f.toLowerCase().endsWith('.pdf'));
      if (pdfFile) {
        return path.join(storageItemDir, pdfFile);
      }
    }
  } catch {
    // ignore
  }

  return null;
}

function launchSafeZoteroUri(uri: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const platform = process.platform;
    // Use explorer.exe directly on Windows to avoid cmd.exe shell metacharacter parsing
    const cmd =
      platform === 'darwin' ? 'open' : platform === 'win32' ? 'explorer.exe' : 'xdg-open';
    execFile(cmd, [uri], { timeout: 4000 }, (err) => {
      if (err && platform !== 'win32') reject(err);
      else resolve();
    });
  });
}

interface RawZoteroCollection {
  key: string;
  data?: {
    key?: string;
    name?: string;
    parentCollection?: string | false;
  };
}

interface RawZoteroGroup {
  id: number;
  data?: {
    id?: number;
    name?: string;
  };
}

interface RawZoteroItem {
  key: string;
  meta?: {
    numChildren?: number;
  };
  links?: {
    enclosure?: {
      type?: string;
      href?: string;
    };
    attachment?: {
      href?: string;
      attachmentType?: string;
    };
  };
  data?: Record<string, unknown>;
}

async function runWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await worker(items[idx]);
    }
  });
  await Promise.all(runners);
  return results;
}

function createZoteroMiddleware() {
  return async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const rawUrl = req.url || '';
    if (!rawUrl.startsWith('/api/zotero/')) {
      next();
      return;
    }

    if (!isLoopbackAddress(req.socket?.remoteAddress)) {
      sendJson(res, 403, { error: 'Forbidden: Zotero local bridge is restricted to 127.0.0.1' });
      return;
    }

    if (req.method !== 'GET') {
      sendJson(res, 405, { error: 'Method Not Allowed: Read-only bridge' });
      return;
    }

    const parsedUrl = new URL(rawUrl, 'http://127.0.0.1');
    const pathname = parsedUrl.pathname;

    try {
      // 0A. GET /api/zotero/journal-cover?venue=...&issn=... (Fetches & caches real journal cover!)
      if (pathname === '/api/zotero/journal-cover') {
        const venue = (parsedUrl.searchParams.get('venue') || '').trim().slice(0, 140);
        const issn = (parsedUrl.searchParams.get('issn') || '').trim().slice(0, 60);
        if (!venue && !issn) {
          sendJson(res, 400, { error: 'Missing venue or issn' });
          return;
        }
        const cover = await resolveAndDownloadJournalCover(venue, issn);
        if (!cover) {
          sendJson(res, 404, { error: 'Journal cover not found' });
          return;
        }
        res.statusCode = 200;
        res.setHeader('Content-Type', cover.mime);
        res.setHeader('Content-Length', String(cover.buf.length));
        res.setHeader('Cache-Control', 'public, max-age=604800');
        res.end(cover.buf);
        return;
      }

      // 0B. GET /api/zotero/open?uri=zotero://...
      if (pathname === '/api/zotero/open') {
        const uri = parsedUrl.searchParams.get('uri') || '';
        if (!SAFE_ZOTERO_URI_RE.test(uri)) {
          sendJson(res, 400, { error: 'Invalid zotero:// URI' });
          return;
        }
        await launchSafeZoteroUri(uri);
        sendJson(res, 200, { ok: true, uri });
        return;
      }

      // 1. GET /api/zotero/ping
      if (pathname === '/api/zotero/ping') {
        try {
          const apiRes = await zoteroHttpGet('/api/users/0/items/top?limit=1', 2000);
          if (apiRes.status >= 200 && apiRes.status < 300) {
            const totalHeader = apiRes.headers['total-results'];
            const total = Number(Array.isArray(totalHeader) ? totalHeader[0] : totalHeader || '0');
            const verHeader = apiRes.headers['x-zotero-version'];
            const zoteroVersion = Array.isArray(verHeader) ? verHeader[0] : verHeader || undefined;
            sendJson(res, 200, {
              online: true,
              apiEnabled: true,
              totalItems: total,
              zoteroVersion,
            });
            return;
          }
          const connRes = await zoteroHttpGet('/connector/ping', 1200).catch(() => null);
          if (connRes && connRes.status >= 200 && connRes.status < 300) {
            sendJson(res, 200, {
              online: true,
              apiEnabled: false,
              reason: 'api_disabled',
              message:
                '检测到 Zotero 正在运行，请在 Zotero「设置 → 高级」勾选「允许此电脑上的其他应用程序与 Zotero 通信」',
            });
            return;
          }
          sendJson(res, 200, { online: false, apiEnabled: false, reason: 'http_error' });
        } catch {
          sendJson(res, 200, { online: false, apiEnabled: false, reason: 'offline' });
        }
        return;
      }

      // 2. GET /api/zotero/collections
      if (pathname === '/api/zotero/collections') {
        const userColsRes = await zoteroHttpGet('/api/users/0/collections?limit=100');
        if (userColsRes.status < 200 || userColsRes.status >= 300) {
          sendJson(res, 502, {
            error: '无法读取本机 Zotero 分类目录，请确认已在 Zotero 高级设置中启用本地通信 API',
          });
          return;
        }
        const userColsRaw = JSON.parse(userColsRes.body.toString('utf8')) as RawZoteroCollection[];
        const libraries: {
          id: string;
          libraryType: 'user' | 'group';
          groupId?: number;
          name: string;
          collections: { key: string; name: string; parentKey: string | null }[];
        }[] = [
          {
            id: 'user:0',
            libraryType: 'user',
            name: '我的文献库 (Personal)',
            collections: userColsRaw.map((c) => ({
              key: c.key || String(c.data?.key || ''),
              name: String(c.data?.name || '未命名分类'),
              parentKey:
                typeof c.data?.parentCollection === 'string' ? c.data.parentCollection : null,
            })),
          },
        ];

        try {
          const groupsRes = await zoteroHttpGet('/api/users/0/groups?limit=50', 2500);
          if (groupsRes.status >= 200 && groupsRes.status < 300) {
            const groups = JSON.parse(groupsRes.body.toString('utf8')) as RawZoteroGroup[];
            for (const g of groups) {
              const gid = g.id ?? g.data?.id;
              if (typeof gid !== 'number') continue;
              const gColsRes = await zoteroHttpGet(
                `/api/groups/${gid}/collections?limit=100`,
                2500
              );
              const gCols =
                gColsRes.status >= 200 && gColsRes.status < 300
                  ? (JSON.parse(gColsRes.body.toString('utf8')) as RawZoteroCollection[])
                  : [];
              libraries.push({
                id: `group:${gid}`,
                libraryType: 'group',
                groupId: gid,
                name: `群组 · ${String(g.data?.name || gid)}`,
                collections: gCols.map((c) => ({
                  key: c.key || String(c.data?.key || ''),
                  name: String(c.data?.name || '未命名分类'),
                  parentKey:
                    typeof c.data?.parentCollection === 'string' ? c.data.parentCollection : null,
                })),
              });
            }
          }
        } catch {
          // optional
        }

        sendJson(res, 200, { libraries });
        return;
      }

      // 3. GET /api/zotero/items
      if (pathname === '/api/zotero/items') {
        const libraryType = parsedUrl.searchParams.get('libraryType') === 'group' ? 'group' : 'user';
        const groupIdParam = parsedUrl.searchParams.get('groupId') || '';
        const collectionKey = parsedUrl.searchParams.get('collectionKey') || '';
        const limitParam = parsedUrl.searchParams.get('limit') || '30';

        if (libraryType === 'group' && !GROUP_ID_RE.test(groupIdParam)) {
          sendJson(res, 400, { error: 'Invalid groupId' });
          return;
        }
        if (collectionKey && !KEY_RE.test(collectionKey)) {
          sendJson(res, 400, { error: 'Invalid collectionKey' });
          return;
        }

        const libPrefix = libraryType === 'group' ? `groups/${groupIdParam}` : 'users/0';
        const maxItems =
          limitParam === 'all' ? 500 : Math.min(200, Math.max(1, parseInt(limitParam, 10) || 30));

        const colMap = new Map<string, string>();
        try {
          const colsRes = await zoteroHttpGet(`/api/${libPrefix}/collections?limit=100`, 2500);
          if (colsRes.status >= 200 && colsRes.status < 300) {
            const cols = JSON.parse(colsRes.body.toString('utf8')) as RawZoteroCollection[];
            for (const c of cols) {
              const k = c.key || String(c.data?.key || '');
              const n = String(c.data?.name || '').trim();
              if (k && n) colMap.set(k, n);
            }
          }
        } catch {
          // ignore
        }

        const baseCollectionSegment = collectionKey ? `/collections/${collectionKey}` : '';
        const rawTopItems: RawZoteroItem[] = [];
        let start = 0;

        while (rawTopItems.length < maxItems) {
          const pageSize = Math.min(100, maxItems - rawTopItems.length);
          const itemsPath = `/api/${libPrefix}${baseCollectionSegment}/items/top?limit=${pageSize}&start=${start}&sort=dateModified&direction=desc`;
          const pageRes = await zoteroHttpGet(itemsPath, 6000);
          if (pageRes.status < 200 || pageRes.status >= 300) {
            sendJson(res, 502, { error: `Zotero API 返回状态 ${pageRes.status}` });
            return;
          }
          const pageItems = JSON.parse(pageRes.body.toString('utf8')) as RawZoteroItem[];
          if (!Array.isArray(pageItems) || pageItems.length === 0) break;
          rawTopItems.push(...pageItems);
          if (pageItems.length < pageSize) break;
          start += pageItems.length;
        }

        const bibliographicItems = rawTopItems.filter((it) => {
          const itemType = String(it.data?.itemType || '');
          return itemType !== 'note' && itemType !== 'annotation' && itemType !== 'attachment';
        });

        const enriched = await runWithConcurrency(bibliographicItems, 10, async (item) => {
          let attachmentKey: string | undefined;

          const directAtt = item.links?.attachment;
          if (directAtt?.attachmentType === 'application/pdf' && typeof directAtt.href === 'string') {
            const m = directAtt.href.match(/\/items\/([A-Za-z0-9]{8})$/);
            if (m) attachmentKey = m[1];
          }

          const numChildren = item.meta?.numChildren ?? 0;
          if (!attachmentKey && numChildren > 0 && KEY_RE.test(item.key)) {
            try {
              const childRes = await zoteroHttpGet(
                `/api/${libPrefix}/items/${item.key}/children?limit=25`,
                2500
              );
              if (childRes.status >= 200 && childRes.status < 300) {
                const children = JSON.parse(childRes.body.toString('utf8')) as RawZoteroItem[];
                const pdfChild = children.find((ch) => {
                  if (ch.data?.itemType !== 'attachment') return false;
                  const ct = String(ch.data?.contentType || '').toLowerCase();
                  const fn = String(
                    ch.data?.filename || ch.data?.path || ch.data?.title || ''
                  ).toLowerCase();
                  const href = String(ch.links?.enclosure?.href || '').toLowerCase();
                  return ct === 'application/pdf' || fn.endsWith('.pdf') || href.endsWith('.pdf');
                });
                if (pdfChild && KEY_RE.test(pdfChild.key)) {
                  attachmentKey = pdfChild.key;
                }
              }
            } catch {
              // ignore
            }
          }

          const dataCols = Array.isArray(item.data?.collections)
            ? (item.data?.collections as unknown[]).filter((k): k is string => typeof k === 'string')
            : [];
          const collectionKeys =
            collectionKey && !dataCols.includes(collectionKey)
              ? [collectionKey, ...dataCols]
              : dataCols;
          const collectionNames = collectionKeys
            .map((k) => colMap.get(k))
            .filter((n): n is string => Boolean(n));

          return {
            key: item.key,
            libraryType,
            groupId: libraryType === 'group' ? Number(groupIdParam) : undefined,
            attachmentKey,
            collectionKeys,
            collectionNames,
            data: item.data ?? {},
          };
        });

        sendJson(res, 200, { items: enriched });
        return;
      }

      // 4. GET /api/zotero/file/:attachmentKey
      if (pathname.startsWith('/api/zotero/file/')) {
        const attachmentKey = pathname.slice('/api/zotero/file/'.length).trim();
        if (!KEY_RE.test(attachmentKey)) {
          sendJson(res, 400, { error: 'Invalid Zotero attachment key' });
          return;
        }

        const libraryType = parsedUrl.searchParams.get('libraryType') === 'group' ? 'group' : 'user';
        const groupIdParam = parsedUrl.searchParams.get('groupId') || '';
        if (libraryType === 'group' && !GROUP_ID_RE.test(groupIdParam)) {
          sendJson(res, 400, { error: 'Invalid groupId' });
          return;
        }

        const libPrefix = libraryType === 'group' ? `groups/${groupIdParam}` : 'users/0';

        const metaRes = await zoteroHttpGet(`/api/${libPrefix}/items/${attachmentKey}`, 3500);
        if (metaRes.status < 200 || metaRes.status >= 300) {
          sendJson(res, 404, { error: '在 Zotero 本地库中未找到该 PDF 附件记录' });
          return;
        }

        const itemJson = JSON.parse(metaRes.body.toString('utf8')) as RawZoteroItem;
        if (itemJson.data?.itemType !== 'attachment') {
          sendJson(res, 400, { error: '目标条目不是有效的 Zotero 附件' });
          return;
        }

        const directFileRes = await zoteroHttpGet(
          `/api/${libPrefix}/items/${attachmentKey}/file`,
          6000
        ).catch(() => null);

        if (
          directFileRes &&
          directFileRes.status >= 200 &&
          directFileRes.status < 300 &&
          directFileRes.body.length > 64
        ) {
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/pdf');
          res.setHeader('Content-Length', String(directFileRes.body.length));
          res.setHeader('Cache-Control', 'no-store');
          res.end(directFileRes.body);
          return;
        }

        const safePdfPath = resolveZoteroItemPdfPath(attachmentKey, itemJson);
        if (!safePdfPath) {
          sendJson(res, 404, {
            error: '未在本地磁盘找到对应的 .pdf 附件文件，请检查云盘同步状态或在 Zotero 中打开',
          });
          return;
        }

        const stat = await fs.promises.stat(safePdfPath);
        if (!stat.isFile()) {
          sendJson(res, 400, { error: 'Invalid PDF file target' });
          return;
        }

        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Length', String(stat.size));
        res.setHeader('Cache-Control', 'no-store');
        const stream = fs.createReadStream(safePdfPath);
        stream.on('error', () => {
          if (!res.headersSent) {
            sendJson(res, 500, { error: '读取本地 PDF 文件流失败' });
          } else {
            res.end();
          }
        });
        stream.pipe(res);
        return;
      }

      sendJson(res, 404, { error: 'Unknown Zotero bridge endpoint' });
    } catch (err) {
      sendJson(res, 502, {
        error:
          err instanceof Error
            ? `连接本机 Zotero 失败: ${err.message}`
            : '连接本机 Zotero (127.0.0.1:23119) 失败，请确认 Zotero 桌面端已启动',
      });
    }
  };
}

export function zoteroLocalBridgePlugin(): Plugin {
  const middleware = createZoteroMiddleware();
  return {
    name: 'zotero-local-bridge',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), zoteroLocalBridgePlugin()],
  optimizeDeps: {
    include: ['pdfjs-dist'],
  },
  build: {
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three'],
          pdfjs: ['pdfjs-dist'],
          parsers: ['jszip', 'marked', 'dompurify', 'idb'],
        },
      },
    },
  },
});
