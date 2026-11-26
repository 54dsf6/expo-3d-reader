import JSZip from 'jszip';
import DOMPurify from 'dompurify';
import type { ParsedBook, ParsedChapter } from '../types';
import { computeTextThickness, formatCharCount } from './txtParser';

function normalizeZipPath(baseDir: string, relativeHref: string): string {
  const cleanHref = decodeURIComponent(relativeHref.split('#')[0].split('?')[0]);
  if (cleanHref.startsWith('/')) return cleanHref.slice(1);
  const stack = baseDir ? baseDir.split('/').filter(Boolean) : [];
  for (const seg of cleanHref.split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') {
      stack.pop();
    } else {
      stack.push(seg);
    }
  }
  return stack.join('/');
}

function getDirname(path: string): string {
  const idx = path.lastIndexOf('/');
  return idx === -1 ? '' : path.slice(0, idx);
}

function parseXml(xmlText: string, mime: DOMParserSupportedType = 'application/xml'): Document {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, mime);
  if (doc.querySelector('parsererror') && mime !== 'text/html') {
    return parser.parseFromString(xmlText, 'text/html');
  }
  return doc;
}

function findByLocalName(root: Document | Element, localName: string): Element[] {
  const target = localName.toLowerCase();
  const all = Array.from(root.getElementsByTagName('*'));
  return all.filter((el) => {
    const ln = (el.localName || '').toLowerCase();
    const tn = (el.tagName || '').toLowerCase();
    return ln === target || tn === target || tn.endsWith(`:${target}`);
  });
}

function firstTextByLocalName(root: Document | Element, localNames: string[]): string | undefined {
  for (const name of localNames) {
    for (const el of findByLocalName(root, name)) {
      const txt = el.textContent?.trim();
      if (txt) return txt;
    }
  }
  return undefined;
}

interface ManifestItem {
  id: string;
  href: string;
  zipPath: string;
  mediaType: string;
  properties: string;
}

async function readOpfContext(zip: JSZip) {
  const containerFile = zip.file('META-INF/container.xml');
  let opfPath = '';
  if (containerFile) {
    const containerXml = await containerFile.async('string');
    const containerDoc = parseXml(containerXml);
    opfPath = findByLocalName(containerDoc, 'rootfile')[0]?.getAttribute('full-path') ?? '';
  }
  if (!opfPath) {
    const fallbackOpf = Object.keys(zip.files).find((name) => name.toLowerCase().endsWith('.opf'));
    if (!fallbackOpf) {
      throw new Error('无法在 EPUB 中找到 OPF 元数据清单');
    }
    opfPath = fallbackOpf;
  }

  const opfFile = zip.file(opfPath);
  if (!opfFile) {
    throw new Error(`EPUB 清单文件缺失: ${opfPath}`);
  }

  const opfXml = await opfFile.async('string');
  const opfDoc = parseXml(opfXml);
  const opfDir = getDirname(opfPath);

  const metadataEl = findByLocalName(opfDoc, 'metadata')[0] ?? opfDoc.documentElement;
  const title = firstTextByLocalName(metadataEl, ['title']);
  const author = firstTextByLocalName(metadataEl, ['creator', 'author']);
  const description = firstTextByLocalName(metadataEl, ['description']);

  const manifest = new Map<string, ManifestItem>();
  const manifestByPath = new Map<string, ManifestItem>();
  const manifestRoot = findByLocalName(opfDoc, 'manifest')[0] ?? opfDoc;
  findByLocalName(manifestRoot, 'item').forEach((item) => {
    const id = item.getAttribute('id') ?? '';
    const href = item.getAttribute('href') ?? '';
    const mediaType = item.getAttribute('media-type') ?? '';
    const properties = item.getAttribute('properties') ?? '';
    if (!id || !href) return;
    const zipPath = normalizeZipPath(opfDir, href);
    const entry: ManifestItem = { id, href, zipPath, mediaType, properties };
    manifest.set(id, entry);
    manifestByPath.set(zipPath, entry);
  });

  const spineIds: string[] = [];
  const spineRoot = findByLocalName(opfDoc, 'spine')[0] ?? opfDoc;
  findByLocalName(spineRoot, 'itemref').forEach((ref) => {
    const idref = ref.getAttribute('idref');
    if (idref && manifest.has(idref)) {
      spineIds.push(idref);
    }
  });

  return {
    opfDoc,
    opfDir,
    title,
    author,
    description,
    manifest,
    manifestByPath,
    spineIds,
  };
}

