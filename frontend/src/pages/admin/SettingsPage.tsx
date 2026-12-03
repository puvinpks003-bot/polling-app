import React, { useState, useEffect, useCallback } from 'react';
import { adminAccountApi, auditLogApi, authApi, securityAlertApi } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { formatIndiaDateTime } from '../../lib/date';
import { AdminAccount, AdminUser, AuditLog, SecurityAlert, UserSession } from '../../types';
import { Button, Card, Badge, Input, Skeleton, Pagination } from '../../components/ui';
import {
  ShieldCheck, Database, Lock, KeyRound, Laptop, AlertTriangle,
  LogOut, CheckCircle2, RefreshCw, ShieldAlert, Search, UserPlus, Crown
} from 'lucide-react';

export const SettingsPage: React.FC = () => {
  const { user, logoutAll, refreshProfile } = useAuth();
  const adminUser = user as AdminUser | null;
  const isSuperAdmin = Boolean(adminUser?.is_super_admin || adminUser?.admin_role === 'super_admin');

  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [sessions, setSessions] = useState<UserSession[]>([]);
  const [alerts, setAlerts] = useState<SecurityAlert[]>([]);
  const [adminAccounts, setAdminAccounts] = useState<AdminAccount[]>([]);
  const [loading, setLoading] = useState(true);

  // Admin / Super Admin account creation state
  const [showCreateAdmin, setShowCreateAdmin] = useState(false);
  const [newAdminUsername, setNewAdminUsername] = useState('');
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminMobile, setNewAdminMobile] = useState('');
  const [newAdminDesignation, setNewAdminDesignation] = useState('');
  const [newAdminPassword, setNewAdminPassword] = useState('');
  const [newAdminRole, setNewAdminRole] = useState<'super_admin' | 'poll_admin'>('super_admin');
  const [adminFeedback, setAdminFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [adminBusy, setAdminBusy] = useState(false);
  const [logPage, setLogPage] = useState(1);
  const LOG_PAGE_SIZE = 10;

  // Audit Log filter & chain verification state
  const [logSearch, setLogSearch] = useState('');
  const [logStatusFilter, setLogStatusFilter] = useState('');
  const [chainResult, setChainResult] = useState<{
    valid: boolean;
    checked_records: number;
    first_broken_id: number | null;
  } | null>(null);
  const [verifyingChain, setVerifyingChain] = useState(false);

  // MFA enrollment state
  const [mfaSetupData, setMfaSetupData] = useState<{
    secret: string;
    provisioning_uri: string;
  } | null>(null);
  const [mfaOtpInput, setMfaOtpInput] = useState('');
  const [mfaDisablePassword, setMfaDisablePassword] = useState('');
  const [mfaDisableCode, setMfaDisableCode] = useState('');
  const [mfaFeedback, setMfaFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [mfaBusy, setMfaBusy] = useState(false);

  const loadSecurityData = useCallback(async () => {
    setLoading(true);
    try {
      const [logRes, sessionRes, alertRes, adminsRes] = await Promise.all([
        auditLogApi.list({
          ...(logSearch.trim() ? { search: logSearch.trim() } : {}),
          ...(logStatusFilter ? { status: logStatusFilter } : {}),
        }),
        authApi.getSessions().catch(() => []),
        securityAlertApi.list().catch(() => []),
        isSuperAdmin ? adminAccountApi.list().catch(() => []) : Promise.resolve([]),
      ]);
      setLogs(logRes);
      setSessions(sessionRes);
      setAlerts(alertRes);
      setAdminAccounts(adminsRes);
      setLogPage(1);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [logSearch, logStatusFilter, isSuperAdmin]);

  const handleCreateAdminAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminFeedback(null);
    setAdminBusy(true);
    try {
      const created = await adminAccountApi.create({
        username: newAdminUsername.trim() || undefined,
        full_name: newAdminName.trim(),
        email: newAdminEmail.trim(),
        mobile_number: newAdminMobile.trim() || undefined,
        designation: newAdminDesignation.trim() || 'System Governance',
        password: newAdminPassword,
        admin_role: newAdminRole,
      });
      setAdminAccounts((prev) => [created, ...prev]);
      setShowCreateAdmin(false);
      setNewAdminUsername('');
      setNewAdminName('');
      setNewAdminEmail('');
      setNewAdminMobile('');
      setNewAdminDesignation('');
      setNewAdminPassword('');
      setAdminFeedback({
        type: 'ok',
        text: `${created.admin_role === 'super_admin' ? 'Super Admin' : 'Poll Admin'} '${created.username}' created successfully.`,
      });
    } catch (err: any) {
      setAdminFeedback({
        type: 'err',
        text: err.response?.data?.error || 'Failed to create administrator account.',
      });
    } finally {
      setAdminBusy(false);
    }
  };

  const handleChangeAdminRole = async (acc: AdminAccount) => {
    setAdminFeedback(null);
    const nextRole = acc.admin_role === 'super_admin' ? 'poll_admin' : 'super_admin';
    try {
      const updated = await adminAccountApi.updateRole(acc.id, nextRole);
      setAdminAccounts((prev) => prev.map((a) => (a.id === acc.id ? updated : a)));
      setAdminFeedback({
        type: 'ok',
        text: `Updated '${acc.username}' role to ${nextRole === 'super_admin' ? 'Super Admin' : 'Poll Admin'}.`,
      });
    } catch (err: any) {
      setAdminFeedback({
        type: 'err',
        text: err.response?.data?.error || 'Failed to update administrator role.',
      });
    }
  };

  const handleToggleAdminStatus = async (acc: AdminAccount) => {
    setAdminFeedback(null);
    try {
      const updated = await adminAccountApi.toggleStatus(acc.id, !acc.is_active);
      setAdminAccounts((prev) => prev.map((a) => (a.id === acc.id ? updated : a)));
      setAdminFeedback({
        type: 'ok',
        text: `'${acc.username}' is now ${updated.is_active ? 'active' : 'inactive'}.`,
      });
    } catch (err: any) {
      setAdminFeedback({
        type: 'err',
        text: err.response?.data?.error || 'Failed to update administrator status.',
      });
    }
  };

  useEffect(() => {
    loadSecurityData();
  }, [loadSecurityData]);

  const handleVerifyChain = async () => {
    setVerifyingChain(true);
    try {
      const res = await auditLogApi.verifyChain();
      setChainResult(res);
    } catch (err) {
      console.error(err);
    } finally {
      setVerifyingChain(false);
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    try {
      await authApi.revokeSession(sessionId);
      const updated = await authApi.getSessions();
      setSessions(updated);
    } catch (err) {
      console.error(err);
    }
  };

  const handleResolveAlert = async (alertId: number) => {
    try {
      await securityAlertApi.resolve(alertId);
      const updated = await securityAlertApi.list();
      setAlerts(updated);
    } catch (err) {
      console.error(err);
    }
  };

  const handleStartMfaSetup = async () => {
    setMfaFeedback(null);
    setMfaBusy(true);
    try {
      const data = await authApi.setupMfa();
      setMfaSetupData({ secret: data.secret, provisioning_uri: data.provisioning_uri });
    } catch (err: any) {
      setMfaFeedback({ type: 'err', text: err.response?.data?.error || 'Could not initialize MFA setup.' });
    } finally {
      setMfaBusy(false);
    }
  };

  const handleConfirmMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    setMfaFeedback(null);
    setMfaBusy(true);
    try {
      const res = await authApi.verifyMfa(mfaOtpInput.trim());
      setMfaSetupData(null);
      setMfaOtpInput('');
      setMfaFeedback({ type: 'ok', text: res.message || 'MFA enabled.' });
      await refreshProfile();
    } catch (err: any) {
      setMfaFeedback({ type: 'err', text: err.response?.data?.error || 'Invalid MFA verification code.' });
    } finally {
      setMfaBusy(false);
    }
  };

  const handleDisableMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    setMfaFeedback(null);
    setMfaBusy(true);
    try {
      const res = await authApi.disableMfa({
        password: mfaDisablePassword,
        ...(mfaDisableCode.trim() ? { otp_code: mfaDisableCode.trim() } : {}),
      });
      setMfaDisablePassword('');
      setMfaDisableCode('');
      setMfaFeedback({ type: 'ok', text: res.message || 'MFA disabled.' });
      await refreshProfile();
    } catch (err: any) {
      setMfaFeedback({ type: 'err', text: err.response?.data?.error || 'Could not disable MFA.' });
    } finally {
      setMfaBusy(false);
    }
  };

  const unresolvedAlerts = alerts.filter((a) => !a.is_resolved);

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-white">System Settings &amp; Security Audit</h1>
          <p className="text-sm text-slate-400">
            Zero-trust configuration, active session governance, MFA, and tamper-evident audit trails
          </p>
        </div>
        {adminUser?.admin_role && (
          <Badge variant={isSuperAdmin ? 'purple' : 'blue'}>
            Role: {isSuperAdmin ? 'Super Admin' : 'Poll Admin'}
          </Badge>
        )}
      </div>

      {/* Security Policies */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="p-4 space-y-2">
          <div className="flex items-center gap-2 text-blue-400 font-bold text-sm">
            <ShieldCheck className="w-4 h-4" />
            <span>RBAC &amp; Least Privilege</span>
          </div>
          <p className="text-xs text-slate-400">
            Server-side separation between Super Admin, Poll Admin, and Employee portals with HttpOnly JWT sessions.
          </p>
        </Card>

        <Card className="p-4 space-y-2">
          <div className="flex items-center gap-2 text-purple-400 font-bold text-sm">
            <Lock className="w-4 h-4" />
            <span>Anonymous Decoupling</span>
          </div>
          <p className="text-xs text-slate-400">
            Anonymous ballots store participation tokens independently from answer choices for cryptographic ballot secrecy.
          </p>
        </Card>

        <Card className="p-4 space-y-2">
          <div className="flex items-center gap-2 text-emerald-400 font-bold text-sm">
            <Database className="w-4 h-4" />
            <span>AES-256-GCM &amp; Keyed OTP</span>
          </div>
          <p className="text-xs text-slate-400">
            Employee PII is encrypted with AES-256-GCM + HMAC blind indexes; OTPs use keyed HMAC-SHA-256 with lockout.
          </p>
        </Card>
      </div>

      {/* MFA & Active Session Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Administrator TOTP MFA Card */}
        <Card className="p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-indigo-400" />
              <h3 className="text-base font-bold text-white">Administrator MFA (TOTP)</h3>
            </div>
            <Badge variant={adminUser?.mfa_enabled ? 'emerald' : 'amber'}>
              {adminUser?.mfa_enabled ? 'MFA Enabled' : 'Not Enabled'}
            </Badge>
          </div>

          <p className="text-xs text-slate-400">
            Protect administrator password logins with a time-based one-time password (RFC 6238 authenticator app).
          </p>

          {mfaFeedback && (
            <div className={`p-3 rounded-lg text-xs border ${
              mfaFeedback.type === 'ok'
                ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300'
                : 'bg-rose-500/10 border-rose-500/20 text-rose-300'
            }`}>
              {mfaFeedback.text}
            </div>
          )}

          {adminUser?.mfa_enabled ? (
            <form onSubmit={handleDisableMfa} className="space-y-3">
              <Input
                label="Confirm Password to Disable MFA"
                type="password"
                value={mfaDisablePassword}
                onChange={(e) => setMfaDisablePassword(e.target.value)}
                placeholder="Enter current password"
                required
              />
              <Input
                label="Current 6-Digit Authenticator Code"
                value={mfaDisableCode}
                onChange={(e) => setMfaDisableCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="123456"
                maxLength={6}
                required
              />
              <Button type="submit" variant="danger" size="sm" isLoading={mfaBusy}>
                Disable MFA
              </Button>
            </form>
          ) : mfaSetupData ? (
            <form onSubmit={handleConfirmMfa} className="space-y-3">
              <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 space-y-1.5">
                <p className="text-[11px] text-slate-400">Manual Authenticator Secret Key:</p>
                <p className="font-mono text-xs font-bold text-indigo-300 break-all select-all">
                  {mfaSetupData.secret}
                </p>
                <p className="text-[10px] text-slate-500 break-all">
                  URI: {mfaSetupData.provisioning_uri}
                </p>
              </div>
              <Input
                label="Enter 6-Digit Authenticator Code"
                value={mfaOtpInput}
                onChange={(e) => setMfaOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="123456"
                maxLength={6}
                required
              />
              <div className="flex gap-2">
                <Button type="submit" size="sm" isLoading={mfaBusy}>
                  Confirm &amp; Activate MFA
                </Button>
                <Button type="button" variant="secondary" size="sm" onClick={() => setMfaSetupData(null)}>
                  Cancel
                </Button>
              </div>
            </form>
          ) : (
            <Button onClick={handleStartMfaSetup} size="sm" isLoading={mfaBusy} className="gap-2">
              <KeyRound className="w-3.5 h-3.5" />
              <span>Enable TOTP Multi-Factor Auth</span>
            </Button>
          )}
        </Card>

        {/* Active Sessions Card */}
        <Card className="p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Laptop className="w-4 h-4 text-sky-400" />
              <h3 className="text-base font-bold text-white">Active Login Sessions</h3>
            </div>
            <Button variant="danger" size="sm" onClick={() => logoutAll()} className="gap-1.5">
              <LogOut className="w-3.5 h-3.5" />
              <span>Logout All Devices</span>
            </Button>
          </div>

          {sessions.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">No active session records found.</p>
          ) : (
            <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
              {sessions.map((sess) => (
                <div
                  key={sess.id}
                  className="p-3 rounded-lg bg-slate-950/70 border border-slate-800 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono text-slate-200">{sess.ip_address || 'Unknown IP'}</span>
                      {sess.is_current && <Badge variant="emerald">Current Device</Badge>}
                      {sess.is_revoked && <Badge variant="rose">Revoked</Badge>}
                    </div>
                    <p className="text-[11px] text-slate-400 truncate max-w-xs mt-0.5">
                      {sess.device_info || 'Browser session'}
                    </p>
                    <p className="text-[10px] text-slate-500 mt-0.5">
                      Last active: {formatIndiaDateTime(sess.last_seen_at, true)}
                    </p>
                  </div>
                  {!sess.is_revoked && !sess.is_current && (
                    <Button variant="secondary" size="sm" onClick={() => handleRevokeSession(sess.id)}>
                      Revoke
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Super Admin & Administrator Accounts Management */}
      {isSuperAdmin && (
        <Card className="p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Crown className="w-4 h-4 text-purple-400" />
              <div>
                <h3 className="text-base font-bold text-white">Super Admin &amp; Administrator Accounts</h3>
                <p className="text-xs text-slate-400">
                  Provision Super Admin or Poll Admin accounts, manage privilege tiers, and deactivate access
                </p>
              </div>
            </div>
            <Button
              size="sm"
              onClick={() => { setShowCreateAdmin((v) => !v); setAdminFeedback(null); }}
              className="gap-1.5"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>{showCreateAdmin ? 'Close Form' : 'Create Super Admin / Admin'}</span>
            </Button>
          </div>

          {adminFeedback && (
            <div className={`p-3 rounded-lg text-xs border ${
              adminFeedback.type === 'ok'
                ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300'
                : 'bg-rose-500/10 border-rose-500/20 text-rose-300'
            }`}>
              {adminFeedback.text}
            </div>
          )}

          {showCreateAdmin && (
            <form onSubmit={handleCreateAdminAccount} className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <Input
                  label="Full Name"
                  placeholder="e.g. Puvin Kumar"
                  value={newAdminName}
                  onChange={(e) => setNewAdminName(e.target.value)}
                  required
                />
                <Input
                  label="Username (Optional)"
                  placeholder="Auto-generated if blank"
                  value={newAdminUsername}
                  onChange={(e) => setNewAdminUsername(e.target.value)}
                />
                <Input
                  label="Official Email"
                  type="email"
                  placeholder="e.g. superadmin@company.com"
                  value={newAdminEmail}
                  onChange={(e) => setNewAdminEmail(e.target.value)}
                  required
                />
                <Input
                  label="Mobile Number (Optional)"
                  placeholder="10-digit mobile"
                  value={newAdminMobile}
                  onChange={(e) => setNewAdminMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  maxLength={10}
                />
                <Input
                  label="Designation"
                  placeholder="e.g. Chief Security Officer"
                  value={newAdminDesignation}
                  onChange={(e) => setNewAdminDesignation(e.target.value)}
                />
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Account Privilege Role
                  </label>
                  <select
                    value={newAdminRole}
                    onChange={(e) => setNewAdminRole(e.target.value as 'super_admin' | 'poll_admin')}
                    className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
                  >
                    <option value="super_admin">Super Admin (Full Security &amp; Governance)</option>
                    <option value="poll_admin">Poll Admin (Standard Poll &amp; Employee Ops)</option>
                  </select>
                </div>
                <div className="md:col-span-2">
                  <Input
                    label="Strong Password"
                    type="password"
                    placeholder="Minimum 10 characters (Argon2id hashed)"
                    value={newAdminPassword}
                    onChange={(e) => setNewAdminPassword(e.target.value)}
                    required
                  />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button type="submit" size="sm" isLoading={adminBusy}>
                  Provision {newAdminRole === 'super_admin' ? 'Super Admin' : 'Poll Admin'}
                </Button>
                <Button type="button" variant="secondary" size="sm" onClick={() => setShowCreateAdmin(false)}>
                  Cancel
                </Button>
              </div>
            </form>
          )}

          {adminAccounts.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">No administrator accounts loaded.</p>
          ) : (
            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {adminAccounts.map((acc) => {
                const isSelf = acc.id === adminUser?.id;
                return (
                  <div
                    key={acc.id}
                    className="p-3 rounded-lg bg-slate-950/70 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-white">{acc.full_name}</span>
                        <span className="text-[11px] font-mono text-slate-400">@{acc.username}</span>
                        <Badge variant={acc.admin_role === 'super_admin' ? 'purple' : 'blue'}>
                          {acc.admin_role === 'super_admin' ? 'Super Admin' : 'Poll Admin'}
                        </Badge>
                        {acc.mfa_enabled && <Badge variant="emerald">MFA On</Badge>}
                        {!acc.is_active && <Badge variant="rose">Inactive</Badge>}
                        {isSelf && <Badge variant="amber">You</Badge>}
                      </div>
                      <p className="text-[11px] text-slate-400 truncate">
                        {acc.email}
                        {acc.phone_masked ? ` • ${acc.phone_masked}` : ''}
                        {acc.department ? ` • ${acc.department}` : ''}
                      </p>
                    </div>
                    {!isSelf && (
                      <div className="flex items-center gap-2 shrink-0">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => handleChangeAdminRole(acc)}
                        >
                          {acc.admin_role === 'super_admin' ? 'Demote to Poll Admin' : 'Promote to Super Admin'}
                        </Button>
                        <Button
                          variant={acc.is_active ? 'danger' : 'secondary'}
                          size="sm"
                          onClick={() => handleToggleAdminStatus(acc)}
                        >
                          {acc.is_active ? 'Deactivate' : 'Activate'}
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      )}

      {/* Security Alerts */}
      <Card className="p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-400" />
            <div>
              <h3 className="text-base font-bold text-white">Security Alerts &amp; Anomaly Feed</h3>
              <p className="text-xs text-slate-400">
                Brute-force lockouts, privilege operations, and rejected upload attempts
              </p>
            </div>
          </div>
          <Badge variant={unresolvedAlerts.length > 0 ? 'rose' : 'emerald'}>
            {unresolvedAlerts.length} Open
          </Badge>
        </div>

        {alerts.length === 0 ? (
          <p className="text-xs text-slate-500 py-4 text-center">No security alerts recorded.</p>
        ) : (
          <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
            {alerts.slice(0, 15).map((alert) => (
              <div
                key={alert.id}
                className="p-3 rounded-lg bg-slate-950/70 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge
                      variant={
                        alert.severity === 'critical' || alert.severity === 'high'
                          ? 'rose'
                          : alert.severity === 'medium'
                          ? 'amber'
                          : 'blue'
                      }
                    >
                      {alert.severity.toUpperCase()}
                    </Badge>
                    <span className="text-xs font-semibold text-white">{alert.title}</span>
                    {alert.is_resolved && <Badge variant="emerald">Resolved</Badge>}
                  </div>
                  <p className="text-[11px] text-slate-400">
                    {formatIndiaDateTime(alert.created_at, true)}
                    {alert.ip_address ? ` • IP: ${alert.ip_address}` : ''}
                    {alert.resolved_at ? ` • Resolved: ${formatIndiaDateTime(alert.resolved_at, true)}` : ''}
                  </p>
                </div>
                {!alert.is_resolved && isSuperAdmin && (
                  <Button variant="secondary" size="sm" onClick={() => handleResolveAlert(alert.id)}>
                    Mark Resolved
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Audit Log Table */}
      <Card className="p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-base font-bold text-white">System Audit Trail</h3>
            <p className="text-xs text-slate-400">
              HMAC-chained record of administrative actions, security events, and voting sessions
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {isSuperAdmin && (
              <Button
                variant="secondary"
                size="sm"
                onClick={handleVerifyChain}
                isLoading={verifyingChain}
                className="gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Verify Hash Chain</span>
              </Button>
            )}
            <Badge variant="blue">Tamper-Evident Trail</Badge>
          </div>
        </div>

        {chainResult && (
          <div className={`mb-4 p-3 rounded-lg border text-xs flex items-center gap-2 ${
            chainResult.valid
              ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/20 text-rose-300'
          }`}>
            {chainResult.valid ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
            <span>
              {chainResult.valid
                ? `Audit hash chain verified intact across ${chainResult.checked_records} record(s).`
                : `Audit chain integrity mismatch detected at log ID #${chainResult.first_broken_id}.`}
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
          <div className="relative sm:col-span-2">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={logSearch}
              onChange={(e) => setLogSearch(e.target.value)}
              placeholder="Filter by action, actor name, or target ID..."
              className="w-full pl-8 pr-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-blue-500"
            />
          </div>
          <select
            value={logStatusFilter}
            onChange={(e) => setLogStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
          >
            <option value="">All Statuses</option>
            <option value="success">Success</option>
            <option value="failed">Failed</option>
            <option value="blocked">Blocked</option>
          </select>
        </div>

        {loading ? (
          <Skeleton className="h-40 w-full" />
        ) : logs.length === 0 ? (
          <p className="text-xs text-slate-500 py-6 text-center">No audit logs match the current filter.</p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-300">
                <thead className="uppercase bg-slate-950/80 text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="px-4 py-3">Timestamp (IST)</th>
                    <th className="px-4 py-3">Action</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">User Role</th>
                    <th className="px-4 py-3">Actor</th>
                    <th className="px-4 py-3">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {logs
                    .slice((logPage - 1) * LOG_PAGE_SIZE, logPage * LOG_PAGE_SIZE)
                    .map((log) => (
                      <tr key={log.id} className="hover:bg-slate-800/30">
                        <td className="px-4 py-3 font-mono text-slate-400 whitespace-nowrap">
                          {formatIndiaDateTime(log.timestamp, true)}
                        </td>
                        <td className="px-4 py-3 font-semibold text-white">
                          <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 font-mono text-[10px]">
                            {log.action}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <Badge
                            variant={
                              log.status === 'blocked' || log.status === 'failed'
                                ? 'rose'
                                : 'emerald'
                            }
                          >
                            {log.status || 'success'}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 capitalize text-blue-400">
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
