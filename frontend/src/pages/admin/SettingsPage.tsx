import React, { useState, useEffect } from 'react';
import { auditLogApi } from '../../lib/api';
import { formatIndiaDateTime } from '../../lib/date';
import { AuditLog } from '../../types';
import { Card, Badge, Pagination, PollLoadingScreen } from '../../components/ui';
import { ShieldCheck, Database, Lock } from 'lucide-react';

export const SettingsPage: React.FC = () => {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [logPage, setLogPage] = useState(1);
  const LOG_PAGE_SIZE = 10;

  useEffect(() => {
    auditLogApi
      .list()
      .then((res) => setLogs(res))
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <PollLoadingScreen />;
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-black tracking-tight text-white">Settings &amp; Security Audit</h1>
        <p className="text-xs text-zinc-400 mt-0.5">
          Configuration overview, compliance policies, and tamper-resistant audit logs
        </p>
      </div>

      {/* Security Policies */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="p-5 space-y-2 hover:border-amber-500/35 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-white">Two User Types</span>
            <div className="w-9 h-9 rounded-xl bg-amber-500/14 border border-amber-500/25 flex items-center justify-center text-amber-400">
              <ShieldCheck className="w-4 h-4" />
            </div>
          </div>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Strict separation: Only Administrator and Employee roles. Self-registration is strictly
            blocked.
          </p>
        </Card>

        <Card className="p-5 space-y-2 hover:border-orange-500/35 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-white">Anonymous Decoupling</span>
            <div className="w-9 h-9 rounded-xl bg-orange-500/12 border border-orange-500/25 flex items-center justify-center text-orange-400">
              <Lock className="w-4 h-4" />
            </div>
          </div>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Anonymous ballots store participation tokens independently from answer choices.
          </p>
        </Card>

        <Card className="p-5 space-y-2 hover:border-emerald-500/35 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-white">Cryptographic OTP</span>
            <div className="w-9 h-9 rounded-xl bg-emerald-500/12 border border-emerald-500/25 flex items-center justify-center text-emerald-400">
              <Database className="w-4 h-4" />
            </div>
          </div>
          <p className="text-xs text-zinc-400 leading-relaxed">
            OTPs are hashed with salted SHA-256 before storage, enforcing a 3-attempt limit and
            5-min expiry.
          </p>
        </Card>
      </div>

      {/* Audit Log Table */}
      <Card className="p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
          <div>
            <h3 className="text-[15px] font-bold text-white">System Audit Trail</h3>
            <p className="text-xs text-zinc-400">
              Timestamped record of administrative actions and voting sessions
            </p>
          </div>
          <Badge variant="amber">Immutable Trail</Badge>
        </div>

        {logs.length === 0 ? (
          <p className="text-xs text-zinc-400 py-6 text-center">No audit logs recorded yet.</p>
        ) : (
          <>
            {/* Mobile Card Stack (< md) */}
            <div className="md:hidden space-y-2.5">
              {logs
                .slice((logPage - 1) * LOG_PAGE_SIZE, logPage * LOG_PAGE_SIZE)
                .map((log) => (
                  <div
                    key={log.id}
                    className="rounded-xl border border-white/[0.08] bg-zinc-500/[0.04] p-3 space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded-md bg-amber-500/12 border border-amber-500/25 text-amber-400 font-mono text-[10px] font-semibold">
                        {log.action}
                      </span>
                      <span className="capitalize text-orange-400 font-semibold text-[11px]">
                        {log.user_type}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-semibold text-white">{log.actor_name || 'System'}</span>
                      <span className="font-mono text-zinc-400">{formatIndiaDateTime(log.timestamp, true)}</span>
                    </div>
                    <p className="font-mono text-[10.5px] text-zinc-400 break-all line-clamp-2">
                      {JSON.stringify(log.details)}
                    </p>
                  </div>
                ))}
            </div>

            {/* Desktop Table (md:+) */}
            <div className="hidden md:block overflow-x-auto rounded-xl border border-white/[0.07] bg-zinc-500/[0.03]">
              <table className="w-full text-left text-xs text-zinc-300">
                <thead className="uppercase bg-zinc-500/[0.08] text-zinc-400 border-b border-white/[0.07]">
                  <tr>
                    <th className="px-4 py-3">Timestamp (IST)</th>
                    <th className="px-4 py-3">Action</th>
                    <th className="px-4 py-3">User Role</th>
                    <th className="px-4 py-3">Actor</th>
                    <th className="px-4 py-3">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {logs
                    .slice((logPage - 1) * LOG_PAGE_SIZE, logPage * LOG_PAGE_SIZE)
                    .map((log) => (
                      <tr key={log.id} className="hover:bg-orange-500/[0.05] transition-colors">
                        <td className="px-4 py-3 font-mono text-zinc-400 whitespace-nowrap">
                          {formatIndiaDateTime(log.timestamp, true)}
                        </td>
                        <td className="px-4 py-3 font-semibold text-white">
                          <span className="px-2 py-0.5 rounded-md bg-amber-500/12 border border-amber-500/25 text-amber-400 font-mono text-[10px]">
                            {log.action}
                          </span>
                        </td>
                        <td className="px-4 py-3 capitalize text-orange-400 font-medium">
                          {log.user_type}
                        </td>
                        <td className="px-4 py-3 font-medium text-zinc-200">
                          {log.actor_name || 'System'}
                        </td>
                        <td className="px-4 py-3 text-zinc-400 font-mono text-[11px] max-w-xs truncate">
                          {JSON.stringify(log.details)}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>

            <Pagination
              currentPage={logPage}
              totalItems={logs.length}
              pageSize={LOG_PAGE_SIZE}
              onPageChange={setLogPage}
              itemLabel="logs"
            />
          </>
        )}
      </Card>
    </div>
  );
};
