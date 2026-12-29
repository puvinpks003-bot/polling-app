import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Film, ExternalLink, RefreshCw, Trash2 } from 'lucide-react';
import { NowShowingMovie } from '../../types';
import { moviesApi } from '../../lib/api';
import { Button } from '../ui';

interface MovieEditorModalProps {
  isOpen: boolean;
  movie: NowShowingMovie | null;
  onClose: () => void;
  onSaved: (saved: NowShowingMovie) => void;
  onDeleted?: (deletedId: number) => void;
}

const BOOKMYSHOW_URL_RE = /^https:\/\/(?:in\.)?bookmyshow\.com\//i;

export const MovieEditorModal: React.FC<MovieEditorModalProps> = ({
  isOpen,
  movie,
  onClose,
  onSaved,
  onDeleted,
}) => {
  const [title, setTitle] = useState('');
  const [languages, setLanguages] = useState('Tamil');
  const [certification, setCertification] = useState('UA13+');
  const [rating, setRating] = useState('');
  const [votes, setVotes] = useState('');
  const [genres, setGenres] = useState('');
  const [runtime, setRuntime] = useState('');
  const [posterUrl, setPosterUrl] = useState('');
  const [bookmyshowUrl, setBookmyshowUrl] = useState('');
  const [isPromoted, setIsPromoted] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [refreshingPoster, setRefreshingPoster] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (movie) {
      setTitle(movie.title);
      setLanguages(movie.languages || 'Tamil');
      setCertification(movie.certification || '');
      setRating(movie.rating || '');
      setVotes(movie.votes || '');
      setGenres(movie.genres || '');
      setRuntime(movie.runtime || '');
      setPosterUrl(movie.poster_url || '');
      setBookmyshowUrl(movie.bookmyshow_url || '');
      setIsPromoted(Boolean(movie.is_promoted));
      setIsActive(Boolean(movie.is_active));
    } else {
      setTitle('');
      setLanguages('Tamil');
      setCertification('UA13+');
      setRating('');
      setVotes('');
      setGenres('');
      setRuntime('');
      setPosterUrl('');
      setBookmyshowUrl('');
      setIsPromoted(false);
      setIsActive(true);
    }
  }, [isOpen, movie]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('Movie title is required.');
      return;
    }

    const trimmedBms = bookmyshowUrl.trim();
    if (trimmedBms && !BOOKMYSHOW_URL_RE.test(trimmedBms)) {
      setError('BookMyShow URL must start with https://in.bookmyshow.com/');
      return;
    }

    const payload: Partial<NowShowingMovie> = {
      title: trimmedTitle,
      city: movie?.city || 'Erode',
      languages: languages.trim() || 'Tamil',
      certification: certification.trim(),
      rating: rating.trim(),
      votes: votes.trim(),
      genres: genres.trim(),
      runtime: runtime.trim(),
      poster_url: posterUrl.trim(),
      bookmyshow_url: trimmedBms,
      is_promoted: isPromoted,
      is_active: isActive,
    };

    setSaving(true);
    try {
      const saved = movie
        ? await moviesApi.update(movie.id, payload)
        : await moviesApi.create(payload);
      onSaved(saved);
      onClose();
    } catch (err: any) {
      const detail = err.response?.data;
      if (typeof detail === 'object' && detail) {
        const firstVal = Object.values(detail)[0];
        setError(Array.isArray(firstVal) ? String(firstVal[0]) : String(firstVal));
      } else {
        setError('Could not save movie details. Please try again.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleRefreshPoster = async () => {
    if (!movie) return;
    setRefreshingPoster(true);
    setError(null);
    try {
      const updated = await moviesApi.resolvePoster(movie.id);
      setPosterUrl(updated.poster_url || '');
      onSaved(updated);
    } catch {
      setError('Could not auto-fetch poster right now.');
    } finally {
      setRefreshingPoster(false);
    }
  };

  const handleDelete = async () => {
    if (!movie || !onDeleted) return;
    if (!window.confirm(`Remove "${movie.title}" from Erode listings?`)) return;
    setDeleting(true);
    try {
      await moviesApi.delete(movie.id);
      onDeleted(movie.id);
      onClose();
    } catch {
      setError('Could not remove movie.');
    } finally {
      setDeleting(false);
    }
  };

  const inputClass =
    'w-full h-10 px-3 rounded-xl bg-zinc-500/[0.08] border border-white/[0.12] text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20';

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/75 backdrop-blur-md overflow-y-auto"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={movie ? `Edit ${movie.title}` : 'Add Running Movie in Erode'}
    >
      <div
        className="v32-modal w-full max-w-lg rounded-2xl border border-orange-500/25 bg-[#18191d] shadow-2xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400 flex items-center justify-center">
              <Film className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">
                {movie ? `Edit "${movie.title}"` : 'Add Movie Running in Erode'}
              </h3>
              <p className="text-[11px] text-zinc-400">
                Leave poster blank to auto-fetch automatically
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-500/15 cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-3.5">
          {error && (
            <div className="p-2.5 rounded-xl bg-rose-500/12 border border-rose-500/30 text-xs text-rose-400">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-zinc-400 mb-1">
                Movie Title *
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Moonwalk"
                required
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-zinc-400 mb-1">
                Languages
              </label>
              <input
                type="text"
                value={languages}
                onChange={(e) => setLanguages(e.target.value)}
                placeholder="Tamil, English"
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-zinc-400 mb-1">
                Certification
              </label>
              <input
                type="text"
                value={certification}
                onChange={(e) => setCertification(e.target.value)}
                placeholder="UA16+"
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-zinc-400 mb-1">
                Rating
              </label>
              <input
                type="text"
                value={rating}
                onChange={(e) => setRating(e.target.value)}
                placeholder="9/10"
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-zinc-400 mb-1">
                Votes
              </label>
              <input
                type="text"
                value={votes}
                onChange={(e) => setVotes(e.target.value)}
                placeholder="4.7K+"
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-zinc-400 mb-1">
                Genres
              </label>
              <input
                type="text"
                value={genres}
                onChange={(e) => setGenres(e.target.value)}
                placeholder="Comedy, Family, Musical"
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-zinc-400 mb-1">
                Runtime
              </label>
              <input
                type="text"
                value={runtime}
                onChange={(e) => setRuntime(e.target.value)}
                placeholder="2h 13m"
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11px] font-semibold text-zinc-400">
                BookMyShow Direct Booking URL (optional)
              </label>
              <a
                href="https://in.bookmyshow.com/explore/movies-erode?languages=tamil"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[10.5px] font-semibold text-rose-400 hover:underline inline-flex items-center gap-1"
              >
                Open Erode <ExternalLink className="w-2.5 h-2.5" />
              </a>
            </div>
            <input
              type="url"
              value={bookmyshowUrl}
              onChange={(e) => setBookmyshowUrl(e.target.value)}
              placeholder="https://in.bookmyshow.com/movies/erode/..."
              className={inputClass}
            />
            <p className="text-[10.5px] text-zinc-500 mt-1">
              Paste the exact BookMyShow movie/buytickets URL so users jump straight to showtimes &amp; seat selection.
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11px] font-semibold text-zinc-400">
                Poster Image URL (optional)
              </label>
              {movie && (
                <button
                  type="button"
                  onClick={handleRefreshPoster}
                  disabled={refreshingPoster}
                  className="text-[10.5px] font-semibold text-amber-400 hover:underline inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-2.5 h-2.5 ${refreshingPoster ? 'animate-spin' : ''}`} />
                  Auto-fetch poster
                </button>
              )}
            </div>
            <input
              type="url"
              value={posterUrl}
              onChange={(e) => setPosterUrl(e.target.value)}
              placeholder="Auto-resolved if left blank"
              className={inputClass}
            />
          </div>

          <div className="flex items-center gap-5 pt-1">
            <label className="inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={isPromoted}
                onChange={(e) => setIsPromoted(e.target.checked)}
                className="accent-orange-500"
              />
              Show PROMOTED badge
            </label>
            <label className="inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="accent-emerald-500"
              />
              Visible on dashboard
            </label>
          </div>

          <div className="flex items-center justify-between gap-2 pt-3 border-t border-white/[0.08]">
            <div>
              {movie && onDeleted && (
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={deleting}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-rose-400 hover:bg-rose-500/12 cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Remove
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" size="sm" isLoading={saving} className="keep-white">
                {movie ? 'Save Changes' : 'Add Movie'}
              </Button>
            </div>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};
