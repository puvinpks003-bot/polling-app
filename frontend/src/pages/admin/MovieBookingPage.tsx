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
  Star,
  Ticket,
  Vote,
} from 'lucide-react';
import { moviesApi, pollApi } from '../../lib/api';
import { MovieShowtime, MovieTrailer, NowShowingMovie } from '../../types';
import { Button, Card, PollLoadingScreen } from '../../components/ui';
import { TrailerPreviewModal } from '../../components/poll/TrailerPreviewModal';
import { MovieEditorModal } from '../../components/movie/MovieEditorModal';
import { ShowtimeEditorModal } from '../../components/movie/ShowtimeEditorModal';

function getTheaterMonogram(name: string): string {
  return name
    .replace(/[^A-Za-z0-9\s]/g, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');
}

function getTodayIsoIST(): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // Fallback below
  }
  return new Date().toISOString().slice(0, 10);
}

function formatDateTab(isoDate: string): { weekday: string; day: string; month: string } {
  const dt = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return { weekday: '', day: isoDate, month: '' };
  return {
    weekday: dt.toLocaleDateString('en-US', { weekday: 'short' }),
    day: dt.toLocaleDateString('en-US', { day: 'numeric' }),
    month: dt.toLocaleDateString('en-US', { month: 'short' }).toUpperCase(),
  };
}

function parseMinutesFromTimeLabel(label: string): number {
  const m = (label || '').trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!m) return 0;
  let hh = parseInt(m[1], 10);
  const mm = parseInt(m[2], 10);
  const ampm = m[3].toUpperCase();
  if (ampm === 'PM' && hh !== 12) hh += 12;
  if (ampm === 'AM' && hh === 12) hh = 0;
  return hh * 60 + mm;
}

