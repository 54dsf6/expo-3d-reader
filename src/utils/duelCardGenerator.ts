import type { PaperRarity, ZoteroPaperMeta } from '../types';
import { RARITY_CONFIG } from '../parsers/zoteroParser';

const SERIF_STACK =
  '"Songti SC", "STSong", "Noto Serif SC", "Source Han Serif SC", Georgia, "Times New Roman", serif';
const SANS_STACK =
  '-apple-system, BlinkMacSystemFont, "PingFang SC", "Noto Sans SC", sans-serif';
const MONO_STACK = 'ui-monospace, SFMono-Regular, Menlo, monospace';

const journalCoverMemCache = new Map<string, Promise<Blob | null>>();

interface DuelThemeColors {
  outerTop: string;
  outerMid: string;
  outerBot: string;
  bezelGold: string;
  bezelHighlight: string;
  nameplateBg: string;
  titleColor: string;
  loreBg: string;
  loreBorder: string;
  orbColor: string;
  horizBadgeLabel: string;
}

function getDuelTheme(rarity: PaperRarity, zotero: ZoteroPaperMeta): DuelThemeColors {
  const horizBadge = zotero.casQuartile
    ? zotero.isTop
      ? `${zotero.casQuartile} · TOP`
      : zotero.casQuartile
    : zotero.ccfRank
      ? zotero.isTop
        ? `${zotero.ccfRank} TOP`
        : zotero.ccfRank
      : zotero.jcrQuartile || '论文';

  switch (rarity) {
    case 'gold-secret':
      return {
        outerTop: '#4A330B',
        outerMid: '#9B6B15',
        outerBot: '#1E1405',
        bezelGold: '#FDE68A',
        bezelHighlight: '#FFFBEB',
        nameplateBg: '#171006',
        titleColor: '#FEF08A',
        loreBg: '#FDF6E3',
        loreBorder: '#B45309',
        orbColor: '#B45309',
        horizBadgeLabel: horizBadge,
      };
    case 'ultra-gold':
      return {
        outerTop: '#573612',
        outerMid: '#A16207',
        outerBot: '#271708',
        bezelGold: '#FCD34D',
        bezelHighlight: '#FEF3C7',
        nameplateBg: '#1D1207',
        titleColor: '#FDE68A',
        loreBg: '#FAF1DF',
        loreBorder: '#92400E',
        orbColor: '#92400E',
        horizBadgeLabel: horizBadge,
      };
    case 'silver-rare':
      return {
        outerTop: '#334155',
        outerMid: '#64748B',
        outerBot: '#0F172A',
        bezelGold: '#E2E8F0',
        bezelHighlight: '#FFFFFF',
        nameplateBg: '#0F172A',
        titleColor: '#F8FAFC',
        loreBg: '#F1F5F9',
        loreBorder: '#475569',
        orbColor: '#334155',
        horizBadgeLabel: horizBadge,
      };
    case 'sapphire-rare':
      return {
        outerTop: '#1E3A8A',
        outerMid: '#2563EB',
        outerBot: '#0B1536',
        bezelGold: '#93C5FD',
        bezelHighlight: '#DBEAFE',
        nameplateBg: '#0A1530',
        titleColor: '#EFF6FF',
        loreBg: '#EFF6FF',
        loreBorder: '#1D4ED8',
        orbColor: '#1D4ED8',
        horizBadgeLabel: horizBadge,
      };
    case 'emerald-spell':
      return {
        outerTop: '#065F46',
        outerMid: '#0D9488',
        outerBot: '#042F2E',
        bezelGold: '#6EE7B7',
        bezelHighlight: '#D1FAE5',
        nameplateBg: '#042624',
        titleColor: '#D1FAE5',
        loreBg: '#ECFDF5',
        loreBorder: '#0F766E',
        orbColor: '#047857',
        horizBadgeLabel: horizBadge,
      };
  }
}

