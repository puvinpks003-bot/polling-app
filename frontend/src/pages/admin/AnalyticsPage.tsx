import React, { useEffect, useState } from 'react';
import { analyticsApi } from '../../lib/api';
import { useTheme } from '../../context/ThemeContext';
import { DashboardAnalytics } from '../../types';
import { Card, PollLoadingScreen } from '../../components/ui';
import { TrendingUp, Vote, CheckCircle2 } from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid
} from 'recharts';

export const AnalyticsPage: React.FC = () => {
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
    return <PollLoadingScreen fullScreen={false} subtitle="Compiling engagement analytics..." />;
  }

  if (!data) return null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-[#0b241e] dark:text-white">
          Organizational Polling{' '}
          <span
            className="italic font-semibold text-[#1c7c5c] dark:text-[#b8fee6]"
            style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
          >
            Analytics
          </span>
        </h1>
        <p className="text-xs sm:text-sm text-[#546d64] dark:text-[#8eb0a5] mt-0.5">
          Deep engagement metrics, turnout patterns, and survey participation trends
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#49625a] dark:text-[#98b8ad]">Overall Engagement</span>
            <div className="w-9 h-9 rounded-xl bg-[#d8f7ea] dark:bg-[#9ef5d8]/14 border border-[#28a97d]/20 flex items-center justify-center text-[#0e5a42] dark:text-[#9ef5d8]">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <p className="text-3xl font-black text-[#0b241e] dark:text-white mt-2">{data.overall_participation}%</p>
          <p className="text-[11px] text-[#668077] dark:text-[#7da094] mt-1">Average voter turnout across all company departments</p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#49625a] dark:text-[#98b8ad]">Total Ballots Cast</span>
            <div className="w-9 h-9 rounded-xl bg-[#fbe0d2] dark:bg-[#f4be96]/15 border border-[#df8f65]/25 flex items-center justify-center text-[#7c3d1e] dark:text-[#f4be96]">
              <Vote className="w-4 h-4" />
            </div>
          </div>
          <p className="text-3xl font-black text-[#0b241e] dark:text-white mt-2">{data.total_votes}</p>
          <p className="text-[11px] text-[#668077] dark:text-[#7da094] mt-1">Both regular and anonymous votes recorded</p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#49625a] dark:text-[#98b8ad]">Active Polling Campaigns</span>
            <div className="w-9 h-9 rounded-xl bg-[#d3eaf6] dark:bg-sky-400/14 border border-[#2c7fa8]/20 flex items-center justify-center text-[#17516e] dark:text-sky-300">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <p className="text-3xl font-black text-[#0b241e] dark:text-white mt-2">{data.active_polls}</p>
          <p className="text-[11px] text-[#668077] dark:text-[#7da094] mt-1">{data.closed_polls} completed surveys archived</p>
        </Card>
      </div>

      <Card className="p-6">
        <div className="flex items-center justify-between mb-2">
          <div>
            <h3 className="text-base font-extrabold text-[#0b241e] dark:text-white flex items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-[#d8f7ea] dark:bg-[#9ef5d8]/14 border border-[#28a97d]/20 flex items-center justify-center text-[#0e5a42] dark:text-[#9ef5d8]">
                <TrendingUp className="w-4 h-4" />
              </span>
              <span>Department Participation Rates</span>
            </h3>
            <p className="text-xs text-[#546d64] dark:text-[#8eb0a5] mt-1">
              Total ballots submitted per registered organizational unit
            </p>
          </div>
          <span className="text-xs font-mono font-bold text-[#0e5a42] dark:text-[#b8fee6] bg-[#d8f7ea] dark:bg-[#9ef5d8]/14 px-3 py-1 rounded-full border border-[#28a97d]/20">
            {data.department_analytics?.length || 0} Departments
          </span>
        </div>

        <div className="h-72 w-full mt-4">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.department_analytics} margin={{ top: 10, right: 10, left: -15, bottom: 20 }}>
              <defs>
                <linearGradient id="deptBarGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={isDark ? '#b8fee6' : '#5ed4aa'} stopOpacity={0.98} />
                  <stop offset="100%" stopColor={isDark ? '#2bb686' : '#188560'} stopOpacity={0.9} />
                </linearGradient>
              </defs>
              <CartesianGrid
                strokeDasharray="3 3"
                stroke={isDark ? 'rgba(184, 254, 230, 0.1)' : 'rgba(11, 36, 30, 0.08)'}
                vertical={false}
              />
              <XAxis
                dataKey="name"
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
                contentStyle={{
                  backgroundColor: 'rgba(9, 35, 29, 0.96)',
                  borderColor: 'rgba(184, 254, 230, 0.22)',
                  borderRadius: '14px',
                  boxShadow: '0 14px 34px rgba(4, 20, 16, 0.45)',
                  color: '#fff',
                  fontSize: '12px',
                }}
              />
              <Bar dataKey="vote_count" fill="url(#deptBarGrad)" name="Total Votes" radius={[12, 12, 4, 4]} barSize={36} animationDuration={900} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  );
};