function getDistrictPillClasses(availability: MovieShowtime['availability']): string {
  switch (availability) {
    case 'fast_filling':
      return 'border-amber-400/70 bg-amber-500/[0.08] text-amber-300 hover:bg-amber-500/20';
    case 'almost_full':
      return 'border-orange-400/75 bg-orange-500/[0.08] text-orange-300 hover:bg-orange-500/20';
    case 'sold_out':
      return 'border-white/[0.09] bg-zinc-500/[0.06] text-zinc-500 line-through hover:border-zinc-400/30';
    case 'available':
    default:
      return 'border-white/[0.16] bg-white/[0.04] text-white hover:border-indigo-400/70 hover:bg-indigo-500/15';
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
  const [after5Pm, setAfter5Pm] = useState(false);
  const [selectedFormat, setSelectedFormat] = useState<string>('All');
  const [showtimeEditorOpen, setShowtimeEditorOpen] = useState(false);
  const [editingShowtime, setEditingShowtime] = useState<MovieShowtime | null>(null);

  const [trailerOpen, setTrailerOpen] = useState(false);
  const [trailerLoading, setTrailerLoading] = useState(false);
  const [trailerError, setTrailerError] = useState<string | null>(null);
  const [trailerData, setTrailerData] = useState<MovieTrailer | null>(null);

  const todayIso = useMemo(() => getTodayIsoIST(), []);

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

  // Only show today & upcoming District showtimes (never stale past dates)
  const liveShowtimes = useMemo(() => {
    const raw = movie?.showtimes || [];
    const current = raw.filter((s) => s.show_date >= todayIso);
    return current;
  }, [movie?.showtimes, todayIso]);

  const availableDates = useMemo(() => {
    return Array.from(new Set(liveShowtimes.map((s) => s.show_date))).sort();
  }, [liveShowtimes]);

  const activeDate =
    selectedDate && availableDates.includes(selectedDate)
      ? selectedDate
      : availableDates[0] || todayIso;

  const formatOptions = useMemo(() => {
    const found = new Set<string>();
    for (const s of liveShowtimes) {
      if (s.show_date !== activeDate) continue;
      const fmt = (s.format_label || '').trim().toUpperCase();
      if (fmt) found.add(fmt);
    }
    return ['All', ...Array.from(found).sort()];
  }, [liveShowtimes, activeDate]);

  const groupedTheaters = useMemo(() => {
    const map = new Map<
      string,
      {
        theater_name: string;
        theater_area: string;
        is_non_cancellable: boolean;
        shows: MovieShowtime[];
      }
    >();

    liveShowtimes
      .filter((s) => s.show_date === activeDate)
      .filter((s) => !after5Pm || parseMinutesFromTimeLabel(s.time_label) >= 17 * 60)
      .filter(
        (s) =>
          selectedFormat === 'All' ||
          (s.format_label || '').trim().toUpperCase() === selectedFormat
      )
      .forEach((show) => {
        const existing = map.get(show.theater_name);
        if (existing) {
          existing.shows.push(show);
        } else {
          map.set(show.theater_name, {
            theater_name: show.theater_name,
            theater_area: show.theater_area,
            is_non_cancellable: show.is_non_cancellable,
            shows: [show],
          });
        }
      });

    const list = Array.from(map.values());
    list.forEach((t) => {
      t.shows.sort(
        (a, b) => parseMinutesFromTimeLabel(a.time_label) - parseMinutesFromTimeLabel(b.time_label)
      );
    });
    return list;
  }, [liveShowtimes, activeDate, after5Pm, selectedFormat]);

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
          parseMinutesFromTimeLabel(a.time_label) - parseMinutesFromTimeLabel(b.time_label)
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
    return <PollLoadingScreen title="Loading District showtimes..." subtitle="Fetching Erode cinemas" />;
  }

  if (!movie) {
    return (
      <Card className="p-10 text-center space-y-3">
        <Film className="w-10 h-10 text-zinc-500 mx-auto" />
        <h2 className="text-lg font-bold text-white">Movie not found</h2>
        <p className="text-xs text-zinc-400">
          This movie is no longer active in the Erode District listings.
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

  const districtUrl =
    movie.booking_url && /^https:\/\/(?:www\.)?district\.in\//i.test(movie.booking_url)
      ? movie.booking_url
      : 'https://www.district.in/movies/erode';

  const metaParts = [movie.certification, movie.runtime].filter(Boolean).join('  |  ');
  const subtitleMeta = [movie.languages, movie.genres].filter(Boolean).join(' · ');

  let lastMonth = '';

  return (
    <div className="space-y-4">
      {/* Top Breadcrumb Bar */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <button
          type="button"
          onClick={() => navigate('/admin')}
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-zinc-500/10 hover:bg-indigo-500/15 border border-white/[0.1] hover:border-indigo-400/40 text-xs font-semibold text-zinc-200 hover:text-indigo-300 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Movies
        </button>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10.5px] font-bold tracking-wider uppercase bg-indigo-500/15 border border-indigo-400/35 text-indigo-300">
            <MapPin className="w-3 h-3" />
            District · {movie.city || 'Erode'}
          </span>
          <button
            type="button"
            onClick={() => setEditorOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-500/10 hover:bg-indigo-500/15 border border-white/[0.1] hover:border-indigo-400/40 text-xs font-semibold text-zinc-200 hover:text-indigo-300 transition-colors cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" />
            Edit Movie
          </button>
        </div>
      </div>

      {/* District-Style Movie Header + Date Strip + Filters + Theaters */}
      <Card className="p-5 sm:p-6 space-y-5">
        {/* Compact Movie Header Row (District Reference Style) */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-white/[0.08]">
          <div className="flex items-start gap-4 min-w-0">
            <div className="w-[78px] sm:w-[88px] shrink-0 rounded-xl overflow-hidden border border-white/15 bg-zinc-900 shadow-lg">
              <div className="aspect-[2/3] w-full">
                {movie.poster_url && !posterFailed ? (
                  <img
                    src={movie.poster_url}
                    alt={movie.title}
                    onError={() => setPosterFailed(true)}
                    className="w-full h-full object-cover object-center"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-zinc-800 to-indigo-950/70">
                    <Film className="w-6 h-6 text-indigo-400/80" />
                  </div>
                )}
              </div>
            </div>

            <div className="min-w-0 space-y-1.5 pt-0.5">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white leading-tight">
                  {movie.title}
                </h1>
                {(movie.rating || movie.votes) && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/[0.06] border border-white/[0.12] text-[11px] font-bold text-white">
                    <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                    {movie.rating || '—'}
                    {movie.votes ? (
                      <span className="text-zinc-400 font-medium">· {movie.votes}</span>
                    ) : null}
                  </span>
                )}
              </div>

              {metaParts && (
                <p className="text-xs font-semibold text-zinc-300">{metaParts}</p>
              )}
              {subtitleMeta && (
                <p className="text-xs text-zinc-400">{subtitleMeta}</p>
              )}
            </div>
          </div>

          {/* Primary Actions */}
          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <a
              href={districtUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 h-9 px-4 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white keep-white transition-colors shadow-[0_6px_18px_rgba(79,70,229,0.35)]"
            >
              <Ticket className="w-3.5 h-3.5 keep-white" />
              Book on District
              <ExternalLink className="w-3 h-3 keep-white opacity-90" />
            </a>
            <button
              type="button"
              onClick={handleOpenTrailer}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-semibold bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.12] text-zinc-200 transition-colors cursor-pointer"
            >
              <PlayCircle className="w-3.5 h-3.5 text-indigo-400" />
              Trailer
            </button>
            <button
              type="button"
              onClick={() => navigate('/admin/polls/create')}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-semibold bg-white/[0.06] hover:bg-orange-500/15 border border-white/[0.12] hover:border-orange-400/40 text-zinc-200 hover:text-orange-300 transition-colors cursor-pointer"
            >
              <Vote className="w-3.5 h-3.5" />
              Team Poll
            </button>
          </div>
        </div>

        {/* District Date Strip + Filter Pills */}
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
              {availableDates.length > 0 ? (
                availableDates.map((d) => {
                  const parts = formatDateTab(d);
                  const isActive = d === activeDate;
                  const showMonth = parts.month !== lastMonth;
                  lastMonth = parts.month;
                  return (
                    <React.Fragment key={d}>
                      {showMonth && (
                        <span className="text-[10px] font-bold tracking-widest text-zinc-500 uppercase px-1 shrink-0 [writing-mode:vertical-rl] rotate-180 select-none">
                          {parts.month}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedDate(d);
                          setSelectedFormat('All');
                        }}
                        className={`min-w-[46px] px-2.5 py-2 rounded-xl border text-center transition-all cursor-pointer shrink-0 ${
                          isActive
                            ? 'bg-white text-zinc-950 border-white font-black shadow-md'
                            : 'bg-white/[0.04] border-white/[0.1] text-zinc-300 hover:border-indigo-400/50'
                        }`}
                      >
                        <span className="block text-sm font-black leading-none tabular-nums">
                          {parts.day}
                        </span>
                        <span
                          className={`block text-[10px] font-semibold mt-1 leading-none ${
                            isActive ? 'text-zinc-700' : 'text-zinc-400'
                          }`}
                        >
                          {parts.weekday}
                        </span>
                      </button>
                    </React.Fragment>
                  );
                })
              ) : (
                <span className="text-xs text-zinc-400">
                  No live District showtimes synced for {movie.title} today.
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setEditingShowtime(null);
                setShowtimeEditorOpen(true);
              }}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-semibold bg-white/[0.06] hover:bg-indigo-500/15 border border-white/[0.12] hover:border-indigo-400/40 text-zinc-200 hover:text-indigo-300 transition-colors cursor-pointer shrink-0 self-start sm:self-auto"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Showtime
            </button>
          </div>

          {/* Filter Chips Row */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setAfter5Pm((v) => !v)}
              className={`px-3 py-1.5 rounded-lg text-[11.5px] font-semibold border transition-all cursor-pointer ${
                after5Pm
                  ? 'bg-indigo-500/20 border-indigo-400/60 text-indigo-200'
                  : 'bg-white/[0.04] border-white/[0.1] text-zinc-300 hover:border-white/25'
              }`}
            >
              After 5 PM
            </button>
            {formatOptions.length > 2 &&
              formatOptions.map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setSelectedFormat(fmt)}
                  className={`px-3 py-1.5 rounded-lg text-[11.5px] font-semibold border transition-all cursor-pointer ${
                    selectedFormat === fmt
                      ? 'bg-indigo-500/20 border-indigo-400/60 text-indigo-200'
                      : 'bg-white/[0.04] border-white/[0.1] text-zinc-400 hover:text-zinc-200 hover:border-white/25'
                  }`}
                >
                  {fmt}
                </button>
              ))}
          </div>

          {/* District-style Availability Legend Bar */}
          <div className="flex items-center gap-4 flex-wrap px-3.5 py-2 rounded-lg bg-white/[0.03] border border-white/[0.07] text-[11px] font-medium text-zinc-300">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              Available
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-400" />
              Filling fast
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-orange-400" />
              Almost full
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-zinc-500" />
              Sold out
            </span>
            <span className="ml-auto text-[10.5px] text-zinc-500 font-mono tabular-nums">
              {groupedTheaters.length} {groupedTheaters.length === 1 ? 'cinema' : 'cinemas'}
            </span>
          </div>
        </div>

        {/* District Theater Rows */}
        {groupedTheaters.length === 0 ? (
          <div className="py-10 px-4 text-center rounded-2xl border border-dashed border-white/[0.12] bg-white/[0.02] space-y-2.5">
            <Film className="w-8 h-8 text-zinc-500 mx-auto opacity-70" />
            <p className="text-sm font-semibold text-white">
              {after5Pm || selectedFormat !== 'All'
                ? 'No showtimes match the active filters'
                : `No live showtimes found for ${movie.title}`}
            </p>
            <p className="text-xs text-zinc-400 max-w-md mx-auto">
              {after5Pm || selectedFormat !== 'All'
                ? 'Clear the filter chips above to view all live District showtimes for today.'
                : 'Run "Sync District Erode" on the dashboard or check District.in directly for upcoming schedules.'}
            </p>
            <div className="flex items-center justify-center gap-2 pt-1 flex-wrap">
              {(after5Pm || selectedFormat !== 'All') && (
                <button
                  type="button"
                  onClick={() => {
                    setAfter5Pm(false);
                    setSelectedFormat('All');
                  }}
                  className="inline-flex items-center h-9 px-3.5 rounded-xl text-xs font-semibold bg-white/[0.08] border border-white/[0.14] text-white hover:bg-white/[0.14] cursor-pointer"
                >
                  Clear Filters
                </button>
              )}
              <a
                href={districtUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white keep-white transition-colors"
              >
                Open on District.in
                <ExternalLink className="w-3.5 h-3.5 keep-white" />
              </a>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-white/[0.08]">
            {groupedTheaters.map((theater) => (
              <div
                key={theater.theater_name}
                className="py-4 first:pt-1 last:pb-1 flex flex-col lg:flex-row lg:items-center gap-4"
              >
                {/* Theater Identity (District Circular Avatar Style) */}
                <div className="lg:w-[320px] shrink-0 flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-full bg-zinc-900 border border-white/15 text-zinc-200 font-bold text-xs flex items-center justify-center shrink-0">
                    {getTheaterMonogram(theater.theater_name)}
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-[13.5px] font-bold text-white leading-snug">
                      {theater.theater_name}
                    </h3>
                    <p className="text-[11px] text-zinc-400 mt-0.5 truncate" title={theater.theater_area}>
                      {theater.theater_area ? `${theater.theater_area} · ` : ''}
                      {theater.is_non_cancellable ? 'Non-cancellable' : 'Cancellation available'}
                    </p>
                  </div>
                </div>

                {/* District Showtime Pills */}
                <div className="flex-1 flex flex-wrap gap-2">
                  {theater.shows.map((show) => {
                    const targetUrl =
                      show.booking_url && /^https:\/\/(?:www\.)?district\.in\//i.test(show.booking_url)
                        ? show.booking_url
                        : districtUrl;
                    return (
                      <div key={show.id} className="relative group/pill">
                        <a
                          href={targetUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={`${show.theater_name} · ${show.time_label} (${show.availability.replace('_', ' ')}) — click to book on District`}
                          className={`inline-flex flex-col items-center justify-center min-w-[96px] px-3 py-2 rounded-lg border text-center transition-all duration-150 ${getDistrictPillClasses(
                            show.availability
                          )}`}
                        >
                          <span className="text-[12px] font-bold tabular-nums leading-tight">
                            {show.time_label}
                          </span>
                          {show.format_label && (
                            <span className="text-[8.5px] font-semibold tracking-wider uppercase opacity-75 mt-0.5 leading-none">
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
                          className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[#18191d] border border-white/25 text-zinc-300 hover:bg-indigo-500 hover:text-white flex items-center justify-center opacity-0 group-hover/pill:opacity-100 focus:opacity-100 transition-opacity cursor-pointer shadow"
                        >
                          <Pencil className="w-2.5 h-2.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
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
        defaultDate={activeDate || todayIso}
        onClose={() => setShowtimeEditorOpen(false)}
        onSaved={handleShowtimeSaved}
        onDeleted={handleShowtimeDeleted}
      />
    </div>
  );
};
