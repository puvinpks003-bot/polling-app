import React, { useEffect, useState } from 'react';
import { analyticsApi } from '../../lib/api';
import { DashboardAnalytics } from '../../types';
import { Card, PollLoadingScreen } from '../../components/ui';
import {
  TrendingUp, Vote, CheckCircle2
} from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid
} from 'recharts';

export const AnalyticsPage: React.FC = () => {
  const [data, setData] = useState<DashboardAnalytics | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    analyticsApi.getDashboard()
      .then(res => setData(res))
      .catch(err => console.error(err))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <PollLoadingScreen />;
  }

  if (!data) return null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
          Organizational Polling{' '}
          <span className="bg-gradient-to-r from-sky-400 via-blue-400 to-purple-400 bg-clip-text text-transparent">
            Analytics
          </span>
        </h1>
        <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
          Deep engagement metrics, turnout patterns, and survey participation trends
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="p-5 bg-[#0a132e]/85 border-blue-400/15 hover:border-blue-400/40 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">Overall Engagement</span>
            <div className="w-8 h-8 rounded-lg bg-blue-500/15 border border-blue-400/25 flex items-center justify-center text-sky-400">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <p className="text-3xl font-black text-white mt-2">{data.overall_participation}%</p>
          <p className="text-[11px] text-slate-400 mt-1">Average voter turnout across all company departments</p>
        </Card>

        <Card className="p-5 bg-[#0a132e]/85 border-blue-400/15 hover:border-purple-400/40 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">Total Ballots Cast</span>
            <div className="w-8 h-8 rounded-lg bg-purple-500/15 border border-purple-400/25 flex items-center justify-center text-purple-400">
              <Vote className="w-4 h-4" />
            </div>
          </div>
          <p className="text-3xl font-black text-white mt-2">{data.total_votes}</p>
          <p className="text-[11px] text-slate-400 mt-1">Both regular and anonymous votes recorded</p>
        </Card>

        <Card className="p-5 bg-[#0a132e]/85 border-blue-400/15 hover:border-emerald-400/40 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">Active Polling Campaigns</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-400/25 flex items-center justify-center text-emerald-400">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <p className="text-3xl font-black text-white mt-2">{data.active_polls}</p>
          <p className="text-[11px] text-slate-400 mt-1">{data.closed_polls} completed surveys archived</p>
        </Card>
      </div>

      {/* Participation by Department */}
      <Card className="p-6 bg-gradient-to-br from-[#0c1636]/95 via-[#0a122c]/95 to-[#15113a]/95 border-blue-400/20">
        <div className="flex items-center justify-between mb-2">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-blue-500/15 border border-blue-400/25 flex items-center justify-center text-sky-400">
                <TrendingUp className="w-4 h-4" />
              </span>
              <span>Department Participation Rates</span>
            </h3>
            <p className="text-xs text-slate-400 mt-1">Total ballots submitted per registered organizational unit</p>
          </div>
          <span className="text-xs font-mono font-bold text-sky-300 bg-blue-500/15 px-3 py-1 rounded-full border border-blue-400/25">
            {data.department_analytics?.length || 0} Departments
          </span>
        </div>

        <div className="h-72 w-full mt-4">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.department_analytics} margin={{ top: 10, right: 10, left: -15, bottom: 20 }}>
              <defs>
                <linearGradient id="deptBarGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#38bdf8" stopOpacity={0.95} />
                  <stop offset="100%" stopColor="#4f46e5" stopOpacity={0.85} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(96, 165, 250, 0.12)" vertical={false} />
              <XAxis
                dataKey="name"
                stroke="#94a3b8"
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
                contentStyle={{
                  backgroundColor: 'rgba(8, 17, 43, 0.95)',
                  borderColor: 'rgba(96, 165, 250, 0.3)',
                  borderRadius: '12px',
                  boxShadow: '0 14px 34px rgba(2, 6, 23, 0.85)',
                  color: '#fff',
                  fontSize: '12px',
                }}
              />
              <Bar dataKey="vote_count" fill="url(#deptBarGrad)" name="Total Votes" radius={[10, 10, 0, 0]} barSize={36} animationDuration={1000} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  );
};
