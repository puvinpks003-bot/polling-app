import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Clock,
  ExternalLink,
  Film,
  MapPin,
  Pencil,
  PlayCircle,
  Plus,
  Smartphone,
  Sparkles,
  Star,
  Ticket,
  UtensilsCrossed,
  Vote,
} from 'lucide-react';
import { moviesApi, pollApi } from '../../lib/api';
import { MovieShowtime, MovieTrailer, NowShowingMovie } from '../../types';
import { Button, Card, PollLoadingScreen } from '../../components/ui';
import { TrailerPreviewModal } from '../../components/poll/TrailerPreviewModal';
import { MovieEditorModal } from '../../components/movie/MovieEditorModal';
import { ShowtimeEditorModal } from '../../components/movie/ShowtimeEditorModal';

// Real Erode theater images already bundled in the project
import sriSakthiCinemas from '../../assets/theaters/sri_sakthi_cinemas.jpeg';
import annapooraniTheater from '../../assets/theaters/annapoorani_theater.jpeg';
import annaTheater from '../../assets/theaters/anna_theater.jpeg';
import sangeethaTheater from '../../assets/theaters/sangeetha_theater.jpeg';

function getTheaterThumbnail(name: string): string | null {
  const n = name.toLowerCase();
  if (n.includes('sakthi')) return sriSakthiCinemas;
  if (n.includes('annapoorani')) return annapooraniTheater;
  if (n.includes('anna')) return annaTheater;
  if (n.includes('sangeetha')) return sangeethaTheater;
  return null;
}

