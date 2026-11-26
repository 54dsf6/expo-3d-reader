// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { detectBookFormat } from '../parsers/bookImporter';
import { decodeTextBuffer, parseTxtBook } from '../parsers/txtParser';
import { parseMarkdownBook } from '../parsers/mdParser';
import { extractEpubMetaAndCover, parseEpubBook } from '../parsers/epubParser';

describe('Expo 3D Reader format parsers', () => {
  it('detects all four supported formats accurately', () => {
    expect(detectBookFormat('novel.epub')).toBe('epub');
    expect(detectBookFormat('paper.PDF')).toBe('pdf');
    expect(detectBookFormat('story.txt')).toBe('txt');
    expect(detectBookFormat('guide.md')).toBe('md');
    expect(detectBookFormat('notes.markdown')).toBe('md');
    expect(detectBookFormat('archive.rar')).toBeNull();
  });

  it('splits Chinese TXT chapters and computes word metrics', async () => {
    const content = `序言\n这是一段引言。\n\n第一章 启程\n星舰缓缓驶出港湾。\n第二段描写。\n\n第二章 远航\n极坐标网格在眼前展开。`;
    const blob = new Blob([content], { type: 'text/plain' });
    const res = await parseTxtBook(blob, '测试小说');
    expect(res.parsed.chapters).toHaveLength(3);
    expect(res.parsed.chapters[0].title).toBe('序言');
    expect(res.parsed.chapters[1].title).toBe('第一章 启程');
    expect(res.parsed.chapters[2].title).toBe('第二章 远航');
    expect(res.charCount).toBeGreaterThan(20);
  });

  it('decodes GB18030 encoded Chinese bytes without garbled text', () => {
    // GBK bytes for "你好世界" -> C4 E3 BA C3 CA C0 BD E7
    const gbkBytes = new Uint8Array([0xc4, 0xe3, 0xba, 0xc3, 0xca, 0xc0, 0xbd, 0xe7]);
    const decoded = decodeTextBuffer(gbkBytes.buffer);
    expect(decoded).toBe('你好世界');
  });

  it('parses Markdown frontmatter and ignores # inside fenced code blocks', async () => {
    const md = `---\ntitle: 架构笔记\nauthor: 开源作者\n---\n# 第一节 概览\n正文内容\n\`\`\`bash\n# 这不是章节标题\nnpm run dev\n\`\`\`\n## 第二节 细节\n更多正文`;
    const blob = new Blob([md], { type: 'text/markdown' });
    const res = await parseMarkdownBook(blob, 'fallback');
    expect(res.parsed.title).toBe('架构笔记');
    expect(res.parsed.author).toBe('开源作者');
    expect(res.parsed.chapters).toHaveLength(2);
    expect(res.parsed.chapters[0].title).toBe('第一节 概览');
    expect(res.parsed.chapters[1].title).toBe('第二节 细节');
  });

  it('extracts metadata, built-in cover, and chapters from valid EPUB archives', async () => {
    const zip = new JSZip();
    zip.file(
      'META-INF/container.xml',
      `<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`
    );
    zip.file('OEBPS/cover.png', new Uint8Array([137, 80, 78, 71]));
    zip.file(
      'OEBPS/content.opf',
      `<?xml version="1.0"?><package version="3.0" xmlns="http://www.idpf.org/2007/opf"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>测试EPUB</dc:title><dc:creator>测试作者</dc:creator></metadata><manifest><item id="c" href="cover.png" media-type="image/png" properties="cover-image"/><item id="s1" href="s1.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="s1"/></spine></package>`
    );
    zip.file(
      'OEBPS/s1.xhtml',
      `<html><body><h1>第一章</h1><p>EPUB 正文测试</p><a href="javascript:alert(1)">恶意链接</a><script>window.__xss=1</script></body></html>`
    );

    const arrayBuf = await zip.generateAsync({ type: 'arraybuffer' });
    const epubBlob = new Blob([arrayBuf], { type: 'application/epub+zip' });

    const meta = await extractEpubMetaAndCover(epubBlob, 'fallback');
    expect(meta.title).toBe('测试EPUB');
    expect(meta.author).toBe('测试作者');
    expect(meta.coverBlob).not.toBeNull();

    const parsed = await parseEpubBook(epubBlob, 'fallback');
    expect(parsed.chapters).toHaveLength(1);
    expect(parsed.chapters[0].html).toContain('EPUB 正文测试');
    expect(parsed.chapters[0].html).not.toContain('javascript:');
    expect(parsed.chapters[0].html).not.toContain('<script');
    parsed.cleanup?.();
  });
});
