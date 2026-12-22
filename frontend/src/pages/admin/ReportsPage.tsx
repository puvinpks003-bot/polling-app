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
    pollApi.list()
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
    return <PollLoadingScreen fullScreen={false} subtitle="Preparing exportable reports..." />;
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div>
        <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-[#0b241e] dark:text-white">
          Reports &amp;{' '}
          <span
            className="italic font-semibold text-[#1c7c5c] dark:text-[#b8fee6]"
            style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
          >
            Data Exports
          </span>
        </h1>
        <p className="text-xs sm:text-sm text-[#546d64] dark:text-[#8eb0a5] mt-0.5">
          Download comprehensive Excel spreadsheets and PDF audit summaries of organizational polling results
        </p>
      </div>

      {successMsg && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 dark:bg-emerald-500/10 dark:border-emerald-500/20 rounded-xl text-xs text-emerald-800 dark:text-emerald-300 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
          <button onClick={() => setSuccessMsg(null)} className="font-bold cursor-pointer">✕</button>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 dark:bg-rose-500/10 dark:border-rose-500/20 rounded-xl text-xs text-rose-800 dark:text-rose-300 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button onClick={() => setErrorMsg(null)} className="font-bold cursor-pointer">✕</button>
        </div>
      )}

      {/* Primary System Report Hero */}
      <div className="relative overflow-hidden rounded-[26px] forest-hero p-6 text-white">
        <div className="pointer-events-none absolute -top-20 right-12 w-56 h-56 rounded-full bg-[#b8fee6]/12 blur-3xl" />
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <span className="inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#b8fee6]/16 text-[#b8fee6] border border-[#b8fee6]/25">
              SYSTEM WIDE
            </span>
            <h3 className="text-lg sm:text-xl font-black text-white">Full SG ONE Comprehensive Overview</h3>
            <p className="text-xs text-[#bdd8cf]">
              Includes total active and inactive employees, total polls, overall participation rates, and department counts.
            </p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              onClick={() => handleDownload(undefined, 'excel')}
              disabled={downloadingKey === 'master-excel'}
              className="inline-flex items-center justify-center px-4 py-2.5 bg-[#f4be96] hover:bg-[#f7cda9] disabled:opacity-60 text-[#0c261f] rounded-full text-xs font-extrabold gap-2 transition-all cursor-pointer"
            >
              {downloadingKey === 'master-excel' ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileSpreadsheet className="w-4 h-4" />}
              <span>Master Excel</span>
            </button>
            <button
              onClick={() => handleDownload(undefined, 'pdf')}
              disabled={downloadingKey === 'master-pdf'}
              className="inline-flex items-center justify-center px-4 py-2.5 bg-white/[0.1] hover:bg-white/[0.16] border border-[#b8fee6]/22 disabled:opacity-60 text-white rounded-full text-xs font-bold gap-1.5 transition-all cursor-pointer"
            >
              {downloadingKey === 'master-pdf' ? <Loader2 className="w-4 h-4 animate-spin text-[#f4be96]" /> : <FileText className="w-4 h-4 text-[#f4be96]" />}
              <span>Master PDF</span>
            </button>
          </div>
        </div>
      </div>

      {/* Individual Poll Reports */}
      <Card className="p-6 space-y-4">
        <div>
          <h3 className="text-base font-extrabold text-[#0b241e] dark:text-white">Individual Poll Result Exports</h3>
          <p className="text-xs text-[#546d64] dark:text-[#8eb0a5] mt-0.5">
            Export detailed ballot breakdowns, option tallies, and participation percentages
          </p>
        </div>

        <div className="divide-y divide-[#0b241e]/10 dark:divide-[#b8fee6]/12">
          {polls.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#546d64] dark:text-[#8eb0a5]">No polls available to export yet.</p>
          ) : polls.map((poll) => (
            <div key={poll.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <h4 className="text-sm font-bold text-[#0b241e] dark:text-white">{poll.title}</h4>
                  <Badge variant={poll.status === 'active' ? 'emerald' : 'slate'}>{poll.status}</Badge>
                </div>
                <p className="text-xs text-[#546d64] dark:text-[#8eb0a5]">
                  {poll.total_votes || 0} votes cast • {poll.options.length} options • Created {formatIndiaDate(poll.created_at)}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleDownload(poll.id, 'excel')}
                  disabled={downloadingKey === `${poll.id}-excel`}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#eef5f2] hover:bg-[#dcebe5] dark:bg-[#0e2a22] dark:hover:bg-[#163d32] disabled:opacity-60 text-[#0b241e] dark:text-[#e6f5ef] border border-[#0b241e]/10 dark:border-[#b8fee6]/15 rounded-xl text-xs font-semibold transition-all cursor-pointer"
                >
                  {downloadingKey === `${poll.id}-excel` ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1c8a65]" />
                  ) : (
                    <FileSpreadsheet className="w-3.5 h-3.5 text-[#1c8a65] dark:text-[#9ef5d8]" />
                  )}
                  <span>Export XLSX</span>
                </button>
                <button
                  onClick={() => handleDownload(poll.id, 'pdf')}
                  disabled={downloadingKey === `${poll.id}-pdf`}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#eef5f2] hover:bg-[#dcebe5] dark:bg-[#0e2a22] dark:hover:bg-[#163d32] disabled:opacity-60 text-[#0b241e] dark:text-[#e6f5ef] border border-[#0b241e]/10 dark:border-[#b8fee6]/15 rounded-xl text-xs font-semibold transition-all cursor-pointer"
                >
                  {downloadingKey === `${poll.id}-pdf` ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-500" />
                  ) : (
                    <FileText className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                  )}
                  <span>Export PDF</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
};
