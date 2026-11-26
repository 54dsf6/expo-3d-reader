import type { BookMeta, PaperRarity, ZoteroPaperMeta } from '../types';

export interface RarityPalette {
  rarity: PaperRarity;
  label: string;
  shortLabel: string;
  accentColor: string;
  foilHex: string;
  frameDark: string;
  starLevel: number;
}

export const RARITY_CONFIG: Record<PaperRarity, Omit<RarityPalette, 'starLevel'>> = {
  'gold-secret': {
    rarity: 'gold-secret',
    label: 'GOLD SECRET RARE · 鎏金碎钻闪',
    shortLabel: '鎏金碎钻',
    accentColor: '#D99B26',
    foilHex: '#FFE58F',
    frameDark: '#231707',
  },
  'ultra-gold': {
    rarity: 'ultra-gold',
    label: 'ULTRA GOLD RARE · 皇家金闪',
    shortLabel: '皇家金闪',
    accentColor: '#C27D1A',
    foilHex: '#F7C96E',
    frameDark: '#26180A',
  },
  'silver-rare': {
    rarity: 'silver-rare',
    label: 'SECRET SILVER RARE · 秘银闪',
    shortLabel: '秘银闪',
    accentColor: '#64748B',
    foilHex: '#E2E8F0',
    frameDark: '#111827',
  },
  'sapphire-rare': {
    rarity: 'sapphire-rare',
    label: 'SAPPHIRE RARE · 蓝宝石闪',
    shortLabel: '蓝宝石闪',
    accentColor: '#2563EB',
    foilHex: '#93C5FD',
    frameDark: '#0B1933',
  },
  'emerald-spell': {
    rarity: 'emerald-spell',
    label: 'EMERALD SPELL · 翡翠魔法卡',
    shortLabel: '翡翠魔法卡',
    accentColor: '#0D9488',
    foilHex: '#6EE7B7',
    frameDark: '#06221F',
  },
};

interface VenuePreset {
  shortName: string;
  casQuartile?: string;
  jcrQuartile?: string;
  ccfRank?: string;
  impactFactor?: number;
  isTop?: boolean;
}

