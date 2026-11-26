import React, { useState } from 'react';
import { BookOpen, ExternalLink } from 'lucide-react';
import { isZoteroPaper, RARITY_CONFIG } from '../parsers/zoteroParser';
import type { BookMeta } from '../types';

interface RunwayBookSlotProps {
  book: BookMeta;
  index: number;
  coverUrl?: string;
  isSelected: boolean;
  isScrollingRef: React.MutableRefObject<boolean>;
  anchorRef?: React.Ref<HTMLDivElement>;
  onSelect: () => void;
  onOpenReader: () => void;
  onOpenInZotero?: () => void;
}

/**
 * GPU-optimized 3D Book / Holographic Duel Card Slot on the tilted Expo Runway:
 * - Selected Zotero papers project an upward 3D Holographic HUD Panel magnifying the full
 *   paper title + `[★ 1区 TOP · Q1]` + `[IF]` badges in mid-air above the card, while
 *   docking `[阅读]` and `[Zotero]` cleanly at the bottom foot with zero overlap!
 */
export const RunwayBookSlot: React.FC<RunwayBookSlotProps> = React.memo(
  ({
    book,
    index,
    coverUrl,
    isSelected,
    isScrollingRef,
    anchorRef,
    onSelect,
    onOpenReader,
    onOpenInZotero,
  }) => {
    const [hovered, setHovered] = useState(false);
    const [tiltY, setTiltY] = useState(0);

    const isDuelCard = isZoteroPaper(book);
    const rarityCfg = isDuelCard
      ? RARITY_CONFIG[book.zotero?.rarity ?? 'emerald-spell']
      : null;

    const show3DVolume = isSelected || hovered;
    const thicknessPx = isDuelCard
      ? 6
      : Math.round(10 + Math.min(1, Math.max(0.15, book.thicknessRatio)) * 13);

    const liftZ = isSelected ? (isDuelCard ? 36 : 30) : hovered ? 10 : 2;
    const hingeX = isSelected ? -45 : hovered ? -19 : 0;
    const yawY = isSelected ? -6 + tiltY : hovered ? -3 : 0;

    const handleMouseEnter = () => {
      if (isScrollingRef.current) return;
      setHovered(true);
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
      if (isScrollingRef.current) return;
      if (!hovered) setHovered(true);
      if (!isSelected) return;
      const rect = e.currentTarget.getBoundingClientRect();
      if (rect.width <= 0) return;
      const normX = (e.clientX - rect.left) / rect.width - 0.5;
      setTiltY(normX * 14);
    };

    const handlePointerLeave = () => {
      if (hovered) setHovered(false);
      if (tiltY !== 0) setTiltY(0);
    };

    return (
      <div
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handlePointerLeave}
        onPointerMove={handlePointerMove}
        onClick={(e) => {
          e.stopPropagation();
          onSelect();
        }}
        onDoubleClick={(e) => {
          e.stopPropagation();
          onOpenReader();
        }}
        className="relative mx-auto h-[192px] w-[136px] cursor-pointer select-none"
        style={{
          transformStyle: 'preserve-3d',
        }}
      >
        {/* 1. Recessed Manuscript / Arcane Summon Slot Floor */}
        <div
          aria-hidden="true"
          className="absolute inset-0 rounded-lg border"
          style={{
            borderColor: isSelected
              ? `${rarityCfg?.foilHex ?? book.accentColor}DD`
              : hovered
                ? 'rgba(243, 227, 198, 0.48)'
                : isDuelCard
                  ? `${book.accentColor}55`
                  : 'rgba(243, 227, 198, 0.18)',
            background: isSelected
              ? `radial-gradient(circle at 50% 72%, ${book.accentColor}66 0%, rgba(16, 13, 12, 0.92) 78%)`
              : 'rgba(14, 13, 16, 0.68)',
          }}
        >
          <span className="pointer-events-none absolute -left-1.5 -top-1.5 h-3 w-3 border-l border-t border-amber-200/40" />
          <span className="pointer-events-none absolute -right-1.5 -top-1.5 h-3 w-3 border-r border-t border-amber-200/40" />
          <span className="pointer-events-none absolute -bottom-1.5 -left-1.5 h-3 w-3 border-b border-l border-amber-200/40" />
          <span className="pointer-events-none absolute -bottom-1.5 -right-1.5 h-3 w-3 border-b border-r border-amber-200/40" />

          {isSelected && (
            <div className="flex h-full flex-col justify-between p-2.5 font-mono text-[9px] text-amber-100/50">
              <div className="flex items-center justify-between">
                <span>
                  {isDuelCard ? 'DUEL' : 'FOL.'} {String(index + 1).padStart(2, '0')}
                </span>
                <span>
                  {isDuelCard ? `★${book.zotero?.starLevel ?? 4}` : book.format.toUpperCase()}
                </span>
              </div>
              <div className="my-auto flex items-center justify-center opacity-80">
                <div className="relative flex h-9 w-9 items-center justify-center rounded-full border border-dashed border-amber-200/45">
                  <div className="h-5 w-5 rotate-45 border border-amber-200/35" />
                </div>
              </div>
              <div className="truncate font-serif text-[9px] italic tracking-wide text-amber-100/50">
                {isDuelCard ? (book.zotero?.publicationTitle ?? 'Zotero') : 'elevatio · φ 1.618'}
              </div>
            </div>
          )}
        </div>

        {/* 2. Angled Cast Drop-Shadow & Extruded Pedestal */}
        {show3DVolume && (
          <>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-4 -top-6 bottom-2 left-3 rounded-xl"
              style={{
                opacity: isSelected ? 0.84 : 0.32,
                background:
                  'radial-gradient(ellipse at 45% 65%, rgba(0,0,0,0.82) 0%, rgba(0,0,0,0.42) 48%, transparent 76%)',
                transform: 'translateZ(1px) skewX(-22deg) scaleY(0.86)',
              }}
            />
            {isSelected && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-1 bottom-1 h-12 rounded border border-amber-100/55"
                style={{
                  background: `linear-gradient(180deg, ${book.accentColor}44 0%, rgba(255,255,255,0.06) 100%)`,
                  transform: 'translateZ(16px)',
                }}
              />
            )}
          </>
        )}

        {/* 3. Physical Hardcover / Holographic Duel Card Assembly */}
        <div
          ref={anchorRef}
          className="absolute inset-0 will-change-transform"
          style={{
            transformStyle: show3DVolume ? 'preserve-3d' : undefined,
            transformOrigin: '50% 94%',
            transform: show3DVolume
              ? `translateZ(${liftZ}px) rotateX(${hingeX}deg) rotateY(${yawY}deg)`
              : 'translateZ(2px)',
            transition:
              isSelected && tiltY !== 0
                ? 'transform 80ms ease-out'
                : 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          {/* Front Face (+Z) */}
          <div
            className={`absolute inset-0 overflow-hidden rounded-[6px] border bg-[#0D1320] ${
              isSelected
                ? 'border-amber-200/95'
                : hovered
                  ? 'border-white/60'
                  : isDuelCard
                    ? 'border-amber-200/35'
                    : 'border-white/22'
            }`}
            style={{
              transform: show3DVolume ? `translateZ(${thicknessPx / 2}px)` : undefined,
              backfaceVisibility: 'hidden',
              boxShadow:
                isDuelCard && isSelected
                  ? `0 0 22px ${rarityCfg?.foilHex ?? '#FDE68A'}66`
                  : undefined,
            }}
          >
            {coverUrl ? (
              <img
                src={coverUrl}
                alt={book.title}
                decoding="async"
                draggable={false}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full flex-col justify-between p-3">
                <span className="font-mono text-[10px] text-white/60">
                  {book.format.toUpperCase()}
                </span>
                <span className="line-clamp-3 text-xs font-bold">{book.title}</span>
              </div>
            )}

            {/* Holographic rainbow foil glaze overlay on active Zotero Duel Card */}
            {isDuelCard && show3DVolume && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 mix-blend-screen"
                style={{
                  opacity: isSelected ? 0.28 : 0.14,
                  background: `linear-gradient(${122 + tiltY * 3}deg, transparent 12%, rgba(253,224,71,0.48) 32%, rgba(56,189,248,0.45) 50%, rgba(244,114,182,0.38) 66%, transparent 86%)`,
                }}
              />
            )}

            {!isDuelCard && (
              <>
                <div className="pointer-events-none absolute inset-y-0 left-0 w-2 bg-gradient-to-r from-black/45 via-white/15 to-transparent" />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/92 via-black/58 to-transparent px-2.5 pb-2 pt-7">
                  <div className="font-editorial truncate text-[11.5px] font-bold leading-tight tracking-wide text-amber-50">
                    {book.title}
                  </div>
                  <div className="mt-0.5 flex items-center justify-between font-mono text-[9px] text-white/70">
                    <span className="truncate pr-1">{book.author}</span>
                    <span>{Math.round(book.progress.percentage)}%</span>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Side Spine & Metallic / Paper Edges */}
          {show3DVolume && (
            <>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 rounded-l-[2px] border-y border-l border-white/30"
                style={{
                  width: `${thicknessPx}px`,
                  background: isDuelCard
                    ? `linear-gradient(180deg, ${rarityCfg?.foilHex ?? '#FDE68A'} 0%, ${book.accentColor} 100%)`
                    : `linear-gradient(180deg, ${book.accentColor} 0%, #0A0F1C 100%)`,
                  transformOrigin: 'left center',
                  transform: `translateZ(${thicknessPx / 2}px) rotateY(-90deg)`,
                }}
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-[2px] right-0"
                style={{
                  width: `${thicknessPx}px`,
                  background: isDuelCard
                    ? `linear-gradient(180deg, ${rarityCfg?.foilHex ?? '#FDE68A'} 0%, ${book.accentColor} 100%)`
                    : 'repeating-linear-gradient(90deg, #EFE9DC 0px, #EFE9DC 2px, #D6CEBE 2px, #D6CEBE 3px)',
                  transformOrigin: 'right center',
                  transform: `translateZ(${thicknessPx / 2}px) rotateY(90deg)`,
                }}
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-[2px] top-0"
                style={{
                  height: `${thicknessPx}px`,
                  background: isDuelCard
                    ? rarityCfg?.foilHex ?? '#FDE68A'
                    : 'repeating-linear-gradient(0deg, #F3EEE2 0px, #F3EEE2 2px, #D8D0C0 2px, #D8D0C0 3px)',
                  transformOrigin: 'center top',
                  transform: `translateZ(${thicknessPx / 2}px) rotateX(90deg)`,
                }}
              />
            </>
          )}

          {/* 4. Floating 3D Hologram Projection & Action Dock when Standing Upright */}
          {isSelected && isDuelCard && book.zotero ? (
            <>
              {/* UPWARD 3D HOLOGRAPHIC TITLE & QUARTILE PROJECTION (Magnified & Crystal-Clear!) */}
              <div
                className="pointer-events-none absolute bottom-[101%] left-1/2 flex w-[258px] -translate-x-1/2 flex-col items-center"
                style={{
                  transform: `translateZ(${thicknessPx + 36}px)`,
                }}
              >
                {/* Floating 3D Hologram Glass Card */}
                <div
                  className="relative w-full overflow-hidden rounded-xl border-2 px-3 py-2 shadow-2xl"
                  style={{
                    borderColor: rarityCfg?.foilHex ?? '#FDE68A',
                    background:
                      'linear-gradient(180deg, rgba(6, 12, 26, 0.96) 0%, rgba(12, 20, 38, 0.94) 100%)',
                    boxShadow: `0 10px 28px rgba(0,0,0,0.88), 0 0 22px rgba(56,189,248,0.32), inset 0 0 14px ${rarityCfg?.foilHex ?? '#FDE68A'}28`,
                  }}
                >
                  {/* Subtle hologram scanlines */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 opacity-20"
                    style={{
                      background:
                        'repeating-linear-gradient(0deg, rgba(125,211,252,0.22) 0px, rgba(125,211,252,0.22) 1px, transparent 1px, transparent 4px)',
                    }}
                  />

                  {/* Top Row inside Hologram: Quartile + Journal + IF (Never covered!) */}
                  <div className="relative flex items-center justify-between gap-1.5 border-b border-white/15 pb-1 font-mono text-[10.5px] font-extrabold">
                    <span className="truncate text-amber-300">
                      ★ {book.zotero.quartile || 'PAPER'}
                    </span>
                    <span className="shrink-0 rounded bg-sky-500/25 px-1.5 py-0.2 text-sky-200">
                      {typeof book.zotero.impactFactor === 'number'
                        ? `IF ${book.zotero.impactFactor.toFixed(1)}`
                        : book.zotero.publicationTitle || `★${book.zotero.starLevel}`}
                    </span>
                  </div>

                  {/* Magnified 2~3 Line 3D Holographic Paper Title */}
                  <div
                    className="relative mt-1.5 line-clamp-2 text-left text-[13px] font-bold leading-snug tracking-wide text-white"
                    style={{
                      textShadow: '0 1px 10px rgba(56, 189, 248, 0.55)',
                    }}
                  >
                    {book.title}
                  </div>
                </div>

                {/* Holographic Light-Beam Emitter Cone rising from Card Top Rim */}
                <div
                  aria-hidden="true"
                  className="h-3.5 w-28"
                  style={{
                    clipPath: 'polygon(0% 0%, 100% 0%, 72% 100%, 28% 100%)',
                    background: `linear-gradient(180deg, rgba(56,189,248,0.52) 0%, ${rarityCfg?.foilHex ?? '#FDE68A'}40 60%, transparent 100%)`,
                  }}
                />
              </div>

              {/* BOTTOM-FRONT 3D ACTION DOCK (`[阅读]` + `[Zotero]` — Zero overlap with top tags!) */}
              <div
                className="absolute -bottom-3.5 left-1/2 flex -translate-x-1/2 items-center gap-1.5"
                style={{
                  transform: `translateZ(${thicknessPx + 28}px)`,
                }}
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenReader();
                  }}
                  className="flex items-center gap-1 whitespace-nowrap rounded-full bg-amber-300 px-2.5 py-1 text-[10.5px] font-extrabold text-slate-950 shadow-lg transition hover:scale-105 hover:bg-amber-200"
                >
                  <BookOpen className="h-3 w-3 stroke-[2.5]" />
                  <span>阅读</span>
                </button>
                {onOpenInZotero && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenInZotero();
                    }}
                    title="在桌面 Zotero 中打开并定位页码"
                    className="flex items-center gap-1 whitespace-nowrap rounded-full border border-amber-300/75 bg-slate-950/95 px-2.5 py-1 text-[10.5px] font-bold text-amber-200 shadow-lg transition hover:scale-105 hover:bg-slate-900"
                  >
                    <ExternalLink className="h-3 w-3" />
                    <span>Zotero</span>
                  </button>
                )}
              </div>
            </>
          ) : (
            isSelected && (
              <>
                <div
                  className="pointer-events-none absolute left-0 -top-8 flex items-center gap-1 whitespace-nowrap rounded-full border border-white/35 px-2 py-0.5 font-mono text-[9px] font-semibold text-white shadow-md"
                  style={{
                    backgroundColor: book.accentColor,
                    transform: `translateZ(${thicknessPx + 14}px)`,
                  }}
                >
                  <span>{book.format.toUpperCase()}</span>
                  <span>·</span>
                  <span>{Math.round(book.progress.percentage)}%</span>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenReader();
                  }}
                  className="absolute right-0 -top-8 flex items-center gap-1 whitespace-nowrap rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-slate-950 shadow-md transition hover:scale-105 hover:bg-sky-100 active:scale-95"
                  style={{
                    transform: `translateZ(${thicknessPx + 22}px)`,
                  }}
                >
                  <BookOpen className="h-2.5 w-2.5 stroke-[2.5]" />
                  <span>翻开</span>
                </button>
              </>
            )
          )}
        </div>
      </div>
    );
  }
);
