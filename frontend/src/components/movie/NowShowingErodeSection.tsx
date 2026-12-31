import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  CheckCircle2,
  Clapperboard,
  ExternalLink,
  Film,
  MapPin,
  Pencil,
  RefreshCw,
  Star,
  Ticket,
  X,
} from 'lucide-react';
import { moviesApi } from '../../lib/api';
import { NowShowingMovie } from '../../types';
import { Card } from '../ui';
import { MovieEditorModal } from './MovieEditorModal';

const LANGUAGE_FILTERS = ['All', 'Tamil', 'English', 'Hindi', 'Malayalam'];
const SEATS_ERODE_BASE = 'https://seats.movie/erode';

function getMovieSeatsUrl(movie: NowShowingMovie): string {
  const url = (movie.booking_url || movie.bookmyshow_url || '').trim();
  if (/^https:\/\/(?:www\.)?seats\.movie\//i.test(url)) return url;
  return SEATS_ERODE_BASE;
}

function formatLastSynced(iso?: string | null): string {
  if (!iso) return 'Not synced yet';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return 'Recently';
  try {
    return (
      dt.toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      }) + ' IST'
    );
  } catch {
    return dt.toLocaleString();
  }
}

export const NowShowingErodeSection: React.FC = () => {
  const [movies, setMovies] = useState<NowShowingMovie[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedLang, setSelectedLang] = useState('All');
  const [failedPosters, setFailedPosters] = useState<Record<number, boolean>>({});
  const [editingMovie, setEditingMovie] = useState<NowShowingMovie | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [scheduleLabel, setScheduleLabel] = useState<string>('Daily at 9:00 AM IST');
  const [syncing, setSyncing] = useState(false);
  const [syncBanner, setSyncBanner] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const autoSyncAttemptedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    moviesApi
      .list({ include_inactive: false })
      .then((list) => {
        if (!cancelled) setMovies(list);
      })
      .catch(() => {
        if (!cancelled) setMovies([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    moviesApi
      .tmdbStatus()
      .then(async (res) => {
        if (cancelled) return;
        if (res?.last_synced_at) setLastSyncedAt(res.last_synced_at);
        if (res?.schedule_label) setScheduleLabel(res.schedule_label);

        if (res?.is_stale && !autoSyncAttemptedRef.current) {
          autoSyncAttemptedRef.current = true;
          setSyncing(true);
          try {
            const syncRes = await moviesApi.dailySync({ force: false });
            if (cancelled) return;
            if (syncRes.last_synced_at || syncRes.synced_at) {
              setLastSyncedAt(syncRes.last_synced_at || syncRes.synced_at || null);
            }
            if (!syncRes.skipped_fresh) {
              const refreshed = await moviesApi.list({ include_inactive: false });
              if (cancelled) return;
              setMovies(refreshed);
              setFailedPosters({});
            }
          } catch {
            // Silent background fallback
          } finally {
            if (!cancelled) setSyncing(false);
          }
        }
      })
      .catch(() => {
        // Ignore status check error
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const handleSyncNow = async () => {
    if (syncing) return;
    setSyncing(true);
    setSyncBanner(null);
    try {
      const res = await moviesApi.dailySync({ force: true });
      if (res.last_synced_at || res.synced_at) {
        setLastSyncedAt(res.last_synced_at || res.synced_at || null);
      }
      const refreshed = await moviesApi.list({ include_inactive: false });
      setMovies(refreshed);
      setFailedPosters({});
      setSyncBanner({
        type: 'success',
        message: `Synced ${res.movies_found ?? refreshed.length} live movies running in Erode from seats.movie.`,
      });
    } catch (err: any) {
      const msg =
        err?.response?.data?.error ||
        err?.message ||
        'Could not sync Erode movies from seats.movie.';
      setSyncBanner({ type: 'error', message: msg });
    } finally {
      setSyncing(false);
    }
  };

  const filteredMovies = useMemo(() => {
    const active = movies.filter((m) => m.is_active);
    const byLang =
      selectedLang === 'All'
        ? active
        : active.filter((m) =>
            (m.languages || '').toLowerCase().includes(selectedLang.toLowerCase())
          );
    return [...byLang].sort((a, b) => a.display_order - b.display_order || a.title.localeCompare(b.title));
  }, [movies, selectedLang]);

  const handleSaved = (saved: NowShowingMovie) => {
    setMovies((prev) => {
      if (!saved.is_active) return prev.filter((m) => m.id !== saved.id);
      const idx = prev.findIndex((m) => m.id === saved.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = saved;
        return next;
      }
      return [...prev, saved];
    });
    setFailedPosters((prev) => ({ ...prev, [saved.id]: false }));
  };

  const handleDeleted = (deletedId: number) => {
    setMovies((prev) => prev.filter((m) => m.id !== deletedId));
  };

  return (
    <Card className="p-5">
      {/* Header Row */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-rose-500/15 border border-rose-400/30 text-rose-400 flex items-center justify-center shrink-0 mt-0.5">
            <Clapperboard className="w-4.5 h-4.5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-[16px] font-bold text-white tracking-tight">
                Movies Running in Erode
              </h3>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-rose-500/15 border border-rose-400/35 text-rose-300">
                <MapPin className="w-2.5 h-2.5" />
                seats.movie
              </span>
            </div>
            <p className="text-[11px] text-zinc-400 mt-0.5">
              Click any movie to view all Erode theaters, showtimes &amp; live seat maps on seats.movie.
            </p>
            <p className="text-[10.5px] text-zinc-500 mt-1 flex items-center gap-1.5 flex-wrap">
              <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-400" />
              <span>
                Auto-sync: {scheduleLabel} · Last synced: {formatLastSynced(lastSyncedAt)}
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <button
            type="button"
            onClick={handleSyncNow}
            disabled={syncing}
            title="Sync all live movies currently running in Erode from seats.movie"
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-semibold bg-emerald-500/12 hover:bg-emerald-500/20 disabled:opacity-50 disabled:cursor-not-allowed border border-emerald-500/35 text-emerald-700 dark:text-emerald-300 hover:text-emerald-800 dark:hover:text-emerald-200 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'Syncing...' : 'Sync Erode Movies'}
          </button>
          <a
            href={SEATS_ERODE_BASE}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-bold bg-gradient-to-r from-rose-500 to-rose-600 hover:brightness-110 text-white keep-white transition-all shadow-[0_4px_14px_rgba(244,63,94,0.3)]"
          >
            <Ticket className="w-3.5 h-3.5 keep-white" />
            All Erode Theaters
            <ExternalLink className="w-3 h-3 keep-white opacity-90" />
          </a>
        </div>
      </div>

      {/* Sync Status Banner */}
      {syncBanner && (
        <div
          role="status"
          className={`mb-3.5 px-3 py-2 rounded-xl border text-[11.5px] font-medium flex items-center justify-between gap-2 ${
            syncBanner.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
          }`}
        >
          <span className="inline-flex items-center gap-2 min-w-0">
            {syncBanner.type === 'success' ? (
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            )}
            <span className="truncate">{syncBanner.message}</span>
          </span>
          <button
            type="button"
            onClick={() => setSyncBanner(null)}
            aria-label="Dismiss sync status"
            className="p-0.5 rounded hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Language Filter Chips */}
      <div className="flex items-center justify-between gap-2.5 flex-wrap mb-4">
        <div className="flex items-center gap-1.5 flex-wrap">
          {LANGUAGE_FILTERS.map((lang) => {
            const active = selectedLang === lang;
            return (
              <button
                key={lang}
                type="button"
                onClick={() => setSelectedLang(lang)}
                className={`px-3 py-1 rounded-full text-[11px] font-semibold border transition-all cursor-pointer ${
                  active
                    ? 'bg-rose-500/90 border-rose-400/70 text-white keep-white shadow-sm'
                    : 'bg-zinc-500/[0.08] border-white/[0.1] text-zinc-300 hover:border-rose-400/40 hover:text-white'
                }`}
              >
                {lang}
              </button>
            );
          })}
        </div>

        <span className="text-[11px] text-zinc-400 font-mono tabular-nums">
          {filteredMovies.length} {filteredMovies.length === 1 ? 'movie' : 'movies'} running in Erode
        </span>
      </div>

      {/* Poster Grid — Direct Redirect to seats.movie */}
      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-4 2xl:grid-cols-8 gap-3.5">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
            <div key={i} className="space-y-2">
              <div className="v32-shimmer aspect-[2/3] w-full rounded-xl" />
              <div className="v32-shimmer h-3.5 w-4/5 rounded" />
              <div className="v32-shimmer h-2.5 w-1/2 rounded" />
            </div>
          ))}
        </div>
      ) : filteredMovies.length === 0 ? (
        <div className="py-10 text-center rounded-xl border border-dashed border-white/[0.12] bg-zinc-500/[0.04]">
          <Film className="w-8 h-8 text-zinc-500 mx-auto mb-2 opacity-60" />
          <p className="text-sm font-semibold text-white">
            No {selectedLang !== 'All' ? `${selectedLang} ` : ''}movies running in Erode right now
          </p>
          <p className="text-xs text-zinc-400 mt-1">
            Click &ldquo;Sync Erode Movies&rdquo; or open seats.movie/erode directly.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-4 2xl:grid-cols-8 gap-3.5">
          {filteredMovies.map((movie, idx) => {
            const hasPoster = Boolean(movie.poster_url) && !failedPosters[movie.id];
            const targetUrl = getMovieSeatsUrl(movie);
            return (
              <motion.a
                key={movie.id}
                href={targetUrl}
                target="_blank"
                rel="noopener noreferrer"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: Math.min(idx * 0.03, 0.24) }}
                className="group flex flex-col cursor-pointer focus:outline-none"
                title={`View all Erode theaters & live seat maps for ${movie.title} on seats.movie`}
              >
                {/* 2:3 Poster Card */}
                <div className="relative aspect-[2/3] w-full rounded-xl overflow-hidden border border-white/[0.1] bg-zinc-900 shadow-md transition-all duration-300 group-hover:-translate-y-1 group-hover:border-rose-400/55 group-hover:shadow-[0_14px_30px_rgba(244,63,94,0.22)]">
                  {hasPoster ? (
                    <img
                      src={movie.poster_url}
                      alt={movie.title}
                      loading="lazy"
                      onError={() =>
                        setFailedPosters((prev) => ({ ...prev, [movie.id]: true }))
                      }
                      className="w-full h-full object-cover object-center transition-transform duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-zinc-800 via-zinc-900 to-rose-950/60 flex flex-col items-center justify-center p-3 text-center">
                      <Film className="w-8 h-8 text-rose-400/70 mb-2" />
                      <span className="text-xs font-bold text-white leading-tight line-clamp-2">
                        {movie.title}
                      </span>
                    </div>
                  )}

                  {/* Certification Badge */}
                  {movie.certification && (
                    <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-black/75 border border-white/15 text-[9px] font-bold text-white keep-white backdrop-blur-sm">
                      {movie.certification}
                    </span>
                  )}

                  {/* Edit Shortcut (top-right on hover) */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setEditingMovie(movie);
                      setEditorOpen(true);
                    }}
                    title={`Edit ${movie.title} link`}
                    aria-label={`Edit ${movie.title}`}
                    className="absolute top-2 right-2 w-7 h-7 rounded-lg bg-black/70 hover:bg-orange-500 text-white keep-white border border-white/15 flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 transition-all cursor-pointer backdrop-blur-sm z-10"
                  >
                    <Pencil className="w-3.5 h-3.5 keep-white" />
                  </button>

                  {/* Hover Redirect Overlay */}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex items-center justify-center">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-rose-600 text-white keep-white text-[10.5px] font-bold shadow-lg transform translate-y-2 group-hover:translate-y-0 transition-transform">
                      <Ticket className="w-3 h-3 keep-white" />
                      All Theaters
                      <ExternalLink className="w-2.5 h-2.5 keep-white" />
                    </span>
                  </div>

                  {/* Rating / Likes Bar */}
                  {(movie.rating || movie.votes) && (
                    <div className="absolute inset-x-0 bottom-0 px-2 py-1.5 bg-black/82 backdrop-blur-sm flex items-center justify-between gap-1 text-[10px] font-bold text-white keep-white">
                      {movie.rating ? (
                        <span className="inline-flex items-center gap-1 shrink-0 keep-white">
                          <Star className="w-3 h-3 fill-rose-500 text-rose-500" />
                          {movie.rating}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 shrink-0 keep-white">
                          <Star className="w-3 h-3 fill-emerald-400 text-emerald-400" />
                        </span>
                      )}
                      {movie.votes && (
                        <span className="text-[9.5px] font-semibold text-zinc-200 keep-white truncate">
                          {movie.votes}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Title & Meta */}
                <div className="mt-2 px-0.5 min-w-0">
                  <p
                    className="text-[13px] font-bold text-white group-hover:text-rose-400 transition-colors truncate"
                    title={movie.title}
                  >
                    {movie.title}
                  </p>
                  {movie.genres && (
                    <p
                      className="text-[10.5px] text-zinc-400 mt-0.5 truncate"
                      title={movie.genres}
                    >
                      {movie.genres}
                    </p>
                  )}
                  <p
                    className="text-[10px] text-zinc-500 truncate"
                    title={movie.languages}
                  >
                    {movie.languages}
                  </p>
                </div>
              </motion.a>
            );
          })}
        </div>
      )}

      <p className="text-[10.5px] text-zinc-500 mt-3 pt-2.5 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-2">
        <span>
          All Erode theaters &amp; live seat maps via seats.movie · Syncs daily at 9:00 AM IST.
        </span>
        <span className="text-zinc-400">
          Click any movie poster to open live showtimes &amp; best seats.
        </span>
      </p>

      <MovieEditorModal
        isOpen={editorOpen}
        movie={editingMovie}
        onClose={() => setEditorOpen(false)}
        onSaved={handleSaved}
        onDeleted={handleDeleted}
      />
    </Card>
  );
};