function hashVenue(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const normalized = text.replace(/\s+/g, ' ').trim() || 'Untitled Paper';
  const tokens = normalized.match(/[\u4e00-\u9fff]|[A-Za-z0-9_.\-+/:–—]+|\s+|./g) ?? [normalized];
  const lines: string[] = [];
  let cur = '';

  for (const tok of tokens) {
    const candidate = cur + tok;
    if (ctx.measureText(candidate).width > maxWidth && cur.trim().length > 0) {
      lines.push(cur.trim());
      cur = tok.trimStart();
      if (lines.length >= maxLines) break;
    } else {
      cur = candidate;
    }
  }

  if (lines.length < maxLines && cur.trim()) {
    lines.push(cur.trim());
  } else if (lines.length === maxLines && cur.trim()) {
    const last = lines[maxLines - 1];
    lines[maxLines - 1] = last.slice(0, Math.max(1, last.length - 2)).trimEnd() + '…';
  }
  return lines;
}

function drawFivePointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number
) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / 5 - Math.PI / 2;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

async function decodeBlobImage(blob: Blob): Promise<HTMLImageElement | null> {
  if (typeof URL === 'undefined' || typeof Image === 'undefined') return null;
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.decoding = 'async';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Image decode failed'));
      img.src = url;
    });
    return img;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function fetchRealJournalCoverBlob(zotero: ZoteroPaperMeta): Promise<Blob | null> {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') return null;
  const venue = (zotero.publicationTitle || '').trim();
  const issn = (zotero.issn || '').trim();
  if (!venue && !issn) return null;

  const cacheKey = `${venue.toLowerCase()}|${issn.toLowerCase()}`;
  const existing = journalCoverMemCache.get(cacheKey);
  if (existing) return existing;

  const job = (async (): Promise<Blob | null> => {
    try {
      const params = new URLSearchParams();
      if (venue) params.set('venue', venue);
      if (issn) params.set('issn', issn);
      const res = await fetch(`/api/zotero/journal-cover?${params.toString()}`);
      if (!res.ok) return null;
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (!ct.startsWith('image/')) return null;
      const blob = await res.blob();
      if (blob.size > 1500) return blob;
      journalCoverMemCache.delete(cacheKey);
      return null;
    } catch {
      journalCoverMemCache.delete(cacheKey);
      return null;
    }
  })();

  journalCoverMemCache.set(cacheKey, job);
  return job;
}

/**
 * Renders a real downloaded official journal cover inside the card art window:
 * - Soft color-matched blurred backdrop fills the square window (`576×442`),
 * - Complete uncropped portrait journal cover stands center-stage with crisp frame & shadow!
 */
