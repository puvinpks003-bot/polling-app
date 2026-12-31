import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Clock, Trash2, X } from 'lucide-react';
import { MovieShowtime, ShowtimeAvailability } from '../../types';
import { showtimesApi } from '../../lib/api';
import { Button } from '../ui';

interface ShowtimeEditorModalProps {
  isOpen: boolean;
  movieId: number;
  movieTitle: string;
  showtime: MovieShowtime | null;
  defaultDate?: string;
  onClose: () => void;
  onSaved: (saved: MovieShowtime) => void;
  onDeleted?: (deletedId: number) => void;
}

const KNOWN_THEATERS = [
  'Royal Cinemas A/C 4K 3D Dolby 7.1 Pallipalayam, Erode',
  'Vikram Cinemas A/C 4K 3D Dolby 7.1 - Pallipalayam, State Highway 79, Erode',
  'Sri Rajam Theatre DTS, Komarapalayam',
  'RAS Cinemas A/C 4K Dolby Atmos, Komarapalayam',
  'Jayalakshmi Cinemas - Dolby Atmos 4K 3D, Pallipalayam',
  'Nallappas JK Cinemas RGB Laser A/C, Perundurai',
  'Sapphire Cineplex, Kommakkovil Puthur, Perundurai',
];

const ALLOWED_URL_RE = /^https:\/\/(?:(?:www\.)?seats\.movie|(?:www\.)?district\.in)\//i;

