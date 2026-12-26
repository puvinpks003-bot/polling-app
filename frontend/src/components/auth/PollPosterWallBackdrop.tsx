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

const WALL_ROWS: string[][] = [
  [posterEpic, theatreMarquee, tajRestaurant, posterStarlight, sriSakthiCinemas, posterFriends, marinaaHotel, theatreImax],
  [theatreRecliners, posterWarrior, foodDinner, annapooraniTheater, posterRomance, streetArabiya, movieHero, posterTrain],
  [ammayiVeedu, posterEspionage, theatreVipLounge, posterVillage, sangeethaTheater, thindalPunjabi, theatreDusk, posterStarlight],
  [posterTrain, annaTheater, theatreFoyer, posterEpic, tajRestaurant, posterFriends, theatreMarquee, posterWarrior],
  [foodDinner, posterRomance, sriSakthiCinemas, marinaaHotel, posterEspionage, theatreRecliners, posterVillage, movieHero],
];

export const PollPosterWallBackdrop: React.FC = () => {
  const { isDark } = useTheme();

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    >
      {/* Tilted Netflix-style Masonry Poster Wall */}
      <div
        className={`absolute inset-[-18%] flex flex-col justify-center gap-3.5 sm:gap-4 transition-all duration-500 ${
          isDark
            ? 'blur-[3px] saturate-[0.95] brightness-[0.62]'
            : 'blur-[3.5px] saturate-[0.88] brightness-[1.04]'
        }`}
        style={{ transform: 'rotate(-10deg) scale(1.12)' }}
      >
        {WALL_ROWS.map((row, rowIndex) => {
          const isReverse = rowIndex % 2 === 1;
          // Duplicate row so slow horizontal drift loops seamlessly with zero empty edge
          const tiles = [...row, ...row];
          return (
            <div
              key={rowIndex}
              className={`flex items-stretch gap-3.5 sm:gap-4 w-max ${
                isReverse ? 'v32-wall-drift-right' : 'v32-wall-drift-left'
              }`}
              style={{
                animationDuration: `${78 + rowIndex * 9}s`,
                marginLeft: rowIndex % 2 === 0 ? '-6%' : '-14%',
              }}
            >
              {tiles.map((src, idx) => (
                <div
                  key={`${rowIndex}-${idx}`}
                  className={`relative shrink-0 w-[160px] sm:w-[205px] lg:w-[235px] aspect-[16/10] rounded-2xl overflow-hidden border ${
                    isDark
                      ? 'border-white/[0.12] shadow-[0_12px_28px_rgba(0,0,0,0.55)]'
                      : 'border-white/75 shadow-[0_10px_24px_rgba(15,23,42,0.16)]'
                  }`}
                >
                  <img
                    src={src}
                    alt=""
                    loading={rowIndex < 3 && idx < 8 ? 'eager' : 'lazy'}
                    decoding="async"
                    className="w-full h-full object-cover object-center"
                  />
                </div>
              ))}
            </div>
          );
        })}
      </div>

      {/* Theme-calibrated frosted / vignetted glass veil */}
      <div
        className="absolute inset-0 transition-all duration-500"
        style={{
          background: isDark
            ? 'radial-gradient(ellipse 75% 70% at 50% 50%, rgba(14,12,11,0.56) 0%, rgba(12,10,9,0.74) 55%, rgba(8,7,6,0.92) 100%)'
            : 'radial-gradient(ellipse 78% 72% at 50% 50%, rgba(242,244,247,0.74) 0%, rgba(235,238,243,0.80) 55%, rgba(224,228,235,0.88) 100%)',
        }}
      />

      {/* Subtle warm amber cinema ambient glow behind the centered login card */}
      <div
        className="absolute inset-0 transition-opacity duration-500"
        style={{
          background: isDark
            ? 'radial-gradient(circle at 22% 28%, rgba(249,115,22,0.18) 0%, transparent 45%), radial-gradient(circle at 80% 72%, rgba(245,158,11,0.14) 0%, transparent 45%)'
            : 'radial-gradient(circle at 22% 28%, rgba(251,146,60,0.14) 0%, transparent 48%), radial-gradient(circle at 78% 72%, rgba(245,158,11,0.12) 0%, transparent 48%)',
        }}
      />
    </div>
  );
};
