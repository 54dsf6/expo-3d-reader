import { marked } from 'marked';
import DOMPurify from 'dompurify';
import type { ParsedBook, ParsedChapter } from '../types';
import { computeTextThickness, decodeTextBuffer, formatCharCount, readBlobArrayBuffer } from './txtParser';

interface MdSection {
  title: string;
  level: number;
  markdown: string;
}

function stripFrontmatter(raw: string): { body: string; title?: string; author?: string } {
  if (!raw.startsWith('---\n') && !raw.startsWith('---\r\n')) {
    return { body: raw };
  }
  const endIdx = raw.indexOf('\n---', 3);
  if (endIdx === -1) return { body: raw };

  const fmBlock = raw.slice(3, endIdx);
  const afterIdx = raw.indexOf('\n', endIdx + 4);
  const body = afterIdx === -1 ? '' : raw.slice(afterIdx + 1);

  const titleMatch = fmBlock.match(/^\s*title\s*:\s*['"]?(.+?)['"]?\s*$/m);
  const authorMatch = fmBlock.match(/^\s*author\s*:\s*['"]?(.+?)['"]?\s*$/m);

  return {
    body,
    title: titleMatch?.[1]?.trim(),
    author: authorMatch?.[1]?.trim(),
  };
}

function splitMarkdownSections(md: string, fallbackTitle: string): MdSection[] {
  const lines = md.split(/\r?\n/);
  const sections: MdSection[] = [];
  let inCodeFence = false;
  let fenceMarker = '';
  let currentTitle = fallbackTitle;
  let currentLevel = 1;
  let currentLines: string[] = [];
  let hasExplicitHeading = false;

  for (const line of lines) {
    const fenceMatch = line.match(/^\s*(`{3,}|~{3,})/);
    if (fenceMatch) {
      const marker = fenceMatch[1][0];
      if (!inCodeFence) {
        inCodeFence = true;
        fenceMarker = marker;
      } else if (marker === fenceMarker) {
        inCodeFence = false;
      }
      currentLines.push(line);
      continue;
    }

    if (!inCodeFence) {
      const headingMatch = line.match(/^(#{1,2})\s+(.+?)\s*#*\s*$/);
      if (headingMatch) {
        const level = headingMatch[1].length;
        const headingText = headingMatch[2].trim();
        if (currentLines.some((l) => l.trim().length > 0)) {
          sections.push({
            title: hasExplicitHeading ? currentTitle : '导读 / 序',
            level: currentLevel,
            markdown: currentLines.join('\n'),
          });
        }
        hasExplicitHeading = true;
        currentTitle = headingText;
        currentLevel = level;
        currentLines = [line];
        continue;
      }
    }

    currentLines.push(line);
  }

  if (currentLines.some((l) => l.trim().length > 0)) {
    sections.push({
      title: currentTitle,
      level: currentLevel,
      markdown: currentLines.join('\n'),
    });
  }

  if (sections.length === 0) {
    sections.push({
      title: fallbackTitle,
      level: 1,
      markdown: md || '*（空白文档）*',
    });
  }

  return sections;
}

export async function parseMarkdownBook(
  blob: Blob,
  fallbackTitle: string,
  fallbackAuthor = 'Markdown 文档'
): Promise<{
  parsed: ParsedBook;
  charCount: number;
  metricLabel: string;
  thicknessRatio: number;
}> {
  const buffer = await readBlobArrayBuffer(blob);
  const raw = decodeTextBuffer(buffer);
  const { body, title: fmTitle, author: fmAuthor } = stripFrontmatter(raw);

  const firstH1 = body.match(/^#\s+(.+?)\s*$/m)?.[1]?.trim();
  const resolvedTitle = fmTitle || firstH1 || fallbackTitle;
  const resolvedAuthor = fmAuthor || fallbackAuthor;

  const sections = splitMarkdownSections(body, resolvedTitle);
  const chapters: ParsedChapter[] = [];

  for (let i = 0; i < sections.length; i++) {
    const sec = sections[i];
    const rawHtml = await marked.parse(sec.markdown, { gfm: true, breaks: false });
    const cleanHtml = DOMPurify.sanitize(rawHtml, {
      USE_PROFILES: { html: true },
    });
    chapters.push({
      id: `md-sec-${i}`,
      title: sec.title,
      level: sec.level,
      html: cleanHtml,
    });
  }

  const charCount = body.replace(/\s+/g, '').length;

  return {
    parsed: {
      format: 'md',
      title: resolvedTitle,
      author: resolvedAuthor,
      chapters,
    },
    charCount,
    metricLabel: `${chapters.length} 节 · ${formatCharCount(charCount)}`,
    thicknessRatio: computeTextThickness(charCount),
  };
}
