import type { BookFormat } from '../types';

export const EXPO_PALETTE = [
  '#1E3A8A', // Prussian Indigo
  '#0F766E', // Verdigris Teal
  '#9F1239', // Venetian Crimson
  '#B45309', // Burnt Ochre
  '#14532D', // Botanical Forest
  '#3B2F2F', // Espresso Umber
  '#1D4ED8', // Cobalt Royal
  '#7C2D12', // Terracotta Rust
];

export type CoverArchetype =
  | 'classical-folio'
  | 'davinci-codex'
  | 'swiss-grid'
  | 'gilded-monograph'
  | 'celestial-atlas';

function hashString(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function pickPaletteColor(seed: string): string {
  return EXPO_PALETTE[hashString(seed) % EXPO_PALETTE.length];
}

function chooseArchetype(title: string, format: BookFormat, h: number): CoverArchetype {
  if (/达芬奇|比例|几何|多面体|手稿|星|浑天|极坐标/.test(title)) {
    return h % 2 === 0 ? 'davinci-codex' : 'celestial-atlas';
  }
  if (format === 'md' || /手册|指南|白皮书|渲染|架构|Tauri|WebGL/.test(title)) {
    return 'swiss-grid';
  }
  // Classical Chinese works naturally shine in Song-dynasty thread-bound slip layout
  if (/[记赋序经法志录篇选考式算游子道]/.test(title)) {
    return h % 3 === 0 ? 'gilded-monograph' : 'classical-folio';
  }
  const all: CoverArchetype[] = [
    'classical-folio',
    'davinci-codex',
    'swiss-grid',
    'gilded-monograph',
    'celestial-atlas',
  ];
  return all[h % all.length];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

async function loadImageFromBlob(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.decoding = 'async';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Failed to decode image'));
      img.src = url;
    });
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function extractDominantColor(blob: Blob, fallbackSeed = 'book'): Promise<string> {
  try {
    const img = await loadImageFromBlob(blob);
    const canvas = document.createElement('canvas');
    canvas.width = 36;
    canvas.height = 36;
    const ctx = canvas.getContext('2d');
    if (!ctx) return pickPaletteColor(fallbackSeed);
    ctx.drawImage(img, 0, 0, 36, 36);
    const { data } = ctx.getImageData(0, 0, 36, 36);

    let rSum = 0;
    let gSum = 0;
    let bSum = 0;
    let weightSum = 0;

    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const a = data[i + 3];
      if (a < 128) continue;

      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      if (luma > 238 || luma < 14) continue;
      const saturation = max === 0 ? 0 : (max - min) / max;
      const weight = 0.35 + saturation * 1.8;

      rSum += r * weight;
      gSum += g * weight;
      bSum += b * weight;
      weightSum += weight;
    }

    if (weightSum < 1) return pickPaletteColor(fallbackSeed);

    let r = rSum / weightSum;
    let g = gSum / weightSum;
    let b = bSum / weightSum;

    const luma = 0.299 * r + 0.587 * g + 0.114 * b;
    if (luma > 185) {
      r *= 0.72;
      g *= 0.72;
      b *= 0.72;
    } else if (luma < 45) {
      r = Math.min(255, r * 1.45 + 24);
      g = Math.min(255, g * 1.45 + 24);
      b = Math.min(255, b * 1.45 + 24);
    }

    return rgbToHex(r, g, b);
  } catch {
    return pickPaletteColor(fallbackSeed);
  }
}

export async function normalizeUploadedCover(
  file: Blob,
  fallbackSeed = 'custom'
): Promise<{ blob: Blob; accentColor: string }> {
  const img = await loadImageFromBlob(file);
  const targetW = 720;
  const targetH = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  const srcRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
  const dstRatio = targetW / targetH;
  let sx = 0;
  let sy = 0;
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;

  if (srcRatio > dstRatio) {
    sw = img.naturalHeight * dstRatio;
    sx = (img.naturalWidth - sw) / 2;
  } else {
    sh = img.naturalWidth / dstRatio;
    sy = (img.naturalHeight - sh) / 2;
  }

  ctx.fillStyle = '#0B0F17';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Failed to encode custom cover'))),
      'image/jpeg',
      0.92
    );
  });

  const accentColor = await extractDominantColor(blob, fallbackSeed);
  return { blob, accentColor };
}

