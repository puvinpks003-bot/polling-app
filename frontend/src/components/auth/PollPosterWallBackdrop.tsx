import React from 'react';
import { useTheme } from '../../context/ThemeContext';

// Cinema & movie posters
import movieHero from '../../assets/cinema/movie-hero.jpg';
import foodDinner from '../../assets/cinema/food-dinner.jpg';
import posterEpic from '../../assets/cinema/poster-epic.jpg';
import posterEspionage from '../../assets/cinema/poster-espionage.jpg';
import posterFriends from '../../assets/cinema/poster-friends.jpg';
import posterRomance from '../../assets/cinema/poster-romance.jpg';
import posterStarlight from '../../assets/cinema/poster-starlight.jpg';
import posterTrain from '../../assets/cinema/poster-train.jpg';
import posterVillage from '../../assets/cinema/poster-village.jpg';
import posterWarrior from '../../assets/cinema/poster-warrior.jpg';
import theatreDusk from '../../assets/cinema/theatre-dusk.jpg';
import theatreFoyer from '../../assets/cinema/theatre-foyer.jpg';
import theatreImax from '../../assets/cinema/theatre-imax.jpg';
import theatreMarquee from '../../assets/cinema/theatre-marquee.jpg';
import theatreRecliners from '../../assets/cinema/theatre-recliners.jpg';
import theatreVipLounge from '../../assets/cinema/theatre-vip-lounge.jpg';

// Dining & hotel options
import ammayiVeedu from '../../assets/hotel/ammayi_veedu.jpeg';
import marinaaHotel from '../../assets/hotel/marinaa_hotel.jpeg';
import streetArabiya from '../../assets/hotel/street_arabiya.jpeg';
import tajRestaurant from '../../assets/hotel/taj_restaurant.jpeg';
import thindalPunjabi from '../../assets/hotel/thindal_punjabi.jpeg';

// Local theatre options
import annaTheater from '../../assets/theaters/anna_theater.jpeg';
import annapooraniTheater from '../../assets/theaters/annapoorani_theater.jpeg';
import sangeethaTheater from '../../assets/theaters/sangeetha_theater.jpeg';
import sriSakthiCinemas from '../../assets/theaters/sri_sakthi_cinemas.jpeg';

// Dense 7-row tilted masonry wall so both mobile & widescreen show many crisp, recognizable tiles
const WALL_ROWS: string[][] = [
  [posterEpic, theatreMarquee, tajRestaurant, posterStarlight, sriSakthiCinemas, posterFriends, marinaaHotel, theatreImax, posterWarrior],
  [theatreRecliners, posterWarrior, foodDinner, annapooraniTheater, posterRomance, streetArabiya, movieHero, posterTrain, annaTheater],
  [ammayiVeedu, posterEspionage, theatreVipLounge, posterVillage, sangeethaTheater, thindalPunjabi, theatreDusk, posterStarlight, posterEpic],
  [posterTrain, annaTheater, theatreFoyer, posterEpic, tajRestaurant, posterFriends, theatreMarquee, posterWarrior, sriSakthiCinemas],
  [foodDinner, posterRomance, sriSakthiCinemas, marinaaHotel, posterEspionage, theatreRecliners, posterVillage, movieHero, thindalPunjabi],
  [posterStarlight, streetArabiya, theatreImax, posterFriends, ammayiVeedu, theatreVipLounge, posterTrain, annapooraniTheater, posterRomance],
  [theatreMarquee, posterVillage, sangeethaTheater, posterEpic, theatreDusk, posterWarrior, tajRestaurant, foodDinner, posterEspionage],
];

export const PollPosterWallBackdrop: React.FC = () => {
  const { isDark } = useTheme();

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    >
      {/* Sharp Netflix-style Tilted Poster Wall (zero muddy blur, vivid & crisp on mobile + desktop) */}
      <div
        className={`absolute inset-[-22%] flex flex-col justify-center gap-2.5 sm:gap-3.5 transition-all duration-500 ${
          isDark
            ? 'saturate-[1.12] contrast-[1.06] brightness-[0.88]'
            : 'saturate-[1.05] contrast-[1.03] brightness-[1.02]'
        }`}
        style={{ transform: 'rotate(-11deg) scale(1.12)' }}
      >
        {WALL_ROWS.map((row, rowIndex) => {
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
              {tiles.map((src, idx) => (
                <div
                  key={`${rowIndex}-${idx}`}
                  className={`relative shrink-0 w-[124px] sm:w-[175px] lg:w-[218px] aspect-[16/10] rounded-lg sm:rounded-xl overflow-hidden border ${
                    isDark
                      ? 'border-white/[0.14] shadow-[0_10px_24px_rgba(0,0,0,0.65)]'
                      : 'border-white/85 shadow-[0_8px_20px_rgba(15,23,42,0.18)]'
                  }`}
                >
                  <img
                    src={src}
                    alt=""
                    loading={rowIndex < 4 && idx < 9 ? 'eager' : 'lazy'}
                    decoding="async"
                    className="w-full h-full object-cover object-center"
                  />
                </div>
              ))}
            </div>
          );
        })}
      </div>

      {/* Netflix-calibrated scrim overlay: dark cinematic vignette (Dark) / airy crystal veil (Light) */}
      <div
        className="absolute inset-0 transition-all duration-500"
        style={{
          background: isDark
            ? 'linear-gradient(180deg, rgba(8,8,10,0.52) 0%, rgba(8,8,10,0.28) 34%, rgba(8,8,10,0.34) 68%, rgba(6,6,8,0.82) 100%)'
            : 'linear-gradient(180deg, rgba(245,235,216,0.38) 0%, rgba(245,235,216,0.22) 34%, rgba(235,222,197,0.30) 68%, rgba(224,209,182,0.68) 100%)',
        }}
      />

      {/* Soft edge vignette to keep focus centered & crisp in both themes */}
      <div
        className="absolute inset-0 transition-opacity duration-500"
        style={{
          background: isDark
            ? 'radial-gradient(ellipse 82% 76% at 50% 42%, rgba(0,0,0,0.06) 0%, rgba(0,0,0,0.38) 65%, rgba(0,0,0,0.72) 100%)'
            : 'radial-gradient(ellipse 82% 76% at 50% 42%, rgba(255,255,255,0.04) 0%, rgba(241,245,249,0.28) 68%, rgba(226,232,240,0.58) 100%)',
        }}
      />

      {/* Subtle warm amber cinema ambient horizon glow (echoes Netflix curve in SG ONE amber/orange) */}
      <div
        className="absolute inset-x-0 bottom-0 h-28 sm:h-36 transition-opacity duration-500"
        style={{
          background: isDark
            ? 'radial-gradient(ellipse 72% 95% at 50% 105%, rgba(249,115,22,0.28) 0%, rgba(234,88,12,0.08) 48%, transparent 78%)'
            : 'radial-gradient(ellipse 72% 95% at 50% 105%, rgba(251,146,60,0.22) 0%, rgba(245,158,11,0.06) 48%, transparent 78%)',
        }}
      />
    </div>
  );
};
