import React, { useEffect, useState } from 'react';
import { analyticsApi } from '../../lib/api';
import { DashboardAnalytics } from '../../types';
import { Card, PollLoadingScreen } from '../../components/ui';
import { useTheme } from '../../context/ThemeContext';
import { TrendingUp, Vote, CheckCircle2 } from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';

export const AnalyticsPage: React.FC = () => {
  const { isDark } = useTheme();
  const [data, setData] = useState<DashboardAnalytics | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    analyticsApi
      .getDashboard()
      .then((res) => setData(res))
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <PollLoadingScreen />;
  }

  if (!data) return null;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-black tracking-tight text-white">Analytics</h1>
        <p className="text-xs text-zinc-400 mt-0.5">
          Deep engagement metrics, turnout patterns, and participation trends
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="p-5 hover:border-orange-500/35 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-400">Overall Engagement</span>
            <div className="w-9 h-9 rounded-xl bg-amber-500/14 border border-amber-500/25 flex items-center justify-center text-amber-400">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <p className="text-3xl font-black tabular-nums text-white mt-2">
            {data.overall_participation}%
          </p>
          <p className="text-[11px] text-zinc-400 mt-1">
            Average voter turnout across all company departments
          </p>
        </Card>

        <Card className="p-5 hover:border-orange-500/35 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-400">Total Ballots Cast</span>
            <div className="w-9 h-9 rounded-xl bg-orange-500/12 border border-orange-500/25 flex items-center justify-center text-orange-400">
              <Vote className="w-4 h-4" />
            </div>
          </div>
          <p className="text-3xl font-black tabular-nums text-white mt-2">
            {data.total_votes.toLocaleString()}
          </p>
          <p className="text-[11px] text-zinc-400 mt-1">
            Both regular and anonymous votes recorded
          </p>
        </Card>

        <Card className="p-5 hover:border-emerald-500/35 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-400">Active Campaigns</span>
            <div className="w-9 h-9 rounded-xl bg-emerald-500/12 border border-emerald-500/25 flex items-center justify-center text-emerald-400">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <p className="text-3xl font-black tabular-nums text-white mt-2">{data.active_polls}</p>
          <p className="text-[11px] text-zinc-400 mt-1">
            {data.closed_polls} completed surveys archived
          </p>
        </Card>
      </div>

      <Card className="p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div>
            <h3 className="text-[16px] font-bold text-white flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-amber-500/14 border border-amber-500/25 flex items-center justify-center text-amber-400">
                <TrendingUp className="w-4 h-4" />
              </span>
              <span>Department Participation Rates</span>
            </h3>
            <p className="text-xs text-zinc-400 mt-1">
              Total ballots submitted per registered organizational unit
            </p>
          </div>
          <span className="text-[11px] font-mono font-bold text-amber-400 bg-amber-500/12 px-3 py-1 rounded-full border border-amber-500/25">
            {data.department_analytics?.length || 0} Departments
          </span>
        </div>

        <div className="h-72 w-full mt-4">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={data.department_analytics}
              margin={{ top: 10, right: 10, left: -15, bottom: 20 }}
            >
              <defs>
                <linearGradient id="deptAmberGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={isDark ? '#2dd4bf' : '#fb923c'} stopOpacity={1} />
                  <stop offset="60%" stopColor={isDark ? '#0d9488' : '#ea580c'} stopOpacity={0.95} />
                  <stop offset="100%" stopColor={isDark ? '#115e59' : '#7c2d12'} stopOpacity={0.85} />
                </linearGradient>
              </defs>
              <CartesianGrid
                strokeDasharray="3 3"
                stroke={isDark ? 'rgba(45,212,191,0.09)' : 'rgba(15,23,42,0.07)'}
                vertical={false}
              />
              <XAxis
                dataKey="name"
                stroke={isDark ? '#5eead4' : '#6b7280'}
                fontSize={11}
                tickLine={false}
                axisLine={false}
                tick={{ fill: isDark ? '#99f6e4' : '#4b5563' }}
              />
              <YAxis
                stroke={isDark ? '#5eead4' : '#6b7280'}
                fontSize={11}
                tickLine={false}
                axisLine={false}
                allowDecimals={false}
              />
              <Tooltip
                cursor={{ fill: isDark ? 'rgba(45,212,191,0.08)' : 'rgba(234,88,12,0.05)' }}
                contentStyle={{
                  backgroundColor: isDark ? 'rgba(8, 23, 27, 0.96)' : 'rgba(255,255,255,0.96)',
                  borderColor: isDark ? 'rgba(45, 212, 191, 0.25)' : 'rgba(15, 23, 42, 0.1)',
                  borderRadius: '12px',
                  boxShadow: '0 14px 34px rgba(0, 0, 0, 0.35)',
                  color: isDark ? '#e6fffb' : '#111827',
                  fontSize: '12px',
                }}
              />
              <Bar
                dataKey="vote_count"
                fill="url(#deptAmberGrad)"
                name="Total Votes"
                radius={[8, 8, 2, 2]}
                maxBarSize={36}
                animationDuration={900}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  );
};
