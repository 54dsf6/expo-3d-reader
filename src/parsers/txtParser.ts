import type { ParsedBook, ParsedChapter } from '../types';

const CHAPTER_HEADING_RE =
  /^\s*(第[零一二三四五六七八九十百千万两0-9]+[章回节卷集部篇]|楔子|序章|序言|引子|尾声|番外|Chapter\s+\d+|CHAPTER\s+[IVXLC\d]+|Part\s+\d+|PART\s+[IVXLC\d]+)([：:\s—\-·].{0,42}|\s*)$/i;

export function decodeTextBuffer(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  if (bytes.length >= 2) {
    if (bytes[0] === 0xff && bytes[1] === 0xfe) {
      return new TextDecoder('utf-16le').decode(buffer);
    }
    if (bytes[0] === 0xfe && bytes[1] === 0xff) {
      return new TextDecoder('utf-16be').decode(buffer);
    }
  }

  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
    return text.replace(/^\uFEFF/, '');
  } catch {
    try {
      return new TextDecoder('gb18030').decode(buffer);
    } catch {
      return new TextDecoder('utf-8').decode(buffer);
    }
  }
}

function splitParagraphs(lines: string[]): string[] {
  return lines
    .map((line) => line.replace(/\r/g, '').replace(/^[\u3000\s]+/, '').trimEnd())
    .filter((line) => line.length > 0);
}

export function formatCharCount(charCount: number): string {
  if (charCount >= 10000) {
    return `${(charCount / 10000).toFixed(1)} 万字`;
  }
  return `${Math.max(1, charCount).toLocaleString()} 字`;
}

export function computeTextThickness(charCount: number): number {
  return Math.min(1, Math.max(0.14, 0.14 + Math.sqrt(charCount / 260000) * 0.86));
}

export async function readBlobArrayBuffer(blob: Blob): Promise<ArrayBuffer> {
  if (typeof blob.arrayBuffer === 'function') {
    return blob.arrayBuffer();
  }
  return new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read Blob'));
    reader.readAsArrayBuffer(blob);
  });
}

export async function parseTxtBook(
  blob: Blob,
  fallbackTitle: string,
  fallbackAuthor = '本地导入'
): Promise<{
  parsed: ParsedBook;
  charCount: number;
  metricLabel: string;
  thicknessRatio: number;
}> {
  const buffer = await readBlobArrayBuffer(blob);
  const raw = decodeTextBuffer(buffer);
  const allLines = raw.split(/\r?\n/);
  const charCount = raw.replace(/\s+/g, '').length;

  const chapters: ParsedChapter[] = [];
  let currentTitle = '正文开始';
  let currentLines: string[] = [];
  let foundExplicitHeading = false;

  for (const line of allLines) {
    const trimmed = line.trim();
    if (trimmed.length > 0 && trimmed.length <= 56 && CHAPTER_HEADING_RE.test(trimmed)) {
      if (currentLines.some((l) => l.trim().length > 0)) {
        chapters.push({
          id: `txt-ch-${chapters.length}`,
          title: foundExplicitHeading ? currentTitle : '序言 / 引子',
          level: 1,
          textParagraphs: splitParagraphs(currentLines),
        });
      }
      foundExplicitHeading = true;
      currentTitle = trimmed;
      currentLines = [];
    } else {
      currentLines.push(line);
    }
  }

  if (currentLines.some((l) => l.trim().length > 0)) {
    chapters.push({
      id: `txt-ch-${chapters.length}`,
      title: foundExplicitHeading ? currentTitle : fallbackTitle,
      level: 1,
      textParagraphs: splitParagraphs(currentLines),
    });
  }

  // If no chapter headings were matched and file is huge, slice cleanly by ~5000 chars
  if (!foundExplicitHeading && chapters.length === 1) {
    const paras = chapters[0].textParagraphs ?? [];
    if (charCount > 9000 && paras.length > 20) {
      const chunked: ParsedChapter[] = [];
      let bucket: string[] = [];
      let bucketChars = 0;

      for (const p of paras) {
        bucket.push(p);
        bucketChars += p.length;
        if (bucketChars >= 5500) {
          chunked.push({
            id: `txt-part-${chunked.length}`,
            title: `第 ${chunked.length + 1} 节`,
            level: 1,
            textParagraphs: bucket,
          });
          bucket = [];
          bucketChars = 0;
        }
      }
      if (bucket.length > 0) {
        chunked.push({
          id: `txt-part-${chunked.length}`,
          title: `第 ${chunked.length + 1} 节`,
          level: 1,
          textParagraphs: bucket,
        });
      }
      chapters.splice(0, chapters.length, ...chunked);
    }
  }

  if (chapters.length === 0) {
    chapters.push({
      id: 'txt-ch-0',
      title: fallbackTitle,
      level: 1,
      textParagraphs: ['（本书暂无可显示的文本内容）'],
    });
  }

  return {
    parsed: {
      format: 'txt',
      title: fallbackTitle,
      author: fallbackAuthor,
      chapters,
    },
    charCount,
    metricLabel: `${chapters.length} 章 · ${formatCharCount(charCount)}`,
    thicknessRatio: computeTextThickness(charCount),
  };
}
