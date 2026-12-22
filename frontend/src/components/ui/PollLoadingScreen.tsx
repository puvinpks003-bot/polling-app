import React from 'react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Video-inspired minimal slanted-bars + glowing mint dot brand mark for SG ONE.
 */
export const SGOneMark: React.FC<{
  className?: string;
  barClassName?: string;
  dotClassName?: string;
  animated?: boolean;
}> = ({ className, barClassName, dotClassName, animated = false }) => {
  return (
    <span
      aria-hidden="true"
      className={cn('inline-flex items-end justify-center gap-[3.5px]', className)}
    >
      <span
        className={cn(
          'w-[4px] h-[14px] rounded-full bg-white -skew-x-[20deg] origin-bottom',
          animated && 'animate-splash-bar-1',
          barClassName
        )}
      />
      <span
        className={cn(
          'w-[4px] h-[20px] rounded-full bg-white -skew-x-[20deg] origin-bottom',
          animated && 'animate-splash-bar-2',
          barClassName
        )}
      />
      <span
        className={cn(
          'w-[5.5px] h-[5.5px] rounded-full bg-[#b8fee6] mb-[13px] ml-[0.5px]',
          animated && 'animate-splash-dot',
          dotClassName
        )}
      />
    </span>
  );
};

export interface PollLoadingScreenProps {
  brandName?: string;
  title?: string;
  subtitle?: string;
  fullScreen?: boolean;
  className?: string;
}

/**
 * Video-inspired Deep Forest Emerald radial spotlight loading screen.
 * Always keeps the dramatic dark forest atmosphere that iris-reveals into
 * both Light and Night mode dashboards.
 */
export const PollLoadingScreen: React.FC<PollLoadingScreenProps> = ({
  brandName = 'SG ONE',
  title,
  subtitle = 'Team Polling Workspace',
  fullScreen = true,
  className,
}) => {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={`${brandName} ${title || ''} ${subtitle}`.trim()}
      className={cn(
        'relative overflow-hidden bg-[#061813] text-[#ecf7f2] flex flex-col items-center justify-center px-6 select-none',
        fullScreen ? 'fixed inset-0 z-50' : 'min-h-[68vh] w-full rounded-[28px] border border-[#b8fee6]/12 shadow-2xl',
        className
      )}
    >
      {/* Concentric Emerald Radial Spotlight Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 48%, rgba(28, 86, 65, 0.58) 0%, rgba(12, 46, 36, 0.52) 26%, rgba(6, 24, 19, 0.96) 62%, #05130f 100%)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none w-56 h-56 rounded-full bg-[#2ca67e]/15 blur-3xl absolute animate-splash-halo"
      />

      {/* Centered Minimal Kinetic Mark + Wordmark */}
      <div className="relative z-10 flex flex-col items-center gap-4">
        <div className="relative flex items-center justify-center w-16 h-16">
          <SGOneMark
            animated
            barClassName="w-[5.5px] h-[22px] first:h-[15px] bg-[#f4fbf8]"
            dotClassName="w-[7px] h-[7px] mb-[17px] bg-[#b8fee6]"
          />
        </div>

        <div className="text-center space-y-1">
          {title ? (
            <p className="text-base sm:text-lg font-semibold tracking-tight text-[#f0faf6]">
              {title}
            </p>
          ) : (
            <p className="text-sm font-bold tracking-[0.22em] uppercase text-[#b8fee6]/90">
              {brandName}
            </p>
          )}
          <p
            className="text-xs sm:text-sm italic text-[#9dc2b5] tracking-wide"
            style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
          >
            {subtitle}
          </p>
        </div>

        {/* Minimal Thin Mint Sweep Track */}
        <div
          aria-hidden="true"
          className="mt-2 w-28 h-[2.5px] rounded-full bg-[#13362c] overflow-hidden relative"
        >
          <div className="h-full rounded-full bg-gradient-to-r from-[#5cd4ab] via-[#b8fee6] to-[#5cd4ab] animate-poll-progress" />
        </div>
      </div>
    </div>
  );
};
