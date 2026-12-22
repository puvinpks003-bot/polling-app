import React from 'react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { Loader2 } from 'lucide-react';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Button Component
export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost' | 'peach';
  size?: 'sm' | 'md' | 'lg';
  isLoading?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  children,
  className,
  variant = 'primary',
  size = 'md',
  isLoading = false,
  disabled,
  ...props
}) => {
  const base =
    'inline-flex items-center justify-center font-semibold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#28a97d] dark:focus-visible:ring-[#9ef5d8] disabled:pointer-events-none disabled:opacity-50 rounded-xl cursor-pointer active:scale-[0.98]';

  const variants = {
    primary:
      'bg-[#0e3229] hover:bg-[#164539] text-[#ecf7f2] shadow-[0_8px_22px_-8px_rgba(11,36,30,0.45)] dark:bg-[#b8fee6] dark:hover:bg-[#d0ffef] dark:text-[#061e18] dark:shadow-[0_0_22px_-6px_rgba(184,254,230,0.5)]',
    peach:
      'bg-[#f4be96] hover:bg-[#f7cda9] text-[#0c261f] shadow-[0_8px_22px_-10px_rgba(180,108,60,0.45)]',
    secondary:
      'bg-[#e7f1ed] hover:bg-[#d9eae3] text-[#0b241e] border border-[#0b241e]/10 dark:bg-[#102d25] dark:hover:bg-[#163c32] dark:text-[#e6f5ef] dark:border-[#b8fee6]/16',
    outline:
      'border border-[#0b241e]/15 bg-white/70 text-[#0b241e] hover:bg-white hover:border-[#28a97d]/45 dark:border-[#b8fee6]/20 dark:bg-[#0a211b]/60 dark:text-[#dceee7] dark:hover:bg-[#12332a] dark:hover:border-[#9ef5d8]/45',
    danger:
      'bg-rose-600 hover:bg-rose-500 text-white shadow-[0_8px_20px_-8px_rgba(225,29,72,0.45)]',
    ghost:
      'text-[#49625a] hover:text-[#0b241e] hover:bg-[#0b241e]/[0.06] dark:text-[#92b4a8] dark:hover:text-[#ecf7f2] dark:hover:bg-white/[0.07]',
  };

  const sizes = {
    sm: 'h-8 px-3 text-xs gap-1.5',
    md: 'h-10 px-4 text-sm gap-2',
    lg: 'h-12 px-6 text-base gap-2.5',
  };

  return (
    <button
      className={cn(base, variants[variant], sizes[size], className)}
      disabled={disabled || isLoading}
      {...props}
    >
      {isLoading && <Loader2 className="w-4 h-4 animate-spin text-current" />}
      {children}
    </button>
  );
};

// Card Component (Frosted botanical white in Light / Deep emerald glass in Night)
export const Card: React.FC<{
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
  title?: string;
}> = ({ children, className, onClick, title }) => (
  <div
    onClick={onClick}
    title={title}
    className={cn('botanical-card rounded-[22px] p-5 transition-all duration-200', className)}
  >
    {children}
  </div>
);

// Badge Component
export const Badge: React.FC<{
  children: React.ReactNode;
  variant?: 'blue' | 'emerald' | 'amber' | 'rose' | 'slate' | 'purple' | 'peach';
  className?: string;
}> = ({ children, variant = 'emerald', className }) => {
  const variants = {
    emerald:
      'bg-[#d8f7ea] text-[#0e5a42] border-[#28a97d]/25 dark:bg-[#9ef5d8]/14 dark:text-[#9ef5d8] dark:border-[#9ef5d8]/28',
    blue:
      'bg-[#d5eaf5] text-[#174f6d] border-[#2c7fa8]/20 dark:bg-sky-400/14 dark:text-sky-300 dark:border-sky-400/28',
    amber:
      'bg-[#fbe8cf] text-[#7c4913] border-[#d9913b]/25 dark:bg-amber-400/14 dark:text-amber-300 dark:border-amber-400/28',
    peach:
      'bg-[#fce2d4] text-[#7d3b1c] border-[#df8f65]/25 dark:bg-[#f4be96]/16 dark:text-[#f4be96] dark:border-[#f4be96]/28',
    rose:
      'bg-rose-100 text-rose-800 border-rose-300/60 dark:bg-rose-500/14 dark:text-rose-300 dark:border-rose-400/28',
    slate:
      'bg-[#e8eeeb] text-[#3f574f] border-[#0b241e]/10 dark:bg-[#132e26] dark:text-[#9ec0b4] dark:border-[#b8fee6]/14',
    purple:
      'bg-violet-100 text-violet-800 border-violet-300/50 dark:bg-violet-400/14 dark:text-violet-300 dark:border-violet-400/28',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border',
        variants[variant],
        className
      )}
    >
      {children}
    </span>
  );
};

