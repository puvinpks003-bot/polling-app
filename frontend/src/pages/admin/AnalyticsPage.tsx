import React, { useEffect, useState } from 'react';
import { analyticsApi, pollApi } from '../../lib/api';
import { DashboardAnalytics, Poll } from '../../types';
import { Card, Badge, PollLoadingScreen } from '../../components/ui';
import {
  TrendingUp, Users, Vote, CheckCircle2,
  PieChart as PieIcon, BarChart2, ShieldCheck
} from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, LineChart, Line, CartesianGrid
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

  const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4'];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black tracking-tight text-white">Organizational Polling Analytics</h1>
        <p className="text-sm text-slate-400">Deep engagement metrics, turnout patterns, and survey participation trends</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <Card className="p-5">
          <p className="text-xs text-slate-400 font-medium uppercase tracking-wider">Overall Engagement</p>
          <p className="text-3xl font-extrabold text-blue-400 mt-1">{data.overall_participation}%</p>
          <p className="text-xs text-slate-500 mt-1">Average voter turnout across all company departments</p>
        </Card>
        <Card className="p-5">
          <p className="text-xs text-slate-400 font-medium uppercase tracking-wider">Total Ballots Cast</p>
          <p className="text-3xl font-extrabold text-white mt-1">{data.total_votes}</p>
          <p className="text-xs text-slate-500 mt-1">Both regular and anonymous votes recorded</p>
        </Card>
        <Card className="p-5">
          <p className="text-xs text-slate-400 font-medium uppercase tracking-wider">Active Polling Campaigns</p>
          <p className="text-3xl font-extrabold text-emerald-400 mt-1">{data.active_polls}</p>
          <p className="text-xs text-slate-500 mt-1">{data.closed_polls} completed surveys archived</p>
        </Card>
      </div>

      {/* Participation by Department */}
      <Card className="p-6">
        <div className="flex items-center justify-between mb-2">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-blue-400" />
              <span>Department Participation Rates</span>
            </h3>
            <p className="text-xs text-slate-400">Total ballots submitted per registered organizational unit</p>
          </div>
          <span className="text-xs font-mono font-bold text-blue-400 bg-blue-500/10 px-2.5 py-1 rounded-lg border border-blue-500/20">
            {data.department_analytics?.length || 0} Departments
          </span>
        </div>

        <div className="h-72 w-full mt-4">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.department_analytics} margin={{ top: 10, right: 10, left: -15, bottom: 20 }}>
              <defs>
                <linearGradient id="deptBarGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#38bdf8" stopOpacity={0.95} />
                  <stop offset="100%" stopColor="#2563eb" stopOpacity={0.8} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
              <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} tickLine={false} tick={{ fill: '#cbd5e1' }} />
              <YAxis stroke="#64748b" fontSize={11} tickLine={false} allowDecimals={false} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0f172a',
                  borderColor: '#334155',
                  borderRadius: '12px',
                  boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.5)',
                  color: '#fff',
                  fontSize: '12px',
                }}
              />
              <Bar dataKey="vote_count" fill="url(#deptBarGrad)" name="Total Votes" radius={[8, 8, 0, 0]} barSize={36} animationDuration={1000} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  );
};
