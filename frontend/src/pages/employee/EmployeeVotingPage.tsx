import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { pollApi } from '../../lib/api';
import { formatIndiaDateTime } from '../../lib/date';
import { splitAccentedTitle } from '../../lib/movieTheme';
import { usePollOptionImages } from '../../hooks/usePollOptionImages';
import { OptionThumbnail } from '../../components/poll/OptionThumbnail';
import { TrailerPreviewModal } from '../../components/poll/TrailerPreviewModal';
import { MovieTrailer, Poll } from '../../types';
import { Button, Badge, Modal, PollLoadingScreen } from '../../components/ui';
import {
  Vote, CheckCircle2, Lock, ArrowLeft,
  ShieldCheck, AlertCircle, Calendar,
  Clock, BarChart3, Info, Trophy, Crown,
  Clapperboard, Sparkles, Film, Ticket,
  UtensilsCrossed, Compass, Play
} from 'lucide-react';

export const EmployeeVotingPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [poll, setPoll] = useState<Poll | null>(null);
  const [loading, setLoading] = useState(true);

  // Voting state
  const [selectedOptionIds, setSelectedOptionIds] = useState<number[]>([]);
  const [ratingValue, setRatingValue] = useState<number>(8);
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
  const [voteLoading, setVoteLoading] = useState(false);
  const [voteError, setVoteError] = useState<string | null>(null);
  const [voteSuccess, setVoteSuccess] = useState(false);

  // Trailer preview modal state
  const trailerCacheRef = useRef<Record<string, MovieTrailer>>({});
  const trailerRequestIdRef = useRef(0);
  const [activeTrailerMovie, setActiveTrailerMovie] = useState<{ text: string; posterSrc?: string | null } | null>(null);
  const [activeTrailerData, setActiveTrailerData] = useState<MovieTrailer | null>(null);
  const [trailerLoading, setTrailerLoading] = useState(false);
  const [trailerError, setTrailerError] = useState<string | null>(null);

  // Real-time live second-by-second clock for auto-closure without reload
  const [nowMs, setNowMs] = useState(Date.now());

  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const endMs = poll?.end_datetime ? new Date(poll.end_datetime).getTime() : 0;
  const remainingMs = Math.max(0, endMs - nowMs);
  const isTimeExpired = endMs > 0 && nowMs >= endMs;
  const hasVoted = poll ? (poll.has_voted || voteSuccess) : false;
  const isClosed = poll ? (poll.status === 'closed' || isTimeExpired) : false;

  const canViewResults = Boolean(
    poll?.results_visibility !== 'admin_only' && (
      poll?.can_view_results ||
      (poll?.results_visibility === 'always') ||
      (poll?.results_visibility === 'after_closing' && isClosed) ||
      (poll?.results_visibility === 'after_voting' && (hasVoted || isClosed))
    )
  );

  // Auto-close confirmation modal if time expires while modal is open
  useEffect(() => {
    if (isTimeExpired && isConfirmModalOpen) {
      setIsConfirmModalOpen(false);
      setVoteError('Voting deadline has ended. Ballots are no longer accepting submissions.');
    }
  }, [isTimeExpired, isConfirmModalOpen]);

  const formatCountdown = (ms: number) => {
    if (ms <= 0) return 'Concluded';
    const totalSecs = Math.floor(ms / 1000);
    const days = Math.floor(totalSecs / 86400);
    const hours = Math.floor((totalSecs % 86400) / 3600);
    const mins = Math.floor((totalSecs % 3600) / 60);
    const secs = totalSecs % 60;

    if (days > 0) {
      return `${days}d ${hours}h left`;
    }
    if (hours > 0) {
      return `${hours}h ${String(mins).padStart(2, '0')}m left`;
    }
    return `${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s left`;
  };

  const loadPollData = async () => {
    if (!id) return;
    setLoading(true);
    try {
      const pollData = await pollApi.get(Number(id));
      setPoll(pollData);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPollData();
  }, [id]);

  const { themeMeta, getOptionImage, markImageFailed } = usePollOptionImages(poll);

  const isMoviePoll = Boolean(
    poll &&
    themeMeta.theme === 'movie' &&
    poll.voting_type !== 'rating' &&
    poll.voting_type !== 'yes_no'
  );

  const handleWatchTrailer = async (movieText: string, posterSrc?: string | null, forceRefresh = false) => {
    const trimmed = movieText.trim();
    if (!trimmed) return;

    const cacheKey = trimmed.toLowerCase();
    const storageKey = `sg_one_trailer_v5:${cacheKey}`;
    setActiveTrailerMovie({ text: trimmed, posterSrc });
    setTrailerError(null);

    if (!forceRefresh) {
      let cached = trailerCacheRef.current[cacheKey];
      if (!cached) {
        try {
          const raw = sessionStorage.getItem(storageKey);
          if (raw) cached = JSON.parse(raw) as MovieTrailer;
        } catch {
          // Ignore storage read errors
        }
      }
      if (cached && cached.video_id) {
        trailerCacheRef.current[cacheKey] = cached;
        setActiveTrailerData(cached);
        setTrailerLoading(false);
        return;
      }
    }

    const requestId = ++trailerRequestIdRef.current;
    setActiveTrailerData(null);
    setTrailerLoading(true);

    try {
      const data = await pollApi.resolveTrailer(trimmed);
      if (trailerRequestIdRef.current !== requestId) return;
      setActiveTrailerData(data);
      if (data.video_id) {
        trailerCacheRef.current[cacheKey] = data;
        try {
          sessionStorage.setItem(storageKey, JSON.stringify(data));
        } catch {
          // Ignore storage quota errors
        }
      } else {
        setTrailerError(`Could not find an embeddable official YouTube trailer for "${trimmed}".`);
      }
    } catch {
      if (trailerRequestIdRef.current !== requestId) return;
      setTrailerError('Unable to fetch trailer preview right now. You can open YouTube directly below.');
    } finally {
      if (trailerRequestIdRef.current === requestId) {
        setTrailerLoading(false);
      }
    }
  };

  const handleCloseTrailer = () => {
    trailerRequestIdRef.current += 1;
    setActiveTrailerMovie(null);
    setActiveTrailerData(null);
    setTrailerLoading(false);
    setTrailerError(null);
  };

  const handleOptionToggle = (optionId: number) => {
    if (!poll) return;

    if (poll.voting_type === 'single_choice' || poll.voting_type === 'yes_no') {
      setSelectedOptionIds([optionId]);
    } else if (poll.voting_type === 'multiple_choice') {
      if (selectedOptionIds.includes(optionId)) {
        setSelectedOptionIds(selectedOptionIds.filter(o => o !== optionId));
      } else {
        setSelectedOptionIds([...selectedOptionIds, optionId]);
      }
    }
  };

  const handleVoteSubmit = async () => {
    if (!poll) return;

    // Strict last-minute client-side expiration check
    if (isClosed || isTimeExpired || (endMs > 0 && Date.now() >= endMs)) {
      setIsConfirmModalOpen(false);
      setVoteError('Voting deadline has passed. This poll has closed and your vote could not be submitted.');
      loadPollData();
      return;
    }

    setVoteError(null);
    setVoteLoading(true);

    try {
      const payload: any = {
        option_ids: poll.voting_type !== 'rating' ? selectedOptionIds : [],
        rating_value: poll.voting_type === 'rating' ? ratingValue : undefined,
      };

      await pollApi.vote(poll.id, payload);
      setIsConfirmModalOpen(false);
      setVoteSuccess(true);
      loadPollData();
    } catch (err: any) {
      setVoteError(err.response?.data?.error || 'Failed to submit vote. Please try again.');
      if (err.response?.status === 400 && String(err.response?.data?.error).includes('closed')) {
        loadPollData();
      }
    } finally {
      setVoteLoading(false);
    }
  };

  if (loading) {
    return <PollLoadingScreen />;
  }

  if (!poll) {
    return (
      <div className="w-full text-center py-12">
        <p className="text-[#567067] dark:text-[#8eb0a5]">Poll not found or access restricted.</p>
        <Button onClick={() => navigate('/employee')} className="mt-4">Back to Dashboard</Button>
      </div>
    );
  }

  const renderThemeBadgeIcon = () => {
    switch (themeMeta.theme) {
      case 'theatre':
        return <Ticket className="w-3 h-3 text-[#197a5a] dark:text-[#9ef5d8]" />;
      case 'movie':
        return <Film className="w-3 h-3 text-[#197a5a] dark:text-[#9ef5d8]" />;
      case 'food':
        return <UtensilsCrossed className="w-3 h-3 text-[#197a5a] dark:text-[#9ef5d8]" />;
      case 'outing':
        return <Compass className="w-3 h-3 text-[#197a5a] dark:text-[#9ef5d8]" />;
      case 'confirmation':
        return <CheckCircle2 className="w-3 h-3 text-[#197a5a] dark:text-[#9ef5d8]" />;
      case 'sports':
        return <Trophy className="w-3 h-3 text-[#197a5a] dark:text-[#9ef5d8]" />;
      default:
        return null;
    }
  };

  const renderTitleIcon = () => {
    switch (themeMeta.theme) {
      case 'theatre':
        return <Ticket className="w-4 h-4" />;
      case 'movie':
        return <Clapperboard className="w-4 h-4" />;
      case 'food':
        return <UtensilsCrossed className="w-4 h-4" />;
      case 'outing':
        return <Compass className="w-4 h-4" />;
      case 'confirmation':
        return <CheckCircle2 className="w-4 h-4" />;
      case 'sports':
        return <Trophy className="w-4 h-4" />;
      default:
        return null;
    }
  };

  const { prefix: titlePrefix, highlight: titleHighlight } = splitAccentedTitle(poll.title);
  const descriptionParagraphs = poll.description
    ? poll.description.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)
    : [];

  return (
    <div className="w-full space-y-5">
      {/* Back Button */}
      <button
        onClick={() => navigate('/employee')}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#567067] dark:text-[#8eb0a5] hover:text-[#157253] dark:text-[#9ef5d8] transition-colors cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Polls</span>
      </button>

      {/* =====================================================================
          1. HERO SECTION (Dynamic Content-Based Visuals)
         ===================================================================== */}
      <section className="relative overflow-hidden rounded-2xl border border-[#0b241e]/12 dark:border-[#b8fee6]/16 bg-gradient-to-br from-[#0d183b] via-[#0b1533] to-[#17123b] shadow-[0_20px_50px_rgba(2,6,23,0.75)]">
        {/* Ambient Cinematic Spotlight Glows */}
        <div className="pointer-events-none absolute -top-24 -left-16 h-64 w-64 rounded-full bg-[#d8f7ea] dark:bg-[#9ef5d8]/16 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 right-10 h-64 w-64 rounded-full bg-violet-600/20 blur-3xl" />

        <div className="relative grid grid-cols-1 md:grid-cols-12 items-stretch">
          {/* Left Visual Column */}
          <div className="relative md:col-span-5 min-h-[190px] sm:min-h-[220px] md:min-h-[280px] overflow-hidden bg-[#09122d]">
            {themeMeta.heroImage ? (
              <>
                <img
                  src={themeMeta.heroImage}
                  alt={themeMeta.heroImageAlt}
                  className={`absolute inset-0 h-full w-full object-cover scale-[1.03] ${
                    themeMeta.theme === 'movie'
                      ? 'object-[76%_center] md:object-[72%_center]'
                      : 'object-center'
                  }`}
                />
                {/* Seamless Edge Blending into Hero Card */}
                <div className="absolute inset-0 bg-gradient-to-t from-[#0d183b] via-transparent to-transparent md:hidden" />
                <div className="hidden md:block absolute inset-0 bg-gradient-to-r from-transparent via-[#0b1533]/25 to-[#0c1636]" />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0b1533]/70 via-transparent to-[#09122d]/30" />
              </>
            ) : (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-6 bg-gradient-to-br from-blue-950/80 via-indigo-950/60 to-[#0c1636] border-b md:border-b-0 md:border-r border-[#0b241e]/12 dark:border-[#b8fee6]/16">
                <div className="w-20 h-20 rounded-2xl bg-gradient-to-tr from-blue-600 via-indigo-500 to-sky-400 flex items-center justify-center text-white shadow-2xl shadow-blue-500/30 ring-1 ring-white/20">
                  {themeMeta.theme === 'sports' ? <Trophy className="w-10 h-10" /> : <Vote className="w-10 h-10" />}
                </div>
                <span className="mt-3 text-[11px] font-mono uppercase tracking-widest text-[#157253] dark:text-[#9ef5d8]/80">
                  {themeMeta.badgeLabel || 'Official Company Ballot'}
                </span>
              </div>
            )}
          </div>

          {/* Right Content Column */}
          <div className="md:col-span-7 p-5 sm:p-7 flex flex-col justify-between gap-5">
            <div className="space-y-3.5">
              {/* Header Badges Row */}
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 flex-wrap">
                  {poll.category_name && (
                    <Badge variant="blue">{poll.category_name}</Badge>
                  )}
                  {poll.anonymous_voting && (
                    <Badge variant="purple" className="flex items-center gap-1">
                      <Lock className="w-2.5 h-2.5" /> Anonymous Ballot
                    </Badge>
                  )}
                  {themeMeta.badgeLabel && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-sky-500/15 text-[#157253] dark:text-[#9ef5d8] border border-sky-400/30">
                      {renderThemeBadgeIcon()}
                      {themeMeta.badgeLabel}
                    </span>
                  )}
                </div>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-indigo-500/15 text-indigo-200 border border-indigo-400/30 capitalize">
                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-400" />
                  {poll.voting_type.replace('_', ' ')}
                </span>
              </div>

              {/* Hero Title */}
              <h1 className="text-xl sm:text-2xl lg:text-[28px] font-black text-[#0b241e] dark:text-white leading-tight tracking-tight flex items-start gap-2.5">
                {renderTitleIcon() && (
                  <span className="mt-0.5 w-8 h-8 rounded-lg bg-blue-500/20 border border-[#0b241e]/12 dark:border-[#b8fee6]/16 flex items-center justify-center shrink-0 text-[#157253] dark:text-[#9ef5d8]">
                    {renderTitleIcon()}
                  </span>
                )}
                <span>
                  {titlePrefix && <span className="text-[#0b241e] dark:text-white">{titlePrefix}</span>}
                  <span className={titlePrefix ? 'bg-gradient-to-r from-sky-300 via-blue-400 to-violet-400 bg-clip-text text-transparent' : 'text-[#0b241e] dark:text-white'}>
                    {titleHighlight}
                  </span>
                </span>
              </h1>

              {/* Description with Improved Typography & Callout Highlight */}
              {descriptionParagraphs.length > 0 && (
                <div className="space-y-2.5 text-xs sm:text-sm text-[#1c3830] dark:text-[#d5ebe3] leading-relaxed">
                  {descriptionParagraphs.map((para, idx) => {
                    const isNotice = /^please note/i.test(para);
                    if (isNotice) {
                      return (
                        <div
                          key={idx}
                          className="flex items-start gap-2.5 rounded-xl bg-blue-950/60 border border-[#0b241e]/12 dark:border-[#b8fee6]/16 px-3.5 py-2.5 text-xs sm:text-[13px] text-[#1c3830] dark:text-[#d5ebe3]"
                        >
                          <Info className="w-4 h-4 text-[#197a5a] dark:text-[#9ef5d8] shrink-0 mt-0.5" />
                          <p className="whitespace-pre-wrap break-words">{para}</p>
                        </div>
                      );
                    }
                    const isSignOff = /^thank you!?$/i.test(para);
                    return (
                      <p
                        key={idx}
                        className={`whitespace-pre-wrap break-words ${
                          isSignOff ? 'font-semibold text-[#0b241e] dark:text-white pt-0.5' : ''
                        }`}
                      >
                        {para}
                      </p>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Voting Deadline & Status Pill Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 bg-[#eef5f2] dark:bg-[#071a15]/80 rounded-xl border border-[#0b241e]/14 dark:border-[#b8fee6]/18 backdrop-blur-sm">
              <div className="flex items-center gap-2 text-xs sm:text-[13px] text-[#39544b] dark:text-[#aecbc1]">
                <Calendar className="w-4 h-4 text-[#197a5a] dark:text-[#9ef5d8] shrink-0" />
                <span>
                  Voting Deadline:{' '}
                  <strong className="text-sky-200 font-mono tracking-tight">
                    {formatIndiaDateTime(poll.end_datetime, true)}
                  </strong>
                </span>
              </div>

              <div className="shrink-0">
                {isClosed ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-500/15 border border-amber-400/40 text-amber-300 shadow-sm shadow-amber-500/10">
                    <Clock className="w-3.5 h-3.5 text-amber-400" />
                    Voting Closed
                  </span>
                ) : remainingMs < 120000 ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold font-mono bg-rose-500/20 border border-rose-500/40 text-rose-300 animate-pulse">
                    <Clock className="w-3.5 h-3.5 text-rose-400 animate-spin" />
                    Closes in: {formatCountdown(remainingMs)}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold font-mono bg-[#d8f7ea] dark:bg-[#9ef5d8]/14 border border-[#0b241e]/12 dark:border-[#b8fee6]/16 text-[#157253] dark:text-[#9ef5d8]">
                    <Clock className="w-3.5 h-3.5 text-[#197a5a] dark:text-[#9ef5d8]" />
                    Time Remaining: {formatCountdown(remainingMs)}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          2. SEPARATE VOTING CONFIRMATION / STATUS BANNERS
         ===================================================================== */}
      {hasVoted && (
        <div className="relative overflow-hidden rounded-2xl border border-emerald-400/40 bg-gradient-to-r from-emerald-950/90 via-emerald-900/50 to-teal-900/40 px-5 py-4 shadow-[0_10px_30px_rgba(16,185,129,0.12)] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-full bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-300 shrink-0 shadow-inner">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="font-bold text-sm sm:text-base text-emerald-300 tracking-tight">
                Your Vote Has Been Counted
              </p>
              <p className="text-xs sm:text-sm text-emerald-100/80 mt-0.5">
                Thank you for participating! Your ballot for this poll has been securely recorded.
              </p>
            </div>
          </div>
          <div className="hidden sm:flex items-center gap-2 shrink-0 text-amber-300/35 pr-2 pointer-events-none select-none">
            <Sparkles className="w-5 h-5 text-emerald-300/40" />
            <Trophy className="w-9 h-9 text-amber-300/30" />
          </div>
        </div>
      )}

      {isClosed && !hasVoted && (
        <div className="rounded-2xl border border-amber-400/35 bg-gradient-to-r from-amber-950/70 via-amber-900/30 to-slate-900/80 px-5 py-4 flex items-center gap-3.5 text-amber-200 shadow-lg">
          <div className="w-10 h-10 rounded-full bg-amber-500/15 border border-amber-400/30 flex items-center justify-center shrink-0">
            <AlertCircle className="w-5 h-5 text-amber-400" />
          </div>
          <div>
            <p className="font-bold text-sm sm:text-base text-[#0b241e] dark:text-white">Voting Period Has Concluded</p>
            <p className="text-xs sm:text-sm text-[#39544b] dark:text-[#aecbc1] mt-0.5">
              This poll closed on <strong className="text-amber-200">{formatIndiaDateTime(poll.end_datetime, true)}</strong>. Ballots are no longer accepting submissions.
            </p>
          </div>
        </div>
      )}

      {voteError && (
        <div className="p-4 bg-rose-500/10 border border-rose-500/30 rounded-2xl text-xs sm:text-sm text-rose-300 flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
          <span>{voteError}</span>
        </div>
      )}

      {/* =====================================================================
          3. REDESIGNED RESULTS SECTION (Thumbnails, Blue Your Vote, Gold Winner)
         ===================================================================== */}
      {canViewResults && (
        <section className="p-5 sm:p-6 rounded-2xl border border-[#28a97d]/30 dark:border-[#9ef5d8]/24 bg-gradient-to-b from-[#0c1636]/95 to-[#070f24]/95 shadow-2xl space-y-5">
          <div className="flex items-center justify-between flex-wrap gap-3 pb-1 border-b border-[#0b241e]/10 dark:border-[#b8fee6]/14">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500/25 to-indigo-500/20 border border-[#0b241e]/12 dark:border-[#b8fee6]/16 flex items-center justify-center text-[#157253] dark:text-[#9ef5d8] shadow-inner">
                <BarChart3 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base sm:text-lg font-extrabold text-[#0b241e] dark:text-white flex items-center gap-2.5 flex-wrap">
                  <span>{isClosed ? 'Final Poll Results' : 'Live Poll Results'}</span>
                  <span
                    className={`text-[11px] px-2.5 py-0.5 rounded-full font-bold tracking-wide border ${
                      isClosed
                        ? 'bg-amber-500/20 text-amber-300 border-amber-400/40'
                        : 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                    }`}
                  >
                    {isClosed ? 'Final Tally' : 'Live Standings'}
                  </span>
                </h3>
                <p className="text-xs text-[#567067] dark:text-[#8eb0a5] mt-0.5">
                  {poll.results_visibility === 'always'
                    ? 'Real-time voting tally updated dynamically'
                    : isClosed
                    ? 'Official verified tally for this concluded ballot'
                    : 'Live vote distribution and percentages'}
                </p>
              </div>
            </div>

            <div className="text-right">
              <div className="text-sm sm:text-base font-extrabold text-[#0b241e] dark:text-white tabular-nums">
                {poll.total_votes ?? 0} {poll.total_votes === 1 ? 'Vote' : 'Votes'}
              </div>
              {typeof poll.participation_rate === 'number' && (
                <div className="text-[11px] text-[#567067] dark:text-[#8eb0a5] font-mono">
                  ({poll.participation_rate}% Turnout)
                </div>
              )}
            </div>
          </div>

          {/* Rating Poll Results */}
          {poll.voting_type === 'rating' ? (
            <div className="p-6 bg-white/85 dark:bg-[#0c241d]/85 border border-[#0b241e]/10 dark:border-[#b8fee6]/14 rounded-xl text-center space-y-2">
              <div className="text-4xl font-black text-[#197a5a] dark:text-[#9ef5d8] font-mono">
                {poll.rating_stats?.average ?? 0} <span className="text-base text-[#567067] dark:text-[#8eb0a5] font-normal">/ 10</span>
              </div>
              <p className="text-xs sm:text-sm text-[#567067] dark:text-[#8eb0a5]">
                Average Rating Score across {poll.rating_stats?.total ?? poll.total_votes ?? 0} submission(s)
              </p>
            </div>
          ) : (
            /* Option Breakdown with Thumbnails & Animated Progress Bars */
            (() => {
              const maxVotes = Math.max(0, ...poll.options.map((o) => o.vote_count ?? 0));
              const winningCount = maxVotes > 0 ? poll.options.filter((o) => (o.vote_count ?? 0) === maxVotes).length : 0;
              const isTie = winningCount > 1;

              return (
                <div className="space-y-3 pt-1">
                  {poll.options.map((opt, idx) => {
                    const isMyChoice = (poll.my_selections || []).includes(opt.id) || selectedOptionIds.includes(opt.id);
                    const pct = opt.percentage ?? 0;
                    const votes = opt.vote_count ?? 0;
                    const isWinner = isClosed && maxVotes > 0 && votes === maxVotes;
                    const posterSrc = getOptionImage(opt.id);

                    return (
                      <div
                        key={opt.id}
                        className={`relative rounded-xl border px-3.5 py-3 sm:px-4 transition-all ${
                          isWinner && isMyChoice
                            ? 'bg-gradient-to-r from-amber-500/20 via-blue-600/15 to-amber-950/20 border-amber-400/75 shadow-[0_0_24px_rgba(245,158,11,0.22)]'
                            : isWinner
                            ? 'bg-gradient-to-r from-amber-500/20 via-amber-500/10 to-yellow-950/20 border-amber-400/75 shadow-[0_0_24px_rgba(245,158,11,0.2)]'
                            : isMyChoice
                            ? 'bg-gradient-to-r from-blue-600/25 via-blue-600/15 to-indigo-950/25 border-[#0b241e]/12 dark:border-[#b8fee6]/16 shadow-[0_0_20px_rgba(59,130,246,0.2)]'
                            : 'bg-white/90 dark:bg-[#0c221c]/90 border-[#0b241e]/10 dark:border-[#b8fee6]/14 hover:border-[#0b241e]/14 dark:border-[#b8fee6]/18'
                        }`}
                      >
                        {/* Golden Crown Accent on Winner */}
                        {isWinner && (
                          <span
                            title={isTie ? 'Tied Winner' : 'Winning Option'}
                            className="absolute -top-2.5 -left-2.5 w-6 h-6 rounded-full bg-gradient-to-br from-amber-300 via-yellow-400 to-amber-500 text-slate-950 shadow-md shadow-amber-500/50 flex items-center justify-center -rotate-12 ring-2 ring-[#070f24]"
                          >
                            <Crown className="w-3.5 h-3.5 stroke-[2.5]" />
                          </span>
                        )}

                        <div className="flex flex-col md:grid md:grid-cols-12 md:items-center gap-2.5 md:gap-4">
                          {/* Left: Thumbnail + Title + Badges + Mobile Count */}
                          <div className="md:col-span-5 flex items-center justify-between gap-2.5 min-w-0">
                            <div className="flex items-center gap-3 min-w-0">
                              {posterSrc ? (
                                <OptionThumbnail
                                  src={posterSrc}
                                  alt={opt.text}
                                  size="md"
                                  isWinner={isWinner}
                                  isSelected={isMyChoice}
                                  onError={() => markImageFailed(opt.id)}
                                />
                              ) : (
                                <div
                                  className={`w-12 h-12 sm:w-14 sm:h-14 rounded-md shrink-0 flex items-center justify-center font-mono text-xs font-bold border ${
                                    isWinner
                                      ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                                      : isMyChoice
                                      ? 'bg-blue-500/20 border-[#0b241e]/12 dark:border-[#b8fee6]/16 text-[#157253] dark:text-[#9ef5d8]'
                                      : 'bg-white/85 dark:bg-[#0c241d]/85 border-[#0b241e]/10 dark:border-[#b8fee6]/14 text-[#567067] dark:text-[#8eb0a5]'
                                  }`}
                                >
                                  {String(idx + 1).padStart(2, '0')}
                                </div>
                              )}

                              <div className="flex items-center gap-2 min-w-0 flex-wrap">
                                <span
                                  className={`text-sm font-bold truncate max-w-full ${
                                    isWinner || isMyChoice ? 'text-[#0b241e] dark:text-white' : 'text-[#0b241e] dark:text-[#ecf7f2]'
                                  }`}
                                >
                                  {opt.text}
                                </span>

                                {isWinner && (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/25 text-amber-200 border border-amber-400/55 shrink-0 inline-flex items-center gap-1 shadow-sm">
                                    <Trophy className="w-2.5 h-2.5 text-amber-300" />
                                    {isTie ? 'Tied Winner' : 'Winner'}
                                  </span>
                                )}

                                {isMyChoice && (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/30 text-blue-100 border border-[#0b241e]/12 dark:border-[#b8fee6]/16 shrink-0 inline-flex items-center gap-1 shadow-sm">
                                    <CheckCircle2 className="w-2.5 h-2.5 text-[#157253] dark:text-[#9ef5d8]" />
                                    Your Vote
                                  </span>
                                )}

                                {isMoviePoll && !/^option\s*\d+$/i.test(opt.text.trim()) && (
                                  <button
                                    type="button"
                                    onClick={() => handleWatchTrailer(opt.text, posterSrc)}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 hover:text-white border border-rose-400/35 hover:border-rose-400/60 transition-colors cursor-pointer shrink-0"
                                    title={`Watch ${opt.text} official trailer`}
                                  >
                                    <Play className="w-2.5 h-2.5 fill-current text-rose-400" />
                                    <span>Watch Trailer</span>
                                  </button>
                                )}
                              </div>
                            </div>

                            {/* Mobile-only Vote Count */}
                            <div className="md:hidden text-right shrink-0 font-mono text-xs tabular-nums">
                              <span className={`font-bold ${isWinner ? 'text-amber-300' : 'text-[#0b241e] dark:text-white'}`}>
                                {votes} {votes === 1 ? 'vote' : 'votes'}
                              </span>
                              <span className={`ml-1 font-semibold ${isWinner ? 'text-amber-200/80' : 'text-[#567067] dark:text-[#8eb0a5]'}`}>
                                ({pct}%)
                              </span>
                            </div>
                          </div>

                          {/* Middle: Animated Progress Bar */}
                          <div className="md:col-span-5">
                            <div className="h-2.5 w-full bg-[#eef5f2] dark:bg-[#071a15]/80 rounded-full overflow-hidden border border-[#0b241e]/10 dark:border-[#b8fee6]/14 p-[1px]">
                              <div
                                className={`h-full rounded-full transition-all duration-700 ease-out relative overflow-hidden ${
                                  votes > 0 ? 'progress-bar-animated' : ''
                                } ${
                                  isWinner
                                    ? 'bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-300 shadow-[0_0_12px_rgba(251,191,36,0.55)]'
                                    : isMyChoice
                                    ? 'bg-gradient-to-r from-blue-600 via-blue-400 to-sky-400 shadow-[0_0_10px_rgba(56,189,248,0.45)]'
                                    : 'bg-gradient-to-r from-blue-700 via-blue-600 to-sky-500'
                                }`}
                                style={{ width: `${Math.max(pct, votes > 0 ? 3 : 0)}%` }}
                              />
                            </div>
                          </div>

                          {/* Desktop-only Vote Count */}
                          <div className="hidden md:block md:col-span-2 text-right font-mono text-xs sm:text-sm tabular-nums shrink-0">
                            <span className={`font-extrabold ${isWinner ? 'text-amber-300' : 'text-[#0b241e] dark:text-white'}`}>
                              {votes} {votes === 1 ? 'vote' : 'votes'}
                            </span>
                            <span className={`ml-1.5 font-semibold text-xs ${isWinner ? 'text-amber-200/85' : 'text-[#567067] dark:text-[#8eb0a5]'}`}>
                              ({pct}%)
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })()
          )}
        </section>
      )}

      {/* =====================================================================
          4. ACTIVE VOTING OPTIONS SELECTOR (If eligible and poll is open)
         ===================================================================== */}
      {!hasVoted && !isClosed && (
        <section className="p-5 sm:p-6 rounded-2xl border border-[#28a97d]/30 dark:border-[#9ef5d8]/24 bg-gradient-to-b from-[#0c1636]/95 to-[#070f24]/95 shadow-2xl space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="text-xs font-bold uppercase tracking-wider text-[#39544b] dark:text-[#aecbc1]">
              {poll.voting_type === 'multiple_choice' ? 'Select all that apply:' : 'Select your choice:'}
            </div>

            {!canViewResults && (
              <div className="text-xs flex items-center gap-1.5">
                {poll.results_visibility === 'after_voting' && (
                  <span className="text-[#197a5a] dark:text-[#9ef5d8] flex items-center gap-1">
                    <Info className="w-3.5 h-3.5" /> Results will appear after voting
                  </span>
                )}
                {poll.results_visibility === 'after_closing' && (
                  <span className="text-amber-300 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" /> Results revealed after deadline closes
                  </span>
                )}
                {poll.results_visibility === 'admin_only' && (
                  <span className="text-[#567067] dark:text-[#8eb0a5] flex items-center gap-1">
                    <Lock className="w-3.5 h-3.5" /> Results confidential (admin only)
                  </span>
                )}
              </div>
            )}
          </div>

          {poll.voting_type === 'rating' ? (
            <div className="p-6 bg-[#eef5f2] dark:bg-[#071a15]/80 border border-[#0b241e]/10 dark:border-[#b8fee6]/14 rounded-xl text-center space-y-4">
              <div className="text-4xl font-black text-[#197a5a] dark:text-[#9ef5d8] font-mono">{ratingValue} / 10</div>
              <input
                type="range"
                min="1"
                max="10"
                value={ratingValue}
                onChange={(e) => setRatingValue(Number(e.target.value))}
                className="w-full accent-blue-600 h-2 bg-[#e5eeea] dark:bg-[#14332a]/85 rounded-lg cursor-pointer"
              />
              <div className="flex justify-between text-[11px] text-[#6a837a] dark:text-[#6f9285] font-bold px-1">
                <span>1 (Lowest)</span>
                <span>5 (Neutral)</span>
                <span>10 (Highest)</span>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {poll.options.map((opt) => {
                const isSelected = selectedOptionIds.includes(opt.id);
                const posterSrc = getOptionImage(opt.id);
                const showTrailerBtn = isMoviePoll && !/^option\s*\d+$/i.test(opt.text.trim());
                return (
                  <div
                    key={opt.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => handleOptionToggle(opt.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleOptionToggle(opt.id);
                      }
                    }}
                    className={`w-full p-3.5 rounded-xl border text-left flex items-center justify-between gap-3 transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 ${
                      isSelected
                        ? 'border-[#0b241e]/12 dark:border-[#b8fee6]/16 bg-gradient-to-r from-blue-600/25 to-indigo-600/15 shadow-[0_0_18px_rgba(59,130,246,0.2)] text-[#0b241e] dark:text-white font-semibold'
                        : 'border-[#0b241e]/10 dark:border-[#b8fee6]/14 bg-white/90 dark:bg-[#0c221c]/90 text-[#1c3830] dark:text-[#d5ebe3] hover:border-[#0b241e]/14 dark:border-[#b8fee6]/18 hover:bg-[#0e1a3a]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {posterSrc && (
                        <OptionThumbnail
                          src={posterSrc}
                          alt={opt.text}
                          size="md"
                          isSelected={isSelected}
                          onError={() => markImageFailed(opt.id)}
                        />
                      )}
                      <span className="text-sm font-semibold truncate">{opt.text}</span>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      {showTrailerBtn && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleWatchTrailer(opt.text, posterSrc);
                          }}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 hover:text-white border border-rose-400/35 hover:border-rose-400/60 transition-colors cursor-pointer shrink-0"
                          title={`Watch ${opt.text} official trailer`}
                        >
                          <Play className="w-3 h-3 fill-current text-rose-400" />
                          <span>Watch Trailer</span>
                        </button>
                      )}
                      <div
                        className={`w-5 h-5 rounded-full border shrink-0 flex items-center justify-center transition-colors ${
                          isSelected ? 'border-[#0b241e]/12 dark:border-[#b8fee6]/16 bg-blue-600 text-white' : 'border-[#0b241e]/14 dark:border-[#b8fee6]/18 bg-white/85 dark:bg-[#0c241d]/85'
                        }`}
                      >
                        {isSelected && <div className="w-2 h-2 rounded-full bg-white" />}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <Button
            size="lg"
            className="w-full mt-2 font-bold tracking-wide bg-gradient-to-r from-[#0e3229] via-[#144437] to-[#1a5948] dark:from-[#b8fee6] dark:via-[#9ef5d8] dark:to-[#6ee7b7] dark:text-[#07201a] hover:from-[#144236] hover:to-[#226e58] dark:hover:from-[#d0ffef] dark:hover:to-[#9ef5d8] shadow-lg shadow-blue-500/25"
            disabled={poll.voting_type !== 'rating' && selectedOptionIds.length === 0}
            onClick={() => setIsConfirmModalOpen(true)}
          >
            Submit My Vote
          </Button>
        </section>
      )}

      {/* =====================================================================
          5. READ-ONLY OPTIONS (When results are NOT visible to employee)
         ===================================================================== */}
      {(hasVoted || isClosed) && !canViewResults && (
        <section className="p-5 sm:p-6 rounded-2xl border border-[#28a97d]/30 dark:border-[#9ef5d8]/24 bg-gradient-to-b from-[#0c1636]/95 to-[#070f24]/95 shadow-2xl space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-[#39544b] dark:text-[#aecbc1]">
              Ballot Options ({poll.options.length}):
            </span>
            <Badge variant={hasVoted ? 'emerald' : 'amber'}>
              {hasVoted ? 'Submitted' : 'Voting Closed'}
            </Badge>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {poll.options.map((opt) => {
              const isMyChoice = (poll.my_selections || []).includes(opt.id) || selectedOptionIds.includes(opt.id);
              const posterSrc = getOptionImage(opt.id);
              return (
                <div
                  key={opt.id}
                  className={`w-full p-3.5 rounded-xl border flex items-center justify-between gap-3 transition-colors ${
                    isMyChoice
                      ? 'border-[#0b241e]/12 dark:border-[#b8fee6]/16 bg-gradient-to-r from-blue-600/25 to-indigo-950/25 text-white shadow-[0_0_18px_rgba(59,130,246,0.18)]'
                      : 'border-[#0b241e]/10 dark:border-[#b8fee6]/14 bg-white/90 dark:bg-[#0c221c]/90 text-[#39544b] dark:text-[#aecbc1]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {posterSrc && (
                      <OptionThumbnail
                        src={posterSrc}
                        alt={opt.text}
                        size="md"
                        isSelected={isMyChoice}
                        onError={() => markImageFailed(opt.id)}
                      />
                    )}
                    <span className="text-sm font-medium truncate">{opt.text}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {isMoviePoll && !/^option\s*\d+$/i.test(opt.text.trim()) && (
                      <button
                        type="button"
                        onClick={() => handleWatchTrailer(opt.text, posterSrc)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 hover:text-white border border-rose-400/35 hover:border-rose-400/60 transition-colors cursor-pointer shrink-0"
                        title={`Watch ${opt.text} official trailer`}
                      >
                        <Play className="w-3 h-3 fill-current text-rose-400" />
                        <span>Watch Trailer</span>
                      </button>
                    )}
                    {isMyChoice ? (
                      <span className="flex items-center gap-1 text-[11px] text-blue-100 font-bold bg-blue-500/30 px-2.5 py-1 rounded-full border border-[#0b241e]/12 dark:border-[#b8fee6]/16 shrink-0">
                        <CheckCircle2 className="w-3 h-3 text-[#157253] dark:text-[#9ef5d8]" />
                        Your Vote
                      </span>
                    ) : (
                      <span className="text-[11px] text-[#6a837a] dark:text-[#6f9285] font-mono shrink-0">Ballot Choice</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {poll.results_visibility === 'admin_only' && (
            <div className="p-4 bg-[#eef5f2] dark:bg-[#071a15]/80 border border-[#0b241e]/10 dark:border-[#b8fee6]/14 rounded-xl flex items-center gap-3 text-xs text-[#567067] dark:text-[#8eb0a5]">
              <Lock className="w-4 h-4 text-[#6a837a] dark:text-[#6f9285] shrink-0" />
              <div>
                <span className="font-semibold text-[#39544b] dark:text-[#aecbc1]">Confidential Ballot Results</span>
                <p className="text-[#567067] dark:text-[#8eb0a5] mt-0.5">
                  As per administrator poll settings, results are confidential and restricted to admin review only.
                </p>
              </div>
            </div>
          )}

          {poll.results_visibility === 'after_closing' && !isClosed && (
            <div className="p-4 bg-[#e6f7f0] dark:bg-[#9ef5d8]/10 border border-[#28a97d]/30 dark:border-[#9ef5d8]/24 rounded-xl flex items-center gap-3 text-xs text-[#157253] dark:text-[#9ef5d8]">
              <Clock className="w-4 h-4 text-[#197a5a] dark:text-[#9ef5d8] shrink-0" />
              <div>
                <span className="font-semibold text-[#0b241e] dark:text-white">Results Pending Poll Conclusion</span>
                <p className="text-[#39544b] dark:text-[#aecbc1] mt-0.5">
                  Results are hidden while voting is underway. The official results will be revealed automatically once this poll closes on <strong className="text-blue-200">{formatIndiaDateTime(poll.end_datetime, true)}</strong>.
                </p>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Confidential Anonymous Guarantee Note */}
      {poll.anonymous_voting && (
        <div className="p-3.5 bg-purple-500/10 border border-purple-500/25 rounded-xl flex items-center gap-2.5 text-xs text-purple-200">
          <ShieldCheck className="w-4 h-4 shrink-0 text-purple-400" />
          <span>Anonymous Voting Enabled: Your response is encrypted and completely dissociated from your employee profile.</span>
        </div>
      )}

      {/* Confirmation Modal */}
      <Modal
        isOpen={isConfirmModalOpen}
        onClose={() => setIsConfirmModalOpen(false)}
        title="Confirm Vote Submission"
        description="Please confirm your selection"
      >
        <div className="space-y-4 text-sm text-[#39544b] dark:text-[#aecbc1]">
          <p>
            Are you sure you want to submit your vote for:
          </p>
          <div className="p-3 bg-[#eef5f2] dark:bg-[#071a15]/80 border border-[#0b241e]/10 dark:border-[#b8fee6]/14 rounded-lg font-bold text-[#0b241e] dark:text-white">
            {poll.title}
          </div>
          <p className="text-xs text-[#567067] dark:text-[#8eb0a5]">
            Note: You can only vote once per poll. Once confirmed, your ballot cannot be altered.
          </p>
          <div className="pt-2 flex justify-end gap-2 border-t border-[#0b241e]/10 dark:border-[#b8fee6]/14">
            <Button variant="outline" onClick={() => setIsConfirmModalOpen(false)}>
              Review Choice
            </Button>
            <Button onClick={handleVoteSubmit} isLoading={voteLoading}>
              Confirm & Submit
            </Button>
          </div>
        </div>
      </Modal>
      {/* Official YouTube Trailer Preview Modal */}
      <TrailerPreviewModal
        isOpen={Boolean(activeTrailerMovie)}
        movieName={activeTrailerMovie?.text || ''}
        posterSrc={activeTrailerMovie?.posterSrc}
        trailer={activeTrailerData}
        loading={trailerLoading}
        error={trailerError}
        onClose={handleCloseTrailer}
        onRetry={() =>
          activeTrailerMovie &&
          handleWatchTrailer(activeTrailerMovie.text, activeTrailerMovie.posterSrc, true)
        }
      />
    </div>
  );
};
