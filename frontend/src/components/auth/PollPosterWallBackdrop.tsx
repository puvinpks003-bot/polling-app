import React, { useEffect, useMemo, useState } from 'react';
import { useTheme } from '../../context/ThemeContext';
import { publicApi } from '../../lib/api';

// Local theater options
import annaTheater from '../../assets/theaters/anna_theater.jpeg';
import annapooraniTheater from '../../assets/theaters/annapoorani_theater.jpeg';
import sangeethaTheater from '../../assets/theaters/sangeetha_theater.jpeg';
import sriSakthiCinemas from '../../assets/theaters/sri_sakthi_cinemas.jpeg';

// Local hotel & dining options
import ammayiVeedu from '../../assets/hotel/ammayi_veedu.jpeg';
import marinaaHotel from '../../assets/hotel/marinaa_hotel.jpeg';
import streetArabiya from '../../assets/hotel/street_arabiya.jpeg';
import tajRestaurant from '../../assets/hotel/taj_restaurant.jpeg';
import thindalPunjabi from '../../assets/hotel/thindal_punjabi.jpeg';

interface WallTile {
  src: string;
  kind: 'theater' | 'hotel' | 'movie';
}

const LOCAL_THEATER_TILES: WallTile[] = [
  { src: annaTheater, kind: 'theater' },
  { src: annapooraniTheater, kind: 'theater' },
  { src: sangeethaTheater, kind: 'theater' },
  { src: sriSakthiCinemas, kind: 'theater' },
];

const LOCAL_HOTEL_TILES: WallTile[] = [
  { src: ammayiVeedu, kind: 'hotel' },
  { src: marinaaHotel, kind: 'hotel' },
  { src: streetArabiya, kind: 'hotel' },
  { src: tajRestaurant, kind: 'hotel' },
  { src: thindalPunjabi, kind: 'hotel' },
];

const FALLBACK_LOCAL_POOL: WallTile[] = [
  ...LOCAL_THEATER_TILES,
  ...LOCAL_HOTEL_TILES,
];

const ROW_COUNT = 7;
const TILES_PER_ROW = 9;

function buildBalancedRows(movieUrls: string[]): WallTile[][] {
  const movieTiles: WallTile[] = movieUrls.map((src) => ({ src, kind: 'movie' }));

  // Interleave strictly theaters, hotels, and user-uploaded movie poster images
  const pool: WallTile[] = [];
  const maxLen = Math.max(
    LOCAL_THEATER_TILES.length,
    LOCAL_HOTEL_TILES.length,
    movieTiles.length
  );

  for (let i = 0; i < maxLen; i++) {
    pool.push(LOCAL_THEATER_TILES[i % LOCAL_THEATER_TILES.length]);
    pool.push(LOCAL_HOTEL_TILES[i % LOCAL_HOTEL_TILES.length]);
    if (movieTiles.length > 0) {
      pool.push(movieTiles[i % movieTiles.length]);
    }
  }

  return Array.from({ length: ROW_COUNT }, (_, rowIdx) => {
    const startOffset = (rowIdx * 3) % pool.length;
    return Array.from({ length: TILES_PER_ROW }, (_, colIdx) => {
      return pool[(startOffset + colIdx) % pool.length];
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
        // Silently stick with local theaters & hotels if offline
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
    () => buildBalancedRows(validMovieUrls),
    [validMovieUrls]
  );

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    >
      {/* Sharp tilted masonry wall: ONLY theaters, hotels, and user-uploaded movie images */}
      <div
        className={`absolute inset-[-22%] flex flex-col justify-center gap-2.5 sm:gap-3.5 transition-all duration-500 ${
          isDark
            ? 'saturate-[1.12] contrast-[1.06] brightness-[0.98]'
            : 'saturate-[1.08] contrast-[1.04] brightness-[1.02]'
        }`}
        style={{ transform: 'rotate(-11deg) scale(1.12)' }}
      >
        {wallRows.map((row, rowIndex) => {
          const isReverse = rowIndex % 2 === 1;
          const tiles = [...row, ...row];
          return (
            <div
              key={rowIndex}
              className={`flex items-stretch gap-2.5 sm:gap-3.5 w-max ${
                isReverse ? 'v32-wall-drift-right' : 'v32-wall-drift-left'
              }`}
              style={{
                animationDuration: `${82 + rowIndex * 8}s`,
                marginLeft: rowIndex % 2 === 0 ? '-8%' : '-16%',
              }}
            >
              {tiles.map((tile, idx) => {
                const fallbackTile =
                  FALLBACK_LOCAL_POOL[(rowIndex * 5 + idx) % FALLBACK_LOCAL_POOL.length];
                return (
                  <div
                    key={`${rowIndex}-${idx}-${tile.src}`}
                    className={`relative shrink-0 w-[124px] sm:w-[175px] lg:w-[218px] aspect-[16/10] rounded-lg sm:rounded-xl overflow-hidden border ${
                      isDark
                        ? 'border-white/[0.14] shadow-[0_10px_24px_rgba(0,0,0,0.65)]'
                        : 'border-white/85 shadow-[0_8px_20px_rgba(15,23,42,0.18)]'
                    }`}
                  >
                    <img
                      src={tile.src}
                      alt=""
                      loading={rowIndex < 4 && idx < 9 ? 'eager' : 'lazy'}
                      decoding="async"
                      onError={() => {
                        if (tile.kind === 'movie') {
                          setFailedUrls((prev) =>
                            prev[tile.src] ? prev : { ...prev, [tile.src]: true }
                          );
                        }
                      }}
                      className={`w-full h-full object-cover ${
                        tile.kind === 'movie' ? 'object-[50%_22%]' : 'object-center'
                      }`}
                    />
                    {/* Invisible safeguard: ensure movie failures never render blank before React re-renders */}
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

      {/* Crisp light scrim so theater, hotel & movie images stay vivid and clearly visible */}
      <div
        className="absolute inset-0 transition-all duration-500"
        style={{
          background: isDark
            ? 'rgba(8,8,10,0.18)'
            : 'rgba(245,235,216,0.10)',
        }}
      />

      {/* Subtle corner vignette only — keeps bottom and center images crisp and bright */}
      <div
        className="absolute inset-0 transition-opacity duration-500"
        style={{
          background: isDark
            ? 'radial-gradient(ellipse 92% 90% at 50% 50%, rgba(0,0,0,0) 45%, rgba(0,0,0,0.28) 100%)'
            : 'radial-gradient(ellipse 92% 90% at 50% 50%, rgba(255,255,255,0) 50%, rgba(48,30,14,0.12) 100%)',
        }}
      />
    </div>
  );
};
