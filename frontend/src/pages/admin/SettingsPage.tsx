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
    auditLogApi.list()
      .then((res) => setLogs(res))
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <PollLoadingScreen fullScreen={false} subtitle="Loading security audit trail..." />;
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div>
        <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-[#0b241e] dark:text-white">
          System Settings &amp;{' '}
          <span
            className="italic font-semibold text-[#1c7c5c] dark:text-[#b8fee6]"
            style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
          >
            Security Audit
          </span>
        </h1>
        <p className="text-xs sm:text-sm text-[#546d64] dark:text-[#8eb0a5] mt-0.5">
          Configuration overview, compliance, and tamper-resistant audit logs
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-extrabold text-[#0b241e] dark:text-white">Two User Types</span>
            <div className="w-9 h-9 rounded-xl bg-[#d3eaf6] dark:bg-sky-400/14 border border-[#2c7fa8]/20 flex items-center justify-center text-[#17516e] dark:text-sky-300">
              <ShieldCheck className="w-4 h-4" />
            </div>
          </div>
          <p className="text-xs text-[#546d64] dark:text-[#8eb0a5] leading-relaxed">
            Strict separation: Only Administrator and Employee roles. Self-registration is strictly blocked.
          </p>
        </Card>

        <Card className="p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-extrabold text-[#0b241e] dark:text-white">Anonymous Decoupling</span>
            <div className="w-9 h-9 rounded-xl bg-[#fbe0d2] dark:bg-[#f4be96]/15 border border-[#df8f65]/25 flex items-center justify-center text-[#7c3d1e] dark:text-[#f4be96]">
              <Lock className="w-4 h-4" />
            </div>
          </div>
          <p className="text-xs text-[#546d64] dark:text-[#8eb0a5] leading-relaxed">
            Anonymous ballots store participation tokens independently from answer choices.
          </p>
        </Card>

        <Card className="p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-extrabold text-[#0b241e] dark:text-white">Cryptographic OTP</span>
            <div className="w-9 h-9 rounded-xl bg-[#d8f7ea] dark:bg-[#9ef5d8]/14 border border-[#28a97d]/20 flex items-center justify-center text-[#0e5a42] dark:text-[#9ef5d8]">
              <Database className="w-4 h-4" />
            </div>
          </div>
          <p className="text-xs text-[#546d64] dark:text-[#8eb0a5] leading-relaxed">
            OTPs are hashed with salted SHA-256 before storage, enforcing a 3-attempt limit and 5-min expiry.
          </p>
        </Card>
      </div>

      <Card className="p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-base font-extrabold text-[#0b241e] dark:text-white">System Audit Trail</h3>
            <p className="text-xs text-[#546d64] dark:text-[#8eb0a5]">Timestamped record of administrative actions and voting sessions</p>
          </div>
          <Badge variant="emerald">Immutable Trail</Badge>
        </div>

        {logs.length === 0 ? (
          <p className="text-xs text-[#546d64] dark:text-[#8eb0a5] py-6 text-center">No audit logs recorded yet.</p>
        ) : (
          <>
            <div className="overflow-x-auto rounded-2xl border border-[#0b241e]/10 dark:border-[#b8fee6]/14 bg-white/60 dark:bg-[#061813]/70">
              <table className="w-full text-left text-xs text-[#2c473e] dark:text-[#c7dfd7]">
                <thead className="uppercase bg-[#eaf2ee] dark:bg-[#0c241d] text-[#4c665d] dark:text-[#8eb0a5] border-b border-[#0b241e]/10 dark:border-[#b8fee6]/14">
                  <tr>
                    <th className="px-4 py-3.5">Timestamp (IST)</th>
                    <th className="px-4 py-3.5">Action</th>
                    <th className="px-4 py-3.5">User Role</th>
                    <th className="px-4 py-3.5">Actor</th>
                    <th className="px-4 py-3.5">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#0b241e]/[0.06] dark:divide-[#b8fee6]/[0.08]">
                  {logs
                    .slice((logPage - 1) * LOG_PAGE_SIZE, logPage * LOG_PAGE_SIZE)
                    .map((log) => (
                      <tr key={log.id} className="hover:bg-[#d8f7ea]/35 dark:hover:bg-[#9ef5d8]/[0.05] transition-colors">
                        <td className="px-4 py-3 font-mono text-[#5c756c] dark:text-[#8eb0a5] whitespace-nowrap">
                          {formatIndiaDateTime(log.timestamp, true)}
                        </td>
                        <td className="px-4 py-3 font-semibold">
                          <span className="px-2 py-0.5 rounded-md bg-[#d8f7ea] dark:bg-[#9ef5d8]/12 border border-[#28a97d]/20 text-[#0e5a42] dark:text-[#b8fee6] font-mono text-[10px]">
                            {log.action}
                          </span>
                        </td>
                        <td className="px-4 py-3 capitalize text-[#197a5a] dark:text-[#9ef5d8] font-semibold">
                          {log.user_type}
                        </td>
                        <td className="px-4 py-3 font-semibold text-[#0b241e] dark:text-white">
                          {log.actor_name || 'System'}
                        </td>
                        <td className="px-4 py-3 text-[#5c756c] dark:text-[#8eb0a5] font-mono text-[11px] max-w-xs truncate">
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