const VENUE_DICTIONARY: { pattern: RegExp; preset: VenuePreset }[] = [
  {
    pattern: /^nature$/i,
    preset: { shortName: 'Nature', casQuartile: '1区', jcrQuartile: 'Q1', impactFactor: 64.8, isTop: true },
  },
  {
    pattern: /^science$/i,
    preset: { shortName: 'Science', casQuartile: '1区', jcrQuartile: 'Q1', impactFactor: 56.9, isTop: true },
  },
  {
    pattern: /^cell$/i,
    preset: { shortName: 'Cell', casQuartile: '1区', jcrQuartile: 'Q1', impactFactor: 64.5, isTop: true },
  },
  {
    pattern: /new england journal of medicine|^nejm$/i,
    preset: { shortName: 'NEJM', casQuartile: '1区', jcrQuartile: 'Q1', impactFactor: 96.2, isTop: true },
  },
  {
    pattern: /lancet/i,
    preset: { shortName: 'The Lancet', casQuartile: '1区', jcrQuartile: 'Q1', impactFactor: 98.4, isTop: true },
  },
  {
    pattern: /nature machine intelligence/i,
    preset: { shortName: 'Nat. Mach. Intell.', casQuartile: '1区', jcrQuartile: 'Q1', impactFactor: 23.8, isTop: true },
  },
  {
    pattern: /nature methods/i,
    preset: { shortName: 'Nat. Methods', casQuartile: '1区', jcrQuartile: 'Q1', impactFactor: 48.0, isTop: true },
  },
  {
    pattern: /nature biotechnology/i,
    preset: { shortName: 'Nat. Biotechnol.', casQuartile: '1区', jcrQuartile: 'Q1', impactFactor: 46.9, isTop: true },
  },
  {
    pattern: /nature communications|^nat\.?\s*commun/i,
    preset: { shortName: 'Nat. Commun.', casQuartile: '1区', jcrQuartile: 'Q1', impactFactor: 16.6, isTop: true },
  },
  {
    pattern: /science robotics/i,
    preset: { shortName: 'Sci. Robot.', casQuartile: '1区', jcrQuartile: 'Q1', impactFactor: 26.1, isTop: true },
  },
  {
    pattern: /science advances|^sci\.?\s*adv/i,
    preset: { shortName: 'Sci. Adv.', casQuartile: '1区', jcrQuartile: 'Q1', impactFactor: 13.6, isTop: true },
  },
  {
    pattern: /pattern analysis and machine intelligence|\btpami\b/i,
    preset: { shortName: 'IEEE TPAMI', casQuartile: '1区', jcrQuartile: 'Q1', ccfRank: 'CCF-A', impactFactor: 20.8, isTop: true },
  },
  {
    pattern: /international journal of computer vision|\bijcv\b/i,
    preset: { shortName: 'IJCV', casQuartile: '1区', jcrQuartile: 'Q1', ccfRank: 'CCF-A', impactFactor: 11.6, isTop: true },
  },
  {
    pattern: /transactions on graphics|\bacm tog\b|\bsiggraph\b/i,
    preset: { shortName: 'ACM TOG / SIGGRAPH', casQuartile: '1区', jcrQuartile: 'Q1', ccfRank: 'CCF-A', impactFactor: 7.8, isTop: true },
  },
  {
    pattern: /computer vision and pattern recognition|\bcvpr\b/i,
    preset: { shortName: 'CVPR', jcrQuartile: 'Q1', ccfRank: 'CCF-A', isTop: true },
  },
  {
    pattern: /international conference on computer vision|\biccv\b/i,
    preset: { shortName: 'ICCV', jcrQuartile: 'Q1', ccfRank: 'CCF-A', isTop: true },
  },
  {
    pattern: /european conference on computer vision|\beccv\b/i,
    preset: { shortName: 'ECCV', jcrQuartile: 'Q2', ccfRank: 'CCF-B' },
  },
  {
    pattern: /neural information processing systems|\bneurips\b|\bnips\b/i,
    preset: { shortName: 'NeurIPS', jcrQuartile: 'Q1', ccfRank: 'CCF-A', isTop: true },
  },
  {
    pattern: /international conference on machine learning|\bicml\b/i,
    preset: { shortName: 'ICML', jcrQuartile: 'Q1', ccfRank: 'CCF-A', isTop: true },
  },
  {
    pattern: /international conference on learning representations|\biclr\b/i,
    preset: { shortName: 'ICLR', jcrQuartile: 'Q1', ccfRank: 'CCF-A', isTop: true },
  },
  {
    pattern: /\baaai\b/i,
    preset: { shortName: 'AAAI', ccfRank: 'CCF-A' },
  },
  {
    pattern: /\bijcai\b/i,
    preset: { shortName: 'IJCAI', ccfRank: 'CCF-A' },
  },
  {
    pattern: /association for computational linguistics|\bacl\b/i,
    preset: { shortName: 'ACL', ccfRank: 'CCF-A' },
  },
  {
    pattern: /empirical methods in natural language processing|\bemnlp\b/i,
    preset: { shortName: 'EMNLP', ccfRank: 'CCF-B' },
  },
  {
    pattern: /human factors in computing systems|\bchi\b/i,
    preset: { shortName: 'ACM CHI', ccfRank: 'CCF-A' },
  },
  {
    pattern: /knowledge discovery and data mining|\bkdd\b/i,
    preset: { shortName: 'ACM KDD', ccfRank: 'CCF-A' },
  },
  {
    pattern: /international conference on software engineering|\bicse\b/i,
    preset: { shortName: 'ICSE', ccfRank: 'CCF-A' },
  },
  {
    pattern: /\bosdi\b|\bsosp\b/i,
    preset: { shortName: 'OSDI / SOSP', ccfRank: 'CCF-A', isTop: true },
  },
  {
    pattern: /arxiv|biorxiv|medrxiv|ssrn|preprint/i,
    preset: { shortName: 'arXiv Preprint' },
  },
];

const CN_NUM_MAP: Record<string, string> = {
  一: '1',
  二: '2',
  三: '3',
  四: '4',
};

export function isZoteroPaper(book: BookMeta): boolean {
  return book.category === 'zotero';
}

