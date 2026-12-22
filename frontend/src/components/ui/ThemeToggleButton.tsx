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
  const label = isDark ? 'Switch to Light Mode' : 'Switch to Night Mode';

  if (variant === 'rail') {
    return (
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={label}
        title={label}
        className={cn(
          'group relative flex items-center rounded-2xl text-[#9ec4b7] hover:text-[#b8fee6] hover:bg-white/[0.08] transition-all duration-200 cursor-pointer',
          expanded ? 'w-full px-3.5 py-2.5 gap-3 justify-start' : 'w-11 h-11 mx-auto justify-center',
          className
        )}
      >
        <span className="relative flex items-center justify-center shrink-0">
          {isDark ? (
            <Sun className="w-[18px] h-[18px] transition-transform duration-300 group-hover:rotate-45 text-[#f4be96]" />
          ) : (
            <Moon className="w-[18px] h-[18px] transition-transform duration-300 group-hover:-rotate-12 text-[#b8fee6]" />
          )}
        </span>
        {expanded && (
          <span className="text-[13px] font-medium truncate">
            {isDark ? 'Light Mode' : 'Night Mode'}
          </span>
        )}
        {!expanded && (
          <span className="pointer-events-none opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-150 absolute left-[calc(100%+14px)] top-1/2 -translate-y-1/2 z-[70] whitespace-nowrap px-3 py-1.5 rounded-xl bg-[#071e18] text-[#ecf7f2] border border-[#b8fee6]/20 shadow-[0_12px_28px_rgba(0,0,0,0.45)] text-xs font-semibold">
            {isDark ? 'Light Mode' : 'Night Mode'}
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
        'inline-flex items-center justify-center gap-2 rounded-full border transition-all duration-200 cursor-pointer active:scale-95',
        'bg-white/80 hover:bg-white border-[#0b241e]/12 text-[#0b241e] shadow-[0_6px_18px_-8px_rgba(11,36,30,0.18)]',
        'dark:bg-[#0d261f]/90 dark:hover:bg-[#13362c] dark:border-[#b8fee6]/18 dark:text-[#ecf7f2]',
        variant === 'floating' ? 'px-3.5 py-2 text-xs font-semibold backdrop-blur-xl' : 'w-9 h-9',
        className
      )}
    >
      {isDark ? (
        <Sun className="w-4 h-4 text-[#f4be96] shrink-0" />
      ) : (
        <Moon className="w-4 h-4 text-[#0e362c] shrink-0" />
      )}
      {variant === 'floating' && (
        <span>{isDark ? 'Light' : 'Night'}</span>
      )}
    </button>
  );
};
