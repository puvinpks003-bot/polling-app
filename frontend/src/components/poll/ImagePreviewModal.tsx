import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ExternalLink, Image as ImageIcon, X, ZoomIn, ZoomOut } from 'lucide-react';

interface ImagePreviewModalProps {
  isOpen: boolean;
  src: string;
  alt: string;
  onClose: () => void;
}

const ImagePreviewDialog: React.FC<Omit<ImagePreviewModalProps, 'isOpen'>> = ({
  src,
  alt,
  onClose,
}) => {
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopImmediatePropagation();
        e.stopPropagation();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [onClose]);

  const isExternalUrl = /^https?:\/\//i.test(src);

  const handleBackdropClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    onClose();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6 bg-slate-950/90 backdrop-blur-md animate-in fade-in duration-150"
      onClick={handleBackdropClick}
      onKeyDown={(e) => e.stopPropagation()}
      role="dialog"
      aria-modal="true"
      aria-label={`${alt} image preview`}
    >
      <div
        className="w-full max-w-2xl max-h-[90dvh] flex flex-col rounded-3xl border border-[#b8fee6]/20 bg-gradient-to-b from-[#0e2d24] via-[#091f1a] to-[#051410] shadow-[0_25px_70px_rgba(0,0,0,0.85)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5 border-b border-[#b8fee6]/12 bg-[#061813]/70 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#b8fee6]/14 border border-[#b8fee6]/25 flex items-center justify-center text-[#b8fee6] shrink-0">
              <ImageIcon className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-white truncate">{alt}</h3>
              <p className="text-[11px] text-slate-400">Image Preview</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setZoomed((prev) => !prev)}
              className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800/80 transition-colors cursor-pointer"
              title={zoomed ? 'Fit to screen' : 'Zoom in'}
              aria-label={zoomed ? 'Fit image to screen' : 'Zoom in on image'}
            >
              {zoomed ? <ZoomOut className="w-4 h-4" /> : <ZoomIn className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onClose();
              }}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors cursor-pointer"
              aria-label="Close image preview"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Image Stage */}
        <div className="relative flex-1 min-h-0 overflow-auto flex items-center justify-center p-4 sm:p-6 bg-[#04110e]">
          <img
            src={src}
            alt={alt}
            decoding="async"
            referrerPolicy="no-referrer"
            onClick={() => setZoomed((prev) => !prev)}
            className={`rounded-xl shadow-2xl ring-1 ring-white/15 object-contain transition-transform duration-200 select-none ${
              zoomed
                ? 'max-w-none max-h-none scale-110 sm:scale-125 cursor-zoom-out'
                : 'max-w-full max-h-[65dvh] w-auto h-auto cursor-zoom-in'
            }`}
          />
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5 border-t border-slate-800/90 bg-slate-950/60 text-xs shrink-0">
          <span className="text-slate-400">Click image to {zoomed ? 'fit screen' : 'zoom'}</span>
          <div className="flex items-center gap-2">
            {isExternalUrl && (
              <a
                href={src}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-sky-300 border border-blue-400/25 transition-colors font-medium"
              >
                <span>Open Original</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onClose();
              }}
              className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-semibold transition-colors cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};

/**
 * Full-screen portal lightbox for inspecting an option thumbnail or poster image at high clarity.
 */
export const ImagePreviewModal: React.FC<ImagePreviewModalProps> = ({
  isOpen,
  src,
  alt,
  onClose,
}) => {
  if (!isOpen || !src || typeof document === 'undefined') return null;
  return <ImagePreviewDialog src={src} alt={alt} onClose={onClose} />;
};
