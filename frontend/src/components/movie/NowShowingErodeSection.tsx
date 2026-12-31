import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  Building2,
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
const BMS_ERODE_BASE = 'https://in.bookmyshow.com/explore/movies-erode';

const BAYESIAN_MIN_VOTES = 1000;
const BAYESIAN_BASE_RATING = 7.0;

function parseNumericRating(rating?: string): number {
  const match = (rating || '').match(/(\d+(?:\.\d+)?)/);
  return match ? parseFloat(match[1]) : 0;
}

function parseNumericVotes(votes?: string): number {
  const cleaned = (votes || '').replace(/[,+]/g, '').trim().toUpperCase();
  const match = cleaned.match(/(\d+(?:\.\d+)?)\s*([KM]?)/);
  if (!match) return 0;
  const num = parseFloat(match[1]);
  if (match[2] === 'M') return num * 1_000_000;
  if (match[2] === 'K') return num * 1_000;
  return num;
}

/**
 * IMDb-style Bayesian weighted score combining rating (R) and vote count (v)
 * so high ratings with very few votes (e.g., 10/10 with 5 votes) don't outrank
 * widely voted top movies (e.g., 9.7/10 with 59.9K+ votes).
 */
function computeWeightedScore(rating: number, votes: number): number {
  if (rating <= 0) return -1;
  return (
    (votes / (votes + BAYESIAN_MIN_VOTES)) * rating +
    (BAYESIAN_MIN_VOTES / (votes + BAYESIAN_MIN_VOTES)) * BAYESIAN_BASE_RATING
  );
}

type ErodeFilterMode = 'erode' | 'showtimes' | 'unverified';

function hasVerifiedErodeListing(movie: NowShowingMovie): boolean {
  const url = movie.bookmyshow_url || '';
  const hasExactBmsUrl = /bookmyshow\.com\/movies\/[^/]+\/[^/]+\/buytickets\//i.test(url);
  return hasExactBmsUrl || (movie.theater_count ?? 0) > 0;
}

function formatLastSynced(iso?: string | null): string {
  if (!iso) return 'Not synced yet';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return 'Recently';
  try {
    return dt.toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }) + ' IST';
  } catch {
    return dt.toLocaleString();
  }
}

