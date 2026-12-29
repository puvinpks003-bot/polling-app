import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Clock,
  ExternalLink,
  Film,
  MapPin,
  Pencil,
  PlayCircle,
  Sparkles,
  Star,
  Ticket,
  Vote,
} from 'lucide-react';
import { moviesApi, pollApi } from '../../lib/api';
import { MovieTrailer, NowShowingMovie } from '../../types';
import { Button, Card, PollLoadingScreen } from '../../components/ui';
import { TrailerPreviewModal } from '../../components/poll/TrailerPreviewModal';
import { MovieEditorModal } from '../../components/movie/MovieEditorModal';

// Real Erode theater images already bundled in the project
import sriSakthiCinemas from '../../assets/theaters/sri_sakthi_cinemas.jpeg';
import annapooraniTheater from '../../assets/theaters/annapoorani_theater.jpeg';
import annaTheater from '../../assets/theaters/anna_theater.jpeg';
import sangeethaTheater from '../../assets/theaters/sangeetha_theater.jpeg';

const ERODE_THEATERS = [
  {
    name: 'Sri Sakthi Cinemas: Erode',
    area: 'Mettur Road, Edayankattuvalasu',
    features: ['Dolby 7.1', 'M-Ticket', 'F&B'],
    image: sriSakthiCinemas,
  },
  {
    name: 'A Square Cinemas Annapoorani',
    area: 'Vairapalayam Road, Erode',
    features: ['2K / 4K', 'M-Ticket', 'Parking'],
    image: annapooraniTheater,
  },
  {
    name: 'Anna Theatre: Erode',
    area: 'Brough Road, Erode',
    features: ['Dolby Atmos', 'M-Ticket'],
    image: annaTheater,
  },
  {
    name: 'Sangeetha Theatre: Erode',
    area: 'Sathy Road, Erode',
    features: ['A/C', 'M-Ticket'],
    image: sangeethaTheater,
  },
];

export const MovieBookingPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [movie, setMovie] = useState<NowShowingMovie | null>(null);
  const [loading, setLoading] = useState(true);
  const [posterFailed, setPosterFailed] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);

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
  const safeBookingUrl =
    movie.booking_url && /^https:\/\/(?:in\.)?bookmyshow\.com\//i.test(movie.booking_url)
      ? movie.booking_url
      : 'https://in.bookmyshow.com/explore/movies-erode?languages=tamil';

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
        {/* Blurred Poster Atmospheric Backdrop */}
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
          {/* Sharp 2:3 Poster */}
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

          {/* Movie Info & Booking Actions */}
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

            {/* Rating Strip */}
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

            {/* Meta Pills: Languages, Certification, Runtime, Genres */}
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

            {/* Action Buttons */}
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
              Clicking <strong>Book Tickets on BookMyShow</strong> opens BookMyShow directly so you can pick your preferred date, Erode theater, showtime, and seats securely.
            </p>
          </div>
        </div>
      </Card>

      {/* Erode Theaters Quick-Select Panel */}
      <Card className="p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-bold text-white tracking-tight">
              Popular Theaters in {movie.city || 'Erode'}
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Choose a cinema to check live showtimes and select seats on BookMyShow
            </p>
          </div>
          <a
            href={safeBookingUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs font-bold text-rose-400 hover:text-rose-300 inline-flex items-center gap-1 whitespace-nowrap"
          >
            All Erode Showtimes <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {ERODE_THEATERS.map((theater) => (
            <div
              key={theater.name}
              className="p-3.5 rounded-2xl bg-zinc-500/[0.06] border border-white/[0.08] hover:border-rose-400/40 transition-all flex items-center gap-3.5"
            >
              <img
                src={theater.image}
                alt={theater.name}
                className="w-16 h-16 rounded-xl object-cover shrink-0 border border-white/10"
              />
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-bold text-white truncate">{theater.name}</h3>
                <p className="text-[11px] text-zinc-400 truncate mt-0.5">{theater.area}</p>
                <div className="flex items-center gap-1.5 flex-wrap mt-2">
                  {theater.features.map((feat) => (
                    <span
                      key={feat}
                      className="px-2 py-0.5 rounded-md bg-emerald-500/12 border border-emerald-500/25 text-[10px] font-semibold text-emerald-400"
                    >
                      {feat}
                    </span>
                  ))}
                </div>
              </div>
              <a
                href={safeBookingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl text-xs font-bold border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500 text-emerald-400 hover:text-white transition-all"
              >
                <span>Seats</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          ))}
        </div>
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
          setMovie(saved);
          setPosterFailed(false);
        }}
        onDeleted={() => navigate('/admin')}
      />
    </div>
  );
};