function getTheaterMonogram(name: string): string {
  return name
    .replace(/[^A-Za-z0-9\s]/g, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');
}

function formatDateTab(isoDate: string): { weekday: string; day: string; month: string } {
  const dt = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return { weekday: '', day: isoDate, month: '' };
  return {
    weekday: dt.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase(),
    day: dt.toLocaleDateString('en-US', { day: '2-digit' }),
    month: dt.toLocaleDateString('en-US', { month: 'short' }).toUpperCase(),
  };
}

function getShowtimePillClasses(availability: MovieShowtime['availability']): string {
  switch (availability) {
    case 'fast_filling':
      return 'border-amber-400/70 bg-amber-500/[0.08] text-amber-300 hover:bg-amber-500 hover:text-zinc-950';
    case 'almost_full':
      return 'border-rose-400/70 bg-rose-500/[0.08] text-rose-300 hover:bg-rose-500 hover:text-white';
    case 'sold_out':
      return 'border-white/[0.12] bg-zinc-500/[0.08] text-zinc-400 hover:border-zinc-400/40 hover:text-zinc-200';
    case 'available':
    default:
      return 'border-emerald-400/70 bg-emerald-500/[0.08] text-emerald-300 hover:bg-emerald-500 hover:text-zinc-950';
  }
}

export const MovieBookingPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [movie, setMovie] = useState<NowShowingMovie | null>(null);
  const [loading, setLoading] = useState(true);
  const [posterFailed, setPosterFailed] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [showtimeEditorOpen, setShowtimeEditorOpen] = useState(false);
  const [editingShowtime, setEditingShowtime] = useState<MovieShowtime | null>(null);

  // Trailer preview modal state (reuses existing secure TrailerPreviewModal!)
  const [trailerOpen, setTrailerOpen] = useState(false);
  const [trailerLoading, setTrailerLoading] = useState(false);
  const [trailerError, setTrailerError] = useState<string | null>(null);
  const [trailerData, setTrailerData] = useState<MovieTrailer | null>(null);

  useEffect(() => {
    const movieId = Number(id);
    if (!movieId) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    moviesApi
      .get(movieId)
      .then((res) => {
        if (!cancelled) {
          setMovie(res);
          setPosterFailed(false);
        }
      })
      .catch(() => {
        if (!cancelled) setMovie(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  const allShowtimes = useMemo(() => movie?.showtimes || [], [movie?.showtimes]);

  const availableDates = useMemo(() => {
    return Array.from(new Set(allShowtimes.map((s) => s.show_date))).sort();
  }, [allShowtimes]);

  const activeDate =
    selectedDate && availableDates.includes(selectedDate)
      ? selectedDate
      : availableDates[0] || '';

  const groupedTheaters = useMemo(() => {
    const map = new Map<
      string,
      {
        theater_name: string;
        theater_area: string;
        is_non_cancellable: boolean;
        has_m_ticket: boolean;
        has_food: boolean;
        shows: MovieShowtime[];
      }
    >();
    allShowtimes
      .filter((s) => !activeDate || s.show_date === activeDate)
      .forEach((show) => {
        const existing = map.get(show.theater_name);
        if (existing) {
          existing.shows.push(show);
          existing.has_m_ticket = existing.has_m_ticket || show.has_m_ticket;
          existing.has_food = existing.has_food || show.has_food;
        } else {
          map.set(show.theater_name, {
            theater_name: show.theater_name,
            theater_area: show.theater_area,
            is_non_cancellable: show.is_non_cancellable,
            has_m_ticket: show.has_m_ticket,
            has_food: show.has_food,
            shows: [show],
          });
        }
      });
    return Array.from(map.values());
  }, [allShowtimes, activeDate]);

  const handleOpenTrailer = async () => {
    if (!movie) return;
    setTrailerOpen(true);
    if (trailerData && trailerData.movie === movie.title) return;
    setTrailerLoading(true);
    setTrailerError(null);
    try {
      const res = await pollApi.resolveTrailer(movie.title);
      setTrailerData(res);
    } catch {
      setTrailerError('Could not load official YouTube preview right now.');
    } finally {
      setTrailerLoading(false);
    }
  };

  const handleShowtimeSaved = (saved: MovieShowtime) => {
    setMovie((prev) => {
      if (!prev) return prev;
      const list = prev.showtimes ? [...prev.showtimes] : [];
      const idx = list.findIndex((s) => s.id === saved.id);
      if (idx >= 0) list[idx] = saved;
      else list.push(saved);
      list.sort(
        (a, b) =>
          a.show_date.localeCompare(b.show_date) ||
          a.theater_name.localeCompare(b.theater_name) ||
          a.display_order - b.display_order
      );
      return { ...prev, showtimes: list };
    });
    setSelectedDate(saved.show_date);
  };

  const handleShowtimeDeleted = (deletedId: number) => {
    setMovie((prev) =>
      prev ? { ...prev, showtimes: (prev.showtimes || []).filter((s) => s.id !== deletedId) } : prev
    );
  };

  if (loading) {
    return <PollLoadingScreen title="Loading title card..." subtitle="Preparing BookMyShow Erode details" />;
  }

  if (!movie) {
    return (
      <Card className="p-10 text-center space-y-3">
        <Film className="w-10 h-10 text-zinc-500 mx-auto" />
        <h2 className="text-lg font-bold text-white">Movie not found</h2>
        <p className="text-xs text-zinc-400">
          This movie may have been removed from the Erode listings.
        </p>
        <div className="pt-2">
          <Button variant="secondary" size="sm" onClick={() => navigate('/admin')}>
            <ArrowLeft className="w-4 h-4" />
            Back to Dashboard
          </Button>
        </div>
      </Card>
    );
  }

  const languagesList = (movie.languages || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const genresList = (movie.genres || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const baseBookingUrl =
    movie.booking_url && /^https:\/\/(?:in\.)?bookmyshow\.com\//i.test(movie.booking_url)
      ? movie.booking_url
      : 'https://in.bookmyshow.com/explore/movies-erode?languages=tamil';

  const buildDatedBookingUrl = (url: string, isoDate?: string): string => {
    const match = url.match(/^(https:\/\/(?:in\.)?bookmyshow\.com\/movies\/[^/]+\/[^/]+\/buytickets\/(ET\d+))(?:\/\d{8})?(?:\?.*)?$/i);
    if (!match) return url;
    const base = match[1];
    const etCode = match[2];
    const dateSlug = (isoDate || '').replace(/-/g, '');
    const primaryLang = languagesList[0]?.toLowerCase() || '';
    const params = new URLSearchParams();
    params.set('etCodes', etCode);
    if (primaryLang) params.set('language', primaryLang);
    return dateSlug && /^\d{8}$/.test(dateSlug)
      ? `${base}/${dateSlug}?${params.toString()}`
      : `${base}?${params.toString()}`;
  };

  const safeBookingUrl = buildDatedBookingUrl(baseBookingUrl, activeDate);

  return (
    <div className="space-y-5">
      {/* Top Action Bar */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <button
          type="button"
          onClick={() => navigate('/admin')}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-zinc-500/10 hover:bg-orange-500/15 border border-white/[0.1] hover:border-orange-500/40 text-xs font-semibold text-zinc-200 hover:text-orange-400 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Dashboard
        </button>

        <button
          type="button"
          onClick={() => setEditorOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-zinc-500/10 hover:bg-orange-500/15 border border-white/[0.1] hover:border-orange-500/40 text-xs font-semibold text-zinc-200 hover:text-orange-400 transition-colors cursor-pointer"
        >
          <Pencil className="w-3.5 h-3.5" />
          Edit Movie / BookMyShow Link
        </button>
      </div>

      {/* Cinematic Title Card Hero */}
      <Card className="relative overflow-hidden p-5 sm:p-7 border-rose-500/20 keep-dark-surface">
        {movie.poster_url && !posterFailed && (
          <img
            src={movie.poster_url}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-22 blur-2xl scale-110"
          />
        )}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0e0e12]/95 via-[#0e0e12]/82 to-[#0e0e12]/65"
        />

        <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center gap-6">
          <div className="w-[170px] sm:w-[200px] shrink-0 rounded-2xl overflow-hidden border border-white/15 shadow-[0_20px_50px_rgba(0,0,0,0.65)] bg-zinc-900">
            <div className="relative aspect-[2/3] w-full">
              {movie.poster_url && !posterFailed ? (
                <img
                  src={movie.poster_url}
                  alt={movie.title}
                  onError={() => setPosterFailed(true)}
                  className="w-full h-full object-cover object-center"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center bg-gradient-to-br from-zinc-800 to-rose-950/70">
                  <Film className="w-10 h-10 text-rose-400/80 mb-2" />
                  <span className="text-sm font-bold text-white keep-white">{movie.title}</span>
                </div>
              )}
              {movie.is_promoted && (
                <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded bg-rose-600 text-[9px] font-black uppercase tracking-wider text-white keep-white shadow">
                  Promoted
                </span>
              )}
              <div className="absolute inset-x-0 bottom-0 px-2.5 py-1.5 bg-black/80 text-center text-[10px] font-bold uppercase tracking-wider text-zinc-200 keep-white">
                In Cinemas · {movie.city || 'Erode'}
              </div>
            </div>
          </div>

          <div className="flex-1 min-w-0 space-y-4">
            <div>
              <div className="flex items-center gap-2 flex-wrap mb-2">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-rose-500/20 border border-rose-400/40 text-rose-300 keep-white">
                  <MapPin className="w-3 h-3" />
                  Now Showing in {movie.city || 'Erode'}
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-white/10 border border-white/15 text-zinc-200 keep-white">
                  <Sparkles className="w-3 h-3 text-amber-400" />
                  BookMyShow Partner Flow
                </span>
              </div>

              <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-white keep-white leading-tight">
                {movie.title}
              </h1>
            </div>

            {(movie.rating || movie.votes) && (
              <div className="inline-flex items-center gap-3 px-4 py-2.5 rounded-xl bg-white/[0.08] border border-white/[0.14] backdrop-blur-md">
                {movie.rating && (
                  <span className="inline-flex items-center gap-1.5 text-lg font-black text-white keep-white tabular-nums">
                    <Star className="w-5 h-5 fill-rose-500 text-rose-500" />
                    {movie.rating}
                  </span>
                )}
                {movie.votes && (
                  <span className="text-xs font-semibold text-zinc-200 keep-white border-l border-white/15 pl-3">
                    {movie.votes} Votes
                  </span>
                )}
              </div>
            )}

            <div className="flex items-center gap-2 flex-wrap text-xs">
              {languagesList.map((lang) => (
                <span
                  key={lang}
                  className="px-2.5 py-1 rounded-lg bg-white/12 border border-white/15 text-white keep-white font-semibold"
                >
                  {lang}
                </span>
              ))}
              {movie.certification && (
                <span className="px-2.5 py-1 rounded-lg bg-amber-500/18 border border-amber-400/35 text-amber-200 keep-white font-bold">
                  {movie.certification}
                </span>
              )}
              {movie.runtime && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 border border-white/15 text-zinc-200 keep-white font-medium">
                  <Clock className="w-3.5 h-3.5 text-amber-400" />
                  {movie.runtime}
                </span>
              )}
              {genresList.map((g) => (
                <span
                  key={g}
                  className="px-2.5 py-1 rounded-lg bg-zinc-800/70 border border-white/10 text-zinc-200 keep-white font-medium"
                >
                  {g}
                </span>
              ))}
            </div>

            <div className="flex items-center gap-3 flex-wrap pt-2">
              <a
                href={safeBookingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 h-11 px-6 rounded-xl text-sm font-black bg-gradient-to-r from-[#f84464] to-[#e11d48] hover:brightness-110 text-white keep-white shadow-[0_10px_28px_-6px_rgba(244,63,94,0.65)] transition-all"
              >
                <Ticket className="w-4.5 h-4.5 keep-white" />
                <span>Book Tickets on BookMyShow</span>
                <ExternalLink className="w-4 h-4 keep-white" />
              </a>

              <button
                type="button"
                onClick={handleOpenTrailer}
                className="inline-flex items-center gap-2 h-11 px-4 rounded-xl text-xs sm:text-sm font-bold bg-white/12 hover:bg-white/20 border border-white/20 text-white keep-white transition-colors cursor-pointer backdrop-blur-md"
              >
                <PlayCircle className="w-4.5 h-4.5 text-rose-400" />
                Watch Official Trailer
              </button>

              <button
                type="button"
                onClick={() => navigate('/admin/polls/create')}
                className="inline-flex items-center gap-2 h-11 px-4 rounded-xl text-xs sm:text-sm font-bold bg-gradient-to-b from-[#fb923c]/25 to-[#ea580c]/20 hover:from-[#fb923c]/35 hover:to-[#ea580c]/30 border border-orange-400/35 text-orange-200 keep-white transition-colors cursor-pointer"
              >
                <Vote className="w-4 h-4 text-orange-300" />
                Create Team Poll
              </button>
            </div>

            <p className="text-[11px] text-zinc-300/85 keep-white leading-relaxed">
              Clicking any showtime below redirects directly to <strong>BookMyShow</strong> to verify live seats and book tickets securely.
            </p>
          </div>
        </div>
      </Card>

      {/* BookMyShow-style Theaters & Seat Availability Card */}
      <Card className="p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-base font-bold text-white tracking-tight flex items-center gap-2">
              <span>Popular Theaters in {movie.city || 'Erode'}</span>
              {groupedTheaters.length > 0 && (
                <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-full bg-rose-500/15 border border-rose-400/30 text-rose-400">
                  {groupedTheaters.length} {groupedTheaters.length === 1 ? 'theater' : 'theaters'}
                </span>
              )}
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Snapshot of Erode cinemas running <strong>{movie.title}</strong> · Click any time to open live seat selection on BookMyShow
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <button
              type="button"
              onClick={() => {
                setEditingShowtime(null);
                setShowtimeEditorOpen(true);
              }}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-semibold bg-zinc-500/10 hover:bg-orange-500/15 border border-white/[0.1] hover:border-orange-500/40 text-zinc-200 hover:text-orange-400 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Showtime
            </button>
            <a
              href={safeBookingUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-bold bg-rose-500/14 hover:bg-rose-500 border border-rose-400/35 text-rose-400 hover:text-white transition-all whitespace-nowrap"
            >
              Verify on BookMyShow <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>

        {/* Date Strip + Availability Legend (BookMyShow-style) */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 mb-4 border-b border-white/[0.08]">
          {availableDates.length > 0 ? (
            <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
              {availableDates.map((d) => {
                const parts = formatDateTab(d);
                const isActive = d === activeDate;
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setSelectedDate(d)}
                    className={`min-w-[58px] px-2.5 py-2 rounded-xl border text-center transition-all cursor-pointer shrink-0 ${
                      isActive
                        ? 'bg-gradient-to-b from-[#f84464] to-[#e11d48] border-rose-400/60 text-white keep-white shadow-[0_6px_18px_rgba(244,63,94,0.35)]'
                        : 'bg-zinc-500/[0.06] border-white/[0.1] text-zinc-300 hover:border-rose-400/40'
                    }`}
                  >
                    <span className="block text-[9.5px] font-bold tracking-wider opacity-85">
                      {parts.weekday}
                    </span>
                    <span className="block text-base font-black leading-tight tabular-nums">
                      {parts.day}
                    </span>
                    <span className="block text-[9.5px] font-bold tracking-wider opacity-85">
                      {parts.month}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <span className="text-xs text-zinc-400">
              No saved showtime dates for {movie.title} yet.
            </span>
          )}

          <div className="flex items-center gap-4 text-[10.5px] font-bold uppercase tracking-wider text-zinc-400 shrink-0">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              Available
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-400" />
              Fast Filling
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-zinc-500" />
              Sold Out
            </span>
          </div>
        </div>

        {/* Theater-by-Theater Showtime List */}
        {groupedTheaters.length === 0 ? (
          <div className="py-10 px-4 text-center rounded-2xl border border-dashed border-white/[0.12] bg-zinc-500/[0.04] space-y-2.5">
            <Film className="w-8 h-8 text-zinc-500 mx-auto opacity-70" />
            <p className="text-sm font-semibold text-white">
              Showtimes not yet added for {movie.title}
            </p>
            <p className="text-xs text-zinc-400 max-w-md mx-auto">
              BookMyShow blocks automated scraping via Cloudflare. Open BookMyShow directly to verify which Erode theaters are running <strong>{movie.title}</strong>, or add verified showtimes here for your team.
            </p>
            <div className="flex items-center justify-center gap-2.5 pt-2 flex-wrap">
              <a
                href={safeBookingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl text-xs font-bold bg-gradient-to-r from-[#f84464] to-[#e11d48] text-white keep-white hover:brightness-110 transition-all"
              >
                Check Live Theaters on BookMyShow
                <ExternalLink className="w-3.5 h-3.5 keep-white" />
              </a>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  setEditingShowtime(null);
                  setShowtimeEditorOpen(true);
                }}
              >
                <Plus className="w-3.5 h-3.5" />
                Add Showtime Snapshot
              </Button>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-white/[0.08]">
            {groupedTheaters.map((theater) => {
              const thumb = getTheaterThumbnail(theater.theater_name);
              return (
                <div
                  key={theater.theater_name}
                  className="py-4 first:pt-1 last:pb-1 flex flex-col lg:flex-row lg:items-start gap-4"
                >
                  {/* Theater Identity */}
                  <div className="lg:w-[290px] shrink-0 flex items-start gap-3">
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={theater.theater_name}
                        className="w-12 h-12 rounded-xl object-cover shrink-0 border border-white/10"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-xl bg-zinc-800/80 border border-white/10 text-zinc-200 font-black text-sm flex items-center justify-center shrink-0">
                        {getTheaterMonogram(theater.theater_name)}
                      </div>
                    )}
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-white leading-snug">
                        {theater.theater_name}
                      </h3>
                      <p className="text-[11px] text-zinc-400 mt-0.5">
                        {theater.is_non_cancellable ? 'Non-cancellable' : 'Cancellation available'}
                        {theater.theater_area ? ` · ${theater.theater_area}` : ''}
                      </p>
                      <div className="flex items-center gap-3 mt-1.5 text-[10.5px] font-semibold">
                        {theater.has_m_ticket && (
                          <span className="inline-flex items-center gap-1 text-emerald-400">
                            <Smartphone className="w-3 h-3" />
                            M-Ticket
                          </span>
                        )}
                        {theater.has_food && (
                          <span className="inline-flex items-center gap-1 text-amber-400">
                            <UtensilsCrossed className="w-3 h-3" />
                            Food &amp; Beverage
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Showtime Pills Grid */}
                  <div className="flex-1 flex flex-wrap gap-2.5">
                    {theater.shows.map((show) => {
                      const rawShowUrl =
                        show.booking_url && /^https:\/\/(?:in\.)?bookmyshow\.com\//i.test(show.booking_url)
                          ? show.booking_url
                          : baseBookingUrl;
                      const targetUrl = buildDatedBookingUrl(rawShowUrl, show.show_date || activeDate);
                      return (
                        <div key={show.id} className="relative group/pill">
                          <a
                            href={targetUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={`${show.theater_name} · ${show.time_label} (${show.availability.replace('_', ' ')}) — click to select seats on BookMyShow`}
                            className={`inline-flex flex-col items-center justify-center min-w-[104px] px-3 py-2 rounded-lg border text-center transition-all duration-150 ${getShowtimePillClasses(
                              show.availability
                            )}`}
                          >
                            <span className="text-xs font-bold font-mono tabular-nums leading-tight">
                              {show.time_label}
                            </span>
                            {show.format_label && (
                              <span className="text-[8.5px] font-semibold tracking-wide uppercase opacity-80 mt-0.5 leading-none">
                                {show.format_label}
                              </span>
                            )}
                          </a>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setEditingShowtime(show);
                              setShowtimeEditorOpen(true);
                            }}
                            title="Edit or delete showtime"
                            aria-label={`Edit ${show.time_label} at ${show.theater_name}`}
                            className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[#18191d] border border-white/25 text-zinc-300 hover:bg-orange-500 hover:text-white flex items-center justify-center opacity-0 group-hover/pill:opacity-100 focus:opacity-100 transition-opacity cursor-pointer shadow"
                          >
                            <Pencil className="w-2.5 h-2.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <TrailerPreviewModal
        isOpen={trailerOpen}
        movieName={movie.title}
        posterSrc={movie.poster_url || null}
        trailer={trailerData}
        loading={trailerLoading}
        error={trailerError}
        onClose={() => setTrailerOpen(false)}
        onRetry={() => {
          setTrailerData(null);
          handleOpenTrailer();
        }}
      />

      <MovieEditorModal
        isOpen={editorOpen}
        movie={movie}
        onClose={() => setEditorOpen(false)}
        onSaved={(saved) => {
          setMovie((prev) => ({
            ...saved,
            showtimes: saved.showtimes ?? prev?.showtimes ?? [],
          }));
          setPosterFailed(false);
        }}
        onDeleted={() => navigate('/admin')}
      />

      <ShowtimeEditorModal
        isOpen={showtimeEditorOpen}
        movieId={movie.id}
        movieTitle={movie.title}
        showtime={editingShowtime}
        defaultDate={activeDate || undefined}
        onClose={() => setShowtimeEditorOpen(false)}
        onSaved={handleShowtimeSaved}
        onDeleted={handleShowtimeDeleted}
      />
    </div>
  );
};
