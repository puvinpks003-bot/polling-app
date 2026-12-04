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
  xs: 'w-8 h-5 rounded',
  sm: 'w-11 h-7 rounded-md',
  md: 'w-14 h-9 sm:w-16 sm:h-10 rounded-lg',
  lg: 'w-16 h-10 sm:w-20 sm:h-12 rounded-xl',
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
        'overflow-hidden shrink-0 border shadow-sm bg-slate-900',
        SIZE_CLASSES[size],
        isWinner
          ? 'border-amber-400/70 shadow-amber-500/20'
          : isSelected
          ? 'border-blue-400/70 shadow-blue-500/20'
          : 'border-white/10',
        className
      )}
    >
      <img
        src={src}
        alt={alt}
        onError={onError}
        loading="lazy"
        referrerPolicy="no-referrer"
        className="w-full h-full object-cover object-[50%_15%]"
      />
    </div>
  );
};
