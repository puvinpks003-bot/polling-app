import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { analyticsApi, pollApi } from '../../lib/api';
import { DashboardAnalytics, Poll } from '../../types';
import { Card, Badge, Button, Input, Modal, Skeleton, cn } from '../../components/ui';
import {
  Users, UserCheck, Vote, CheckCircle2, XCircle,
  TrendingUp, BarChart2, PlusCircle, FileSpreadsheet,
  ArrowRight, ShieldAlert, Award, Clock, FileEdit, Sparkles,
  Eye, Edit3, RotateCcw, Trash2, Search, AlertCircle, Plus, Trash, Lock
} from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend, CartesianGrid
} from 'recharts';
import {
  getKolkataDatetimeLocalString,
  toKolkataIsoString,
  formatIndiaDateTime
} from '../../lib/date';

export const AdminDashboard: React.FC = () => {
  const navigate = useNavigate();
  const [data, setData] = useState<DashboardAnalytics | null>(null);
  const [polls, setPolls] = useState<Poll[]>([]);
  const [loading, setLoading] = useState(true);

  // Status Filter: 'all' | 'active' | 'scheduled' | 'draft' | 'closed'
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<'all' | 'active' | 'scheduled' | 'draft' | 'closed'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Toast feedback banner
  const [toastMsg, setToastMsg] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  // 1. Edit Poll Modal State
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingPoll, setEditingPoll] = useState<Poll | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editVotingType, setEditVotingType] = useState<string>('single_choice');
  const [editOptions, setEditOptions] = useState<{ id?: number; text: string }[]>([]);
  const [editStartDatetime, setEditStartDatetime] = useState('');
  const [editEndDatetime, setEditEndDatetime] = useState('');
  const [editResultsVisibility, setEditResultsVisibility] = useState<string>('always');
  const [editLoading, setEditLoading] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // 2. Resubmit Modal State (Voter Roster for Selected Poll)
  const [isResubmitModalOpen, setIsResubmitModalOpen] = useState(false);
  const [resubmitPoll, setResubmitPoll] = useState<Poll | null>(null);
  const [resubmitVoters, setResubmitVoters] = useState<any[]>([]);
  const [votersLoading, setVotersLoading] = useState(false);
  const [voterSearch, setVoterSearch] = useState('');
  const [selectedVoterForReset, setSelectedVoterForReset] = useState<any | null>(null);
  const [isConfirmResetOpen, setIsConfirmResetOpen] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  // 3. Delete Poll Modal State
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [deletingPoll, setDeletingPoll] = useState<Poll | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const loadDashboardData = async () => {
    try {
      const [dashRes, pollsRes] = await Promise.all([
        analyticsApi.getDashboard(),
        pollApi.list(),
      ]);
      setData(dashRes);
      setPolls(pollsRes);
    } catch (err) {
      console.error('Failed to load dashboard data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboardData();
  }, []);

  // Actions: View
  const handleViewPoll = (poll: Poll) => {
    navigate(`/admin/results?poll_id=${poll.id}`);
  };

  // Actions: Edit
  const handleOpenEditModal = (poll: Poll) => {
    setEditingPoll(poll);
    setEditTitle(poll.title);
    setEditDescription(poll.description || '');
    setEditVotingType(poll.voting_type);
    setEditOptions(
      poll.options && poll.options.length > 0
        ? poll.options.map((o) => ({ id: o.id, text: o.text }))
        : [{ text: '' }, { text: '' }]
    );
    setEditStartDatetime(getKolkataDatetimeLocalString(poll.start_datetime));
    setEditEndDatetime(getKolkataDatetimeLocalString(poll.end_datetime));
    setEditResultsVisibility(poll.results_visibility || 'always');
    setEditError(null);
    setIsEditModalOpen(true);
  };

  const handleOptionChange = (idx: number, val: string) => {
    setEditOptions((prev) => {
      const next = [...prev];
      next[idx] = { ...next[idx], text: val };
      return next;
    });
  };

  const handleAddOption = () => {
    setEditOptions((prev) => [...prev, { text: '' }]);
  };

  const handleRemoveOption = (idx: number) => {
    setEditOptions((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPoll) return;
    setEditLoading(true);
    setEditError(null);

    try {
      const payload: any = {
        title: editTitle.trim(),
        description: editDescription.trim(),
        voting_type: editVotingType,
        start_datetime: toKolkataIsoString(editStartDatetime),
        end_datetime: toKolkataIsoString(editEndDatetime),
        results_visibility: editResultsVisibility,
      };

      const hasVotes = (editingPoll.total_votes || 0) > 0;
      if (!hasVotes) {
        const validOpts = editOptions.filter((o) => o.text.trim() !== '');
        if (editVotingType !== 'rating' && editVotingType !== 'yes_no' && validOpts.length < 2) {
          setEditError('At least two options are required for this poll.');
          setEditLoading(false);
          return;
        }
        payload.options = validOpts.map((o, idx) => ({ text: o.text.trim(), order: idx + 1 }));
      }

      await pollApi.update(editingPoll.id, payload);
      setToastMsg({ message: `Poll "${editTitle.trim()}" updated successfully!`, type: 'success' });
      setIsEditModalOpen(false);
      setEditingPoll(null);
      loadDashboardData();
    } catch (err: any) {
      setEditError(err.response?.data?.error || err.message || 'Failed to update poll.');
    } finally {
      setEditLoading(false);
    }
  };

  // Actions: Resubmit
  const handleOpenResubmitModal = async (poll: Poll) => {
    setResubmitPoll(poll);
    setVoterSearch('');
    setResetError(null);
    setIsResubmitModalOpen(true);
    setVotersLoading(true);
    try {
      const results = await pollApi.getResults(poll.id);
      setResubmitVoters(results.voters || []);
    } catch (err: any) {
      console.error('Failed to load poll voters:', err);
      setResubmitVoters([]);
    } finally {
      setVotersLoading(false);
    }
  };

  const handlePromptReset = (voter: any) => {
    setSelectedVoterForReset(voter);
    setResetError(null);
    setIsConfirmResetOpen(true);
  };

  const handleExecuteReset = async () => {
    if (!resubmitPoll || !selectedVoterForReset) return;
    setResetLoading(true);
    setResetError(null);
    try {
      const res = await pollApi.resetVote(resubmitPoll.id, selectedVoterForReset.employee_pk);
      setToastMsg({
        message: res.message || `Vote for ${selectedVoterForReset.employee_name} reset successfully!`,
        type: 'success',
      });
      setIsConfirmResetOpen(false);
      setSelectedVoterForReset(null);
      // Reload voters
      const results = await pollApi.getResults(resubmitPoll.id);
      setResubmitVoters(results.voters || []);
      // Refresh dashboard
      loadDashboardData();
    } catch (err: any) {
      setResetError(err.response?.data?.error || 'Failed to reset vote.');
    } finally {
      setResetLoading(false);
    }
  };

  // Actions: Delete
  const handleOpenDeleteModal = (poll: Poll) => {
    setDeletingPoll(poll);
    setDeleteError(null);
    setIsDeleteModalOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!deletingPoll) return;
    setDeleteLoading(true);
    setDeleteError(null);
    try {
      await pollApi.delete(deletingPoll.id);
      setToastMsg({ message: `Poll "${deletingPoll.title}" deleted successfully!`, type: 'success' });
      setIsDeleteModalOpen(false);
      setDeletingPoll(null);
      loadDashboardData();
    } catch (err: any) {
      setDeleteError(err.response?.data?.error || 'Failed to delete poll.');
    } finally {
      setDeleteLoading(false);
    }
  };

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
    { label: 'Active Polls', value: data.active_polls, icon: CheckCircle2, color: 'text-emerald-400', bg: 'bg-emerald-500/10', filter: 'active' as const },
    { label: 'Scheduled Polls', value: data.scheduled_polls ?? 0, icon: Clock, color: 'text-sky-400', bg: 'bg-sky-500/10', filter: 'scheduled' as const },
    { label: 'Draft Polls', value: data.draft_polls, icon: FileEdit, color: 'text-purple-400', bg: 'bg-purple-500/10', filter: 'draft' as const },
    { label: 'Closed Polls', value: data.closed_polls, icon: BarChart2, color: 'text-amber-400', bg: 'bg-amber-500/10', filter: 'closed' as const },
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

  // Filtered Polls for the interactive table
  const filteredPolls = polls.filter((p) => {
    const matchesStatus = selectedStatusFilter === 'all' || p.status === selectedStatusFilter;
    const matchesSearch = !searchQuery || p.title.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesStatus && matchesSearch;
  });

  // Filtered Voters inside Resubmit Modal
  const filteredResubmitVoters = resubmitVoters.filter((v) => {
    const q = voterSearch.toLowerCase();
    return (
      (v.employee_name || '').toLowerCase().includes(q) ||
      (v.employee_id || '').toLowerCase().includes(q) ||
      (v.selections || []).some((s: string) => s.toLowerCase().includes(q))
    );
  });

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

      {/* Toast Alert Banner */}
      {toastMsg && (
        <div
          className={cn(
            "p-3.5 rounded-xl border flex items-center justify-between text-xs font-medium animate-in fade-in slide-in-from-top-2",
            toastMsg.type === 'success'
              ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
              : "bg-rose-500/10 border-rose-500/30 text-rose-300"
          )}
        >
          <div className="flex items-center gap-2.5">
            {toastMsg.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <span>{toastMsg.message}</span>
          </div>
          <button
            onClick={() => setToastMsg(null)}
            className="text-slate-400 hover:text-white text-xs px-2 py-0.5 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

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
            const isSelected = selectedStatusFilter === s.filter;
            return (
              <Card
                key={idx}
                onClick={() => {
                  setSelectedStatusFilter(s.filter);
                  document.getElementById('polls-section')?.scrollIntoView({ behavior: 'smooth' });
                }}
                className={cn(
                  "flex items-center gap-4 transition-all cursor-pointer",
                  isSelected
                    ? "border-blue-500/60 bg-blue-500/10 shadow-lg shadow-blue-500/10 ring-1 ring-blue-500/30"
                    : "hover:border-slate-700 hover:bg-slate-900/60"
                )}
                title={`Click to filter and view ${s.label}`}
              >
                <div className={`p-3 rounded-xl ${s.bg} ${s.color}`}>
                  <Icon className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">{s.label}</p>
                  <div className="flex items-baseline gap-1.5 mt-0.5">
                    <p className="text-2xl font-bold tracking-tight text-white">{s.value}</p>
                    <span className="text-[11px] text-slate-500 font-medium">contained</span>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      </div>

      {/* Polls Status Charts Section */}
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
                <BarChart data={pollStatusData} margin={{ top: 20, right: 10, left: -20, bottom: 5 }}>
                  <defs>
                    {pollStatusData.map((d) => (
                      <linearGradient key={d.gradId} id={d.gradId} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={d.start} stopOpacity={1} />
                        <stop offset="100%" stopColor={d.end} stopOpacity={0.85} />
                      </linearGradient>
                    ))}
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                  <XAxis
                    dataKey="shortName"
                    stroke="#64748b"
                    fontSize={11}
                    tickLine={false}
                    axisLine={{ stroke: '#334155' }}
                  />
                  <YAxis
                    stroke="#64748b"
                    fontSize={11}
                    tickLine={false}
                    axisLine={{ stroke: '#334155' }}
                    allowDecimals={false}
                  />
                  <Tooltip content={<CustomDashboardTooltip />} />
                  <Bar dataKey="count" radius={[8, 8, 0, 0]} maxBarSize={48}>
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

          <div className="grid grid-cols-4 gap-2 pt-3 border-t border-slate-800 text-center">
            {pollStatusData.map((item, idx) => (
              <div key={idx} className="p-2 rounded-lg bg-slate-950/60 border border-slate-800">
                <span className="text-[10px] text-slate-400 uppercase font-bold block">{item.shortName}</span>
                <span className="text-sm font-bold font-mono text-white mt-0.5 block">{item.count}</span>
              </div>
            ))}
          </div>
        </Card>

        {/* Card 2: Status Proportional Donut Distribution */}
        <Card className="p-6 relative flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-purple-400" />
                  <span>Poll Status Share</span>
                </h3>
                <p className="text-xs text-slate-400">Distribution ratio across active life-cycles</p>
              </div>
              <span className="text-xs px-2.5 py-1 rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20 font-bold">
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
                  <Tooltip content={<CustomDashboardTooltip />} />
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
                </PieChart>
              </ResponsiveContainer>

              {/* Center Stat Hub */}
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <div className="w-24 h-24 rounded-full bg-slate-950/90 border border-slate-800/90 shadow-inner flex flex-col items-center justify-center text-center p-1">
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

      {/* Interactive Company Polls Section with View, Edit, Resubmit, Delete */}
      <div id="polls-section" className="space-y-4">
        <Card className="p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
            <div>
              <div className="flex items-center gap-2.5">
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <span>Company Polls</span>
                  {selectedStatusFilter !== 'all' && (
                    <span className="text-xs px-2.5 py-0.5 rounded-full bg-blue-500/15 border border-blue-500/30 text-blue-300 font-medium capitalize">
                      {selectedStatusFilter} Polls ({filteredPolls.length} contained)
                    </span>
                  )}
                </h3>
              </div>
              <p className="text-xs text-slate-400 mt-1">
                {selectedStatusFilter === 'active'
                  ? 'Currently open active company polls accepting employee ballots'
                  : 'Manage company polls, view live voting results, edit details, resubmit ballots, or delete polls'}
              </p>
            </div>

            {/* Filter Tabs & Search */}
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center bg-slate-950/80 p-1 rounded-lg border border-slate-800 text-xs">
                {(['all', 'active', 'scheduled', 'draft', 'closed'] as const).map((st) => {
                  const count = st === 'all' ? polls.length : polls.filter((p) => p.status === st).length;
                  return (
                    <button
                      key={st}
                      onClick={() => setSelectedStatusFilter(st)}
                      className={cn(
                        "px-2.5 py-1 rounded-md font-medium capitalize transition-colors cursor-pointer",
                        selectedStatusFilter === st
                          ? "bg-blue-600 text-white shadow-sm"
                          : "text-slate-400 hover:text-slate-200"
                      )}
                    >
                      {st === 'all' ? `All (${count})` : `${st} (${count})`}
                    </button>
                  );
                })}
              </div>

              {/* Search bar */}
              <div className="relative w-48 sm:w-56">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Search polls..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-8 pr-3 py-1 bg-slate-950/80 border border-slate-800 rounded-lg text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>
          </div>

          {filteredPolls.length === 0 ? (
            <div className="p-12 text-center text-xs text-slate-500 bg-slate-950/40 rounded-xl border border-slate-800/50">
              <Vote className="w-8 h-8 text-slate-600 mx-auto mb-2 opacity-50" />
              <p className="font-medium text-slate-400">
                No {selectedStatusFilter !== 'all' ? selectedStatusFilter : ''} polls found.
              </p>
              <p className="text-[11px] text-slate-600 mt-1">
                Create a new poll or adjust your status filter above.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-800/80 bg-slate-950/40">
              <table className="w-full text-left text-xs text-slate-300">
                <thead className="uppercase bg-slate-950 text-slate-400 border-b border-slate-800 text-[11px] font-semibold tracking-wider">
                  <tr>
                    <th className="px-4 py-3.5">Poll Title</th>
                    <th className="px-4 py-3.5">Type</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-4 py-3.5">Votes</th>
                    <th className="px-4 py-3.5">Participation</th>
                    <th className="px-4 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 bg-slate-900/40">
                  {filteredPolls.map((poll) => (
                    <tr key={poll.id} className="hover:bg-slate-800/40 transition-colors group">
                      {/* Poll Title */}
                      <td className="px-4 py-3.5">
                        <div className="font-semibold text-white group-hover:text-blue-300 transition-colors max-w-xs truncate">
                          {poll.title}
                        </div>
                        {poll.description && (
                          <div className="text-[11px] text-slate-500 truncate max-w-xs mt-0.5">
                            {poll.description}
                          </div>
                        )}
                      </td>

                      {/* Type */}
                      <td className="px-4 py-3.5 capitalize text-xs text-slate-400 whitespace-nowrap">
                        {poll.voting_type.replace('_', ' ')}
                      </td>

                      {/* Status */}
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <Badge
                          variant={
                            poll.status === 'active'
                              ? 'emerald'
                              : poll.status === 'scheduled'
                              ? 'blue'
                              : poll.status === 'closed'
                              ? 'amber'
                              : 'slate'
                          }
                        >
                          {poll.status === 'active' && (
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block mr-1.5 animate-pulse" />
                          )}
                          <span className="capitalize">{poll.status}</span>
                        </Badge>
                      </td>

                      {/* Votes */}
                      <td className="px-4 py-3.5 font-mono text-xs font-semibold text-slate-200">
                        {poll.total_votes || 0}
                      </td>

                      {/* Participation */}
                      <td className="px-4 py-3.5 whitespace-nowrap">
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

                      {/* 4 Dedicated Actions: View, Edit, Resubmit, Delete */}
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* 1. View: Only access to view voting results */}
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleViewPoll(poll)}
                            className="text-sky-400 border-sky-500/30 hover:bg-sky-500/15 hover:border-sky-500/50 hover:text-sky-300 gap-1 text-xs py-1 px-2.5 shadow-sm active:scale-95"
                            title="View live voting results and analytics"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>View</span>
                          </Button>

                          {/* 2. Edit: Access to edit input method & poll details */}
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleOpenEditModal(poll)}
                            className="text-indigo-400 border-indigo-500/30 hover:bg-indigo-500/15 hover:border-indigo-500/50 hover:text-indigo-300 gap-1 text-xs py-1 px-2.5 shadow-sm active:scale-95"
                            title="Edit poll title, input method, and options"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </Button>

                          {/* 3. Resubmit: Resubmit for particular user */}
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleOpenResubmitModal(poll)}
                            className="text-amber-400 border-amber-500/30 hover:bg-amber-500/15 hover:border-amber-500/50 hover:text-amber-300 gap-1 text-xs py-1 px-2.5 shadow-sm active:scale-95"
                            title="Re-submit vote for a particular user (Employee Voter Records)"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Resubmit</span>
                          </Button>

                          {/* 4. Delete: Delete with confirmation */}
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleOpenDeleteModal(poll)}
                            className="text-rose-400 border-rose-500/30 hover:bg-rose-500/15 hover:border-rose-500/50 hover:text-rose-300 gap-1 text-xs py-1 px-2.5 shadow-sm active:scale-95"
                            title="Delete this poll with confirmation"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      {/* ========================================================================= */}
      {/* MODAL 1: EDIT POLL (Input Method & Details) */}
      {/* ========================================================================= */}
      <Modal
        isOpen={isEditModalOpen}
        onClose={() => {
          setIsEditModalOpen(false);
          setEditingPoll(null);
        }}
        title={editingPoll ? `Edit Poll: ${editingPoll.title}` : 'Edit Poll'}
        description="Update poll input method, options, and operational parameters"
        maxWidth="xl"
      >
        {editingPoll && (
          <form onSubmit={handleSaveEdit} className="space-y-4 text-xs text-slate-300">
            {editError && (
              <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-lg text-rose-400 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{editError}</span>
              </div>
            )}

            {/* Poll Title */}
            <div className="space-y-1">
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
                Poll Title *
              </label>
              <input
                type="text"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="w-full px-3.5 py-2 bg-slate-950/70 border border-slate-800 rounded-lg text-sm text-slate-100 focus:outline-none focus:border-blue-500"
                required
              />
            </div>

            {/* Description */}
            <div className="space-y-1">
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
                Description & Context
              </label>
              <textarea
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                rows={2}
                className="w-full px-3.5 py-2 bg-slate-950/70 border border-slate-800 rounded-lg text-xs text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>

            {/* Input Method (Voting Type) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Input Method / Voting Type
                </label>
                <select
                  value={editVotingType}
                  onChange={(e) => setEditVotingType(e.target.value)}
                  disabled={(editingPoll.total_votes || 0) > 0}
                  className="w-full px-3.5 py-2 bg-slate-950/70 border border-slate-800 rounded-lg text-xs text-slate-100 focus:outline-none focus:border-blue-500 disabled:opacity-50"
                >
                  <option value="single_choice">Single Choice Ballot</option>
                  <option value="multiple_choice">Multiple Choice Ballot</option>
                  <option value="yes_no">Yes / No Direct Vote</option>
                  <option value="rating">1 - 10 Scale Rating</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Results Visibility
                </label>
                <select
                  value={editResultsVisibility}
                  onChange={(e) => setEditResultsVisibility(e.target.value)}
                  className="w-full px-3.5 py-2 bg-slate-950/70 border border-slate-800 rounded-lg text-xs text-slate-100 focus:outline-none focus:border-blue-500"
                >
                  <option value="always">Always Visible</option>
                  <option value="after_voting">After Voting</option>
                  <option value="after_closing">After Poll Closes</option>
                  <option value="admin_only">Admin Only (Confidential)</option>
                </select>
              </div>
            </div>

            {/* Start and End Times */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Start Date & Time (IST)
                </label>
                <input
                  type="datetime-local"
                  value={editStartDatetime}
                  onChange={(e) => setEditStartDatetime(e.target.value)}
                  className="w-full px-3.5 py-2 bg-slate-950/70 border border-slate-800 rounded-lg text-xs text-slate-100 focus:outline-none focus:border-blue-500"
                  required
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
                  End Date & Time (IST)
                </label>
                <input
                  type="datetime-local"
                  value={editEndDatetime}
                  onChange={(e) => setEditEndDatetime(e.target.value)}
                  className="w-full px-3.5 py-2 bg-slate-950/70 border border-slate-800 rounded-lg text-xs text-slate-100 focus:outline-none focus:border-blue-500"
                  required
                />
              </div>
            </div>

            {/* Ballot Options (Editable if 0 votes, Locked if voting has begun) */}
            {editVotingType !== 'rating' && (
              <div className="space-y-2 pt-2 border-t border-slate-800">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
                    Ballot Options
                  </label>
                  {(editingPoll.total_votes || 0) === 0 && editVotingType !== 'yes_no' && (
                    <button
                      type="button"
                      onClick={handleAddOption}
                      className="text-xs text-blue-400 hover:text-blue-300 flex items-center gap-1 cursor-pointer font-medium"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Option</span>
                    </button>
                  )}
                </div>

                {(editingPoll.total_votes || 0) > 0 ? (
                  <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-lg space-y-2">
                    <p className="text-amber-300 text-xs flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        Voting has already begun ({editingPoll.total_votes} votes recorded). Ballot options cannot be
                        modified to preserve vote integrity.
                      </span>
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {editOptions.map((opt, idx) => (
                        <span
                          key={idx}
                          className="px-2.5 py-1 rounded bg-slate-900 border border-slate-800 text-slate-200 text-xs"
                        >
                          {opt.text}
                        </span>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {editOptions.map((opt, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <span className="w-5 text-center text-xs font-mono text-slate-500">{idx + 1}</span>
                        <input
                          type="text"
                          value={opt.text}
                          onChange={(e) => handleOptionChange(idx, e.target.value)}
                          placeholder={`Option ${idx + 1}`}
                          disabled={editVotingType === 'yes_no'}
                          className="flex-1 px-3 py-1.5 bg-slate-950/70 border border-slate-800 rounded-lg text-xs text-slate-100 focus:outline-none focus:border-blue-500"
                        />
                        {editOptions.length > 2 && editVotingType !== 'yes_no' && (
                          <button
                            type="button"
                            onClick={() => handleRemoveOption(idx)}
                            className="p-1.5 text-slate-500 hover:text-rose-400 cursor-pointer"
                            title="Remove option"
                          >
                            <Trash className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Footer Actions */}
            <div className="pt-4 flex items-center justify-end gap-2 border-t border-slate-800">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setIsEditModalOpen(false);
                  setEditingPoll(null);
                }}
              >
                Cancel
              </Button>
              <Button type="submit" isLoading={editLoading}>
                Save Changes
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* ========================================================================= */}
      {/* MODAL 2: RESUBMIT VOTE FOR PARTICULAR USER (Employee Voter Records) */}
      {/* ========================================================================= */}
      <Modal
        isOpen={isResubmitModalOpen}
        onClose={() => {
          setIsResubmitModalOpen(false);
          setResubmitPoll(null);
        }}
        title={resubmitPoll ? `Employee Voter Records & Re-submit - ${resubmitPoll.title}` : 'Employee Voter Records'}
        description="Select an employee to reset their vote record and permit them to re-submit"
        maxWidth="xl"
      >
        <div className="space-y-4">
          {/* Search bar inside modal */}
          <div className="relative w-full">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search voter by name, employee ID, or choice..."
              value={voterSearch}
              onChange={(e) => setVoterSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 bg-slate-950/80 border border-slate-800 rounded-lg text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
            />
          </div>

          {votersLoading ? (
            <div className="p-8 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
              <Clock className="w-4 h-4 animate-spin text-blue-400" />
              <span>Loading registered voter records...</span>
            </div>
          ) : filteredResubmitVoters.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 bg-slate-950/40 rounded-xl border border-slate-800">
              <Users className="w-6 h-6 text-slate-600 mx-auto mb-1.5 opacity-50" />
              <p>No voter records found for this poll matching your query.</p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-800/80 bg-slate-950/40 max-h-80">
              <table className="w-full text-left text-xs text-slate-300">
                <thead className="uppercase bg-slate-950 text-slate-400 border-b border-slate-800 text-[11px] font-semibold sticky top-0">
                  <tr>
                    <th className="px-4 py-2.5">Employee ID</th>
                    <th className="px-4 py-2.5">Voter Name</th>
                    <th className="px-4 py-2.5">Recorded Selection(s)</th>
                    <th className="px-4 py-2.5">Voted (IST)</th>
                    <th className="px-4 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 bg-slate-900/40">
                  {filteredResubmitVoters.map((voter) => (
                    <tr key={voter.employee_pk} className="hover:bg-slate-800/40 transition-colors">
                      <td className="px-4 py-2.5 font-mono text-xs">
                        <span className="font-semibold text-blue-400 bg-blue-500/10 border border-blue-500/20 px-2 py-0.5 rounded">
                          {voter.employee_id}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 font-medium text-white whitespace-nowrap">
                        {voter.employee_name}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex flex-wrap gap-1 max-w-xs">
                          {voter.selections.map((sel: string, sIdx: number) => (
                            <span
                              key={sIdx}
                              className="px-2 py-0.5 rounded text-[11px] bg-blue-500/15 border border-blue-500/30 text-blue-200 inline-block font-medium"
                            >
                              {sel}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-slate-400 whitespace-nowrap">
                        {formatIndiaDateTime(voter.voted_at, true)}
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handlePromptReset(voter)}
                          className="text-amber-400 border-amber-500/30 hover:bg-amber-500/15 hover:border-amber-500/50 hover:text-amber-300 gap-1 text-xs py-1 px-2.5 shadow-sm active:scale-95"
                          title="Allow this employee to re-submit"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Re-submit</span>
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="pt-2 flex justify-end border-t border-slate-800">
            <Button
              variant="outline"
              onClick={() => {
                setIsResubmitModalOpen(false);
                setResubmitPoll(null);
              }}
            >
              Close
            </Button>
          </div>
        </div>
      </Modal>

      {/* ========================================================================= */}
      {/* SUB-MODAL: CONFIRM RESET FOR PARTICULAR USER */}
      {/* ========================================================================= */}
      <Modal
        isOpen={isConfirmResetOpen}
        onClose={() => {
          setIsConfirmResetOpen(false);
          setSelectedVoterForReset(null);
        }}
        title="Allow Employee to Re-Submit Vote"
        description="Prior voting record will be permanently deleted"
        maxWidth="md"
      >
        {selectedVoterForReset && (
          <div className="space-y-4 text-xs text-slate-300">
            {resetError && (
              <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-lg text-rose-400 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{resetError}</span>
              </div>
            )}

            <p>
              Are you sure you want to allow{' '}
              <span className="font-bold text-white">{selectedVoterForReset.employee_name}</span> (
              <span className="text-blue-400 font-mono">{selectedVoterForReset.employee_id}</span>) to re-submit their
              vote for this poll?
            </p>

            <div className="p-3 bg-slate-950 rounded-lg border border-slate-800 space-y-1">
              <span className="text-slate-400 text-xs block">Current Selection to be Deleted:</span>
              <div className="flex flex-wrap gap-1 mt-1">
                {selectedVoterForReset.selections.map((s: string, idx: number) => (
                  <span key={idx} className="px-2 py-0.5 rounded bg-slate-800 text-white font-medium text-xs">
                    {s}
                  </span>
                ))}
              </div>
            </div>

            <div className="pt-3 flex justify-end gap-2 border-t border-slate-800">
              <Button
                variant="outline"
                onClick={() => {
                  setIsConfirmResetOpen(false);
                  setSelectedVoterForReset(null);
                }}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                onClick={handleExecuteReset}
                isLoading={resetLoading}
                className="gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Confirm & Allow Re-submit</span>
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* ========================================================================= */}
      {/* MODAL 3: DELETE POLL CONFIRMATION */}
      {/* ========================================================================= */}
      <Modal
        isOpen={isDeleteModalOpen}
        onClose={() => {
          setIsDeleteModalOpen(false);
          setDeletingPoll(null);
        }}
        title="Delete Poll Confirmation"
        description="Permanent removal warning"
        maxWidth="md"
      >
        {deletingPoll && (
          <div className="space-y-4 text-xs text-slate-300">
            {deleteError && (
              <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-lg text-rose-400 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{deleteError}</span>
              </div>
            )}

            <div className="p-3.5 bg-rose-500/10 border border-rose-500/20 rounded-xl flex items-start gap-3 text-rose-300">
              <ShieldAlert className="w-5 h-5 shrink-0 text-rose-400 mt-0.5" />
              <div className="space-y-1">
                <p className="font-bold text-white text-sm">
                  Delete &quot;{deletingPoll.title}&quot;?
                </p>
                <p className="text-xs text-rose-300/90 leading-relaxed">
                  This action is permanent and cannot be undone. All ballot options, registered employee votes, and
                  analytics will be irreversibly removed.
                </p>
              </div>
            </div>

            <div className="pt-3 flex justify-end gap-2 border-t border-slate-800">
              <Button
                variant="outline"
                onClick={() => {
                  setIsDeleteModalOpen(false);
                  setDeletingPoll(null);
                }}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                onClick={handleConfirmDelete}
                isLoading={deleteLoading}
                className="gap-1.5"
              >
                <Trash2 className="w-4 h-4" />
                <span>Delete Poll</span>
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
