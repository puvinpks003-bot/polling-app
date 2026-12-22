import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

interface ThemeToggleButtonProps {
  variant?: 'rail' | 'header' | 'floating';
  expanded?: boolean;
  className?: string;
}

export const ThemeToggleButton: React.FC<ThemeToggleButtonProps> = ({
  variant = 'header',
  expanded = false,
  className,
}) => {
  const { isDark, toggleTheme } = useTheme();
  const label = isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode';

  if (variant === 'rail') {
    return (
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={label}
        title={label}
        className={cn(
          'group relative flex items-center rounded-2xl text-slate-300/85 hover:text-white hover:bg-white/[0.08] transition-all duration-200 cursor-pointer',
          expanded ? 'w-full px-3.5 py-2.5 gap-3 justify-start' : 'w-11 h-11 mx-auto justify-center',
          className
        )}
      >
        <span className="relative flex items-center justify-center shrink-0">
          {isDark ? (
            <Sun className="w-[18px] h-[18px] text-amber-300 transition-transform duration-300 group-hover:rotate-45" />
          ) : (
            <Moon className="w-[18px] h-[18px] text-sky-300 transition-transform duration-300 group-hover:-rotate-12" />
          )}
        </span>
        {expanded && (
          <span className="text-[13px] font-medium truncate">
            {isDark ? 'Light Mode' : 'Dark Mode'}
          </span>
        )}
        {!expanded && (
          <span className="pointer-events-none opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-150 absolute left-[calc(100%+16px)] top-1/2 -translate-y-1/2 z-[70] whitespace-nowrap px-3 py-1.5 rounded-xl bg-[#08112b] text-slate-100 border border-blue-400/25 shadow-[0_12px_28px_rgba(2,6,23,0.65)] text-xs font-semibold">
            {isDark ? 'Light Mode' : 'Dark Mode'}
          </span>
        )}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      title={label}
      className={cn(
        'theme-toggle-btn inline-flex items-center justify-center gap-2 rounded-full border transition-all duration-200 cursor-pointer active:scale-95',
        isDark
          ? 'bg-slate-900/75 hover:bg-white/[0.08] border-blue-400/20 hover:border-blue-400/40 text-slate-200'
          : 'bg-white hover:bg-slate-50 border-slate-200 hover:border-blue-300 text-slate-700 shadow-sm',
        variant === 'floating' ? 'px-3.5 py-2 text-xs font-semibold backdrop-blur-xl' : 'w-9 h-9',
        className
      )}
    >
      {isDark ? (
        <Sun className="w-4 h-4 text-amber-300 shrink-0" />
      ) : (
        <Moon className="w-4 h-4 text-indigo-600 shrink-0" />
      )}
      {variant === 'floating' && <span>{isDark ? 'Light' : 'Dark'}</span>}
    </button>
  );
};
