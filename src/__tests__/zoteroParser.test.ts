import { describe, expect, it } from 'vitest';
import {
  buildZoteroDeepLink,
  computeRarityAndStars,
  isZoteroPaper,
  normalizeBridgeZoteroItem,
  parseAcademicMetricsFromZotero,
  parseExportedZoteroJson,
  validateZoteroEnclosurePdfUrl,
} from '../parsers/zoteroParser';
import type { BookMeta } from '../types';

describe('Zotero academic duel card parser & security bridge', () => {
  it('extracts CAS quartile, TOP marker, JCR quartile, CCF rank and IF from Zotero plugin extra/tags', () => {
    const res1 = parseAcademicMetricsFromZotero({
      extra: '中科院分区: 1区 TOP\nJCR分区: Q1\n影响因子: 64.8',
      tags: [{ tag: '精读' }],
      publicationTitle: 'Custom Journal of Science',
    });
    expect(res1.casQuartile).toBe('1区');
    expect(res1.isTop).toBe(true);
    expect(res1.jcrQuartile).toBe('Q1');
    expect(res1.impactFactor).toBe(64.8);
    expect(res1.rarity).toBe('gold-secret');
    expect(res1.starLevel).toBe(6);
    expect(res1.quartile).toContain('1区 TOP');

    const res2 = parseAcademicMetricsFromZotero({
      extra: 'CCF: B; IF=6.4',
      tags: ['二区', 'Q2'],
      publicationTitle: 'Some Systems Venue',
    });
    expect(res2.casQuartile).toBe('2区');
    expect(res2.jcrQuartile).toBe('Q2');
    expect(res2.ccfRank).toBe('CCF-B');
    expect(res2.impactFactor).toBe(6.4);
    expect(res2.rarity).toBe('silver-rare');
    expect(res2.starLevel).toBe(4);
  });

  it('falls back to built-in mainstream venue dictionary when plugin metadata is absent', () => {
    const cvpr = parseAcademicMetricsFromZotero({
      proceedingsTitle: 'IEEE/CVF Conference on Computer Vision and Pattern Recognition (CVPR)',
    });
    expect(cvpr.publicationTitle).toBe('CVPR');
    expect(cvpr.ccfRank).toBe('CCF-A');
    expect(cvpr.starLevel).toBeGreaterThanOrEqual(5);

    const arxiv = parseAcademicMetricsFromZotero({
      publicationTitle: 'arXiv preprint arXiv:2401.12345',
    });
    expect(arxiv.rarity).toBe('emerald-spell');
    expect(arxiv.starLevel).toBe(2);
  });

  it('maps rarity tiers and star levels accurately across all 5 Yu-Gi-Oh card rarities', () => {
    expect(computeRarityAndStars({ casQuartile: '1区', isTop: true }).rarity).toBe('gold-secret');
    expect(computeRarityAndStars({ casQuartile: '1区', isTop: false }).rarity).toBe('ultra-gold');
    expect(computeRarityAndStars({ casQuartile: '2区' }).rarity).toBe('silver-rare');
    expect(computeRarityAndStars({ jcrQuartile: 'Q3' }).rarity).toBe('sapphire-rare');
    expect(computeRarityAndStars({}).rarity).toBe('emerald-spell');
  });

  it('constructs accurate zotero:// deep-link URIs for personal, group, and attachmentless items', () => {
    expect(
      buildZoteroDeepLink(
        {
          itemKey: 'ABCD1234',
          attachmentKey: 'PDF98765',
          libraryType: 'user',
          starLevel: 6,
          rarity: 'gold-secret',
        },
        12
      )
    ).toBe('zotero://open-pdf/library/items/PDF98765?page=12');

    expect(
      buildZoteroDeepLink(
        {
          itemKey: 'ABCD1234',
          attachmentKey: 'GRP88888',
          libraryType: 'group',
          groupId: 42901,
          starLevel: 5,
          rarity: 'ultra-gold',
        },
        4
      )
    ).toBe('zotero://open-pdf/groups/42901/items/GRP88888?page=4');

    expect(
      buildZoteroDeepLink(
        {
          itemKey: 'NOATT999',
          libraryType: 'user',
          starLevel: 3,
          rarity: 'sapphire-rare',
        },
        1
      )
    ).toBe('zotero://select/library/items/NOATT999');
  });

  it('parses exported CSL-JSON and normalizes bridge Zotero items cleanly', () => {
    const csl = JSON.stringify([
      {
        id: 'vaswani2017attention',
        title: 'Attention Is All You Need',
        author: [
          { given: 'Ashish', family: 'Vaswani' },
          { given: 'Noam', family: 'Shazeer' },
        ],
        issued: { 'date-parts': [[2017]] },
        'container-title': 'Advances in Neural Information Processing Systems (NeurIPS)',
        DOI: '10.48550/arXiv.1706.03762',
      },
    ]);
    const items = parseExportedZoteroJson(csl);
    expect(items).toHaveLength(1);
    const norm = normalizeBridgeZoteroItem(items[0]);
    expect(norm.title).toBe('Attention Is All You Need');
    expect(norm.author).toContain('Ashish Vaswani');
    expect(norm.zotero.year).toBe('2017');
    expect(norm.zotero.ccfRank).toBe('CCF-A');
  });

  it('strictly validates Zotero enclosure PDF file:// URLs and blocks non-PDF paths', () => {
    expect(
      validateZoteroEnclosurePdfUrl('file:///Users/researcher/Zotero/storage/ABC12345/paper.pdf')
    ).toBe(true);
    expect(
      validateZoteroEnclosurePdfUrl('file:///Users/researcher/Zotero/zotero.sqlite')
    ).toBe(false);
    expect(validateZoteroEnclosurePdfUrl('https://evil.example.com/paper.pdf')).toBe(false);
    expect(validateZoteroEnclosurePdfUrl('/etc/passwd')).toBe(false);
  });

  it('isolates Zotero papers from regular books via category flag', () => {
    const base = {
      id: '1',
      title: 'T',
      author: 'A',
      format: 'pdf',
      fileSize: 100,
      metricLabel: '',
      thicknessRatio: 0.2,
      accentColor: '#000',
      hasBuiltInCover: false,
      hasCustomCover: false,
      progress: { percentage: 0, chapterIndex: 0, scrollRatio: 0, pdfPage: 1, updatedAt: 0 },
      status: 'unread',
      addedAt: 0,
    } satisfies BookMeta;

    expect(isZoteroPaper(base)).toBe(false);
    expect(isZoteroPaper({ ...base, category: 'zotero' })).toBe(true);
  });
});