async function extractCoverFromOpf(
  zip: JSZip,
  opfDoc: Document,
  manifest: Map<string, ManifestItem>
): Promise<Blob | null> {
  let coverItem: ManifestItem | undefined;

  // 1. EPUB 3 properties="cover-image"
  for (const item of manifest.values()) {
    if (item.properties.split(/\s+/).includes('cover-image') && item.mediaType.startsWith('image/')) {
      coverItem = item;
      break;
    }
  }

  // 2. EPUB 2 <meta name="cover" content="cover-id" />
  if (!coverItem) {
    const metaCover = findByLocalName(opfDoc, 'meta').find(
      (m) => m.getAttribute('name')?.toLowerCase() === 'cover'
    );
    const coverId = metaCover?.getAttribute('content');
    if (coverId) {
      const candidate = manifest.get(coverId);
      if (candidate?.mediaType.startsWith('image/')) {
        coverItem = candidate;
      }
    }
  }

  // 3. Heuristic fallback: image item with "cover" in id or href
  if (!coverItem) {
    for (const item of manifest.values()) {
      if (
        item.mediaType.startsWith('image/') &&
        (item.id.toLowerCase().includes('cover') || item.href.toLowerCase().includes('cover'))
      ) {
        coverItem = item;
        break;
      }
    }
  }

  if (!coverItem) return null;
  const zipEntry = zip.file(coverItem.zipPath);
  if (!zipEntry) return null;

  const buf = await zipEntry.async('arraybuffer');
  return new Blob([buf], { type: coverItem.mediaType || 'image/jpeg' });
}

async function extractTocMap(
  zip: JSZip,
  opfDoc: Document,
  manifest: Map<string, ManifestItem>
): Promise<Map<string, string>> {
  const tocMap = new Map<string, string>();

  // 1. EPUB 3 nav document
  let navItem: ManifestItem | undefined;
  for (const item of manifest.values()) {
    if (item.properties.split(/\s+/).includes('nav')) {
      navItem = item;
      break;
    }
  }
  if (navItem) {
    const navFile = zip.file(navItem.zipPath);
    if (navFile) {
      const navHtml = await navFile.async('string');
      const navDoc = parseXml(navHtml, 'text/html');
      const navDir = getDirname(navItem.zipPath);
      navDoc.querySelectorAll('nav a[href]').forEach((a) => {
        const href = a.getAttribute('href') ?? '';
        const label = a.textContent?.trim() ?? '';
        if (href && label) {
          const targetPath = normalizeZipPath(navDir, href);
          if (!tocMap.has(targetPath)) {
            tocMap.set(targetPath, label);
          }
        }
      });
    }
  }

  // 2. EPUB 2 NCX fallback
  if (tocMap.size === 0) {
    const spineTocId = findByLocalName(opfDoc, 'spine')[0]?.getAttribute('toc');
    const ncxItem =
      (spineTocId ? manifest.get(spineTocId) : undefined) ??
      Array.from(manifest.values()).find((it) => it.mediaType.includes('dtbncx') || it.href.endsWith('.ncx'));

    if (ncxItem) {
      const ncxFile = zip.file(ncxItem.zipPath);
      if (ncxFile) {
        const ncxXml = await ncxFile.async('string');
        const ncxDoc = parseXml(ncxXml);
        const ncxDir = getDirname(ncxItem.zipPath);
        findByLocalName(ncxDoc, 'navPoint').forEach((pt) => {
          const label = firstTextByLocalName(pt, ['text']) ?? '';
          const src = findByLocalName(pt, 'content')[0]?.getAttribute('src') ?? '';
          if (label && src) {
            const targetPath = normalizeZipPath(ncxDir, src);
            if (!tocMap.has(targetPath)) {
              tocMap.set(targetPath, label);
            }
          }
        });
      }
    }
  }

  return tocMap;
}

export async function extractEpubMetaAndCover(
  blob: Blob,
  fallbackTitle: string
): Promise<{
  title: string;
  author: string;
  description?: string;
  coverBlob: Blob | null;
  metricLabel: string;
  thicknessRatio: number;
}> {
  const zip = await JSZip.loadAsync(blob);
  const { opfDoc, title, author, description, manifest, spineIds } = await readOpfContext(zip);
  const coverBlob = await extractCoverFromOpf(zip, opfDoc, manifest);

  // Sample text length across spine items for realistic thickness & word count
  let totalChars = 0;
  for (const id of spineIds) {
    const item = manifest.get(id);
    const entry = item ? zip.file(item.zipPath) : null;
    if (entry) {
      const content = await entry.async('string');
      totalChars += content.replace(/<[^>]+>/g, '').replace(/\s+/g, '').length;
    }
  }

  const chapterCount = Math.max(1, spineIds.length);
  return {
    title: title || fallbackTitle,
    author: author || '未知作者',
    description,
    coverBlob,
    metricLabel: `${chapterCount} 章 · ${formatCharCount(totalChars)}`,
    thicknessRatio: computeTextThickness(totalChars),
  };
}

