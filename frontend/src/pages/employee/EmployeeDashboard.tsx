import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useOutletContext, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { pollApi } from '../../lib/api';
import { formatIndiaDateTime } from '../../lib/date';
import {
  getPollCardCoverImage,
  getPollThemeMeta,
  MOVIE_HERO_IMAGE,
} from '../../lib/movieTheme';
import { Poll } from '../../types';
import { Button, Card, PollLoadingScreen } from '../../components/ui';
import { OptionThumbnail } from '../../components/poll/OptionThumbnail';
import { PollHeroCollage } from '../../components/poll/PollHeroCollage';
import { usePollOptionImages } from '../../hooks/usePollOptionImages';
import type { EmployeeOutletContext } from '../../components/layout/EmployeeLayout';
import {
  Vote,
  CheckCircle2,
  Calendar,
  Lock,
  ArrowRight,
  BarChart3,
  LayoutGrid,
  List,
  Sparkles,
  History,
} from 'lucide-react';

type DashboardTab = 'active' | 'completed' | 'my_votes';
type ViewMode = 'grid' | 'list';

function formatCountdownBadge(endDatetime: string, nowMs: number): string {
  if (!endDatetime) return 'OPEN NOW';
  const diffMs = new Date(endDatetime).getTime() - nowMs;
  if (diffMs <= 0) return 'CLOSING SOON';
  const totalMins = Math.floor(diffMs / 60000);
  const days = Math.floor(totalMins / (60 * 24));
  const hours = Math.floor((totalMins % (60 * 24)) / 60);
  const mins = totalMins % 60;
  if (days > 0) return `ENDS IN ${days}D ${String(hours).padStart(2, '0')}H`;
  return `ENDS IN ${String(hours).padStart(2, '0')}H ${String(mins).padStart(2, '0')}M`;
}

const FeaturedOptionThumbnails: React.FC<{ poll: Poll }> = ({ poll }) => {
  const { getOptionImage, markImageFailed } = usePollOptionImages(poll);

  if (poll.voting_type === 'rating' || !poll.options?.length) {
    return (
      <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/12 border border-amber-500/25 text-xs font-semibold text-amber-500">
        <Sparkles className="w-3.5 h-3.5" />
        <span>1–10 Rating Scale</span>
      </div>
    );
  }

  const preview = poll.options.slice(0, 4);
  const remaining = poll.options.length - preview.length;

  return (
    <div className="flex items-center gap-2 flex-wrap">
      {preview.map((opt) => {
        const src = getOptionImage(opt.id);
        return src ? (
          <div
            key={opt.id}
            title={opt.text}
            className="w-12 h-14 sm:w-[54px] sm:h-[62px] rounded-xl overflow-hidden border border-black/10 dark:border-white/15 shadow-sm shrink-0 bg-zinc-800/40"
          >
            <OptionThumbnail
              src={src}
              alt={opt.text}
              size="md"
              onError={() => markImageFailed(opt.id)}
              className="w-full h-full sm:w-full sm:h-full rounded-none ring-0"
            />
          </div>
        ) : (
          <span
            key={opt.id}
            className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-zinc-500/12 border border-zinc-500/20 text-zinc-700 dark:text-zinc-200 max-w-[120px] truncate"
          >
            {opt.text}
          </span>
        );
      })}
      {remaining > 0 && (
        <span className="h-14 px-2.5 rounded-xl bg-zinc-500/12 border border-zinc-500/20 text-[11px] font-bold text-zinc-600 dark:text-zinc-300 flex items-center">
          +{remaining}
        </span>
      )}
    </div>
  );
};

const PollCardCoverThumb: React.FC<{ poll: Poll; fallbackImage: string; badgeLabel?: string | null; theme?: string }> = ({
  poll,
  fallbackImage,
  badgeLabel,
  theme,
}) => {
  const { getOptionImage, markImageFailed } = usePollOptionImages(poll);
  return (
    <PollHeroCollage
      poll={poll}
      getOptionImage={getOptionImage}
      markImageFailed={markImageFailed}
      fallbackImage={fallbackImage}
      fallbackAlt={poll.title}
      badgeLabel={badgeLabel}
      theme={theme}
      hideLabels
      className="group-hover:scale-105 transition-transform duration-500"
    />
  );
};

