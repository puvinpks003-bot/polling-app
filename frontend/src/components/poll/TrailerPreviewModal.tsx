import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { BadgeCheck, ExternalLink, Film, Loader2, PlayCircle, RefreshCw, X } from 'lucide-react';
import { MovieTrailer } from '../../types';
import { Button } from '../ui';
import { OptionThumbnail } from './OptionThumbnail';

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

const IPV4_LITERAL_RE = /^(?:\d{1,3}\.){3}\d{1,3}$/;
const YOUTUBE_EMBED_RE = /^https:\/\/(?:www\.)?youtube(?:-nocookie)?\.com\/embed\/[A-Za-z0-9_-]{11}(?:\?.*)?$/;
const YOUTUBE_EXTERNAL_RE = /^https:\/\/(?:www\.)?youtube\.com\/(?:watch\?v=[A-Za-z0-9_-]{11}|results\?search_query=)/;

function getSafeOriginState(): {
  isIpLiteral: boolean;
  isLoopbackIp: boolean;
  localhostUrl: string | null;
  hostname: string;
} {
  if (typeof window === 'undefined') {
    return { isIpLiteral: false, isLoopbackIp: false, localhostUrl: null, hostname: '' };
  }
  const hostname = window.location.hostname;
  const isLoopbackIp = hostname === '127.0.0.1' || hostname === '::1' || hostname === '[::1]';
  const isIpLiteral = isLoopbackIp || IPV4_LITERAL_RE.test(hostname);
  const localhostUrl = isLoopbackIp
    ? `${window.location.protocol}//localhost${window.location.port ? `:${window.location.port}` : ''}${window.location.pathname}${window.location.search}${window.location.hash}`
    : null;
  return { isIpLiteral, isLoopbackIp, localhostUrl, hostname };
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

  if (!isOpen || typeof document === 'undefined') return null;

  const fallbackSearchUrl =
    trailer?.search_url && YOUTUBE_EXTERNAL_RE.test(trailer.search_url)
      ? trailer.search_url
      : `https://www.youtube.com/results?search_query=${encodeURIComponent(`${movieName} official trailer`)}`;
  const externalYouTubeUrl =
    trailer?.watch_url && YOUTUBE_EXTERNAL_RE.test(trailer.watch_url)
      ? trailer.watch_url
      : fallbackSearchUrl;
  const safeEmbedUrl =
    trailer?.embed_url && YOUTUBE_EMBED_RE.test(trailer.embed_url) ? trailer.embed_url : null;
  const { isIpLiteral, isLoopbackIp, localhostUrl, hostname } = getSafeOriginState();

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-2.5 sm:p-5 bg-black/80 backdrop-blur-md animate-in fade-in duration-150 overflow-y-auto"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`${movieName} official trailer preview`}
    >
      <div
        className="v32-modal w-full max-w-3xl max-h-[92dvh] flex flex-col rounded-2xl border border-orange-500/25 bg-[#18191d] shadow-[0_25px_70px_rgba(0,0,0,0.85)] overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2.5 px-3.5 py-3 sm:px-5 sm:py-3.5 border-b border-white/[0.08] bg-zinc-500/[0.05] shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            {posterSrc ? (
              <OptionThumbnail src={posterSrc} alt={movieName} size="sm" />
            ) : (
              <div className="w-11 h-11 rounded-md bg-rose-500/15 border border-rose-400/30 flex items-center justify-center text-rose-400 shrink-0">
                <Film className="w-5 h-5" />
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                <h3 className="text-sm sm:text-base font-bold text-white truncate max-w-[190px] sm:max-w-none">{movieName}</h3>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] sm:text-[10px] font-bold uppercase tracking-wider bg-rose-500/15 text-rose-500 border border-rose-500/30 shrink-0">
                  <PlayCircle className="w-3 h-3" />
                  <span className="hidden sm:inline">Official Trailer Preview</span>
                  <span className="sm:hidden">Official Trailer</span>
                </span>
              </div>
              {trailer?.channel && (
                <p className="text-[11px] sm:text-xs text-zinc-400 truncate mt-0.5 flex items-center gap-1.5">
                  {trailer.is_verified && (
                    <span className="inline-flex items-center gap-0.5 text-emerald-500 font-medium shrink-0">
                      <BadgeCheck className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Verified Official</span>
                      <span className="sm:hidden">Official</span>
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
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-500/15 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Full-Width 16:9 YouTube Player (stays true black in both Light & Dark modes) */}
        <div className="p-0 sm:p-4 bg-black">
          <div className="relative w-full aspect-video sm:rounded-xl overflow-hidden bg-black">
            {loading ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-zinc-200 bg-black">
                <Loader2 className="w-8 h-8 text-rose-400 animate-spin" />
                <div className="text-center px-4">
                  <p className="text-sm font-semibold text-white keep-white">Loading Official Trailer...</p>
                  <p className="text-xs text-zinc-400 mt-0.5">Fetching YouTube preview for {movieName}</p>
                </div>
              </div>
            ) : safeEmbedUrl && isIpLiteral ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-5 text-center bg-black overflow-hidden">
                {posterSrc && (
                  <img
                    src={posterSrc}
                    alt=""
                    aria-hidden="true"
                    className="absolute inset-0 w-full h-full object-cover opacity-20 blur-xl scale-110 pointer-events-none"
                  />
                )}
                <div className="relative z-10 flex flex-col items-center gap-3 max-w-md">
                  <div className="w-12 h-12 rounded-full bg-rose-500/15 border border-rose-400/35 flex items-center justify-center text-rose-400">
                    <PlayCircle className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-white keep-white">
                      Inline YouTube preview requires a hostname
                    </p>
                    <p className="text-xs text-zinc-300 leading-relaxed">
                      YouTube blocks embedded trailers when the app is opened via an IP address ({hostname}).
                      {isLoopbackIp
                        ? ' Switch to localhost to watch inline, or open the verified trailer on YouTube.'
                        : ' Open the verified official trailer directly on YouTube.'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5 flex-wrap justify-center pt-1">
                    {isLoopbackIp && localhostUrl && (
                      <a
                        href={localhostUrl}
                        className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg text-xs font-semibold bg-gradient-to-b from-[#fb923c] to-[#ea580c] hover:brightness-110 text-white keep-white transition-all shadow-sm"
                      >
                        <RefreshCw className="w-3.5 h-3.5 keep-white" />
                        Open on localhost
                      </a>
                    )}
                    <a
                      href={externalYouTubeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white keep-white transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5 keep-white" />
                      Watch on YouTube
                    </a>
                  </div>
                </div>
              </div>
            ) : safeEmbedUrl ? (
              <iframe
                key={trailer?.video_id || safeEmbedUrl}
                src={safeEmbedUrl}
                title={trailer?.title || `${movieName} Official Trailer`}
                className="absolute inset-0 w-full h-full border-0 block bg-black"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
              />
            ) : (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-5 text-center bg-black">
                <div className="w-12 h-12 rounded-full bg-rose-500/15 border border-rose-400/30 flex items-center justify-center text-rose-400">
                  <Film className="w-6 h-6" />
                </div>
                <div className="space-y-1 max-w-md">
                  <p className="text-sm font-semibold text-white keep-white">
                    {error || 'Official YouTube preview unavailable in embedded mode'}
                  </p>
                  <p className="text-xs text-zinc-400">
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
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white keep-white transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5 keep-white" />
                    Watch on YouTube
                  </a>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-3.5 py-3 sm:px-5 border-t border-white/[0.08] bg-zinc-500/[0.04] shrink-0">
          <p className="text-[11px] sm:text-xs text-zinc-400 truncate max-w-full sm:max-w-[60%]">
            {trailer?.title || `YouTube Trailer Preview • ${movieName}`}
          </p>
          <div className="flex items-center justify-end gap-2 w-full sm:w-auto">
            <a
              href={externalYouTubeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="v32-btn-secondary inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-lg text-xs font-semibold text-zinc-200 border border-white/[0.1] hover:border-orange-500/40 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Open on YouTube</span>
            </a>
            <Button type="button" variant="secondary" size="sm" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
