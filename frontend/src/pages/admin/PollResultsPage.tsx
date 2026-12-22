import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { pollApi, analyticsApi } from '../../lib/api';
import { formatIndiaDateTime } from '../../lib/date';
import { Poll, PollResults } from '../../types';
import { Card, Badge, Button, Modal, Skeleton, Pagination, PollLoadingScreen } from '../../components/ui';
import { OptionThumbnail } from '../../components/poll/OptionThumbnail';
import { usePollOptionImages } from '../../hooks/usePollOptionImages';
import {
  BarChart3, Award, Users, CheckCircle2,
  FileSpreadsheet, FileText, Loader2, ArrowLeft, Lock, Star, ChevronDown,
  RotateCcw, Search, AlertCircle, Plus, Sparkles, TrendingUp, Layers,
  Clock, Filter
} from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend, CartesianGrid
} from 'recharts';

// Extraordinary Designer Color Tokens & Gradients
const GRADIENTS = [
  { id: 'grad-blue', start: '#38bdf8', end: '#2563eb', text: 'text-[#197a5a] dark:text-[#9ef5d8]', border: 'border-sky-500/30' },
  { id: 'grad-emerald', start: '#34d399', end: '#059669', text: 'text-emerald-400', border: 'border-emerald-500/30' },
  { id: 'grad-purple', start: '#c084fc', end: '#7c3aed', text: 'text-purple-400', border: 'border-purple-500/30' },
  { id: 'grad-amber', start: '#fbbf24', end: '#d97706', text: 'text-amber-400', border: 'border-amber-500/30' },
  { id: 'grad-rose', start: '#fb7185', end: '#e11d48', text: 'text-rose-400', border: 'border-rose-500/30' },
  { id: 'grad-cyan', start: '#22d3ee', end: '#0891b2', text: 'text-cyan-400', border: 'border-cyan-500/30' },
  { id: 'grad-indigo', start: '#818cf8', end: '#4f46e5', text: 'text-indigo-400', border: 'border-indigo-500/30' },
];

const CustomChartTooltip = ({ active, payload }: any) => {
  if (active && payload && payload.length) {
    const data = payload[0].payload;
    const color = payload[0].color || payload[0].fill;
    return (
      <div className="bg-[#eaf2ee] dark:bg-[#0b231d]/95 backdrop-blur-xl border border-[#0b241e]/12 dark:border-[#b8fee6]/16 shadow-[0_14px_34px_rgba(2,6,23,0.85)] rounded-xl p-3 min-w-[175px] text-xs pointer-events-none z-50">
        <div className="flex items-center gap-2 mb-2 pb-1.5 border-b border-[#0b241e]/12 dark:border-[#b8fee6]/16">
          <span className="w-2.5 h-2.5 rounded-full shrink-0 shadow-sm" style={{ backgroundColor: color || '#38bdf8' }} />
          <span className="font-bold text-[#0b241e] dark:text-white text-xs truncate max-w-[155px]">{data.text}</span>
        </div>
        <div className="flex items-center justify-between text-[#39544b] dark:text-[#aecbc1] py-0.5">
          <span className="text-[#567067] dark:text-[#8eb0a5]">Total Ballots:</span>
          <span className="font-mono font-bold text-[#0b241e] dark:text-white text-sm">{data.vote_count}</span>
        </div>
        <div className="flex items-center justify-between text-[#39544b] dark:text-[#aecbc1] py-0.5">
          <span className="text-[#567067] dark:text-[#8eb0a5]">Share Ratio:</span>
          <span className="font-mono font-bold text-[#197a5a] dark:text-[#9ef5d8] text-sm">{data.percentage}%</span>
        </div>
      </div>
    );
  }
  return null;
};

interface ClickableTickProps {
  x?: number;
  y?: number;
  payload?: { value?: string };
  axis: 'x' | 'y';
  selectedValue: string;
  onSelect: (value: string) => void;
}

const ClickableAxisTick: React.FC<ClickableTickProps> = ({
  x = 0,
  y = 0,
  payload,
  axis,
  selectedValue,
  onSelect,
}) => {
  const label = String(payload?.value || '');
  const isSelected = selectedValue === label;
  const displayLabel =
    axis === 'y' && label.length > 16 ? `${label.slice(0, 15)}…` : label;

  return (
    <g
      transform={`translate(${x},${y})`}
      onClick={() => label && onSelect(label)}
      style={{ cursor: label ? 'pointer' : 'default' }}
    >
      <title>{label ? `Filter voters by "${label}"` : ''}</title>
      <text
        x={axis === 'y' ? -6 : 0}
        y={axis === 'y' ? 4 : 12}
        textAnchor={axis === 'y' ? 'end' : 'middle'}
        fill={isSelected ? '#60a5fa' : '#cbd5e1'}
        fontSize={11}
        fontWeight={isSelected ? 700 : 500}
        textDecoration={isSelected ? 'underline' : undefined}
      >
        {displayLabel}
      </text>
    </g>
  );
};

