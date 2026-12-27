import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

interface ThemeToggleButtonProps {
  variant?: 'rail' | 'header' | 'floating' | 'segmented';
  expanded?: boolean;
  className?: string;
}

export const ThemeToggleButton: React.FC<ThemeToggleButtonProps> = ({
  variant = 'header',
  expanded = false,
  className,
}) => {
  const { isDark, setTheme, toggleTheme } = useTheme();
  const label = isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode';

  if (variant === 'segmented') {
    return (
      <div
        role="group"
        aria-label="Color theme"
        className={cn(
          'theme-toggle-segmented inline-flex items-center p-0.5 rounded-full border backdrop-blur-md transition-colors',
          isDark
            ? 'bg-white/[0.06] border-white/[0.14]'
            : 'bg-white/55 border-white/75 shadow-[inset_0_1px_0_rgba(255,255,255,0.85)]',
          className
        )}
      >
        <button
          type="button"
          onClick={() => setTheme('light')}
          aria-label="Light mode"
          aria-pressed={!isDark}
          title="Light mode"
          className={cn(
            'w-7 h-7 rounded-full flex items-center justify-center transition-all duration-200 cursor-pointer',
            !isDark
              ? 'bg-gradient-to-br from-[#fb923c] to-[#ea580c] text-white shadow-[0_2px_10px_rgba(249,115,22,0.45)]'
              : 'text-zinc-200/80 hover:text-amber-300'
          )}
        >
          <Sun className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setTheme('dark')}
          aria-label="Dark mode"
          aria-pressed={isDark}
          title="Dark mode"
          className={cn(
            'w-7 h-7 rounded-full flex items-center justify-center transition-all duration-200 cursor-pointer',
            isDark
              ? 'bg-gradient-to-br from-[#fb923c] to-[#ea580c] text-white shadow-[0_2px_10px_rgba(249,115,22,0.45)]'
              : 'text-zinc-600 hover:text-zinc-900'
          )}
        >
          <Moon className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  if (variant === 'rail') {
    return (
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={label}
        title={label}
        className={cn(
          'v32-pill-btn group relative flex items-center rounded-xl transition-all duration-200 cursor-pointer',
          expanded ? 'w-full px-3 py-2 gap-2.5 justify-start' : 'w-10 h-10 mx-auto justify-center',
          className
        )}
      >
        <span className="relative flex items-center justify-center shrink-0">
          {isDark ? (
            <Sun className="w-4 h-4 text-amber-400 transition-transform duration-300 group-hover:rotate-45" />
          ) : (
            <Moon className="w-4 h-4 text-amber-600 transition-transform duration-300 group-hover:-rotate-12" />
          )}
        </span>
        {expanded && (
          <span className="text-[12px] font-semibold truncate">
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
        'theme-toggle-btn inline-flex items-center justify-center gap-2 rounded-full border backdrop-blur-xl transition-all duration-200 cursor-pointer active:scale-95',
        isDark
          ? 'bg-white/[0.08] hover:bg-white/[0.14] border-white/[0.14] hover:border-amber-500/40 text-zinc-200'
          : 'bg-white/60 hover:bg-white/80 border-white/75 hover:border-orange-300 text-zinc-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_8px_20px_-8px_rgba(68,42,18,0.2)]',
        variant === 'floating' ? 'px-3.5 py-2 text-xs font-semibold backdrop-blur-xl' : 'w-9 h-9',
        className
      )}
    >
      {isDark ? (
        <Sun className="w-4 h-4 text-amber-400 shrink-0" />
      ) : (
        <Moon className="w-4 h-4 text-orange-600 shrink-0" />
      )}
      {variant === 'floating' && <span>{isDark ? 'Light' : 'Dark'}</span>}
    </button>
  );
};
