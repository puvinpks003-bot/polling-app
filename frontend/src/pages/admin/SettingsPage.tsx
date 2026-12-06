import React, { useState, useEffect } from 'react';
import { auditLogApi } from '../../lib/api';
import { formatIndiaDateTime } from '../../lib/date';
import { AuditLog } from '../../types';
import { Card, Badge, Pagination, PollLoadingScreen } from '../../components/ui';
import { Settings as SettingsIcon, ShieldCheck, Database, Lock, Clock } from 'lucide-react';

export const SettingsPage: React.FC = () => {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [logPage, setLogPage] = useState(1);
  const LOG_PAGE_SIZE = 10;

  useEffect(() => {
    auditLogApi.list()
      .then(res => setLogs(res))
      .catch(err => console.error(err))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <PollLoadingScreen />;
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div>
        <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
          System Settings &amp;{' '}
          <span className="bg-gradient-to-r from-sky-400 via-blue-400 to-purple-400 bg-clip-text text-transparent">
            Security Audit
          </span>
        </h1>
        <p className="text-xs sm:text-sm text-slate-400 mt-0.5">Configuration overview, compliance, and tamper-resistant audit logs</p>
      </div>

      {/* Security Policies */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="p-5 space-y-2 bg-[#0a132e]/85 border-blue-400/15 hover:border-blue-400/40 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-white">Two User Types</span>
            <div className="w-8 h-8 rounded-lg bg-blue-500/15 border border-blue-400/25 flex items-center justify-center text-sky-400">
              <ShieldCheck className="w-4 h-4" />
            </div>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Strict separation: Only Administrator and Employee roles. Self-registration is strictly blocked.
          </p>
        </Card>

        <Card className="p-5 space-y-2 bg-[#0a132e]/85 border-blue-400/15 hover:border-purple-400/40 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-white">Anonymous Decoupling</span>
            <div className="w-8 h-8 rounded-lg bg-purple-500/15 border border-purple-400/25 flex items-center justify-center text-purple-400">
              <Lock className="w-4 h-4" />
            </div>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Anonymous ballots store participation tokens independently from answer choices.
          </p>
        </Card>

        <Card className="p-5 space-y-2 bg-[#0a132e]/85 border-blue-400/15 hover:border-emerald-400/40 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-white">Cryptographic OTP</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-400/25 flex items-center justify-center text-emerald-400">
              <Database className="w-4 h-4" />
            </div>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            OTPs are hashed with salted SHA-256 before storage, enforcing a 3-attempt limit and 5-min expiry.
          </p>
        </Card>
      </div>

      {/* Audit Log Table */}
      <Card className="p-6 bg-gradient-to-br from-[#0c1636]/95 via-[#0a122c]/95 to-[#15113a]/95 border-blue-400/20">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-base font-bold text-white">System Audit Trail</h3>
            <p className="text-xs text-slate-400">Timestamped record of administrative actions and voting sessions</p>
          </div>
          <Badge variant="blue">Immutable Trail</Badge>
        </div>

        {logs.length === 0 ? (
          <p className="text-xs text-slate-400 py-6 text-center">No audit logs recorded yet.</p>
        ) : (
          <>
            <div className="overflow-x-auto rounded-xl border border-blue-400/15 bg-[#060d24]/60">
            <table className="w-full text-left text-xs text-slate-300">
              <thead className="uppercase bg-[#08112b]/95 text-slate-400 border-b border-blue-400/15">
                <tr>
                  <th className="px-4 py-3.5">Timestamp (IST)</th>
                  <th className="px-4 py-3.5">Action</th>
                  <th className="px-4 py-3.5">User Role</th>
                  <th className="px-4 py-3.5">Actor</th>
                  <th className="px-4 py-3.5">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-blue-400/10">
                {logs
                  .slice((logPage - 1) * LOG_PAGE_SIZE, logPage * LOG_PAGE_SIZE)
                  .map((log) => (
                  <tr key={log.id} className="hover:bg-blue-500/[0.06] transition-colors">
                    <td className="px-4 py-3 font-mono text-slate-400 whitespace-nowrap">
                      {formatIndiaDateTime(log.timestamp, true)}
                    </td>
                    <td className="px-4 py-3 font-semibold text-white">
                      <span className="px-2 py-0.5 rounded-md bg-blue-500/10 border border-blue-400/25 text-sky-300 font-mono text-[10px]">
                        {log.action}
                      </span>
                    </td>
                    <td className="px-4 py-3 capitalize text-sky-400 font-medium">
                      {log.user_type}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-200">
                      {log.actor_name || 'System'}
                    </td>
                    <td className="px-4 py-3 text-slate-400 font-mono text-[11px] max-w-xs truncate">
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
