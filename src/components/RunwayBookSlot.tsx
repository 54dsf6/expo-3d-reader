import React, { useState } from 'react';
import { BookOpen, ExternalLink } from 'lucide-react';
import { isZoteroPaper, RARITY_CONFIG } from '../parsers/zoteroParser';
import type { BookMeta } from '../types';
import { getPhysicalThicknessRatio } from '../utils/coverGenerator';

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
 * Physical 3D Hardcover Tome & Zotero Holographic Card Slot:
 * - Regular books render with authentic 6-part hardcover bookbinding anatomy:
 *   1) Rigid front cover board (+Z) with pressed French-joint spine crease ("书槽压痕")
 *   2) Rigid back cover board (-Z) with cream endpaper inner lining ("精装后封硬壳与环衬飘口")
 *   3) Thick recessed cream rag-paper fore-edge block ("书口千层纸页", inset 3px for overhang lip)
 *   4) Top cut paper block + crimson-gold woven headband ("书顶切口与堵头布")
 *   5) Bound cloth spine with raised gold-foil hubs ("烫金竹节书脊")
 *   6) Swallowtail crimson silk bookmark ribbon peeking from the bottom page block
 * - Selected books stand at a tactile 3/4 bookshop display angle (-26° yaw) so the thick
 *   cream page block and overhanging front/back boards read unmistakably as a real book!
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

    // Regular books ALWAYS render real 3D tome thickness (even at rest on the table!),
    // while Zotero items remain sleek 6px holographic duel cards.
    const physRatio = getPhysicalThicknessRatio(book);
    const fullBookDepth = Math.round(18 + physRatio * 18); // 26px .. 36px chunky hardcover tome
    const restingBookDepth = Math.round(11 + physRatio * 8); // 15px .. 19px lying on the runway table
    const thicknessPx = isDuelCard
      ? 6
      : isSelected || hovered
        ? fullBookDepth
        : restingBookDepth;

    const paperDepth = Math.max(4, thicknessPx - 4);
    const show3DVolume = !isDuelCard || isSelected || hovered;

    // Classic 3/4 bookshop display angle (-26° yaw) for selected books so the recessed
    // cream paper block & front/back hardcover boards are prominently visible!
    const liftZ = isSelected
      ? isDuelCard
        ? 36
        : 34
      : hovered
        ? 14
        : isDuelCard
          ? 2
          : Math.round(restingBookDepth / 2) + 2;

    const hingeX = isSelected ? (isDuelCard ? -45 : -38) : hovered ? -20 : 0;
    const yawY = isSelected
      ? (isDuelCard ? -6 : -26) + tiltY
      : hovered
        ? isDuelCard
          ? -3
          : -14
        : 0;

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
      // Wide inspection range on books: cursor left swings spine into view, right opens fore-edge!
      setTiltY(normX * (isDuelCard ? 12 : 34));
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
        className="relative mx-auto h-[148px] w-[104px] cursor-pointer select-none lg:h-[192px] lg:w-[136px]"
        style={{
          transformStyle: 'preserve-3d',
        }}
      >
        {/* 1. Warm Recessed Curatorial Tray */}
        <div
          aria-hidden="true"
          className="absolute inset-0 rounded-[7px] border transition-colors duration-150"
          style={{
            borderColor: isSelected
              ? `${rarityCfg?.foilHex ?? book.accentColor}CC`
              : hovered
                ? 'var(--line-strong)'
                : isDuelCard
                  ? `${book.accentColor}66`
                  : 'var(--runway-slot-border)',
            background: isSelected
              ? `radial-gradient(circle at 50% 72%, ${book.accentColor}52 0%, var(--runway-slot) 80%)`
              : 'var(--runway-slot)',
          }}
        >
          {(isSelected || hovered) && (
            <>
              <span
                style={{ borderColor: 'var(--accent)' }}
                className="pointer-events-none absolute -left-1 -top-1 h-2.5 w-2.5 border-l border-t opacity-60"
              />
              <span
                style={{ borderColor: 'var(--accent)' }}
                className="pointer-events-none absolute -right-1 -top-1 h-2.5 w-2.5 border-r border-t opacity-60"
              />
              <span
                style={{ borderColor: 'var(--accent)' }}
                className="pointer-events-none absolute -bottom-1 -left-1 h-2.5 w-2.5 border-b border-l opacity-60"
              />
              <span
                style={{ borderColor: 'var(--accent)' }}
                className="pointer-events-none absolute -bottom-1 -right-1 h-2.5 w-2.5 border-b border-r opacity-60"
              />
            </>
          )}

          {isSelected && (
            <div
              style={{ color: 'var(--muted)' }}
              className="font-mono-tabular flex h-full items-start justify-between p-2 text-[9px]"
            >
              <span>No. {String(index + 1).padStart(2, '0')}</span>
              <span>
                {isDuelCard ? `★${book.zotero?.starLevel ?? 4}` : book.format.toUpperCase()}
              </span>
            </div>
          )}
        </div>

        {/* 2. Deep Grounded Book Contact Shadow */}
        {(isSelected || hovered || !isDuelCard) && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-4 -top-4 bottom-1 left-2 rounded-xl"
            style={{
              opacity: isSelected ? 0.84 : hovered ? 0.46 : 0.34,
              background:
                'radial-gradient(ellipse at 48% 66%, rgba(0,0,0,0.86) 0%, rgba(0,0,0,0.42) 50%, transparent 78%)',
              transform: isSelected
                ? 'translateZ(1px) skewX(-22deg) scaleY(0.88)'
                : 'translateZ(1px) translate(3px, 4px)',
            }}
          />
        )}

        {/* 3. Multi-Part 3D Hardcover Tome / Holographic Duel Card Assembly */}
        <div
          ref={anchorRef}
          className="absolute inset-0 will-change-transform"
          style={{
            transformStyle: 'preserve-3d',
            transformOrigin: '50% 92%',
            transform: `translateZ(${liftZ}px) rotateX(${hingeX}deg) rotateY(${yawY}deg)`,
            transition:
              isSelected && tiltY !== 0
                ? 'transform 80ms ease-out'
                : 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          {/* A. Rigid Back Hardcover Board (-Z) + Cream Endpaper Overhang Lip ("后封硬壳与环衬飘口") */}
          {!isDuelCard && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-r-[5px] rounded-l-[2px]"
              style={{
                transform: `translateZ(${-thicknessPx / 2}px)`,
                background: `linear-gradient(135deg, ${book.accentColor} 0%, #16110d 85%)`,
                border: '1.5px solid rgba(244, 228, 200, 0.32)',
                boxShadow: 'inset 0 0 0 2.5px #EAE0CE',
              }}
            />
          )}

          {/* B. Bound Cloth Spine (-X, spans exact -D/2 .. +D/2 with gold raised ribs!) */}
          {show3DVolume && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 overflow-hidden rounded-l-[2px]"
              style={{
                width: `${thicknessPx}px`,
                background: isDuelCard
                  ? `linear-gradient(180deg, ${rarityCfg?.foilHex ?? '#EAB869'} 0%, ${book.accentColor} 100%)`
                  : `linear-gradient(90deg, rgba(0,0,0,0.45) 0%, rgba(255,255,255,0.14) 38%, rgba(0,0,0,0.32) 100%), linear-gradient(180deg, ${book.accentColor} 0%, #19130e 100%)`,
                borderTop: '1px solid rgba(255,245,228,0.3)',
                borderBottom: '1px solid rgba(0,0,0,0.5)',
                transformOrigin: 'left center',
                transform: `translateZ(${-thicknessPx / 2}px) rotateY(-90deg)`,
              }}
            >
              {/* Raised Gold-Foiled Spine Bands ("书脊烫金竹节") */}
              {!isDuelCard && (
                <div className="flex h-full w-full flex-col justify-between py-3 opacity-75">
                  <div className="h-[2px] w-full bg-[#EAB869]" />
                  <div className="h-[1.5px] w-full bg-[#EAB869]/75" />
                  <div className="h-[1.5px] w-full bg-[#EAB869]/75" />
                  <div className="h-[1.5px] w-full bg-[#EAB869]/75" />
                  <div className="h-[2px] w-full bg-[#EAB869]" />
                </div>
              )}
            </div>
          )}

          {/* C. Recessed Fore-Edge Cream Paper Block (+X, inset 3px inside front & back boards!) */}
          {show3DVolume && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute"
              style={{
                top: isDuelCard ? '1px' : '3px',
                bottom: isDuelCard ? '1px' : '3px',
                right: isDuelCard ? '0px' : '3px',
                width: `${isDuelCard ? thicknessPx : paperDepth}px`,
                background: isDuelCard
                  ? `linear-gradient(180deg, ${rarityCfg?.foilHex ?? '#EAB869'} 0%, ${book.accentColor} 100%)`
                  : `
                    linear-gradient(90deg, rgba(62,42,24,0.28) 0%, rgba(255,252,245,0.22) 24%, rgba(255,252,245,0.15) 76%, rgba(62,42,24,0.32) 100%),
                    repeating-linear-gradient(90deg, #F4EDE0 0px, #F4EDE0 1.6px, #DDD2BE 1.6px, #DDD2BE 2.8px)
                  `,
                boxShadow: isDuelCard
                  ? undefined
                  : 'inset 0 4px 6px rgba(60,40,20,0.22), inset 0 -4px 6px rgba(60,40,20,0.28)',
                transformOrigin: 'right center',
                transform: `translateZ(${-(isDuelCard ? thicknessPx : paperDepth) / 2}px) rotateY(90deg)`,
              }}
            />
          )}

          {/* D. Recessed Top Cut Paper Block + Woven Headband (-Y, inset 2.5px inside boards!) */}
          {show3DVolume && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute overflow-hidden"
              style={{
                top: isDuelCard ? '0px' : '2.5px',
                left: isDuelCard ? '1px' : '1.5px',
                right: isDuelCard ? '1px' : '3px',
                height: `${isDuelCard ? thicknessPx : paperDepth}px`,
                background: isDuelCard
                  ? rarityCfg?.foilHex ?? '#EAB869'
                  : 'repeating-linear-gradient(0deg, #F6F0E4 0px, #F6F0E4 1.6px, #DFD4C0 1.6px, #DFD4C0 2.8px)',
                boxShadow: isDuelCard ? undefined : 'inset 0 0 5px rgba(58,38,20,0.22)',
                transformOrigin: 'center top',
                transform: `translateZ(${-(isDuelCard ? thicknessPx : paperDepth) / 2}px) rotateX(90deg)`,
              }}
            >
              {/* Crimson & Gold Bookbinder's Headband ("精装堵头布") */}
              {!isDuelCard && (
                <div
                  className="h-full w-[5px]"
                  style={{
                    background:
                      'repeating-linear-gradient(180deg, #9F2B2B 0px, #9F2B2B 2px, #EAB869 2px, #EAB869 4px)',
                  }}
                />
              )}
            </div>
          )}

          {/* E. Crimson Silk Bookmark Ribbon peeking from bottom of selected tome */}
          {!isDuelCard && isSelected && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-2.5 left-[56%] h-3.5 w-[6px]"
              style={{
                background: 'linear-gradient(180deg, #7F1D1D 0%, #B91C1C 100%)',
                clipPath: 'polygon(0% 0%, 100% 0%, 100% 100%, 50% 74%, 0% 100%)',
                transform: 'translateZ(1px) rotateZ(-6deg)',
              }}
            />
          )}

          {/* F. Rigid Front Hardcover Board (+Z) */}
          <div
            className={`absolute inset-0 overflow-hidden bg-[#120e0b] ${
              isDuelCard ? 'rounded-[6px] border' : 'rounded-r-[5px] rounded-l-[2px] border'
            }`}
            style={{
              borderColor: isSelected
                ? rarityCfg?.foilHex ?? '#F2E7D5'
                : hovered
                  ? 'rgba(245, 237, 224, 0.68)'
                  : isDuelCard
                    ? 'rgba(234, 184, 105, 0.42)'
                    : 'rgba(245, 237, 224, 0.3)',
              transform: `translateZ(${thicknessPx / 2}px)`,
              boxShadow:
                isDuelCard && isSelected
                  ? `0 0 18px ${rarityCfg?.foilHex ?? '#EAB869'}48`
                  : !isDuelCard
                    ? 'inset -1.5px 0 0 rgba(255,248,235,0.28), inset 0 1px 0 rgba(255,248,235,0.22)'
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
              <div className="flex h-full w-full flex-col justify-between bg-[#1b1510] p-3 text-[#f5ede0]">
                <span className="font-mono-tabular text-[10px] opacity-60">
                  {book.format.toUpperCase()}
                </span>
                <div>
                  <div className="font-editorial line-clamp-3 text-xs font-semibold leading-snug">
                    {book.title}
                  </div>
                  <div className="mt-1 truncate text-[10px] opacity-65">{book.author}</div>
                </div>
              </div>
            )}

            {/* Holographic foil glaze on Zotero Duel Card */}
            {isDuelCard && show3DVolume && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 mix-blend-screen"
                style={{
                  opacity: isSelected ? 0.26 : 0.14,
                  background: `linear-gradient(${122 + tiltY * 3}deg, transparent 14%, rgba(253,224,71,0.46) 34%, rgba(56,189,248,0.38) 52%, rgba(244,114,182,0.32) 68%, transparent 86%)`,
                }}
              />
            )}

            {/* Hardcover French-Joint Pressed Spine Groove ("精装书槽压痕") + Satin Sheen */}
            {!isDuelCard && (
              <>
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-0 w-[10px]"
                  style={{
                    background:
                      'linear-gradient(90deg, rgba(0,0,0,0.52) 0%, rgba(255,255,255,0.22) 32%, rgba(0,0,0,0.44) 68%, rgba(255,255,255,0.14) 88%, transparent 100%)',
                  }}
                />
                <div
                  className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/52 to-transparent px-2.5 pb-2 pt-6 transition-opacity duration-200"
                  style={{ opacity: isSelected ? 0 : 1 }}
                >
                  <div className="font-editorial truncate text-[11px] font-bold leading-tight tracking-wide text-[#f7efe2]">
                    {book.title}
                  </div>
                  <div className="font-mono-tabular mt-0.5 flex items-center justify-between text-[8.5px] text-white/70">
                    <span className="truncate pr-1">{book.author}</span>
                    <span>{Math.round(book.progress.percentage)}%</span>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* 4. Non-Overlapping Upright Callouts & Action Dock */}
          {isSelected && isDuelCard && book.zotero ? (
            <>
              <div
                className="pointer-events-none absolute bottom-[102%] left-1/2 flex w-[244px] -translate-x-1/2 flex-col items-center"
                style={{
                  transform: `translateZ(${thicknessPx + 34}px)`,
                }}
              >
                <div
                  style={{
                    borderColor: rarityCfg?.foilHex ?? '#EAB869',
                    backgroundColor: 'var(--surface)',
                    color: 'var(--ink)',
                  }}
                  className="w-full rounded-[8px] border px-3 py-2 shadow-2xl"
                >
                  <div
                    style={{ borderColor: 'var(--line)' }}
                    className="font-mono-tabular flex items-center justify-between gap-1.5 border-b pb-1 text-[10.5px] font-semibold"
                  >
                    <span className="truncate" style={{ color: 'var(--accent)' }}>
                      ★ {book.zotero.quartile || 'PAPER'}
                    </span>
                    <span
                      style={{
                        backgroundColor: 'var(--accent-soft)',
                        color: 'var(--ink)',
                      }}
                      className="shrink-0 rounded-[4px] px-1.5 py-0.2"
                    >
                      {typeof book.zotero.impactFactor === 'number'
                        ? `IF ${book.zotero.impactFactor.toFixed(1)}`
                        : book.zotero.publicationTitle || `★${book.zotero.starLevel}`}
                    </span>
                  </div>
                  <div className="mt-1.5 line-clamp-2 text-left text-[12.5px] font-semibold leading-snug">
                    {book.title}
                  </div>
                </div>
              </div>

              <div
                className="absolute -bottom-3.5 left-1/2 flex -translate-x-1/2 items-center gap-1.5"
                style={{
                  transform: `translateZ(${thicknessPx + 26}px)`,
                }}
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenReader();
                  }}
                  className="ts-btn ts-btn--gold ts-btn--sm h-[26px] shadow-lg"
                >
                  <BookOpen className="h-3 w-3" />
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
                    style={{
                      backgroundColor: 'var(--surface)',
                      color: 'var(--ink)',
                      borderColor: rarityCfg?.foilHex ?? 'var(--line-strong)',
                    }}
                    className="flex h-[26px] items-center gap-1 whitespace-nowrap rounded-[4px] border px-2 text-[11px] font-medium shadow-lg"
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
                  style={{
                    backgroundColor: 'var(--surface)',
                    color: 'var(--ink)',
                    borderColor: 'var(--line-strong)',
                    transform: `translateZ(${thicknessPx / 2 + 14}px)`,
                  }}
                  className="font-mono-tabular pointer-events-none absolute left-0 -top-8 hidden h-[24px] items-center gap-1 whitespace-nowrap rounded-[5px] border px-2 text-[10px] font-medium shadow-md lg:flex"
                >
                  <span>{book.format.toUpperCase()}</span>
                  <span style={{ color: 'var(--muted)' }}>·</span>
                  <span>{Math.round(book.progress.percentage)}%</span>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenReader();
                  }}
                  style={{
                    backgroundColor: 'var(--action)',
                    color: 'var(--action-ink)',
                    transform: `translateZ(${thicknessPx / 2 + 18}px)`,
                  }}
                  className="absolute right-0 -top-8 flex h-[24px] items-center gap-1 whitespace-nowrap rounded-[5px] px-2.5 text-[11px] font-semibold shadow-md transition hover:opacity-90 active:scale-95"
                >
                  <BookOpen className="h-2.5 w-2.5" />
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
