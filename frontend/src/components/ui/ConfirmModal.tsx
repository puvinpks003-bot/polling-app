import React from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, Trash2, Play, CheckCircle2, X, Loader2 } from 'lucide-react';

export interface ConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  description: string;
  confirmText?: string;
  cancelText?: string;
  variant?: 'danger' | 'warning' | 'primary' | 'success';
  itemName?: string;
  itemBadge?: string;
  infoCallout?: string;
  isLoading?: boolean;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  variant = 'warning',
  itemName,
  itemBadge,
  infoCallout,
  isLoading = false,
}) => {
  if (!isOpen || typeof document === 'undefined') return null;

  const variantStyles = {
    warning: {
      glow: 'from-amber-500/15 via-amber-500/5 to-transparent',
      iconBox: 'bg-amber-500/15 text-amber-400 border border-amber-500/30 shadow-lg shadow-amber-500/10',
      btn: 'bg-amber-600 hover:bg-amber-500 text-white shadow-md shadow-amber-600/25 active:bg-amber-700',
      icon: <AlertCircle className="w-6 h-6" />,
      callout: 'bg-amber-500/10 border-amber-500/20 text-amber-300',
    },
    danger: {
      glow: 'from-rose-500/15 via-rose-500/5 to-transparent',
      iconBox: 'bg-rose-500/15 text-rose-400 border border-rose-500/30 shadow-lg shadow-rose-500/10',
      btn: 'bg-rose-600 hover:bg-rose-500 text-white shadow-md shadow-rose-600/25 active:bg-rose-700',
      icon: <Trash2 className="w-6 h-6" />,
      callout: 'bg-rose-500/10 border-rose-500/20 text-rose-300',
    },
    primary: {
      glow: 'from-orange-500/15 via-amber-500/5 to-transparent',
      iconBox: 'bg-amber-500/14 text-amber-500 border border-amber-500/30',
      btn: 'bg-gradient-to-b from-[#fb923c] to-[#ea580c] hover:from-[#fdba74] hover:to-[#f97316] text-white keep-white shadow-md shadow-orange-500/25',
      icon: <Play className="w-6 h-6" />,
      callout: 'bg-amber-500/10 border-amber-500/25 text-amber-500',
    },
    success: {
      glow: 'from-emerald-500/15 via-emerald-500/5 to-transparent',
      iconBox: 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 shadow-lg shadow-emerald-500/10',
      btn: 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-md shadow-emerald-600/25 active:bg-emerald-700',
      icon: <CheckCircle2 className="w-6 h-6" />,
      callout: 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300',
    },
  };

  const style = variantStyles[variant];

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/55 backdrop-blur-lg animate-in fade-in duration-200 overflow-y-auto">
      <div className="v32-modal mobile-sheet-enter w-full max-w-md max-h-[92dvh] sm:max-h-[90dvh] flex flex-col bg-[#13141a]/80 backdrop-blur-2xl border border-white/[0.16] rounded-t-[26px] rounded-b-none sm:rounded-2xl shadow-[0_28px_72px_rgba(0,0,0,0.82)] relative overflow-hidden sm:my-auto pb-safe sm:pb-0">
        <div className="sm:hidden flex justify-center pt-2.5 pb-0.5 shrink-0 relative z-10">
          <span className="w-10 h-1 rounded-full bg-zinc-500/40" aria-hidden="true" />
        </div>
        {/* Subtle Ambient Radial Glow */}
        <div className={`absolute top-0 left-0 right-0 h-32 bg-gradient-to-b ${style.glow} pointer-events-none`} />

        {/* Modal Header & Scrollable Body */}
        <div className="p-5 sm:p-6 relative overflow-y-auto overscroll-contain flex-1 min-h-0">
          <button
            type="button"
            onClick={onClose}
            disabled={isLoading}
            className="absolute right-5 top-5 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex items-start gap-4">
            <div className={`p-3 rounded-2xl shrink-0 ${style.iconBox}`}>
              {style.icon}
            </div>
            <div className="space-y-1 pr-6">
              <h3 className="text-lg font-bold text-white tracking-tight">{title}</h3>
              <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">{description}</p>
            </div>
          </div>

          {/* Target Item Name Display */}
          {itemName && (
            <div className="mt-4 p-3 bg-white/[0.04] backdrop-blur-md rounded-xl border border-white/[0.1] flex items-center justify-between gap-2">
              <span className="text-xs text-slate-400 font-medium truncate">
                Target: <strong className="text-white">{itemName}</strong>
              </span>
              {itemBadge && (
                <span className="px-2 py-0.5 rounded-md text-[10px] uppercase font-mono font-bold bg-slate-800 text-slate-300 border border-slate-700 shrink-0">
                  {itemBadge}
                </span>
              )}
            </div>
          )}

          {/* Info Callout */}
          {infoCallout && (
            <div className={`mt-3 p-3 rounded-xl border text-xs leading-relaxed ${style.callout}`}>
              {infoCallout}
            </div>
          )}
        </div>

        {/* Modal Actions */}
        <div className="p-4 px-5 sm:px-6 bg-zinc-500/[0.05] border-t border-white/[0.08] flex flex-wrap items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={isLoading}
            className="v32-btn-secondary px-4 py-2 rounded-xl text-xs font-semibold text-zinc-300 hover:text-white bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.14] backdrop-blur-md transition-colors cursor-pointer disabled:opacity-50"
          >
            {cancelText}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isLoading}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer disabled:opacity-60 ${style.btn}`}
          >
            {isLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{confirmText}</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