export async function parseEpubBook(blob: Blob, fallbackTitle: string): Promise<ParsedBook> {
  const zip = await JSZip.loadAsync(blob);
  const { opfDoc, title, author, manifest, spineIds } = await readOpfContext(zip);
  const tocMap = await extractTocMap(zip, opfDoc, manifest);

  const objectUrls: string[] = [];
  const imageUrlByPath = new Map<string, string>();

  const resolveAssetUrl = async (zipPath: string, mimeHint?: string): Promise<string | null> => {
    if (imageUrlByPath.has(zipPath)) {
      return imageUrlByPath.get(zipPath)!;
    }
    const file = zip.file(zipPath);
    if (!file) return null;
    const buf = await file.async('arraybuffer');
    const url = URL.createObjectURL(new Blob([buf], { type: mimeHint || 'image/jpeg' }));
    objectUrls.push(url);
    imageUrlByPath.set(zipPath, url);
    return url;
  };

  const chapters: ParsedChapter[] = [];

  for (let i = 0; i < spineIds.length; i++) {
    const item = manifest.get(spineIds[i]);
    if (!item) continue;
    const entry = zip.file(item.zipPath);
    if (!entry) continue;

    const rawHtml = await entry.async('string');
    const doc = parseXml(rawHtml, 'text/html');
    const chapterDir = getDirname(item.zipPath);

    // Strip embedded stylesheets & scripts so reader themes remain uniform
    doc.querySelectorAll('script, style, link').forEach((el) => el.remove());

    // Rewrite embedded <img> and SVG <image> sources to local Blob URLs
    const imgElements = Array.from(doc.querySelectorAll('img[src]'));
    for (const img of imgElements) {
      const src = img.getAttribute('src') ?? '';
      if (!src || src.startsWith('data:') || src.startsWith('http')) continue;
      const assetPath = normalizeZipPath(chapterDir, src);
      const blobUrl = await resolveAssetUrl(assetPath);
      if (blobUrl) {
        img.setAttribute('src', blobUrl);
      } else {
        img.removeAttribute('src');
      }
    }

    const svgImages = Array.from(doc.querySelectorAll('image'));
    for (const svgImg of svgImages) {
      const href = svgImg.getAttribute('href') || svgImg.getAttribute('xlink:href') || '';
      if (!href || href.startsWith('data:')) continue;
      const assetPath = normalizeZipPath(chapterDir, href);
      const blobUrl = await resolveAssetUrl(assetPath);
      if (blobUrl) {
        svgImg.setAttribute('href', blobUrl);
        svgImg.removeAttribute('xlink:href');
      }
    }

    const headingFromBody =
      doc.querySelector('h1, h2, h3')?.textContent?.trim() ||
      doc.querySelector('title')?.textContent?.trim();
    const chapterTitle = tocMap.get(item.zipPath) || headingFromBody || `第 ${i + 1} 节`;

    const bodyInner = doc.body?.innerHTML || rawHtml;
    const cleanHtml = DOMPurify.sanitize(bodyInner, {
      ADD_TAGS: ['svg', 'image'],
      ADD_ATTR: ['viewBox', 'preserveAspectRatio', 'href'],
      FORBID_TAGS: ['script', 'iframe', 'object', 'embed', 'form'],
      ALLOWED_URI_REGEXP: /^(?:(?:https?|mailto|blob):|data:image\/|#)/i,
    });

    if (cleanHtml.replace(/<[^>]+>/g, '').trim().length === 0 && !cleanHtml.includes('<img') && !cleanHtml.includes('<image')) {
      continue;
    }

    chapters.push({
      id: `epub-ch-${chapters.length}`,
      title: chapterTitle,
      level: 1,
      html: cleanHtml,
    });
  }

  if (chapters.length === 0) {
    chapters.push({
      id: 'epub-ch-0',
      title: title || fallbackTitle,
      level: 1,
      html: '<p>（未能解析出可显示的章节内容）</p>',
    });
  }

  return {
    format: 'epub',
    title: title || fallbackTitle,
    author: author || '未知作者',
    chapters,
    cleanup: () => {
      objectUrls.forEach((u) => URL.revokeObjectURL(u));
    },
  };
}
