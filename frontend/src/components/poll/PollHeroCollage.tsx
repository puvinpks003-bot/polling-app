import React from 'react';
import { Vote, Trophy } from 'lucide-react';
import { Poll } from '../../types';
import { useTheme } from '../../context/ThemeContext';

interface PollHeroCollageProps {
  poll: Poll;
  getOptionImage: (id: number) => string | null | undefined;
  markImageFailed?: (id: number) => void;
  fallbackImage?: string | null;
  fallbackAlt?: string;
  badgeLabel?: string | null;
  theme?: string;
  hideLabels?: boolean;
  className?: string;
}

/**
 * Renders the hero visual for a poll using that specific poll's own images
 * (cover_image if explicitly provided, otherwise a sleek collage of resolved option images),
 * falling back to the theme hero image or warm V32 ballot icon when none exist.
 */
export const PollHeroCollage: React.FC<PollHeroCollageProps> = ({
  poll,
  getOptionImage,
  markImageFailed,
  fallbackImage,
  fallbackAlt = 'Poll preview',
  badgeLabel,
  theme,
  hideLabels = false,
  className = '',
}) => {
  const { isDark } = useTheme();

  if (poll.cover_image) {
    return (
      <img
        src={poll.cover_image}
        alt={poll.title}
        className={`h-full w-full object-cover object-center ${className}`}
      />
    );
  }

  const items = (poll.options || [])
    .map((opt) => ({ id: opt.id, text: opt.text, src: getOptionImage(opt.id) || null }))
    .filter((item): item is { id: number; text: string; src: string } => Boolean(item.src));

  if (items.length === 1) {
    return (
      <img
        src={items[0].src}
        alt={items[0].text || poll.title}
        onError={() => markImageFailed?.(items[0].id)}
        className={`h-full w-full object-cover object-[50%_20%] ${className}`}
      />
    );
  }

  if (items.length === 2) {
    return (
      <div className={`grid grid-cols-2 h-full w-full ${hideLabels ? 'gap-0.5 p-0' : 'gap-1 p-1'} ${isDark ? 'bg-[#121316]' : 'bg-zinc-100'} ${className}`}>
        {items.map((item) => (
          <div key={item.id} className={`relative overflow-hidden ${hideLabels ? '' : 'rounded-lg'} h-full w-full`}>
            <img
              src={item.src}
              alt={item.text}
              onError={() => markImageFailed?.(item.id)}
              className="h-full w-full object-cover object-[50%_20%]"
            />
            {!hideLabels && (
              <>
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
                <span className="pointer-events-none absolute inset-x-2 bottom-1.5 text-[11px] font-bold text-white keep-white truncate drop-shadow">
                  {item.text}
                </span>
              </>
            )}
          </div>
        ))}
      </div>
    );
  }

  if (items.length === 3) {
    return (
      <div className={`grid grid-cols-2 grid-rows-2 h-full w-full ${hideLabels ? 'gap-0.5 p-0' : 'gap-1 p-1'} ${isDark ? 'bg-[#121316]' : 'bg-zinc-100'} ${className}`}>
        <div className={`relative row-span-2 overflow-hidden ${hideLabels ? '' : 'rounded-lg'} h-full w-full`}>
          <img
            src={items[0].src}
            alt={items[0].text}
            onError={() => markImageFailed?.(items[0].id)}
            className="h-full w-full object-cover object-[50%_20%]"
          />
          {!hideLabels && (
            <>
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-black/80 to-transparent" />
              <span className="pointer-events-none absolute inset-x-2 bottom-1.5 text-[10.5px] font-bold text-white keep-white truncate drop-shadow">
                {items[0].text}
              </span>
            </>
          )}
        </div>
        {items.slice(1, 3).map((item) => (
          <div key={item.id} className={`relative overflow-hidden ${hideLabels ? '' : 'rounded-lg'} h-full w-full`}>
            <img
              src={item.src}
              alt={item.text}
              onError={() => markImageFailed?.(item.id)}
              className="h-full w-full object-cover object-[50%_20%]"
            />
            {!hideLabels && (
              <>
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-black/80 to-transparent" />
                <span className="pointer-events-none absolute inset-x-2 bottom-1 text-[10px] font-bold text-white keep-white truncate drop-shadow">
                  {item.text}
                </span>
              </>
            )}
          </div>
        ))}
      </div>
    );
  }

  if (items.length >= 4) {
    const extra = items.length - 4;
    return (
      <div className={`grid grid-cols-2 grid-rows-2 h-full w-full ${hideLabels ? 'gap-0.5 p-0' : 'gap-1 p-1'} ${isDark ? 'bg-[#121316]' : 'bg-zinc-100'} ${className}`}>
        {items.slice(0, 4).map((item, idx) => (
          <div key={item.id} className={`relative overflow-hidden ${hideLabels ? '' : 'rounded-lg'} h-full w-full`}>
            <img
              src={item.src}
              alt={item.text}
              onError={() => markImageFailed?.(item.id)}
              className="h-full w-full object-cover object-[50%_20%]"
            />
            {!hideLabels && (
              <>
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-black/80 to-transparent" />
                <span className="pointer-events-none absolute inset-x-2 bottom-1 text-[10px] font-bold text-white keep-white truncate drop-shadow">
                  {item.text}
                </span>
              </>
            )}
            {idx === 3 && extra > 0 && (
              <span className="pointer-events-none absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-md bg-black/70 text-[10px] font-bold text-white keep-white">
                +{extra}
              </span>
            )}
          </div>
        ))}
      </div>
    );
  }

  if (fallbackImage) {
    return (
      <img
        src={fallbackImage}
        alt={fallbackAlt}
        className={`h-full w-full object-cover object-center ${className}`}
      />
    );
  }

  return (
    <div
      className={`h-full w-full flex flex-col items-center justify-center p-6 border-b md:border-b-0 md:border-r ${
        isDark
          ? 'bg-gradient-to-br from-[#2a1a10] via-[#1c1816] to-[#141519] border-white/[0.07]'
          : 'bg-gradient-to-br from-amber-50 via-orange-50 to-zinc-100 border-zinc-200'
      } ${className}`}
    >
      <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-[#fb923c] to-[#ea580c] flex items-center justify-center text-white shadow-[0_12px_28px_rgba(234,88,12,0.35)] keep-white">
        {theme === 'sports' ? (
          <Trophy className="w-10 h-10 keep-white" />
        ) : (
          <Vote className="w-10 h-10 keep-white" />
        )}
      </div>
      <span
        className={`mt-3 text-[11px] font-mono uppercase tracking-widest font-semibold ${
          isDark ? 'text-amber-300' : 'text-amber-700'
        }`}
      >
        {badgeLabel || 'Official Company Ballot'}
      </span>
    </div>
  );
};
