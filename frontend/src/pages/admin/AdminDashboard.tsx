import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { analyticsApi } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { THEATRE_HERO_IMAGE } from '../../lib/movieTheme';
import { DashboardAnalytics } from '../../types';
import { Card, PollLoadingScreen } from '../../components/ui';
import {
  Users, UserCheck, Vote, CheckCircle2, XCircle,
  BarChart2, PlusCircle, FileSpreadsheet,
  Clock, FileEdit, Sparkles, ArrowRight, ShieldCheck
} from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, CartesianGrid
} from 'recharts';

export const AdminDashboard: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [data, setData] = useState<DashboardAnalytics | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    analyticsApi.getDashboard()
      .then((res) => setData(res))
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <PollLoadingScreen />;
  }

  if (!data) return null;

  const admin = user as any;
  const adminName = admin?.full_name || admin?.username || 'Administrator';

  const employeeStats = [
    {
      label: 'Total Employees',
      subtitle: 'Registered in directory',
      value: data.total_employees,
      icon: Users,
      iconBox: 'bg-blue-500/15 border-blue-400/25 text-blue-400',
      hoverBorder: 'hover:border-blue-400/45',
      path: '/admin/employees',
    },
    {
      label: 'Active Employees',
      subtitle: 'Eligible to vote',
      value: data.active_employees,
      icon: UserCheck,
      iconBox: 'bg-emerald-500/15 border-emerald-400/25 text-emerald-400',
      hoverBorder: 'hover:border-emerald-400/45',
      path: '/admin/employees/active',
    },
    {
      label: 'Inactive Employees',
      subtitle: 'Suspended accounts',
      value: data.inactive_employees,
      icon: XCircle,
      iconBox: 'bg-slate-500/15 border-slate-400/25 text-slate-300',
      hoverBorder: 'hover:border-slate-400/45',
      path: '/admin/employees/inactive',
    },
  ];

  const pollStats = [
    {
      label: 'Active Polls',
      subtitle: 'Accepting ballots now',
      value: data.active_polls,
      icon: CheckCircle2,
      iconBox: 'bg-emerald-500/15 border-emerald-400/25 text-emerald-400',
      hoverBorder: 'hover:border-emerald-400/45',
      path: '/admin/polls/active',
    },
    {
      label: 'Scheduled Polls',
      subtitle: 'Queued for launch',
      value: data.scheduled_polls ?? 0,
      icon: Clock,
      iconBox: 'bg-sky-500/15 border-sky-400/25 text-sky-400',
      hoverBorder: 'hover:border-sky-400/45',
      path: '/admin/polls/scheduled',
    },
    {
      label: 'Draft Polls',
      subtitle: 'Under configuration',
      value: data.draft_polls,
      icon: FileEdit,
      iconBox: 'bg-purple-500/15 border-purple-400/25 text-purple-400',
      hoverBorder: 'hover:border-purple-400/45',
      path: '/admin/polls/draft',
    },
    {
      label: 'Closed Polls',
      subtitle: 'Finalized & archived',
      value: data.closed_polls,
      icon: BarChart2,
      iconBox: 'bg-amber-500/15 border-amber-400/25 text-amber-400',
      hoverBorder: 'hover:border-amber-400/45',
      path: '/admin/polls/closed',
    },
  ];

  const pollStatusData = [
    { name: 'Active Polls', shortName: 'Active', count: data.active_polls, color: '#10b981', start: '#34d399', end: '#059669', gradId: 'dash-grad-active', badge: 'text-emerald-300 bg-emerald-500/15 border-emerald-400/30', path: '/admin/polls/active' },
    { name: 'Scheduled Polls', shortName: 'Scheduled', count: data.scheduled_polls ?? 0, color: '#38bdf8', start: '#38bdf8', end: '#2563eb', gradId: 'dash-grad-scheduled', badge: 'text-sky-300 bg-sky-500/15 border-sky-400/30', path: '/admin/polls/scheduled' },
    { name: 'Draft Polls', shortName: 'Draft', count: data.draft_polls, color: '#c084fc', start: '#c084fc', end: '#7c3aed', gradId: 'dash-grad-draft', badge: 'text-purple-300 bg-purple-500/15 border-purple-400/30', path: '/admin/polls/draft' },
    { name: 'Closed Polls', shortName: 'Closed', count: data.closed_polls, color: '#fbbf24', start: '#fbbf24', end: '#d97706', gradId: 'dash-grad-closed', badge: 'text-amber-300 bg-amber-500/15 border-amber-400/30', path: '/admin/polls/closed' },
  ];

  const CustomDashboardTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      const item = payload[0].payload;
      const total = data.total_polls || 1;
      const pct = Math.round((item.count / total) * 100);
      return (
        <div className="bg-[#08112b]/95 backdrop-blur-xl border border-blue-400/30 shadow-[0_14px_34px_rgba(2,6,23,0.85)] rounded-xl p-3 min-w-[165px] text-xs pointer-events-none z-50">
          <div className="flex items-center gap-2 mb-1.5 pb-1.5 border-b border-blue-400/15">
            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
            <span className="font-bold text-white text-xs">{item.name}</span>
          </div>
          <div className="flex items-center justify-between text-slate-300 py-0.5">
            <span className="text-slate-400">Total Count:</span>
            <span className="font-mono font-bold text-white">{item.count}</span>
          </div>
          <div className="flex items-center justify-between text-slate-300 py-0.5">
            <span className="text-slate-400">Share Ratio:</span>
            <span className="font-mono font-bold text-sky-400 text-sm">{pct}%</span>
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="space-y-6">
      {/* Cosmic Welcome & Command Hero Banner (matching EmployeeDashboard) */}
      <div className="relative overflow-hidden rounded-2xl border border-blue-400/25 bg-gradient-to-r from-[#091538] via-[#0e1b48] to-[#1a1246] p-6 sm:p-7 shadow-[0_20px_50px_rgba(2,6,23,0.7)]">
        {/* Right-side Atmospheric Visual Blend */}
        <div className="pointer-events-none absolute inset-y-0 right-0 w-full sm:w-3/5 lg:w-1/2 overflow-hidden">
          <img
            src={THEATRE_HERO_IMAGE}
            alt=""
            aria-hidden="true"
            className="w-full h-full object-cover object-center opacity-35 sm:opacity-45 scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#091538] via-[#0d1943]/88 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#091538]/85 via-transparent to-[#091538]/40" />
        </div>

        {/* Subtle Purple/Blue Glow */}
        <div className="pointer-events-none absolute -top-24 right-24 w-64 h-64 rounded-full bg-purple-500/20 blur-3xl" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-950/60 border border-blue-400/20 backdrop-blur-md">
              <ShieldCheck className="w-3.5 h-3.5 text-sky-400" />
              <span className="text-[11px] font-bold text-sky-300 uppercase tracking-wider">
                Admin Control Center
              </span>
              <span className="text-slate-500">•</span>
              <span className="text-[11px] font-medium text-slate-300 truncate max-w-[180px]">
                {adminName}
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-white">
              System{' '}
              <span className="bg-gradient-to-r from-sky-400 via-blue-400 to-purple-400 bg-clip-text text-transparent">
                Dashboard
              </span>
            </h1>

            <p className="text-xs sm:text-sm text-slate-200/85 leading-relaxed max-w-xl">
              Real-time participation metrics, employee access controls, and live voting operations across your organization.
            </p>

            {/* Quick Action Pills inside Hero */}
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => navigate('/admin/polls/create')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold bg-gradient-to-r from-blue-600 via-blue-500 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white shadow-[0_6px_22px_rgba(37,99,235,0.5)] ring-1 ring-white/25 transition-all cursor-pointer active:scale-[0.98]"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>Create Poll</span>
              </button>

              <button
                type="button"
                onClick={() => navigate('/admin/employees')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold bg-slate-950/60 hover:bg-slate-900/85 text-slate-200 border border-blue-400/25 hover:border-blue-400/50 transition-all cursor-pointer"
              >
                <Users className="w-3.5 h-3.5 text-sky-400" />
                <span>Manage Employees</span>
              </button>

              <a
                href={analyticsApi.getReportExportUrl()}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold bg-slate-950/60 hover:bg-slate-900/85 text-slate-200 border border-blue-400/25 hover:border-emerald-400/50 transition-all"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                <span>Export Report</span>
              </a>
            </div>
          </div>

          {/* Right Highlight Counter Cards */}
          <div className="flex items-center gap-3 self-start lg:self-center flex-wrap">
            <button
              type="button"
              onClick={() => navigate('/admin/polls/active')}
              className="min-w-[138px] px-5 py-4 rounded-2xl bg-slate-950/75 border border-blue-400/25 hover:border-blue-400/50 backdrop-blur-xl text-center shadow-[0_12px_30px_rgba(2,6,23,0.65)] transition-all cursor-pointer group"
            >
              <div className="inline-flex items-center justify-center gap-1.5 text-[11px] font-semibold text-sky-300 mb-1">
                <Vote className="w-3.5 h-3.5" />
                <span>Live Polls</span>
              </div>
              <p className="text-3xl font-black text-white leading-none group-hover:text-sky-300 transition-colors">
                {data.active_polls}
              </p>
              <p className="text-[10px] text-slate-400 mt-1.5">{data.total_polls} total created</p>
            </button>

            <button
              type="button"
              onClick={() => navigate('/admin/analytics')}
              className="min-w-[138px] px-5 py-4 rounded-2xl bg-slate-950/75 border border-purple-400/25 hover:border-purple-400/50 backdrop-blur-xl text-center shadow-[0_12px_30px_rgba(2,6,23,0.65)] transition-all cursor-pointer group"
            >
              <div className="inline-flex items-center justify-center gap-1.5 text-[11px] font-semibold text-purple-300 mb-1">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Turnout</span>
              </div>
              <p className="text-3xl font-black text-white leading-none group-hover:text-purple-300 transition-colors">
                {data.overall_participation}%
              </p>
              <p className="text-[10px] text-slate-400 mt-1.5">{data.total_votes} ballots cast</p>
            </button>
          </div>
        </div>
      </div>

      {/* Structured Stats Metrics: Employee Metrics + Ordered Polls */}
      <div className="space-y-3.5">
        {/* Row 1: Employee Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          {employeeStats.map((s, idx) => {
            const Icon = s.icon;
            return (
              <Card
                key={idx}
                onClick={() => navigate(s.path)}
                className={`p-4 bg-[#0a132e]/85 border-blue-400/15 ${s.hoverBorder} hover:shadow-[0_14px_34px_rgba(37,99,235,0.18)] transition-all duration-300 cursor-pointer group`}
                title={`Click to view ${s.label.toLowerCase()}`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-400 group-hover:text-slate-200 transition-colors">
                    {s.label}
                  </span>
                  <div className={`w-8 h-8 rounded-lg border flex items-center justify-center transition-transform group-hover:scale-105 ${s.iconBox}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                </div>
                <div className="flex items-baseline justify-between mt-2">
                  <p className="text-2xl font-black text-white">{s.value}</p>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-400/80 group-hover:text-sky-300 transition-colors">
                    <span>View</span>
                    <ArrowRight className="w-3 h-3 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5">{s.subtitle}</p>
              </Card>
            );
          })}
        </div>

        {/* Row 2: Polls in Order: Active polls - Scheduled polls - Draft polls - Closed polls */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          {pollStats.map((s, idx) => {
            const Icon = s.icon;
            return (
              <Card
                key={idx}
                onClick={() => navigate(s.path)}
                className={`p-4 bg-[#0a132e]/85 border-blue-400/15 ${s.hoverBorder} hover:shadow-[0_14px_34px_rgba(37,99,235,0.18)] transition-all duration-300 cursor-pointer group`}
                title={`Click to open ${s.label} table`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-400 group-hover:text-slate-200 transition-colors">
                    {s.label}
                  </span>
                  <div className={`w-8 h-8 rounded-lg border flex items-center justify-center transition-transform group-hover:scale-105 ${s.iconBox}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                </div>
                <div className="flex items-baseline justify-between mt-2">
                  <p className="text-2xl font-black text-white">{s.value}</p>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-400/80 group-hover:text-sky-300 transition-colors">
                    <span>View</span>
                    <ArrowRight className="w-3 h-3 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5">{s.subtitle}</p>
              </Card>
            );
          })}
        </div>
      </div>

      {/* Polls Status Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Card 1: Active - Scheduled - Draft - Closed Polls Count Chart */}
        <Card className="p-6 relative flex flex-col justify-between bg-gradient-to-br from-[#0c1636]/95 via-[#0a122c]/95 to-[#15113a]/95 border-blue-400/20">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <span className="w-7 h-7 rounded-lg bg-blue-500/15 border border-blue-400/25 flex items-center justify-center text-sky-400">
                    <BarChart2 className="w-4 h-4" />
                  </span>
                  <span>Poll Status Overview</span>
                </h3>
                <p className="text-xs text-slate-400 mt-1">Click any category to open its poll roster</p>
              </div>
              <span className="text-[11px] px-3 py-1 rounded-full bg-blue-500/15 text-sky-300 border border-blue-400/30 font-bold">
                Live Operations
              </span>
            </div>

            <div className="h-68 w-full mt-2">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={pollStatusData} margin={{ top: 20, right: 10, left: -20, bottom: 5 }}>
                  <defs>
                    {pollStatusData.map((d) => (
                      <linearGradient key={d.gradId} id={d.gradId} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={d.start} stopOpacity={1} />
                        <stop offset="100%" stopColor={d.end} stopOpacity={0.85} />
                      </linearGradient>
                    ))}
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(96, 165, 250, 0.12)" vertical={false} />
                  <XAxis
                    dataKey="shortName"
                    stroke="#64748b"
                    fontSize={11}
                    tickLine={false}
                    axisLine={{ stroke: 'rgba(96, 165, 250, 0.2)' }}
                    tick={{ fill: '#cbd5e1' }}
                  />
                  <YAxis
                    stroke="#64748b"
                    fontSize={11}
                    tickLine={false}
                    axisLine={{ stroke: 'rgba(96, 165, 250, 0.2)' }}
                    allowDecimals={false}
                  />
                  <Tooltip
                    wrapperStyle={{ zIndex: 100, pointerEvents: 'none' }}
                    content={<CustomDashboardTooltip />}
                  />
                  <Bar
                    dataKey="count"
                    radius={[10, 10, 0, 0]}
                    maxBarSize={48}
                    onClick={(entry: any) => entry?.path && navigate(entry.path)}
                    cursor="pointer"
                  >
                    {pollStatusData.map((entry, index) => (
                      <Cell
                        key={`cell-${index}`}
                        fill={`url(#${entry.gradId})`}
                        className="transition-all duration-300 hover:opacity-90"
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-2 pt-3 border-t border-blue-400/15 text-center">
            {pollStatusData.map((item, idx) => (
              <button
                key={idx}
                onClick={() => navigate(item.path)}
                className="p-2.5 rounded-xl bg-slate-950/60 border border-blue-400/15 hover:border-blue-400/40 hover:bg-white/[0.04] transition-all cursor-pointer"
                title={`Open ${item.name}`}
              >
                <span className="text-[10px] text-slate-400 uppercase font-bold block">{item.shortName}</span>
                <span className="text-sm font-black font-mono text-white mt-0.5 block">{item.count}</span>
              </button>
            ))}
          </div>
        </Card>

        {/* Card 2: Status Proportional Donut Distribution */}
        <Card className="p-6 relative flex flex-col justify-between bg-gradient-to-br from-[#0c1636]/95 via-[#0a122c]/95 to-[#15113a]/95 border-blue-400/20">
          <div>
            <div className="flex items-center justify-between mb-2">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <span className="w-7 h-7 rounded-lg bg-purple-500/15 border border-purple-400/25 flex items-center justify-center text-purple-400">
                    <Sparkles className="w-4 h-4" />
                  </span>
                  <span>Poll Status Share</span>
                </h3>
                <p className="text-xs text-slate-400 mt-1">Distribution ratio across active life-cycles</p>
              </div>
              <span className="text-[11px] px-3 py-1 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-400/30 font-bold">
                {data.total_polls} Total Polls
              </span>
            </div>

            <div className="relative h-68 w-full flex items-center justify-center">
              {/* Center Stat Hub */}
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-0">
                <div className="w-24 h-24 rounded-full bg-[#060b1d]/95 border border-blue-400/25 shadow-[0_0_24px_rgba(37,99,235,0.2)] flex flex-col items-center justify-center text-center p-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Total Polls</span>
                  <span className="text-2xl font-black text-white font-mono leading-none my-0.5">{data.total_polls}</span>
                  <span className="text-[10px] font-semibold text-emerald-400">{data.active_polls} Active</span>
                </div>
              </div>

              <div className="relative z-10 w-full h-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <defs>
                      {pollStatusData.map((d) => (
                        <linearGradient key={`pie-${d.gradId}`} id={`pie-${d.gradId}`} x1="0" y1="0" x2="1" y2="1">
                          <stop offset="0%" stopColor={d.start} />
                          <stop offset="100%" stopColor={d.end} />
                        </linearGradient>
                      ))}
                    </defs>
                    <Tooltip
                      wrapperStyle={{ zIndex: 100, pointerEvents: 'none' }}
                      content={<CustomDashboardTooltip />}
                    />
                    <Pie
                      data={pollStatusData}
                      cx="50%"
                      cy="50%"
                      dataKey="count"
                      nameKey="name"
                      innerRadius={65}
                      outerRadius={95}
                      paddingAngle={data.total_polls > 1 ? 4 : 0}
                      cornerRadius={6}
                      animationDuration={1000}
                      onClick={(entry: any) => entry?.path && navigate(entry.path)}
                      cursor="pointer"
                    >
                      {pollStatusData.map((d, index) => (
                        <Cell
                          key={`cell-${index}`}
                          fill={`url(#pie-${d.gradId})`}
                          stroke="#070d23"
                          strokeWidth={2}
                        />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Styled Legend Cards */}
            <div className="grid grid-cols-2 gap-2 mt-2 pt-3 border-t border-blue-400/15">
              {pollStatusData.map((d, index) => {
                const total = data.total_polls || 1;
                const pct = Math.round((d.count / total) * 100);
                return (
                  <button
                    key={index}
                    onClick={() => navigate(d.path)}
                    className="px-3 py-2.5 rounded-xl bg-slate-950/60 border border-blue-400/15 hover:border-blue-400/40 hover:bg-white/[0.04] transition-all flex items-center justify-between gap-2 text-left cursor-pointer"
                    title={`Open ${d.name} table`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0 shadow-sm"
                        style={{ backgroundColor: d.color, boxShadow: `0 0 8px ${d.color}80` }}
                      />
                      <span className="text-xs text-slate-200 font-medium truncate">{d.name}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs font-mono font-bold text-white">{d.count}</span>
                      <span className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-md border ${d.badge}`}>
                        {pct}%
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
};
