import React from 'react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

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

export const PollLoadingScreen: React.FC<PollLoadingScreenProps> = ({
  brandName = 'SG ONE',
  title = 'Counting the votes...',
  subtitle = 'Getting your polls ready',
  fullScreen = true,
  className,
}) => {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={`${title} ${subtitle}`}
      className={cn(
        'bg-[#090b12] text-slate-100 flex flex-col items-center justify-center px-6 select-none',
        fullScreen ? 'fixed inset-0 z-50' : 'min-h-[70vh] w-full rounded-2xl',
        className
      )}
    >
      {/* Brand Header */}
      <div className="flex items-center gap-3 mb-10">
        <div
          aria-hidden="true"
          className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#9299ff] to-[#747cf2] flex items-end justify-center gap-[3.5px] px-2.5 pb-2.5 pt-2 shadow-[0_8px_24px_rgba(129,140,248,0.28)]"
        >
          <span className="w-[3.5px] h-2.5 rounded-full bg-[#090b12]" />
          <span className="w-[3.5px] h-4.5 rounded-full bg-[#090b12]" />
          <span className="w-[3.5px] h-3 rounded-full bg-[#090b12]" />
        </div>
        <span className="text-[22px] font-bold tracking-tight text-white">
          {brandName}
        </span>
      </div>

      {/* Animated Poll Option Bars */}
      <div className="w-full max-w-[350px] space-y-3.5 mb-10" aria-hidden="true">
        <div className="h-3.5 w-full rounded-full bg-[#1a1f31] overflow-hidden">
          <div className="h-full w-[26%] rounded-full bg-gradient-to-r from-[#8b92f7] to-[#7c83f7] animate-poll-bar-1 shadow-[0_0_14px_rgba(139,146,247,0.4)]" />
        </div>
        <div className="h-3.5 w-full rounded-full bg-[#1a1f31] overflow-hidden">
          <div className="h-full w-[12%] rounded-full bg-[#48506e] animate-poll-bar-2" />
        </div>
        <div className="h-3.5 w-full rounded-full bg-[#1a1f31] overflow-hidden">
          <div className="h-full w-[10%] rounded-full bg-[#48506e] animate-poll-bar-3" />
        </div>
        <div className="h-3.5 w-full rounded-full bg-[#1a1f31] overflow-hidden">
          <div className="h-full w-[12%] rounded-full bg-[#48506e] animate-poll-bar-4" />
        </div>
      </div>

      {/* Status Copy */}
      <div className="text-center space-y-1.5">
        <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
          {title}
        </h2>
        <p className="text-sm text-slate-400">
          {subtitle}
        </p>
      </div>

      {/* Thin Bottom Progress Track */}
      <div
        aria-hidden="true"
        className="mt-6 w-44 h-1 rounded-full bg-[#1c2135] overflow-hidden relative"
      >
        <div className="h-full rounded-full bg-[#818cf8] animate-poll-progress" />
      </div>
    </div>
  );
};
