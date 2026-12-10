import React, { useEffect } from 'react';
import { BadgeCheck, ExternalLink, Film, Loader2, PlayCircle, RefreshCw, X } from 'lucide-react';
import { MovieTrailer } from '../../types';
import { Button } from '../ui';

interface TrailerPreviewModalProps {
  isOpen: boolean;
  movieName: string;
  posterSrc?: string | null;
  trailer: MovieTrailer | null;
  loading: boolean;
  error: string | null;
  onClose: () => void;
  onRetry?: () => void;
}

export const TrailerPreviewModal: React.FC<TrailerPreviewModalProps> = ({
  isOpen,
  movieName,
  posterSrc,
  trailer,
  loading,
  error,
  onClose,
  onRetry,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const fallbackSearchUrl =
    trailer?.search_url ||
    `https://www.youtube.com/results?search_query=${encodeURIComponent(`${movieName} official trailer`)}`;
  const externalYouTubeUrl = trailer?.watch_url || fallbackSearchUrl;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/90 backdrop-blur-md animate-in fade-in duration-150"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`${movieName} official trailer preview`}
    >
      <div
        className="w-full max-w-3xl rounded-2xl border border-blue-500/30 bg-gradient-to-b from-[#0d183b] via-[#09122b] to-[#050a18] shadow-[0_25px_70px_rgba(0,0,0,0.85)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 py-3.5 sm:px-5 border-b border-slate-800/90 bg-slate-950/50">
          <div className="flex items-center gap-3 min-w-0">
            {posterSrc ? (
              <img
                src={posterSrc}
                alt={movieName}
                decoding="async"
                referrerPolicy="no-referrer"
                className="w-12 h-12 rounded-md object-cover object-[50%_20%] contrast-[1.03] saturate-[1.06] ring-1 ring-inset ring-white/15 shrink-0"
              />
            ) : (
              <div className="w-12 h-12 rounded-md bg-rose-500/15 border border-rose-400/30 flex items-center justify-center text-rose-400 shrink-0">
                <Film className="w-5 h-5" />
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm sm:text-base font-bold text-white truncate">{movieName}</h3>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-rose-500/20 text-rose-300 border border-rose-400/35">
                  <PlayCircle className="w-3 h-3" />
                  Official Trailer Preview
                </span>
              </div>
              {trailer?.channel && (
                <p className="text-xs text-slate-400 truncate mt-0.5 flex items-center gap-1.5">
                  {trailer.is_verified && (
                    <span className="inline-flex items-center gap-1 text-emerald-300 font-medium shrink-0">
                      <BadgeCheck className="w-3.5 h-3.5 text-emerald-400" />
                      Verified Official
                    </span>
                  )}
                  <span className="truncate">
                    {trailer.is_verified ? '• ' : ''}
                    {trailer.channel}
                    {trailer.duration ? ` • ${trailer.duration}` : ''}
                  </span>
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close trailer preview"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 16:9 YouTube Player */}
        <div className="p-3 sm:p-4 bg-black/40">
          <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-slate-950 border border-slate-800/90 shadow-inner">
            {loading ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-slate-300">
                <Loader2 className="w-8 h-8 text-rose-400 animate-spin" />
                <div className="text-center px-4">
                  <p className="text-sm font-semibold text-white">Loading Official Trailer...</p>
                  <p className="text-xs text-slate-400 mt-0.5">Fetching YouTube preview for {movieName}</p>
                </div>
              </div>
            ) : trailer?.embed_url ? (
              <iframe
                key={trailer.video_id || trailer.embed_url}
                src={trailer.embed_url}
                title={trailer.title || `${movieName} Official Trailer`}
                className="w-full h-full border-0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
              />
            ) : (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
                <div className="w-12 h-12 rounded-full bg-rose-500/15 border border-rose-400/30 flex items-center justify-center text-rose-400">
                  <Film className="w-6 h-6" />
                </div>
                <div className="space-y-1 max-w-md">
                  <p className="text-sm font-semibold text-white">
                    {error || 'Official YouTube preview unavailable in embedded mode'}
                  </p>
                  <p className="text-xs text-slate-400">
                    You can retry or open the official trailer directly on YouTube.
                  </p>
                </div>
                <div className="flex items-center gap-2.5 flex-wrap justify-center pt-1">
                  {onRetry && (
                    <Button type="button" variant="secondary" size="sm" onClick={onRetry}>
                      <RefreshCw className="w-3.5 h-3.5" />
                      Retry
                    </Button>
                  )}
                  <a
                    href={externalYouTubeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Watch on YouTube
                  </a>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5 border-t border-slate-800/80 bg-slate-950/60 flex-wrap">
          <p className="text-xs text-slate-400 truncate max-w-full sm:max-w-[65%]">
            {trailer?.title || `YouTube Trailer Preview • ${movieName}`}
          </p>
          <div className="flex items-center gap-2 ml-auto">
            <a
              href={externalYouTubeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-300 hover:text-white border border-slate-700/80 hover:bg-slate-800/80 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Open on YouTube
            </a>
            <Button type="button" variant="secondary" size="sm" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};