export const PollResultsPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const pollIdParam = searchParams.get('poll_id');
  const voterRecordsRef = useRef<HTMLDivElement | null>(null);

  const [polls, setPolls] = useState<Poll[]>([]);
  const [selectedPollId, setSelectedPollId] = useState<number | null>(pollIdParam ? Number(pollIdParam) : null);
  const [results, setResults] = useState<PollResults | null>(null);
  const [initialLoading, setInitialLoading] = useState(true);
  const [resultsLoading, setResultsLoading] = useState(false);

  // Re-submit state
  const [selectedVoterForReset, setSelectedVoterForReset] = useState<any | null>(null);
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [resetSuccessMsg, setResetSuccessMsg] = useState<string | null>(null);
  const [resetErrorMsg, setResetErrorMsg] = useState<string | null>(null);
  const [voterSearch, setVoterSearch] = useState('');
  const [selectionFilter, setSelectionFilter] = useState('all');
  const [remainingSearch, setRemainingSearch] = useState('');
  const [exportingFormat, setExportingFormat] = useState<string | null>(null);
  const [chartLayout, setChartLayout] = useState<'horizontal' | 'vertical'>('vertical');
  const [hoveredSlice, setHoveredSlice] = useState<any | null>(null);

  const handleExport = async (format: 'excel' | 'pdf') => {
    if (!selectedPollId) return;
    setExportingFormat(format);
    try {
      await analyticsApi.downloadReport(selectedPollId, format);
    } catch (err: any) {
      console.error('Export failed:', err);
      alert(err.response?.data?.error || `Failed to export ${format.toUpperCase()} report.`);
    } finally {
      setExportingFormat(null);
    }
  };

  const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4', '#6366f1'];

  const fetchResults = async (pollId: number) => {
    setResultsLoading(true);
    try {
      const res = await pollApi.getResults(pollId);
      setResults(res);
    } catch (err) {
      console.error(err);
      setResults(null);
    } finally {
      setResultsLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;

    const initializePageData = async () => {
      setInitialLoading(true);
      setResetSuccessMsg(null);
      try {
        const list = await pollApi.list();
        if (cancelled) return;
        setPolls(list);

        const targetPoll = pollIdParam
          ? list.find((p) => p.id === Number(pollIdParam)) || (list.length > 0 ? list[0] : null)
          : list.length > 0
          ? list[0]
          : null;

        if (!targetPoll) {
          setSelectedPollId(null);
          setResults(null);
          return;
        }

        setSelectedPollId(targetPoll.id);
        const res = await pollApi.getResults(targetPoll.id);
        if (cancelled) return;
        setResults(res);
      } catch (err) {
        console.error(err);
        if (!cancelled) {
          setResults(null);
        }
      } finally {
        if (!cancelled) {
          setInitialLoading(false);
        }
      }
    };

    initializePageData();
    return () => {
      cancelled = true;
    };
  }, [pollIdParam]);

  const handleSelectPoll = (nextId: number | null) => {
    setSelectedPollId(nextId);
    setResetSuccessMsg(null);
    if (!nextId) {
      setResults(null);
      setResultsLoading(false);
      return;
    }
    fetchResults(nextId);
  };

  const handleOpenResetModal = (voter: any) => {
    setSelectedVoterForReset(voter);
    setResetErrorMsg(null);
    setIsResetModalOpen(true);
  };

  const handleConfirmReset = async () => {
    if (!selectedPollId || !selectedVoterForReset) return;
    setResetLoading(true);
    setResetErrorMsg(null);
    try {
      const res = await pollApi.resetVote(selectedPollId, selectedVoterForReset.employee_pk);
      setResetSuccessMsg(res.message);
      setIsResetModalOpen(false);
      setSelectedVoterForReset(null);
      fetchResults(selectedPollId);
    } catch (err: any) {
      setResetErrorMsg(err.response?.data?.error || 'Failed to reset vote.');
    } finally {
      setResetLoading(false);
    }
  };

  const totalVotes = results?.options?.reduce((sum, o) => sum + o.vote_count, 0) || 0;
  const maxVotes = results?.options ? Math.max(0, ...results.options.map((o) => o.vote_count)) : 0;
  const leaders = results
    ? results.leaders && results.leaders.length > 0
      ? results.leaders
      : maxVotes > 0
      ? results.options.filter((o) => o.vote_count === maxVotes)
      : []
    : [];
  const isTie = leaders.length > 1;
  const topLeader = leaders[0] || null;
  const leaderIds = new Set(leaders.map((l) => l.id));

  const selectedPollMeta = polls.find((p) => p.id === selectedPollId);
  const { getOptionImage, markImageFailed } = usePollOptionImages(
    results
      ? {
          title: results.title || selectedPollMeta?.title,
          description: results.description ?? selectedPollMeta?.description,
          category_name: results.category_name ?? selectedPollMeta?.category_name,
          cover_image: selectedPollMeta?.cover_image,
          voting_type: results.voting_type,
          options: results.options,
        }
      : null
  );

  const recordedSelectionOptions = (() => {
    const counts = new Map<string, number>();
    if (results?.voting_type !== 'rating') {
      (results?.options || []).forEach((o) => {
        if (o.text) counts.set(o.text, 0);
      });
    }
    (results?.voters || []).forEach((v) => {
      (v.selections || []).forEach((sel) => {
        counts.set(sel, (counts.get(sel) || 0) + 1);
      });
    });
    return Array.from(counts.entries()).map(([label, count]) => ({ label, count }));
  })();

  const effectiveSelectionFilter = recordedSelectionOptions.some((o) => o.label === selectionFilter)
    ? selectionFilter
    : 'all';

  const handleToggleSelectionFilter = (optionText: string, scrollToTable = false) => {
    if (!optionText) return;
    setSelectionFilter((prev) => (prev === optionText ? 'all' : optionText));
    setVoterPage(1);
    if (scrollToTable && selectionFilter !== optionText) {
      setTimeout(() => {
        voterRecordsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 60);
    }
  };

  const filteredVoters = (results?.voters || []).filter(v => {
    const q = voterSearch.toLowerCase();
    const matchesSearch =
      v.employee_name.toLowerCase().includes(q) ||
      v.employee_id.toLowerCase().includes(q) ||
      (v.mobile_number && v.mobile_number.toLowerCase().includes(q)) ||
      v.selections.some(s => s.toLowerCase().includes(q));
    const matchesSelection =
      effectiveSelectionFilter === 'all' ||
      v.selections.includes(effectiveSelectionFilter);
    return matchesSearch && matchesSelection;
  });

  // Pagination State (10 records per page)
  const [voterPage, setVoterPage] = useState(1);
  const VOTER_PAGE_SIZE = 10;

  useEffect(() => {
    setVoterPage(1);
  }, [voterSearch, effectiveSelectionFilter, selectedPollId]);

  const paginatedVoters = filteredVoters.slice(
    (voterPage - 1) * VOTER_PAGE_SIZE,
    voterPage * VOTER_PAGE_SIZE
  );

  // Remaining Voters filtering & pagination (10 records per page)
  const filteredRemainingVoters = (results?.remaining_voters || []).filter(rem => {
    const q = remainingSearch.toLowerCase();
    const empStatus = rem.is_active ? 'active' : 'inactive';
    return (
      rem.employee_name.toLowerCase().includes(q) ||
      rem.employee_id.toLowerCase().includes(q) ||
      (rem.mobile_number && rem.mobile_number.toLowerCase().includes(q)) ||
      empStatus.includes(q) ||
      rem.status.toLowerCase().includes(q)
    );
  });

  const [remainingPage, setRemainingPage] = useState(1);
  const REMAINING_PAGE_SIZE = 10;

  useEffect(() => {
    setRemainingPage(1);
  }, [remainingSearch, selectedPollId]);

  const paginatedRemainingVoters = filteredRemainingVoters.slice(
    (remainingPage - 1) * REMAINING_PAGE_SIZE,
    remainingPage * REMAINING_PAGE_SIZE
  );

  if (initialLoading) {
    return <PollLoadingScreen />;
  }

  return (
    <div className="space-y-6">
      {/* Top Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-[#0b241e] dark:text-white">
            Voting{' '}
            <span className="bg-gradient-to-r from-[#167355] via-[#1f8a66] to-[#2ea47a] dark:from-[#b8fee6] dark:via-[#8be8c9] dark:to-[#f4be96] bg-clip-text text-transparent">
              Results &amp; Analytics
            </span>
          </h1>
          <p className="text-xs sm:text-sm text-[#567067] dark:text-[#8eb0a5] mt-0.5">Detailed option distribution, voter choices, and participation audits</p>
        </div>
        <div className="flex items-center gap-2.5">
          {selectedPollId && (
            <>
              <button
                onClick={() => handleExport('excel')}
                disabled={exportingFormat === 'excel'}
                className="inline-flex items-center justify-center px-4 py-2 rounded-full text-xs font-bold border border-[#0b241e]/12 dark:border-[#b8fee6]/16 bg-white/85 dark:bg-[#0c241d]/85 hover:bg-[#e5eeea] dark:bg-[#14332a]/85 hover:border-emerald-400/50 disabled:opacity-60 text-[#0b241e] dark:text-[#ecf7f2] gap-2 transition-all cursor-pointer shadow-sm"
              >
                {exportingFormat === 'excel' ? (
                  <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
                ) : (
                  <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
                )}
                <span>Export Excel</span>
              </button>
              <button
                onClick={() => handleExport('pdf')}
                disabled={exportingFormat === 'pdf'}
                className="inline-flex items-center justify-center px-4 py-2 rounded-full text-xs font-bold border border-[#0b241e]/12 dark:border-[#b8fee6]/16 bg-white/85 dark:bg-[#0c241d]/85 hover:bg-[#e5eeea] dark:bg-[#14332a]/85 hover:border-rose-400/50 disabled:opacity-60 text-[#0b241e] dark:text-[#ecf7f2] gap-2 transition-all cursor-pointer shadow-sm"
              >
                {exportingFormat === 'pdf' ? (
                  <Loader2 className="w-4 h-4 animate-spin text-rose-400" />
                ) : (
                  <FileText className="w-4 h-4 text-rose-400" />
                )}
                <span>Export PDF</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Success alert */}
      {resetSuccessMsg && (
        <div className="p-3.5 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-xs text-emerald-400 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{resetSuccessMsg}</span>
          </div>
          <button
            onClick={() => setResetSuccessMsg(null)}
            className="text-[#567067] dark:text-[#8eb0a5] hover:text-[#1c3830] dark:text-[#d5ebe3] text-xs cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Empty State: No Polls In System */}
      {polls.length === 0 ? (
        <Card className="p-12 text-center border-[#0b241e]/10 dark:border-[#b8fee6]/14">
          <div className="w-16 h-16 rounded-2xl bg-[#e6f7f0] dark:bg-[#9ef5d8]/10 border border-[#28a97d]/30 dark:border-[#9ef5d8]/24 text-[#197a5a] dark:text-[#9ef5d8] flex items-center justify-center mx-auto mb-4">
            <BarChart3 className="w-8 h-8" />
          </div>
          <h2 className="text-lg font-bold text-[#0b241e] dark:text-white">No Polls Available Yet</h2>
          <p className="text-sm text-[#567067] dark:text-[#8eb0a5] mt-1 max-w-md mx-auto">
            You haven't created any polls yet. Once you launch a poll and employees submit their ballots, you will be able to explore real-time voting results, turnout metrics, and option analytics right here.
          </p>
          <div className="mt-6 flex items-center justify-center gap-3">
            <Button onClick={() => navigate('/admin/polls/create')} className="gap-2">
              <Plus className="w-4 h-4" />
              <span>Create Your First Poll</span>
            </Button>
          </div>
        </Card>
      ) : (
        <>
          {/* Poll Selector Dropdown */}
          <Card className="p-4 bg-white/90 dark:bg-[#0b1e19]/88 border-[#0b241e]/12 dark:border-[#b8fee6]/16">
            <div className="flex flex-col sm:flex-row items-center gap-3">
              <label className="text-xs font-bold uppercase tracking-wider text-[#157253] dark:text-[#9ef5d8] whitespace-nowrap">
                Select Poll to Analyze:
              </label>
              <select
                value={selectedPollId || ''}
                onChange={(e) => handleSelectPoll(e.target.value ? Number(e.target.value) : null)}
                className="w-full sm:flex-1 px-3.5 py-2.5 bg-[#eef5f2] dark:bg-[#071a15]/80 border border-[#0b241e]/12 dark:border-[#b8fee6]/16 rounded-xl text-sm text-[#0b241e] dark:text-[#ecf7f2] font-semibold focus:outline-none focus:border-[#0b241e]/12 dark:border-[#b8fee6]/16 focus:ring-2 focus:ring-blue-500/25 transition-all cursor-pointer"
              >
                <option value="">-- Choose a Poll to View Results --</option>
                {polls.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title} ({p.status.toUpperCase()})
                  </option>
                ))}
              </select>
            </div>
          </Card>

          {/* Main Results View */}
          {resultsLoading ? (
            <div className="space-y-4">
              <Skeleton className="h-28 w-full" />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Skeleton className="h-64 w-full" />
                <Skeleton className="h-64 w-full" />
              </div>
            </div>
          ) : !selectedPollId ? (
            <Card className="p-12 text-center text-[#567067] dark:text-[#8eb0a5] border-[#0b241e]/10 dark:border-[#b8fee6]/14">
              <BarChart3 className="w-12 h-12 mx-auto text-slate-600 mb-3" />
              <p className="text-base font-semibold text-[#39544b] dark:text-[#aecbc1]">Select a Poll to Analyze</p>
              <p className="text-xs text-[#6a837a] dark:text-[#6f9285] mt-1">Please select an active or closed poll from the dropdown above to view results.</p>
            </Card>
          ) : !results ? (
            <Card className="p-12 text-center text-[#567067] dark:text-[#8eb0a5]">
              <BarChart3 className="w-12 h-12 mx-auto text-slate-600 mb-3" />
              <p className="text-base font-semibold text-[#39544b] dark:text-[#aecbc1]">No results available</p>
              <p className="text-xs text-[#6a837a] dark:text-[#6f9285] mt-1">This poll may not have received any votes yet.</p>
            </Card>
          ) : (
        <div className="space-y-6">
          {/* Header Summary Banner */}
          <Card className="relative overflow-hidden p-6 rounded-2xl border-[#0b241e]/12 dark:border-[#b8fee6]/16 forest-hero text-white shadow-[0_20px_50px_rgba(2,6,23,0.7)]">
            <div className="pointer-events-none absolute -top-24 right-16 w-64 h-64 rounded-full bg-purple-500/20 blur-3xl" />
            <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <Badge variant={results.anonymous_voting ? 'purple' : 'blue'}>
                    {results.anonymous_voting ? 'ANONYMOUS BALLOT' : 'STANDARD BALLOT'}
                  </Badge>
                  <span className="text-xs text-[#39544b] dark:text-[#aecbc1] capitalize font-medium">
                    {results.voting_type.replace('_', ' ')}
                  </span>
                </div>
                <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white">{results.title}</h2>
              </div>

              {/* Stats highlights */}
              <div className="flex items-center gap-3">
                <div className="px-4 py-2.5 rounded-2xl bg-[#eef5f2] dark:bg-[#071a15]/80 border border-[#0b241e]/12 dark:border-[#b8fee6]/16 backdrop-blur-xl text-center min-w-[105px]">
                  <p className="text-[11px] text-[#157253] dark:text-[#9ef5d8] font-semibold">Turnout</p>
                  <p className="text-2xl font-black text-[#0b241e] dark:text-white mt-0.5">{results.participation_rate}%</p>
                </div>
                <div className="px-4 py-2.5 rounded-2xl bg-[#eef5f2] dark:bg-[#071a15]/80 border border-purple-400/25 backdrop-blur-xl text-center min-w-[115px]">
                  <p className="text-[11px] text-purple-300 font-semibold">Participants</p>
                  <p className="text-2xl font-black text-[#0b241e] dark:text-white mt-0.5">
                    {results.total_participants} <span className="text-xs text-[#567067] dark:text-[#8eb0a5]">/ {results.total_eligible}</span>
                  </p>
                </div>
              </div>
            </div>

            {/* Winner / Leading Spotlight Banner */}
            {topLeader && topLeader.vote_count > 0 && (
              <div className="relative z-10 mt-5 p-4 sm:p-5 bg-[#eef5f2] dark:bg-[#071a15]/80 border border-[#0b241e]/12 dark:border-[#b8fee6]/16 backdrop-blur-xl rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-[0_14px_36px_rgba(2,6,23,0.65)]">
                <div className="flex items-center gap-4">
                  <div className="relative shrink-0">
                    <div
                      className={`w-13 h-13 rounded-2xl flex items-center justify-center text-slate-950 shadow-lg ${
                        isTie
                          ? 'bg-gradient-to-br from-sky-400 via-blue-500 to-indigo-500 shadow-sky-500/25'
                          : 'bg-gradient-to-br from-amber-400 via-amber-500 to-amber-600 shadow-amber-500/25'
                      }`}
                    >
                      <Award className="w-7 h-7 stroke-[2.2]" />
                    </div>
                    <span className="absolute -top-1 -right-1 flex h-3.5 w-3.5">
                      <span
                        className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                          isTie ? 'bg-sky-400' : 'bg-amber-400'
                        }`}
                      ></span>
                      <span
                        className={`relative inline-flex rounded-full h-3.5 w-3.5 shadow-sm ${
                          isTie ? 'bg-sky-400' : 'bg-amber-400'
                        }`}
                      ></span>
                    </span>
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full border flex items-center gap-1 ${
                          isTie
                            ? 'text-[#157253] dark:text-[#9ef5d8] bg-sky-400/15 border-sky-400/30'
                            : 'text-amber-300 bg-amber-400/15 border-amber-400/30'
                        }`}
                      >
                        <Sparkles className={`w-3 h-3 ${isTie ? 'text-[#197a5a] dark:text-[#9ef5d8]' : 'text-amber-400'}`} />
                        <span>{isTie ? 'Leading Choice' : 'Winning Choice'}</span>
                      </span>
                      <span className="text-xs text-[#39544b] dark:text-[#aecbc1] font-medium">
                        {isTie
                          ? `Tied across ${leaders.length} choices with ${topLeader.percentage}% ballot share each`
                          : `Leading with ${topLeader.percentage}% ballot share`}
                      </span>
                    </div>
                    <h3 className="text-lg sm:text-xl font-black text-[#0b241e] dark:text-white mt-1.5 tracking-tight flex items-center gap-2.5 flex-wrap">
                      {results.voting_type !== 'rating' && topLeader && !isTie && (
                        <OptionThumbnail
                          src={getOptionImage(topLeader.id)}
                          alt={topLeader.text}
                          size="sm"
                          isWinner
                          onError={() => markImageFailed(topLeader.id)}
                        />
                      )}
                      <span>{leaders.map((l) => l.text).join(', ')}</span>
                    </h3>
                  </div>
                </div>

                <div className="flex items-center gap-3 self-start sm:self-auto">
                  <div className="px-4 py-2 rounded-xl bg-[#f1f6f3] dark:bg-[#061813]/80 border border-[#0b241e]/12 dark:border-[#b8fee6]/16 text-center">
                    <span className="text-[10px] uppercase font-bold tracking-wider text-[#567067] dark:text-[#8eb0a5] block">
                      {isTie ? 'Ballots (Each)' : 'Ballots'}
                    </span>
                    <span className="text-xl font-mono font-black text-emerald-400">{topLeader.vote_count}</span>
                  </div>
                  <div className="px-4 py-2 rounded-xl bg-[#f1f6f3] dark:bg-[#061813]/80 border border-[#0b241e]/12 dark:border-[#b8fee6]/16 text-center">
                    <span className="text-[10px] uppercase font-bold tracking-wider text-[#567067] dark:text-[#8eb0a5] block">
                      {isTie ? 'Share (Each)' : 'Share'}
                    </span>
                    <span className="text-xl font-mono font-black text-[#197a5a] dark:text-[#9ef5d8]">{topLeader.percentage}%</span>
                  </div>
                </div>
              </div>
            )}
          </Card>

          {/* Designer Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Options Bar Chart */}
            <Card className="p-6 relative overflow-hidden flex flex-col justify-between bg-white/90 dark:bg-[#0b1e19]/88 backdrop-blur-xl border-[#0b241e]/12 dark:border-[#b8fee6]/16">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-base font-bold text-[#0b241e] dark:text-white flex items-center gap-2">
                      <span className="w-7 h-7 rounded-lg bg-[#d8f7ea] dark:bg-[#9ef5d8]/14 border border-[#0b241e]/12 dark:border-[#b8fee6]/16 flex items-center justify-center text-[#197a5a] dark:text-[#9ef5d8]">
                        <BarChart3 className="w-4 h-4" />
                      </span>
                      <span>Option Vote Counts</span>
                    </h3>
                    <p className="text-xs text-[#567067] dark:text-[#8eb0a5] mt-1">Total votes recorded per selectable ballot option</p>
                  </div>
                  {/* Vertical / Horizontal Switcher */}
                  <div className="flex items-center bg-[#f1f6f3] dark:bg-[#061813]/80 p-1 rounded-xl border border-[#0b241e]/12 dark:border-[#b8fee6]/16 text-[11px]">
                    <button
                      onClick={() => setChartLayout('vertical')}
                      className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                        chartLayout === 'vertical'
                          ? 'bg-gradient-to-r from-[#0e3229] to-[#1a5948] dark:from-[#b8fee6] dark:to-[#6ee7b7] dark:text-[#07201a] text-white font-bold shadow-sm'
                          : 'text-[#567067] dark:text-[#8eb0a5] hover:text-white'
                      }`}
                    >
                      Vertical
                    </button>
                    <button
                      onClick={() => setChartLayout('horizontal')}
                      className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                        chartLayout === 'horizontal'
                          ? 'bg-gradient-to-r from-[#0e3229] to-[#1a5948] dark:from-[#b8fee6] dark:to-[#6ee7b7] dark:text-[#07201a] text-white font-bold shadow-sm'
                          : 'text-[#567067] dark:text-[#8eb0a5] hover:text-white'
                      }`}
                    >
                      Horizontal
                    </button>
                  </div>
                </div>

                <div className="h-68 w-full mt-2">
                  <ResponsiveContainer width="100%" height="100%">
                    {chartLayout === 'horizontal' ? (
                      <BarChart data={results.options} layout="vertical" margin={{ left: 10, right: 30, top: 10, bottom: 10 }}>
                        <defs>
                          {GRADIENTS.map((g) => (
                            <linearGradient key={g.id} id={g.id} x1="0" y1="0" x2="1" y2="0">
                              <stop offset="0%" stopColor={g.start} stopOpacity={0.95} />
                              <stop offset="100%" stopColor={g.end} stopOpacity={1} />
                            </linearGradient>
                          ))}
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(96, 165, 250, 0.12)" horizontal={false} />
                        <XAxis type="number" stroke="#64748b" fontSize={11} tickLine={false} allowDecimals={false} />
                        <YAxis
                          dataKey="text"
                          type="category"
                          stroke="#94a3b8"
                          fontSize={11}
                          width={110}
                          tickLine={false}
                          tick={(props: any) => (
                            <ClickableAxisTick
                              {...props}
                              axis="y"
                              selectedValue={effectiveSelectionFilter}
                              onSelect={(val) => handleToggleSelectionFilter(val, true)}
                            />
                          )}
                        />
                        <Tooltip content={<CustomChartTooltip />} wrapperStyle={{ zIndex: 100, pointerEvents: 'none' }} offset={15} />
                        <Bar
                          dataKey="vote_count"
                          radius={[0, 8, 8, 0]}
                          barSize={22}
                          animationDuration={1000}
                          cursor="pointer"
                          onClick={(data: any) => {
                            const label = data?.text || data?.payload?.text;
                            if (label) handleToggleSelectionFilter(label, true);
                          }}
                        >
                          {results.options.map((opt, index) => {
                            const isDimmed = effectiveSelectionFilter !== 'all' && effectiveSelectionFilter !== opt.text;
                            const isSelected = effectiveSelectionFilter === opt.text;
                            return (
                              <Cell
                                key={`bar-${index}`}
                                fill={`url(#${GRADIENTS[index % GRADIENTS.length].id})`}
                                fillOpacity={isDimmed ? 0.3 : 1}
                                stroke={isSelected ? '#ffffff' : 'none'}
                                strokeWidth={isSelected ? 2 : 0}
                                cursor="pointer"
                              />
                            );
                          })}
                        </Bar>
                      </BarChart>
                    ) : (
                      <BarChart data={results.options} layout="horizontal" margin={{ left: -10, right: 10, top: 20, bottom: 25 }}>
                        <defs>
                          {GRADIENTS.map((g) => (
                            <linearGradient key={`vert-${g.id}`} id={`vert-${g.id}`} x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor={g.start} stopOpacity={1} />
                              <stop offset="100%" stopColor={g.end} stopOpacity={0.85} />
                            </linearGradient>
                          ))}
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(96, 165, 250, 0.12)" vertical={false} />
                        <XAxis
                          dataKey="text"
                          stroke="#94a3b8"
                          fontSize={11}
                          tickLine={false}
                          tick={(props: any) => (
                            <ClickableAxisTick
                              {...props}
                              axis="x"
                              selectedValue={effectiveSelectionFilter}
                              onSelect={(val) => handleToggleSelectionFilter(val, true)}
                            />
                          )}
                        />
                        <YAxis stroke="#64748b" fontSize={11} tickLine={false} allowDecimals={false} />
                        <Tooltip content={<CustomChartTooltip />} wrapperStyle={{ zIndex: 100, pointerEvents: 'none' }} offset={15} />
                        <Bar
                          dataKey="vote_count"
                          radius={[8, 8, 0, 0]}
                          barSize={32}
                          animationDuration={1000}
                          cursor="pointer"
                          onClick={(data: any) => {
                            const label = data?.text || data?.payload?.text;
                            if (label) handleToggleSelectionFilter(label, true);
                          }}
                        >
                          {results.options.map((opt, index) => {
                            const isDimmed = effectiveSelectionFilter !== 'all' && effectiveSelectionFilter !== opt.text;
                            const isSelected = effectiveSelectionFilter === opt.text;
                            return (
                              <Cell
                                key={`vert-bar-${index}`}
                                fill={`url(#vert-${GRADIENTS[index % GRADIENTS.length].id})`}
                                fillOpacity={isDimmed ? 0.3 : 1}
                                stroke={isSelected ? '#ffffff' : 'none'}
                                strokeWidth={isSelected ? 2 : 0}
                                cursor="pointer"
                              />
                            );
                          })}
                        </Bar>
                      </BarChart>
                    )}
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Quick Summary Pill Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#567067] dark:text-[#8eb0a5] pt-3 border-t border-[#0b241e]/12 dark:border-[#b8fee6]/16 mt-2">
                <span>Total Recorded: <strong className="text-[#0b241e] dark:text-white font-mono">{totalVotes}</strong></span>
                {effectiveSelectionFilter !== 'all' ? (
                  <button
                    type="button"
                    onClick={() => setSelectionFilter('all')}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#d8f7ea] dark:bg-[#9ef5d8]/14 border border-[#28a97d]/30 dark:border-[#9ef5d8]/24 text-[#157253] dark:text-[#9ef5d8] hover:bg-blue-500/25 cursor-pointer transition-colors"
                    title="Click to clear filter"
                  >
                    <span>Filtered: <strong>{effectiveSelectionFilter}</strong></span>
                    <span className="text-xs leading-none">✕</span>
                  </button>
                ) : (
                  <span className="text-[#6a837a] dark:text-[#6f9285]">Click any bar or label to filter voters</span>
                )}
                <span>Active Choices: <strong className="text-[#197a5a] dark:text-[#9ef5d8] font-mono">{results.options.length}</strong></span>
              </div>
            </Card>

            {/* Options Donut Chart with Centerpiece Stat Hub */}
            <Card className="p-6 relative flex flex-col justify-between bg-white/90 dark:bg-[#0b1e19]/88 backdrop-blur-xl border-[#0b241e]/12 dark:border-[#b8fee6]/16">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <h3 className="text-base font-bold text-[#0b241e] dark:text-white flex items-center gap-2">
                      <span className="w-7 h-7 rounded-lg bg-purple-500/15 border border-purple-400/25 flex items-center justify-center text-purple-400">
                        <Sparkles className="w-4 h-4" />
                      </span>
                      <span>Vote Percentage Distribution</span>
                    </h3>
                    <p className="text-xs text-[#567067] dark:text-[#8eb0a5] mt-1">Relative ballot share percentage per candidate</p>
                  </div>
                  <span className="text-[11px] font-mono text-emerald-300 bg-emerald-500/15 px-3 py-1 rounded-full border border-emerald-400/30 font-bold">
                    {results.participation_rate}% Turnout
                  </span>
                </div>

                <div className="relative h-72 w-full flex items-center justify-center">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <defs>
                        {GRADIENTS.map((g) => (
                          <linearGradient key={`pie-${g.id}`} id={`pie-${g.id}`} x1="0" y1="0" x2="1" y2="1">
                            <stop offset="0%" stopColor={g.start} />
                            <stop offset="100%" stopColor={g.end} />
                          </linearGradient>
                        ))}
                      </defs>
                      <Pie
                        data={results.options}
                        dataKey="vote_count"
                        nameKey="text"
                        cx="50%"
                        cy="50%"
                        innerRadius={72}
                        outerRadius={105}
                        paddingAngle={4}
                        cornerRadius={6}
                        animationDuration={1000}
                        onMouseEnter={(entry) => setHoveredSlice(entry)}
                        onMouseLeave={() => setHoveredSlice(null)}
                        onClick={(entry: any) => {
                          const label = entry?.text || entry?.name || entry?.payload?.text;
                          if (label) handleToggleSelectionFilter(label, true);
                        }}
                      >
                        {results.options.map((opt, index) => {
                          const isHovered = hoveredSlice && (hoveredSlice.id === opt.id || hoveredSlice.text === opt.text);
                          const isSelected = effectiveSelectionFilter === opt.text;
                          const isDimmed = effectiveSelectionFilter !== 'all' && !isSelected;
                          return (
                            <Cell
                              key={`pie-cell-${index}`}
                              fill={`url(#pie-${GRADIENTS[index % GRADIENTS.length].id})`}
                              fillOpacity={isDimmed ? 0.3 : 1}
                              stroke={isHovered || isSelected ? '#ffffff' : '#070d23'}
                              strokeWidth={isHovered || isSelected ? 3 : 2}
                              className="transition-all duration-200 cursor-pointer"
                              style={{
                                filter: isHovered || isSelected ? 'drop-shadow(0 0 8px rgba(56, 189, 248, 0.6))' : 'none',
                              }}
                            />
                          );
                        })}
                      </Pie>
                      <Tooltip content={<CustomChartTooltip />} wrapperStyle={{ zIndex: 100, pointerEvents: 'none' }} offset={20} />
                    </PieChart>
                  </ResponsiveContainer>

                  {/* Centerpiece Stat Hub (Dynamic on Hover - Zero Collision) */}
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none z-0">
                    <div className="w-28 h-28 rounded-full bg-white dark:bg-[#061813] border border-[#0b241e]/12 dark:border-[#b8fee6]/16 shadow-[0_0_24px_rgba(37,99,235,0.2)] flex flex-col items-center justify-center backdrop-blur-md px-2 text-center transition-all duration-200">
                      {hoveredSlice ? (
                        <>
                          <span className="text-[10px] font-bold uppercase tracking-wider text-[#197a5a] dark:text-[#9ef5d8] truncate max-w-[85px]" title={hoveredSlice.text}>
                            {hoveredSlice.text}
                          </span>
                          <span className="text-2xl font-black text-[#0b241e] dark:text-white font-mono leading-none my-0.5">
                            {hoveredSlice.vote_count}
                          </span>
                          <span className="text-[10px] font-bold text-[#197a5a] dark:text-[#9ef5d8]">
                            {hoveredSlice.percentage}% Share
                          </span>
                        </>
                      ) : (
                        <>
                          <span className="text-[10px] font-bold uppercase tracking-wider text-[#567067] dark:text-[#8eb0a5]">
                            Total Votes
                          </span>
                          <span className="text-2xl font-black text-[#0b241e] dark:text-white font-mono leading-none my-0.5">
                            {totalVotes}
                          </span>
                          <span className="text-[10px] font-semibold text-emerald-400">
                            {results.participation_rate}% Cast
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Styled Legend Cards (Click to Filter Voters) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2 pt-3 border-t border-[#0b241e]/12 dark:border-[#b8fee6]/16">
                  {results.options.map((opt, index) => {
                    const grad = GRADIENTS[index % GRADIENTS.length];
                    const isSelected = effectiveSelectionFilter === opt.text;
                    return (
                      <button
                        type="button"
                        key={opt.id}
                        onClick={() => handleToggleSelectionFilter(opt.text, true)}
                        title={isSelected ? `Clear "${opt.text}" filter` : `Filter voters who chose "${opt.text}"`}
                        className={`px-3 py-2 rounded-xl border transition-all flex items-center justify-between gap-2 text-left cursor-pointer ${
                          isSelected
                            ? 'bg-blue-500/20 border-[#0b241e]/12 dark:border-[#b8fee6]/16 ring-1 ring-blue-400/40'
                            : 'bg-[#eef5f2] dark:bg-[#071a15]/80 border-[#0b241e]/12 dark:border-[#b8fee6]/16 hover:border-[#0b241e]/12 dark:border-[#b8fee6]/16 hover:bg-white/[0.04]'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0 shadow-sm"
                            style={{ backgroundColor: grad.start, boxShadow: `0 0 8px ${grad.start}80` }}
                          />
                          <OptionThumbnail
                            src={getOptionImage(opt.id)}
                            alt={opt.text}
                            size="xs"
                            isSelected={isSelected}
                            onError={() => markImageFailed(opt.id)}
                          />
                          <span className={`text-xs font-medium truncate ${isSelected ? 'text-[#0b241e] dark:text-white font-semibold' : 'text-[#1c3830] dark:text-[#d5ebe3]'}`} title={opt.text}>
                            {opt.text}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-xs font-mono font-bold text-[#0b241e] dark:text-white">{opt.vote_count}</span>
                          <span className={`text-[11px] font-mono font-bold px-1.5 py-0.5 rounded-md bg-white/85 dark:bg-[#0c241d]/85 border ${grad.border} ${grad.text}`}>
                            {opt.percentage}%
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </Card>
          </div>

          {/* Option Wise Breakdown with Gradient Progress Bars & Badges */}
          <Card className="p-6 bg-white/90 dark:bg-[#0b1e19]/88 backdrop-blur-xl border-[#0b241e]/12 dark:border-[#b8fee6]/16">
            <div className="flex items-center justify-between mb-5">
              <div>
                <h3 className="text-base font-bold text-[#0b241e] dark:text-white">Detailed Options Breakdown</h3>
                <p className="text-xs text-[#567067] dark:text-[#8eb0a5]">Visual share and voter count progression for each candidate option</p>
              </div>
              <div className="px-3 py-1 rounded-full bg-[#d8f7ea] dark:bg-[#9ef5d8]/14 border border-[#0b241e]/12 dark:border-[#b8fee6]/16 text-xs text-[#157253] dark:text-[#9ef5d8] font-mono font-bold">
                {results.options.length} Ballot Options
              </div>
            </div>

            <div className="space-y-3.5">
              {results.options.map((opt, idx) => {
                const grad = GRADIENTS[idx % GRADIENTS.length];
                const isLeader = maxVotes > 0 && (leaderIds.has(opt.id) || opt.vote_count === maxVotes);
                const isSelected = effectiveSelectionFilter === opt.text;
                return (
                  <div
                    key={opt.id}
                    onClick={() => handleToggleSelectionFilter(opt.text, true)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleToggleSelectionFilter(opt.text, true);
                      }
                    }}
                    title={isSelected ? `Clear "${opt.text}" filter` : `Filter voters who chose "${opt.text}"`}
                    className={`p-3.5 rounded-xl border transition-all space-y-2.5 cursor-pointer ${
                      isSelected
                        ? 'bg-[#d8f7ea] dark:bg-[#9ef5d8]/14 border-[#0b241e]/12 dark:border-[#b8fee6]/16 ring-1 ring-blue-400/35'
                        : 'bg-[#eef5f2] dark:bg-[#071a15]/80 border-[#0b241e]/12 dark:border-[#b8fee6]/16 hover:border-[#0b241e]/12 dark:border-[#b8fee6]/16'
                    }`}
                  >
                    <div className="flex items-center justify-between text-sm">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-6 h-6 rounded-lg text-xs font-black flex items-center justify-center font-mono shrink-0 ${
                            isLeader
                              ? isTie
                                ? 'bg-sky-400/20 text-[#157253] dark:text-[#9ef5d8] border border-sky-400/40'
                                : 'bg-amber-400/20 text-amber-300 border border-amber-400/40'
                              : idx === 1 && opt.vote_count > 0
                              ? 'bg-slate-300/20 text-[#1c3830] dark:text-[#d5ebe3] border border-slate-300/40'
                              : idx === 2 && opt.vote_count > 0
                              ? 'bg-amber-700/20 text-amber-500 border border-amber-700/40'
                              : 'bg-[#e5eeea] dark:bg-[#14332a]/85 text-[#567067] dark:text-[#8eb0a5]'
                          }`}
                        >
                          #{idx + 1}
                        </span>
                        {results.voting_type !== 'rating' && (
                          <OptionThumbnail
                            src={getOptionImage(opt.id)}
                            alt={opt.text}
                            size="sm"
                            isWinner={isLeader}
                            isSelected={isSelected}
                            onError={() => markImageFailed(opt.id)}
                          />
                        )}
                        <span className="font-bold text-[#0b241e] dark:text-white truncate">{opt.text}</span>
                        {isLeader && (
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              isTie
                                ? 'bg-sky-400/10 text-[#197a5a] dark:text-[#9ef5d8] border-sky-400/20'
                                : 'bg-amber-400/10 text-amber-400 border-amber-400/20'
                            }`}
                          >
                            {isTie ? 'Leading' : 'Winning'}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono text-xs text-[#39544b] dark:text-[#aecbc1]">
                          <strong className="text-[#0b241e] dark:text-white font-bold">{opt.vote_count}</strong> {opt.vote_count === 1 ? 'vote' : 'votes'}
                        </span>
                        <span className={`font-mono text-xs font-bold px-2 py-0.5 rounded-md bg-white/85 dark:bg-[#0c241d]/85 border ${grad.border} ${grad.text}`}>
                          {opt.percentage}%
                        </span>
                      </div>
                    </div>

                    <div className="w-full bg-[#060d24] rounded-full h-3 overflow-hidden border border-[#0b241e]/12 dark:border-[#b8fee6]/16 p-0.5">
                      <div
                        className="h-full rounded-full transition-all duration-700 shadow-sm"
                        style={{
                          width: `${Math.max(opt.percentage, opt.vote_count > 0 ? 3 : 0)}%`,
                          background: `linear-gradient(90deg, ${grad.start}, ${grad.end})`,
                          boxShadow: `0 0 10px ${grad.start}40`,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          {/* EMPLOYEE VOTER DETAILS & SELECTIONS + RE-SUBMIT */}
          <div ref={voterRecordsRef}>
          <Card className="p-6 space-y-5 bg-white/90 dark:bg-[#0b1e19]/88 backdrop-blur-xl border-[#0b241e]/12 dark:border-[#b8fee6]/16">
            {/* Header & Controls */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-bold text-[#0b241e] dark:text-white flex items-center gap-2.5 flex-wrap">
                  <div className="p-1.5 rounded-lg bg-[#d8f7ea] dark:bg-[#9ef5d8]/14 text-[#197a5a] dark:text-[#9ef5d8] border border-[#0b241e]/12 dark:border-[#b8fee6]/16">
                    <Users className="w-4 h-4" />
                  </div>
                  <span>Employee Voter Records & Selections</span>
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-[#eef5f2] dark:bg-[#071a15]/80 border border-[#0b241e]/12 dark:border-[#b8fee6]/16 text-[#1c3830] dark:text-[#d5ebe3] font-semibold font-mono">
                    {filteredVoters.length} {filteredVoters.length === 1 ? 'record' : 'records'}
                  </span>
                </h3>
                <p className="text-xs text-[#567067] dark:text-[#8eb0a5] mt-1 pl-9">
                  Detailed roster of employees who voted in this poll and their recorded choices
                </p>
              </div>

              {/* Recorded Selection Filter Dropdown + Search */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full lg:w-auto">
                <div className="relative w-full sm:w-56">
                  <Filter className="w-3.5 h-3.5 text-[#567067] dark:text-[#8eb0a5] absolute left-3 top-2.5 pointer-events-none" />
                  <select
                    value={effectiveSelectionFilter}
                    onChange={(e) => setSelectionFilter(e.target.value)}
                    aria-label="Filter by recorded selection"
                    className="w-full pl-8 pr-8 py-2 bg-[#eef5f2] dark:bg-[#071a15]/80 border border-[#0b241e]/12 dark:border-[#b8fee6]/16 rounded-xl text-xs text-[#1c3830] dark:text-[#d5ebe3] focus:outline-none focus:border-[#0b241e]/12 dark:border-[#b8fee6]/16 focus:ring-2 focus:ring-blue-500/25 transition-all appearance-none cursor-pointer"
                  >
                    <option value="all">All Recorded Selections</option>
                    {recordedSelectionOptions.map((opt) => (
                      <option key={opt.label} value={opt.label}>
                        {opt.label} ({opt.count})
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-[#567067] dark:text-[#8eb0a5] absolute right-2.5 top-2.5 pointer-events-none" />
                </div>

                {/* Search voter */}
                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 text-[#567067] dark:text-[#8eb0a5] absolute left-3 top-2.5" />
                  <input
                    type="text"
                    placeholder="Search voter, ID, or selection..."
                    value={voterSearch}
                    onChange={(e) => setVoterSearch(e.target.value)}
                    className="w-full pl-9 pr-8 py-2 bg-[#eef5f2] dark:bg-[#071a15]/80 border border-[#0b241e]/12 dark:border-[#b8fee6]/16 rounded-xl text-xs text-[#1c3830] dark:text-[#d5ebe3] placeholder:text-[#6a837a] dark:text-[#6f9285] focus:outline-none focus:border-[#0b241e]/12 dark:border-[#b8fee6]/16 focus:ring-2 focus:ring-blue-500/25 transition-all"
                  />
                  {voterSearch && (
                    <button
                      onClick={() => setVoterSearch('')}
                      className="absolute right-2.5 top-2 text-[#567067] dark:text-[#8eb0a5] hover:text-white text-xs px-1"
                      title="Clear search"
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>
            </div>

            {(!results.voters || results.voters.length === 0) ? (
              <div className="p-12 text-center text-xs text-[#6a837a] dark:text-[#6f9285] bg-[#eef5f2] dark:bg-[#071a15]/80 rounded-xl border border-[#0b241e]/10 dark:border-[#b8fee6]/14">
                <Users className="w-8 h-8 text-slate-600 mx-auto mb-2 opacity-50" />
                No individual voter records found for this poll.
              </div>
            ) : filteredVoters.length === 0 ? (
              <div className="p-12 text-center text-xs text-[#567067] dark:text-[#8eb0a5] bg-[#eef5f2] dark:bg-[#071a15]/80 rounded-xl border border-[#0b241e]/10 dark:border-[#b8fee6]/14 space-y-2.5">
                <p>No voter records match your current search or recorded selection filter.</p>
                <button
                  type="button"
                  onClick={() => {
                    setVoterSearch('');
                    setSelectionFilter('all');
                  }}
                  className="px-3 py-1 rounded-lg bg-[#e5eeea] dark:bg-[#14332a]/85 hover:bg-slate-700 text-[#1c3830] dark:text-[#d5ebe3] text-xs font-medium cursor-pointer transition-colors"
                >
                  Clear Filters
                </button>
              </div>
            ) : (
              <>
                <div className="overflow-x-auto rounded-xl border border-[#0b241e]/12 dark:border-[#b8fee6]/16 shadow-inner bg-[#f1f6f3] dark:bg-[#061813]/80">
                <table className="w-full text-left text-xs text-[#39544b] dark:text-[#aecbc1]">
                  <thead className="uppercase bg-[#eaf2ee] dark:bg-[#0b231d]/95 text-[#567067] dark:text-[#8eb0a5] border-b border-[#0b241e]/12 dark:border-[#b8fee6]/16 text-[11px] font-semibold tracking-wider">
                    <tr>
                      <th className="px-5 py-3.5">Employee ID</th>
                      <th className="px-5 py-3.5">Voter Name</th>
                      <th className="px-5 py-3.5">Recorded Selection(s)</th>
                      <th className="px-5 py-3.5">Voted Timestamp (IST)</th>
                      <th className="px-5 py-3.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#0b241e]/10 dark:divide-[#b8fee6]/12">
                    {paginatedVoters.map((voter) => (
                      <tr key={voter.employee_pk} className="hover:bg-blue-500/[0.06] transition-colors group">
                        {/* Employee ID */}
                        <td className="px-5 py-3.5 font-mono text-xs">
                          <span className="font-semibold text-[#197a5a] dark:text-[#9ef5d8] bg-[#e6f7f0] dark:bg-[#9ef5d8]/10 border border-[#28a97d]/30 dark:border-[#9ef5d8]/24 px-2.5 py-1 rounded-md inline-block">
                            {voter.employee_id}
                          </span>
                        </td>

                        {/* Voter Name & Details */}
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-2.5">
                            <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-[#0e3229] to-[#1a5948] dark:from-[#b8fee6] dark:to-[#6ee7b7] dark:text-[#07201a] flex items-center justify-center text-[11px] font-bold text-white shadow-sm ring-1 ring-white/10 shrink-0">
                              {(voter.employee_name || 'E').charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <div className="font-semibold text-[#0b241e] dark:text-white group-hover:text-[#157253] dark:text-[#9ef5d8] transition-colors">
                                {voter.employee_name}
                              </div>
                              {voter.mobile_number && (
                                <div className="text-[10px] text-[#6a837a] dark:text-[#6f9285] font-mono">
                                  {voter.mobile_number}
                                </div>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* Recorded Selection(s) */}
                        <td className="px-5 py-3.5">
                          <div className="flex flex-wrap gap-1.5 max-w-md">
                            {voter.selections.map((sel, sIdx) => {
                              const isAnon = sel.toLowerCase().includes('confidential') || sel.toLowerCase().includes('anonymous');
                              const isRating = sel.toLowerCase().includes('rating');

                              if (isAnon) {
                                return (
                                  <span
                                    key={sIdx}
                                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-purple-500/15 border border-purple-500/30 text-purple-200"
                                  >
                                    <Lock className="w-3 h-3 text-purple-400" />
                                    <span>{sel}</span>
                                  </span>
                                );
                              }

                              if (isRating) {
                                return (
                                  <span
                                    key={sIdx}
                                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-amber-500/15 border border-amber-500/30 text-amber-200"
                                  >
                                    <Star className="w-3 h-3 text-amber-400 fill-amber-400/30" />
                                    <span>{sel}</span>
                                  </span>
                                );
                              }

                              return (
                                <span
                                  key={sIdx}
                                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-[#d8f7ea] dark:bg-[#9ef5d8]/14 border border-[#28a97d]/30 dark:border-[#9ef5d8]/24 text-blue-200 shadow-sm shadow-blue-500/10"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5 text-[#197a5a] dark:text-[#9ef5d8] shrink-0" />
                                  <span>{sel}</span>
                                </span>
                              );
                            })}
                          </div>
                        </td>

                        {/* Voted Timestamp (IST) */}
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#39544b] dark:text-[#aecbc1] bg-[#eef5f2] dark:bg-[#071a15]/80 px-2.5 py-1 rounded-md border border-[#0b241e]/10 dark:border-[#b8fee6]/14">
                            <Clock className="w-3 h-3 text-[#567067] dark:text-[#8eb0a5] shrink-0" />
                            <span>{formatIndiaDateTime(voter.voted_at, true)}</span>
                          </div>
                        </td>

                        {/* Action */}
                        <td className="px-5 py-3.5 text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleOpenResetModal(voter)}
                            className="gap-1.5 text-xs text-amber-400 border-amber-500/30 hover:bg-amber-500/15 hover:border-amber-500/50 hover:text-amber-300 transition-all shadow-sm active:scale-95"
                            title="Reset this employee's vote to allow re-submission"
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

                {/* 10 Records Pagination */}
                <Pagination
                  currentPage={voterPage}
                  totalItems={filteredVoters.length}
                  pageSize={VOTER_PAGE_SIZE}
                  onPageChange={setVoterPage}
                  itemLabel="voters"
                />
              </>
            )}
          </Card>
          </div>

          {/* REMAINING VOTERS LIST */}
          <Card className="p-6 space-y-5 bg-white/90 dark:bg-[#0b1e19]/88 backdrop-blur-xl border-[#0b241e]/12 dark:border-[#b8fee6]/16">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-bold text-[#0b241e] dark:text-white flex items-center gap-2.5 flex-wrap">
                  <div className="p-1.5 rounded-lg bg-amber-500/15 text-amber-400 border border-amber-400/25">
                    <Clock className="w-4 h-4" />
                  </div>
                  <span>Remaining Voters List</span>
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-[#eef5f2] dark:bg-[#071a15]/80 border border-[#0b241e]/12 dark:border-[#b8fee6]/16 text-[#1c3830] dark:text-[#d5ebe3] font-semibold font-mono">
                    {Array.isArray(results.remaining_voters)
                      ? `${filteredRemainingVoters.length} ${filteredRemainingVoters.length === 1 ? 'record' : 'records'}`
                      : `${Math.max(0, (results.total_eligible || 0) - (results.total_participants || 0))} pending (backend sync required)`}
                  </span>
                </h3>
                <p className="text-xs text-[#567067] dark:text-[#8eb0a5] mt-1 pl-9">
                  Eligible employees who have not yet voted in this poll
                </p>
              </div>

              {/* Search remaining voter */}
              <div className="relative w-full sm:w-72">
                <Search className="w-3.5 h-3.5 text-[#567067] dark:text-[#8eb0a5] absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Search voter, ID, or status..."
                  value={remainingSearch}
                  onChange={(e) => setRemainingSearch(e.target.value)}
                  className="w-full pl-9 pr-8 py-2 bg-[#eef5f2] dark:bg-[#071a15]/80 border border-[#0b241e]/12 dark:border-[#b8fee6]/16 rounded-xl text-xs text-[#1c3830] dark:text-[#d5ebe3] placeholder:text-[#6a837a] dark:text-[#6f9285] focus:outline-none focus:border-[#0b241e]/12 dark:border-[#b8fee6]/16 focus:ring-2 focus:ring-blue-500/25 transition-all"
                />
                {remainingSearch && (
                  <button
                    onClick={() => setRemainingSearch('')}
                    className="absolute right-2.5 top-2 text-[#567067] dark:text-[#8eb0a5] hover:text-white text-xs px-1"
                    title="Clear search"
                  >
                    ✕
                  </button>
                )}
              </div>
            </div>

            {!Array.isArray(results.remaining_voters) ? (
              <div className="p-8 text-center text-xs text-amber-300 bg-amber-500/5 rounded-xl border border-amber-500/20 flex flex-col items-center gap-2">
                <AlertCircle className="w-6 h-6 text-amber-400" />
                <span>
                  Remaining voters data was not returned by the running backend server. Please restart the Django backend (or wait for backend deployment to finish) and refresh.
                </span>
              </div>
            ) : results.remaining_voters.length === 0 ? (
              <div className="p-10 text-center text-xs text-emerald-400/90 bg-[#eef5f2] dark:bg-[#071a15]/80 rounded-xl border border-[#0b241e]/10 dark:border-[#b8fee6]/14 flex flex-col items-center gap-2">
                <CheckCircle2 className="w-6 h-6 text-emerald-400" />
                <span>All eligible employees have submitted their ballots for this poll.</span>
              </div>
            ) : filteredRemainingVoters.length === 0 ? (
              <div className="p-10 text-center text-xs text-[#6a837a] dark:text-[#6f9285] bg-[#eef5f2] dark:bg-[#071a15]/80 rounded-xl border border-[#0b241e]/10 dark:border-[#b8fee6]/14">
                No remaining voters match &ldquo;{remainingSearch}&rdquo;.
              </div>
            ) : (
              <>
                <div className="overflow-x-auto rounded-xl border border-[#0b241e]/12 dark:border-[#b8fee6]/16 bg-[#f1f6f3] dark:bg-[#061813]/80">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#0b241e]/12 dark:border-[#b8fee6]/16 bg-[#eaf2ee] dark:bg-[#0b231d]/95 text-[11px] font-semibold uppercase tracking-wider text-[#567067] dark:text-[#8eb0a5]">
                        <th className="py-3.5 px-4">Employee ID</th>
                        <th className="py-3.5 px-4">Voter Name</th>
                        <th className="py-3.5 px-4">Status</th>
                        <th className="py-3.5 px-4">Last Login Date &amp; Time (IST)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#0b241e]/10 dark:divide-[#b8fee6]/12 text-xs">
                      {paginatedRemainingVoters.map((rem) => (
                        <tr
                          key={rem.employee_id}
                          className="hover:bg-blue-500/[0.06] transition-colors"
                        >
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-[#e6f7f0] dark:bg-[#9ef5d8]/10 border border-[#28a97d]/30 dark:border-[#9ef5d8]/24 text-[#197a5a] dark:text-[#9ef5d8] font-mono text-xs font-semibold">
                              {rem.employee_id}
                            </span>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-3">
                              <div className="w-7 h-7 rounded-full bg-indigo-500/20 border border-indigo-500/30 text-indigo-300 font-bold flex items-center justify-center text-xs shrink-0">
                                {rem.employee_name?.charAt(0)?.toUpperCase() || '?'}
                              </div>
                              <div>
                                <div className="font-semibold text-[#0b241e] dark:text-white">{rem.employee_name}</div>
                                {rem.mobile_number && (
                                  <div className="text-[11px] text-[#567067] dark:text-[#8eb0a5] font-mono">{rem.mobile_number}</div>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-medium ${
                                rem.is_active
                                  ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                                  : 'bg-red-500/10 border-red-500/20 text-red-400'
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  rem.is_active ? 'bg-emerald-400' : 'bg-red-400'
                                }`}
                              />
                              {rem.is_active ? 'Active' : 'Inactive'}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            {rem.last_login ? (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/85 dark:bg-[#0c241d]/85 border border-[#0b241e]/10 dark:border-[#b8fee6]/14 text-xs text-[#39544b] dark:text-[#aecbc1] font-mono">
                                <Clock className="w-3.5 h-3.5 text-[#567067] dark:text-[#8eb0a5]" />
                                {formatIndiaDateTime(rem.last_login, true)}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/85 dark:bg-[#0c241d]/85 border border-[#0b241e]/10 dark:border-[#b8fee6]/14 text-xs text-[#6a837a] dark:text-[#6f9285] italic">
                                Never Logged In
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* 10 Records Pagination */}
                <Pagination
                  currentPage={remainingPage}
                  totalItems={filteredRemainingVoters.length}
                  pageSize={REMAINING_PAGE_SIZE}
                  onPageChange={setRemainingPage}
                  itemLabel="remaining voters"
                />
              </>
            )}
          </Card>

          {/* Anonymous Privacy Assurance Note */}
          {results.anonymous_voting && (
            <div className="p-4 bg-purple-500/10 border border-purple-500/20 rounded-xl flex items-center gap-3 text-xs text-purple-300">
              <Lock className="w-5 h-5 shrink-0 text-purple-400" />
              <span>
                <strong>Confidential Anonymous Ballot:</strong> Individual voter names and option selections are decoupled at the database schema level. Admin can reset participation to permit re-submission, while the ballot answers remain confidential.
              </span>
            </div>
          )}
        </div>
      )}
    </>
  )}

      {/* RE-SUBMIT CONFIRMATION MODAL */}
      <Modal
        isOpen={isResetModalOpen}
        onClose={() => { setIsResetModalOpen(false); setSelectedVoterForReset(null); }}
        title="Allow Employee to Re-Submit Vote"
        description="Prior voting record will be deleted"
      >
        {selectedVoterForReset && (
          <div className="space-y-4 text-xs sm:text-sm text-[#39544b] dark:text-[#aecbc1] leading-relaxed">
            <p>
              Are you sure you want to allow <span className="font-bold text-[#0b241e] dark:text-white">{selectedVoterForReset.employee_name}</span> (<span className="text-[#197a5a] dark:text-[#9ef5d8] font-mono">{selectedVoterForReset.employee_id}</span>) to re-submit their vote for this poll?
            </p>

            <div className="p-3 bg-[#eef5f2] dark:bg-[#071a15]/80 rounded-lg border border-[#0b241e]/10 dark:border-[#b8fee6]/14 space-y-1">
              <span className="text-[#567067] dark:text-[#8eb0a5] text-xs block">Current Selection to be Deleted:</span>
              <div className="flex flex-wrap gap-1 mt-1">
                {selectedVoterForReset.selections.map((s: string, idx: number) => (
                  <span key={idx} className="px-2 py-0.5 rounded bg-[#e5eeea] dark:bg-[#14332a]/85 text-[#0b241e] dark:text-white font-medium text-xs">
                    {s}
                  </span>
                ))}
              </div>
            </div>

            <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-lg text-amber-300 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                <strong>What happens next:</strong> The prior vote record and selections will be permanently deleted from the database. The employee will receive an instant notification enabling them to log in and cast their vote again.
              </span>
            </div>

            {resetErrorMsg && (
              <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-lg text-rose-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{resetErrorMsg}</span>
              </div>
            )}

            <div className="pt-2 flex justify-end gap-2 border-t border-[#0b241e]/10 dark:border-[#b8fee6]/14">
              <Button
                variant="outline"
                onClick={() => { setIsResetModalOpen(false); setSelectedVoterForReset(null); }}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                onClick={handleConfirmReset}
                isLoading={resetLoading}
                className="gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Confirm & Delete Record</span>
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