function wrapCoverText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const chars = Array.from(text.trim() || 'Untitled');
  const lines: string[] = [];
  let current = '';

  for (const ch of chars) {
    const next = current + ch;
    if (ctx.measureText(next).width > maxWidth && current.length > 0) {
      lines.push(current);
      current = ch;
      if (lines.length >= maxLines) break;
    } else {
      current = next;
    }
  }
  if (lines.length < maxLines && current) {
    lines.push(current);
  } else if (lines.length === maxLines && current) {
    lines[maxLines - 1] =
      lines[maxLines - 1].slice(0, Math.max(1, lines[maxLines - 1].length - 1)) + '…';
  }
  return lines;
}

const SERIF_STACK =
  '"Songti SC", "STSong", "Noto Serif SC", "Source Han Serif SC", Georgia, "Times New Roman", serif';
const SANS_STACK =
  '-apple-system, BlinkMacSystemFont, "PingFang SC", "Noto Sans SC", sans-serif';
const MONO_STACK = 'ui-monospace, SFMono-Regular, Menlo, monospace';

function addPaperTextureLines(ctx: CanvasRenderingContext2D, w: number, h: number, alpha = 0.04) {
  ctx.strokeStyle = `rgba(255, 248, 232, ${alpha})`;
  ctx.lineWidth = 1;
  for (let y = 6; y < h; y += 8) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
}

/**
 * Archetype 1: Song-Dynasty Thread-Bound Classical Slip (古籍线装签条本)
 */