export const EmployeeDashboard: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { isDark } = useTheme();
  const [searchParams, setSearchParams] = useSearchParams();
  const outletContext = useOutletContext<EmployeeOutletContext | undefined>();
  const employee = user as any;

  const [polls, setPolls] = useState<Poll[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);

  const tabParam = searchParams.get('tab');
  const activeTab: DashboardTab =
    tabParam === 'completed' || tabParam === 'my_votes' || tabParam === 'active'
      ? tabParam
      : 'active';

  const setFilterTab = (tab: DashboardTab) => {
    const next = new URLSearchParams(searchParams);
    next.set('tab', tab);
    setSearchParams(next, { replace: true });
  };

  const searchQuery = outletContext?.searchQuery ?? searchParams.get('q') ?? '';

  useEffect(() => {
    let active = true;
    pollApi
      .list()
      .then((data) => {
        if (active) setPolls(data);
      })
      .catch((err) => console.error(err))
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const activePolls = useMemo(
    () => polls.filter((p) => p.status === 'active' && !p.has_voted),
    [polls]
  );
  const completedPolls = useMemo(
    () => polls.filter((p) => p.has_voted || p.status === 'closed'),
    [polls]
  );
  const myVotesPolls = useMemo(
    () => polls.filter((p) => Boolean(p.has_voted)),
    [polls]
  );

  const participationRate =
    polls.length > 0 ? Math.round((myVotesPolls.length / polls.length) * 100) : 0;

  const displayedPolls = useMemo(() => {
    const base =
      activeTab === 'active'
        ? activePolls
        : activeTab === 'completed'
        ? completedPolls
        : myVotesPolls;

    const q = searchQuery.trim().toLowerCase();
    if (!q) return base;

    return base.filter((poll) => {
      const inTitle = poll.title?.toLowerCase().includes(q);
      const inDesc = poll.description?.toLowerCase().includes(q);
      const inCategory = poll.category_name?.toLowerCase().includes(q);
      const inOptions = (poll.options || []).some((o) =>
        o.text?.toLowerCase().includes(q)
      );
      return Boolean(inTitle || inDesc || inCategory || inOptions);
    });
  }, [activeTab, activePolls, completedPolls, myVotesPolls, searchQuery]);

  const firstName =
    (employee?.full_name || 'Team Member').trim().split(/\s+/)[0] || 'Team Member';

  const featuredPoll = activePolls[0] ?? null;
  const heroVisualPoll = featuredPoll ?? polls[0] ?? null;
  const featuredCover = heroVisualPoll
    ? getPollCardCoverImage(heroVisualPoll, 0)
    : MOVIE_HERO_IMAGE;
  const heroThemeMeta = heroVisualPoll ? getPollThemeMeta(heroVisualPoll) : null;

  if (loading) {
    return <PollLoadingScreen />;
  }

  const tabs: { key: DashboardTab; label: string; count: number }[] = [
    { key: 'active', label: 'Active', count: activePolls.length },
    { key: 'completed', label: 'Completed', count: completedPolls.length },
    { key: 'my_votes', label: 'My Votes', count: myVotesPolls.length },
  ];

  return (
    <div className="space-y-4">
      {/* Option 2 — Seamless Featured Poll Spotlight Hero (NO hard seam line, adapts cleanly to Dark & Light Mode) */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: 'easeOut' }}
        className={`relative overflow-hidden rounded-2xl border p-0 sm:p-7 sm:min-h-[205px] flex flex-col sm:flex-row sm:items-center transition-colors ${
          isDark
            ? 'bg-[#18191d] border-white/[0.08] shadow-[0_14px_36px_-16px_rgba(0,0,0,0.75)]'
            : 'bg-[#F5EBD8] border-[#6e4a24]/18 shadow-[0_12px_32px_-16px_rgba(68,42,18,0.18)]'
        }`}
      >
        {/* Mobile (< sm) crisp edge-to-edge top poster collage banner */}
        <div className="sm:hidden relative w-full h-36 overflow-hidden shrink-0">
          {heroVisualPoll ? (
            <PollCardCoverThumb
              poll={heroVisualPoll}
              fallbackImage={featuredCover}
              badgeLabel={heroThemeMeta?.badgeLabel}
              theme={heroThemeMeta?.theme}
            />
          ) : (
            <img src={featuredCover} alt="" className="w-full h-full object-cover object-center" />
          )}
          <div
            className={`absolute inset-x-0 bottom-0 h-12 pointer-events-none ${
              isDark
                ? 'bg-gradient-to-t from-[#18191d] to-transparent'
                : 'bg-gradient-to-t from-[#F5EBD8] to-transparent'
            }`}
          />
        </div>

        {/* Desktop/Tablet (sm+) seamless right-side artwork using smooth CSS alpha mask */}
        <div
          aria-hidden="true"
          className="hidden sm:block pointer-events-none absolute inset-y-0 right-0 w-[62%] sm:w-[58%] overflow-hidden"
          style={{
            WebkitMaskImage:
              'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.35) 26%, rgba(0,0,0,0.88) 58%, black 100%)',
            maskImage:
              'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.35) 26%, rgba(0,0,0,0.88) 58%, black 100%)',
          }}
        >
          {heroVisualPoll ? (
            <PollCardCoverThumb
              poll={heroVisualPoll}
              fallbackImage={featuredCover}
              badgeLabel={heroThemeMeta?.badgeLabel}
              theme={heroThemeMeta?.theme}
            />
          ) : (
            <img
              src={featuredCover}
              alt=""
              className={`w-full h-full object-cover object-center scale-105 ${
                isDark ? 'opacity-80' : 'opacity-85'
              }`}
            />
          )}
          <div
            className={`absolute inset-0 ${
              isDark
                ? 'bg-gradient-to-t from-[#18191d]/75 via-transparent to-[#18191d]/30'
                : 'bg-gradient-to-t from-[#F5EBD8]/65 via-transparent to-[#F5EBD8]/25'
            }`}
          />
        </div>

        {/* Left Content Stack */}
        <div className="relative z-10 max-w-xl space-y-3 sm:space-y-3.5 p-4 pt-2 sm:p-0">
          {featuredPoll ? (
            <>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/14 border border-amber-500/25 text-[10.5px] font-bold tracking-[0.08em] uppercase text-amber-600 dark:text-amber-400">
                <span>Featured Poll</span>
                <span className="opacity-50">·</span>
                <span>{formatCountdownBadge(featuredPoll.end_datetime, nowMs)}</span>
              </div>

              <h1
                className={`text-2xl sm:text-[28px] font-black tracking-tight leading-tight ${
                  isDark ? 'text-white' : 'text-zinc-900'
                }`}
              >
                {featuredPoll.title}
              </h1>

              <FeaturedOptionThumbnails poll={featuredPoll} />

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <Button
                  size="sm"
                  onClick={() => navigate(`/employee/polls/${featuredPoll.id}`)}
                  className="h-9 px-4 rounded-xl text-xs font-bold gap-1.5 keep-white"
                >
                  <span>Vote Now</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Button>

                <button
                  type="button"
                  onClick={() => setFilterTab('completed')}
                  className={`h-9 px-4 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                    isDark
                      ? 'bg-[#121316]/85 hover:bg-white/[0.08] border-white/[0.1] text-zinc-200'
                      : 'bg-[#EDE1C8] hover:bg-[#E5D5B6] border-[#6e4a24]/20 text-[#2b1f14] shadow-xs'
                  }`}
                >
                  Completed ({completedPolls.length})
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/14 border border-amber-500/25 text-[10.5px] font-bold tracking-[0.08em] uppercase text-amber-600 dark:text-amber-400">
                <span>{employee?.department || 'Voter Portal'}</span>
                <span className="opacity-50">·</span>
                <span>All Caught Up</span>
              </div>

              <h1
                className={`text-2xl sm:text-[28px] font-black tracking-tight leading-tight ${
                  isDark ? 'text-white' : 'text-zinc-900'
                }`}
              >
                Welcome back, {firstName}!
              </h1>

              <p
                className={`text-xs sm:text-sm max-w-md leading-relaxed ${
                  isDark ? 'text-zinc-300' : 'text-zinc-600'
                }`}
              >
                You&apos;ve answered every open survey right now. New polls assigned to you will appear right here.
              </p>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <Button
                  size="sm"
                  onClick={() => setFilterTab('completed')}
                  className="h-9 px-4 rounded-xl text-xs font-bold gap-1.5 keep-white"
                >
                  <span>Completed Polls ({completedPolls.length})</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Button>

                <button
                  type="button"
                  onClick={() => navigate('/employee/history')}
                  className={`h-9 px-4 rounded-xl text-xs font-semibold border transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                    isDark
                      ? 'bg-[#121316]/85 hover:bg-white/[0.08] border-white/[0.1] text-zinc-200'
                      : 'bg-[#EDE1C8] hover:bg-[#E5D5B6] border-[#6e4a24]/20 text-[#2b1f14] shadow-xs'
                  }`}
                >
                  <History className="w-3.5 h-3.5" />
                  <span>Voting History</span>
                </button>
              </div>
            </>
          )}
        </div>
      </motion.section>

      {/* Compact 4-Card Metric Strip (horizontal snap strip on phones; 2x2 / 4-col grid on sm:+) */}
      <div className="mobile-snap-row gap-3 pb-0.5 sm:grid sm:grid-cols-2 lg:grid-cols-4 sm:gap-3.5 sm:overflow-visible">
        <Card className="mobile-snap-item w-[138px] sm:w-auto p-3.5 sm:p-5 hover:border-orange-500/30 transition-colors">
          <p className="text-[11px] sm:text-xs font-medium text-zinc-400">Open Polls</p>
          <p
            className={`text-2xl sm:text-[28px] font-black tracking-tight tabular-nums leading-none mt-1.5 sm:mt-2 ${
              isDark ? 'text-white' : 'text-zinc-900'
            }`}
          >
            {activePolls.length}
          </p>
        </Card>

        <Card className="mobile-snap-item w-[138px] sm:w-auto p-3.5 sm:p-5 hover:border-emerald-500/30 transition-colors">
          <p className="text-[11px] sm:text-xs font-medium text-zinc-400">Votes Cast</p>
          <p
            className={`text-2xl sm:text-[28px] font-black tracking-tight tabular-nums leading-none mt-1.5 sm:mt-2 ${
              isDark ? 'text-white' : 'text-zinc-900'
            }`}
          >
            {myVotesPolls.length}
          </p>
        </Card>

        <Card className="mobile-snap-item w-[138px] sm:w-auto p-3.5 sm:p-5 hover:border-amber-500/30 transition-colors">
          <p className="text-[11px] sm:text-xs font-medium text-zinc-400">Completed</p>
          <p
            className={`text-2xl sm:text-[28px] font-black tracking-tight tabular-nums leading-none mt-1.5 sm:mt-2 ${
              isDark ? 'text-white' : 'text-zinc-900'
            }`}
          >
            {completedPolls.length}
          </p>
        </Card>

        <Card className="mobile-snap-item w-[156px] sm:w-auto p-3.5 sm:p-5 hover:border-orange-500/30 transition-colors">
          <p className="text-[11px] sm:text-xs font-medium text-zinc-400">Participation</p>
          <p
            className={`text-2xl sm:text-[28px] font-black tracking-tight tabular-nums leading-none mt-1.5 sm:mt-2 ${
              isDark ? 'text-white' : 'text-zinc-900'
            }`}
          >
            {participationRate}%
          </p>
          <div className="w-full h-1.5 rounded-full bg-zinc-500/20 mt-2.5 sm:mt-3 overflow-hidden">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${participationRate}%` }}
              transition={{ duration: 0.65, ease: 'easeOut' }}
              className="h-full rounded-full bg-gradient-to-r from-[#f59e0b] via-[#fb923c] to-[#ea580c]"
            />
          </div>
        </Card>
      </div>

      {/* Minimal Underline Filter Tabs + View Switcher (exact Option 2 bar) */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 border-b pb-0.5 ${
          isDark ? 'border-white/[0.08]' : 'border-zinc-200'
        }`}
      >
        <div className="flex items-center gap-6 overflow-x-auto overflow-y-hidden">
          {tabs.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilterTab(tab.key)}
                className={`relative pb-3 text-[13px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? isDark
                      ? 'text-white font-bold'
                      : 'text-zinc-900 font-bold'
                    : isDark
                    ? 'text-zinc-400 hover:text-zinc-200'
                    : 'text-zinc-500 hover:text-zinc-800'
                }`}
              >
                <span>{tab.label}</span>
                {tab.count > 0 && (
                  <span
                    className={`ml-1.5 text-[11px] font-mono ${
                      active ? 'text-orange-500' : 'opacity-65'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
                {active && (
                  <motion.span
                    layoutId="emp-dashboard-tab-underline"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute bottom-[-1px] inset-x-0 h-[2.5px] rounded-full bg-gradient-to-r from-[#f59e0b] to-[#ea580c]"
                  />
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3 pb-2">
          {searchQuery.trim() && (
            <div className="flex items-center gap-2 text-xs text-zinc-400">
              <span>
                <strong className={isDark ? 'text-white' : 'text-zinc-900'}>
                  {displayedPolls.length}
                </strong>{' '}
                match{displayedPolls.length === 1 ? '' : 'es'}
              </span>
              {outletContext?.setSearchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    outletContext.setSearchQuery('');
                    const next = new URLSearchParams(searchParams);
                    next.delete('q');
                    setSearchParams(next, { replace: true });
                  }}
                  className="text-orange-500 hover:text-orange-400 font-semibold cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          )}

          <div
            role="group"
            aria-label="Poll view layout"
            className={`inline-flex items-center p-0.5 rounded-lg border ${
              isDark
                ? 'bg-[#18191d] border-white/[0.08]'
                : 'bg-[#F5EBD8] border-[#6e4a24]/18'
            }`}
          >
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              title="Grid view"
              aria-label="Grid view"
              aria-pressed={viewMode === 'grid'}
              className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-orange-500/18 text-orange-500'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              title="List view"
              aria-label="List view"
              aria-pressed={viewMode === 'list'}
              className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-orange-500/18 text-orange-500'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <List className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Poll Cards Grid / List (exact Option 2 inset square cover thumbnails) */}
      {displayedPolls.length === 0 ? (
        <Card className="p-10 text-center rounded-2xl">
          <div className="w-11 h-11 rounded-xl bg-amber-500/12 border border-amber-500/25 flex items-center justify-center mx-auto mb-3">
            <Vote className="w-5 h-5 text-amber-500" />
          </div>
          <p
            className={`text-sm font-bold ${isDark ? 'text-white' : 'text-zinc-900'}`}
          >
            {searchQuery.trim()
              ? 'No matching polls found'
              : activeTab === 'active'
              ? 'No pending polls right now'
              : activeTab === 'my_votes'
              ? 'No votes submitted yet'
              : 'No completed polls yet'}
          </p>
          <p className="text-xs text-zinc-400 mt-1 max-w-md mx-auto">
            {searchQuery.trim()
              ? 'Try another keyword or clear your search to see all polls.'
              : activeTab === 'active'
              ? 'You have responded to all open polls. Check back later for new surveys.'
              : 'Polls you participate in will appear here.'}
          </p>
        </Card>
      ) : (
        <div
          className={
            viewMode === 'grid'
              ? 'grid grid-cols-1 xl:grid-cols-2 gap-4'
              : 'flex flex-col gap-3.5'
          }
        >
          {displayedPolls.map((poll, index) => {
            const hasVoted = Boolean(poll.has_voted);
            const isClosed = poll.status === 'closed';
            const coverImage = getPollCardCoverImage(poll, index);
            const themeMeta = getPollThemeMeta(poll);
            const categoryLabel =
              poll.category_name || themeMeta.badgeLabel || 'Company Poll';

            return (
              <motion.div
                key={poll.id}
                whileHover={{ y: -2 }}
                transition={{ duration: 0.2 }}
                onClick={() => navigate(`/employee/polls/${poll.id}`)}
                className="v32-card group rounded-2xl border hover:border-orange-500/45 p-3 flex items-stretch gap-3.5 sm:gap-4 cursor-pointer transition-colors"
              >
                {/* Inset Rounded Square Cover Thumbnail (uses this poll's real option images!) */}
                <div
                  className={`relative shrink-0 overflow-hidden rounded-xl bg-zinc-800/40 ${
                    viewMode === 'grid'
                      ? 'w-20 h-20 sm:w-28 sm:h-28 md:w-32 md:h-32'
                      : 'w-20 h-20 sm:w-32 sm:h-28'
                  }`}
                >
                  <PollCardCoverThumb
                    poll={poll}
                    fallbackImage={coverImage}
                    badgeLabel={categoryLabel}
                    theme={themeMeta.theme}
                  />
                </div>

                {/* Card Body */}
                <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold bg-amber-500/14 text-amber-600 dark:text-amber-400 border border-amber-500/25 truncate max-w-[160px]">
                          {categoryLabel}
                        </span>
                        {poll.anonymous_voting && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-zinc-500/12 text-zinc-400 border border-zinc-500/20">
                            <Lock className="w-2.5 h-2.5" />
                            Anon
                          </span>
                        )}
                      </div>

                      {hasVoted ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25 shrink-0">
                          <CheckCircle2 className="w-3 h-3" />
                          Voted
                        </span>
                      ) : isClosed ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-zinc-500/15 text-zinc-400 border border-zinc-500/20 shrink-0">
                          Closed
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25 shrink-0">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                          Active
                        </span>
                      )}
                    </div>

                    <h3
                      className={`text-[15px] sm:text-base font-extrabold leading-snug line-clamp-1 group-hover:text-orange-500 transition-colors ${
                        isDark ? 'text-white' : 'text-zinc-900'
                      }`}
                    >
                      {poll.title}
                    </h3>

                    {poll.description && (
                      <p className="text-[11.5px] text-zinc-400 line-clamp-1">
                        {poll.description}
                      </p>
                    )}
                  </div>

                  {/* Footer */}
                  <div className="flex items-center justify-between gap-2 pt-2 flex-wrap">
                    <span className="text-[10.5px] text-zinc-400 inline-flex items-center gap-1 truncate">
                      <Calendar className="w-3 h-3 shrink-0" />
                      {formatIndiaDateTime(poll.end_datetime, true)}
                    </span>

                    {hasVoted || isClosed ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/employee/polls/${poll.id}`);
                        }}
                        className="h-8 px-3 rounded-lg text-[11px] gap-1.5 shrink-0"
                      >
                        <BarChart3 className="w-3 h-3 text-orange-500" />
                        <span>Details</span>
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/employee/polls/${poll.id}`);
                        }}
                        className="h-8 px-3.5 rounded-lg text-[11px] font-bold keep-white shrink-0"
                      >
                        Vote Now
                      </Button>
                    )}
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
};