export function validateZoteroEnclosurePdfUrl(enclosureHref: unknown): boolean {
  if (typeof enclosureHref !== 'string' || !enclosureHref.startsWith('file://')) {
    return false;
  }
  try {
    const u = new URL(enclosureHref);
    if (u.protocol !== 'file:') return false;
    const decodedPath = decodeURIComponent(u.pathname);
    if (!decodedPath || decodedPath.includes('\0')) return false;
    return decodedPath.toLowerCase().endsWith('.pdf');
  } catch {
    return false;
  }
}

export function computeRarityAndStars(input: {
  casQuartile?: string;
  jcrQuartile?: string;
  ccfRank?: string;
  impactFactor?: number;
  isTop?: boolean;
}): { rarity: PaperRarity; starLevel: number; quartileSummary: string; accentColor: string } {
  const { casQuartile, jcrQuartile, ccfRank, impactFactor, isTop } = input;
  const ifVal = typeof impactFactor === 'number' && Number.isFinite(impactFactor) ? impactFactor : 0;

  let rarity: PaperRarity = 'emerald-spell';
  let starLevel = 2;

  if (
    (casQuartile === '1区' && isTop) ||
    ifVal >= 25 ||
    (isTop && (ccfRank === 'CCF-A' || jcrQuartile === 'Q1'))
  ) {
    rarity = 'gold-secret';
    starLevel = 6;
  } else if (
    casQuartile === '1区' ||
    jcrQuartile === 'Q1' ||
    ccfRank === 'CCF-A' ||
    ifVal >= 10
  ) {
    rarity = 'ultra-gold';
    starLevel = 5;
  } else if (
    casQuartile === '2区' ||
    jcrQuartile === 'Q2' ||
    ccfRank === 'CCF-B' ||
    ifVal >= 5
  ) {
    rarity = 'silver-rare';
    starLevel = 4;
  } else if (
    casQuartile === '3区' ||
    jcrQuartile === 'Q3' ||
    ccfRank === 'CCF-C' ||
    ifVal >= 2
  ) {
    rarity = 'sapphire-rare';
    starLevel = 3;
  } else {
    rarity = 'emerald-spell';
    starLevel = 2;
  }

  const parts: string[] = [];
  if (casQuartile) {
    parts.push(isTop ? `${casQuartile} TOP` : casQuartile);
  } else if (ccfRank) {
    parts.push(isTop ? `${ccfRank} · TOP` : ccfRank);
  }
  if (jcrQuartile && !parts.some((p) => p.includes(jcrQuartile))) {
    parts.push(jcrQuartile);
  }
  if (ccfRank && casQuartile && !parts.includes(ccfRank)) {
    parts.push(ccfRank);
  }

  const quartileSummary = parts.length > 0 ? parts.join(' · ') : 'PREPRINT';

  return {
    rarity,
    starLevel,
    quartileSummary,
    accentColor: RARITY_CONFIG[rarity].accentColor,
  };
}

/**
 * Multi-plugin academic metrics parser compatible with EasyScholar, Jasminum (茉莉花),
 * Ethereal Style (缥缈), Green Frog (绿青蛙), Zotero Impact Factor, plus built-in venue dictionary.
 */
