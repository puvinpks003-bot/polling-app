import React from 'react';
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
  const base = "inline-flex items-center justify-center font-semibold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:pointer-events-none disabled:opacity-50 rounded-xl cursor-pointer";
  
  const variants = {
    primary: "bg-gradient-to-r from-blue-600 via-blue-500 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white shadow-[0_6px_20px_rgba(37,99,235,0.35)] ring-1 ring-white/15 active:scale-[0.98]",
    secondary: "bg-slate-900/80 hover:bg-slate-800/90 text-slate-100 border border-blue-400/20 hover:border-blue-400/40",
    outline: "border border-blue-400/25 bg-slate-950/50 text-slate-200 hover:bg-white/[0.06] hover:border-blue-400/45 hover:text-white",
    danger: "bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 text-white shadow-[0_6px_18px_rgba(225,29,72,0.35)] ring-1 ring-white/10",
    ghost: "text-slate-400 hover:text-slate-100 hover:bg-white/[0.06]",
  };

  const sizes = {
    sm: "h-8 px-3 text-xs gap-1.5",
    md: "h-10 px-4 text-sm gap-2",
    lg: "h-12 px-6 text-base gap-2.5",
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
export const Card: React.FC<{ children: React.ReactNode; className?: string; onClick?: () => void; title?: string }> = ({ children, className, onClick, title }) => (
  <div onClick={onClick} title={title} className={cn("bg-[#0a132e]/85 border border-blue-400/20 rounded-2xl p-5 shadow-[0_12px_32px_rgba(2,6,23,0.55)] backdrop-blur-xl", className)}>
    {children}
  </div>
);

// Badge Component
export const Badge: React.FC<{
  children: React.ReactNode;
  variant?: 'blue' | 'emerald' | 'amber' | 'rose' | 'slate' | 'purple';
  className?: string;
}> = ({ children, variant = 'blue', className }) => {
  const variants = {
    blue: "bg-blue-500/10 text-blue-400 border-blue-500/20",
    emerald: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
    amber: "bg-amber-500/10 text-amber-400 border-amber-500/20",
    rose: "bg-rose-500/10 text-rose-400 border-rose-500/20",
    slate: "bg-slate-800 text-slate-300 border-slate-700",
    purple: "bg-purple-500/10 text-purple-400 border-purple-500/20",
  };

  return (
    <span className={cn("inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border", variants[variant], className)}>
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
        <label htmlFor={inputId} className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
          {label}
        </label>
      )}
      <input
        id={inputId}
        className={cn(
          "w-full px-3.5 py-2.5 bg-slate-950/75 border border-blue-400/20 rounded-xl text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-400/60 focus:ring-2 focus:ring-blue-500/25 transition-all",
          error && "border-rose-500 focus:border-rose-500 focus:ring-rose-500/25",
          className
        )}
        {...props}
      />
      {error && <p className="text-xs text-rose-400 font-medium">{error}</p>}
      {helperText && !error && <p className="text-xs text-slate-400">{helperText}</p>}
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
    sm: "max-w-sm",
    md: "max-w-md",
    lg: "max-w-lg",
    xl: "max-w-2xl",
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#020617]/85 backdrop-blur-md animate-in fade-in duration-200 overflow-y-auto">
      <div
        className={cn(
          "w-full max-h-[90dvh] flex flex-col bg-gradient-to-b from-[#0b1536] to-[#060b1d] border border-blue-400/25 rounded-2xl shadow-[0_24px_64px_rgba(2,6,23,0.9)] relative overflow-hidden animate-in zoom-in-95 duration-150 my-auto",
          widths[maxWidth]
        )}
      >
        {/* Subtle Ambient Top Glow */}
        <div className="absolute top-0 left-0 right-0 h-28 bg-gradient-to-b from-blue-500/15 via-purple-500/5 to-transparent pointer-events-none" />

        <div className="flex items-start justify-between gap-3 px-4 py-3.5 sm:px-6 sm:pt-5 sm:pb-3.5 border-b border-blue-400/15 relative shrink-0">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-white tracking-tight break-words">{title}</h3>
            {description && <p className="text-xs text-slate-400 mt-0.5">{description}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800/80 transition-colors cursor-pointer shrink-0"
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
  <div className={cn("animate-pulse bg-slate-800/60 rounded-md", className)} />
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

