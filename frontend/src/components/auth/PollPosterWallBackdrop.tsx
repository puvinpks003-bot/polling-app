import React, { useEffect, useMemo, useState } from 'react';
import { useTheme } from '../../context/ThemeContext';
import { publicApi } from '../../lib/api';

// Silent offline fallback only (used only if running movie posters fail to load or API is unreachable)
import annaTheater from '../../assets/theaters/anna_theater.jpeg';
import annapooraniTheater from '../../assets/theaters/annapoorani_theater.jpeg';
import sangeethaTheater from '../../assets/theaters/sangeetha_theater.jpeg';
import sriSakthiCinemas from '../../assets/theaters/sri_sakthi_cinemas.jpeg';

interface WallTile {
  src: string;
  kind: 'movie' | 'fallback';
}

const OFFLINE_FALLBACK_TILES: WallTile[] = [
  { src: sriSakthiCinemas, kind: 'fallback' },
  { src: annapooraniTheater, kind: 'fallback' },
  { src: annaTheater, kind: 'fallback' },
  { src: sangeethaTheater, kind: 'fallback' },
];

const ROW_COUNT = 5;
const MIN_TILES_PER_ROW = 12;

function buildMoviePosterRows(movieUrls: string[]): WallTile[][] {
  const pool: WallTile[] =
    movieUrls.length > 0
      ? movieUrls.map((src) => ({ src, kind: 'movie' as const }))
      : OFFLINE_FALLBACK_TILES;

  const n = pool.length;
  // Choose a multiple of pool length >= MIN_TILES_PER_ROW so the seamless drift loop never repeats adjacent posters
  const tilesPerRow = n > 1 ? Math.ceil(MIN_TILES_PER_ROW / n) * n : MIN_TILES_PER_ROW;

  return Array.from({ length: ROW_COUNT }, (_, rowIdx) => {
    const startOffset = (rowIdx * 3) % n;
    return Array.from({ length: tilesPerRow }, (_, colIdx) => {
      return pool[(startOffset + colIdx) % n];
    });
  });
}

export const PollPosterWallBackdrop: React.FC = () => {
  const { isDark } = useTheme();
  const [movieUrls, setMovieUrls] = useState<string[]>([]);
  const [failedUrls, setFailedUrls] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let cancelled = false;
    publicApi
      .getPosterWall()
      .then((urls) => {
        if (!cancelled && urls.length > 0) {
          setMovieUrls(urls);
        }
      })
      .catch(() => {
        // Silently fall back to local theater photos if offline
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const validMovieUrls = useMemo(
    () => movieUrls.filter((u) => !failedUrls[u]),
    [movieUrls, failedUrls]
  );

  const wallRows = useMemo(
    () => buildMoviePosterRows(validMovieUrls),
    [validMovieUrls]
  );

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    >
      {/* Sharp tilted masonry wall showcasing recent running movies in Erode (full 2:3 posters) */}
      <div
        className={`absolute inset-[-24%] flex flex-col justify-center gap-3 sm:gap-4 transition-all duration-500 ${
          isDark
            ? 'saturate-[1.12] contrast-[1.06] brightness-[0.98]'
            : 'saturate-[1.08] contrast-[1.04] brightness-[1.02]'
        }`}
        style={{ transform: 'rotate(-10deg) scale(1.12)' }}
      >
        {wallRows.map((row, rowIndex) => {
          const isReverse = rowIndex % 2 === 1;
          const tiles = [...row, ...row];
          return (
            <div
              key={rowIndex}
              className={`flex items-stretch gap-3 sm:gap-4 w-max ${
                isReverse ? 'v32-wall-drift-right' : 'v32-wall-drift-left'
              }`}
              style={{
                animationDuration: `${92 + rowIndex * 10}s`,
                marginLeft: rowIndex % 2 === 0 ? '-6%' : '-14%',
              }}
            >
              {tiles.map((tile, idx) => {
                const fallbackTile =
                  OFFLINE_FALLBACK_TILES[(rowIndex * 3 + idx) % OFFLINE_FALLBACK_TILES.length];
                return (
                  <div
                    key={`${rowIndex}-${idx}-${tile.src}`}
                    className={`relative shrink-0 w-[108px] sm:w-[144px] lg:w-[172px] aspect-[2/3] rounded-lg sm:rounded-xl overflow-hidden border ${
                      isDark
                        ? 'border-white/[0.14] shadow-[0_12px_28px_rgba(0,0,0,0.68)] bg-zinc-900'
                        : 'border-white/85 shadow-[0_10px_24px_rgba(15,23,42,0.20)] bg-stone-200'
                    }`}
                  >
                    <img
                      src={tile.src}
                      alt=""
                      loading={rowIndex < 3 && idx < 10 ? 'eager' : 'lazy'}
                      decoding="async"
                      onError={() => {
                        if (tile.kind === 'movie') {
                          setFailedUrls((prev) =>
                            prev[tile.src] ? prev : { ...prev, [tile.src]: true }
                          );
                        }
                      }}
                      className="w-full h-full object-cover object-top"
                    />
                    {tile.kind === 'movie' && failedUrls[tile.src] && (
                      <img
                        src={fallbackTile.src}
                        alt=""
                        className="absolute inset-0 w-full h-full object-cover object-center"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>

      {/* Crisp light scrim so movie posters stay vivid and clearly visible */}
      <div
        className="absolute inset-0 transition-all duration-500"
        style={{
          background: isDark
            ? 'rgba(8,8,10,0.20)'
            : 'rgba(245,235,216,0.12)',
        }}
      />

      {/* Subtle corner vignette only — keeps bottom and center posters crisp and bright */}
      <div
        className="absolute inset-0 transition-opacity duration-500"
        style={{
          background: isDark
            ? 'radial-gradient(ellipse 92% 90% at 50% 50%, rgba(0,0,0,0) 45%, rgba(0,0,0,0.32) 100%)'
            : 'radial-gradient(ellipse 92% 90% at 50% 50%, rgba(255,255,255,0) 50%, rgba(48,30,14,0.14) 100%)',
        }}
      />
    </div>
  );
};
