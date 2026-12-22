import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useOutletContext, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { pollApi } from '../../lib/api';
import { formatIndiaDateTime } from '../../lib/date';
import { getPollCardCoverImage, getPollThemeMeta, MOVIE_HERO_IMAGE } from '../../lib/movieTheme';
import { Poll } from '../../types';
import { Card, Button, PollLoadingScreen } from '../../components/ui';
import { OptionThumbnail } from '../../components/poll/OptionThumbnail';
import { usePollOptionImages } from '../../hooks/usePollOptionImages';
import type { EmployeeOutletContext } from '../../components/layout/EmployeeLayout';
import {
  Vote, CheckCircle2, Clock, Calendar,
  Lock, ArrowRight, BarChart3, LayoutGrid,
  List, Sparkles, TrendingUp, Award, Play,
  Film, Utensils, Compass, ShieldCheck
} from 'lucide-react';

type DashboardTab = 'active' | 'completed' | 'my_votes';
type ViewMode = 'grid' | 'list';

const PollCardOptionStrip: React.FC<{ poll: Poll; compact?: boolean }> = ({ poll, compact = false }) => {
  const { getOptionImage, markImageFailed } = usePollOptionImages(poll);
  if (poll.voting_type === 'rating' || !poll.options || poll.options.length === 0) {
    return (
      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#eef5f2] dark:bg-[#071a15]/80 border border-[#0b241e]/10 dark:border-[#b8fee6]/14 text-[11px] text-[#3a544b] dark:text-[#b7d6cb] w-fit">
        <Sparkles className="w-3.5 h-3.5 text-[#28a97d] dark:text-[#9ef5d8]" />
        <span>1–10 Rating Scale</span>
      </div>
    );
  }

  const maxPreview = compact ? 3 : 4;
  const previewOptions = poll.options.slice(0, maxPreview);
  const remainingCount = poll.options.length - previewOptions.length;

  return (
    <div className="flex items-center gap-2 pt-1 flex-wrap">
      {previewOptions.map((opt) => {
        const imgSrc = getOptionImage(opt.id);
        return (
          <div
            key={opt.id}
            title={opt.text}
            className="group/opt relative inline-flex flex-col items-center rounded-xl bg-[#eef5f2] dark:bg-[#071a15]/80 border border-[#0b241e]/10 dark:border-[#b8fee6]/16 overflow-hidden shadow-sm hover:border-[#28a97d]/50 transition-all"
          >
            {imgSrc ? (
              <div className="relative w-12 h-12 sm:w-14 sm:h-14 overflow-hidden bg-[#0c261f]">
                <OptionThumbnail
                  src={imgSrc}
                  alt={opt.text}
                  size="md"
                  onError={() => markImageFailed(opt.id)}
                  className="w-full h-full rounded-none ring-0"
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-5 bg-gradient-to-t from-[#051410]/95 via-[#051410]/50 to-transparent" />
                <span className="pointer-events-none absolute inset-x-1 bottom-0.5 text-[9px] font-semibold text-white truncate text-center drop-shadow">
                  {opt.text}
                </span>
              </div>
            ) : (
              <span className="px-2.5 py-1.5 text-[11px] font-semibold text-[#1e3a32] dark:text-[#d6ece4] max-w-[110px] truncate">
                {opt.text}
              </span>
            )}
          </div>
        );
      })}
      {remainingCount > 0 && (
        <span className="inline-flex items-center justify-center h-12 sm:h-14 px-2.5 rounded-xl text-[11px] font-bold text-[#0b241e] dark:text-[#b8fee6] bg-[#e6f0ec] dark:bg-[#113128] border border-[#0b241e]/10 dark:border-[#b8fee6]/18">
          +{remainingCount} more
        </span>
      )}
    </div>
  );
};

function CategoryIcon({ categoryName }: { categoryName?: string | null }) {
  const lower = (categoryName || '').toLowerCase();
  if (lower.includes('movie') || lower.includes('cinema') || lower.includes('theater')) {
    return <Film className="w-3 h-3 text-[#b85d2b] dark:text-[#f4be96]" />;
  }
  if (lower.includes('hotel') || lower.includes('food') || lower.includes('dining') || lower.includes('lunch')) {
    return <Utensils className="w-3 h-3 text-[#1d6488] dark:text-sky-300" />;
  }
  if (lower.includes('outing') || lower.includes('trip')) {
    return <Compass className="w-3 h-3 text-[#197a5a] dark:text-[#9ef5d8]" />;
  }
  return <Sparkles className="w-3 h-3 text-[#197a5a] dark:text-[#9ef5d8]" />;
}

export const EmployeeDashboard: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const outletContext = useOutletContext<EmployeeOutletContext | undefined>();
  const employee = user as any;

  const [polls, setPolls] = useState<Poll[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<ViewMode>('grid');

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

  const loadPolls = async () => {
    setLoading(true);
    try {
      const data = await pollApi.list();
      setPolls(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPolls();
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

  const participationRate = polls.length > 0 ? Math.round((myVotesPolls.length / polls.length) * 100) : 0;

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
      const inOptions = (poll.options || []).some((o) => o.text?.toLowerCase().includes(q));
      return Boolean(inTitle || inDesc || inCategory || inOptions);
    });
  }, [activeTab, activePolls, completedPolls, myVotesPolls, searchQuery]);

  const firstName = (employee?.full_name || 'Team Member').trim().split(/\s+/)[0] || 'Team Member';

  if (loading) {
    return <PollLoadingScreen fullScreen={false} subtitle="Getting your polls ready..." />;
  }

  return (
    <div className="space-y-6">
      {/* Signature Forest Welcome Hero Banner */}
      <div className="relative overflow-hidden rounded-[28px] forest-hero p-6 sm:p-8 text-white">
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <img
            src={MOVIE_HERO_IMAGE}
            alt=""
            aria-hidden="true"
            className="w-full h-full object-cover object-right opacity-30 mix-blend-luminosity scale-105"
            style={{
              maskImage: 'linear-gradient(to right, transparent 18%, rgba(0,0,0,0.5) 52%, black 100%)',
              WebkitMaskImage: 'linear-gradient(to right, transparent 18%, rgba(0,0,0,0.5) 52%, black 100%)',
            }}
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0d2f27] via-[#0d2f27]/50 to-transparent" />
        </div>

        <div className="pointer-events-none absolute -top-24 right-24 w-64 h-64 rounded-full bg-[#b8fee6]/12 blur-3xl" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.08] border border-[#b8fee6]/20 backdrop-blur-md">
              <span className="text-[11px] font-bold text-[#b8fee6] uppercase tracking-wider">
                {employee?.department || 'Engineering'}
              </span>
              <span className="text-white/30">•</span>
              <span className="text-[11px] font-mono text-[#d0ebe1]">
                ID: {employee?.employee_id || 'VOTER'}
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-white">
              Welcome,{' '}
              <span
                className="italic font-semibold text-[#b8fee6]"
                style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
              >
                {firstName}!
              </span>
            </h1>

            <p className="text-xs sm:text-sm text-[#bdd8cf] leading-relaxed max-w-xl">
              Your voice shapes our workplace. Participate in open surveys, team outings, and company decisions below.
            </p>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setFilterTab('active')}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-extrabold transition-all cursor-pointer ${
                  activeTab === 'active'
                    ? 'bg-[#f4be96] hover:bg-[#f7cda9] text-[#0c261f] shadow-[0_8px_22px_-8px_rgba(244,190,150,0.6)]'
                    : 'bg-white/[0.08] hover:bg-white/[0.14] text-[#ecf7f2] border border-[#b8fee6]/20'
                }`}
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Open for Voting ({activePolls.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setFilterTab('completed')}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold transition-all cursor-pointer ${
                  activeTab === 'completed'
                    ? 'bg-[#b8fee6] text-[#07201a] shadow-[0_0_20px_-4px_rgba(184,254,230,0.5)]'
                    : 'bg-white/[0.08] hover:bg-white/[0.14] text-[#ecf7f2] border border-[#b8fee6]/20'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Completed Polls ({completedPolls.length})</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-3 self-start lg:self-center">
            <div className="min-w-[140px] px-5 py-4 rounded-2xl bg-white/[0.08] border border-[#b8fee6]/20 backdrop-blur-xl text-center">
              <div className="inline-flex items-center justify-center gap-1.5 text-[11px] font-semibold text-[#b8fee6] mb-1">
                <Vote className="w-3.5 h-3.5" />
                <span>Pending Polls</span>
              </div>
              <p className="text-3xl font-black text-white leading-none">{activePolls.length}</p>
              <p className="text-[10px] text-[#9ec2b6] mt-1.5">Ready for action</p>
            </div>
          </div>
        </div>
      </div>

      {/* Dashboard Statistics Overview */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#49625a] dark:text-[#98b8ad]">Open Polls</span>
            <div className="w-9 h-9 rounded-xl bg-[#fbe0d2] dark:bg-[#f4be96]/15 border border-[#df8f65]/25 flex items-center justify-center text-[#7c3d1e] dark:text-[#f4be96]">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-black text-[#0b241e] dark:text-white mt-2">{activePolls.length}</p>
          <p className="text-[11px] text-[#668077] dark:text-[#7da094] mt-0.5">Awaiting your ballot</p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#49625a] dark:text-[#98b8ad]">My Votes Cast</span>
            <div className="w-9 h-9 rounded-xl bg-[#d8f7ea] dark:bg-[#9ef5d8]/14 border border-[#28a97d]/20 flex items-center justify-center text-[#0e5a42] dark:text-[#9ef5d8]">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-black text-[#0b241e] dark:text-white mt-2">{myVotesPolls.length}</p>
          <p className="text-[11px] text-[#668077] dark:text-[#7da094] mt-0.5">Submitted decisions</p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#49625a] dark:text-[#98b8ad]">Completed</span>
            <div className="w-9 h-9 rounded-xl bg-[#d3eaf6] dark:bg-sky-400/14 border border-[#2c7fa8]/20 flex items-center justify-center text-[#17516e] dark:text-sky-300">
              <Award className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-black text-[#0b241e] dark:text-white mt-2">{completedPolls.length}</p>
          <p className="text-[11px] text-[#668077] dark:text-[#7da094] mt-0.5">Voted or concluded</p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#49625a] dark:text-[#98b8ad]">Participation</span>
            <div className="w-9 h-9 rounded-xl bg-[#e5ece9] dark:bg-[#19382f] border border-[#0b241e]/10 dark:border-[#b8fee6]/16 flex items-center justify-center text-[#0d2e26] dark:text-[#b8fee6]">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline justify-between mt-2">
            <p className="text-2xl font-black text-[#0b241e] dark:text-white">{participationRate}%</p>
            <span className="text-[11px] font-mono text-[#546d64] dark:text-[#8eb0a5]">
              {myVotesPolls.length}/{polls.length}
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-[#e3ece8] dark:bg-[#123027] mt-2 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#28a97d] to-[#87e8c6] transition-all duration-500"
              style={{ width: `${participationRate}%` }}
            />
          </div>
        </Card>
      </div>

      {/* Filter Tabs + View Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 p-1.5 botanical-card rounded-2xl overflow-x-auto">
          <button
            type="button"
            onClick={() => setFilterTab('active')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
              activeTab === 'active'
                ? 'bg-[#0e3229] text-[#b8fee6] dark:bg-[#b8fee6] dark:text-[#07201a] shadow-sm'
                : 'text-[#49625a] dark:text-[#8eb0a5] hover:text-[#0b241e] dark:hover:text-white'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Active ({activePolls.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setFilterTab('completed')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
              activeTab === 'completed'
                ? 'bg-[#0e3229] text-[#b8fee6] dark:bg-[#b8fee6] dark:text-[#07201a] shadow-sm'
                : 'text-[#49625a] dark:text-[#8eb0a5] hover:text-[#0b241e] dark:hover:text-white'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Completed ({completedPolls.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setFilterTab('my_votes')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
              activeTab === 'my_votes'
                ? 'bg-[#0e3229] text-[#b8fee6] dark:bg-[#b8fee6] dark:text-[#07201a] shadow-sm'
                : 'text-[#49625a] dark:text-[#8eb0a5] hover:text-[#0b241e] dark:hover:text-white'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>My Votes ({myVotesPolls.length})</span>
          </button>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-3">
          {searchQuery.trim() && (
            <div className="flex items-center gap-2 text-xs text-[#3a544b] dark:text-[#c7dfd7] bg-white/80 dark:bg-[#0d261f] border border-[#0b241e]/10 dark:border-[#b8fee6]/16 px-3 py-1.5 rounded-xl">
              <span>
                Showing <strong className="text-[#0b241e] dark:text-white">{displayedPolls.length}</strong> match
                {displayedPolls.length === 1 ? '' : 'es'}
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
                  className="text-[#197a5a] dark:text-[#9ef5d8] font-bold cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          )}

          <div
            className="inline-flex items-center gap-1 p-1 botanical-card rounded-2xl"
            role="group"
            aria-label="Poll view layout"
          >
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              title="Grid view"
              aria-label="Grid view"
              aria-pressed={viewMode === 'grid'}
              className={`p-2 rounded-xl transition-all cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-[#0e3229] text-[#b8fee6] dark:bg-[#b8fee6] dark:text-[#07201a]'
                  : 'text-[#546d64] dark:text-[#8eb0a5] hover:text-[#0b241e] dark:hover:text-white'
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              title="List view"
              aria-label="List view"
              aria-pressed={viewMode === 'list'}
              className={`p-2 rounded-xl transition-all cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-[#0e3229] text-[#b8fee6] dark:bg-[#b8fee6] dark:text-[#07201a]'
                  : 'text-[#546d64] dark:text-[#8eb0a5] hover:text-[#0b241e] dark:hover:text-white'
              }`}
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Poll Cards */}
      {displayedPolls.length === 0 ? (
        <Card className="p-12 text-center">
          <Vote className="w-12 h-12 mx-auto text-[#28a97d]/50 dark:text-[#9ef5d8]/50 mb-3" />
          <p className="text-base font-extrabold text-[#0b241e] dark:text-white">
            {searchQuery.trim()
              ? 'No matching polls found'
              : activeTab === 'active'
              ? 'No pending polls!'
              : activeTab === 'my_votes'
              ? 'No votes submitted yet'
              : 'No completed polls yet'}
          </p>
          <p className="text-xs text-[#546d64] dark:text-[#8eb0a5] mt-1 max-w-md mx-auto">
            {searchQuery.trim()
              ? 'Try another keyword or clear your search query to see all polls in this tab.'
              : activeTab === 'active'
              ? 'You have answered all available surveys. Check back later for new company polls.'
              : 'Polls you participate in will appear here.'}
          </p>
        </Card>
      ) : (
        <div className={viewMode === 'grid' ? 'grid grid-cols-1 xl:grid-cols-2 gap-5' : 'flex flex-col gap-4'}>
          {displayedPolls.map((poll, index) => {
            const hasVoted = Boolean(poll.has_voted);
            const isClosed = poll.status === 'closed';
            const coverImage = getPollCardCoverImage(poll, index);
            const themeMeta = getPollThemeMeta(poll);
            const categoryLabel = poll.category_name || themeMeta.badgeLabel || 'Company Poll';
            const usePeachCta = index % 2 === 1;

            return (
              <div
                key={poll.id}
                onClick={() => navigate(`/employee/polls/${poll.id}`)}
                className={`group relative overflow-hidden rounded-[24px] botanical-card hover:-translate-y-0.5 hover:border-[#28a97d]/45 dark:hover:border-[#9ef5d8]/40 transition-all duration-300 cursor-pointer flex ${
                  viewMode === 'grid'
                    ? 'flex-col sm:flex-row items-stretch'
                    : 'flex-col md:flex-row items-stretch'
                }`}
              >
                {/* Left Visual Thumbnail */}
                <div
                  className={`relative shrink-0 overflow-hidden bg-[#0c261f] ${
                    viewMode === 'grid'
                      ? 'w-full sm:w-44 md:w-48 h-44 sm:h-auto'
                      : 'w-full md:w-52 h-40 md:h-auto'
                  }`}
                >
                  <img
                    src={coverImage}
                    alt={poll.title}
                    loading="lazy"
                    className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="hidden sm:block absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-white/30 dark:from-[#0b1e19] to-transparent" />
                </div>

                {/* Card Body */}
                <div className="flex-1 min-w-0 p-4 sm:p-5 flex flex-col justify-between gap-3.5">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold text-[#1e3d34] dark:text-[#dceee7] bg-[#eef5f2] dark:bg-[#071a15]/85 border border-[#0b241e]/10 dark:border-[#b8fee6]/16">
                          <CategoryIcon categoryName={categoryLabel} />
                          <span>{categoryLabel}</span>
                        </span>
                        {poll.anonymous_voting && (
                          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-bold text-[#7c3d1e] bg-[#fbe0d2] border border-[#df8f65]/25 dark:text-[#f4be96] dark:bg-[#f4be96]/14 dark:border-[#f4be96]/25">
                            <Lock className="w-2.5 h-2.5" />
                            Anonymous
                          </span>
                        )}
                      </div>

                      {hasVoted ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold text-[#0e5a42] bg-[#d8f7ea] border border-[#28a97d]/25 dark:text-[#9ef5d8] dark:bg-[#9ef5d8]/14 dark:border-[#9ef5d8]/28">
                          <CheckCircle2 className="w-3 h-3" />
                          Voted
                        </span>
                      ) : isClosed ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold text-[#49625a] bg-[#e6eeeb] border border-[#0b241e]/10 dark:text-[#9ec0b4] dark:bg-[#132e26] dark:border-[#b8fee6]/14">
                          Closed
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold text-[#0e5a42] bg-[#d8f7ea] border border-[#28a97d]/25 dark:text-[#9ef5d8] dark:bg-[#9ef5d8]/14 dark:border-[#9ef5d8]/28">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#28a97d] dark:bg-[#9ef5d8] animate-pulse" />
                          Active
                        </span>
                      )}
                    </div>

                    <div>
                      <h3 className="text-base sm:text-lg font-extrabold text-[#0b241e] dark:text-white group-hover:text-[#167355] dark:group-hover:text-[#b8fee6] transition-colors leading-snug">
                        {poll.title}
                      </h3>
                      {poll.description && (
                        <p className="text-xs text-[#4f6860] dark:text-[#98b8ad] line-clamp-2 mt-1 whitespace-pre-wrap break-words">
                          {poll.description}
                        </p>
                      )}
                    </div>

                    <PollCardOptionStrip poll={poll} compact={viewMode === 'grid'} />
                  </div>

                  <div className="pt-3 border-t border-[#0b241e]/10 dark:border-[#b8fee6]/12 flex items-center justify-between gap-3 flex-wrap">
                    <div className="text-[11px] text-[#5c756c] dark:text-[#8eb0a5] flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 shrink-0" />
                      <span>Ends: {formatIndiaDateTime(poll.end_datetime, true)}</span>
                    </div>

                    {hasVoted || isClosed ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/employee/polls/${poll.id}`);
                        }}
                        className="rounded-xl gap-1.5"
                      >
                        <BarChart3 className="w-3.5 h-3.5 text-[#197a5a] dark:text-[#9ef5d8]" />
                        <span>View Details</span>
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant={usePeachCta ? 'peach' : 'primary'}
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/employee/polls/${poll.id}`);
                        }}
                        className="rounded-xl gap-1.5 font-bold group-hover:translate-x-0.5"
                      >
                        <span>Vote Now</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