export const NowShowingErodeSection: React.FC = () => {
  const navigate = useNavigate();
  const [movies, setMovies] = useState<NowShowingMovie[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedLang, setSelectedLang] = useState('All');
  const [erodeMode, setErodeMode] = useState<ErodeFilterMode>('showtimes');
  const [failedPosters, setFailedPosters] = useState<Record<number, boolean>>({});
  const [editingMovie, setEditingMovie] = useState<NowShowingMovie | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [tmdbConfigured, setTmdbConfigured] = useState<boolean | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [scheduleLabel, setScheduleLabel] = useState<string>('Daily at 6:00 AM IST');
  const [syncingTmdb, setSyncingTmdb] = useState(false);
  const [syncBanner, setSyncBanner] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const autoSyncAttemptedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    moviesApi
      .list({ include_inactive: true })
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
        const configured = Boolean(res?.configured);
        setTmdbConfigured(configured);
        if (res?.last_synced_at) setLastSyncedAt(res.last_synced_at);
        if (res?.schedule_label) setScheduleLabel(res.schedule_label);

        // Automatic daily fallback: if no sync has run in the last 24 hours,
        // trigger one idempotent background refresh automatically.
        if (configured && res?.is_stale && !autoSyncAttemptedRef.current) {
          autoSyncAttemptedRef.current = true;
          setSyncingTmdb(true);
          try {
            const syncRes = await moviesApi.dailySync({ max_add: 10, force: false });
            if (cancelled) return;
            if (syncRes.last_synced_at || syncRes.synced_at) {
              setLastSyncedAt(syncRes.last_synced_at || syncRes.synced_at || null);
            }
            if (!syncRes.skipped_fresh && (syncRes.updated > 0 || syncRes.created > 0 || (syncRes.showtimes_upserted ?? 0) > 0)) {
              const refreshed = await moviesApi.list({ include_inactive: true });
              if (cancelled) return;
              setMovies(refreshed);
              setFailedPosters({});
              const showtimeNote = syncRes.showtimes_upserted
                ? ` · ${syncRes.showtimes_upserted} live Erode showtimes updated`
                : '';
              setSyncBanner({
                type: 'success',
                message: `Daily auto-sync updated ${syncRes.updated} movies · ${syncRes.created} added${showtimeNote}.`,
              });
            }
          } catch {
            // Silent fallback on background auto-sync failure
          } finally {
            if (!cancelled) setSyncingTmdb(false);
          }
        }
      })
      .catch(() => {
        if (!cancelled) setTmdbConfigured(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSyncTmdb = async () => {
    if (syncingTmdb) return;
    setSyncingTmdb(true);
    setSyncBanner(null);
    try {
      const res = await moviesApi.syncTmdb(10);
      if (res.synced_at) setLastSyncedAt(res.synced_at);
      const refreshed = await moviesApi.list({ include_inactive: true });
      setMovies(refreshed);
      setFailedPosters({});
      setSyncBanner({
        type: 'success',
        message: `Updated ${res.updated} Erode movies from TMDB · ${res.created} new India-wide releases saved to Unverified (hidden until confirmed in Erode theaters).`,
      });
    } catch (err: any) {
      const msg =
        err?.response?.data?.error ||
        err?.message ||
        'Could not sync movies from TMDB.';
      setSyncBanner({ type: 'error', message: msg });
    } finally {
      setSyncingTmdb(false);
    }
  };

  const modeCounts = useMemo(() => {
    let erode = 0;
    let showtimes = 0;
    let unverified = 0;
    for (const m of movies) {
      const verified = hasVerifiedErodeListing(m);
      const hasShowtimes = (m.theater_count ?? 0) > 0;
      if (m.is_active && verified) erode += 1;
      if (m.is_active && hasShowtimes) showtimes += 1;
      if (!m.is_active || !verified) unverified += 1;
    }
    return { erode, showtimes, unverified };
  }, [movies]);

  const filteredMovies = useMemo(() => {
    const byMode = movies.filter((m) => {
      const verified = hasVerifiedErodeListing(m);
      const hasShowtimes = (m.theater_count ?? 0) > 0;
      if (erodeMode === 'showtimes') return m.is_active && hasShowtimes;
      if (erodeMode === 'unverified') return !m.is_active || !verified;
      return m.is_active && verified;
    });

    const base =
      selectedLang === 'All'
        ? byMode
        : byMode.filter((m) =>
            (m.languages || '').toLowerCase().includes(selectedLang.toLowerCase())
          );

    return [...base].sort((a, b) => {
      const aRating = parseNumericRating(a.rating);
      const bRating = parseNumericRating(b.rating);
      const aVotes = parseNumericVotes(a.votes);
      const bVotes = parseNumericVotes(b.votes);

      const scoreDiff =
        computeWeightedScore(bRating, bVotes) - computeWeightedScore(aRating, aVotes);
      if (scoreDiff !== 0) return scoreDiff;

      const votesDiff = bVotes - aVotes;
      if (votesDiff !== 0) return votesDiff;

      const ratingDiff = bRating - aRating;
      if (ratingDiff !== 0) return ratingDiff;

      return a.title.localeCompare(b.title);
    });
  }, [movies, selectedLang, erodeMode]);

  const bmsBrowseUrl =
    selectedLang === 'All'
      ? `${BMS_ERODE_BASE}?languages=tamil`
      : `${BMS_ERODE_BASE}?languages=${selectedLang.toLowerCase()}`;

  const handleSaved = (saved: NowShowingMovie) => {
    setMovies((prev) => {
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
          <div className="w-9 h-9 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400 flex items-center justify-center shrink-0 mt-0.5">
            <Clapperboard className="w-4.5 h-4.5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-[16px] font-bold text-white tracking-tight">
                Movies Running in Erode
              </h3>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-rose-500/14 border border-rose-500/30 text-rose-400">
                <MapPin className="w-2.5 h-2.5" />
                BookMyShow
              </span>
            </div>
            <p className="text-[11px] text-zinc-400 mt-0.5">
              Click any movie poster to open its title card, Erode theaters &amp; BookMyShow ticket booking.
            </p>
            <p className="text-[10.5px] text-zinc-500 mt-1 flex items-center gap-1.5 flex-wrap">
              <span
                className={`inline-block w-1.5 h-1.5 rounded-full ${
                  tmdbConfigured === true
                    ? 'bg-emerald-400'
                    : tmdbConfigured === false
                    ? 'bg-amber-400'
                    : 'bg-zinc-500'
                }`}
              />
              {tmdbConfigured === false ? (
                <span>Auto-sync paused · Configure TMDB_API_KEY on the server to enable daily updates</span>
              ) : (
                <span>
                  Auto-sync: {scheduleLabel} · Last synced: {formatLastSynced(lastSyncedAt)}
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <button
            type="button"
            onClick={handleSyncTmdb}
            disabled={syncingTmdb || tmdbConfigured === false}
            title={
              tmdbConfigured === false
                ? 'Configure TMDB_API_KEY in backend/.env to enable live sync'
                : 'Fetch latest India Now Playing movies from TMDB without overwriting BookMyShow links'
            }
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-semibold bg-emerald-500/12 hover:bg-emerald-500/20 disabled:opacity-50 disabled:cursor-not-allowed border border-emerald-500/35 text-emerald-300 hover:text-emerald-200 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncingTmdb ? 'animate-spin' : ''}`} />
            {syncingTmdb ? 'Syncing...' : 'Sync Live TMDB'}
          </button>
          <a
            href={bmsBrowseUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-bold bg-gradient-to-r from-rose-500 to-rose-600 hover:brightness-110 text-white keep-white transition-all shadow-[0_4px_14px_rgba(244,63,94,0.3)]"
          >
            <Ticket className="w-3.5 h-3.5 keep-white" />
            Browse Erode
            <ExternalLink className="w-3 h-3 keep-white opacity-90" />
          </a>
        </div>
      </div>

      {/* TMDB Sync Status Banner */}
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

      {/* Erode Verification + Language Filter Chips */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 mb-4">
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

        <div className="flex items-center gap-1.5 flex-wrap sm:ml-auto">
          <button
            type="button"
            onClick={() => setErodeMode('erode')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10.5px] font-semibold border transition-all cursor-pointer ${
              erodeMode === 'erode'
                ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                : 'bg-zinc-500/[0.06] border-white/[0.1] text-zinc-400 hover:text-zinc-200 hover:border-white/20'
            }`}
          >
            <MapPin className="w-2.5 h-2.5" />
            In Erode ({modeCounts.erode})
          </button>
          <button
            type="button"
            onClick={() => setErodeMode('showtimes')}
            title="Show only movies with verified Erode theater showtimes saved"
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10.5px] font-semibold border transition-all cursor-pointer ${
              erodeMode === 'showtimes'
                ? 'bg-orange-500/20 border-orange-400/50 text-orange-300'
                : 'bg-zinc-500/[0.06] border-white/[0.1] text-zinc-400 hover:text-zinc-200 hover:border-white/20'
            }`}
          >
            <Building2 className="w-2.5 h-2.5" />
            With Theaters ({modeCounts.showtimes})
          </button>
          {modeCounts.unverified > 0 && (
            <button
              type="button"
              onClick={() => setErodeMode('unverified')}
              title="Review India-wide TMDB movies not yet verified in Erode theaters"
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10.5px] font-semibold border transition-all cursor-pointer ${
                erodeMode === 'unverified'
                  ? 'bg-zinc-500/30 border-zinc-400/50 text-zinc-100'
                  : 'bg-zinc-500/[0.06] border-white/[0.08] text-zinc-500 hover:text-zinc-300 hover:border-white/20'
              }`}
            >
              Unverified ({modeCounts.unverified})
            </button>
          )}
          <span className="text-[10.5px] text-zinc-500 font-mono tabular-nums pl-1">
            {filteredMovies.length} {filteredMovies.length === 1 ? 'movie' : 'movies'}
          </span>
        </div>
      </div>

      {/* Poster Grid */}
      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-7 gap-3.5">
          {[0, 1, 2, 3, 4, 5, 6].map((i) => (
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
            No {selectedLang !== 'All' ? `${selectedLang} ` : ''}movies listed yet
          </p>
          <p className="text-xs text-zinc-400 mt-1">
            Add movies running in Erode or browse live listings directly on BookMyShow.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-7 gap-3.5">
          {filteredMovies.map((movie, idx) => {
            const hasPoster = Boolean(movie.poster_url) && !failedPosters[movie.id];
            return (
              <motion.div
                key={movie.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: Math.min(idx * 0.03, 0.24) }}
                onClick={() => navigate(`/admin/movies/${movie.id}`)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    navigate(`/admin/movies/${movie.id}`);
                  }
                }}
                className="group flex flex-col cursor-pointer focus:outline-none"
              >
                {/* 2:3 Poster Card */}
                <div className="relative aspect-[2/3] w-full rounded-xl overflow-hidden border border-white/[0.1] bg-zinc-900 shadow-md transition-all duration-300 group-hover:-translate-y-1 group-hover:border-rose-400/50 group-hover:shadow-[0_14px_30px_rgba(244,63,94,0.22)]">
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

                  {/* Top Badges */}
                  {movie.is_promoted && (
                    <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-rose-600/95 text-[8.5px] font-black uppercase tracking-wider text-white keep-white shadow">
                      Promoted
                    </span>
                  )}

                  {/* Verified Erode Theater Count Badge */}
                  {(movie.theater_count ?? 0) > 0 && (
                    <span className="absolute bottom-8 left-2 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-600/92 text-[8.5px] font-bold tracking-wide text-white keep-white shadow backdrop-blur-sm">
                      <Building2 className="w-2.5 h-2.5 keep-white" />
                      {movie.theater_count} {movie.theater_count === 1 ? 'Theater' : 'Theaters'}
                    </span>
                  )}

                  {/* Unverified Badge (only visible in Unverified tab) */}
                  {erodeMode === 'unverified' && (
                    <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-zinc-800/90 border border-white/20 text-[8.5px] font-bold uppercase tracking-wider text-zinc-200 keep-white shadow">
                      Not in Erode
                    </span>
                  )}

                  {/* Edit Shortcut (top-left on hover) */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setEditingMovie(movie);
                      setEditorOpen(true);
                    }}
                    title={`Edit ${movie.title} or BookMyShow link`}
                    aria-label={`Edit ${movie.title}`}
                    className="absolute top-2 left-2 w-7 h-7 rounded-lg bg-black/70 hover:bg-orange-500 text-white keep-white border border-white/15 flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 transition-all cursor-pointer backdrop-blur-sm z-10"
                  >
                    <Pencil className="w-3.5 h-3.5 keep-white" />
                  </button>

                  {/* Hover Book Tickets Overlay */}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex items-center justify-center">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-rose-600 text-white keep-white text-[11px] font-bold shadow-lg transform translate-y-2 group-hover:translate-y-0 transition-transform">
                      <Ticket className="w-3 h-3 keep-white" />
                      Book Tickets
                    </span>
                  </div>

                  {/* BookMyShow-style Rating Bar */}
                  {(movie.rating || movie.votes) && (
                    <div className="absolute inset-x-0 bottom-0 px-2 py-1.5 bg-black/82 backdrop-blur-sm flex items-center justify-between gap-1 text-[10px] font-bold text-white keep-white">
                      {movie.rating && (
                        <span className="inline-flex items-center gap-1 shrink-0 keep-white">
                          <Star className="w-3 h-3 fill-rose-500 text-rose-500" />
                          {movie.rating}
                        </span>
                      )}
                      {movie.votes && (
                        <span className="text-[9.5px] font-semibold text-zinc-200 keep-white truncate">
                          {movie.votes} Votes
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
                  {movie.certification && (
                    <p className="text-[10.5px] text-zinc-400 mt-0.5 font-medium">
                      {movie.certification}
                    </p>
                  )}
                  <p
                    className="text-[10.5px] text-zinc-500 truncate"
                    title={movie.languages}
                  >
                    {movie.languages}
                  </p>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      <p className="text-[10.5px] text-zinc-500 mt-3 pt-2.5 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-2">
        <span>
          Only movies verified in Erode theaters (District &amp; BookMyShow) are shown by default · Daily sync refreshes live Erode showtimes and TMDB metadata.
        </span>
        <span className="text-zinc-400">
          Hover any card &amp; click the pencil icon to paste its exact BookMyShow link.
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
