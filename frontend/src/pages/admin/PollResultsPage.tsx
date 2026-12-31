import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useTheme } from '../../context/ThemeContext';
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
  Clock, Filter, Camera, Check
} from 'lucide-react';
import { toPng } from 'html-to-image';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend, CartesianGrid
} from 'recharts';

// Extraordinary Designer Color Tokens & Gradients
const GRADIENTS = [
  { id: 'grad-orange', start: '#fb923c', end: '#ea580c', text: 'text-orange-400', border: 'border-orange-500/30', rgb: '251, 146, 60', chipDarkText: '#fdba74', chipLightText: '#c2410c' },
  { id: 'grad-emerald', start: '#34d399', end: '#059669', text: 'text-emerald-400', border: 'border-emerald-500/30', rgb: '52, 211, 153', chipDarkText: '#6ee7b7', chipLightText: '#047857' },
  { id: 'grad-amber', start: '#fbbf24', end: '#d97706', text: 'text-amber-400', border: 'border-amber-500/30', rgb: '251, 191, 36', chipDarkText: '#fde68a', chipLightText: '#b45309' },
  { id: 'grad-rose', start: '#fb7185', end: '#e11d48', text: 'text-rose-400', border: 'border-rose-500/30', rgb: '251, 113, 133', chipDarkText: '#fda4af', chipLightText: '#be123c' },
  { id: 'grad-stone', start: '#a8a29e', end: '#57534e', text: 'text-stone-400', border: 'border-stone-500/30', rgb: '168, 162, 158', chipDarkText: '#e7e5e4', chipLightText: '#44403c' },
  { id: 'grad-gold', start: '#f59e0b', end: '#b45309', text: 'text-amber-400', border: 'border-amber-500/30', rgb: '245, 158, 11', chipDarkText: '#fcd34d', chipLightText: '#92400e' },
  { id: 'grad-teal', start: '#2dd4bf', end: '#0d9488', text: 'text-teal-400', border: 'border-teal-500/30', rgb: '45, 212, 191', chipDarkText: '#5eead4', chipLightText: '#0f766e' },
];

const CustomChartTooltip = ({ active, payload }: any) => {
  if (active && payload && payload.length) {
    const data = payload[0].payload;
    const color = payload[0].color || payload[0].fill;
    return (
      <div className="bg-[#121316]/95 backdrop-blur-xl border border-white/15 shadow-2xl rounded-xl p-3 min-w-[175px] text-xs pointer-events-none z-50">
        <div className="flex items-center gap-2 mb-2 pb-1.5 border-b border-white/10">
          <span className="w-2.5 h-2.5 rounded-full shrink-0 shadow-sm" style={{ backgroundColor: color || '#fb923c' }} />
          <span className="font-bold text-white keep-white text-xs truncate max-w-[155px]">{data.text}</span>
        </div>
        <div className="flex items-center justify-between text-zinc-300 py-0.5">
          <span className="text-zinc-400">Total Ballots:</span>
          <span className="font-mono font-bold text-white keep-white text-sm">{data.vote_count}</span>
        </div>
        <div className="flex items-center justify-between text-zinc-300 py-0.5">
          <span className="text-zinc-400">Share Ratio:</span>
          <span className="font-mono font-bold text-amber-400 text-sm">{data.percentage}%</span>
        </div>
      </div>
    );
  }
  return null;
};

const truncateAxisLabel = (text: string, maxChars: number) =>
  text.length > maxChars ? `${text.slice(0, maxChars - 1).trimEnd()}…` : text;

const wrapAxisLabelLines = (text: string, maxChars: number, maxLines = 2): string[] => {
  const clean = text.trim();
  if (!clean) return [''];
  if (clean.length <= maxChars) return [clean];

  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const candidate = current ? `${current} ${word}` : word;

    if (candidate.length <= maxChars) {
      current = candidate;
      continue;
    }

    if (current) {
      lines.push(current);
      if (lines.length === maxLines - 1) {
        const rest = words.slice(i).join(' ');
        lines.push(truncateAxisLabel(rest, maxChars));
        return lines;
      }
      current = word.length <= maxChars ? word : truncateAxisLabel(word, maxChars);
    } else {
      lines.push(truncateAxisLabel(word, maxChars));
      if (lines.length === maxLines) return lines;
      current = '';
    }
  }

  if (current) {
    lines.push(current.length <= maxChars ? current : truncateAxisLabel(current, maxChars));
  }
  return lines.slice(0, maxLines);
};

interface ClickableTickProps {
  x?: number;
  y?: number;
  payload?: { value?: string; index?: number };
  axis: 'x' | 'y';
  selectedValue: string;
  onSelect: (value: string) => void;
  dotColor?: string;
  angled?: boolean;
  maxChars?: number;
  isDark: boolean;
}

const ClickableAxisTick: React.FC<ClickableTickProps> = ({
  x = 0,
  y = 0,
  payload,
  axis,
  selectedValue,
  onSelect,
  dotColor,
  angled = false,
  maxChars,
  isDark,
}) => {
  const label = String(payload?.value || '');
  const isSelected = selectedValue === label;
  const textFill = isSelected ? '#f97316' : isDark ? '#d4d4d8' : '#374151';

  if (axis === 'y') {
    const displayLabel = truncateAxisLabel(label, maxChars ?? 20);
    return (
      <g
        transform={`translate(${x},${y})`}
        onClick={() => label && onSelect(label)}
        style={{ cursor: label ? 'pointer' : 'default' }}
      >
        <title>{label ? `Filter voters by "${label}"` : ''}</title>
        <text
          x={dotColor ? -16 : -6}
          y={4}
          textAnchor="end"
          fill={textFill}
          fontSize={11}
          fontWeight={isSelected ? 700 : 500}
        >
          {displayLabel}
        </text>
        {dotColor && (
          <circle
            cx={-8}
            cy={0}
            r={3.25}
            fill={dotColor}
            opacity={selectedValue !== 'all' && !isSelected ? 0.35 : 1}
          />
        )}
      </g>
    );
  }

  if (angled) {
    const displayLabel = truncateAxisLabel(label, maxChars ?? 16);
    return (
      <g
        transform={`translate(${x},${y})`}
        onClick={() => label && onSelect(label)}
        style={{ cursor: label ? 'pointer' : 'default' }}
      >
        <title>{label ? `Filter voters by "${label}"` : ''}</title>
        {dotColor && (
          <circle
            cx={0}
            cy={7}
            r={3.25}
            fill={dotColor}
            opacity={selectedValue !== 'all' && !isSelected ? 0.35 : 1}
          />
        )}
        <text
          x={0}
          y={19}
          textAnchor="end"
          transform="rotate(-35 0 19)"
          fill={textFill}
          fontSize={10.5}
          fontWeight={isSelected ? 700 : 500}
        >
          {displayLabel}
        </text>
      </g>
    );
  }

  const lines = wrapAxisLabelLines(label, maxChars ?? 11, 2);
  return (
    <g
      transform={`translate(${x},${y})`}
      onClick={() => label && onSelect(label)}
      style={{ cursor: label ? 'pointer' : 'default' }}
    >
      <title>{label ? `Filter voters by "${label}"` : ''}</title>
      {dotColor && (
        <circle
          cx={0}
          cy={8}
          r={3.25}
          fill={dotColor}
          opacity={selectedValue !== 'all' && !isSelected ? 0.35 : 1}
        />
      )}
      <text
        x={0}
        y={dotColor ? 22 : 13}
        textAnchor="middle"
        fill={textFill}
        fontSize={10.5}
        fontWeight={isSelected ? 700 : 500}
      >
        {lines.map((line, lineIdx) => (
          <tspan key={lineIdx} x={0} dy={lineIdx === 0 ? 0 : 13}>
            {line}
          </tspan>
        ))}
      </text>
    </g>
  );
};

