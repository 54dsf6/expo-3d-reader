import React, { useMemo } from 'react';
import type { ShelfMode, WorkspaceGrade } from '../types';

export type SpaceBackdropTheme = 'davinci' | 'cobalt' | 'aurora' | 'amber';

interface PolarBlueprintBgProps {
  mode: ShelfMode;
  scrollOffset: number;
  accentColor?: string;
  backdropTheme?: SpaceBackdropTheme;
  grade?: WorkspaceGrade;
}

const LIGHT_VELLUM_PALETTE = {
  baseTop: '#F7F1E5',
  baseMid: '#EFE6D6',
  baseBottom: '#E6DAC4',
  horizonGlow: '#D8A46F',
  secondaryGlow: '#C48B56',
  inkPrimary: '#4A3525',
  chalkSanguine: '#B85238',
  ringStroke: 'rgba(74, 53, 37, 0.16)',
};

const THEME_PALETTES: Record<
  SpaceBackdropTheme,
  {
    baseTop: string;
    baseMid: string;
    baseBottom: string;
    horizonGlow: string;
    secondaryGlow: string;
    inkPrimary: string;
    chalkSanguine: string;
    ringStroke: string;
  }
> = {
  davinci: {
    baseTop: '#35261A',
    baseMid: '#251A11',
    baseBottom: '#160F0A',
    horizonGlow: '#D8A46F',
    secondaryGlow: '#9E643C',
    inkPrimary: '#F4E4C8',
    chalkSanguine: '#E27D60',
    ringStroke: 'rgba(244, 228, 200, 0.22)',
  },
  cobalt: {
    baseTop: '#0E2248',
    baseMid: '#0A1731',
    baseBottom: '#060E1E',
    horizonGlow: '#38BDF8',
    secondaryGlow: '#2563EB',
    inkPrimary: '#E0F2FE',
    chalkSanguine: '#38BDF8',
    ringStroke: 'rgba(186, 230, 253, 0.20)',
  },
  aurora: {
    baseTop: '#0C2D35',
    baseMid: '#081D26',
    baseBottom: '#051118',
    horizonGlow: '#2DD4BF',
    secondaryGlow: '#0284C7',
    inkPrimary: '#CCFBF1',
    chalkSanguine: '#2DD4BF',
    ringStroke: 'rgba(153, 246, 228, 0.20)',
  },
  amber: {
    baseTop: '#2D1E12',
    baseMid: '#1D140D',
    baseBottom: '#110B07',
    horizonGlow: '#F59E0B',
    secondaryGlow: '#EA580C',
    inkPrimary: '#FEF3C7',
    chalkSanguine: '#F59E0B',
    ringStroke: 'rgba(253, 230, 138, 0.19)',
  },
};

const ROMAN_TICKS = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];

/**
 * Generates a lightweight 128x128 parchment / rag-paper grain tile once on mount.
 * Zero live SVG feTurbulence filter overhead -> 60fps GPU compositing.
 */
function createPaperGrainDataUrl(): string {
  if (typeof document === 'undefined') return '';
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const img = ctx.createImageData(size, size);
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < img.data.length; i += 4) {
    const v = rand() > 0.5 ? 245 : 30;
    img.data[i] = v;
    img.data[i + 1] = Math.round(v * 0.92);
    img.data[i + 2] = Math.round(v * 0.78);
    img.data[i + 3] = Math.round(rand() * 16);
  }
  ctx.putImageData(img, 0, 0);

  // Add a few subtle laid-paper fiber hairlines
  ctx.strokeStyle = 'rgba(245, 228, 198, 0.045)';
  ctx.lineWidth = 1;
  for (let y = 8; y < size; y += 16) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
  }

  return canvas.toDataURL('image/png');
}



