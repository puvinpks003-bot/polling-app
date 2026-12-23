import React, { useState, useEffect } from 'react';
import { pollApi, analyticsApi } from '../../lib/api';
import { formatIndiaDate } from '../../lib/date';
import { Poll } from '../../types';
import { Card, Badge, PollLoadingScreen } from '../../components/ui';
import { FileSpreadsheet, FileText, CheckCircle2, Loader2, AlertCircle } from 'lucide-react';

export const ReportsPage: React.FC = () => {
  const [polls, setPolls] = useState<Poll[]>([]);
  const [loading, setLoading] = useState(true);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    pollApi
      .list()
      .then((res) => setPolls(res))
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, []);

  const handleDownload = async (pollId?: number, format: 'excel' | 'pdf' = 'excel') => {
    const key = `${pollId ?? 'master'}-${format}`;
    setErrorMsg(null);
    setSuccessMsg(null);
    setDownloadingKey(key);
    try {
      await analyticsApi.downloadReport(pollId, format);
      setSuccessMsg(`Report successfully downloaded as ${format.toUpperCase()}.`);
    } catch (err: any) {
      console.error('Export error:', err);
      setErrorMsg(
        err.response?.data?.error ||
          `Failed to download ${format.toUpperCase()} report. Please ensure you are logged in as admin.`
      );
    } finally {
      setDownloadingKey(null);
    }
  };

  if (loading) {
    return <PollLoadingScreen />;
  }

  return (
    <div className="space-y-4 max-w-5xl">
      <div>
        <h1 className="text-2xl font-black tracking-tight text-white">Reports &amp; Exports</h1>
        <p className="text-xs text-zinc-400 mt-0.5">
          Download Excel spreadsheets and PDF audit summaries of organizational polling results
        </p>
      </div>

      {successMsg && (
        <div className="p-3 bg-emerald-500/10 border border-emerald-500/25 rounded-xl text-xs text-emerald-400 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
          <button
            onClick={() => setSuccessMsg(null)}
            className="text-emerald-300 hover:text-white text-xs cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="p-3 bg-rose-500/10 border border-rose-500/25 rounded-xl text-xs text-rose-400 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            onClick={() => setErrorMsg(null)}
            className="text-rose-300 hover:text-white text-xs cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Primary System Report */}
      <Card className="p-5 sm:p-6 border-orange-500/25">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <Badge variant="amber">SYSTEM WIDE</Badge>
            <h3 className="text-lg font-black text-white">Full SG ONE Comprehensive Overview</h3>
            <p className="text-xs text-zinc-400">
              Includes active and inactive employees, total polls, overall participation rates, and
              department counts.
            </p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              onClick={() => handleDownload(undefined, 'excel')}
              disabled={downloadingKey === 'master-excel'}
              className="inline-flex items-center justify-center px-4 py-2.5 bg-gradient-to-b from-[#fb923c] to-[#ea580c] hover:from-[#fdba74] hover:to-[#f97316] disabled:opacity-60 text-white rounded-xl text-xs font-bold gap-2 shadow-[0_6px_18px_rgba(234,88,12,0.32)] transition-all cursor-pointer keep-white"
            >
              {downloadingKey === 'master-excel' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileSpreadsheet className="w-4 h-4" />
              )}
              <span>Master Excel</span>
            </button>
            <button
              onClick={() => handleDownload(undefined, 'pdf')}
              disabled={downloadingKey === 'master-pdf'}
              className="v32-btn-secondary inline-flex items-center justify-center px-4 py-2.5 bg-[#24252a] hover:bg-[#2d2f35] border border-white/[0.1] disabled:opacity-60 text-zinc-100 rounded-xl text-xs font-bold gap-1.5 transition-all cursor-pointer"
            >
              {downloadingKey === 'master-pdf' ? (
                <Loader2 className="w-4 h-4 animate-spin text-rose-400" />
              ) : (
                <FileText className="w-4 h-4 text-rose-400" />
              )}
              <span>Master PDF</span>
            </button>
          </div>
        </div>
      </Card>

      {/* Individual Poll Reports */}
      <Card className="p-5 sm:p-6 space-y-4">
        <div>
          <h3 className="text-[15px] font-bold text-white">Individual Poll Result Exports</h3>
          <p className="text-xs text-zinc-400 mt-0.5">
            Export detailed ballot breakdowns, option tallies, and participation percentages
          </p>
        </div>

        <div className="divide-y divide-white/[0.06]">
          {polls.length === 0 ? (
            <p className="py-6 text-center text-xs text-zinc-400">
              No polls available to export yet.
            </p>
          ) : (
            polls.map((poll) => (
              <div
                key={poll.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className="text-sm font-bold text-white">{poll.title}</h4>
                    <Badge
                      variant={
                        poll.status === 'active'
                          ? 'emerald'
                          : poll.status === 'scheduled'
                          ? 'amber'
                          : 'slate'
                      }
                    >
                      {poll.status}
                    </Badge>
                  </div>
                  <p className="text-xs text-zinc-400">
                    {poll.total_votes || 0} votes cast · {poll.options.length} options · Created{' '}
                    {formatIndiaDate(poll.created_at)}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleDownload(poll.id, 'excel')}
                    disabled={downloadingKey === `${poll.id}-excel`}
                    className="v32-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#24252a] hover:bg-[#2d2f35] disabled:opacity-60 text-zinc-200 border border-white/[0.09] hover:border-emerald-500/40 rounded-xl text-xs font-semibold transition-all cursor-pointer"
                  >
                    {downloadingKey === `${poll.id}-excel` ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-400" />
                    ) : (
                      <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                    )}
                    <span>XLSX</span>
                  </button>
                  <button
                    onClick={() => handleDownload(poll.id, 'pdf')}
                    disabled={downloadingKey === `${poll.id}-pdf`}
                    className="v32-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#24252a] hover:bg-[#2d2f35] disabled:opacity-60 text-zinc-200 border border-white/[0.09] hover:border-rose-500/40 rounded-xl text-xs font-semibold transition-all cursor-pointer"
                  >
                    {downloadingKey === `${poll.id}-pdf` ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-400" />
                    ) : (
                      <FileText className="w-3.5 h-3.5 text-rose-400" />
                    )}
                    <span>PDF</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </Card>
    </div>
  );
};
