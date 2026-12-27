import React from 'react';
import { createPortal } from 'react-dom';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { Loader2 } from 'lucide-react';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Button Component
export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost';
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
    'inline-flex items-center justify-center font-semibold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/60 disabled:pointer-events-none disabled:opacity-50 rounded-xl cursor-pointer';

  const variants = {
    primary:
      'bg-gradient-to-b from-[#fb923c] to-[#ea580c] hover:from-[#fdba74] hover:to-[#f97316] text-white shadow-[0_6px_18px_rgba(234,88,12,0.32)] ring-1 ring-white/20 active:scale-[0.98]',
    secondary:
      'v32-btn-secondary bg-white/[0.08] hover:bg-white/[0.14] text-zinc-100 border border-white/[0.14] backdrop-blur-md',
    outline:
      'v32-btn-outline border border-white/[0.14] bg-white/[0.03] text-zinc-200 hover:bg-white/[0.08] hover:border-orange-400/45 hover:text-white backdrop-blur-sm',
    danger:
      'bg-gradient-to-b from-[#dc5a47] to-[#b83b2a] hover:from-[#e46956] hover:to-[#c94533] text-white shadow-[0_6px_18px_rgba(184,59,42,0.32)] ring-1 ring-white/15',
    ghost:
      'text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06]',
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

// Card Component
export const Card: React.FC<{
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
  title?: string;
}> = ({ children, className, onClick, title }) => (
  <div
    onClick={onClick}
    title={title}
    className={cn(
      'v32-card bg-[#18191d]/55 backdrop-blur-xl border border-white/[0.11] rounded-2xl p-5 shadow-[0_14px_36px_-14px_rgba(0,0,0,0.68)] transition-all duration-200',
      className
    )}
  >
    {children}
  </div>
);

// Badge Component
export const Badge: React.FC<{
  children: React.ReactNode;
  variant?: 'blue' | 'emerald' | 'amber' | 'rose' | 'slate' | 'purple';
  className?: string;
}> = ({ children, variant = 'amber', className }) => {
  const variants = {
    blue: 'bg-sky-500/12 text-sky-400 border-sky-500/25',
    emerald: 'bg-emerald-500/12 text-emerald-400 border-emerald-500/25',
    amber: 'bg-amber-500/14 text-amber-400 border-amber-500/28',
    rose: 'bg-rose-500/12 text-rose-400 border-rose-500/25',
    slate: 'bg-zinc-700/35 text-zinc-300 border-zinc-600/35',
    purple: 'bg-orange-500/12 text-orange-300 border-orange-500/25',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border whitespace-nowrap shrink-0',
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

export const Input: React.FC<InputProps> = ({
  label,
  error,
  helperText,
  className,
  id,
  ...props
}) => {
  const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);

  return (
    <div className="w-full space-y-1.5">
      {label && (
        <label
          htmlFor={inputId}
          className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400"
        >
          {label}
        </label>
      )}
      <input
        id={inputId}
        className={cn(
          'v32-input w-full px-3.5 py-2.5 bg-white/[0.04] border border-white/[0.12] rounded-xl text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-orange-500/60 focus:ring-2 focus:ring-orange-500/20 backdrop-blur-md transition-all',
          error && 'border-rose-500 focus:border-rose-500 focus:ring-rose-500/25',
          className
        )}
        {...props}
      />
      {error && <p className="text-xs text-rose-400 font-medium">{error}</p>}
      {helperText && !error && <p className="text-xs text-zinc-400">{helperText}</p>}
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
  if (!isOpen || typeof document === 'undefined') return null;

  const widths = {
    sm: 'max-w-sm',
    md: 'max-w-md',
    lg: 'max-w-lg',
    xl: 'max-w-2xl',
  };

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/55 backdrop-blur-lg animate-in fade-in duration-200 overflow-y-auto">
      <div
        className={cn(
          'v32-modal mobile-sheet-enter w-full max-h-[92dvh] sm:max-h-[90dvh] flex flex-col bg-[#13141a]/80 backdrop-blur-2xl border border-white/[0.16] rounded-t-[26px] rounded-b-none sm:rounded-2xl shadow-[0_28px_72px_rgba(0,0,0,0.82)] relative overflow-hidden sm:my-auto pb-safe sm:pb-0',
          widths[maxWidth]
        )}
      >
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0 relative z-10">
          <span className="w-10 h-1 rounded-full bg-zinc-500/40" aria-hidden="true" />
        </div>
        <div className="absolute top-0 left-0 right-0 h-24 bg-gradient-to-b from-orange-500/[0.08] to-transparent pointer-events-none" />

        <div className="flex items-start justify-between gap-3 px-4 py-3 sm:px-6 sm:pt-5 sm:pb-3.5 border-b border-white/[0.07] relative shrink-0">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-white tracking-tight break-words">
              {title}
            </h3>
            {description && <p className="text-xs text-zinc-400 mt-0.5">{description}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="text-zinc-400 hover:text-white p-1.5 rounded-lg hover:bg-white/[0.08] transition-colors cursor-pointer shrink-0"
          >
            ✕
          </button>
        </div>
        <div className="px-4 py-4 sm:px-6 sm:py-5 overflow-y-auto overscroll-contain relative flex-1 min-h-0">
          {children}
        </div>
      </div>
    </div>,
    document.body
  );
};

// Loading Skeleton
export const Skeleton: React.FC<{ className?: string }> = ({ className }) => (
  <div className={cn('v32-shimmer rounded-xl', className)} />
);

export { CategoryCombobox } from './CategoryCombobox';
export { DepartmentCombobox } from './DepartmentCombobox';
export { ConfirmModal } from './ConfirmModal';
export type { ConfirmModalProps } from './ConfirmModal';
export { Pagination } from './Pagination';
export type { PaginationProps } from './Pagination';
export { PollLoadingScreen } from './PollLoadingScreen';
export type { PollLoadingScreenProps } from './PollLoadingScreen';
export { ThemeToggleButton } from './ThemeToggleButton';
