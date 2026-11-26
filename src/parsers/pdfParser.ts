import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { ParsedChapter } from '../types';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

export async function extractPdfMetaAndCover(
  blob: Blob,
  fallbackTitle: string
): Promise<{
  title: string;
  author: string;
  coverBlob: Blob | null;
  pageCount: number;
  metricLabel: string;
  thicknessRatio: number;
}> {
  const data = new Uint8Array(await blob.arrayBuffer());
  const loadingTask = pdfjsLib.getDocument({ data });
  const pdf = await loadingTask.promise;

  try {
    const pageCount = pdf.numPages;
    let title = fallbackTitle;
    let author = 'PDF 文档';

    try {
      const meta = await pdf.getMetadata();
      const info = meta.info as Record<string, unknown> | undefined;
      if (info && typeof info.Title === 'string' && info.Title.trim().length > 1) {
        title = info.Title.trim();
      }
      if (info && typeof info.Author === 'string' && info.Author.trim().length > 0) {
        author = info.Author.trim();
      }
    } catch {
      // Ignore malformed PDF metadata dictionary
    }

    let coverBlob: Blob | null = null;
    try {
      const page1 = await pdf.getPage(1);
      const baseViewport = page1.getViewport({ scale: 1 });
      const scale = Math.min(2, Math.max(0.8, 720 / Math.max(1, baseViewport.width)));
      const viewport = page1.getViewport({ scale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page1.render({ canvasContext: ctx, viewport }).promise;
        coverBlob = await new Promise<Blob | null>((resolve) => {
          canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.9);
        });
      }
    } catch {
      coverBlob = null;
    }

    const thicknessRatio = Math.min(1, Math.max(0.14, 0.14 + Math.sqrt(pageCount / 520) * 0.86));

    return {
      title,
      author,
      coverBlob,
      pageCount,
      metricLabel: `${pageCount} 页 · PDF`,
      thicknessRatio,
    };
  } finally {
    await pdf.destroy();
  }
}

export async function openPdfForReading(blob: Blob): Promise<{
  pdf: PDFDocumentProxy;
  chapters: ParsedChapter[];
}> {
  const data = new Uint8Array(await blob.arrayBuffer());
  const loadingTask = pdfjsLib.getDocument({ data });
  const pdf = await loadingTask.promise;

  const chapters: ParsedChapter[] = [];
  try {
    const outline = await pdf.getOutline();
    if (outline && outline.length > 0) {
      const walk = async (items: typeof outline, level: number) => {
        for (const item of items) {
          let pageNum = 1;
          try {
            let dest = item.dest;
            if (typeof dest === 'string') {
              dest = await pdf.getDestination(dest);
            }
            if (Array.isArray(dest) && dest[0]) {
              const pageIdx = await pdf.getPageIndex(dest[0]);
              pageNum = pageIdx + 1;
            }
          } catch {
            pageNum = 1;
          }
          chapters.push({
            id: `pdf-toc-${chapters.length}`,
            title: item.title?.trim() || `第 ${pageNum} 页`,
            level: Math.min(3, level),
            pdfPage: pageNum,
          });
          if (item.items && item.items.length > 0 && level < 3) {
            await walk(item.items, level + 1);
          }
        }
      };
      await walk(outline, 1);
    }
  } catch {
    // Fallback below
  }

  if (chapters.length === 0) {
    const total = pdf.numPages;
    const step = total <= 15 ? 1 : total <= 80 ? 5 : 10;
    for (let p = 1; p <= total; p += step) {
      chapters.push({
        id: `pdf-p-${p}`,
        title: `第 ${p} 页`,
        level: 1,
        pdfPage: p,
      });
    }
  }

  return { pdf, chapters };
}