export function parseAcademicMetricsFromZotero(opts: {
  extra?: string;
  tags?: (string | { tag?: string })[];
  publicationTitle?: string;
  proceedingsTitle?: string;
  conferenceName?: string;
  journalAbbreviation?: string;
  archive?: string;
}): {
  publicationTitle: string;
  casQuartile?: string;
  jcrQuartile?: string;
  ccfRank?: string;
  impactFactor?: number;
  isTop: boolean;
  rarity: PaperRarity;
  starLevel: number;
  quartile: string;
  accentColor: string;
} {
  const tagStrings = (opts.tags ?? [])
    .map((t) => (typeof t === 'string' ? t : t?.tag || ''))
    .map((s) => s.trim())
    .filter(Boolean);

  const combinedText = [opts.extra || '', ...tagStrings].join('\n');

  let casQuartile: string | undefined;
  let jcrQuartile: string | undefined;
  let ccfRank: string | undefined;
  let impactFactor: number | undefined;
  let isTop = false;

  // 1. CAS Quartile (中科院 1区~4区 / 一区~四区, supports long subject prefixes e.g. "中科院分区升级版: 物理与天体物理1区")
  const casMatch =
    combinedText.match(/(?:中科院|CAS|大类|升级版)[^\n,;，；]{0,32}?([1-4一二三四])\s*区/i) ||
    combinedText.match(/\b([1-4])\s*区/) ||
    combinedText.match(/([一二三四])区/);
  if (casMatch) {
    const raw = casMatch[1];
    const num = CN_NUM_MAP[raw] || raw;
    casQuartile = `${num}区`;
  } else {
    const casQMatch = combinedText.match(/\bCAS\s*[:：=]?\s*Q([1-4])\b/i);
    if (casQMatch) {
      casQuartile = `${casQMatch[1]}区`;
    }
  }

  // 2. TOP Journal marker
  if (
    /(?:中科院|CAS|[1一]区)\s*[-·:：]?\s*TOP\b/i.test(combinedText) ||
    /\bTOP\s*期刊/i.test(combinedText) ||
    tagStrings.some((t) => /^(?:TOP|中科院TOP|1区TOP)$/i.test(t.replace(/\s+/g, '')))
  ) {
    isTop = true;
  }

  // 3. JCR Quartile (Q1 ~ Q4)
  const jcrExplicit = combinedText.match(/\bJCR[^\n,;，；]{0,8}?\b(Q[1-4])\b/i);
  if (jcrExplicit) {
    jcrQuartile = jcrExplicit[1].toUpperCase();
  } else {
    const genericQ = combinedText.match(/(?:^|[\s,;，；|/:：\[])(Q[1-4])(?=$|[\s,;，；|/\]])/i);
    if (genericQ) {
      jcrQuartile = genericQ[1].toUpperCase();
    }
  }

  // 4. CCF Rank (CCF-A / CCF A / CCFA)
  const ccfMatch = combinedText.match(/\bCCF\s*[-:：]?\s*([ABC])\b/i);
  if (ccfMatch) {
    ccfRank = `CCF-${ccfMatch[1].toUpperCase()}`;
  }

  // 5. Impact Factor (IF / 影响因子)
  const ifMatch =
    combinedText.match(/(?:影响因子|Impact\s*Factor|\bIF\d*)\s*[:：=]\s*(\d+(?:\.\d+)?)/i) ||
    combinedText.match(/\bIF\s+(\d+(?:\.\d+)?)\b/i);
  if (ifMatch) {
    const parsed = parseFloat(ifMatch[1]);
    if (Number.isFinite(parsed) && parsed > 0 && parsed < 500) {
      impactFactor = Number(parsed.toFixed(1));
    }
  }

  // 6. Venue resolution & built-in mainstream journal/conference fallback dictionary
  const rawCandidates = [
    opts.journalAbbreviation,
    opts.conferenceName,
    opts.publicationTitle,
    opts.proceedingsTitle,
    opts.archive,
  ]
    .map((s) => (s || '').trim())
    .filter(Boolean);

  let displayVenue =
    opts.conferenceName?.trim() ||
    opts.journalAbbreviation?.trim() ||
    opts.publicationTitle?.trim() ||
    opts.proceedingsTitle?.trim() ||
    opts.archive?.trim() ||
    'Academic Paper';

  for (const cand of rawCandidates) {
    const hit = VENUE_DICTIONARY.find((entry) => entry.pattern.test(cand));
    if (hit) {
      displayVenue = hit.preset.shortName;
      if (!casQuartile && hit.preset.casQuartile) casQuartile = hit.preset.casQuartile;
      if (!jcrQuartile && hit.preset.jcrQuartile) jcrQuartile = hit.preset.jcrQuartile;
      if (!ccfRank && hit.preset.ccfRank) ccfRank = hit.preset.ccfRank;
      if (impactFactor === undefined && hit.preset.impactFactor !== undefined) {
        impactFactor = hit.preset.impactFactor;
      }
      if (!isTop && hit.preset.isTop) isTop = true;
      break;
    }
  }

  if (displayVenue.length > 26) {
    displayVenue = displayVenue.slice(0, 24).trim() + '…';
  }

  const computed = computeRarityAndStars({
    casQuartile,
    jcrQuartile,
    ccfRank,
    impactFactor,
    isTop,
  });

  return {
    publicationTitle: displayVenue,
    casQuartile,
    jcrQuartile,
    ccfRank,
    impactFactor,
    isTop,
    rarity: computed.rarity,
    starLevel: computed.starLevel,
    quartile: computed.quartileSummary,
    accentColor: computed.accentColor,
  };
}

