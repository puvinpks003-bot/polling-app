import React, { useState } from 'react';
import { ZoomIn } from 'lucide-react';
import { cn } from '../ui';
import { ImagePreviewModal } from './ImagePreviewModal';

interface OptionThumbnailProps {
  src?: string | null;
  alt: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  isWinner?: boolean;
  isSelected?: boolean;
  previewable?: boolean;
  onError?: () => void;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<OptionThumbnailProps['size']>, string> = {
  xs: 'w-9 h-9 rounded',
  sm: 'w-12 h-12 rounded-md',
  md: 'w-12 h-12 sm:w-14 sm:h-14 rounded-md',
  lg: 'w-14 h-14 sm:w-16 sm:h-16 rounded-lg',
};

export const OptionThumbnail: React.FC<OptionThumbnailProps> = ({
  src,
  alt,
  size = 'md',
  isWinner = false,
  isSelected = false,
  previewable = true,
  onError,
  className,
}) => {
  const [previewOpen, setPreviewOpen] = useState(false);

  if (!src) return null;

  const openPreview = (e: React.MouseEvent | React.KeyboardEvent) => {
    if (!previewable) return;
    e.preventDefault();
    e.stopPropagation();
    setPreviewOpen(true);
  };

  return (
    <>
      <div
        role={previewable ? 'button' : undefined}
        tabIndex={previewable ? 0 : undefined}
        aria-label={previewable ? `Preview ${alt} image` : undefined}
        title={previewable ? `Click to preview ${alt}` : undefined}
        onClick={previewable ? openPreview : undefined}
        onKeyDown={
          previewable
            ? (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  openPreview(e);
                }
              }
            : undefined
        }
        className={cn(
          'group/thumb relative overflow-hidden shrink-0 shadow-sm bg-slate-900 ring-1 ring-inset transition-all',
          SIZE_CLASSES[size],
          previewable && 'cursor-zoom-in hover:ring-orange-400/80 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-400',
          isWinner
            ? 'ring-amber-400/80 shadow-amber-500/20'
            : isSelected
            ? 'ring-orange-400/80 shadow-orange-500/20'
            : 'ring-white/15',
          className
        )}
      >
        <img
          src={src}
          alt={alt}
          onError={onError}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-[50%_20%] contrast-[1.03] saturate-[1.06] transition-transform duration-200 group-hover/thumb:scale-105"
        />
        {previewable && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/50 opacity-0 group-hover/thumb:opacity-100 transition-opacity duration-150"
          >
            <ZoomIn className="w-4 h-4 text-white keep-white drop-shadow" />
          </span>
        )}
      </div>

      {previewable && previewOpen && (
        <ImagePreviewModal
          isOpen={previewOpen}
          src={src}
          alt={alt}
          onClose={() => setPreviewOpen(false)}
        />
      )}
    </>
  );
};