export const ShowtimeEditorModal: React.FC<ShowtimeEditorModalProps> = ({
  isOpen,
  movieId,
  movieTitle,
  showtime,
  defaultDate,
  onClose,
  onSaved,
  onDeleted,
}) => {
  const [theaterName, setTheaterName] = useState(KNOWN_THEATERS[0]);
  const [theaterArea, setTheaterArea] = useState('');
  const [showDate, setShowDate] = useState(defaultDate || new Date().toISOString().slice(0, 10));
  const [timeLabel, setTimeLabel] = useState('');
  const [formatLabel, setFormatLabel] = useState('DOLBY 7.1');
  const [availability, setAvailability] = useState<ShowtimeAvailability>('available');
  const [isNonCancellable, setIsNonCancellable] = useState(true);
  const [hasMTicket, setHasMTicket] = useState(true);
  const [hasFood, setHasFood] = useState(false);
  const [bookmyshowUrl, setBookmyshowUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (showtime) {
      setTheaterName(showtime.theater_name);
      setTheaterArea(showtime.theater_area || '');
      setShowDate(showtime.show_date);
      setTimeLabel(showtime.time_label);
      setFormatLabel(showtime.format_label || '');
      setAvailability(showtime.availability);
      setIsNonCancellable(Boolean(showtime.is_non_cancellable));
      setHasMTicket(Boolean(showtime.has_m_ticket));
      setHasFood(Boolean(showtime.has_food));
      setBookmyshowUrl(showtime.bookmyshow_url || '');
    } else {
      setTheaterName(KNOWN_THEATERS[0]);
      setTheaterArea('');
      setShowDate(defaultDate || new Date().toISOString().slice(0, 10));
      setTimeLabel('');
      setFormatLabel('DOLBY 7.1');
      setAvailability('available');
      setIsNonCancellable(true);
      setHasMTicket(true);
      setHasFood(false);
      setBookmyshowUrl('');
    }
  }, [isOpen, showtime, defaultDate]);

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

    if (!theaterName.trim() || !timeLabel.trim() || !showDate) {
      setError('Theater name, date, and showtime are required.');
      return;
    }

    const trimmedUrl = bookmyshowUrl.trim();
    if (trimmedUrl && !ALLOWED_URL_RE.test(trimmedUrl)) {
      setError('URL must start with https://seats.movie/ or https://www.district.in/');
      return;
    }

    const payload: Partial<MovieShowtime> = {
      movie: movieId,
      theater_name: theaterName.trim(),
      theater_area: theaterArea.trim(),
      show_date: showDate,
      time_label: timeLabel.trim().toUpperCase(),
      format_label: formatLabel.trim().toUpperCase(),
      availability,
      is_non_cancellable: isNonCancellable,
      has_m_ticket: hasMTicket,
      has_food: hasFood,
      bookmyshow_url: trimmedUrl,
    };

    setSaving(true);
    try {
      const saved = showtime
        ? await showtimesApi.update(showtime.id, payload)
        : await showtimesApi.create(payload);
      onSaved(saved);
      onClose();
    } catch {
      setError('Could not save showtime. Please check all fields.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!showtime || !onDeleted) return;
    setDeleting(true);
    try {
      await showtimesApi.delete(showtime.id);
      onDeleted(showtime.id);
      onClose();
    } catch {
      setError('Could not delete showtime.');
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
      aria-label={showtime ? 'Edit Showtime' : 'Add Showtime'}
    >
      <div
        className="v32-modal w-full max-w-md rounded-2xl border border-orange-500/25 bg-[#18191d] shadow-2xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">
                {showtime ? 'Edit Showtime' : `Add Showtime — ${movieTitle}`}
              </h3>
              <p className="text-[11px] text-zinc-400">
                Update Erode theater, time, and seat availability status
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-500/15 cursor-pointer"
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

          <div>
            <label className="block text-[11px] font-semibold text-zinc-400 mb-1">
              Theater Name *
            </label>
            <input
              type="text"
              list="erode-theater-suggestions"
              value={theaterName}
              onChange={(e) => setTheaterName(e.target.value)}
              placeholder="Sri Sakthi Cinemas: Erode"
              required
              className={inputClass}
            />
            <datalist id="erode-theater-suggestions">
              {KNOWN_THEATERS.map((t) => (
                <option key={t} value={t} />
              ))}
            </datalist>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-zinc-400 mb-1">
                Show Date *
              </label>
              <input
                type="date"
                value={showDate}
                onChange={(e) => setShowDate(e.target.value)}
                required
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-zinc-400 mb-1">
                Time *
              </label>
              <input
                type="text"
                value={timeLabel}
                onChange={(e) => setTimeLabel(e.target.value)}
                placeholder="07:30 PM"
                required
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-zinc-400 mb-1">
                Sound / Format
              </label>
              <input
                type="text"
                value={formatLabel}
                onChange={(e) => setFormatLabel(e.target.value)}
                placeholder="4K DOLBY ATMOS"
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-zinc-400 mb-1">
                Seat Availability
              </label>
              <select
                value={availability}
                onChange={(e) => setAvailability(e.target.value as ShowtimeAvailability)}
                className={inputClass}
              >
                <option value="available">Available (Green)</option>
                <option value="fast_filling">Fast Filling (Amber)</option>
                <option value="almost_full">Almost Full (Rose)</option>
                <option value="sold_out">Sold Out (Muted)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-zinc-400 mb-1">
              Direct District URL (optional)
            </label>
            <input
              type="url"
              value={bookmyshowUrl}
              onChange={(e) => setBookmyshowUrl(e.target.value)}
              placeholder="https://www.district.in/movies/..."
              className={inputClass}
            />
          </div>

          <div className="flex items-center gap-4 flex-wrap pt-1 text-xs text-zinc-300">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={isNonCancellable}
                onChange={(e) => setIsNonCancellable(e.target.checked)}
                className="accent-orange-500"
              />
              Non-cancellable
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={hasMTicket}
                onChange={(e) => setHasMTicket(e.target.checked)}
                className="accent-emerald-500"
              />
              M-Ticket
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={hasFood}
                onChange={(e) => setHasFood(e.target.checked)}
                className="accent-amber-500"
              />
              F&amp;B
            </label>
          </div>

          <div className="flex items-center justify-between gap-2 pt-3 border-t border-white/[0.08]">
            <div>
              {showtime && onDeleted && (
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={deleting}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-rose-400 hover:bg-rose-500/12 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" size="sm" isLoading={saving} className="keep-white">
                {showtime ? 'Save' : 'Add Showtime'}
              </Button>
            </div>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};