// Input Component
export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  helperText?: string;
}

export const Input: React.FC<InputProps> = ({ label, error, helperText, className, id, ...props }) => {
  const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);

  return (
    <div className="w-full space-y-1.5">
      {label && (
        <label
          htmlFor={inputId}
          className="block text-xs font-bold uppercase tracking-wider text-[#3a544b] dark:text-[#9ec2b6]"
        >
          {label}
        </label>
      )}
      <input
        id={inputId}
        className={cn(
          'w-full px-3.5 py-2.5 rounded-xl text-sm transition-all',
          'bg-white/90 border border-[#0b241e]/14 text-[#0b241e] placeholder:text-[#789088] focus:outline-none focus:border-[#28a97d] focus:ring-2 focus:ring-[#28a97d]/20',
          'dark:bg-[#071a15]/85 dark:border-[#b8fee6]/16 dark:text-[#ecf7f2] dark:placeholder:text-[#688a7e] dark:focus:border-[#9ef5d8] dark:focus:ring-[#9ef5d8]/20',
          error && 'border-rose-500 focus:border-rose-500 focus:ring-rose-500/25',
          className
        )}
        {...props}
      />
      {error && <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">{error}</p>}
      {helperText && !error && <p className="text-xs text-[#5d766d] dark:text-[#7ea094]">{helperText}</p>}
    </div>
  );
};

// Modal Dialog Component
export const Modal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl';
}> = ({ isOpen, onClose, title, description, children, maxWidth = 'md' }) => {
  if (!isOpen) return null;

  const widths = {
    sm: 'max-w-sm',
    md: 'max-w-md',
    lg: 'max-w-lg',
    xl: 'max-w-2xl',
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#051813]/60 dark:bg-[#020b09]/80 backdrop-blur-md animate-in fade-in duration-200 overflow-y-auto">
      <div
        className={cn(
          'w-full max-h-[90dvh] flex flex-col rounded-3xl relative overflow-hidden animate-in zoom-in-95 duration-150 my-auto',
          'bg-[#f7faf8] border border-[#0b241e]/12 shadow-[0_28px_72px_-16px_rgba(7,30,24,0.35)]',
          'dark:bg-gradient-to-b dark:from-[#0e2a22] dark:to-[#071813] dark:border-[#b8fee6]/18 dark:shadow-[0_28px_72px_rgba(0,0,0,0.85)]',
          widths[maxWidth]
        )}
      >
        {/* Subtle Ambient Mint Top Glow */}
        <div className="absolute top-0 left-0 right-0 h-28 bg-gradient-to-b from-[#b8fee6]/35 via-[#b8fee6]/8 to-transparent dark:from-[#5ed9b0]/14 dark:via-transparent pointer-events-none" />

        <div className="flex items-start justify-between gap-3 px-4 py-3.5 sm:px-6 sm:pt-5 sm:pb-3.5 border-b border-[#0b241e]/10 dark:border-[#b8fee6]/12 relative shrink-0">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-extrabold text-[#0b241e] dark:text-white tracking-tight break-words">
              {title}
            </h3>
            {description && (
              <p className="text-xs text-[#546d64] dark:text-[#8eb0a5] mt-0.5">{description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="text-[#546d64] dark:text-[#8eb0a5] hover:text-[#0b241e] dark:hover:text-white p-1.5 rounded-xl hover:bg-[#0b241e]/[0.06] dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          >
            ✕
          </button>
        </div>
        <div className="px-4 py-4 sm:px-6 sm:py-5 overflow-y-auto overscroll-contain relative flex-1 min-h-0">
          {children}
        </div>
      </div>
    </div>
  );
};

// Loading Skeleton
export const Skeleton: React.FC<{ className?: string }> = ({ className }) => (
  <div className={cn('animate-pulse bg-[#d7e5df] dark:bg-[#14352b] rounded-lg', className)} />
);

export { CategoryCombobox } from './CategoryCombobox';
export { DepartmentCombobox } from './DepartmentCombobox';
export { ConfirmModal } from './ConfirmModal';
export type { ConfirmModalProps } from './ConfirmModal';
export { Pagination } from './Pagination';
export type { PaginationProps } from './Pagination';
export { PollLoadingScreen, SGOneMark } from './PollLoadingScreen';
export type { PollLoadingScreenProps } from './PollLoadingScreen';
export { ThemeToggleButton } from './ThemeToggleButton';
