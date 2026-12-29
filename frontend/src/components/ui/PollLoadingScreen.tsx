import React from 'react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { Vote } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export interface PollLoadingScreenProps {
  brandName?: string;
  title?: string;
  subtitle?: string;
  fullScreen?: boolean;
  className?: string;
}

const SegmentedArcLoader: React.FC<{ isDark: boolean }> = ({ isDark }) => {
  const totalTicks = 15;
  const cx = 70;
  const cy = 62;
  const innerR = 38;
  const outerR = 52;

  return (
    <svg
      viewBox="0 0 140 72"
      className="w-32 h-auto overflow-visible"
      aria-hidden="true"
    >
      {Array.from({ length: totalTicks }, (_, i) => {
        const ratio = i / (totalTicks - 1);
        const angle = Math.PI - ratio * Math.PI;
        const x1 = cx + innerR * Math.cos(angle);
        const y1 = cy - innerR * Math.sin(angle);
        const x2 = cx + outerR * Math.cos(angle);
        const y2 = cy - outerR * Math.sin(angle);
        const stroke =
          ratio < 0.35 ? '#f59e0b' : ratio < 0.7 ? '#fb923c' : '#ea580c';

        return (
          <g key={i}>
            {/* Base track tick */}
            <line
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={isDark ? '#27282f' : '#e2e5ea'}
              strokeWidth={5.5}
              strokeLinecap="round"
            />
            {/* Animated glowing amber/orange wave tick */}
            <line
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={stroke}
              strokeWidth={5.5}
              strokeLinecap="round"
              className="v32-loader-tick"
              style={{ animationDelay: `${i * 0.075}s` }}
            />
          </g>
        );
      })}
    </svg>
  );
};

export const PollLoadingScreen: React.FC<PollLoadingScreenProps> = ({
  brandName = 'SG ONE',
  title = 'Loading your workspace...',
  subtitle = 'Syncing polls and live metrics',
  fullScreen = false,
  className,
}) => {
  const { isDark } = useTheme();

  if (fullScreen) {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-label={`${title} ${subtitle}`}
        className={cn(
          'fixed inset-0 z-50 w-full h-[100dvh] v32-shell flex flex-col items-center justify-center px-6 select-none transition-colors duration-300',
          className
        )}
      >
        <div
          className={cn(
            'v32-card w-full max-w-sm rounded-3xl p-8 border flex flex-col items-center text-center shadow-2xl relative z-10',
            isDark ? 'border-white/[0.14]' : 'border-white/75'
          )}
        >
          {/* V32 Orange Brand Emblem */}
          <div className="flex items-center gap-2.5 mb-6">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#fb923c] to-[#ea580c] flex items-center justify-center text-white shadow-[0_6px_18px_rgba(234,88,12,0.4)] keep-white">
              <Vote className="w-4.5 h-4.5 keep-white" />
            </div>
            <div className="text-left leading-tight">
              <div
                className={cn(
                  'text-[16px] font-black tracking-tight',
                  isDark ? 'text-white' : 'text-zinc-900'
                )}
              >
                {brandName}
              </div>
              <div className="text-[9px] font-bold tracking-[0.14em] uppercase text-zinc-400">
                Polling Console
              </div>
            </div>
          </div>

          <SegmentedArcLoader isDark={isDark} />

          <h2
            className={cn(
              'text-base font-bold tracking-tight mt-4',
              isDark ? 'text-white' : 'text-zinc-900'
            )}
          >
            {title}
          </h2>
          <p className="text-xs text-zinc-400 mt-1">{subtitle}</p>

          <div
            aria-hidden="true"
            className={cn(
              'mt-5 w-44 h-1 rounded-full overflow-hidden relative',
              isDark ? 'bg-zinc-800' : 'bg-zinc-200'
            )}
          >
            <div className="h-full rounded-full bg-gradient-to-r from-[#f59e0b] via-[#fb923c] to-[#ea580c] animate-poll-progress" />
          </div>
        </div>
      </div>
    );
  }

  /* In-page V32 Dashboard Shimmer Skeleton — keeps sidebar & topbar visible smoothly! */
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={`${title} ${subtitle}`}
      className={cn('space-y-4 w-full select-none', className)}
    >
      {/* Row 1: 4 KPI Shimmer Cards matching Dashboard V32 */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="v32-card rounded-2xl p-5 border space-y-3">
            <div className="flex items-center justify-between">
              <div className="v32-shimmer h-3.5 w-24 rounded-md" />
              <div className="v32-shimmer w-10 h-10 rounded-xl" />
            </div>
            <div className="v32-shimmer h-8 w-20 rounded-lg" />
            <div className="v32-shimmer h-3 w-32 rounded-md" />
            <div className="pt-3 border-t border-white/[0.06] flex justify-between">
              <div className="v32-shimmer h-3 w-16 rounded-md" />
              <div className="v32-shimmer h-3 w-4 rounded-md" />
            </div>
          </div>
        ))}
      </div>

      {/* Row 2: 8/4 Main Content Shimmer with Center V32 Arc Indicator */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 v32-card rounded-2xl p-5 border flex flex-col justify-between min-h-[300px]">
          <div className="flex items-center justify-between">
            <div className="space-y-2">
              <div className="v32-shimmer h-4 w-32 rounded-md" />
              <div className="v32-shimmer h-3 w-44 rounded-md" />
            </div>
            <div className="v32-shimmer h-8 w-28 rounded-full" />
          </div>

          <div className="grid grid-cols-8 gap-3 items-end h-[190px] pt-6">
            {[42, 76, 54, 88, 62, 48, 92, 68].map((h, idx) => (
              <div
                key={idx}
                className="v32-shimmer rounded-t-lg w-full"
                style={{ height: `${h}%` }}
              />
            ))}
          </div>
        </div>

        <div className="lg:col-span-4 v32-card rounded-2xl p-5 border flex flex-col items-center justify-center min-h-[300px] text-center">
          <SegmentedArcLoader isDark={isDark} />
          <p
            className={cn(
              'text-sm font-bold tracking-tight mt-4',
              isDark ? 'text-white' : 'text-zinc-900'
            )}
          >
            {title}
          </p>
          <p className="text-[11px] text-zinc-400 mt-1">{subtitle}</p>
          <div
            aria-hidden="true"
            className={cn(
              'mt-4 w-36 h-1 rounded-full overflow-hidden relative',
              isDark ? 'bg-zinc-800' : 'bg-zinc-200'
            )}
          >
            <div className="h-full rounded-full bg-gradient-to-r from-[#f59e0b] via-[#fb923c] to-[#ea580c] animate-poll-progress" />
          </div>
        </div>
      </div>
    </div>
  );
};