export const PolarBlueprintBg: React.FC<PolarBlueprintBgProps> = React.memo(({
  mode,
  scrollOffset,
  accentColor = '#C88A4B',
  backdropTheme = 'davinci',
  grade = 'dark',
}) => {
  const is3D = mode === '3d';
  const isLight = grade === 'light';
  const palette = isLight ? LIGHT_VELLUM_PALETTE : THEME_PALETTES[backdropTheme];
  const isDaVinci = isLight || backdropTheme === 'davinci';
  const grainUrl = useMemo(() => createPaperGrainDataUrl(), []);

  const ringRadii = [150, 245, 355, 475, 605, 750];
  const distanceTicks = ['1000', '1500', '2000', '2500', '3000', '3500'];
  const shiftY = ((scrollOffset % 140) + 140) % 140;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 overflow-hidden select-none transition-opacity duration-700"
      style={{ opacity: is3D ? 1 : 0.78 }}
    >
      {/* 1. Rich Toned Parchment / Deep Blueprint Multi-Stop Illumination */}
      <div
        className="absolute inset-0 transition-all duration-700"
        style={{
          background: `
            radial-gradient(ellipse 72% 48% at 47% 23%, ${palette.horizonGlow}45 0%, ${palette.secondaryGlow}24 46%, transparent 78%),
            radial-gradient(circle at 80% 45%, ${accentColor}3A 0%, ${palette.secondaryGlow}1A 34%, transparent 62%),
            radial-gradient(circle at 18% 68%, ${palette.horizonGlow}22 0%, transparent 52%),
            linear-gradient(180deg, ${palette.baseTop} 0%, ${palette.baseMid} 54%, ${palette.baseBottom} 100%)
          `,
        }}
      />

      {/* 2. Static Baked Rag-Paper / Parchment Grain Tile (0% live filter cost!) */}
      {grainUrl && (
        <div
          className="absolute inset-0"
          style={{
            backgroundImage: `url(${grainUrl})`,
            backgroundRepeat: 'repeat',
            opacity: isDaVinci ? 0.95 : 0.5,
          }}
        />
      )}

      {/* 3. Master Da Vinci Codex & Spatial Geometry SVG (Pure Vector + Double-Stroke Draftsmanship) */}
      <svg
        className="absolute inset-0 h-full w-full"
        viewBox="0 0 1600 1000"
        preserveAspectRatio="xMidYMid slice"
      >
        <defs>
          {/* 38-degree Renaissance Pen Hatching Pattern (/// shading like Leonardo's notebooks) */}
          <pattern
            id="quillHatch"
            width="6"
            height="6"
            patternTransform="rotate(38)"
            patternUnits="userSpaceOnUse"
          >
            <line
              x1="0"
              y1="0"
              x2="0"
              y2="6"
              stroke={palette.inkPrimary}
              strokeOpacity="0.30"
              strokeWidth="0.9"
            />
          </pattern>

          <pattern id="codexGrid" width="52" height="52" patternUnits="userSpaceOnUse">
            <path
              d="M 52 0 L 0 0 0 52"
              fill="none"
              stroke={palette.inkPrimary}
              strokeOpacity="0.055"
              strokeWidth="0.9"
            />
          </pattern>

          <radialGradient id="vitruvianGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={palette.horizonGlow} stopOpacity="0.46" />
            <stop offset="55%" stopColor={palette.chalkSanguine} stopOpacity="0.14" />
            <stop offset="100%" stopColor={palette.horizonGlow} stopOpacity="0" />
          </radialGradient>
        </defs>

        <rect width="1600" height="1000" fill="url(#codexGrid)" />

        {/* Outer Manuscript Folio Double Border */}
        <g stroke={palette.inkPrimary} strokeOpacity="0.18" fill="none">
          <rect x="20" y="74" width="1560" height="908" strokeWidth="0.9" />
          <rect x="26" y="80" width="1548" height="896" strokeWidth="0.5" strokeDasharray="9 4" />
        </g>

        {/* ================= 1. HORIZON VITRUVIAN CANON & GOLDEN SPIRAL ================= */}
        <g transform={`translate(705, ${215 + (is3D ? shiftY * 0.06 : 0)})`}>
          <ellipse cx="0" cy="0" rx="350" ry="145" fill="url(#vitruvianGlow)" />

          {/* Over-extended Horizon & Meridian Construction Axes */}
          <line
            x1="-440"
            y1="0"
            x2="460"
            y2="0"
            stroke={palette.chalkSanguine}
            strokeOpacity="0.44"
            strokeWidth="1.1"
          />
          <line
            x1="0"
            y1="-125"
            x2="0"
            y2="740"
            stroke={palette.chalkSanguine}
            strokeOpacity="0.24"
            strokeWidth="0.9"
            strokeDasharray="6 5"
          />

          {/* Vitruvian Geometric Study: Double-stroked hand-drawn Circle & Inscribed Square */}
          <g opacity={is3D ? 0.86 : 0.42}>
            <circle
              cx="0"
              cy="0"
              r="150"
              fill="none"
              stroke={palette.inkPrimary}
              strokeOpacity="0.48"
              strokeWidth="1.3"
            />
            {/* Secondary slightly offset hand-sketch construction pass */}
            <circle
              cx="1.5"
              cy="-1"
              r="151"
              fill="none"
              stroke={palette.inkPrimary}
              strokeOpacity="0.20"
              strokeWidth="0.8"
              strokeDasharray="28 8 12 6"
            />
            <rect
              x="-124"
              y="-98"
              width="248"
              height="248"
              fill="none"
              stroke={palette.chalkSanguine}
              strokeOpacity="0.48"
              strokeWidth="1.15"
            />
            {/* Straightedge overshoot ticks at corners */}
            <line x1="-142" y1="-98" x2="142" y2="-98" stroke={palette.inkPrimary} strokeOpacity="0.32" />
            <line x1="-124" y1="-116" x2="-124" y2="168" stroke={palette.inkPrimary} strokeOpacity="0.32" />
            <line x1="124" y1="-116" x2="124" y2="168" stroke={palette.inkPrimary} strokeOpacity="0.32" />
            <line
              x1="-124"
              y1="150"
              x2="124"
              y2="-98"
              stroke={palette.inkPrimary}
              strokeOpacity="0.22"
              strokeDasharray="3 4"
            />
            <line
              x1="124"
              y1="150"
              x2="-124"
              y2="-98"
              stroke={palette.inkPrimary}
              strokeOpacity="0.22"
              strokeDasharray="3 4"
            />
          </g>

          {/* Polar Concentric Rings & Distance Callouts */}
          {ringRadii.map((r, idx) => (
            <g key={r}>
              <circle
                cx="0"
                cy="0"
                r={r}
                fill="none"
                stroke={palette.ringStroke}
                strokeWidth={idx % 2 === 0 ? '1.15' : '0.8'}
                strokeDasharray={idx === 2 || idx === 4 ? '9 5 2 5' : undefined}
              />
              {idx < 4 && (
                <text
                  x={-r + 10}
                  y={-6}
                  fill={palette.inkPrimary}
                  fillOpacity="0.48"
                  fontSize="10.5"
                  fontFamily="Georgia, 'Times New Roman', serif"
                  fontStyle="italic"
                >
                  {distanceTicks[idx]}
                </text>
              )}
            </g>
          ))}

          {/* Fibonacci Golden Ratio Spiral (Sectio Aurea φ = 1.618) positioned cleanly below top bar */}
          <g transform="translate(185, -104)" opacity={is3D ? 0.85 : 0.42}>
            <rect
              x="0"
              y="0"
              width="194"
              height="120"
              fill="url(#quillHatch)"
              fillOpacity="0.35"
              stroke={palette.inkPrimary}
              strokeOpacity="0.46"
              strokeWidth="1.1"
            />
            {/* Overshoot construction lines */}
            <line x1="-10" y1="0" x2="204" y2="0" stroke={palette.inkPrimary} strokeOpacity="0.28" />
            <line x1="120" y1="-8" x2="120" y2="128" stroke={palette.inkPrimary} strokeOpacity="0.36" />
            <line x1="120" y1="74" x2="194" y2="74" stroke={palette.inkPrimary} strokeOpacity="0.36" />
            <line x1="148" y1="74" x2="148" y2="120" stroke={palette.inkPrimary} strokeOpacity="0.36" />
            {/* True Golden Spiral Arcs + faint secondary chalk echo */}
            <path
              d="M 0 120 A 120 120 0 0 1 120 0 A 74 74 0 0 1 194 74 A 46 46 0 0 1 148 120 A 28 28 0 0 1 120 92 A 18 18 0 0 1 138 74"
              fill="none"
              stroke={palette.chalkSanguine}
              strokeOpacity="0.85"
              strokeWidth="1.7"
            />
            <path
              d="M 1.5 121 A 120 120 0 0 1 121.5 1 A 74 74 0 0 1 195.5 75"
              fill="none"
              stroke={palette.inkPrimary}
              strokeOpacity="0.35"
              strokeWidth="0.8"
            />
            <text
              x="4"
              y="-9"
              fill={palette.inkPrimary}
              fillOpacity="0.68"
              fontSize="11.5"
              fontFamily="Georgia, 'Times New Roman', serif"
              fontStyle="italic"
            >
              Sectio Aurea · φ = 1.61803
            </text>
          </g>

          {/* Mirror-Script Da Vinci Notebook Marginalia & Compass Divider inside Center-Left Margin */}
          <g transform="translate(-418, -104)" opacity={is3D ? 0.78 : 0.35}>
            <text
              x="0"
              y="0"
              fill={palette.inkPrimary}
              fillOpacity="0.68"
              fontSize="12"
              fontFamily="Georgia, 'Times New Roman', serif"
              fontStyle="italic"
            >
              Codex Atlanticus · Fol. 108r
            </text>
            {/* Authentic right-to-left mirrored Leonardo script line */}
            <g transform="translate(215, 19) scale(-1, 1)">
              <text
                x="0"
                y="0"
                fill={palette.inkPrimary}
                fillOpacity="0.48"
                fontSize="11"
                fontFamily="Georgia, 'Times New Roman', serif"
                fontStyle="italic"
              >
                saper vedere · proporzione del libro
              </text>
            </g>
            {/* Hand-sketched Compass Divider */}
            <g transform="translate(14, 34)">
              <line x1="26" y1="0" x2="4" y2="56" stroke={palette.inkPrimary} strokeOpacity="0.62" strokeWidth="1.3" />
              <line x1="26" y1="0" x2="48" y2="56" stroke={palette.inkPrimary} strokeOpacity="0.62" strokeWidth="1.3" />
              <circle cx="26" cy="0" r="3.8" fill="none" stroke={palette.chalkSanguine} strokeOpacity="0.85" strokeWidth="1.3" />
              <path
                d="M -6 50 A 38 38 0 0 0 58 50"
                fill="none"
                stroke={palette.chalkSanguine}
                strokeOpacity="0.62"
                strokeDasharray="3 3"
              />
            </g>
          </g>
        </g>

        {/* ================= 2. RIGHT STAGE: RENAISSANCE ASTROLABE HALO BEHIND 3D BOOK ================= */}
        <g transform="translate(1390, 345)" opacity={is3D ? 0.9 : 0.6}>
          <circle
            cx="0"
            cy="0"
            r="174"
            fill="none"
            stroke={palette.inkPrimary}
            strokeOpacity="0.38"
            strokeWidth="1.25"
          />
          <circle
            cx="0"
            cy="0"
            r="156"
            fill="none"
            stroke={palette.chalkSanguine}
            strokeOpacity="0.4"
            strokeWidth="1"
          />
          <circle
            cx="0"
            cy="0"
            r="124"
            fill="none"
            stroke={palette.inkPrimary}
            strokeOpacity="0.24"
            strokeDasharray="6 5"
          />

          {ROMAN_TICKS.map((numeral, i) => {
            const angle = (i * 30 - 90) * (Math.PI / 180);
            const tx = Math.cos(angle) * 165;
            const ty = Math.sin(angle) * 165;
            const lx1 = Math.cos(angle) * 149;
            const ly1 = Math.sin(angle) * 149;
            const lx2 = Math.cos(angle) * 180;
            const ly2 = Math.sin(angle) * 180;
            return (
              <g key={numeral}>
                <line
                  x1={lx1}
                  y1={ly1}
                  x2={lx2}
                  y2={ly2}
                  stroke={palette.inkPrimary}
                  strokeOpacity="0.34"
                  strokeWidth="0.9"
                />
                <text
                  x={tx}
                  y={ty + 3}
                  textAnchor="middle"
                  fill={palette.inkPrimary}
                  fillOpacity="0.54"
                  fontSize="9"
                  fontFamily="Georgia, 'Times New Roman', serif"
                >
                  {numeral}
                </text>
              </g>
            );
          })}

          {/* Diagonal Alidade Sight-Rule Line */}
          <line
            x1="-194"
            y1="80"
            x2="194"
            y2="-80"
            stroke={palette.chalkSanguine}
            strokeOpacity="0.38"
            strokeWidth="1.1"
          />
          <line x1="-202" y1="0" x2="202" y2="0" stroke={palette.inkPrimary} strokeOpacity="0.18" />
          <line x1="0" y1="-202" x2="0" y2="202" stroke={palette.inkPrimary} strokeOpacity="0.18" />

          {/* Astrolabe Suspension Ring */}
          <circle
            cx="0"
            cy="-188"
            r="11"
            fill="none"
            stroke={palette.inkPrimary}
            strokeOpacity="0.5"
            strokeWidth="1.25"
          />
          <text
            x="0"
            y="204"
            textAnchor="middle"
            fill={palette.inkPrimary}
            fillOpacity="0.56"
            fontSize="11"
            fontFamily="Georgia, 'Times New Roman', serif"
            fontStyle="italic"
          >
            Astrolabium · Volumen Speculum
          </text>
        </g>
      </svg>
    </div>
  );
});
