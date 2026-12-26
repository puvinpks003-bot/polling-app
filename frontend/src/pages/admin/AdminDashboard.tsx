import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { analyticsApi } from '../../lib/api';
import { formatIndiaDate } from '../../lib/date';
import { DashboardAnalytics } from '../../types';
import { Badge, Card, PollLoadingScreen } from '../../components/ui';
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

    // Amber -> warm orange -> deep burnt orange progression across filled segments
    const filled = i < activeTicks;
    let color = isDark ? '#2a2c32' : '#e5e7eb';
    if (filled) {
      if (ratio < 0.35) color = '#f59e0b';
      else if (ratio < 0.7) color = '#fb923c';
      else color = '#ea580c';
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
      className="mobile-snap-item w-[178px] sm:w-auto v32-card group rounded-2xl p-3.5 sm:p-5 border flex flex-col justify-between cursor-pointer transition-all hover:border-orange-500/35 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/50"
    >
      <div className="flex items-start justify-between gap-2 sm:gap-3">
        <p className="text-xs sm:text-[13px] font-medium text-zinc-400 group-hover:text-zinc-200 transition-colors leading-snug">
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

      <div className="hidden sm:flex mt-4 pt-3 border-t border-white/[0.06] items-center justify-between text-[11px] font-semibold text-zinc-400 group-hover:text-orange-400 transition-colors">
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
  const [loading, setLoading] = useState(true);
  const [chartMode, setChartMode] = useState<ChartViewMode>('polls');
  const [chartMenuOpen, setChartMenuOpen] = useState(false);

  const chartModeLabels: Record<ChartViewMode, string> = {
    polls: 'Recent Polls',
    status: 'By Status',
    departments: 'By Department',
  };

  useEffect(() => {
    analyticsApi
      .getDashboard()
      .then((res) => setData(res))
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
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
      count: data.active_polls,
      dot: 'bg-emerald-500',
      bar: 'from-emerald-400 to-emerald-600',
      badge: 'emerald' as const,
      path: '/admin/polls/active',
    },
    {
      label: 'Scheduled Polls',
      count: data.scheduled_polls ?? 0,
      dot: 'bg-amber-400',
      bar: 'from-amber-400 to-orange-500',
      badge: 'amber' as const,
      path: '/admin/polls/scheduled',
    },
    {
      label: 'Draft Polls',
      count: data.draft_polls,
      dot: 'bg-zinc-400',
      bar: 'from-zinc-400 to-zinc-500',
      badge: 'slate' as const,
      path: '/admin/polls/draft',
    },
    {
      label: 'Closed Polls',
      count: data.closed_polls,
      dot: 'bg-zinc-400',
      bar: 'from-zinc-400 to-zinc-600',
      badge: 'slate' as const,
      path: '/admin/polls/closed',
    },
  ];

  const totalPollsSafe = Math.max(data.total_polls, 1);

  const CustomComboTooltip = ({ active, payload }: any) => {
    if (!active || !payload?.length) return null;
    const item = payload[0].payload;
    return (
      <div
        className={`rounded-xl px-3.5 py-2.5 text-xs border shadow-xl pointer-events-none ${
          isDark
            ? 'bg-[#121316]/95 border-white/12 text-zinc-100'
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
      <div className="mobile-snap-row gap-3 pb-0.5 sm:grid sm:grid-cols-2 xl:grid-cols-4 sm:gap-4 sm:overflow-visible">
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
                        ? 'bg-[#18191d] border-white/[0.1]'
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
                      <stop offset="0%" stopColor="#fb923c" stopOpacity={1} />
                      <stop offset="55%" stopColor="#ea580c" stopOpacity={0.95} />
                      <stop offset="100%" stopColor="#7c2d12" stopOpacity={0.85} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke={isDark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.07)'}
                  />
                  <XAxis
                    dataKey="label"
                    interval={0}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: isDark ? '#9ca3af' : '#4b5563', fontSize: 10.5 }}
                  />
                  <YAxis
                    yAxisId="left"
                    axisLine={false}
                    tickLine={false}
                    allowDecimals={false}
                    tick={{ fill: isDark ? '#71717a' : '#6b7280', fontSize: 11 }}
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
                      fill: isDark ? 'rgba(251,146,60,0.06)' : 'rgba(234,88,12,0.05)',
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
                    stroke="#22c55e"
                    strokeWidth={2.5}
                    animationDuration={550}
                    dot={{ r: 3.5, fill: '#22c55e', stroke: isDark ? '#18191d' : '#fff', strokeWidth: 1.5 }}
                    activeDot={{ r: 5.5, fill: '#4ade80', stroke: isDark ? '#18191d' : '#fff', strokeWidth: 2 }}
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

      {/* Row 3: 6/6 Bottom Overview Panels (Poll Status Breakdown + Recent Polls) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Poll Status Breakdown */}
        <Card className="lg:col-span-5 p-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h3 className="text-[15px] font-bold text-white tracking-tight">
              Polls by Status
            </h3>
            <button
              type="button"
              onClick={() => navigate('/admin/polls/all')}
              aria-label="View all polls"
              title="View all polls"
              className="w-8 h-8 rounded-xl bg-zinc-500/10 hover:bg-orange-500/15 border border-white/[0.08] hover:border-orange-500/40 text-zinc-400 hover:text-orange-400 flex items-center justify-center transition-colors cursor-pointer"
            >
              <ArrowUpRight className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-3.5">
            {statusRows.map((row) => {
              const pct = Math.round((row.count / totalPollsSafe) * 100);
              return (
                <button
                  key={row.label}
                  type="button"
                  onClick={() => navigate(row.path)}
                  className="w-full text-left group cursor-pointer"
                >
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="flex items-center gap-2 font-semibold text-zinc-200 group-hover:text-orange-400 transition-colors">
                      <span className={`w-2 h-2 rounded-full ${row.dot}`} />
                      {row.label}
                    </span>
                    <span className="flex items-center gap-2 tabular-nums">
                      <span className="font-bold text-white">{row.count}</span>
                      <span className="text-[11px] text-zinc-400 w-9 text-right">{pct}%</span>
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-zinc-500/15 overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.max(pct, row.count > 0 ? 4 : 0)}%` }}
                      transition={{ duration: 0.7, ease: 'easeOut' }}
                      className={`h-full rounded-full bg-gradient-to-r ${row.bar}`}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </Card>

        {/* Recent Polls Table */}
        <Card className="lg:col-span-7 p-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h3 className="text-[15px] font-bold text-white tracking-tight">Recent Polls</h3>
            <button
              type="button"
              onClick={() => navigate('/admin/results')}
              aria-label="Open Poll Results"
              title="Open Poll Results"
              className="w-8 h-8 rounded-xl bg-zinc-500/10 hover:bg-orange-500/15 border border-white/[0.08] hover:border-orange-500/40 text-zinc-400 hover:text-orange-400 flex items-center justify-center transition-colors cursor-pointer"
            >
              <ArrowUpRight className="w-4 h-4" />
            </button>
          </div>

          {!data.recent_polls || data.recent_polls.length === 0 ? (
            <div className="py-10 text-center text-xs text-zinc-400">
              No polls created yet. Click <strong>+</strong> in the top bar to launch your first poll.
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {data.recent_polls.slice(0, 5).map((poll) => {
                const statusVariant =
                  poll.status === 'active'
                    ? 'emerald'
                    : poll.status === 'scheduled'
                    ? 'amber'
                    : poll.status === 'draft'
                    ? 'blue'
                    : 'slate';
                return (
                  <button
                    key={poll.id}
                    type="button"
                    onClick={() => navigate(`/admin/results?poll_id=${poll.id}`)}
                    className="w-full py-2.5 px-2 -mx-2 rounded-xl hover:bg-zinc-500/[0.07] transition-colors flex items-center justify-between gap-3 text-left cursor-pointer group"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-semibold text-white group-hover:text-orange-400 transition-colors truncate">
                        {poll.title}
                      </p>
                      <p className="text-[11px] text-zinc-400 mt-0.5 truncate">
                        {poll.category_name || 'General'} · {poll.options?.length || 0} options ·{' '}
                        {formatIndiaDate(poll.created_at)}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right hidden sm:block">
                        <p className="text-xs font-bold tabular-nums text-white">
                          {poll.total_votes ?? 0} votes
                        </p>
                        <p className="text-[10px] font-medium tabular-nums text-emerald-400">
                          {Math.round(poll.participation_rate ?? 0)}% turnout
                        </p>
                      </div>
                      <Badge variant={statusVariant} className="capitalize">
                        {poll.status}
                      </Badge>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};