export function formatZoteroMetricLabel(z: ZoteroPaperMeta): string {
  const segs: string[] = [];
  if (z.publicationTitle) segs.push(z.publicationTitle);
  if (z.year) segs.push(z.year);
  if (z.quartile) segs.push(z.quartile);
  if (typeof z.impactFactor === 'number') segs.push(`IF ${z.impactFactor}`);
  return segs.join(' · ') || 'Zotero 论文';
}

/**
 * Generates deep-link URI to wake up Zotero Desktop and jump directly to the current PDF page!
 */
export function buildZoteroDeepLink(
  zotero: ZoteroPaperMeta,
  currentPage = 1,
  isSample = false
): string {
  if (isSample) {
    return 'zotero://select/library';
  }
  const safePage = Math.max(1, Math.floor(currentPage || 1));
  const isGroup = zotero.libraryType === 'group' && typeof zotero.groupId === 'number';
  const libScope = isGroup ? `groups/${zotero.groupId}` : 'library';

  if (zotero.attachmentKey && /^[A-Za-z0-9]{8}$/.test(zotero.attachmentKey)) {
    return `zotero://open-pdf/${libScope}/items/${zotero.attachmentKey}?page=${safePage}`;
  }

  const itemKey = /^[A-Za-z0-9]{8}$/.test(zotero.itemKey) ? zotero.itemKey : '';
  if (itemKey) {
    return `zotero://select/${libScope}/items/${itemKey}`;
  }
  return 'zotero://select/library';
}

export async function triggerZoteroDeepLink(
  zotero: ZoteroPaperMeta,
  currentPage = 1,
  isSample = false
): Promise<void> {
  const uri = buildZoteroDeepLink(zotero, currentPage, isSample);
  try {
    const res = await fetch(`/api/zotero/open?uri=${encodeURIComponent(uri)}`);
    if (res.ok) return;
  } catch {
    // Fallback to browser custom-scheme navigation when running as static build
  }
  window.location.href = uri;
}

export interface BridgeZoteroItemPayload {
  key: string;
  libraryType?: 'user' | 'group';
  groupId?: number;
  attachmentKey?: string;
  collectionKeys?: string[];
  collectionNames?: string[];
  data: Record<string, unknown>;
}

function formatCreators(creatorsRaw: unknown): string {
  if (!Array.isArray(creatorsRaw) || creatorsRaw.length === 0) return 'Unknown Author';
  const names = creatorsRaw
    .map((c) => {
      if (!c || typeof c !== 'object') return '';
      const rec = c as Record<string, unknown>;
      if (typeof rec.name === 'string' && rec.name.trim()) return rec.name.trim();
      const first = typeof rec.firstName === 'string' ? rec.firstName.trim() : '';
      const last = typeof rec.lastName === 'string' ? rec.lastName.trim() : '';
      if (last && first) {
        // Chinese names without spaces concatenate cleanly; Western names join with space
        const isCjk = /[\u4e00-\u9fff]/.test(last + first);
        return isCjk ? `${last}${first}` : `${first} ${last}`;
      }
      return last || first;
    })
    .filter(Boolean);

  if (names.length === 0) return 'Unknown Author';
  if (names.length <= 2) return names.join(', ');
  return `${names[0]}, ${names[1]} et al.`;
}

function extractYear(dateRaw: unknown): string | undefined {
  if (typeof dateRaw !== 'string') return undefined;
  const m = dateRaw.match(/\b(19\d{2}|20\d{2})\b/);
  return m ? m[1] : undefined;
}

