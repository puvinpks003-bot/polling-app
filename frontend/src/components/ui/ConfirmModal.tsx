import React from 'react';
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
  if (!isOpen) return null;

  const variantStyles = {
    warning: {
      glow: 'from-amber-400/20 via-amber-400/5 to-transparent',
      iconBox: 'bg-amber-100 text-amber-700 border border-amber-300 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
      btn: 'bg-amber-600 hover:bg-amber-500 text-white shadow-md shadow-amber-600/25',
      icon: <AlertCircle className="w-6 h-6" />,
      callout: 'bg-amber-50 border-amber-200 text-amber-800 dark:bg-amber-500/10 dark:border-amber-500/20 dark:text-amber-300',
    },
    danger: {
      glow: 'from-rose-400/20 via-rose-400/5 to-transparent',
      iconBox: 'bg-rose-100 text-rose-700 border border-rose-300 dark:bg-rose-500/15 dark:text-rose-400 dark:border-rose-500/30',
      btn: 'bg-rose-600 hover:bg-rose-500 text-white shadow-md shadow-rose-600/25',
      icon: <Trash2 className="w-6 h-6" />,
      callout: 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-500/10 dark:border-rose-500/20 dark:text-rose-300',
    },
    primary: {
      glow: 'from-[#b8fee6]/40 via-[#b8fee6]/10 to-transparent dark:from-[#5cd4ab]/18',
      iconBox: 'bg-[#d8f7ea] text-[#0e5a42] border border-[#28a97d]/30 dark:bg-[#9ef5d8]/15 dark:text-[#9ef5d8] dark:border-[#9ef5d8]/30',
      btn: 'bg-[#0e3229] hover:bg-[#164539] text-[#ecf7f2] dark:bg-[#b8fee6] dark:hover:bg-[#d0ffef] dark:text-[#061e18]',
      icon: <Play className="w-6 h-6" />,
      callout: 'bg-[#e7f7f0] border-[#28a97d]/25 text-[#0e5a42] dark:bg-[#9ef5d8]/10 dark:border-[#9ef5d8]/20 dark:text-[#9ef5d8]',
    },
    success: {
      glow: 'from-emerald-400/20 via-emerald-400/5 to-transparent',
      iconBox: 'bg-emerald-100 text-emerald-700 border border-emerald-300 dark:bg-emerald-500/15 dark:text-emerald-400 dark:border-emerald-500/30',
      btn: 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-md shadow-emerald-600/25',
      icon: <CheckCircle2 className="w-6 h-6" />,
      callout: 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-500/10 dark:border-emerald-500/20 dark:text-emerald-300',
    },
  };

  const style = variantStyles[variant];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#051813]/60 dark:bg-[#020b09]/80 backdrop-blur-md animate-in fade-in duration-200 overflow-y-auto">
      <div className="w-full max-w-md max-h-[90dvh] flex flex-col rounded-3xl bg-[#f7faf8] border border-[#0b241e]/12 shadow-[0_28px_72px_-16px_rgba(7,30,24,0.35)] dark:bg-gradient-to-b dark:from-[#0e2a22] dark:to-[#071813] dark:border-[#b8fee6]/18 dark:shadow-[0_28px_72px_rgba(0,0,0,0.85)] relative overflow-hidden animate-in zoom-in-95 duration-200 my-auto">
        <div className={`absolute top-0 left-0 right-0 h-32 bg-gradient-to-b ${style.glow} pointer-events-none`} />

        <div className="p-5 sm:p-6 relative overflow-y-auto overscroll-contain flex-1 min-h-0">
          <button
            type="button"
            onClick={onClose}
            disabled={isLoading}
            className="absolute right-5 top-5 p-1.5 rounded-xl text-[#546d64] dark:text-[#8eb0a5] hover:text-[#0b241e] dark:hover:text-white hover:bg-[#0b241e]/[0.06] dark:hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex items-start gap-4">
            <div className={`p-3 rounded-2xl shrink-0 ${style.iconBox}`}>
              {style.icon}
            </div>
            <div className="space-y-1 pr-6">
              <h3 className="text-lg font-extrabold text-[#0b241e] dark:text-white tracking-tight">{title}</h3>
              <p className="text-xs sm:text-sm text-[#546d64] dark:text-[#8eb0a5] leading-relaxed">{description}</p>
            </div>
          </div>

          {itemName && (
            <div className="mt-4 p-3 rounded-xl bg-white/90 dark:bg-[#061813]/85 border border-[#0b241e]/10 dark:border-[#b8fee6]/14 flex items-center justify-between gap-2">
              <span className="text-xs text-[#546d64] dark:text-[#8eb0a5] font-medium truncate">
                Target: <strong className="text-[#0b241e] dark:text-white">{itemName}</strong>
              </span>
              {itemBadge && (
                <span className="px-2 py-0.5 rounded-md text-[10px] uppercase font-mono font-bold bg-[#e6f0ec] dark:bg-[#13332a] text-[#0b241e] dark:text-[#b8fee6] border border-[#0b241e]/10 dark:border-[#b8fee6]/20 shrink-0">
                  {itemBadge}
                </span>
              )}
            </div>
          )}

          {infoCallout && (
            <div className={`mt-3 p-3 rounded-xl border text-xs leading-relaxed ${style.callout}`}>
              {infoCallout}
            </div>
          )}
        </div>

        <div className="p-4 px-5 sm:px-6 bg-[#eef4f1] dark:bg-[#061611] border-t border-[#0b241e]/10 dark:border-[#b8fee6]/12 flex flex-wrap items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={isLoading}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-[#3f574f] dark:text-[#a8c7bc] hover:text-[#0b241e] dark:hover:text-white bg-white/85 dark:bg-[#0e2a22] hover:bg-white dark:hover:bg-[#153c31] border border-[#0b241e]/12 dark:border-[#b8fee6]/16 transition-colors cursor-pointer disabled:opacity-50"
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
    </div>
  );
};
