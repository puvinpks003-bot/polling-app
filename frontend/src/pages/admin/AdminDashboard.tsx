import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { analyticsApi, pollApi } from '../../lib/api';
import { formatIndiaDate } from '../../lib/date';
import { DashboardAnalytics, Poll } from '../../types';
import { Badge, Card, Pagination, PollLoadingScreen } from '../../components/ui';
import { NowShowingErodeSection } from '../../components/movie/NowShowingErodeSection';
import { useTheme } from '../../context/ThemeContext';
import {
  Vote,
  CheckCircle2,
  BarChart3,
  Users,
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  TrendingUp,
} from 'lucide-react';
import {
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';

type ChartViewMode = 'polls' | 'status' | 'departments';

function useCountUp(target: number, durationMs = 850) {
  const [val, setVal] = useState(0);

  useEffect(() => {
    let rafId = 0;
    const start = performance.now();
    const safeTarget = Number.isFinite(target) ? target : 0;

    const tick = (now: number) => {
      const t = Math.min((now - start) / durationMs, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      setVal(safeTarget * eased);
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setVal(safeTarget);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [target, durationMs]);

  return val;
}

/** Signature Dashboard V32 Segmented Semicircular Arc Gauge */
const SegmentedArcGauge: React.FC<{ percentage: number; isDark: boolean }> = ({
  percentage,
  isDark,
}) => {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(percentage) ? percentage : 0));
  const animated = useCountUp(clamped, 1000);
  const totalTicks = 28;
  const activeTicks = Math.round((animated / 100) * totalTicks);

  const cx = 130;
  const cy = 128;
  const innerR = 76;
  const outerR = 104;

  const ticks = Array.from({ length: totalTicks }, (_, i) => {
    const ratio = i / (totalTicks - 1);
    // 180 deg semicircle from left (PI) to right (0)
    const angle = Math.PI - ratio * Math.PI;
    const x1 = cx + innerR * Math.cos(angle);
    const y1 = cy - innerR * Math.sin(angle);
    const x2 = cx + outerR * Math.cos(angle);
    const y2 = cy - outerR * Math.sin(angle);

    // Teal Abyss progression in Dark Mode; warm amber/orange in Light Mode
    const filled = i < activeTicks;
    let color = isDark ? '#142c33' : '#e5e7eb';
    if (filled) {
      if (isDark) {
        if (ratio < 0.35) color = '#38bdf8';
        else if (ratio < 0.7) color = '#2dd4bf';
        else color = '#4ade80';
      } else {
        if (ratio < 0.35) color = '#f59e0b';
        else if (ratio < 0.7) color = '#fb923c';
        else color = '#ea580c';
      }
    }

    return { i, x1, y1, x2, y2, color, filled };
  });

  return (
    <div className="relative flex flex-col items-center justify-center py-2">
      <svg
        viewBox="0 0 260 148"
        className="w-full max-w-[260px] h-auto overflow-visible"
        role="img"
        aria-label={`Overall participation rate ${clamped.toFixed(1)} percent`}
      >
        <defs>
          <filter id="v32GaugeGlow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="2.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {ticks.map((t) => (
          <line
            key={t.i}
            x1={t.x1}
            y1={t.y1}
            x2={t.x2}
            y2={t.y2}
            stroke={t.color}
            strokeWidth={7.5}
            strokeLinecap="round"
            filter={t.filled && isDark ? 'url(#v32GaugeGlow)' : undefined}
            className="transition-colors duration-300"
          />
        ))}
      </svg>

      <div className="absolute bottom-5 inset-x-0 text-center pointer-events-none">
        <div
          className={`text-[34px] font-black tracking-tight tabular-nums leading-none ${
            isDark ? 'text-white' : 'text-zinc-900'
          }`}
        >
          {animated.toFixed(1)}%
        </div>
        <div className="text-[11px] font-medium text-zinc-400 mt-1.5">
          Overall Participation
        </div>
      </div>
    </div>
  );
};

interface KpiCardProps {
  title: string;
  value: number;
  deltaText: string;
  deltaPositive?: boolean;
  icon: React.FC<{ className?: string }>;
  iconChipClass: string;
  onClick: () => void;
  delay?: number;
}

const KpiStatCard: React.FC<KpiCardProps> = ({
  title,
  value,
  deltaText,
  deltaPositive = true,
  icon: Icon,
  iconChipClass,
  onClick,
  delay = 0,
}) => {
  const animatedValue = Math.round(useCountUp(value, 800));

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay, ease: 'easeOut' }}
      whileHover={{ y: -4 }}
      onClick={onClick}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick();
        }
      }}
      className="mobile-snap-item w-[178px] sm:w-auto h-full v32-card group rounded-2xl p-3.5 sm:p-5 border flex flex-col justify-between cursor-pointer transition-all hover:border-orange-500/45 dark:hover:border-teal-400/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/50 dark:focus-visible:ring-teal-400/50"
    >
      <div className="flex items-start justify-between gap-2 sm:gap-3">
        <p className="kpi-title text-xs sm:text-[13px] font-medium text-zinc-400 group-hover:text-orange-600 dark:group-hover:text-white transition-all leading-snug">
          {title}
        </p>
        <div
          className={`w-8 h-8 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center border shrink-0 transition-transform duration-200 group-hover:scale-105 ${iconChipClass}`}
        >
          <Icon className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
        </div>
      </div>

      <div className="mt-2.5 sm:mt-3">
        <h2 className="text-2xl sm:text-[30px] font-black tracking-tight tabular-nums text-white leading-none">
          {animatedValue.toLocaleString()}
        </h2>
        <div className="mt-2 sm:mt-2.5 flex items-center gap-1.5 text-[10.5px] sm:text-[11px] font-medium">
          <span
            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
              deltaPositive ? 'bg-emerald-500' : 'bg-amber-500'
            }`}
          />
          <span className={`truncate ${deltaPositive ? 'text-emerald-400' : 'text-amber-400'}`}>
            {deltaText}
          </span>
        </div>
      </div>

      <div className="hidden sm:flex mt-4 pt-3 border-t border-white/[0.06] items-center justify-between text-[11px] font-semibold text-zinc-400 group-hover:text-orange-600 dark:group-hover:text-teal-300 transition-colors">
        <span>View more</span>
        <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
      </div>
    </motion.div>
  );
};

export const AdminDashboard: React.FC = () => {
  const navigate = useNavigate();
  const { isDark } = useTheme();
  const [data, setData] = useState<DashboardAnalytics | null>(null);
  const [allPolls, setAllPolls] = useState<Poll[]>([]);
  const [recentPollsPage, setRecentPollsPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [chartMode, setChartMode] = useState<ChartViewMode>('polls');
  const [chartMenuOpen, setChartMenuOpen] = useState(false);

  const RECENT_POLLS_PAGE_SIZE = 5;

  const chartModeLabels: Record<ChartViewMode, string> = {
    polls: 'Recent Polls',
    status: 'By Status',
    departments: 'By Department',
  };

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      analyticsApi.getDashboard(),
      pollApi.list().catch(() => null),
    ])
      .then(([dashRes, pollsList]) => {
        if (cancelled) return;
        setData(dashRes);
        const sourcePolls = Array.isArray(pollsList) && pollsList.length > 0
          ? pollsList
          : dashRes?.recent_polls || [];
        setAllPolls(sourcePolls);
        setRecentPollsPage(1);
      })
      .catch((err) => console.error(err))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const performanceSeries = useMemo(() => {
    if (!data) return [];

    if (chartMode === 'status') {
      const total = data.total_polls || 1;
      return [
        {
          label: 'Active',
          votes: data.active_polls,
          rate: Math.round((data.active_polls / total) * 100),
          fullLabel: 'Active Polls',
          path: '/admin/polls/active',
        },
        {
          label: 'Scheduled',
          votes: data.scheduled_polls ?? 0,
          rate: Math.round(((data.scheduled_polls ?? 0) / total) * 100),
          fullLabel: 'Scheduled Polls',
          path: '/admin/polls/scheduled',
        },
        {
          label: 'Draft',
          votes: data.draft_polls,
          rate: Math.round((data.draft_polls / total) * 100),
          fullLabel: 'Draft Polls',
          path: '/admin/polls/draft',
        },
        {
          label: 'Closed',
          votes: data.closed_polls,
          rate: Math.round((data.closed_polls / total) * 100),
          fullLabel: 'Closed Polls',
          path: '/admin/polls/closed',
        },
      ];
    }

    if (chartMode === 'departments') {
      const deptList = (data.department_analytics || []).slice(0, 12);
      const totalDeptVotes = deptList.reduce((acc, d) => acc + (d.vote_count || 0), 0) || 1;
      return deptList.map((d) => ({
        label: d.code || d.name.slice(0, 6).toUpperCase(),
        votes: d.vote_count,
        rate: Math.round(((d.vote_count || 0) / totalDeptVotes) * 100),
        fullLabel: d.name,
        path: '/admin/analytics',
      }));
    }

    // Default: recent polls (chronological order for natural trend line)
    return [...(data.recent_polls || [])]
      .reverse()
      .slice(-10)
      .map((p) => {
        const clean = p.title.trim();
        const shortTitle = clean.length > 9 ? `${clean.slice(0, 8).trim()}…` : clean;
        return {
          label: shortTitle,
          votes: p.total_votes ?? 0,
          rate: Math.max(0, Math.min(100, Math.round(p.participation_rate ?? 0))),
          fullLabel: p.title,
          path: `/admin/results?poll_id=${p.id}`,
        };
      });
  }, [data, chartMode]);

  if (loading) {
    return <PollLoadingScreen />;
  }

  if (!data) return null;

  const eligibleRatio =
    data.total_employees > 0
      ? Math.round((data.active_employees / data.total_employees) * 100)
      : 0;

  const statusRows = [
    {
      label: 'Active Polls',
      shortLabel: 'Active',
      count: data.active_polls,
      dot: 'bg-emerald-500',
      segment: 'bg-emerald-500',
      pctClass: 'text-emerald-400 bg-emerald-500/12 border-emerald-500/25',
      bar: 'from-emerald-400 to-emerald-600',
      badge: 'emerald' as const,
      path: '/admin/polls/active',
    },
    {
      label: 'Scheduled Polls',
      shortLabel: 'Scheduled',
      count: data.scheduled_polls ?? 0,
      dot: 'bg-amber-400',
      segment: 'bg-amber-400',
      pctClass: 'text-amber-400 bg-amber-500/12 border-amber-500/25',
      bar: 'from-amber-400 to-orange-500',
      badge: 'amber' as const,
      path: '/admin/polls/scheduled',
    },
    {
      label: 'Draft Polls',
      shortLabel: 'Draft',
      count: data.draft_polls,
      dot: 'bg-sky-400',
      segment: 'bg-sky-400',
      pctClass: 'text-sky-400 bg-sky-500/12 border-sky-500/25',
      bar: 'from-sky-400 to-blue-500',
      badge: 'blue' as const,
      path: '/admin/polls/draft',
    },
    {
      label: 'Closed Polls',
      shortLabel: 'Closed',
      count: data.closed_polls,
      dot: 'bg-zinc-400',
      segment: 'bg-zinc-400',
      pctClass: 'text-zinc-300 bg-zinc-500/15 border-white/[0.12]',
      bar: 'from-zinc-400 to-zinc-600',
      badge: 'slate' as const,
      path: '/admin/polls/closed',
    },
  ];

  const totalPollsSafe = Math.max(data.total_polls, 1);
  const avgVotesPerPoll =
    data.total_polls > 0 ? Math.round(data.total_votes / data.total_polls) : 0;
  const totalRecentPages = Math.max(1, Math.ceil(allPolls.length / RECENT_POLLS_PAGE_SIZE));
  const safeRecentPage = Math.min(recentPollsPage, totalRecentPages);
  const paginatedRecentPolls = allPolls.slice(
    (safeRecentPage - 1) * RECENT_POLLS_PAGE_SIZE,
    safeRecentPage * RECENT_POLLS_PAGE_SIZE
  );

  const CustomComboTooltip = ({ active, payload }: any) => {
    if (!active || !payload?.length) return null;
    const item = payload[0].payload;
    return (
      <div
        className={`rounded-xl px-3.5 py-2.5 text-xs border shadow-xl pointer-events-none ${
          isDark
            ? 'bg-[#08171b]/95 border-teal-400/25 text-teal-50'
            : 'bg-white/95 border-zinc-200 text-zinc-900'
        }`}
      >
        <p className="font-bold mb-1.5 max-w-[200px] truncate">{item.fullLabel}</p>
        <div className="flex items-center justify-between gap-4 py-0.5">
          <span className="flex items-center gap-1.5 text-zinc-400">
            <span className="w-2 h-2 rounded-full bg-orange-500" />
            {chartMode === 'status' ? 'Polls' : 'Votes'}
          </span>
          <span className="font-mono font-bold tabular-nums">{item.votes}</span>
        </div>
        <div className="flex items-center justify-between gap-4 py-0.5">
          <span className="flex items-center gap-1.5 text-zinc-400">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            {chartMode === 'status' || chartMode === 'departments' ? 'Vote Share' : 'Turnout'}
          </span>
          <span className="font-mono font-bold tabular-nums text-emerald-500">
            {item.rate}%
          </span>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Row 1: 4 Equal KPI Stat Cards (horizontal snap strip on phones; 2x2 / 4-col grid on sm:+) */}
      <div className="mobile-snap-row gap-3 pb-0.5 sm:grid sm:grid-cols-2 xl:grid-cols-4 sm:gap-4 sm:overflow-visible items-stretch">
        <KpiStatCard
          title="Total Votes"
          value={data.total_votes}
          deltaText={`Across ${data.total_polls} polls`}
          deltaPositive
          icon={Vote}
          iconChipClass="bg-amber-500/14 border-amber-500/25 text-amber-400"
          onClick={() => navigate('/admin/results')}
          delay={0}
        />
        <KpiStatCard
          title="Active Polls"
          value={data.active_polls}
          deltaText={`${data.scheduled_polls ?? 0} scheduled · ${data.draft_polls} draft`}
          deltaPositive={data.active_polls > 0}
          icon={CheckCircle2}
          iconChipClass="bg-emerald-500/12 border-emerald-500/25 text-emerald-400"
          onClick={() => navigate('/admin/polls/active')}
          delay={0.05}
        />
        <KpiStatCard
          title="Total Polls"
          value={data.total_polls}
          deltaText={`${data.closed_polls} closed & archived`}
          deltaPositive
          icon={BarChart3}
          iconChipClass="bg-orange-500/12 border-orange-500/25 text-orange-400"
          onClick={() => navigate('/admin/polls/all')}
          delay={0.1}
        />
        <KpiStatCard
          title="Total Employees"
          value={data.total_employees}
          deltaText={`${eligibleRatio}% active (${data.active_employees})`}
          deltaPositive={data.active_employees > 0}
          icon={Users}
          iconChipClass="bg-amber-500/12 border-amber-500/25 text-amber-400"
          onClick={() => navigate('/admin/employees')}
          delay={0.15}
        />
      </div>

      {/* Row 2: 8/4 Asymmetric Performance Chart + Segmented Arc Turnout Gauge */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Performance Combo Chart Card */}
        <Card className="lg:col-span-8 p-5 flex flex-col justify-between">
          <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
            <div>
              <h3 className="text-[16px] font-bold text-white tracking-tight">Performance</h3>
              <div className="flex items-center gap-4 mt-1.5 text-[11px] text-zinc-400 font-medium">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-orange-500" />
                  {chartMode === 'status' ? 'Poll Count' : 'Votes Cast'}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  {chartMode === 'status' || chartMode === 'departments' ? 'Share %' : 'Participation %'}
                </span>
              </div>
            </div>

            {/* Custom dropdown pill — avoids double native OS + SVG chevrons */}
            <div className="relative">
              <button
                type="button"
                aria-haspopup="listbox"
                aria-expanded={chartMenuOpen}
                onClick={() => setChartMenuOpen((v) => !v)}
                className="v32-input inline-flex items-center gap-2 h-8 pl-3.5 pr-2.5 rounded-full bg-[#121316] border border-white/[0.1] hover:border-orange-500/45 text-xs font-semibold text-zinc-100 transition-colors cursor-pointer"
              >
                <span>{chartModeLabels[chartMode]}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-zinc-400 transition-transform duration-150 ${
                    chartMenuOpen ? 'rotate-180 text-orange-400' : ''
                  }`}
                />
              </button>

              {chartMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-20"
                    onClick={() => setChartMenuOpen(false)}
                    aria-hidden="true"
                  />
                  <div
                    role="listbox"
                    className={`absolute right-0 mt-1.5 w-40 z-30 rounded-xl border p-1 shadow-xl ${
                      isDark
                        ? 'bg-[#0b1d22] border-teal-400/20'
                        : 'bg-white border-zinc-200'
                    }`}
                  >
                    {(Object.keys(chartModeLabels) as ChartViewMode[]).map((mode) => {
                      const active = chartMode === mode;
                      return (
                        <button
                          key={mode}
                          type="button"
                          role="option"
                          aria-selected={active}
                          onClick={() => {
                            setChartMode(mode);
                            setChartMenuOpen(false);
                          }}
                          className={`w-full text-left px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center justify-between ${
                            active
                              ? 'bg-orange-500/15 text-orange-400'
                              : isDark
                              ? 'text-zinc-300 hover:bg-white/[0.06]'
                              : 'text-zinc-700 hover:bg-zinc-100'
                          }`}
                        >
                          <span>{chartModeLabels[mode]}</span>
                          {active && <span className="w-1.5 h-1.5 rounded-full bg-orange-500" />}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="h-[260px] w-full">
            {performanceSeries.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center text-zinc-400">
                <TrendingUp className="w-8 h-8 opacity-40 mb-2" />
                <p className="text-sm font-semibold text-white">No polling data yet</p>
                <p className="text-xs mt-1">Create a poll to start tracking votes and turnout trends.</p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  key={chartMode}
                  data={performanceSeries}
                  margin={{ top: 14, right: 12, left: -16, bottom: 4 }}
                >
                  <defs>
                    <linearGradient id="v32AmberBar" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={isDark ? '#2dd4bf' : '#fb923c'} stopOpacity={1} />
                      <stop offset="55%" stopColor={isDark ? '#0d9488' : '#ea580c'} stopOpacity={0.95} />
                      <stop offset="100%" stopColor={isDark ? '#115e59' : '#7c2d12'} stopOpacity={0.85} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke={isDark ? 'rgba(45,212,191,0.09)' : 'rgba(15,23,42,0.07)'}
                  />
                  <XAxis
                    dataKey="label"
                    interval={0}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: isDark ? '#99f6e4' : '#4b5563', fontSize: 10.5 }}
                  />
                  <YAxis
                    yAxisId="left"
                    axisLine={false}
                    tickLine={false}
                    allowDecimals={false}
                    tick={{ fill: isDark ? '#5eead4' : '#6b7280', fontSize: 11 }}
                  />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    domain={[0, 100]}
                    allowDataOverflow={false}
                    hide
                  />
                  <Tooltip
                    content={<CustomComboTooltip />}
                    cursor={{
                      fill: isDark ? 'rgba(45,212,191,0.08)' : 'rgba(234,88,12,0.05)',
                    }}
                  />
                  <Bar
                    yAxisId="left"
                    dataKey="votes"
                    fill="url(#v32AmberBar)"
                    radius={[7, 7, 2, 2]}
                    maxBarSize={28}
                    animationDuration={500}
                    cursor="pointer"
                    onClick={(entry: any) => entry?.path && navigate(entry.path)}
                  />
                  <Line
                    yAxisId="right"
                    type="monotoneX"
                    dataKey="rate"
                    stroke={isDark ? '#38bdf8' : '#22c55e'}
                    strokeWidth={2.5}
                    animationDuration={550}
                    dot={{ r: 3.5, fill: isDark ? '#38bdf8' : '#22c55e', stroke: isDark ? '#0b1d22' : '#fff', strokeWidth: 1.5 }}
                    activeDot={{ r: 5.5, fill: isDark ? '#7dd3fc' : '#4ade80', stroke: isDark ? '#0b1d22' : '#fff', strokeWidth: 2 }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>

        {/* Turnout Segmented Arc Gauge Card */}
        <Card className="lg:col-span-4 p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[16px] font-bold text-white tracking-tight">Participation</h3>
            <button
              type="button"
              onClick={() => navigate('/admin/analytics')}
              aria-label="Open Analytics"
              title="Open Analytics"
              className="w-8 h-8 rounded-xl bg-zinc-500/10 hover:bg-orange-500/15 border border-white/[0.08] hover:border-orange-500/40 text-zinc-400 hover:text-orange-400 flex items-center justify-center transition-colors cursor-pointer"
            >
              <ArrowUpRight className="w-4 h-4" />
            </button>
          </div>

          <SegmentedArcGauge percentage={data.overall_participation} isDark={isDark} />

          <div className="grid grid-cols-2 gap-3 pt-4 border-t border-white/[0.06]">
            <div>
              <p className="text-[11px] font-medium text-zinc-400">Active Voters</p>
              <div className="flex items-baseline gap-1.5 mt-1">
                <span className="text-[18px] font-black tabular-nums text-white">
                  {data.active_employees.toLocaleString()}
                </span>
                <span className="text-[10px] font-bold text-emerald-400">
                  {eligibleRatio}%
                </span>
              </div>
            </div>
            <div className="text-right">
              <p className="text-[11px] font-medium text-zinc-400">Inactive</p>
              <div className="flex items-baseline justify-end gap-1.5 mt-1">
                <span className="text-[18px] font-black tabular-nums text-white">
                  {data.inactive_employees.toLocaleString()}
                </span>
                <span className="text-[10px] font-bold text-amber-400">
                  {Math.max(0, 100 - eligibleRatio)}%
                </span>
              </div>
            </div>
          </div>
        </Card>
      </div>

      {/* Row 3: 5/7 Balanced Bottom Overview Panels (Poll Status Breakdown + Paginated Recent Polls Table) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Poll Status Breakdown */}
        <Card className="lg:col-span-5 p-5 h-full flex flex-col">
          <div className="flex items-start justify-between gap-2 mb-4">
            <div>
              <h3 className="text-[15px] font-bold text-white tracking-tight">
                Polls by Status
              </h3>
              <p className="text-[11px] text-zinc-400 mt-0.5">
                Lifecycle distribution across {data.total_polls} {data.total_polls === 1 ? 'poll' : 'polls'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/admin/polls/all')}
              aria-label="View all polls"
              title="View all polls"
              className="w-8 h-8 rounded-xl bg-zinc-500/10 hover:bg-orange-500/15 border border-white/[0.08] hover:border-orange-500/40 text-zinc-400 hover:text-orange-400 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <ArrowUpRight className="w-4 h-4" />
            </button>
          </div>

          {/* Stacked Proportion Overview Bar */}
          <div className="mb-4">
            <div className="flex items-center justify-between text-[11px] text-zinc-400 mb-2">
              <span className="font-medium">Status Share Overview</span>
              <span className="font-mono font-semibold text-white tabular-nums">
                {data.total_polls} total
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-zinc-500/15 overflow-hidden flex gap-0.5 p-0.5 border border-white/[0.06]">
              {statusRows.map((row) => {
                if (row.count <= 0) return null;
                const share = (row.count / totalPollsSafe) * 100;
                return (
                  <motion.button
                    key={`seg-${row.label}`}
                    type="button"
                    initial={{ width: 0 }}
                    animate={{ width: `${share}%` }}
                    transition={{ duration: 0.65, ease: 'easeOut' }}
                    onClick={() => navigate(row.path)}
                    title={`${row.label}: ${row.count} (${Math.round(share)}%)`}
                    className={`h-full rounded-full cursor-pointer hover:brightness-110 transition-all ${row.segment}`}
                  />
                );
              })}
            </div>
          </div>

          {/* 2x2 Status Tiles Grid — balanced height with zero empty dead space */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1 content-start">
            {statusRows.map((row) => {
              const pct = Math.round((row.count / totalPollsSafe) * 100);
              return (
                <button
                  key={row.label}
                  type="button"
                  onClick={() => navigate(row.path)}
                  className="text-left group cursor-pointer rounded-xl p-3.5 bg-zinc-500/[0.06] border border-white/[0.08] hover:border-orange-500/40 dark:hover:border-teal-400/50 hover:bg-zinc-500/[0.1] transition-all flex flex-col justify-between min-h-[104px]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-xs font-semibold text-zinc-200 group-hover:text-orange-600 dark:group-hover:text-teal-300 transition-colors min-w-0">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${row.dot}`} />
                      <span className="truncate">{row.shortLabel}</span>
                    </span>
                    <span
                      className={`text-[10px] font-mono font-bold tabular-nums px-1.5 py-0.5 rounded-md border shrink-0 ${row.pctClass}`}
                    >
                      {pct}%
                    </span>
                  </div>

                  <div className="flex items-baseline justify-between gap-2 mt-2.5">
                    <span className="text-2xl font-black tracking-tight tabular-nums text-white leading-none">
                      {row.count}
                    </span>
                    <span className="text-[10.5px] text-zinc-400 truncate">
                      {row.count === 1 ? 'poll' : 'polls'}
                    </span>
                  </div>

                  <div className="h-1.5 rounded-full bg-zinc-500/15 overflow-hidden mt-3">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.max(pct, row.count > 0 ? 5 : 0)}%` }}
                      transition={{ duration: 0.7, ease: 'easeOut' }}
                      className={`h-full rounded-full bg-gradient-to-r ${row.bar}`}
                    />
                  </div>
                </button>
              );
            })}
          </div>

          {/* Bottom Summary Strip — keeps footer aligned with Recent Polls pagination */}
          <div className="grid grid-cols-3 gap-2 mt-4 pt-3.5 border-t border-white/[0.06] text-center">
            <div className="min-w-0">
              <p className="text-[10px] uppercase tracking-wider font-semibold text-zinc-400">
                Total Votes
              </p>
              <p className="text-sm font-black font-mono tabular-nums text-white mt-0.5">
                {data.total_votes.toLocaleString()}
              </p>
            </div>
            <div className="min-w-0 border-x border-white/[0.06] px-2">
              <p className="text-[10px] uppercase tracking-wider font-semibold text-zinc-400">
                Avg / Poll
              </p>
              <p className="text-sm font-black font-mono tabular-nums text-amber-400 mt-0.5">
                {avgVotesPerPoll.toLocaleString()}
              </p>
            </div>
            <div className="min-w-0">
              <p className="text-[10px] uppercase tracking-wider font-semibold text-zinc-400">
                Turnout
              </p>
              <p className="text-sm font-black font-mono tabular-nums text-emerald-400 mt-0.5">
                {Math.round(data.overall_participation)}%
              </p>
            </div>
          </div>
        </Card>

        {/* Recent Polls Data Table with Pagination (5 per page) */}
        <Card className="lg:col-span-7 p-5 h-full flex flex-col">
          <div className="flex items-start justify-between gap-2 mb-4">
            <div className="min-w-0">
              <h3 className="text-[15px] font-bold text-white tracking-tight flex items-center gap-2">
                <span>Recent Polls</span>
                <span className="text-[10.5px] font-mono font-bold tabular-nums px-2 py-0.5 rounded-full bg-zinc-500/12 border border-white/[0.08] text-zinc-300">
                  {allPolls.length}
                </span>
              </h3>
              <p className="text-[11px] text-zinc-400 mt-0.5">
                Click any row to open full voting results &amp; analytics
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/admin/results')}
              aria-label="Open Poll Results"
              title="Open Poll Results"
              className="w-8 h-8 rounded-xl bg-zinc-500/10 hover:bg-orange-500/15 border border-white/[0.08] hover:border-orange-500/40 text-zinc-400 hover:text-orange-400 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <ArrowUpRight className="w-4 h-4" />
            </button>
          </div>

          {allPolls.length === 0 ? (
            <div className="flex-1 min-h-[280px] flex items-center justify-center text-center text-xs text-zinc-400">
              No polls created yet. Click <strong className="mx-1">+</strong> in the top bar to launch your first poll.
            </div>
          ) : (
            <div className="flex-1 flex flex-col min-h-0">
              <div className="flex-1 overflow-x-auto min-h-[296px]">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/[0.08] text-[10.5px] uppercase tracking-wider font-semibold text-zinc-400">
                      <th className="py-2.5 pl-2.5 pr-3">Poll</th>
                      <th className="py-2.5 px-3 hidden md:table-cell whitespace-nowrap">Date</th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">Votes</th>
                      <th className="py-2.5 px-3 text-right hidden sm:table-cell whitespace-nowrap">Turnout</th>
                      <th className="py-2.5 pl-3 pr-2.5 text-right whitespace-nowrap">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {paginatedRecentPolls.map((poll) => {
                      const statusVariant =
                        poll.status === 'active'
                          ? 'emerald'
                          : poll.status === 'scheduled'
                          ? 'amber'
                          : poll.status === 'draft'
                          ? 'blue'
                          : 'slate';
                      const turnoutPct = Math.max(0, Math.min(100, Math.round(poll.participation_rate ?? 0)));
                      return (
                        <tr
                          key={poll.id}
                          onClick={() => navigate(`/admin/results?poll_id=${poll.id}`)}
                          tabIndex={0}
                          role="button"
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              navigate(`/admin/results?poll_id=${poll.id}`);
                            }
                          }}
                          className="group cursor-pointer hover:bg-zinc-500/[0.08] transition-colors focus:outline-none focus-visible:bg-orange-500/10"
                        >
                          <td className="py-3 pl-2.5 pr-3 max-w-[260px]">
                            <p
                              className="text-[13px] font-semibold text-white group-hover:text-orange-600 dark:group-hover:text-teal-300 transition-colors truncate"
                              title={poll.title}
                            >
                              {poll.title}
                            </p>
                            <p className="text-[11px] text-zinc-400 mt-0.5 truncate">
                              {poll.category_name || 'General'} · {poll.options?.length || 0} options
                              <span className="md:hidden"> · {formatIndiaDate(poll.created_at)}</span>
                            </p>
                          </td>
                          <td className="py-3 px-3 hidden md:table-cell whitespace-nowrap text-xs font-mono tabular-nums text-zinc-400">
                            {formatIndiaDate(poll.created_at)}
                          </td>
                          <td className="py-3 px-3 text-right whitespace-nowrap">
                            <span className="text-xs font-bold font-mono tabular-nums text-white">
                              {poll.total_votes ?? 0}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right hidden sm:table-cell whitespace-nowrap">
                            <div className="inline-flex flex-col items-end gap-1 min-w-[62px]">
                              <span className="text-xs font-semibold font-mono tabular-nums text-emerald-400">
                                {turnoutPct}%
                              </span>
                              <div className="w-12 h-1 rounded-full bg-zinc-500/20 overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-emerald-400"
                                  style={{ width: `${turnoutPct}%` }}
                                />
                              </div>
                            </div>
                          </td>
                          <td className="py-3 pl-3 pr-2.5 text-right whitespace-nowrap">
                            <Badge variant={statusVariant} className="capitalize">
                              {poll.status}
                            </Badge>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <Pagination
                currentPage={safeRecentPage}
                totalItems={allPolls.length}
                pageSize={RECENT_POLLS_PAGE_SIZE}
                onPageChange={setRecentPollsPage}
                itemLabel="polls"
                className="mt-auto pt-3 pb-0 border-white/[0.06]"
              />
            </div>
          )}
        </Card>
      </div>

      {/* Row 4: Running Movies in Erode (BookMyShow Integration) */}
      <NowShowingErodeSection />
    </div>
  );
};
