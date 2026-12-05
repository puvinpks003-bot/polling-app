import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useOutletContext, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { pollApi } from '../../lib/api';
import { formatIndiaDateTime } from '../../lib/date';
import { getPollCardCoverImage, getPollThemeMeta, MOVIE_HERO_IMAGE } from '../../lib/movieTheme';
import { Poll } from '../../types';
import { Card, Button, Skeleton } from '../../components/ui';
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
      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-950/60 border border-blue-400/15 text-[11px] text-slate-300 w-fit">
        <Sparkles className="w-3.5 h-3.5 text-purple-400" />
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
            className="group/opt relative inline-flex flex-col items-center rounded-xl bg-slate-950/80 border border-blue-400/20 overflow-hidden shadow-sm hover:border-blue-400/50 transition-all"
          >
            {imgSrc ? (
              <div className="relative w-16 h-11 overflow-hidden bg-slate-900">
                <OptionThumbnail
                  src={imgSrc}
                  alt={opt.text}
                  size="md"
                  onError={() => markImageFailed(opt.id)}
                  className="w-full h-full rounded-none border-0"
                />
                <div className="absolute inset-x-0 bottom-0 h-5 bg-gradient-to-t from-slate-950/95 via-slate-950/60 to-transparent" />
                <span className="absolute inset-x-1 bottom-0.5 text-[9px] font-semibold text-white truncate text-center drop-shadow">
                  {opt.text}
                </span>
              </div>
            ) : (
              <span className="px-2.5 py-1.5 text-[11px] font-medium text-slate-200 max-w-[110px] truncate">
                {opt.text}
              </span>
            )}
          </div>
        );
      })}
      {remainingCount > 0 && (
        <span className="inline-flex items-center justify-center h-11 px-2.5 rounded-xl text-[11px] font-semibold text-slate-200 bg-slate-900/90 border border-blue-400/20">
          +{remainingCount} more
        </span>
      )}
    </div>
  );
};