function drawRealJournalCoverInWindow(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  zotero: ZoteroPaperMeta,
  theme: DuelThemeColors
) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  // 1. Blurred ambient journal-palette backdrop filling entire art window
  ctx.save();
  try {
    ctx.filter = 'blur(16px) brightness(0.45) saturate(1.25)';
  } catch {
    // Safari/older canvas fallback
  }
  ctx.drawImage(img, x - 32, y - 32, w + 64, h + 64);
  ctx.restore();

  ctx.fillStyle = 'rgba(7, 11, 22, 0.36)';
  ctx.fillRect(x, y, w, h);

  // 2. Uncropped full-height real journal cover in center (`contain` with museum frame)
  const padY = 16;
  const maxCoverH = h - padY * 2;
  const maxCoverW = w - 48;
  const aspect = img.naturalWidth / Math.max(1, img.naturalHeight);

  let drawH = maxCoverH;
  let drawW = drawH * aspect;
  if (drawW > maxCoverW) {
    drawW = maxCoverW;
    drawH = drawW / Math.max(0.1, aspect);
  }

  const dx = x + (w - drawW) / 2;
  const dy = y + (h - drawH) / 2;

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
  ctx.shadowBlur = 26;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(dx - 3, dy - 3, drawW + 6, drawH + 6);
  ctx.restore();

  ctx.drawImage(img, dx, dy, drawW, drawH);

  ctx.strokeStyle = theme.bezelGold;
  ctx.lineWidth = 2.5;
  ctx.strokeRect(dx - 3, dy - 3, drawW + 6, drawH + 6);

  // Subtle corner year tag if present
  if (zotero.year) {
    ctx.fillStyle = 'rgba(7, 11, 22, 0.82)';
    ctx.fillRect(x + w - 92, y + 12, 78, 30);
    ctx.strokeStyle = theme.bezelGold;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + w - 92, y + 12, 78, 30);
    ctx.fillStyle = theme.bezelGold;
    ctx.font = `800 17px ${MONO_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(zotero.year, x + w - 53, y + 27);
  }

  ctx.restore();
}

/**
 * Per-journal distinct procedural cover fallback (used only when offline or in headless tests)
 */
function drawDistinctOfflineJournalFallback(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  zotero: ZoteroPaperMeta,
  theme: DuelThemeColors
) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  const rawVenue = (zotero.publicationTitle || 'Academic Journal').trim();
  const hSeed = hashVenue(rawVenue.toLowerCase());
  const hue = hSeed % 360;
  const hue2 = (hue + 48) % 360;

  const bg = ctx.createLinearGradient(x, y, x + w, y + h);
  bg.addColorStop(0, `hsl(${hue}, 58%, 22%)`);
  bg.addColorStop(0.6, `hsl(${hue2}, 52%, 14%)`);
  bg.addColorStop(1, '#070B14');
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, w, h);

  // Portrait magazine sheet inside window
  const mw = 300;
  const mh = h - 36;
  const mx = x + (w - mw) / 2;
  const my = y + 18;

  ctx.fillStyle = `hsl(${hue}, 45%, 16%)`;
  ctx.fillRect(mx, my, mw, mh);
  ctx.fillStyle = `hsl(${hue}, 70%, 38%)`;
  ctx.fillRect(mx, my, mw, 98);
  ctx.strokeStyle = theme.bezelGold;
  ctx.lineWidth = 3;
  ctx.strokeRect(mx, my, mw, mh);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 26px ${SERIF_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  const vLines = wrapLines(ctx, rawVenue.toUpperCase(), mw - 28, 2);
  vLines.forEach((ln, idx) => {
    ctx.fillText(ln, mx + mw / 2, my + 20 + idx * 30);
  });

  // Distinct geometric motif per journal hash
  const cx = mx + mw / 2;
  const cy = my + 245;
  const sides = 3 + (hSeed % 6);
  ctx.strokeStyle = theme.bezelGold;
  ctx.lineWidth = 2.5;
  for (let ring = 1; ring <= 3; ring++) {
    const r = ring * 34;
    ctx.beginPath();
    for (let k = 0; k <= sides; k++) {
      const a = (k * Math.PI * 2) / sides + (hSeed % 7) * 0.2;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Renders a crisp high-DPI (`900x1280`) 2D Yu-Gi-Oh! Holographic Academic Duel Card cover:
 * - Full-width unobstructed Title Bar at top,
 * - Horizontal Star + `[1区 TOP]` / `[2区]` / `[3区]` Quartile Strip right below,
 * - Real Downloaded Official Journal Cover inside the central window!
 */
export async function generateDuelCardCover(opts: {
  title: string;
  author: string;
  zotero: ZoteroPaperMeta;
  artworkBlob?: Blob | null;
}): Promise<{ blob: Blob; accentColor: string }> {
  const { title, author, zotero, artworkBlob } = opts;
  const rarity = zotero.rarity || 'emerald-spell';
  const theme = getDuelTheme(rarity, zotero);
  const accentColor = RARITY_CONFIG[rarity].accentColor;

  const w = 900;
  const h = 1280;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { blob: new Blob([''], { type: 'image/jpeg' }), accentColor };
  }

  const logicalW = 720;
  const logicalH = 1024;
  ctx.scale(w / logicalW, h / logicalH);

  // 1. Outer Metallic Obsidian-Gold Border
  const borderGrad = ctx.createLinearGradient(0, 0, logicalW, logicalH);
  borderGrad.addColorStop(0, '#1A1E29');
  borderGrad.addColorStop(0.5, theme.bezelGold);
  borderGrad.addColorStop(1, '#0F131C');
  ctx.fillStyle = borderGrad;
  ctx.fillRect(0, 0, logicalW, logicalH);

  // 2. Inner Card Rarity Frame
  const bodyGrad = ctx.createLinearGradient(22, 22, logicalW - 22, logicalH - 22);
  bodyGrad.addColorStop(0, theme.outerTop);
  bodyGrad.addColorStop(0.48, theme.outerMid);
  bodyGrad.addColorStop(1, theme.outerBot);
  ctx.fillStyle = bodyGrad;
  ctx.fillRect(20, 20, logicalW - 40, logicalH - 40);

  ctx.save();
  ctx.strokeStyle =
    rarity === 'gold-secret'
      ? 'rgba(255, 248, 200, 0.16)'
      : 'rgba(255, 255, 255, 0.09)';
  ctx.lineWidth = 1.8;
  for (let d = -logicalH; d < logicalW + logicalH; d += 22) {
    ctx.beginPath();
    ctx.moveTo(d, 20);
    ctx.lineTo(d + logicalH * 0.65, logicalH - 20);
    ctx.stroke();
  }
  ctx.restore();

  ctx.strokeStyle = theme.bezelGold;
  ctx.lineWidth = 3.5;
  ctx.strokeRect(22, 22, logicalW - 44, logicalH - 44);

  // 3. Full-Width Unobstructed Nameplate Box at Top
  const npX = 42;
  const npY = 38;
  const npW = logicalW - 84;
  const npH = 114;
  ctx.fillStyle = theme.nameplateBg;
  ctx.fillRect(npX, npY, npW, npH);
  ctx.strokeStyle = theme.bezelGold;
  ctx.lineWidth = 3.8;
  ctx.strokeRect(npX, npY, npW, npH);

  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `800 31px ${SANS_STACK}`;
  const titleLines = wrapLines(ctx, title, npW - 40, 2);
  if (titleLines.length === 1) {
    ctx.fillText(titleLines[0], npX + 20, npY + npH / 2);
  } else {
    ctx.font = `800 27px ${SANS_STACK}`;
    ctx.fillText(titleLines[0], npX + 20, npY + 38);
    ctx.fillStyle = theme.titleColor;
    ctx.fillText(titleLines[1], npX + 20, npY + 78);
  }

  // 4. Horizontal Star Strip (left) + Horizontal Rectangular Quartile Badge (top-right under title!)
  const starY = 186;
  const stars = Math.min(6, Math.max(2, zotero.starLevel || 3));

  for (let s = 0; s < stars; s++) {
    const sx = 64 + s * 44;
    const orbG = ctx.createRadialGradient(sx - 4, starY - 4, 2, sx, starY, 18);
    orbG.addColorStop(0, '#FCA5A5');
    orbG.addColorStop(0.45, '#DC2626');
    orbG.addColorStop(1, '#450A0A');
    ctx.fillStyle = orbG;
    ctx.beginPath();
    ctx.arc(sx, starY, 17.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = theme.bezelGold;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#FDE047';
    drawFivePointStar(ctx, sx, starY + 1, 11.5, 5);
    ctx.fill();
  }

  // Crisp Horizontal Quartile Plaque (`[ 1区 · TOP ]` / `[ 2区 ]` / `[ 3区 ]`) on Top-Right
  const badgeW = 224;
  const badgeH = 42;
  const badgeX = logicalW - 42 - badgeW;
  const badgeY = starY - badgeH / 2;

  const bGrad = ctx.createLinearGradient(badgeX, badgeY, badgeX + badgeW, badgeY + badgeH);
  bGrad.addColorStop(0, '#090D16');
  bGrad.addColorStop(0.5, theme.orbColor);
  bGrad.addColorStop(1, '#090D16');
  ctx.fillStyle = bGrad;
  ctx.fillRect(badgeX, badgeY, badgeW, badgeH);
  ctx.strokeStyle = theme.bezelGold;
  ctx.lineWidth = 2.8;
  ctx.strokeRect(badgeX, badgeY, badgeW, badgeH);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `900 23px ${SANS_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(theme.horizBadgeLabel, badgeX + badgeW / 2, badgeY + badgeH / 2 + 1);

  // 5. Central Square Beveled Card Art Window (`72..648`, `222..664`)
  const artX = 72;
  const artY = 222;
  const artW = logicalW - 144;
  const artH = 442;

  ctx.fillStyle = '#0F172A';
  ctx.fillRect(artX - 10, artY - 10, artW + 20, artH + 20);
  ctx.strokeStyle = theme.bezelGold;
  ctx.lineWidth = 5.5;
  ctx.strokeRect(artX - 8, artY - 8, artW + 16, artH + 16);

  if (artworkBlob) {
    const customImg = await decodeBlobImage(artworkBlob);
    if (customImg && customImg.naturalWidth > 0) {
      const srcRatio = customImg.naturalWidth / Math.max(1, customImg.naturalHeight);
      const dstRatio = artW / artH;
      let sx = 0;
      let sy = 0;
      let sw = customImg.naturalWidth;
      let sh = customImg.naturalHeight;
      if (srcRatio > dstRatio) {
        sw = customImg.naturalHeight * dstRatio;
        sx = (customImg.naturalWidth - sw) / 2;
      } else {
        sh = customImg.naturalWidth / dstRatio;
        sy = (customImg.naturalHeight - sh) / 2;
      }
      ctx.drawImage(customImg, sx, sy, sw, sh, artX, artY, artW, artH);
    } else {
      drawDistinctOfflineJournalFallback(ctx, artX, artY, artW, artH, zotero, theme);
    }
  } else {
    const realCoverBlob = await fetchRealJournalCoverBlob(zotero);
    const realCoverImg = realCoverBlob ? await decodeBlobImage(realCoverBlob) : null;
    if (realCoverImg && realCoverImg.naturalWidth > 0) {
      drawRealJournalCoverInWindow(ctx, realCoverImg, artX, artY, artW, artH, zotero, theme);
    } else {
      drawDistinctOfflineJournalFallback(ctx, artX, artY, artW, artH, zotero, theme);
    }
  }

  ctx.strokeStyle = 'rgba(255,255,255,0.4)';
  ctx.lineWidth = 1.8;
  ctx.strokeRect(artX, artY, artW, artH);

  // 6. Bottom High-Legibility Lore & Impact Factor Box
  const loreX = 42;
  const loreY = 696;
  const loreW = logicalW - 84;
  const loreH = 282;

  ctx.fillStyle = theme.loreBg;
  ctx.fillRect(loreX, loreY, loreW, loreH);
  ctx.strokeStyle = theme.loreBorder;
  ctx.lineWidth = 4.5;
  ctx.strokeRect(loreX, loreY, loreW, loreH);
  ctx.lineWidth = 1.4;
  ctx.strokeRect(loreX + 7, loreY + 7, loreW - 14, loreH - 14);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#0F172A';
  ctx.font = `900 24px ${SANS_STACK}`;
  const bracketHeader = `【${zotero.publicationTitle || '学术期刊'} · ${zotero.quartile || '论文'}】`;
  ctx.fillText(bracketHeader.slice(0, 26), loreX + 18, loreY + 18);

  ctx.fillStyle = '#1E293B';
  ctx.font = `700 21px ${SANS_STACK}`;
  ctx.fillText(`作者：${author}`.slice(0, 30), loreX + 20, loreY + 56);

  ctx.fillStyle = '#334155';
  ctx.font = `500 19.5px ${SERIF_STACK}`;
  const loreBody =
    zotero.abstractNote ||
    `发表于 ${zotero.publicationTitle || '学术期刊'}${zotero.year ? ` (${zotero.year})` : ''}。支持站内直接阅读或唤醒桌面端 Zotero 同步页码。`;
  const abstractLines = wrapLines(ctx, loreBody, loreW - 40, 3);
  abstractLines.forEach((ln, idx) => {
    ctx.fillText(ln, loreX + 20, loreY + 92 + idx * 30);
  });

  const statLineY = loreY + loreH - 58;
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(loreX + 16, statLineY);
  ctx.lineTo(loreX + loreW - 16, statLineY);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#7C2D12';
  ctx.font = `900 24px ${SANS_STACK}`;
  ctx.fillText(zotero.quartile || 'PEER-REVIEWED', loreX + 20, statLineY + 29);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#0F172A';
  ctx.font = `900 27px ${MONO_STACK}`;
  const ifDisplay =
    typeof zotero.impactFactor === 'number'
      ? `IF ${zotero.impactFactor.toFixed(1)}`
      : `${zotero.ccfRank || 'RANK A'}`;
  ctx.fillText(`${ifDisplay} · ★${stars}`, loreX + loreW - 20, statLineY + 29);

  const blob = await new Promise<Blob>((resolve) => {
    canvas.toBlob(
      (b) => resolve(b ?? new Blob([''], { type: 'image/jpeg' })),
      'image/jpeg',
      0.95
    );
  });

  return { blob, accentColor };
}