function renderClassicalFolio(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  title: string,
  author: string,
  format: BookFormat,
  accent: string
) {
  // Deep xuan-cloth indigo /松烟墨 / 绛红 cover ground
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, accent);
  grad.addColorStop(0.7, '#121824');
  grad.addColorStop(1, '#0B0E16');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  addPaperTextureLines(ctx, w, h, 0.045);

  // Subtle classical cloud/water wave rings in background
  ctx.strokeStyle = 'rgba(255, 244, 224, 0.07)';
  ctx.lineWidth = 1.5;
  for (let r = 90; r <= 420; r += 55) {
    ctx.beginPath();
    ctx.arc(w * 0.72, h * 0.76, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Right-hand traditional 4-hole thread binding ("四眼线装")
  const bindX = w - 62;
  ctx.strokeStyle = 'rgba(255, 245, 228, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(bindX, 0);
  ctx.lineTo(bindX, h);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 250, 240, 0.78)';
  ctx.lineWidth = 3;
  const knotYs = [150, 390, 634, 874];
  ctx.beginPath();
  ctx.moveTo(bindX, knotYs[0]);
  ctx.lineTo(bindX, knotYs[knotYs.length - 1]);
  ctx.stroke();
  for (const ky of knotYs) {
    ctx.beginPath();
    ctx.moveTo(bindX, ky);
    ctx.lineTo(w, ky);
    ctx.stroke();
    ctx.fillStyle = '#F5EFE0';
    ctx.beginPath();
    ctx.arc(bindX, ky, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Ivory Xuan-Paper Vertical Title Slip (书签条) at top-left
  const slipX = 76;
  const slipY = 78;
  const slipW = 166;
  const slipH = 660;
  ctx.fillStyle = '#F4ECD8';
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 18;
  ctx.fillRect(slipX, slipY, slipW, slipH);
  ctx.shadowBlur = 0;

  // Double vermilion inner border inside title slip
  ctx.strokeStyle = '#9F2B2B';
  ctx.lineWidth = 3;
  ctx.strokeRect(slipX + 10, slipY + 10, slipW - 20, slipH - 20);
  ctx.lineWidth = 1;
  ctx.strokeRect(slipX + 16, slipY + 16, slipW - 32, slipH - 32);

  // Vertical Songti Title inside slip (split into 1 or 2 vertical columns)
  const cleanTitle = Array.from(title.replace(/[·—\-]/g, ' ').trim());
  const col1 = cleanTitle.slice(0, 9);
  const col2 = cleanTitle.slice(9, 17);

  ctx.fillStyle = '#1E1916';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (col2.length === 0) {
    const fontSize = col1.length <= 6 ? 52 : 44;
    ctx.font = `700 ${fontSize}px ${SERIF_STACK}`;
    const stepY = Math.min(66, 520 / Math.max(1, col1.length));
    const startY = slipY + 72;
    col1.forEach((ch, i) => {
      ctx.fillText(ch, slipX + slipW / 2, startY + i * stepY);
    });
  } else {
    ctx.font = `700 38px ${SERIF_STACK}`;
    col1.forEach((ch, i) => {
      ctx.fillText(ch, slipX + slipW * 0.66, slipY + 66 + i * 54);
    });
    col2.forEach((ch, i) => {
      ctx.fillText(ch, slipX + slipW * 0.34, slipY + 66 + i * 54);
    });
  }

  // Carved Vermilion Seal Stamp (朱文印) at bottom of slip
  const sealSize = 50;
  const sealX = slipX + (slipW - sealSize) / 2;
  const sealY = slipY + slipH - 86;
  ctx.fillStyle = '#B82925';
  ctx.fillRect(sealX, sealY, sealSize, sealSize);
  ctx.strokeStyle = '#F4ECD8';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(sealX + 4, sealY + 4, sealSize - 8, sealSize - 8);
  ctx.fillStyle = '#F4ECD8';
  ctx.font = `700 20px ${SERIF_STACK}`;
  ctx.fillText('藏书', sealX + sealSize / 2, sealY + sealSize / 2 + 1);

  // Author & format stamp at bottom-left
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(244, 236, 216, 0.82)';
  ctx.font = `500 26px ${SERIF_STACK}`;
  ctx.fillText(author.slice(0, 18), slipX, h - 116);
  ctx.fillStyle = 'rgba(244, 236, 216, 0.45)';
  ctx.font = `600 16px ${MONO_STACK}`;
  ctx.fillText(`${format.toUpperCase()} · CLASSICAL EDITION`, slipX, h - 74);
}

/**
 * Archetype 2: Da Vinci Codex Manuscript Plate (达芬奇手稿插图本)
 */
function renderDaVinciCodex(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  title: string,
  author: string,
  format: BookFormat,
  accent: string
) {
  const grad = ctx.createRadialGradient(w * 0.5, h * 0.42, 40, w * 0.5, h * 0.5, h * 0.72);
  grad.addColorStop(0, '#EDE0C4');
  grad.addColorStop(0.68, '#D7C098');
  grad.addColorStop(1, '#B59669');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle sepia ruling grid
  ctx.strokeStyle = 'rgba(92, 61, 36, 0.08)';
  ctx.lineWidth = 1;
  for (let x = 44; x < w; x += 44) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 44; y < h; y += 44) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Double Renaissance ink border
  ctx.strokeStyle = '#4A321F';
  ctx.lineWidth = 3;
  ctx.strokeRect(42, 42, w - 84, h - 84);
  ctx.lineWidth = 1.2;
  ctx.strokeRect(52, 52, w - 104, h - 104);

  // Top Latin folio header
  ctx.fillStyle = '#5C3D24';
  ctx.font = `italic 19px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.fillText(`Codex Fol. · ${format.toUpperCase()} — Proportio & Mechanica`, w / 2, 92);

  // Central Vitruvian + Polyhedron + Sanguine Golden Spiral Plate
  const cx = w / 2;
  const cy = 355;
  ctx.save();
  ctx.translate(cx, cy);

  // Sanguine chalk outer circle & tangent square
  ctx.strokeStyle = '#B84A32';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 152, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeRect(-124, -98, 248, 248);

  // Over-extended straightedge axes
  ctx.strokeStyle = 'rgba(74, 50, 31, 0.55)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-195, 0);
  ctx.lineTo(195, 0);
  ctx.moveTo(0, -185);
  ctx.lineTo(0, 185);
  ctx.stroke();

  // Inscribed Dodecahedron star
  ctx.strokeStyle = '#3B2616';
  ctx.lineWidth = 2.2;
  const R = 104;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 - Math.PI / 2;
    const px = Math.cos(a) * R;
    const py = Math.sin(a) * R;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();

  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 - Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * R, Math.sin(a) * R);
    ctx.stroke();
  }

  // Accent wash circle
  ctx.fillStyle = `${accent}24`;
  ctx.beginPath();
  ctx.arc(0, 0, 68, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Centered Classical Serif Title below plate
  ctx.fillStyle = '#23160D';
  ctx.font = `700 50px ${SERIF_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  const lines = wrapCoverText(ctx, title, w - 168, 3);
  lines.forEach((line, i) => {
    ctx.fillText(line, w / 2, 608 + i * 64);
  });

  // Ornamental divider
  const divY = 608 + lines.length * 64 + 28;
  ctx.strokeStyle = '#B84A32';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(w / 2 - 90, divY);
  ctx.lineTo(w / 2 + 90, divY);
  ctx.stroke();

  ctx.fillStyle = '#4A321F';
  ctx.font = `500 26px ${SERIF_STACK}`;
  ctx.fillText(author.slice(0, 22), w / 2, divY + 22);
}

/**
 * Archetype 3: Swiss Internationalist Typographic Grid (现代瑞士网格风)
 */
function renderSwissGrid(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  title: string,
  author: string,
  format: BookFormat,
  accent: string,
  seedNum: number
) {
  ctx.fillStyle = '#F4F3EE';
  ctx.fillRect(0, 0, w, h);

  // Bold top color block
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, w, 430);

  // Diagonal architectural cut & geometric circle inside top block
  ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
  ctx.beginPath();
  ctx.arc(w - 140, 215, 155, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(w - 185, 215, 155, 0, Math.PI * 2);
  ctx.stroke();

  // Giant Swiss Index Number
  const volNum = String((seedNum % 24) + 1).padStart(2, '0');
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 128px ${SANS_STACK}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(volNum, 58, 62);

  ctx.font = `700 20px ${MONO_STACK}`;
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.fillText(`MONOGRAPH // ${format.toUpperCase()}`, 64, 212);

  // Crisp black Swiss grid hairlines on lower paper half
  ctx.strokeStyle = '#18181B';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(58, 476);
  ctx.lineTo(w - 58, 476);
  ctx.moveTo(58, h - 130);
  ctx.lineTo(w - 58, h - 130);
  ctx.stroke();

  // Bold Stark Black Title
  ctx.fillStyle = '#111318';
  ctx.font = `800 54px ${SANS_STACK}`;
  const lines = wrapCoverText(ctx, title, w - 124, 3);
  lines.forEach((line, i) => {
    ctx.fillText(line, 58, 516 + i * 68);
  });

  // Footer metadata columns
  ctx.fillStyle = '#27272A';
  ctx.font = `600 25px ${SANS_STACK}`;
  ctx.fillText(author.slice(0, 20), 58, h - 98);

  ctx.textAlign = 'right';
  ctx.fillStyle = accent;
  ctx.font = `700 20px ${MONO_STACK}`;
  ctx.fillText('EXPO PRESS', w - 58, h - 94);
}

/**
 * Archetype 4: Gilded Hardcover Monograph (古典烫金双框精装本)
 */
function renderGildedMonograph(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  title: string,
  author: string,
  format: BookFormat,
  accent: string
) {
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#171C26');
  grad.addColorStop(0.5, accent);
  grad.addColorStop(1, '#0B0E14');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  addPaperTextureLines(ctx, w, h, 0.035);

  const gold = '#E5C585';
  ctx.strokeStyle = gold;
  ctx.lineWidth = 3.2;
  ctx.strokeRect(46, 46, w - 92, h - 92);
  ctx.lineWidth = 1.2;
  ctx.strokeRect(60, 60, w - 120, h - 120);

  // Ornamental corner flourishes
  for (const [cx, cy] of [
    [60, 60],
    [w - 60, 60],
    [60, h - 60],
    [w - 60, h - 60],
  ]) {
    ctx.fillStyle = gold;
    ctx.beginPath();
    ctx.arc(cx, cy, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Top gold crest medallion
  ctx.save();
  ctx.translate(w / 2, 235);
  ctx.strokeStyle = gold;
  ctx.lineWidth = 2;
  ctx.rotate(Math.PI / 4);
  ctx.strokeRect(-58, -58, 116, 116);
  ctx.rotate(Math.PI / 4);
  ctx.strokeRect(-58, -58, 116, 116);
  ctx.beginPath();
  ctx.arc(0, 0, 34, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Gold Foil Centered Serif Title
  ctx.fillStyle = '#FAF1DC';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.font = `700 54px ${SERIF_STACK}`;
  const lines = wrapCoverText(ctx, title, w - 180, 4);
  lines.forEach((line, i) => {
    ctx.fillText(line, w / 2, 415 + i * 70);
  });

  // Author & Colophon
  ctx.fillStyle = gold;
  ctx.font = `500 26px ${SERIF_STACK}`;
  ctx.fillText(author.slice(0, 22), w / 2, h - 175);

  ctx.fillStyle = 'rgba(229, 197, 133, 0.65)';
  ctx.font = `600 16px ${MONO_STACK}`;
  ctx.fillText(`COLLECTOR HARDCOVER · ${format.toUpperCase()}`, w / 2, h - 115);
}

/**
 * Archetype 5: Celestial Astrolabe Star Atlas (星象浑天星图志)
 */
function renderCelestialAtlas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  title: string,
  author: string,
  format: BookFormat,
  accent: string
) {
  const grad = ctx.createRadialGradient(w / 2, 340, 20, w / 2, 420, 680);
  grad.addColorStop(0, accent);
  grad.addColorStop(0.55, '#0B162C');
  grad.addColorStop(1, '#050913');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Brass astrolabe ecliptic rings
  const brass = '#F3D08A';
  ctx.save();
  ctx.translate(w / 2, 330);
  ctx.strokeStyle = 'rgba(243, 208, 138, 0.55)';
  ctx.lineWidth = 2;
  for (const r of [72, 135, 195, 240]) {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Tilted ecliptic ellipse
  ctx.rotate(-0.38);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
  ctx.beginPath();
  ctx.ellipse(0, 0, 220, 88, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Constellation stars
  const stars = [
    [-110, -60], [-45, -95], [30, -55], [95, -80], [130, 15], [-85, 70], [40, 85],
  ];
  ctx.strokeStyle = 'rgba(243, 208, 138, 0.45)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  stars.forEach(([sx, sy], idx) => {
    if (idx === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  });
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  stars.forEach(([sx, sy]) => {
    ctx.beginPath();
    ctx.arc(sx, sy, 4, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();

  // Outer astronomical frame
  ctx.strokeStyle = 'rgba(243, 208, 138, 0.4)';
  ctx.lineWidth = 2;
  ctx.strokeRect(38, 38, w - 76, h - 76);

  // Bottom dark gradient vignette for crisp title contrast
  const botGrad = ctx.createLinearGradient(0, 560, 0, h);
  botGrad.addColorStop(0, 'rgba(5, 9, 19, 0)');
  botGrad.addColorStop(0.35, 'rgba(5, 9, 19, 0.82)');
  botGrad.addColorStop(1, 'rgba(5, 9, 19, 0.96)');
  ctx.fillStyle = botGrad;
  ctx.fillRect(40, 560, w - 80, h - 600);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = brass;
  ctx.font = `600 17px ${MONO_STACK}`;
  ctx.fillText(`ATLAS COELESTIS // ${format.toUpperCase()}`, 72, 625);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 54px ${SERIF_STACK}`;
  const lines = wrapCoverText(ctx, title, w - 144, 3);
  lines.forEach((line, i) => {
    ctx.fillText(line, 72, 664 + i * 68);
  });

  ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.font = `500 25px ${SERIF_STACK}`;
  ctx.fillText(author.slice(0, 22), 72, h - 102);
}

export async function generateBlueprintCover(opts: {
  title: string;
  author: string;
  format: BookFormat;
  accentColor?: string;
  archetype?: CoverArchetype;
}): Promise<{ blob: Blob; accentColor: string }> {
  const hHash = hashString(`${opts.title}-${opts.author}-${opts.format}`);
  const accent = opts.accentColor ?? EXPO_PALETTE[hHash % EXPO_PALETTE.length];
  const archetype = opts.archetype ?? chooseArchetype(opts.title, opts.format, hHash);

  const w = 540;
  const h = 768;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  const logicalW = 720;
  const logicalH = 1024;
  ctx.scale(w / logicalW, h / logicalH);

  switch (archetype) {
    case 'classical-folio':
      renderClassicalFolio(ctx, logicalW, logicalH, opts.title, opts.author, opts.format, accent);
      break;
    case 'davinci-codex':
      renderDaVinciCodex(ctx, logicalW, logicalH, opts.title, opts.author, opts.format, accent);
      break;
    case 'swiss-grid':
      renderSwissGrid(
        ctx,
        logicalW,
        logicalH,
        opts.title,
        opts.author,
        opts.format,
        accent,
        hHash
      );
      break;
    case 'gilded-monograph':
      renderGildedMonograph(ctx, logicalW, logicalH, opts.title, opts.author, opts.format, accent);
      break;
    case 'celestial-atlas':
      renderCelestialAtlas(ctx, logicalW, logicalH, opts.title, opts.author, opts.format, accent);
      break;
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Failed to render book cover'))),
      'image/jpeg',
      0.9
    );
  });

  const resolvedAccent =
    archetype === 'davinci-codex' ? '#B86B35' : accent;

  return { blob, accentColor: resolvedAccent };
}

/**
 * Computes a tactile physical hardcover thickness ratio (0.46 .. 0.96) for regular books
 * so even concise handbooks or built-in sample codices render with substantial bound-book mass
 * rather than looking like flat cards, while preserving true scaling for massive tomes.
 */
export function getPhysicalThicknessRatio(book: {
  id: string;
  title: string;
  category?: 'book' | 'zotero';
  thicknessRatio: number;
  isSample?: boolean;
}): number {
  if (book.category === 'zotero') return 0.12;
  if (!book.isSample && book.thicknessRatio >= 0.48) {
    return Math.min(1, book.thicknessRatio);
  }
  const h = hashString(`${book.title}::${book.id}`);
  const variedBase = 0.48 + (h % 42) / 100; // 0.48 .. 0.89 deterministic per-volume bulk
  return Math.min(0.96, Math.max(book.thicknessRatio, variedBase));
}
