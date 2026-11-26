import type { BookFormat, BookMeta, ParsedBook } from '../types';
import { storage } from '../storage/storageAdapter';
import { extractDominantColor, generateBlueprintCover } from '../utils/coverGenerator';
import { extractEpubMetaAndCover, parseEpubBook } from './epubParser';
import { parseMarkdownBook } from './mdParser';
import { extractPdfMetaAndCover } from './pdfParser';
import { parseTxtBook } from './txtParser';

export function detectBookFormat(fileName: string): BookFormat | null {
  const lower = fileName.toLowerCase().trim();
  if (lower.endsWith('.epub')) return 'epub';
  if (lower.endsWith('.pdf')) return 'pdf';
  if (lower.endsWith('.txt')) return 'txt';
  if (lower.endsWith('.md') || lower.endsWith('.markdown')) return 'md';
  return null;
}

function stripExtension(fileName: string): string {
  return fileName.replace(/\.(epub|pdf|txt|markdown|md)$/i, '').trim() || '未命名书籍';
}

function createId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `book-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export async function importBookFile(
  file: File,
  extra?: { isSample?: boolean }
): Promise<BookMeta> {
  const format = detectBookFormat(file.name);
  if (!format) {
    throw new Error(`暂不支持的文件格式 "${file.name}"（请导入 EPUB、PDF、TXT 或 Markdown 文件）`);
  }

  const fallbackTitle = stripExtension(file.name);
  let title = fallbackTitle;
  let author = '本地导入';
  let description: string | undefined;
  let metricLabel = '';
  let thicknessRatio = 0.25;
  let builtInCover: Blob | null = null;

  if (format === 'epub') {
    const res = await extractEpubMetaAndCover(file, fallbackTitle);
    title = res.title;
    author = res.author;
    description = res.description;
    builtInCover = res.coverBlob;
    metricLabel = res.metricLabel;
    thicknessRatio = res.thicknessRatio;
  } else if (format === 'pdf') {
    const res = await extractPdfMetaAndCover(file, fallbackTitle);
    title = res.title;
    author = res.author;
    builtInCover = res.coverBlob;
    metricLabel = res.metricLabel;
    thicknessRatio = res.thicknessRatio;
  } else if (format === 'txt') {
    const res = await parseTxtBook(file, fallbackTitle);
    title = res.parsed.title;
    author = res.parsed.author;
    metricLabel = res.metricLabel;
    thicknessRatio = res.thicknessRatio;
  } else if (format === 'md') {
    const res = await parseMarkdownBook(file, fallbackTitle);
    title = res.parsed.title;
    author = res.parsed.author;
    metricLabel = res.metricLabel;
    thicknessRatio = res.thicknessRatio;
  }

  let finalCoverBlob: Blob;
  let accentColor: string;
  const hasBuiltInCover = Boolean(builtInCover);

  if (builtInCover) {
    finalCoverBlob = builtInCover;
    accentColor = await extractDominantColor(builtInCover, title);
  } else {
    const generated = await generateBlueprintCover({ title, author, format });
    finalCoverBlob = generated.blob;
    accentColor = generated.accentColor;
  }

  const now = Date.now();
  const meta: BookMeta = {
    id: createId(),
    title,
    author,
    description,
    format,
    fileSize: file.size,
    metricLabel,
    thicknessRatio,
    accentColor,
    hasBuiltInCover,
    hasCustomCover: false,
    progress: {
      percentage: 0,
      chapterIndex: 0,
      scrollRatio: 0,
      pdfPage: 1,
      pdfScale: 1.15,
      updatedAt: now,
    },
    status: 'unread',
    isSample: extra?.isSample,
    addedAt: now,
  };

  await storage.saveBook(meta, file, finalCoverBlob);
  return meta;
}

export async function openTextBasedBook(meta: BookMeta, blob: Blob): Promise<ParsedBook> {
  if (meta.format === 'epub') {
    return parseEpubBook(blob, meta.title);
  }
  if (meta.format === 'md') {
    const res = await parseMarkdownBook(blob, meta.title, meta.author);
    return res.parsed;
  }
  if (meta.format === 'txt') {
    const res = await parseTxtBook(blob, meta.title, meta.author);
    return res.parsed;
  }
  throw new Error('PDF 请使用专用 PDF 渲染视图打开');
}
