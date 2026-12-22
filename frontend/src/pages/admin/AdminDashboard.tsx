import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { analyticsApi } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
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
  const { isDark } = useTheme();
  const [data, setData] = useState<DashboardAnalytics | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    analyticsApi.getDashboard()
      .then((res) => setData(res))
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <PollLoadingScreen fullScreen={false} subtitle="Loading workspace metrics..." />;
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
      iconBox: 'bg-[#d8f7ea] text-[#0e5a42] border-[#28a97d]/20 dark:bg-[#9ef5d8]/14 dark:text-[#9ef5d8] dark:border-[#9ef5d8]/25',
      hoverBorder: 'hover:border-[#28a97d]/45 dark:hover:border-[#9ef5d8]/45',
      path: '/admin/employees',
    },
    {
      label: 'Active Employees',
      subtitle: 'Eligible to vote',
      value: data.active_employees,
      icon: UserCheck,
      iconBox: 'bg-[#d3eaf6] text-[#17516e] border-[#2c7fa8]/20 dark:bg-sky-400/14 dark:text-sky-300 dark:border-sky-400/25',
      hoverBorder: 'hover:border-[#2c7fa8]/45 dark:hover:border-sky-400/45',
      path: '/admin/employees/active',
    },
    {
      label: 'Inactive Employees',
      subtitle: 'Suspended accounts',
      value: data.inactive_employees,
      icon: XCircle,
      iconBox: 'bg-[#fbe0d2] text-[#7c3d1e] border-[#df8f65]/25 dark:bg-[#f4be96]/14 dark:text-[#f4be96] dark:border-[#f4be96]/25',
      hoverBorder: 'hover:border-[#df8f65]/50 dark:hover:border-[#f4be96]/45',
      path: '/admin/employees/inactive',
    },
  ];

  const pollStats = [
    {
      label: 'Active Polls',
      subtitle: 'Accepting ballots now',
      value: data.active_polls,
      icon: CheckCircle2,
      iconBox: 'bg-[#d8f7ea] text-[#0e5a42] border-[#28a97d]/20 dark:bg-[#9ef5d8]/14 dark:text-[#9ef5d8] dark:border-[#9ef5d8]/25',
      hoverBorder: 'hover:border-[#28a97d]/45 dark:hover:border-[#9ef5d8]/45',
      path: '/admin/polls/active',
    },
    {
      label: 'Scheduled Polls',
      subtitle: 'Queued for launch',
      value: data.scheduled_polls ?? 0,
      icon: Clock,
      iconBox: 'bg-[#d3eaf6] text-[#17516e] border-[#2c7fa8]/20 dark:bg-sky-400/14 dark:text-sky-300 dark:border-sky-400/25',
      hoverBorder: 'hover:border-[#2c7fa8]/45 dark:hover:border-sky-400/45',
      path: '/admin/polls/scheduled',
    },
    {
      label: 'Draft Polls',
      subtitle: 'Under configuration',
      value: data.draft_polls,
      icon: FileEdit,
      iconBox: 'bg-[#fbe0d2] text-[#7c3d1e] border-[#df8f65]/25 dark:bg-[#f4be96]/14 dark:text-[#f4be96] dark:border-[#f4be96]/25',
      hoverBorder: 'hover:border-[#df8f65]/50 dark:hover:border-[#f4be96]/45',
      path: '/admin/polls/draft',
    },
    {
      label: 'Closed Polls',
      subtitle: 'Finalized & archived',
      value: data.closed_polls,
      icon: BarChart2,
      iconBox: 'bg-[#e6eeeb] text-[#334f46] border-[#0b241e]/12 dark:bg-[#1a3a30] dark:text-[#b2d3c8] dark:border-[#b8fee6]/16',
      hoverBorder: 'hover:border-[#0b241e]/30 dark:hover:border-[#b8fee6]/35',
      path: '/admin/polls/closed',
    },
  ];

  // Signature video pastel botanical chart palette
  const pollStatusData = [
    {
      name: 'Active Polls',
      shortName: 'Active',
      count: data.active_polls,
      color: '#2bb686',
      start: isDark ? '#9ef5d8' : '#57d3a7',
      end: isDark ? '#2bb686' : '#1b8f67',
      gradId: 'dash-grad-active',
      badge: 'text-[#0e5a42] bg-[#d8f7ea] border-[#28a97d]/25 dark:text-[#9ef5d8] dark:bg-[#9ef5d8]/14 dark:border-[#9ef5d8]/25',
      path: '/admin/polls/active',
    },
    {
      name: 'Scheduled Polls',
      shortName: 'Scheduled',
      count: data.scheduled_polls ?? 0,
      color: '#5fa8cf',
      start: isDark ? '#8cd4f5' : '#9ed4ee',
      end: isDark ? '#3a86b3' : '#4a98c4',
      gradId: 'dash-grad-scheduled',
      badge: 'text-[#17516e] bg-[#d3eaf6] border-[#2c7fa8]/20 dark:text-sky-300 dark:bg-sky-400/14 dark:border-sky-400/25',
      path: '/admin/polls/scheduled',
    },
    {
      name: 'Draft Polls',
      shortName: 'Draft',
      count: data.draft_polls,
      color: '#f2a982',
      start: isDark ? '#fad4bc' : '#f8cbb1',
      end: isDark ? '#d98a5f' : '#e4976d',
      gradId: 'dash-grad-draft',
      badge: 'text-[#7c3d1e] bg-[#fbe0d2] border-[#df8f65]/25 dark:text-[#f4be96] dark:bg-[#f4be96]/14 dark:border-[#f4be96]/25',
      path: '/admin/polls/draft',
    },
    {
      name: 'Closed Polls',
      shortName: 'Closed',
      count: data.closed_polls,
      color: '#2e5d50',
      start: isDark ? '#5c9382' : '#3d7061',
      end: isDark ? '#254a3f' : '#10342b',
      gradId: 'dash-grad-closed',
      badge: 'text-[#28473d] bg-[#e5ece9] border-[#0b241e]/12 dark:text-[#b2d3c8] dark:bg-[#19382f] dark:border-[#b8fee6]/16',
      path: '/admin/polls/closed',
    },
  ];

  const CustomDashboardTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      const item = payload[0].payload;
      const total = data.total_polls || 1;
      const pct = Math.round((item.count / total) * 100);
      return (
        <div className="bg-[#09231d]/95 backdrop-blur-xl border border-[#b8fee6]/20 shadow-[0_14px_34px_rgba(4,20,16,0.45)] rounded-2xl p-3 min-w-[165px] text-xs pointer-events-none z-50">
          <div className="flex items-center gap-2 mb-1.5 pb-1.5 border-b border-white/10">
            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
            <span className="font-bold text-white text-xs">{item.name}</span>
          </div>
          <div className="flex items-center justify-between text-[#a3c5b9] py-0.5">
            <span>Total Count:</span>
            <span className="font-mono font-bold text-white">{item.count}</span>
          </div>
          <div className="flex items-center justify-between text-[#a3c5b9] py-0.5">
            <span>Share Ratio:</span>
            <span className="font-mono font-bold text-[#b8fee6] text-sm">{pct}%</span>
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="space-y-6">
      {/* Signature Dark Forest Hero Banner (inspired by "Work's always better together") */}
      <div className="relative overflow-hidden rounded-[28px] forest-hero p-6 sm:p-8 text-white">
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <img
            src={THEATRE_HERO_IMAGE}
            alt=""
            aria-hidden="true"
            className="w-full h-full object-cover object-right opacity-25 mix-blend-luminosity scale-105"
            style={{
              maskImage: 'linear-gradient(to right, transparent 15%, rgba(0,0,0,0.45) 50%, black 100%)',
              WebkitMaskImage: 'linear-gradient(to right, transparent 15%, rgba(0,0,0,0.45) 50%, black 100%)',
            }}
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0d2f27] via-[#0d2f27]/55 to-transparent" />
        </div>

        <div className="pointer-events-none absolute -top-24 right-24 w-64 h-64 rounded-full bg-[#b8fee6]/12 blur-3xl" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.08] border border-[#b8fee6]/20 backdrop-blur-md">
              <ShieldCheck className="w-3.5 h-3.5 text-[#b8fee6]" />
              <span className="text-[11px] font-bold text-[#b8fee6] uppercase tracking-wider">
                Admin Control Center
              </span>
              <span className="text-white/30">•</span>
              <span className="text-[11px] font-medium text-[#d0ebe1] truncate max-w-[180px]">
                {adminName}
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-white">
              Work&apos;s always{' '}
              <span
                className="italic font-semibold text-[#b8fee6]"
                style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
              >
                better
              </span>{' '}
              together
            </h1>

            <p className="text-xs sm:text-sm text-[#bdd8cf] leading-relaxed max-w-xl">
              Real-time participation metrics, employee access controls, and live voting operations across your organization.
            </p>

            {/* Quick Action Pills — warm peach primary button echoing the video! */}
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => navigate('/admin/polls/create')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-extrabold bg-[#f4be96] hover:bg-[#f7cda9] text-[#0c261f] shadow-[0_8px_22px_-8px_rgba(244,190,150,0.6)] transition-all cursor-pointer active:scale-[0.98]"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>Create Poll</span>
              </button>

              <button
                type="button"
                onClick={() => navigate('/admin/employees')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold bg-white/[0.08] hover:bg-white/[0.14] text-[#ecf7f2] border border-[#b8fee6]/20 transition-all cursor-pointer"
              >
                <Users className="w-3.5 h-3.5 text-[#b8fee6]" />
                <span>Manage Employees</span>
              </button>

              <a
                href={analyticsApi.getReportExportUrl()}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold bg-white/[0.08] hover:bg-white/[0.14] text-[#ecf7f2] border border-[#b8fee6]/20 transition-all"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-[#b8fee6]" />
                <span>Export Report</span>
              </a>
            </div>
          </div>

          {/* Right Highlight Counter Cards */}
          <div className="flex items-center gap-3 self-start lg:self-center flex-wrap">
            <button
              type="button"
              onClick={() => navigate('/admin/polls/active')}
              className="min-w-[140px] px-5 py-4 rounded-2xl bg-white/[0.08] hover:bg-white/[0.12] border border-[#b8fee6]/20 backdrop-blur-xl text-center transition-all cursor-pointer group"
            >
              <div className="inline-flex items-center justify-center gap-1.5 text-[11px] font-semibold text-[#b8fee6] mb-1">
                <Vote className="w-3.5 h-3.5" />
                <span>Live Polls</span>
              </div>
              <p className="text-3xl font-black text-white leading-none group-hover:text-[#b8fee6] transition-colors">
                {data.active_polls}
              </p>
              <p className="text-[10px] text-[#9ec2b6] mt-1.5">{data.total_polls} total created</p>
            </button>

            <button
              type="button"
              onClick={() => navigate('/admin/analytics')}
              className="min-w-[140px] px-5 py-4 rounded-2xl bg-white/[0.08] hover:bg-white/[0.12] border border-[#f4be96]/25 backdrop-blur-xl text-center transition-all cursor-pointer group"
            >
              <div className="inline-flex items-center justify-center gap-1.5 text-[11px] font-semibold text-[#f4be96] mb-1">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Turnout</span>
              </div>
              <p className="text-3xl font-black text-white leading-none group-hover:text-[#f4be96] transition-colors">
                {data.overall_participation}%
              </p>
              <p className="text-[10px] text-[#9ec2b6] mt-1.5">{data.total_votes} ballots cast</p>
            </button>
          </div>
        </div>
      </div>

      {/* Metrics Bento Grid */}
      <div className="space-y-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          {employeeStats.map((s, idx) => {
            const Icon = s.icon;
            return (
              <Card
                key={idx}
                onClick={() => navigate(s.path)}
                className={`p-4 ${s.hoverBorder} hover:-translate-y-0.5 cursor-pointer group`}
                title={`Click to view ${s.label.toLowerCase()}`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#49625a] dark:text-[#98b8ad] group-hover:text-[#0b241e] dark:group-hover:text-white transition-colors">
                    {s.label}
                  </span>
                  <div className={`w-9 h-9 rounded-xl border flex items-center justify-center transition-transform group-hover:scale-105 ${s.iconBox}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                </div>
                <div className="flex items-baseline justify-between mt-2.5">
                  <p className="text-2xl sm:text-3xl font-black text-[#0b241e] dark:text-white">{s.value}</p>
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#197a5a] dark:text-[#9ef5d8]">
                    <span>View</span>
                    <ArrowRight className="w-3 h-3 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </div>
                <p className="text-[11px] text-[#668077] dark:text-[#7da094] mt-0.5">{s.subtitle}</p>
              </Card>
            );
          })}
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          {pollStats.map((s, idx) => {
            const Icon = s.icon;
            return (
              <Card
                key={idx}
                onClick={() => navigate(s.path)}
                className={`p-4 ${s.hoverBorder} hover:-translate-y-0.5 cursor-pointer group`}
                title={`Click to open ${s.label} table`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#49625a] dark:text-[#98b8ad] group-hover:text-[#0b241e] dark:group-hover:text-white transition-colors">
                    {s.label}
                  </span>
                  <div className={`w-9 h-9 rounded-xl border flex items-center justify-center transition-transform group-hover:scale-105 ${s.iconBox}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                </div>
                <div className="flex items-baseline justify-between mt-2.5">
                  <p className="text-2xl font-black text-[#0b241e] dark:text-white">{s.value}</p>
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#197a5a] dark:text-[#9ef5d8]">
                    <span>View</span>
                    <ArrowRight className="w-3 h-3 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </div>
                <p className="text-[11px] text-[#668077] dark:text-[#7da094] mt-0.5">{s.subtitle}</p>
              </Card>
            );
          })}
        </div>
      </div>

      {/* Charts Bento Section (soft mint, peach, sky, deep pine bars echoing video's Impact card) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-6 relative flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-extrabold text-[#0b241e] dark:text-white flex items-center gap-2">
                  <span className="w-8 h-8 rounded-xl bg-[#d8f7ea] dark:bg-[#9ef5d8]/14 border border-[#28a97d]/20 flex items-center justify-center text-[#0e5a42] dark:text-[#9ef5d8]">
                    <BarChart2 className="w-4 h-4" />
                  </span>
                  <span>Poll Status Overview</span>
                </h3>
                <p className="text-xs text-[#546d64] dark:text-[#8eb0a5] mt-1">Click any category to open its poll roster</p>
              </div>
              <span className="text-[11px] px-3 py-1 rounded-full bg-[#0d2e26] text-[#b8fee6] dark:bg-[#b8fee6]/15 font-bold">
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
                        <stop offset="100%" stopColor={d.end} stopOpacity={0.92} />
                      </linearGradient>
                    ))}
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke={isDark ? 'rgba(184, 254, 230, 0.1)' : 'rgba(11, 36, 30, 0.08)'}
                    vertical={false}
                  />
                  <XAxis
                    dataKey="shortName"
                    stroke={isDark ? '#8eb0a5' : '#546d64'}
                    fontSize={11}
                    tickLine={false}
                    axisLine={{ stroke: isDark ? 'rgba(184, 254, 230, 0.15)' : 'rgba(11, 36, 30, 0.12)' }}
                    tick={{ fill: isDark ? '#c5dfd6' : '#2d473e', fontWeight: 600 }}
                  />
                  <YAxis
                    stroke={isDark ? '#6c8e82' : '#6c837b'}
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    allowDecimals={false}
                  />
                  <Tooltip
                    wrapperStyle={{ zIndex: 100, pointerEvents: 'none' }}
                    content={<CustomDashboardTooltip />}
                    cursor={{ fill: isDark ? 'rgba(184,254,230,0.06)' : 'rgba(11,36,30,0.04)' }}
                  />
                  <Bar
                    dataKey="count"
                    radius={[14, 14, 6, 6]}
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

          <div className="grid grid-cols-4 gap-2 pt-3 border-t border-[#0b241e]/10 dark:border-[#b8fee6]/12 text-center">
            {pollStatusData.map((item, idx) => (
              <button
                key={idx}
                onClick={() => navigate(item.path)}
                className="p-2.5 rounded-xl bg-[#f1f6f3] dark:bg-[#071a15]/75 border border-[#0b241e]/[0.06] dark:border-[#b8fee6]/12 hover:border-[#28a97d]/40 transition-all cursor-pointer"
                title={`Open ${item.name}`}
              >
                <span className="text-[10px] text-[#546d64] dark:text-[#8eb0a5] uppercase font-bold block">{item.shortName}</span>
                <span className="text-sm font-black font-mono text-[#0b241e] dark:text-white mt-0.5 block">{item.count}</span>
              </button>
            ))}
          </div>
        </Card>

        <Card className="p-6 relative flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <div>
                <h3 className="text-base font-extrabold text-[#0b241e] dark:text-white flex items-center gap-2">
                  <span className="w-8 h-8 rounded-xl bg-[#fbe0d2] dark:bg-[#f4be96]/15 border border-[#df8f65]/25 flex items-center justify-center text-[#7c3d1e] dark:text-[#f4be96]">
                    <Sparkles className="w-4 h-4" />
                  </span>
                  <span>Poll Status Share</span>
                </h3>
                <p className="text-xs text-[#546d64] dark:text-[#8eb0a5] mt-1">Distribution ratio across active life-cycles</p>
              </div>
              <span className="text-[11px] px-3 py-1 rounded-full bg-[#e6f0ec] dark:bg-[#13332a] text-[#0b241e] dark:text-[#b8fee6] border border-[#0b241e]/10 dark:border-[#b8fee6]/20 font-bold">
                {data.total_polls} Total Polls
              </span>
            </div>

            <div className="relative h-68 w-full flex items-center justify-center">
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-0">
                <div className="w-24 h-24 rounded-full bg-white dark:bg-[#061813] border border-[#0b241e]/10 dark:border-[#b8fee6]/20 shadow-sm flex flex-col items-center justify-center text-center p-1">
                  <span className="text-[9px] font-bold uppercase tracking-wider text-[#5d766d] dark:text-[#8eb0a5]">Total Polls</span>
                  <span className="text-2xl font-black text-[#0b241e] dark:text-white font-mono leading-none my-0.5">{data.total_polls}</span>
                  <span className="text-[10px] font-bold text-[#1d8e68] dark:text-[#9ef5d8]">{data.active_polls} Active</span>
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
                      cornerRadius={8}
                      animationDuration={900}
                      onClick={(entry: any) => entry?.path && navigate(entry.path)}
                      cursor="pointer"
                    >
                      {pollStatusData.map((d, index) => (
                        <Cell
                          key={`cell-${index}`}
                          fill={`url(#pie-${d.gradId})`}
                          stroke={isDark ? '#0b1e19' : '#ffffff'}
                          strokeWidth={2}
                        />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 mt-2 pt-3 border-t border-[#0b241e]/10 dark:border-[#b8fee6]/12">
              {pollStatusData.map((d, index) => {
                const total = data.total_polls || 1;
                const pct = Math.round((d.count / total) * 100);
                return (
                  <button
                    key={index}
                    onClick={() => navigate(d.path)}
                    className="px-3 py-2.5 rounded-xl bg-[#f1f6f3] dark:bg-[#071a15]/75 border border-[#0b241e]/[0.06] dark:border-[#b8fee6]/12 hover:border-[#28a97d]/40 transition-all flex items-center justify-between gap-2 text-left cursor-pointer"
                    title={`Open ${d.name} table`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: d.color }}
                      />
                      <span className="text-xs text-[#233d35] dark:text-[#d5ebe3] font-semibold truncate">{d.name}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs font-mono font-bold text-[#0b241e] dark:text-white">{d.count}</span>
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
