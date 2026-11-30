import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { analyticsApi, pollApi } from '../../lib/api';
import { DashboardAnalytics, Poll } from '../../types';
import { Card, Badge, Button, Skeleton } from '../../components/ui';
import {
  Users, UserCheck, Vote, CheckCircle2, XCircle,
  TrendingUp, BarChart2, PlusCircle, FileSpreadsheet,
  ArrowRight, ShieldAlert, Award, Clock, FileEdit, Sparkles
} from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend, CartesianGrid
} from 'recharts';

export const AdminDashboard: React.FC = () => {
  const navigate = useNavigate();
  const [data, setData] = useState<DashboardAnalytics | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    analyticsApi.getDashboard()
      .then(res => setData(res))
      .catch(err => console.error(err))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[...Array(8)].map((_, i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  if (!data) return null;

  const employeeStats = [
    { label: 'Total Employees', value: data.total_employees, icon: Users, color: 'text-blue-400', bg: 'bg-blue-500/10', path: '/admin/employees' },
    { label: 'Active Employees', value: data.active_employees, icon: UserCheck, color: 'text-emerald-400', bg: 'bg-emerald-500/10', path: '/admin/employees' },
    { label: 'Inactive Employees', value: data.inactive_employees, icon: XCircle, color: 'text-slate-400', bg: 'bg-slate-500/10', path: '/admin/employees' },
  ];

  const pollStats = [
    { label: 'Active Polls', value: data.active_polls, icon: CheckCircle2, color: 'text-emerald-400', bg: 'bg-emerald-500/10', path: '/admin/results' },
    { label: 'Scheduled Polls', value: data.scheduled_polls ?? 0, icon: Clock, color: 'text-sky-400', bg: 'bg-sky-500/10', path: '/admin/results' },
    { label: 'Draft Polls', value: data.draft_polls, icon: FileEdit, color: 'text-purple-400', bg: 'bg-purple-500/10', path: '/admin/results' },
    { label: 'Closed Polls', value: data.closed_polls, icon: BarChart2, color: 'text-amber-400', bg: 'bg-amber-500/10', path: '/admin/results' },
  ];

  const pollStatusData = [
    { name: 'Active Polls', shortName: 'Active', count: data.active_polls, color: '#10b981', start: '#34d399', end: '#059669', gradId: 'dash-grad-active', badge: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20' },
    { name: 'Scheduled Polls', shortName: 'Scheduled', count: data.scheduled_polls ?? 0, color: '#38bdf8', start: '#38bdf8', end: '#2563eb', gradId: 'dash-grad-scheduled', badge: 'text-sky-400 bg-sky-500/10 border-sky-500/20' },
    { name: 'Draft Polls', shortName: 'Draft', count: data.draft_polls, color: '#c084fc', start: '#c084fc', end: '#7c3aed', gradId: 'dash-grad-draft', badge: 'text-purple-400 bg-purple-500/10 border-purple-500/20' },
    { name: 'Closed Polls', shortName: 'Closed', count: data.closed_polls, color: '#fbbf24', start: '#fbbf24', end: '#d97706', gradId: 'dash-grad-closed', badge: 'text-amber-400 bg-amber-500/10 border-amber-500/20' },
  ];

  const CustomDashboardTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      const item = payload[0].payload;
      const total = data.total_polls || 1;
      const pct = Math.round((item.count / total) * 100);
      return (
        <div className="bg-slate-900/95 backdrop-blur-xl border border-slate-700 shadow-2xl rounded-xl p-3 min-w-[160px] text-xs pointer-events-none z-50">
          <div className="flex items-center gap-2 mb-1.5 pb-1 border-b border-slate-800">
            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
            <span className="font-bold text-white">{item.name}</span>
          </div>
          <div className="flex items-center justify-between py-0.5">
            <span className="text-slate-400">Total Count:</span>
            <span className="font-mono font-bold text-white text-sm">{item.count}</span>
          </div>
          <div className="flex items-center justify-between py-0.5">
            <span className="text-slate-400">Share:</span>
            <span className="font-mono font-bold text-sky-400 text-sm">{pct}%</span>
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="space-y-8">
      {/* Top Banner & Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-white">System Dashboard</h1>
          <p className="text-sm text-slate-400">Real-time participation metrics and voting operations</p>
        </div>
        <div className="flex items-center gap-2.5 flex-wrap">
          <Button onClick={() => navigate('/admin/polls/create')} size="md" className="gap-2">
            <PlusCircle className="w-4 h-4" />
            <span>Create Poll</span>
          </Button>
          <Button onClick={() => navigate('/admin/employees')} variant="secondary" size="md" className="gap-2">
            <Users className="w-4 h-4" />
            <span>Manage Employees</span>
          </Button>
          <a
            href={analyticsApi.getReportExportUrl()}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center justify-center px-4 py-2 rounded-lg text-sm font-medium border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200 gap-2 transition-colors"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
            <span>Export Report</span>
          </a>
        </div>
      </div>

      {/* Structured Stats Metrics: Employee Metrics + Ordered Polls */}
      <div className="space-y-3.5">
        {/* Row 1: Employee Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {employeeStats.map((s, idx) => {
            const Icon = s.icon;
            return (
              <Card
                key={idx}
                onClick={() => navigate(s.path)}
                className="flex items-center gap-4 hover:border-slate-700 transition-all cursor-pointer hover:bg-slate-900/60"
              >
                <div className={`p-3 rounded-xl ${s.bg} ${s.color}`}>
                  <Icon className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">{s.label}</p>
                  <p className="text-2xl font-bold tracking-tight text-white mt-0.5">{s.value}</p>
                </div>
              </Card>
            );
          })}
        </div>

        {/* Row 2: Polls in Order: Active polls - Scheduled polls - Draft polls - Closed polls */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {pollStats.map((s, idx) => {
            const Icon = s.icon;
            return (
              <Card
                key={idx}
                onClick={() => navigate(s.path)}
                className="flex items-center gap-4 hover:border-slate-700 transition-all cursor-pointer hover:bg-slate-900/60"
              >
                <div className={`p-3 rounded-xl ${s.bg} ${s.color}`}>
                  <Icon className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">{s.label}</p>
                  <p className="text-2xl font-bold tracking-tight text-white mt-0.5">{s.value}</p>
                </div>
              </Card>
            );
          })}
        </div>
      </div>

      {/* Extraordinary Polls Status Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Card 1: Active - Scheduled - Draft - Closed Polls Count Chart */}
        <Card className="p-6 relative flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <BarChart2 className="w-4 h-4 text-blue-400" />
                  <span>Poll Status Overview</span>
                </h3>
                <p className="text-xs text-slate-400">Real-time count of Active, Scheduled, Draft, and Closed surveys</p>
              </div>
              <Badge variant="blue">Live Operations</Badge>
            </div>

            <div className="h-68 w-full mt-2">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={pollStatusData} margin={{ left: -10, right: 10, top: 20, bottom: 25 }}>
                  <defs>
                    {pollStatusData.map((d) => (
                      <linearGradient key={d.gradId} id={d.gradId} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={d.start} stopOpacity={1} />
                        <stop offset="100%" stopColor={d.end} stopOpacity={0.85} />
                      </linearGradient>
                    ))}
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                  <XAxis dataKey="shortName" stroke="#94a3b8" fontSize={11} tickLine={false} tick={{ fill: '#cbd5e1' }} />
                  <YAxis stroke="#64748b" fontSize={11} tickLine={false} allowDecimals={false} />
                  <Tooltip content={<CustomDashboardTooltip />} wrapperStyle={{ zIndex: 100, pointerEvents: 'none' }} offset={15} />
                  <Bar dataKey="count" radius={[8, 8, 0, 0]} barSize={38} animationDuration={1000}>
                    {pollStatusData.map((d, index) => (
                      <Cell key={`bar-${index}`} fill={`url(#${d.gradId})`} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Quick Summary Pill Bar */}
          <div className="grid grid-cols-4 gap-2 pt-3 border-t border-slate-800/80 mt-2 text-center text-xs">
            {pollStatusData.map((d, idx) => (
              <div key={idx} className="p-2 rounded-lg bg-slate-950/60 border border-slate-800/80">
                <span className="text-[10px] text-slate-400 uppercase font-semibold block">{d.shortName}</span>
                <span className="text-sm font-mono font-bold text-white mt-0.5 block">{d.count}</span>
              </div>
            ))}
          </div>
        </Card>

        {/* Card 2: Poll Status Share Donut Chart */}
        <Card className="p-6 relative flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-purple-400" />
                  <span>Poll Status Distribution</span>
                </h3>
                <p className="text-xs text-slate-400">Proportional share across lifecycle stages</p>
              </div>
              <span className="text-[11px] font-mono text-blue-400 bg-blue-500/10 px-2.5 py-0.5 rounded-full border border-blue-500/20 font-bold">
                {data.total_polls} Total Polls
              </span>
            </div>

            <div className="relative h-68 w-full flex items-center justify-center">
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
                  <Pie
                    data={pollStatusData}
                    dataKey="count"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={68}
                    outerRadius={95}
                    paddingAngle={data.total_polls > 1 ? 4 : 0}
                    cornerRadius={6}
                    animationDuration={1000}
                  >
                    {pollStatusData.map((d, index) => (
                      <Cell
                        key={`cell-${index}`}
                        fill={`url(#pie-${d.gradId})`}
                        stroke="#090d16"
                        strokeWidth={2}
                      />
                    ))}
                  </Pie>
                  <Tooltip content={<CustomDashboardTooltip />} wrapperStyle={{ zIndex: 100, pointerEvents: 'none' }} offset={20} />
                </PieChart>
              </ResponsiveContainer>

              {/* Centerpiece Stat Hub */}
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none z-0">
                <div className="w-24 h-24 rounded-full bg-slate-950/90 border border-slate-800 shadow-2xl flex flex-col items-center justify-center backdrop-blur-md">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Total Polls</span>
                  <span className="text-2xl font-black text-white font-mono leading-none my-0.5">{data.total_polls}</span>
                  <span className="text-[10px] font-semibold text-emerald-400">{data.active_polls} Active</span>
                </div>
              </div>
            </div>

            {/* Styled Legend Cards */}
            <div className="grid grid-cols-2 gap-2 mt-2 pt-3 border-t border-slate-800/80">
              {pollStatusData.map((d, index) => {
                const total = data.total_polls || 1;
                const pct = Math.round((d.count / total) * 100);
                return (
                  <div
                    key={index}
                    className="px-3 py-2 rounded-xl bg-slate-950/60 border border-slate-800/80 hover:border-slate-700 transition-colors flex items-center justify-between gap-2"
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
                  </div>
                );
              })}
            </div>
          </div>
        </Card>
      </div>

      {/* Recent Polls Monitor */}
      <Card className="p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-base font-bold text-white">Recent Polls</h3>
            <p className="text-xs text-slate-400">Overview of recent polling activity</p>
          </div>
          <Button variant="ghost" size="sm" onClick={() => navigate('/admin/results')} className="gap-1">
            <span>View Results</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-300">
            <thead className="text-xs uppercase bg-slate-950/70 text-slate-400 border-b border-slate-800">
              <tr>
                <th className="px-4 py-3">Poll Title</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Votes</th>
                <th className="px-4 py-3">Participation</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {data.recent_polls.map((poll) => (
                <tr key={poll.id} className="hover:bg-slate-800/40 transition-colors">
                  <td className="px-4 py-3.5 font-medium text-white max-w-xs truncate">
                    {poll.title}
                  </td>
                  <td className="px-4 py-3.5 capitalize text-xs text-slate-400">
                    {poll.voting_type.replace('_', ' ')}
                  </td>
                  <td className="px-4 py-3.5">
                    <Badge variant={poll.status === 'active' ? 'emerald' : poll.status === 'closed' ? 'amber' : 'slate'}>
                      {poll.status}
                    </Badge>
                  </td>
                  <td className="px-4 py-3.5 font-mono text-xs">
                    {poll.total_votes || 0}
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex items-center gap-2">
                      <div className="w-16 bg-slate-800 rounded-full h-1.5 overflow-hidden">
                        <div
                          className="bg-blue-500 h-1.5 rounded-full"
                          style={{ width: `${poll.participation_rate || 0}%` }}
                        />
                      </div>
                      <span className="text-xs font-mono">{poll.participation_rate || 0}%</span>
                    </div>
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => navigate(`/admin/results?poll_id=${poll.id}`)}
                    >
                      Results
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
};