function CategoryIcon({ categoryName }: { categoryName?: string | null }) {
  const lower = (categoryName || '').toLowerCase();
  if (lower.includes('movie') || lower.includes('cinema') || lower.includes('theater')) {
    return <Film className="w-3 h-3 text-amber-400" />;
  }
  if (lower.includes('hotel') || lower.includes('food') || lower.includes('dining') || lower.includes('lunch')) {
    return <Utensils className="w-3 h-3 text-sky-400" />;
  }
  if (lower.includes('outing') || lower.includes('trip')) {
    return <Compass className="w-3 h-3 text-purple-400" />;
  }
  return <Sparkles className="w-3 h-3 text-emerald-400" />;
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

  return (
    <div className="space-y-6">
      {/* Premium Welcome Hero Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-blue-400/25 bg-gradient-to-r from-[#091538] via-[#0e1b48] to-[#1a1246] p-6 sm:p-7 shadow-[0_20px_50px_rgba(2,6,23,0.7)]">
        {/* Right-side Thematic Artwork Blend */}
        <div className="pointer-events-none absolute inset-y-0 right-0 w-full sm:w-3/5 lg:w-1/2 overflow-hidden">
          <img
            src={MOVIE_HERO_IMAGE}
            alt=""
            aria-hidden="true"
            className="w-full h-full object-cover object-center opacity-40 sm:opacity-55 scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#091538] via-[#0d1943]/85 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#091538]/80 via-transparent to-[#091538]/40" />
        </div>

        {/* Subtle Purple/Blue Glow */}
        <div className="pointer-events-none absolute -top-24 right-24 w-64 h-64 rounded-full bg-purple-500/20 blur-3xl" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-950/60 border border-blue-400/20 backdrop-blur-md">
              <span className="text-[11px] font-bold text-sky-300 uppercase tracking-wider">
                {employee?.department || 'Engineering'}
              </span>
              <span className="text-slate-500">•</span>
              <span className="text-[11px] font-mono text-slate-300">
                ID: {employee?.employee_id || 'VOTER'}
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-white">
              Welcome,{' '}
              <span className="bg-gradient-to-r from-sky-400 via-blue-400 to-purple-400 bg-clip-text text-transparent">
                {firstName}!
              </span>
            </h1>

            <p className="text-xs sm:text-sm text-slate-200/85 leading-relaxed max-w-xl">
              Your voice shapes our workplace. Participate in open surveys, team outings, and company decisions below.
            </p>

            {/* Quick Action Filter Pills inside Hero */}
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setFilterTab('active')}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold transition-all cursor-pointer ${
                  activeTab === 'active'
                    ? 'bg-gradient-to-r from-blue-600 via-blue-500 to-indigo-600 text-white shadow-[0_6px_22px_rgba(37,99,235,0.5)] ring-1 ring-white/25'
                    : 'bg-slate-950/60 hover:bg-slate-900/80 text-slate-200 border border-blue-400/25'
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
                    ? 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-[0_6px_22px_rgba(124,58,237,0.45)] ring-1 ring-white/25'
                    : 'bg-slate-950/60 hover:bg-slate-900/80 text-slate-200 border border-blue-400/25'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Completed Polls ({completedPolls.length})</span>
              </button>
            </div>
          </div>

          {/* Right Highlight Counter Card */}
          <div className="flex items-center gap-3 self-start lg:self-center">
            <div className="min-w-[136px] px-5 py-4 rounded-2xl bg-slate-950/75 border border-blue-400/25 backdrop-blur-xl text-center shadow-[0_12px_30px_rgba(2,6,23,0.65)]">
              <div className="inline-flex items-center justify-center gap-1.5 text-[11px] font-semibold text-sky-300 mb-1">
                <Vote className="w-3.5 h-3.5" />
                <span>Pending Polls</span>
              </div>
              <p className="text-3xl font-black text-white leading-none">{activePolls.length}</p>
              <p className="text-[10px] text-slate-400 mt-1.5">Ready for action</p>
            </div>
          </div>
        </div>
      </div>

      {/* Dashboard Statistics & Participation Overview */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <Card className="p-4 bg-[#0a132e]/85 border-blue-400/15 hover:border-blue-400/35 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">Open Polls</span>
            <div className="w-8 h-8 rounded-lg bg-blue-500/15 border border-blue-400/25 flex items-center justify-center text-blue-400">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-black text-white mt-2">{activePolls.length}</p>
          <p className="text-[11px] text-slate-400 mt-0.5">Awaiting your ballot</p>
        </Card>

        <Card className="p-4 bg-[#0a132e]/85 border-blue-400/15 hover:border-purple-400/35 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">My Votes Cast</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-400/25 flex items-center justify-center text-emerald-400">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-black text-white mt-2">{myVotesPolls.length}</p>
          <p className="text-[11px] text-slate-400 mt-0.5">Submitted decisions</p>
        </Card>

        <Card className="p-4 bg-[#0a132e]/85 border-blue-400/15 hover:border-indigo-400/35 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">Completed</span>
            <div className="w-8 h-8 rounded-lg bg-purple-500/15 border border-purple-400/25 flex items-center justify-center text-purple-400">
              <Award className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-black text-white mt-2">{completedPolls.length}</p>
          <p className="text-[11px] text-slate-400 mt-0.5">Voted or concluded</p>
        </Card>

        <Card className="p-4 bg-[#0a132e]/85 border-blue-400/15 hover:border-sky-400/35 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">Participation</span>
            <div className="w-8 h-8 rounded-lg bg-indigo-500/15 border border-indigo-400/25 flex items-center justify-center text-sky-400">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline justify-between mt-2">
            <p className="text-2xl font-black text-white">{participationRate}%</p>
            <span className="text-[11px] font-mono text-slate-400">
              {myVotesPolls.length}/{polls.length}
            </span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-slate-800/90 mt-2 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-blue-500 via-indigo-500 to-purple-500 transition-all duration-500"
              style={{ width: `${participationRate}%` }}
            />
          </div>
        </Card>
      </div>

      {/* Filter Tabs (Active, Completed, My Votes) + Grid/List View Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 p-1.5 bg-[#0a132e]/90 border border-blue-400/20 rounded-xl overflow-x-auto">
          <button
            type="button"
            onClick={() => setFilterTab('active')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
              activeTab === 'active'
                ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-500/25'
                : 'text-slate-400 hover:text-slate-100 hover:bg-white/5'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Active ({activePolls.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setFilterTab('completed')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
              activeTab === 'completed'
                ? 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-md shadow-purple-500/25'
                : 'text-slate-400 hover:text-slate-100 hover:bg-white/5'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Completed ({completedPolls.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setFilterTab('my_votes')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
              activeTab === 'my_votes'
                ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-md shadow-emerald-500/25'
                : 'text-slate-400 hover:text-slate-100 hover:bg-white/5'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>My Votes ({myVotesPolls.length})</span>
          </button>
        </div>

        {/* View Toggle & Search Indicator */}
        <div className="flex items-center justify-between sm:justify-end gap-3">
          {searchQuery.trim() && (
            <div className="flex items-center gap-2 text-xs text-slate-300 bg-slate-900/80 border border-blue-400/20 px-3 py-1.5 rounded-lg">
              <span>
                Showing <strong className="text-white">{displayedPolls.length}</strong> match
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
                  className="text-sky-400 hover:text-sky-300 font-semibold cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          )}

          <div
            className="inline-flex items-center gap-1 p-1 bg-[#0a132e]/90 border border-blue-400/20 rounded-xl"
            role="group"
            aria-label="Poll view layout"
          >
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              title="Grid view"
              aria-label="Grid view"
              aria-pressed={viewMode === 'grid'}
              className={`p-2 rounded-lg transition-all cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white hover:bg-white/5'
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
              className={`p-2 rounded-lg transition-all cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Poll Cards Section */}
      {loading ? (
        <div className={viewMode === 'grid' ? 'grid grid-cols-1 xl:grid-cols-2 gap-5' : 'space-y-4'}>
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className={viewMode === 'grid' ? 'h-56 w-full rounded-2xl' : 'h-36 w-full rounded-2xl'} />
          ))}
        </div>
      ) : displayedPolls.length === 0 ? (
        <Card className="p-12 text-center bg-[#0a132e]/85 border-blue-400/20 rounded-2xl">
          <Vote className="w-12 h-12 mx-auto text-blue-400/60 mb-3" />
          <p className="text-base font-bold text-white">
            {searchQuery.trim()
              ? 'No matching polls found'
              : activeTab === 'active'
              ? 'No pending polls!'
              : activeTab === 'my_votes'
              ? 'No votes submitted yet'
              : 'No completed polls yet'}
          </p>
          <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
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
            const usePurpleCta = index % 2 === 1;

            return (
              <div
                key={poll.id}
                onClick={() => navigate(`/employee/polls/${poll.id}`)}
                className={`group relative overflow-hidden rounded-2xl border border-blue-400/20 bg-gradient-to-br from-[#0c1636]/95 via-[#0a122c]/95 to-[#15113a]/95 hover:border-blue-400/50 shadow-[0_12px_32px_rgba(2,6,23,0.6)] hover:shadow-[0_18px_42px_rgba(37,99,235,0.22)] transition-all duration-300 cursor-pointer flex ${
                  viewMode === 'grid'
                    ? 'flex-col sm:flex-row items-stretch'
                    : 'flex-col md:flex-row items-stretch'
                }`}
              >
                {/* Large Left Visual Thumbnail */}
                <div
                  className={`relative shrink-0 overflow-hidden bg-slate-900 ${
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
                  {/* Smooth gradient edge blending into card content */}
                  <div className="hidden sm:block absolute inset-y-0 right-0 w-14 bg-gradient-to-l from-[#0b1431] to-transparent" />
                  <div className="sm:hidden absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-[#0b1431] to-transparent" />
                </div>

                {/* Card Body */}
                <div className="flex-1 min-w-0 p-4 sm:p-5 flex flex-col justify-between gap-3.5">
                  <div className="space-y-2.5">
                    {/* Top Badges Row */}
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold text-slate-100 bg-slate-950/75 border border-blue-400/25">
                          <CategoryIcon categoryName={categoryLabel} />
                          <span>{categoryLabel}</span>
                        </span>
                        {poll.anonymous_voting && (
                          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-semibold text-purple-300 bg-purple-500/15 border border-purple-400/25">
                            <Lock className="w-2.5 h-2.5" />
                            Anonymous
                          </span>
                        )}
                      </div>

                      {hasVoted ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold text-emerald-300 bg-emerald-500/15 border border-emerald-400/30">
                          <CheckCircle2 className="w-3 h-3" />
                          Voted
                        </span>
                      ) : isClosed ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold text-slate-300 bg-slate-800/80 border border-slate-700">
                          Closed
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold text-emerald-300 bg-emerald-500/10 border border-emerald-400/25">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                          Active
                        </span>
                      )}
                    </div>

                    {/* Title & Description */}
                    <div>
                      <h3 className="text-base sm:text-lg font-extrabold text-white group-hover:text-sky-300 transition-colors leading-snug">
                        {poll.title}
                      </h3>
                      {poll.description && (
                        <p className="text-xs text-slate-300/80 line-clamp-2 mt-1 whitespace-pre-wrap break-words">
                          {poll.description}
                        </p>
                      )}
                    </div>

                    {/* Larger Option Thumbnails */}
                    <PollCardOptionStrip poll={poll} compact={viewMode === 'grid'} />
                  </div>

                  {/* Card Footer */}
                  <div className="pt-3 border-t border-blue-400/15 flex items-center justify-between gap-3 flex-wrap">
                    <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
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
                        className="rounded-xl bg-slate-900/90 hover:bg-slate-800 border-blue-400/25 gap-1.5"
                      >
                        <BarChart3 className="w-3.5 h-3.5 text-sky-400" />
                        <span>View Details</span>
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/employee/polls/${poll.id}`);
                        }}
                        className={`rounded-xl gap-1.5 font-bold text-white border-0 shadow-md transition-transform group-hover:translate-x-0.5 ${
                          usePurpleCta
                            ? 'bg-gradient-to-r from-indigo-600 via-purple-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 shadow-purple-500/30'
                            : 'bg-gradient-to-r from-blue-600 via-blue-500 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 shadow-blue-500/30'
                        }`}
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