export async function buildSampleAcademicPdfBlob(paper: {
  title: string;
  author: string;
  venue: string;
  year: string;
  doi: string;
  quartile: string;
  impactFactor?: number;
  abstractEn: string;
  summaryZh: string;
  highlights: string[];
}): Promise<Blob> {
  const pageW = 595;
  const pageH = 842;
  const scale = 2;
  const jpegPages: Uint8Array[] = [];

  if (typeof document !== 'undefined') {
    for (let pageNum = 1; pageNum <= 3; pageNum++) {
      const canvas = document.createElement('canvas');
      canvas.width = pageW * scale;
      canvas.height = pageH * scale;
      const ctx = canvas.getContext('2d');
      if (!ctx) break;

      ctx.scale(scale, scale);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, pageW, pageH);

      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(48, 52);
      ctx.lineTo(pageW - 48, 52);
      ctx.moveTo(48, pageH - 48);
      ctx.lineTo(pageW - 48, pageH - 48);
      ctx.stroke();

      ctx.fillStyle = '#475569';
      ctx.font = `700 10px ${MONO_STACK}`;
      ctx.textAlign = 'left';
      ctx.fillText(`${paper.venue.toUpperCase()} (${paper.year}) · ${paper.quartile}`, 48, 38);
      ctx.textAlign = 'right';
      ctx.fillText(`DOI: ${paper.doi}`, pageW - 48, 38);

      if (pageNum === 1) {
        ctx.textAlign = 'left';
        ctx.fillStyle = '#0F172A';
        ctx.font = `700 22px ${SERIF_STACK}`;
        const tLines = wrapLines(ctx, paper.title, pageW - 96, 3);
        tLines.forEach((l, i) => ctx.fillText(l, 48, 92 + i * 30));

        const afterTitleY = 92 + tLines.length * 30 + 10;
        ctx.fillStyle = '#334155';
        ctx.font = `600 12.5px ${SANS_STACK}`;
        ctx.fillText(paper.author, 48, afterTitleY);

        const absY = afterTitleY + 26;
        ctx.fillStyle = '#F8FAFC';
        ctx.strokeStyle = '#E2E8F0';
        ctx.fillRect(48, absY, pageW - 96, 195);
        ctx.strokeRect(48, absY, pageW - 96, 195);

        ctx.fillStyle = '#0F172A';
        ctx.font = `700 12px ${SANS_STACK}`;
        ctx.fillText('Abstract', 64, absY + 24);

        ctx.fillStyle = '#334155';
        ctx.font = `400 11px Georgia, serif`;
        const enLines = wrapLines(ctx, paper.abstractEn, pageW - 128, 8);
        enLines.forEach((l, i) => ctx.fillText(l, 64, absY + 46 + i * 17));

        const zhY = absY + 225;
        ctx.fillStyle = '#0F172A';
        ctx.font = `700 14px ${SERIF_STACK}`;
        ctx.fillText('一、核心导读与学术贡献（Zotero 专架速览）', 48, zhY);

        ctx.fillStyle = '#1E293B';
        ctx.font = `400 12px ${SERIF_STACK}`;
        const zhLines = wrapLines(ctx, paper.summaryZh, pageW - 96, 7);
        zhLines.forEach((l, i) => ctx.fillText(l, 48, zhY + 26 + i * 21));

        const hlY = zhY + 26 + zhLines.length * 21 + 22;
        ctx.fillStyle = '#0F172A';
        ctx.font = `700 13px ${SERIF_STACK}`;
        ctx.fillText('二、关键方法突破', 48, hlY);
        paper.highlights.forEach((hItem, idx) => {
          ctx.fillStyle = '#334155';
          ctx.font = `400 11.5px ${SERIF_STACK}`;
          const hLines = wrapLines(ctx, `• ${hItem}`, pageW - 104, 2);
          hLines.forEach((hl, sub) => {
            ctx.fillText(hl, 54, hlY + 24 + idx * 42 + sub * 18);
          });
        });
      } else if (pageNum === 2) {
        ctx.textAlign = 'left';
        ctx.fillStyle = '#0F172A';
        ctx.font = `700 16px ${SERIF_STACK}`;
        ctx.fillText('Figure 1 · 期刊特征封面与架构概览', 48, 90);

        const sampleMeta: ZoteroPaperMeta = {
          itemKey: 'SAMPLE01',
          publicationTitle: paper.venue,
          year: paper.year,
          quartile: paper.quartile,
          impactFactor: paper.impactFactor,
          starLevel: 6,
          rarity: 'gold-secret',
          isTop: true,
        };
        const theme = getDuelTheme('gold-secret', sampleMeta);
        drawDistinctOfflineJournalFallback(ctx, 48, 112, pageW - 96, 330, sampleMeta, theme);

        ctx.fillStyle = '#0F172A';
        ctx.font = `700 14px ${SERIF_STACK}`;
        ctx.fillText('三、实验评估与影响力指标', 48, 492);

        ctx.fillStyle = '#334155';
        ctx.font = `400 12px ${SERIF_STACK}`;
        const notes = [
          `期刊 / 会议等级：${paper.venue} · ${paper.quartile}${paper.impactFactor ? ` · Impact Factor ${paper.impactFactor}` : ''}`,
          '支持在顶部工具栏点击「在 Zotero 中打开」，自动携带当前阅读页码（?page=2）唤醒本机 Zotero 阅读器并精准定位。',
          '当你在本机运行 Zotero 桌面端并点击左侧「同步本机 Zotero」后，系统将直接读取你的真实本地 PDF 全文与标注。',
        ];
        notes.forEach((n, idx) => {
          const lines = wrapLines(ctx, `${idx + 1}. ${n}`, pageW - 96, 3);
          lines.forEach((ln, sub) => {
            ctx.fillText(ln, 48, 522 + idx * 58 + sub * 20);
          });
        });
      } else {
        ctx.textAlign = 'left';
        ctx.fillStyle = '#0F172A';
        ctx.font = `700 16px ${SERIF_STACK}`;
        ctx.fillText('四、Zotero 双向联动协议说明 & References', 48, 92);

        ctx.fillStyle = '#334155';
        ctx.font = `400 12px ${SERIF_STACK}`;
        const guide = [
          'Deep-Link 跳转协议：zotero://open-pdf/library/items/<attachmentKey>?page=<currentPage>',
          '多插件兼容：自动识别 EasyScholar、茉莉花 (Jasminum)、缥缈 (Ethereal Style)、绿青蛙写入的中科院分区、JCR 分区、CCF 等级与影响因子。',
          '安全沙箱：仅通过 127.0.0.1 只读校验 Zotero 官方附件句柄，绝不修改或写入你的 Zotero SQLite 数据库。',
        ];
        guide.forEach((g, idx) => {
          const lines = wrapLines(ctx, `• ${g}`, pageW - 96, 3);
          lines.forEach((ln, sub) => {
            ctx.fillText(ln, 48, 130 + idx * 62 + sub * 20);
          });
        });
      }

      ctx.fillStyle = '#64748B';
      ctx.font = `600 10px ${MONO_STACK}`;
      ctx.textAlign = 'center';
      ctx.fillText(`Page ${pageNum} of 3 · Expo Zotero Duel Codex`, pageW / 2, pageH - 26);

      const jpgBlob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.88)
      );
      if (jpgBlob && jpgBlob.size > 0) {
        jpegPages.push(new Uint8Array(await jpgBlob.arrayBuffer()));
      }
    }
  }

  if (jpegPages.length > 0) {
    return buildJpegPagesPdf(jpegPages, pageW, pageH, pageW * scale, pageH * scale);
  }
  return buildMinimalAsciiPdfFallback(paper.title, paper.author);
}

