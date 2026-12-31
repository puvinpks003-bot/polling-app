import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { pollApi } from '../../lib/api';
import { formatIndiaDateTime } from '../../lib/date';
import { useTheme } from '../../context/ThemeContext';
import { usePollOptionImages } from '../../hooks/usePollOptionImages';
import { OptionThumbnail } from '../../components/poll/OptionThumbnail';
import { PollHeroCollage } from '../../components/poll/PollHeroCollage';
import { TrailerPreviewModal } from '../../components/poll/TrailerPreviewModal';
import { MovieTrailer, Poll } from '../../types';
import { Button, Badge, Modal, PollLoadingScreen } from '../../components/ui';
import {
  Vote,
  CheckCircle2,
  Lock,
  ArrowLeft,
  ShieldCheck,
  AlertCircle,
  Calendar,
  Clock,
  BarChart3,
  Info,
  Trophy,
  Crown,
  Clapperboard,
  Sparkles,
  Film,
  Ticket,
  UtensilsCrossed,
  Compass,
  Play,
} from 'lucide-react';

export const EmployeeVotingPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { isDark } = useTheme();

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
  const [activeTrailerMovie, setActiveTrailerMovie] = useState<{
    text: string;
    posterSrc?: string | null;
  } | null>(null);
  const [activeTrailerData, setActiveTrailerData] = useState<MovieTrailer | null>(null);
  const [trailerLoading, setTrailerLoading] = useState(false);
  const [trailerError, setTrailerError] = useState<string | null>(null);

  // Real-time live clock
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
  const hasVoted = poll ? poll.has_voted || voteSuccess : false;
  const isClosed = poll ? poll.status === 'closed' || isTimeExpired : false;

  const canViewResults = Boolean(
    poll?.results_visibility !== 'admin_only' &&
      (poll?.can_view_results ||
        poll?.results_visibility === 'always' ||
        (poll?.results_visibility === 'after_closing' && isClosed) ||
        (poll?.results_visibility === 'after_voting' && (hasVoted || isClosed)))
  );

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

    if (days > 0) return `${days}d ${hours}h left`;
    if (hours > 0) return `${hours}h ${String(mins).padStart(2, '0')}m left`;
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

  const handleWatchTrailer = async (
    movieText: string,
    posterSrc?: string | null,
    forceRefresh = false
  ) => {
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
          // ignore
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
          // ignore
        }
      } else {
        setTrailerError(`Could not find an embeddable official YouTube trailer for "${trimmed}".`);
      }
    } catch {
      if (trailerRequestIdRef.current !== requestId) return;
      setTrailerError(
        'Unable to fetch trailer preview right now. You can open YouTube directly below.'
      );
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
        setSelectedOptionIds(selectedOptionIds.filter((o) => o !== optionId));
      } else {
        setSelectedOptionIds([...selectedOptionIds, optionId]);
      }
    }
  };

  const handleVoteSubmit = async () => {
    if (!poll) return;

    if (isClosed || isTimeExpired || (endMs > 0 && Date.now() >= endMs)) {
      setIsConfirmModalOpen(false);
      setVoteError(
        'Voting deadline has passed. This poll has closed and your vote could not be submitted.'
      );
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
        <p className={isDark ? 'text-zinc-400' : 'text-zinc-600'}>
          Poll not found or access restricted.
        </p>
        <Button onClick={() => navigate('/employee')} className="mt-4 keep-white">
          Back to Dashboard
        </Button>
      </div>
    );
  }

  const renderThemeBadgeIcon = () => {
    const cls = 'w-3 h-3 text-amber-500';
    switch (themeMeta.theme) {
      case 'theatre':
        return <Ticket className={cls} />;
      case 'movie':
        return <Film className={cls} />;
      case 'food':
        return <UtensilsCrossed className={cls} />;
      case 'outing':
        return <Compass className={cls} />;
      case 'confirmation':
        return <CheckCircle2 className={cls} />;
      case 'sports':
        return <Trophy className={cls} />;
      default:
        return null;
    }
  };

  const renderTitleIcon = () => {
    const cls = 'w-4 h-4';
    switch (themeMeta.theme) {
      case 'theatre':
        return <Ticket className={cls} />;
      case 'movie':
        return <Clapperboard className={cls} />;
      case 'food':
        return <UtensilsCrossed className={cls} />;
      case 'outing':
        return <Compass className={cls} />;
      case 'confirmation':
        return <CheckCircle2 className={cls} />;
      case 'sports':
        return <Trophy className={cls} />;
      default:
        return null;
    }
  };

  const descriptionParagraphs = poll.description
    ? poll.description
        .split(/\n\s*\n/)
        .map((p) => p.trim())
        .filter(Boolean)
    : [];

  const cardSurface = isDark
    ? 'v32-card border-white/[0.11]'
    : 'v32-card border-white/70';

  const subtleSurface = isDark
    ? 'bg-white/[0.04] backdrop-blur-md border-white/[0.1]'
    : 'bg-white/52 backdrop-blur-md border-white/70 shadow-[inset_0_1px_0_rgba(255,255,255,0.75)]';

  const trailerBtnClass = isDark
    ? 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 hover:text-rose-200 border border-rose-500/30 transition-colors cursor-pointer shrink-0'
    : 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 transition-colors cursor-pointer shrink-0';

  return (
    <div className="w-full space-y-5">
      {/* Back Button */}
      <button
        type="button"
        onClick={() => navigate('/employee')}
        className={`v32-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
          isDark
            ? 'text-zinc-200 hover:text-white hover:border-orange-500/40'
            : 'text-[#2b1f14] hover:text-[#110c08] hover:border-orange-500/50'
        }`}
      >
        <ArrowLeft className="w-3.5 h-3.5 text-orange-500" />
        <span>Back to Polls</span>
      </button>

      {/* =====================================================================
          1. HERO SECTION (Seamless V32 Matte Card — crisp in BOTH Dark & Light)
         ===================================================================== */}
      <section className={`relative overflow-hidden rounded-2xl border ${cardSurface}`}>
        <div className="grid grid-cols-1 md:grid-cols-12 items-stretch">
          {/* Left Visual Column — swipeable poster carousel on < md:, full collage on md:+ */}
          <div className="md:hidden">
            {(() => {
              const carouselItems = (poll.options || [])
                .map((opt) => ({ id: opt.id, text: opt.text, src: getOptionImage(opt.id) || null }))
                .filter((i): i is { id: number; text: string; src: string } => Boolean(i.src));
              if (carouselItems.length >= 2) {
                return (
                  <div className="mobile-snap-row flex overflow-x-auto snap-x snap-mandatory gap-2.5 px-3 pt-3 pb-1">
                    {carouselItems.map((item) => {
                      const isPicked = selectedOptionIds.includes(item.id) || (poll.my_selections || []).includes(item.id);
                      return (
                        <div
                          key={item.id}
                          onClick={() => !hasVoted && !isClosed && handleOptionToggle(item.id)}
                          className={`mobile-snap-item shrink-0 snap-start relative w-[76%] h-48 rounded-2xl overflow-hidden border transition-colors ${
                            isPicked ? 'border-orange-500 ring-2 ring-orange-500/35' : isDark ? 'border-white/[0.08]' : 'border-zinc-200'
                          }`}
                        >
                          <img
                            src={item.src}
                            alt={item.text}
                            onError={() => markImageFailed(item.id)}
                            className="w-full h-full object-cover object-[50%_20%]"
                          />
                          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />
                          <div className="pointer-events-none absolute inset-x-3 bottom-2.5 flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-white keep-white truncate drop-shadow">
                              {item.text}
                            </span>
                            {isPicked && (
                              <span className="px-2 py-0.5 rounded-full bg-orange-500 text-white text-[10px] font-bold shrink-0 keep-white">
                                Selected
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              }
              return (
                <div className={`relative min-h-[200px] overflow-hidden ${isDark ? 'bg-[#121316]' : 'bg-zinc-100'}`}>
                  <PollHeroCollage
                    poll={poll}
                    getOptionImage={getOptionImage}
                    markImageFailed={markImageFailed}
                    fallbackImage={themeMeta.heroImage}
                    fallbackAlt={themeMeta.heroImageAlt}
                    badgeLabel={themeMeta.badgeLabel}
                    theme={themeMeta.theme}
                    className="absolute inset-0"
                  />
                </div>
              );
            })()}
          </div>

          <div
            className={`hidden md:block relative md:col-span-5 min-h-[290px] overflow-hidden ${
              isDark ? 'bg-[#121316]' : 'bg-zinc-100'
            }`}
          >
            <PollHeroCollage
              poll={poll}
              getOptionImage={getOptionImage}
              markImageFailed={markImageFailed}
              fallbackImage={themeMeta.heroImage}
              fallbackAlt={themeMeta.heroImageAlt}
              badgeLabel={themeMeta.badgeLabel}
              theme={themeMeta.theme}
              className="absolute inset-0"
            />
          </div>

          {/* Right Content Column */}
          <div className="md:col-span-7 p-5 sm:p-7 flex flex-col justify-between gap-5">
            <div className="space-y-3.5">
              {/* Header Badges Row */}
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 flex-wrap">
                  {poll.category_name && <Badge variant="amber">{poll.category_name}</Badge>}
                  {poll.anonymous_voting && (
                    <Badge variant="purple" className="flex items-center gap-1">
                      <Lock className="w-2.5 h-2.5" /> Anonymous Ballot
                    </Badge>
                  )}
                  {themeMeta.badgeLabel && (
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                        isDark
                          ? 'bg-amber-500/12 text-amber-300 border-amber-500/25'
                          : 'bg-amber-50 text-amber-800 border-amber-200'
                      }`}
                    >
                      {renderThemeBadgeIcon()}
                      {themeMeta.badgeLabel}
                    </span>
                  )}
                </div>

                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border capitalize ${
                    isDark
                      ? 'bg-zinc-800/80 text-zinc-200 border-white/[0.08]'
                      : 'bg-zinc-100 text-zinc-700 border-zinc-200'
                  }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-orange-500" />
                  {poll.voting_type.replace('_', ' ')}
                </span>
              </div>

              {/* Hero Title */}
              <h1
                className={`text-[22px] sm:text-[28px] font-black leading-tight tracking-tight flex items-start sm:items-center gap-3 ${
                  isDark ? 'text-white' : 'text-zinc-900'
                }`}
              >
                {renderTitleIcon() && (
                  <span
                    className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 sm:mt-0 ${
                      isDark
                        ? 'bg-amber-500/14 border-amber-500/25 text-amber-400'
                        : 'bg-amber-50 border-amber-200 text-amber-700'
                    }`}
                  >
                    {renderTitleIcon()}
                  </span>
                )}
                <span>{poll.title}</span>
              </h1>

              {/* Admin Message / Poll Description (high-contrast, elevated tone) */}
              {descriptionParagraphs.length > 0 && (
                <div
                  className={`rounded-2xl border border-l-[4px] border-l-orange-500 p-4 sm:p-5 space-y-3 backdrop-blur-md ${
                    isDark
                      ? 'bg-white/[0.05] border-white/[0.12] text-zinc-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                      : 'bg-white/62 border-white/78 text-[#1c140d] shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_6px_18px_-8px_rgba(68,42,18,0.12)]'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold uppercase tracking-[0.08em] border ${
                        isDark
                          ? 'bg-orange-500/15 text-amber-300 border-orange-500/30'
                          : 'bg-orange-50 text-orange-800 border-orange-200'
                      }`}
                    >
                      <ShieldCheck className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                      <span>Message from Admin</span>
                    </span>
                  </div>

                  <div className="space-y-3 text-[15px] sm:text-[15.5px] font-medium leading-[1.65]">
                    {descriptionParagraphs.map((para, idx) => {
                      const isNotice = /^please note/i.test(para);
                      if (isNotice) {
                        return (
                          <div
                            key={idx}
                            className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-[13.5px] sm:text-[14px] font-semibold leading-relaxed ${
                              isDark
                                ? 'bg-amber-500/[0.12] border-amber-400/35 text-amber-50'
                                : 'bg-amber-50 border-amber-300 text-amber-950'
                            }`}
                          >
                            <Info className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                            <p className="whitespace-pre-wrap break-words">{para}</p>
                          </div>
                        );
                      }
                      const isGreeting = /^hi\b|^hello\b|^dear\b/i.test(para) && para.length <= 40;
                      const isSignOff = /^thank you!?$|^thanks!?$/i.test(para);
                      return (
                        <p
                          key={idx}
                          className={`whitespace-pre-wrap break-words ${
                            isGreeting || isSignOff
                              ? isDark
                                ? 'font-bold text-white text-[15.5px]'
                                : 'font-bold text-[#09090b] text-[15.5px]'
                              : isDark
                              ? 'text-zinc-100'
                              : 'text-[#111827]'
                          }`}
                        >
                          {para}
                        </p>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Voting Deadline & Countdown Bar */}
            <div
              className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-xl border ${subtleSurface}`}
            >
              <div
                className={`flex items-center gap-2 text-xs sm:text-[13px] ${
                  isDark ? 'text-zinc-300' : 'text-zinc-700'
                }`}
              >
                <Calendar className="w-4 h-4 text-orange-500 shrink-0" />
                <span>
                  Voting Deadline:{' '}
                  <strong
                    className={`font-mono tracking-tight font-bold ${
                      isDark ? 'text-white' : 'text-zinc-900'
                    }`}
                  >
                    {formatIndiaDateTime(poll.end_datetime, true)}
                  </strong>
                </span>
              </div>

              <div className="shrink-0">
                {isClosed ? (
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${
                      isDark
                        ? 'bg-amber-500/15 border-amber-400/35 text-amber-300'
                        : 'bg-amber-50 border-amber-300 text-amber-800'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    Voting Closed
                  </span>
                ) : remainingMs < 120000 ? (
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold font-mono border animate-pulse ${
                      isDark
                        ? 'bg-rose-500/20 border-rose-500/40 text-rose-300'
                        : 'bg-rose-50 border-rose-300 text-rose-700'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    Closes in: {formatCountdown(remainingMs)}
                  </span>
                ) : (
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold font-mono border ${
                      isDark
                        ? 'bg-orange-500/15 border-orange-500/30 text-amber-300'
                        : 'bg-orange-50 border-orange-200 text-orange-700'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    Time Remaining: {formatCountdown(remainingMs)}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          2. STATUS / CONFIRMATION BANNERS
         ===================================================================== */}
      {hasVoted && (
        <div
          className={`relative overflow-hidden rounded-2xl border px-5 py-4 flex items-center justify-between gap-4 ${
            isDark
              ? 'bg-emerald-500/[0.12] border-emerald-500/30'
              : 'bg-emerald-50 border-emerald-200'
          }`}
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div
              className={`w-10 h-10 rounded-full border flex items-center justify-center shrink-0 ${
                isDark
                  ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
                  : 'bg-emerald-100 border-emerald-300 text-emerald-700'
              }`}
            >
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p
                className={`font-bold text-sm sm:text-base tracking-tight ${
                  isDark ? 'text-emerald-300' : 'text-emerald-900'
                }`}
              >
                Your Vote Has Been Counted
              </p>
              <p
                className={`text-xs sm:text-sm mt-0.5 ${
                  isDark ? 'text-emerald-100/80' : 'text-emerald-800'
                }`}
              >
                Thank you for participating! Your ballot for this poll has been securely recorded.
              </p>
            </div>
          </div>
          <div className="hidden sm:flex items-center gap-2 shrink-0 pointer-events-none select-none pr-1">
            <Sparkles
              className={`w-5 h-5 ${isDark ? 'text-emerald-400/40' : 'text-emerald-600/35'}`}
            />
            <Trophy
              className={`w-8 h-8 ${isDark ? 'text-amber-400/40' : 'text-amber-600/35'}`}
            />
          </div>
        </div>
      )}

      {isClosed && !hasVoted && (
        <div
          className={`rounded-2xl border px-5 py-4 flex items-center gap-3.5 ${
            isDark
              ? 'bg-amber-500/[0.1] border-amber-500/30'
              : 'bg-amber-50 border-amber-200'
          }`}
        >
          <div
            className={`w-10 h-10 rounded-full border flex items-center justify-center shrink-0 ${
              isDark
                ? 'bg-amber-500/20 border-amber-400/35 text-amber-300'
                : 'bg-amber-100 border-amber-300 text-amber-700'
            }`}
          >
            <AlertCircle className="w-5 h-5" />
          </div>
          <div>
            <p
              className={`font-bold text-sm sm:text-base ${
                isDark ? 'text-amber-200' : 'text-amber-900'
              }`}
            >
              Voting Period Has Concluded
            </p>
            <p
              className={`text-xs sm:text-sm mt-0.5 ${
                isDark ? 'text-amber-100/80' : 'text-amber-800'
              }`}
            >
              This poll closed on{' '}
              <strong>{formatIndiaDateTime(poll.end_datetime, true)}</strong>. Ballots are no longer
              accepting submissions.
            </p>
          </div>
        </div>
      )}

      {voteError && (
        <div
          className={`p-4 border rounded-2xl text-xs sm:text-sm flex items-center gap-2.5 ${
            isDark
              ? 'bg-rose-500/12 border-rose-500/30 text-rose-300'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
          <span>{voteError}</span>
        </div>
      )}

      {/* =====================================================================
          3. RESULTS SECTION (Warm Amber/Orange + Gold Winner)
         ===================================================================== */}
      {canViewResults && (
        <section className={`p-5 sm:p-6 rounded-2xl border space-y-5 ${cardSurface}`}>
          <div
            className={`flex items-center justify-between flex-wrap gap-3 pb-3 border-b ${
              isDark ? 'border-white/[0.07]' : 'border-zinc-200'
            }`}
          >
            <div className="flex items-center gap-3">
              <div
                className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                  isDark
                    ? 'bg-amber-500/14 border-amber-500/25 text-amber-400'
                    : 'bg-amber-50 border-amber-200 text-amber-700'
                }`}
              >
                <BarChart3 className="w-5 h-5" />
              </div>
              <div>
                <h3
                  className={`text-base sm:text-lg font-extrabold flex items-center gap-2.5 flex-wrap ${
                    isDark ? 'text-white' : 'text-zinc-900'
                  }`}
                >
                  <span>{isClosed ? 'Final Poll Results' : 'Live Poll Results'}</span>
                  <Badge variant={isClosed ? 'amber' : 'emerald'}>
                    {isClosed ? 'Final Tally' : 'Live Standings'}
                  </Badge>
                </h3>
                <p className={`text-xs mt-0.5 ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
                  {poll.results_visibility === 'always'
                    ? 'Real-time voting tally updated dynamically'
                    : isClosed
                    ? 'Official verified tally for this concluded ballot'
                    : 'Live vote distribution and percentages'}
                </p>
              </div>
            </div>

            <div className="text-right">
              <div
                className={`text-sm sm:text-base font-extrabold tabular-nums ${
                  isDark ? 'text-white' : 'text-zinc-900'
                }`}
              >
                {poll.total_votes ?? 0} {poll.total_votes === 1 ? 'Vote' : 'Votes'}
              </div>
              {typeof poll.participation_rate === 'number' && (
                <div
                  className={`text-[11px] font-mono ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}
                >
                  ({poll.participation_rate}% Turnout)
                </div>
              )}
            </div>
          </div>

          {poll.voting_type === 'rating' ? (
            <div className={`p-6 border rounded-xl text-center space-y-2 ${subtleSurface}`}>
              <div className="text-4xl font-black text-orange-500 font-mono">
                {poll.rating_stats?.average ?? 0}{' '}
                <span className={`text-base font-normal ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
                  / 10
                </span>
              </div>
              <p className={`text-xs sm:text-sm ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                Average Rating Score across {poll.rating_stats?.total ?? poll.total_votes ?? 0}{' '}
                submission(s)
              </p>
            </div>
          ) : (
            (() => {
              const maxVotes = Math.max(0, ...poll.options.map((o) => o.vote_count ?? 0));
              const winningCount =
                maxVotes > 0
                  ? poll.options.filter((o) => (o.vote_count ?? 0) === maxVotes).length
                  : 0;
              const isTie = winningCount > 1;

              return (
                <div className="space-y-3">
                  {poll.options.map((opt, idx) => {
                    const isMyChoice =
                      (poll.my_selections || []).includes(opt.id) ||
                      selectedOptionIds.includes(opt.id);
                    const pct = opt.percentage ?? 0;
                    const votes = opt.vote_count ?? 0;
                    const isWinner = isClosed && maxVotes > 0 && votes === maxVotes;
                    const posterSrc = getOptionImage(opt.id);

                    return (
                      <div
                        key={opt.id}
                        className={`relative rounded-xl border px-3.5 py-3 sm:px-4 transition-all ${
                          isWinner
                            ? isDark
                              ? 'bg-amber-500/[0.12] border-amber-400/60'
                              : 'bg-amber-50 border-amber-300'
                            : isMyChoice
                            ? isDark
                              ? 'bg-orange-500/[0.1] border-orange-500/50'
                              : 'bg-orange-50 border-orange-300'
                            : subtleSurface
                        }`}
                      >
                        {isWinner && (
                          <span
                            title={isTie ? 'Tied Winner' : 'Winning Option'}
                            className="absolute -top-2.5 -left-2.5 w-6 h-6 rounded-full bg-gradient-to-br from-amber-300 to-amber-500 text-stone-900 shadow flex items-center justify-center -rotate-12"
                          >
                            <Crown className="w-3.5 h-3.5 stroke-[2.5]" />
                          </span>
                        )}

                        <div className="flex flex-col md:grid md:grid-cols-12 md:items-center gap-2.5 md:gap-4">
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
                                      ? isDark
                                        ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                                        : 'bg-amber-100 border-amber-300 text-amber-800'
                                      : isMyChoice
                                      ? isDark
                                        ? 'bg-orange-500/20 border-orange-400/50 text-orange-300'
                                        : 'bg-orange-100 border-orange-300 text-orange-800'
                                      : isDark
                                      ? 'bg-zinc-800 border-white/10 text-zinc-400'
                                      : 'bg-white border-zinc-200 text-zinc-500'
                                  }`}
                                >
                                  {String(idx + 1).padStart(2, '0')}
                                </div>
                              )}

                              <div className="flex items-center gap-2 min-w-0 flex-wrap">
                                <span
                                  className={`text-sm font-bold truncate max-w-full ${
                                    isDark ? 'text-white' : 'text-zinc-900'
                                  }`}
                                >
                                  {opt.text}
                                </span>

                                {isWinner && (
                                  <Badge variant="amber" className="text-[10px] gap-1 py-0 px-2">
                                    <Trophy className="w-2.5 h-2.5" />
                                    {isTie ? 'Tied Winner' : 'Winner'}
                                  </Badge>
                                )}

                                {isMyChoice && (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-gradient-to-b from-[#fb923c] to-[#ea580c] text-white keep-white shrink-0 inline-flex items-center gap-1">
                                    <CheckCircle2 className="w-2.5 h-2.5 keep-white" />
                                    Your Vote
                                  </span>
                                )}

                                {isMoviePoll && !/^option\s*\d+$/i.test(opt.text.trim()) && (
                                  <button
                                    type="button"
                                    onClick={() => handleWatchTrailer(opt.text, posterSrc)}
                                    className={trailerBtnClass}
                                  >
                                    <Play className="w-2.5 h-2.5 fill-current" />
                                    <span>Watch Trailer</span>
                                  </button>
                                )}
                              </div>
                            </div>

                            <div className="md:hidden text-right shrink-0 font-mono text-xs tabular-nums">
                              <span
                                className={`font-bold ${isDark ? 'text-white' : 'text-zinc-900'}`}
                              >
                                {votes}
                              </span>
                              <span
                                className={`ml-1 ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}
                              >
                                ({pct}%)
                              </span>
                            </div>
                          </div>

                          <div className="md:col-span-5">
                            <div
                              className={`h-2.5 w-full rounded-full overflow-hidden p-[1px] ${
                                isDark ? 'bg-zinc-800' : 'bg-zinc-200'
                              }`}
                            >
                              <div
                                className={`h-full rounded-full transition-all duration-700 ease-out relative overflow-hidden ${
                                  votes > 0 ? 'progress-bar-animated' : ''
                                } ${
                                  isWinner
                                    ? 'bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-300'
                                    : isMyChoice
                                    ? 'bg-gradient-to-r from-[#f59e0b] via-[#fb923c] to-[#ea580c]'
                                    : isDark
                                    ? 'bg-gradient-to-r from-zinc-500 to-zinc-400'
                                    : 'bg-gradient-to-r from-zinc-500 to-zinc-600'
                                }`}
                                style={{ width: `${Math.max(pct, votes > 0 ? 3 : 0)}%` }}
                              />
                            </div>
                          </div>

                          <div className="hidden md:block md:col-span-2 text-right font-mono text-xs sm:text-sm tabular-nums shrink-0">
                            <span
                              className={`font-extrabold ${isDark ? 'text-white' : 'text-zinc-900'}`}
                            >
                              {votes} {votes === 1 ? 'vote' : 'votes'}
                            </span>
                            <span
                              className={`ml-1.5 font-semibold text-xs ${
                                isDark ? 'text-zinc-400' : 'text-zinc-500'
                              }`}
                            >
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
          4. ACTIVE VOTING OPTIONS SELECTOR
         ===================================================================== */}
      {!hasVoted && !isClosed && (
        <section className={`p-5 sm:p-6 rounded-2xl border space-y-4 ${cardSurface}`}>
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div
              className={`text-xs font-bold uppercase tracking-wider ${
                isDark ? 'text-zinc-300' : 'text-zinc-700'
              }`}
            >
              {poll.voting_type === 'multiple_choice'
                ? 'Select all that apply:'
                : 'Select your choice:'}
            </div>

            {!canViewResults && (
              <div className="text-xs flex items-center gap-1.5">
                {poll.results_visibility === 'after_voting' && (
                  <span
                    className={`flex items-center gap-1 font-medium ${
                      isDark ? 'text-amber-400' : 'text-amber-700'
                    }`}
                  >
                    <Info className="w-3.5 h-3.5" /> Results will appear after voting
                  </span>
                )}
                {poll.results_visibility === 'after_closing' && (
                  <span
                    className={`flex items-center gap-1 font-medium ${
                      isDark ? 'text-amber-400' : 'text-amber-700'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" /> Results revealed after deadline closes
                  </span>
                )}
                {poll.results_visibility === 'admin_only' && (
                  <span
                    className={`flex items-center gap-1 font-medium ${
                      isDark ? 'text-zinc-400' : 'text-zinc-500'
                    }`}
                  >
                    <Lock className="w-3.5 h-3.5" /> Results confidential (admin only)
                  </span>
                )}
              </div>
            )}
          </div>

          {poll.voting_type === 'rating' ? (
            <div className={`p-6 border rounded-xl text-center space-y-4 ${subtleSurface}`}>
              <div className="text-4xl font-black text-orange-500 font-mono">
                {ratingValue} / 10
              </div>
              <input
                type="range"
                min="1"
                max="10"
                value={ratingValue}
                onChange={(e) => setRatingValue(Number(e.target.value))}
                className="w-full accent-orange-500 h-2 rounded-lg cursor-pointer"
              />
              <div
                className={`flex justify-between text-[11px] font-bold px-1 ${
                  isDark ? 'text-zinc-400' : 'text-zinc-500'
                }`}
              >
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
                    className={`w-full p-3.5 rounded-xl border text-left flex items-center justify-between gap-3 backdrop-blur-md transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 ${
                      isSelected
                        ? isDark
                          ? 'border-orange-500/70 bg-orange-500/[0.16] text-white font-semibold shadow-[0_0_20px_-6px_rgba(249,115,22,0.45)]'
                          : 'border-orange-400 bg-orange-50/85 text-zinc-900 font-semibold shadow-[0_6px_18px_-8px_rgba(234,88,12,0.28)]'
                        : isDark
                        ? 'border-white/[0.1] bg-white/[0.04] text-zinc-200 hover:border-orange-400/35 hover:bg-white/[0.09]'
                        : 'border-white/70 bg-white/50 text-[#2b1f14] hover:border-orange-400 hover:bg-white/75 shadow-[inset_0_1px_0_rgba(255,255,255,0.75)]'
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
                          className={trailerBtnClass}
                          title={`Watch ${opt.text} official trailer`}
                        >
                          <Play className="w-3 h-3 fill-current" />
                          <span className="hidden sm:inline">Watch Trailer</span>
                          <span className="sm:hidden">Trailer</span>
                        </button>
                      )}
                      <div
                        className={`w-5 h-5 rounded-full border shrink-0 flex items-center justify-center transition-colors ${
                          isSelected
                            ? 'border-orange-500 bg-orange-500 text-white'
                            : isDark
                            ? 'border-zinc-600 bg-zinc-900'
                            : 'border-zinc-300 bg-white'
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
            className="hidden md:flex w-full mt-2 font-bold tracking-wide keep-white"
            disabled={poll.voting_type !== 'rating' && selectedOptionIds.length === 0}
            onClick={() => setIsConfirmModalOpen(true)}
          >
            Submit My Vote
          </Button>
          {/* Sticky mobile thumb-friendly Submit bar above bottom dock */}
          <div
            className={`md:hidden fixed left-3 right-3 bottom-[80px] z-20 p-2 rounded-2xl border backdrop-blur-2xl shadow-2xl ${
              isDark
                ? 'bg-[#13141a]/72 border-white/[0.16]'
                : 'bg-[#fcf6ec]/78 border-white/80'
            }`}
          >
            <Button
              size="lg"
              className="w-full h-11 font-bold tracking-wide keep-white"
              disabled={poll.voting_type !== 'rating' && selectedOptionIds.length === 0}
              onClick={() => setIsConfirmModalOpen(true)}
            >
              {poll.voting_type !== 'rating' && selectedOptionIds.length > 0
                ? `Submit My Vote (${selectedOptionIds.length} selected)`
                : 'Submit My Vote'}
            </Button>
          </div>
          <div className="md:hidden h-14" aria-hidden="true" />
        </section>
      )}

      {/* =====================================================================
          5. READ-ONLY OPTIONS (When results are hidden from employee)
         ===================================================================== */}
      {(hasVoted || isClosed) && !canViewResults && (
        <section className={`p-5 sm:p-6 rounded-2xl border space-y-4 ${cardSurface}`}>
          <div className="flex items-center justify-between gap-2">
            <span
              className={`text-xs font-bold uppercase tracking-wider ${
                isDark ? 'text-zinc-300' : 'text-zinc-700'
              }`}
            >
              Ballot Options ({poll.options.length}):
            </span>
            <Badge variant={hasVoted ? 'emerald' : 'amber'}>
              {hasVoted ? 'Submitted' : 'Voting Closed'}
            </Badge>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {poll.options.map((opt) => {
              const isMyChoice =
                (poll.my_selections || []).includes(opt.id) ||
                selectedOptionIds.includes(opt.id);
              const posterSrc = getOptionImage(opt.id);
              return (
                <div
                  key={opt.id}
                  className={`w-full p-3.5 rounded-xl border flex items-center justify-between gap-3 backdrop-blur-md transition-colors ${
                    isMyChoice
                      ? isDark
                        ? 'border-orange-500/60 bg-orange-500/[0.15] text-white'
                        : 'border-orange-300 bg-orange-50/85 text-zinc-900'
                      : isDark
                      ? 'border-white/[0.1] bg-white/[0.04] text-zinc-300'
                      : 'border-white/70 bg-white/50 text-[#2b1f14]'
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
                    <span className="text-sm font-semibold truncate">{opt.text}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {isMoviePoll && !/^option\s*\d+$/i.test(opt.text.trim()) && (
                      <button
                        type="button"
                        onClick={() => handleWatchTrailer(opt.text, posterSrc)}
                        className={trailerBtnClass}
                        title={`Watch ${opt.text} official trailer`}
                      >
                        <Play className="w-3 h-3 fill-current" />
                        <span>Watch Trailer</span>
                      </button>
                    )}
                    {isMyChoice ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-gradient-to-b from-[#fb923c] to-[#ea580c] text-white keep-white px-2.5 py-1 rounded-full shrink-0 shadow-xs">
                        <CheckCircle2 className="w-3 h-3 keep-white" />
                        Your Vote
                      </span>
                    ) : (
                      <span
                        className={`text-[11px] font-mono shrink-0 ${
                          isDark ? 'text-zinc-500' : 'text-zinc-500'
                        }`}
                      >
                        Ballot Choice
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {poll.results_visibility === 'admin_only' && (
            <div className={`p-4 border rounded-xl flex items-center gap-3 text-xs ${subtleSurface}`}>
              <Lock className={`w-4 h-4 shrink-0 ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`} />
              <div>
                <span className={`font-semibold ${isDark ? 'text-zinc-200' : 'text-zinc-800'}`}>
                  Confidential Ballot Results
                </span>
                <p className={`mt-0.5 ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                  As per administrator poll settings, results are confidential and restricted to
                  admin review only.
                </p>
              </div>
            </div>
          )}

          {poll.results_visibility === 'after_closing' && !isClosed && (
            <div
              className={`p-4 border rounded-xl flex items-center gap-3 text-xs ${
                isDark
                  ? 'bg-amber-500/[0.08] border-amber-500/25'
                  : 'bg-amber-50 border-amber-200'
              }`}
            >
              <Clock className="w-4 h-4 text-amber-500 shrink-0" />
              <div>
                <span className={`font-bold ${isDark ? 'text-amber-200' : 'text-amber-900'}`}>
                  Results Pending Poll Conclusion
                </span>
                <p className={`mt-0.5 ${isDark ? 'text-amber-100/80' : 'text-amber-800'}`}>
                  Results are hidden while voting is underway. The official results will be revealed
                  automatically once this poll closes on{' '}
                  <strong>{formatIndiaDateTime(poll.end_datetime, true)}</strong>.
                </p>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Anonymous Guarantee */}
      {poll.anonymous_voting && (
        <div
          className={`p-3.5 border rounded-xl flex items-center gap-2.5 text-xs ${
            isDark
              ? 'bg-amber-500/[0.08] border-amber-500/25 text-amber-200'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <ShieldCheck className="w-4 h-4 shrink-0 text-amber-500" />
          <span>
            Anonymous Voting Enabled: Your response is encrypted and completely dissociated from
            your employee profile.
          </span>
        </div>
      )}

      {/* Confirmation Modal */}
      <Modal
        isOpen={isConfirmModalOpen}
        onClose={() => setIsConfirmModalOpen(false)}
        title="Confirm Vote Submission"
        description="Please confirm your selection"
      >
        <div className={`space-y-4 text-sm ${isDark ? 'text-zinc-300' : 'text-zinc-700'}`}>
          <p>Are you sure you want to submit your vote for:</p>
          <div
            className={`p-3 border rounded-xl font-bold ${
              isDark
                ? 'bg-[#121316] border-white/[0.09] text-white'
                : 'bg-[#EDE1C8] border-[#6e4a24]/18 text-[#1c140d]'
            }`}
          >
            {poll.title}
          </div>
          <p className={`text-xs ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
            Note: You can only vote once per poll. Once confirmed, your ballot cannot be altered.
          </p>
          <div
            className={`pt-3 flex justify-end gap-2 border-t ${
              isDark ? 'border-white/[0.08]' : 'border-zinc-200'
            }`}
          >
            <Button variant="outline" onClick={() => setIsConfirmModalOpen(false)}>
              Review Choice
            </Button>
            <Button onClick={handleVoteSubmit} isLoading={voteLoading} className="keep-white">
              Confirm &amp; Submit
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