export const PollResultsPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { isDark } = useTheme();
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
  const [capturingScreenshot, setCapturingScreenshot] = useState(false);
  const [screenshotDone, setScreenshotDone] = useState(false);
  const [chartLayout, setChartLayout] = useState<'horizontal' | 'vertical'>('vertical');
  const [hoveredSlice, setHoveredSlice] = useState<any | null>(null);
  const resultsCaptureRef = useRef<HTMLDivElement>(null);
  const barChartContainerRef = useRef<HTMLDivElement>(null);
  const [barChartWidth, setBarChartWidth] = useState<number>(560);

  useEffect(() => {
    const el = barChartContainerRef.current;
    if (!el) return;

    const updateWidth = () => {
      const nextWidth = Math.round(el.getBoundingClientRect().width);
      if (nextWidth > 0) setBarChartWidth(nextWidth);
    };

    updateWidth();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, [initialLoading, results?.poll_id, chartLayout]);

  const handleScreenshot = async () => {
    const node = resultsCaptureRef.current;
    if (!node || !results || capturingScreenshot) return;
    setCapturingScreenshot(true);
    setScreenshotDone(false);

    const safeTitle = (results.title || 'poll-results')
      .replace(/[^a-zA-Z0-9-_ ]+/g, '')
      .trim()
      .replace(/\s+/g, '-')
      .slice(0, 60) || 'poll-results';
    const fileName = `SG-ONE-Results-${safeTitle}.png`;
    const bgColor = isDark ? '#0e0e10' : '#E6D9C2';
    const pixelRatio = 3;

    try {
      // Wait for webfonts to settle so SVG foreignObject measures exact live widths
      if (document.fonts && document.fonts.ready) {
        await document.fonts.ready;
      }

      const rect = node.getBoundingClientRect();
      const captureWidth = Math.ceil(Math.max(rect.width, node.scrollWidth));
      const captureHeight = Math.ceil(Math.max(rect.height, node.scrollHeight));

      const captureOptions = {
        pixelRatio,
        width: captureWidth,
        height: captureHeight,
        canvasWidth: captureWidth * pixelRatio,
        canvasHeight: captureHeight * pixelRatio,
        cacheBust: true,
        backgroundColor: bgColor,
        // Never add padding inside clone `style` — that shrinks inner width and causes badge wrapping & right clipping
        style: {
          margin: '0',
          transform: 'none',
        },
        filter: (el: Node) => {
          if (el instanceof HTMLElement && el.dataset.noCapture === 'true') return false;
          return true;
        },
      };

      let rawDataUrl: string;
      // Temporarily use solid fills so html-to-image foreignObject renders crisp cards without blur drop-out
      node.classList.add('glass-capture-solid');
      try {
        rawDataUrl = await toPng(node, captureOptions);
      } catch (firstErr) {
        console.warn('High-res capture retry without remote CORS images:', firstErr);
        rawDataUrl = await toPng(node, {
          ...captureOptions,
          skipFonts: true,
          cacheBust: false,
          filter: (el: Node) => {
            if (el instanceof HTMLElement && el.dataset.noCapture === 'true') return false;
            if (el instanceof HTMLImageElement && /^https?:\/\//i.test(el.src)) {
              try {
                if (new URL(el.src).origin !== window.location.origin) return false;
              } catch {
                return false;
              }
            }
            return true;
          },
        });
      } finally {
        node.classList.remove('glass-capture-solid');
      }

      // Add clean outer frame margin on a master canvas AFTER capture (zero layout reflow!)
      const img = new Image();
      img.src = rawDataUrl;
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Failed to load rendered screenshot'));
      });

      const padPx = 28 * pixelRatio;
      const finalCanvas = document.createElement('canvas');
      finalCanvas.width = img.width + padPx * 2;
      finalCanvas.height = img.height + padPx * 2;
      const ctx = finalCanvas.getContext('2d');
      let finalDataUrl = rawDataUrl;
      if (ctx) {
        ctx.fillStyle = bgColor;
        ctx.fillRect(0, 0, finalCanvas.width, finalCanvas.height);
        ctx.drawImage(img, padPx, padPx);
        finalDataUrl = finalCanvas.toDataURL('image/png', 1.0);
      }

      const link = document.createElement('a');
      link.download = fileName;
      link.href = finalDataUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      setScreenshotDone(true);
      setResetSuccessMsg(`High-quality PNG screenshot downloaded: ${fileName}`);
      window.setTimeout(() => setScreenshotDone(false), 2600);
    } catch (err) {
      console.error('Screenshot failed:', err);
      alert('Could not capture screenshot. Please try again.');
    } finally {
      setCapturingScreenshot(false);
    }
  };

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

  const chartOptions = useMemo(() => results?.options || [], [results?.options]);
  const optionCount = Math.max(1, chartOptions.length);
  const estimatedPlotWidth = Math.max(180, barChartWidth - 56);
  const verticalSlotWidth = estimatedPlotWidth / optionCount;
  const useAngledXLabels = verticalSlotWidth < 88;
  const verticalMaxChars = useAngledXLabels
    ? 16
    : Math.max(9, Math.min(14, Math.floor((verticalSlotWidth - 10) / 6)));
  const horizontalYAxisWidth = Math.min(175, Math.max(125, Math.round(barChartWidth * 0.31)));
  const horizontalMaxChars = Math.max(13, Math.floor((horizontalYAxisWidth - 26) / 6.5));
  const barChartMinHeight =
    chartLayout === 'horizontal'
      ? Math.max(340, chartOptions.length * 42 + 48)
      : 340;
  const getOptionDotColor = (index?: number, label?: string) => {
    if (typeof index === 'number' && index >= 0 && index < chartOptions.length) {
      return GRADIENTS[index % GRADIENTS.length].start;
    }
    const foundIdx = label ? chartOptions.findIndex((o) => o.text === label) : -1;
    return GRADIENTS[(foundIdx >= 0 ? foundIdx : 0) % GRADIENTS.length].start;
  };
  const getSelectionChartToken = (label: string) => {
    const normalized = label.trim().toLowerCase();
    const foundIdx = chartOptions.findIndex(
      (o) => o.text.trim().toLowerCase() === normalized
    );
    return GRADIENTS[(foundIdx >= 0 ? foundIdx : 0) % GRADIENTS.length];
  };
  const getSelectionChipStyle = (label: string): React.CSSProperties => {
    const token = getSelectionChartToken(label);
    return {
      backgroundColor: `rgba(${token.rgb}, ${isDark ? 0.14 : 0.12})`,
      borderColor: `rgba(${token.rgb}, ${isDark ? 0.42 : 0.4})`,
      color: isDark ? token.chipDarkText : token.chipLightText,
    };
  };

  const totalVotes = chartOptions.reduce((sum, o) => sum + o.vote_count, 0);
  const maxVotes = chartOptions.length ? Math.max(0, ...chartOptions.map((o) => o.vote_count)) : 0;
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
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
            Voting{' '}
            <span className="bg-gradient-to-r from-[#c2410c] via-[#b45309] to-[#9a3412] dark:from-teal-300 dark:via-teal-400 dark:to-cyan-300 bg-clip-text text-transparent">
              Results &amp; Analytics
            </span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-0.5">Detailed option distribution, voter choices, and participation audits</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
          {selectedPollId && results && (
            <>
              <button
                type="button"
                onClick={handleScreenshot}
                disabled={capturingScreenshot}
                title="Capture & download high-quality PNG screenshot to share"
                aria-label="Download high-quality screenshot"
                className="inline-flex items-center justify-center px-3.5 sm:px-4 py-2 rounded-full text-xs font-bold border border-amber-500/40 bg-gradient-to-b from-[#fb923c] to-[#ea580c] hover:from-[#fdba74] hover:to-[#f97316] disabled:opacity-65 text-white keep-white gap-1.5 sm:gap-2 transition-all cursor-pointer shadow-[0_6px_16px_-4px_rgba(234,88,12,0.45)] active:scale-95"
              >
                {capturingScreenshot ? (
                  <Loader2 className="w-4 h-4 animate-spin keep-white" />
                ) : screenshotDone ? (
                  <Check className="w-4 h-4 keep-white" />
                ) : (
                  <Camera className="w-4 h-4 keep-white" />
                )}
                <span className="keep-white">
                  {capturingScreenshot ? 'Capturing...' : screenshotDone ? 'Saved!' : 'Screenshot'}
                </span>
              </button>
              <button
                onClick={() => handleExport('excel')}
                disabled={exportingFormat === 'excel'}
                className="inline-flex items-center justify-center px-4 py-2 rounded-full text-xs font-bold border border-blue-400/25 bg-slate-900/80 hover:bg-slate-800/90 hover:border-emerald-400/50 disabled:opacity-60 text-slate-100 gap-2 transition-all cursor-pointer shadow-sm"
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
                className="inline-flex items-center justify-center px-4 py-2 rounded-full text-xs font-bold border border-blue-400/25 bg-slate-900/80 hover:bg-slate-800/90 hover:border-rose-400/50 disabled:opacity-60 text-slate-100 gap-2 transition-all cursor-pointer shadow-sm"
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
            className="text-slate-400 hover:text-slate-200 text-xs cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Empty State: No Polls In System */}
      {polls.length === 0 ? (
        <Card className="p-12 text-center border-slate-800">
          <div className="w-16 h-16 rounded-2xl bg-amber-500/14 border border-amber-500/25 text-amber-400 flex items-center justify-center mx-auto mb-4">
            <BarChart3 className="w-8 h-8" />
          </div>
          <h2 className="text-lg font-bold text-white">No Polls Available Yet</h2>
          <p className="text-sm text-slate-400 mt-1 max-w-md mx-auto">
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
          <Card className="p-4">
            <div className="flex flex-col sm:flex-row items-center gap-3">
              <label className="text-xs font-bold uppercase tracking-wider text-amber-500 whitespace-nowrap">
                Select Poll to Analyze:
              </label>
              <select
                value={selectedPollId || ''}
                onChange={(e) => handleSelectPoll(e.target.value ? Number(e.target.value) : null)}
                className="v32-input w-full sm:flex-1 px-3.5 py-2.5 bg-[#121316] border border-white/[0.09] rounded-xl text-sm text-zinc-100 font-semibold focus:outline-none focus:border-orange-500/60 focus:ring-2 focus:ring-orange-500/20 transition-all cursor-pointer"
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
            <Card className="p-12 text-center text-slate-400 border-slate-800">
              <BarChart3 className="w-12 h-12 mx-auto text-slate-600 mb-3" />
              <p className="text-base font-semibold text-slate-300">Select a Poll to Analyze</p>
              <p className="text-xs text-slate-500 mt-1">Please select an active or closed poll from the dropdown above to view results.</p>
            </Card>
          ) : !results ? (
            <Card className="p-12 text-center text-slate-400">
              <BarChart3 className="w-12 h-12 mx-auto text-slate-600 mb-3" />
              <p className="text-base font-semibold text-slate-300">No results available</p>
              <p className="text-xs text-slate-500 mt-1">This poll may not have received any votes yet.</p>
            </Card>
          ) : (
        <div ref={resultsCaptureRef} className="space-y-6">
          {/* Header Summary Banner (V32 warm walnut-espresso dark banner — crisp in BOTH themes) */}
          <Card className="keep-dark-surface relative overflow-hidden p-6 rounded-2xl border border-amber-500/25 bg-gradient-to-r from-[#2b1a10] via-[#1c1816] to-[#261810] shadow-[0_20px_50px_rgba(0,0,0,0.4)]">
            <div className="pointer-events-none absolute -top-24 right-16 w-64 h-64 rounded-full bg-orange-500/18 dark:bg-teal-400/15 blur-3xl" />
            <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <Badge variant={results.anonymous_voting ? 'purple' : 'amber'}>
                    {results.anonymous_voting ? 'ANONYMOUS BALLOT' : 'STANDARD BALLOT'}
                  </Badge>
                  <span className="text-xs text-amber-100/80 capitalize font-medium">
                    {results.voting_type.replace('_', ' ')}
                  </span>
                </div>
                <h2 className="keep-white text-xl sm:text-2xl font-black tracking-tight text-white">{results.title}</h2>
              </div>

              {/* Stats highlights */}
              <div className="flex items-center gap-3">
                <div className="px-4 py-2.5 rounded-2xl bg-black/50 border border-amber-400/25 backdrop-blur-xl text-center min-w-[105px]">
                  <p className="text-[11px] text-amber-300 font-semibold">Turnout</p>
                  <p className="keep-white text-2xl font-black text-white mt-0.5 tabular-nums">{results.participation_rate}%</p>
                </div>
                <div className="px-4 py-2.5 rounded-2xl bg-black/50 border border-orange-400/25 backdrop-blur-xl text-center min-w-[115px]">
                  <p className="text-[11px] text-orange-300 font-semibold">Participants</p>
                  <p className="keep-white text-2xl font-black text-white mt-0.5 tabular-nums">
                    {results.total_participants} <span className="text-xs text-amber-100/60">/ {results.total_eligible}</span>
                  </p>
                </div>
              </div>
            </div>

            {/* Winner / Leading Spotlight Banner */}
            {topLeader && topLeader.vote_count > 0 && (
              <div className="relative z-10 mt-5 p-4 sm:p-5 bg-black/45 border border-amber-400/25 backdrop-blur-xl rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="relative shrink-0">
                    <div
                      className={`w-13 h-13 rounded-2xl flex items-center justify-center text-stone-950 shadow-lg ${
                        isTie
                          ? 'bg-gradient-to-br from-orange-400 via-amber-500 to-orange-600 shadow-orange-500/25'
                          : 'bg-gradient-to-br from-amber-300 via-amber-400 to-amber-500 shadow-amber-500/25'
                      }`}
                    >
                      <Award className="w-7 h-7 stroke-[2.2]" />
                    </div>
                    <span className="absolute -top-1 -right-1 flex h-3.5 w-3.5">
                      <span
                        className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                          isTie ? 'bg-orange-400' : 'bg-amber-400'
                        }`}
                      ></span>
                      <span
                        className={`relative inline-flex rounded-full h-3.5 w-3.5 shadow-sm ${
                          isTie ? 'bg-orange-400' : 'bg-amber-400'
                        }`}
                      ></span>
                    </span>
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full border flex items-center gap-1 whitespace-nowrap shrink-0 ${
                          isTie
                            ? 'text-orange-300 bg-orange-400/15 border-orange-400/30'
                            : 'text-amber-300 bg-amber-400/15 border-amber-400/30'
                        }`}
                      >
                        <Sparkles className={`w-3 h-3 ${isTie ? 'text-orange-400' : 'text-amber-400'}`} />
                        <span>{isTie ? 'Leading Choice' : 'Winning Choice'}</span>
                      </span>
                      <span className="text-xs text-amber-100/80 font-medium">
                        {isTie
                          ? `Tied across ${leaders.length} choices with ${topLeader.percentage}% ballot share each`
                          : `Leading with ${topLeader.percentage}% ballot share`}
                      </span>
                    </div>
                    <h3 className="keep-white text-lg sm:text-xl font-black text-white mt-1.5 tracking-tight flex items-center gap-2.5 flex-wrap">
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
                  <div className="px-4 py-2 rounded-xl bg-black/50 border border-white/10 text-center">
                    <span className="text-[10px] uppercase font-bold tracking-wider text-amber-100/65 block">
                      {isTie ? 'Ballots (Each)' : 'Ballots'}
                    </span>
                    <span className="text-xl font-mono font-black text-emerald-400 tabular-nums">{topLeader.vote_count}</span>
                  </div>
                  <div className="px-4 py-2 rounded-xl bg-black/50 border border-white/10 text-center">
                    <span className="text-[10px] uppercase font-bold tracking-wider text-amber-100/65 block">
                      {isTie ? 'Share (Each)' : 'Share'}
                    </span>
                    <span className="text-xl font-mono font-black text-amber-400 tabular-nums">{topLeader.percentage}%</span>
                  </div>
                </div>
              </div>
            )}
          </Card>

          {/* Designer Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
            {/* Options Bar Chart */}
            <Card className="p-6 h-full relative overflow-hidden flex flex-col bg-gradient-to-br from-[#0c1636]/95 via-[#0a122c]/95 to-[#15113a]/95 border-blue-400/20">
              <div className="flex-1 flex flex-col min-h-0">
                <div className="flex items-start justify-between gap-3 mb-4 min-h-[44px]">
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-white flex items-center gap-2">
                      <span className="w-7 h-7 rounded-lg bg-amber-500/14 border border-amber-500/25 flex items-center justify-center text-amber-400 shrink-0">
                        <BarChart3 className="w-4 h-4" />
                      </span>
                      <span className="truncate">Option Vote Counts</span>
                    </h3>
                    <p className="text-xs text-slate-400 mt-1">Total votes recorded per selectable ballot option</p>
                  </div>
                  {/* Vertical / Horizontal Switcher */}
                  <div data-no-capture="true" className="flex items-center bg-zinc-500/[0.08] p-1 rounded-xl border border-white/[0.08] text-[11px] shrink-0">
                    <button
                      onClick={() => setChartLayout('vertical')}
                      className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                        chartLayout === 'vertical'
                          ? 'bg-gradient-to-b from-[#fb923c] to-[#ea580c] text-white font-bold shadow-sm keep-white'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      Vertical
                    </button>
                    <button
                      onClick={() => setChartLayout('horizontal')}
                      className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                        chartLayout === 'horizontal'
                          ? 'bg-gradient-to-b from-[#fb923c] to-[#ea580c] text-white font-bold shadow-sm keep-white'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      Horizontal
                    </button>
                  </div>
                </div>

                <div
                  ref={barChartContainerRef}
                  className="flex-1 w-full mt-1"
                  style={{ minHeight: `${barChartMinHeight}px` }}
                >
                  <ResponsiveContainer width="100%" height="100%" minHeight={barChartMinHeight}>
                    {chartLayout === 'horizontal' ? (
                      <BarChart
                        data={chartOptions}
                        layout="vertical"
                        margin={{ left: 6, right: 24, top: 8, bottom: 12 }}
                        barCategoryGap="24%"
                      >
                        <defs>
                          {GRADIENTS.map((g) => (
                            <linearGradient key={g.id} id={g.id} x1="0" y1="0" x2="1" y2="0">
                              <stop offset="0%" stopColor={g.start} stopOpacity={0.95} />
                              <stop offset="100%" stopColor={g.end} stopOpacity={1} />
                            </linearGradient>
                          ))}
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(96, 165, 250, 0.12)" horizontal={false} />
                        <XAxis
                          type="number"
                          stroke="#64748b"
                          fontSize={11}
                          tickLine={false}
                          allowDecimals={false}
                          axisLine={{ stroke: isDark ? 'rgba(148,163,184,0.24)' : 'rgba(15,23,42,0.18)' }}
                        />
                        <YAxis
                          dataKey="text"
                          type="category"
                          stroke="#94a3b8"
                          fontSize={11}
                          width={horizontalYAxisWidth}
                          interval={0}
                          tickLine={false}
                          axisLine={{ stroke: isDark ? 'rgba(148,163,184,0.24)' : 'rgba(15,23,42,0.18)' }}
                          tick={(props: any) => (
                            <ClickableAxisTick
                              {...props}
                              axis="y"
                              selectedValue={effectiveSelectionFilter}
                              onSelect={(val) => handleToggleSelectionFilter(val, true)}
                              dotColor={getOptionDotColor(props?.payload?.index, props?.payload?.value)}
                              maxChars={horizontalMaxChars}
                              isDark={isDark}
                            />
                          )}
                        />
                        <Tooltip content={<CustomChartTooltip />} wrapperStyle={{ zIndex: 100, pointerEvents: 'none' }} offset={15} />
                        <Bar
                          dataKey="vote_count"
                          radius={[0, 8, 8, 0]}
                          barSize={20}
                          background={{
                            fill: isDark ? 'rgba(255, 255, 255, 0.035)' : 'rgba(15, 23, 42, 0.04)',
                            radius: 8,
                          }}
                          animationDuration={500}
                          cursor="pointer"
                          onClick={(data: any) => {
                            const label = data?.text || data?.payload?.text;
                            if (label) handleToggleSelectionFilter(label, true);
                          }}
                        >
                          {chartOptions.map((opt, index) => {
                            const isDimmed = effectiveSelectionFilter !== 'all' && effectiveSelectionFilter !== opt.text;
                            const isSelected = effectiveSelectionFilter === opt.text;
                            return (
                              <Cell
                                key={`bar-${opt.id ?? index}`}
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
                      <BarChart
                        data={chartOptions}
                        layout="horizontal"
                        margin={{
                          left: useAngledXLabels ? 18 : 0,
                          right: 14,
                          top: 16,
                          bottom: useAngledXLabels ? 10 : 8,
                        }}
                        barCategoryGap="24%"
                      >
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
                          fontSize={10.5}
                          interval={0}
                          tickLine={false}
                          height={useAngledXLabels ? 86 : 56}
                          padding={{
                            left: useAngledXLabels ? 22 : 8,
                            right: useAngledXLabels ? 12 : 8,
                          }}
                          axisLine={{ stroke: isDark ? 'rgba(148,163,184,0.24)' : 'rgba(15,23,42,0.18)' }}
                          tick={(props: any) => (
                            <ClickableAxisTick
                              {...props}
                              axis="x"
                              selectedValue={effectiveSelectionFilter}
                              onSelect={(val) => handleToggleSelectionFilter(val, true)}
                              dotColor={getOptionDotColor(props?.payload?.index, props?.payload?.value)}
                              angled={useAngledXLabels}
                              maxChars={verticalMaxChars}
                              isDark={isDark}
                            />
                          )}
                        />
                        <YAxis
                          stroke="#64748b"
                          fontSize={11}
                          width={32}
                          tickLine={false}
                          allowDecimals={false}
                          axisLine={{ stroke: isDark ? 'rgba(148,163,184,0.24)' : 'rgba(15,23,42,0.18)' }}
                        />
                        <Tooltip content={<CustomChartTooltip />} wrapperStyle={{ zIndex: 100, pointerEvents: 'none' }} offset={15} />
                        <Bar
                          dataKey="vote_count"
                          radius={[8, 8, 0, 0]}
                          maxBarSize={36}
                          background={{
                            fill: isDark ? 'rgba(255, 255, 255, 0.035)' : 'rgba(15, 23, 42, 0.04)',
                            radius: 8,
                          }}
                          animationDuration={500}
                          cursor="pointer"
                          onClick={(data: any) => {
                            const label = data?.text || data?.payload?.text;
                            if (label) handleToggleSelectionFilter(label, true);
                          }}
                        >
                          {chartOptions.map((opt, index) => {
                            const isDimmed = effectiveSelectionFilter !== 'all' && effectiveSelectionFilter !== opt.text;
                            const isSelected = effectiveSelectionFilter === opt.text;
                            return (
                              <Cell
                                key={`vert-bar-${opt.id ?? index}`}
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
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 pt-3 border-t border-blue-400/15 mt-3 min-h-[34px]">
                <span className="whitespace-nowrap shrink-0">Total Recorded: <strong className="text-white font-mono tabular-nums">{totalVotes}</strong></span>
                {effectiveSelectionFilter !== 'all' ? (
                  <button
                    type="button"
                    onClick={() => setSelectionFilter('all')}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/14 border border-amber-500/30 text-amber-400 hover:bg-amber-500/22 cursor-pointer transition-colors max-w-[200px]"
                    title="Click to clear filter"
                  >
                    <span className="truncate">Filtered: <strong>{effectiveSelectionFilter}</strong></span>
                    <span className="text-xs leading-none shrink-0">✕</span>
                  </button>
                ) : (
                  <span className="text-slate-500">Click any bar or label to filter voters</span>
                )}
                <span className="whitespace-nowrap shrink-0">Active Choices: <strong className="text-orange-400 font-mono tabular-nums">{chartOptions.length}</strong></span>
              </div>
            </Card>

            {/* Options Donut Chart with Centerpiece Stat Hub */}
            <Card className="p-6 h-full relative flex flex-col bg-gradient-to-br from-[#0c1636]/95 via-[#0a122c]/95 to-[#15113a]/95 border-blue-400/20">
              <div className="flex-1 flex flex-col min-h-0">
                <div className="flex items-start justify-between gap-3 mb-4 min-h-[44px]">
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-white flex items-center gap-2">
                      <span className="w-7 h-7 rounded-lg bg-orange-500/14 border border-orange-500/25 flex items-center justify-center text-orange-400 shrink-0">
                        <Sparkles className="w-4 h-4" />
                      </span>
                      <span className="truncate">Vote Percentage Distribution</span>
                    </h3>
                    <p className="text-xs text-slate-400 mt-1">Relative ballot share percentage per candidate</p>
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-emerald-300 bg-emerald-500/15 px-3 py-1 rounded-full border border-emerald-400/30 font-bold whitespace-nowrap shrink-0">
                    {results.participation_rate}% Turnout
                  </span>
                </div>

                <div className="relative flex-1 min-h-[280px] w-full flex items-center justify-center">
                  <ResponsiveContainer width="100%" height="100%" minHeight={280}>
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
                        data={chartOptions}
                        dataKey="vote_count"
                        nameKey="text"
                        cx="50%"
                        cy="50%"
                        innerRadius={72}
                        outerRadius={105}
                        paddingAngle={4}
                        cornerRadius={6}
                        animationDuration={500}
                        onMouseEnter={(entry) => setHoveredSlice(entry)}
                        onMouseLeave={() => setHoveredSlice(null)}
                        onClick={(entry: any) => {
                          const label = entry?.text || entry?.name || entry?.payload?.text;
                          if (label) handleToggleSelectionFilter(label, true);
                        }}
                      >
                        {chartOptions.map((opt, index) => {
                          const isHovered = hoveredSlice && (hoveredSlice.id === opt.id || hoveredSlice.text === opt.text);
                          const isSelected = effectiveSelectionFilter === opt.text;
                          const isDimmed = effectiveSelectionFilter !== 'all' && !isSelected;
                          return (
                            <Cell
                              key={`pie-cell-${opt.id ?? index}`}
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
                    <div className="w-[116px] h-[116px] rounded-full bg-[#060b1d]/95 border border-blue-400/25 shadow-[0_0_24px_rgba(37,99,235,0.2)] flex flex-col items-center justify-center backdrop-blur-md px-2 text-center transition-colors duration-200">
                      {hoveredSlice ? (
                        <>
                          <span className="text-[10px] leading-4 font-bold uppercase tracking-wider text-sky-400 truncate max-w-[90px]" title={hoveredSlice.text}>
                            {hoveredSlice.text}
                          </span>
                          <span className="text-2xl font-black text-white font-mono tabular-nums leading-7 my-0.5">
                            {hoveredSlice.vote_count}
                          </span>
                          <span className="text-[10px] leading-4 font-bold text-sky-400 tabular-nums">
                            {hoveredSlice.percentage}% Share
                          </span>
                        </>
                      ) : (
                        <>
                          <span className="text-[10px] leading-4 font-bold uppercase tracking-wider text-slate-400">
                            Total Votes
                          </span>
                          <span className="text-2xl font-black text-white font-mono tabular-nums leading-7 my-0.5">
                            {totalVotes}
                          </span>
                          <span className="text-[10px] leading-4 font-semibold text-emerald-400 tabular-nums">
                            {results.participation_rate}% Cast
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Styled Legend Cards (Click to Filter Voters) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-3 pt-3 border-t border-blue-400/15">
                {chartOptions.map((opt, index) => {
                  const grad = GRADIENTS[index % GRADIENTS.length];
                  const isSelected = effectiveSelectionFilter === opt.text;
                  return (
                    <button
                      type="button"
                      key={opt.id}
                      onClick={() => handleToggleSelectionFilter(opt.text, true)}
                      title={isSelected ? `Clear "${opt.text}" filter` : `Filter voters who chose "${opt.text}"`}
                      className={`h-[44px] px-3 rounded-xl border transition-all flex items-center justify-between gap-2 text-left cursor-pointer ${
                        isSelected
                          ? 'bg-amber-500/18 border-orange-500/65 ring-1 ring-orange-500/35'
                          : 'bg-zinc-500/[0.06] border-white/[0.08] hover:border-orange-500/40 hover:bg-zinc-500/[0.1]'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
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
                        <span className={`text-xs font-medium truncate ${isSelected ? 'text-white' : 'text-slate-200'}`} title={opt.text}>
                          {opt.text}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-mono font-bold text-white tabular-nums min-w-[1.25rem] text-right">
                          {opt.vote_count}
                        </span>
                        <span className={`text-[11px] font-mono font-bold tabular-nums min-w-[3.4rem] text-center px-1.5 py-0.5 rounded-md bg-slate-900 border ${grad.border} ${grad.text}`}>
                          {opt.percentage}%
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </Card>
          </div>

          {/* Option Wise Breakdown with Gradient Progress Bars & Badges */}
          <Card className="p-6 bg-gradient-to-br from-[#0c1636]/95 via-[#0a122c]/95 to-[#15113a]/95 border-blue-400/20">
            <div className="flex items-center justify-between mb-5">
              <div>
                <h3 className="text-base font-bold text-white">Detailed Options Breakdown</h3>
                <p className="text-xs text-slate-400">Visual share and voter count progression for each candidate option</p>
              </div>
              <div className="px-3 py-1 rounded-full bg-blue-500/15 border border-blue-400/25 text-xs text-sky-300 font-mono font-bold whitespace-nowrap shrink-0">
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
                        ? 'bg-blue-500/15 border-blue-400/60 ring-1 ring-blue-400/35'
                        : 'bg-slate-950/55 border-blue-400/15 hover:border-blue-400/40'
                    }`}
                  >
                    <div className="flex items-center justify-between text-sm">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-6 h-6 rounded-lg text-xs font-black flex items-center justify-center font-mono shrink-0 ${
                            isLeader
                              ? isTie
                                ? 'bg-sky-400/20 text-sky-300 border border-sky-400/40'
                                : 'bg-amber-400/20 text-amber-300 border border-amber-400/40'
                              : idx === 1 && opt.vote_count > 0
                              ? 'bg-slate-300/20 text-slate-200 border border-slate-300/40'
                              : idx === 2 && opt.vote_count > 0
                              ? 'bg-amber-700/20 text-amber-500 border border-amber-700/40'
                              : 'bg-slate-800 text-slate-400'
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
                        <span className="font-bold text-white truncate">{opt.text}</span>
                        {isLeader && (
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              isTie
                                ? 'bg-sky-400/10 text-sky-400 border-sky-400/20'
                                : 'bg-amber-400/10 text-amber-400 border-amber-400/20'
                            }`}
                          >
                            {isTie ? 'Leading' : 'Winning'}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono text-xs text-slate-300">
                          <strong className="text-white font-bold">{opt.vote_count}</strong> {opt.vote_count === 1 ? 'vote' : 'votes'}
                        </span>
                        <span className={`font-mono text-xs font-bold px-2 py-0.5 rounded-md bg-slate-900 border ${grad.border} ${grad.text}`}>
                          {opt.percentage}%
                        </span>
                      </div>
                    </div>

                    <div className="w-full bg-[#060d24] rounded-full h-3 overflow-hidden border border-blue-400/15 p-0.5">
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
          <Card className="p-6 space-y-5 bg-gradient-to-br from-[#0c1636]/95 via-[#0a122c]/95 to-[#15113a]/95 border-blue-400/20">
            {/* Header & Controls */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2.5 flex-wrap">
                  <div className="p-1.5 rounded-lg bg-amber-500/14 text-amber-400 border border-amber-500/25">
                    <Users className="w-4 h-4" />
                  </div>
                  <span>Employee Voter Records & Selections</span>
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-zinc-500/[0.1] border border-white/[0.1] text-zinc-200 font-semibold font-mono whitespace-nowrap shrink-0">
                    {filteredVoters.length} {filteredVoters.length === 1 ? 'record' : 'records'}
                  </span>
                </h3>
                <p className="text-xs text-slate-400 mt-1 pl-9">
                  Detailed roster of employees who voted in this poll and their recorded choices
                </p>
              </div>

              {/* Recorded Selection Filter Dropdown + Search */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full lg:w-auto">
                <div className="relative w-full sm:w-56">
                  <Filter className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-2.5 pointer-events-none" />
                  <select
                    value={effectiveSelectionFilter}
                    onChange={(e) => setSelectionFilter(e.target.value)}
                    aria-label="Filter by recorded selection"
                    style={{ appearance: 'none', WebkitAppearance: 'none', backgroundImage: 'none' }}
                    className="v32-input w-full pl-8 pr-8 py-2 bg-[#121316] border border-white/[0.09] rounded-xl text-xs text-zinc-200 focus:outline-none focus:border-orange-500/60 focus:ring-2 focus:ring-orange-500/20 transition-all appearance-none cursor-pointer"
                  >
                    <option value="all">All Recorded Selections</option>
                    {recordedSelectionOptions.map((opt) => (
                      <option key={opt.label} value={opt.label}>
                        {opt.label} ({opt.count})
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-zinc-400 absolute right-2.5 top-2.5 pointer-events-none" />
                </div>

                {/* Search voter */}
                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    placeholder="Search voter, ID, or selection..."
                    value={voterSearch}
                    onChange={(e) => setVoterSearch(e.target.value)}
                    className="w-full pl-9 pr-8 py-2 bg-slate-950/75 border border-blue-400/20 rounded-xl text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-blue-400/60 focus:ring-2 focus:ring-blue-500/25 transition-all"
                  />
                  {voterSearch && (
                    <button
                      onClick={() => setVoterSearch('')}
                      className="absolute right-2.5 top-2 text-slate-400 hover:text-white text-xs px-1"
                      title="Clear search"
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>
            </div>

            {(!results.voters || results.voters.length === 0) ? (
              <div className="p-12 text-center text-xs text-slate-500 bg-slate-950/40 rounded-xl border border-slate-800/50">
                <Users className="w-8 h-8 text-slate-600 mx-auto mb-2 opacity-50" />
                No individual voter records found for this poll.
              </div>
            ) : filteredVoters.length === 0 ? (
              <div className="p-12 text-center text-xs text-slate-400 bg-slate-950/40 rounded-xl border border-slate-800/50 space-y-2.5">
                <p>No voter records match your current search or recorded selection filter.</p>
                <button
                  type="button"
                  onClick={() => {
                    setVoterSearch('');
                    setSelectionFilter('all');
                  }}
                  className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium cursor-pointer transition-colors"
                >
                  Clear Filters
                </button>
              </div>
            ) : (
              <>
                {/* Mobile Card Stack (< md) */}
                <div className="md:hidden space-y-2.5">
                  {paginatedVoters.map((voter) => (
                    <div
                      key={voter.employee_pk}
                      className="rounded-xl border border-white/[0.08] bg-zinc-500/[0.04] p-3.5 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#fb923c] to-[#ea580c] flex items-center justify-center text-xs font-bold text-white shrink-0 keep-white">
                            {(voter.employee_name || 'E').charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-white truncate">{voter.employee_name}</p>
                            <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-mono">
                              <span className="text-amber-400">{voter.employee_id}</span>
                              {voter.mobile_number && <span>· {voter.mobile_number}</span>}
                            </div>
                          </div>
                        </div>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleOpenResetModal(voter)}
                          className="h-7 px-2.5 text-[11px] text-amber-400 border-amber-500/30 gap-1 shrink-0"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Reset</span>
                        </Button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {voter.selections.map((sel, sIdx) => {
                          const token = getSelectionChartToken(sel);
                          return (
                            <span
                              key={sIdx}
                              style={getSelectionChipStyle(sel)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border"
                            >
                              <CheckCircle2 className="w-3 h-3 shrink-0" style={{ color: token.start }} />
                              <span>{sel}</span>
                            </span>
                          );
                        })}
                      </div>
                      <div className="flex items-center gap-1.5 text-[10.5px] font-mono text-slate-400">
                        <Clock className="w-3 h-3 shrink-0" />
                        <span>{formatIndiaDateTime(voter.voted_at, true)}</span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop Table (md:+) */}
                <div className="hidden md:block overflow-x-auto rounded-xl border border-blue-400/15 shadow-inner bg-[#060d24]/60">
                <table className="w-full text-left text-xs text-slate-300">
                  <thead className="uppercase bg-[#08112b]/95 text-slate-400 border-b border-blue-400/15 text-[11px] font-semibold tracking-wider">
                    <tr>
                      <th className="px-5 py-3.5">Employee ID</th>
                      <th className="px-5 py-3.5">Voter Name</th>
                      <th className="px-5 py-3.5">Recorded Selection(s)</th>
                      <th className="px-5 py-3.5">Voted Timestamp (IST)</th>
                      <th className="px-5 py-3.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-blue-400/10">
                    {paginatedVoters.map((voter) => (
                      <tr key={voter.employee_pk} className="hover:bg-blue-500/[0.06] transition-colors group">
                        {/* Employee ID */}
                        <td className="px-5 py-3.5 font-mono text-xs">
                          <span className="font-semibold text-amber-400 bg-amber-500/12 border border-amber-500/25 px-2.5 py-1 rounded-md inline-block">
                            {voter.employee_id}
                          </span>
                        </td>

                        {/* Voter Name & Details */}
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-2.5">
                            <div className="w-7 h-7 rounded-full bg-gradient-to-br from-[#fb923c] to-[#ea580c] flex items-center justify-center text-[11px] font-bold text-white shadow-sm keep-white shrink-0">
                              {(voter.employee_name || 'E').charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <div className="font-semibold text-white group-hover:text-orange-400 transition-colors">
                                {voter.employee_name}
                              </div>
                              {voter.mobile_number && (
                                <div className="text-[10px] text-slate-400 font-mono">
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
                                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-amber-500/12 border border-amber-500/30 text-amber-400"
                                  >
                                    <Lock className="w-3 h-3" />
                                    <span>{sel}</span>
                                  </span>
                                );
                              }

                              if (isRating) {
                                return (
                                  <span
                                    key={sIdx}
                                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-amber-500/15 border border-amber-500/30 text-amber-400"
                                  >
                                    <Star className="w-3 h-3 fill-amber-400/30" />
                                    <span>{sel}</span>
                                  </span>
                                );
                              }

                              const token = getSelectionChartToken(sel);
                              return (
                                <span
                                  key={sIdx}
                                  style={getSelectionChipStyle(sel)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" style={{ color: token.start }} />
                                  <span>{sel}</span>
                                </span>
                              );
                            })}
                          </div>
                        </td>

                        {/* Voted Timestamp (IST) */}
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5 font-mono text-[11px] text-slate-300 bg-slate-950/60 px-2.5 py-1 rounded-md border border-slate-800">
                            <Clock className="w-3 h-3 text-slate-400 shrink-0" />
                            <span>{formatIndiaDateTime(voter.voted_at, true)}</span>
                          </div>
                        </td>

                        {/* Action */}
                        <td className="px-5 py-3.5 text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleOpenResetModal(voter)}
                            className="gap-1.5 text-xs text-amber-400 border-amber-500/30 hover:bg-amber-500/15 hover:border-amber-500/50 hover:text-amber-300 transition-all shadow-sm active:scale-95 whitespace-nowrap shrink-0"
                            title="Reset this employee's vote to allow re-submission"
                          >
                            <RotateCcw className="w-3 h-3 shrink-0" />
                            <span className="whitespace-nowrap">Re-submit</span>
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
          <Card className="p-6 space-y-5 bg-gradient-to-br from-[#0c1636]/95 via-[#0a122c]/95 to-[#15113a]/95 border-blue-400/20">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2.5 flex-wrap">
                  <div className="p-1.5 rounded-lg bg-amber-500/15 text-amber-400 border border-amber-400/25">
                    <Clock className="w-4 h-4" />
                  </div>
                  <span>Remaining Voters List</span>
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-slate-950/75 border border-blue-400/20 text-slate-200 font-semibold font-mono whitespace-nowrap shrink-0">
                    {Array.isArray(results.remaining_voters)
                      ? `${filteredRemainingVoters.length} ${filteredRemainingVoters.length === 1 ? 'record' : 'records'}`
                      : `${Math.max(0, (results.total_eligible || 0) - (results.total_participants || 0))} pending (backend sync required)`}
                  </span>
                </h3>
                <p className="text-xs text-slate-400 mt-1 pl-9">
                  Eligible employees who have not yet voted in this poll
                </p>
              </div>

              {/* Search remaining voter */}
              <div className="relative w-full sm:w-72">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Search voter, ID, or status..."
                  value={remainingSearch}
                  onChange={(e) => setRemainingSearch(e.target.value)}
                  className="w-full pl-9 pr-8 py-2 bg-slate-950/75 border border-blue-400/20 rounded-xl text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-blue-400/60 focus:ring-2 focus:ring-blue-500/25 transition-all"
                />
                {remainingSearch && (
                  <button
                    onClick={() => setRemainingSearch('')}
                    className="absolute right-2.5 top-2 text-slate-400 hover:text-white text-xs px-1"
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
              <div className="p-10 text-center text-xs text-emerald-400/90 bg-slate-950/40 rounded-xl border border-slate-800/50 flex flex-col items-center gap-2">
                <CheckCircle2 className="w-6 h-6 text-emerald-400" />
                <span>All eligible employees have submitted their ballots for this poll.</span>
              </div>
            ) : filteredRemainingVoters.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500 bg-slate-950/40 rounded-xl border border-slate-800/50">
                No remaining voters match &ldquo;{remainingSearch}&rdquo;.
              </div>
            ) : (
              <>
                {/* Mobile Card Stack (< md) */}
                <div className="md:hidden space-y-2.5">
                  {paginatedRemainingVoters.map((rem) => (
                    <div
                      key={rem.employee_id}
                      className="rounded-xl border border-white/[0.08] bg-zinc-500/[0.04] p-3 flex items-center justify-between gap-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#fb923c] to-[#ea580c] text-white keep-white font-bold flex items-center justify-center text-xs shrink-0">
                          {rem.employee_name?.charAt(0)?.toUpperCase() || '?'}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-white truncate">{rem.employee_name}</div>
                          <div className="text-[11px] font-mono text-slate-400 truncate">
                            <span className="text-amber-400">{rem.employee_id}</span>
                            {rem.mobile_number ? ` · ${rem.mobile_number}` : ''}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10.5px] font-semibold shrink-0 ${
                          rem.is_active
                            ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                            : 'bg-red-500/10 border-red-500/20 text-red-400'
                        }`}
                      >
                        {rem.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Desktop Table (md:+) */}
                <div className="hidden md:block overflow-x-auto rounded-xl border border-blue-400/15 bg-[#060d24]/60">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-blue-400/15 bg-[#08112b]/95 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        <th className="py-3.5 px-4">Employee ID</th>
                        <th className="py-3.5 px-4">Voter Name</th>
                        <th className="py-3.5 px-4">Status</th>
                        <th className="py-3.5 px-4">Last Login Date &amp; Time (IST)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-blue-400/10 text-xs">
                      {paginatedRemainingVoters.map((rem) => (
                        <tr
                          key={rem.employee_id}
                          className="hover:bg-blue-500/[0.06] transition-colors"
                        >
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-amber-500/12 border border-amber-500/25 text-amber-400 font-mono text-xs font-semibold">
                              {rem.employee_id}
                            </span>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-3">
                              <div className="w-7 h-7 rounded-full bg-gradient-to-br from-[#fb923c] to-[#ea580c] text-white keep-white font-bold flex items-center justify-center text-xs shrink-0">
                                {rem.employee_name?.charAt(0)?.toUpperCase() || '?'}
                              </div>
                              <div>
                                <div className="font-semibold text-white">{rem.employee_name}</div>
                                {rem.mobile_number && (
                                  <div className="text-[11px] text-slate-400 font-mono">{rem.mobile_number}</div>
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
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-900/80 border border-slate-800 text-xs text-slate-300 font-mono">
                                <Clock className="w-3.5 h-3.5 text-slate-400" />
                                {formatIndiaDateTime(rem.last_login, true)}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-900/50 border border-slate-800/70 text-xs text-slate-500 italic">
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
          <div className="space-y-4 text-xs sm:text-sm text-slate-300 leading-relaxed">
            <p>
              Are you sure you want to allow <span className="font-bold text-white">{selectedVoterForReset.employee_name}</span> (<span className="text-blue-400 font-mono">{selectedVoterForReset.employee_id}</span>) to re-submit their vote for this poll?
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

            <div className="pt-2 flex justify-end gap-2 border-t border-slate-800">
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