export function normalizeBridgeZoteroItem(raw: BridgeZoteroItemPayload): {
  title: string;
  author: string;
  description?: string;
  accentColor: string;
  metricLabel: string;
  zotero: ZoteroPaperMeta;
} {
  const d = raw.data ?? {};
  const title =
    (typeof d.title === 'string' && d.title.trim()) || 'Untitled Academic Paper';
  const author = formatCreators(d.creators);
  const year = extractYear(d.date);
  const doi = typeof d.DOI === 'string' && d.DOI.trim() ? d.DOI.trim() : undefined;
  const issn = typeof d.ISSN === 'string' && d.ISSN.trim() ? d.ISSN.trim() : undefined;
  const abstractNote =
    typeof d.abstractNote === 'string' && d.abstractNote.trim()
      ? d.abstractNote.trim()
      : undefined;

  const metrics = parseAcademicMetricsFromZotero({
    extra: typeof d.extra === 'string' ? d.extra : '',
    tags: Array.isArray(d.tags) ? (d.tags as { tag?: string }[]) : [],
    publicationTitle: typeof d.publicationTitle === 'string' ? d.publicationTitle : undefined,
    proceedingsTitle: typeof d.proceedingsTitle === 'string' ? d.proceedingsTitle : undefined,
    conferenceName: typeof d.conferenceName === 'string' ? d.conferenceName : undefined,
    journalAbbreviation:
      typeof d.journalAbbreviation === 'string' ? d.journalAbbreviation : undefined,
    archive: typeof d.archive === 'string' ? d.archive : undefined,
  });

  const zotero: ZoteroPaperMeta = {
    itemKey: raw.key,
    attachmentKey: raw.attachmentKey,
    libraryType: raw.libraryType ?? 'user',
    groupId: raw.groupId,
    collectionKeys: raw.collectionKeys,
    collectionNames: raw.collectionNames,
    publicationTitle: metrics.publicationTitle,
    issn,
    year,
    doi,
    abstractNote,
    quartile: metrics.quartile,
    jcrQuartile: metrics.jcrQuartile,
    casQuartile: metrics.casQuartile,
    ccfRank: metrics.ccfRank,
    impactFactor: metrics.impactFactor,
    isTop: metrics.isTop,
    starLevel: metrics.starLevel,
    rarity: metrics.rarity,
    remotePdfPending: Boolean(raw.attachmentKey),
  };

  return {
    title,
    author,
    description: abstractNote,
    accentColor: metrics.accentColor,
    metricLabel: formatZoteroMetricLabel(zotero),
    zotero,
  };
}

/**
 * Parses exported Zotero JSON (CSL-JSON or BetterBibTeX / Zotero API JSON export) for offline import!
 */
export function parseExportedZoteroJson(jsonText: string): BridgeZoteroItemPayload[] {
  const parsed = JSON.parse(jsonText) as unknown;
  const arr: unknown[] = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray((parsed as { items?: unknown[] }).items)
      ? (parsed as { items: unknown[] }).items
      : [];

  return arr
    .map((entry, idx): BridgeZoteroItemPayload | null => {
      if (!entry || typeof entry !== 'object') return null;
      const obj = entry as Record<string, unknown>;

      // Zotero API / BetterBibTeX format with `data`
      if (obj.data && typeof obj.data === 'object') {
        const data = obj.data as Record<string, unknown>;
        const key =
          typeof obj.key === 'string' && obj.key.length === 8
            ? obj.key
            : `JSON${String(idx + 1).padStart(4, '0')}`;
        return { key, libraryType: 'user', data };
      }

      // CSL-JSON format (standard Zotero "Export -> CSL JSON")
      const title = typeof obj.title === 'string' ? obj.title : '';
      if (!title) return null;

      const cslAuthors = Array.isArray(obj.author)
        ? (obj.author as Record<string, unknown>[]).map((a) => ({
            firstName: typeof a.given === 'string' ? a.given : '',
            lastName: typeof a.family === 'string' ? a.family : typeof a.literal === 'string' ? a.literal : '',
          }))
        : [];

      let dateStr = '';
      const issued = obj.issued as { 'date-parts'?: unknown[][] } | undefined;
      if (issued && Array.isArray(issued['date-parts']) && Array.isArray(issued['date-parts'][0])) {
        dateStr = String(issued['date-parts'][0][0] || '');
      }

      const rawId = String(obj.id || '').replace(/[^A-Za-z0-9]/g, '');
      const key =
        rawId.length >= 8
          ? rawId.slice(0, 8).toUpperCase()
          : `CSL${String(idx + 1).padStart(5, '0')}`;

      return {
        key,
        libraryType: 'user',
        data: {
          title,
          creators: cslAuthors,
          date: dateStr,
          DOI: obj.DOI,
          abstractNote: obj.abstract,
          publicationTitle: obj['container-title'],
          journalAbbreviation: obj['container-title-short'],
          extra: obj.note || '',
        },
      };
    })
    .filter((x): x is BridgeZoteroItemPayload => x !== null);
}