function buildJpegPagesPdf(
  jpegs: Uint8Array[],
  ptW: number,
  ptH: number,
  pxW: number,
  pxH: number
): Blob {
  const enc = new TextEncoder();
  const chunks: BlobPart[] = [];
  const offsets: number[] = [0];
  let byteLen = 0;

  const pushStr = (s: string) => {
    const b = enc.encode(s);
    chunks.push(b as unknown as BlobPart);
    byteLen += b.length;
  };
  const pushBytes = (b: Uint8Array) => {
    chunks.push(b as unknown as BlobPart);
    byteLen += b.length;
  };

  pushStr('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');

  const pageCount = jpegs.length;
  const kidsRefs: string[] = [];
  for (let i = 0; i < pageCount; i++) {
    kidsRefs.push(`${3 + i * 3} 0 R`);
  }

  offsets[1] = byteLen;
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  offsets[2] = byteLen;
  pushStr(`2 0 obj\n<< /Type /Pages /Kids [${kidsRefs.join(' ')}] /Count ${pageCount} >>\nendobj\n`);

  for (let i = 0; i < pageCount; i++) {
    const pageObjId = 3 + i * 3;
    const contentObjId = pageObjId + 1;
    const imgObjId = pageObjId + 2;
    const jpg = jpegs[i];
    const contentStream = `q ${ptW} 0 0 ${ptH} 0 0 cm /Im0 Do Q\n`;

    offsets[pageObjId] = byteLen;
    pushStr(
      `${pageObjId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ptW} ${ptH}] /Resources << /XObject << /Im0 ${imgObjId} 0 R >> >> /Contents ${contentObjId} 0 R >>\nendobj\n`
    );

    offsets[contentObjId] = byteLen;
    pushStr(
      `${contentObjId} 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream\nendobj\n`
    );

    offsets[imgObjId] = byteLen;
    pushStr(
      `${imgObjId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${pxW} /Height ${pxH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`
    );
    pushBytes(jpg);
    pushStr('\nendstream\nendobj\n');
  }

  const totalObjs = 2 + pageCount * 3;
  const xrefOffset = byteLen;
  pushStr(`xref\n0 ${totalObjs + 1}\n0000000000 65535 f \n`);
  for (let id = 1; id <= totalObjs; id++) {
    pushStr(`${String(offsets[id]).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(
    `trailer\n<< /Size ${totalObjs + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`
  );

  return new Blob(chunks, { type: 'application/pdf' });
}

function buildMinimalAsciiPdfFallback(title: string, author: string): Blob {
  const safeTitle = title.replace(/[()\\]/g, '').slice(0, 60);
  const safeAuthor = author.replace(/[()\\]/g, '').slice(0, 60);
  const stream = `BT /F1 16 Tf 50 760 Td (${safeTitle}) Tj 0 -28 Td /F1 12 Tf (${safeAuthor}) Tj ET`;
  const pdf = `%PDF-1.4
1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj
2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj
3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >> endobj
4 0 obj << /Length ${stream.length} >> stream
${stream}
endstream endobj
5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj
trailer << /Root 1 0 R >>
%%EOF`;
  return new Blob([pdf], { type: 'application/pdf' });
}
