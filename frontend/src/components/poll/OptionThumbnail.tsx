import React from 'react';
import { cn } from '../ui';

interface OptionThumbnailProps {
  src?: string | null;
  alt: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  isWinner?: boolean;
  isSelected?: boolean;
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
  onError,
  className,
}) => {
  if (!src) return null;

  return (
    <div
      className={cn(
        'relative overflow-hidden shrink-0 shadow-sm bg-slate-900 ring-1 ring-inset',
        SIZE_CLASSES[size],
        isWinner
          ? 'ring-amber-400/80 shadow-amber-500/20'
          : isSelected
          ? 'ring-blue-400/80 shadow-blue-500/20'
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
        className="w-full h-full object-cover object-[50%_20%] contrast-[1.03] saturate-[1.06]"
      />
    </div>
  );
};
