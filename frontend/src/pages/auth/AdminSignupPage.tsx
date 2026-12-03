import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { AdminUser } from '../../types';
import { Button, Input, Card } from '../../components/ui';
import {
  ShieldCheck, ArrowRight, CheckCircle2, AlertCircle, Vote
} from 'lucide-react';

export const AdminSignupPage: React.FC = () => {
  const navigate = useNavigate();
  const { signupAdmin, user, role } = useAuth();
  const isSuperAdminSession = role === 'admin' && Boolean((user as AdminUser | null)?.is_super_admin || (user as AdminUser | null)?.admin_role === 'super_admin');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [nameOrId, setNameOrId] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [designation, setDesignation] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [inviteSecret, setInviteSecret] = useState('');
  const [adminRole, setAdminRole] = useState<'poll_admin' | 'super_admin'>('poll_admin');

  const handleMobileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 10);
    setMobileNumber(digitsOnly);
  };

  const handleAdminSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    const trimmedName = nameOrId.trim();
    const digits = mobileNumber.replace(/\D/g, '');
    const trimmedDesignation = designation.trim();
    const trimmedEmail = email.trim();

    if (!trimmedName) {
      setError('Please enter your Full Name or Employee ID.');
      return;
    }
    if (!digits) {
      setError('Please enter your 10-digit mobile number.');
      return;
    }
    if (!/^[6-9]\d{9}$/.test(digits)) {
      setError('Please enter a valid 10-digit Indian mobile number (starts with 6, 7, 8, or 9).');
      return;
    }
    if (!trimmedDesignation) {
      setError('Please enter your Designation.');
      return;
    }
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter a valid Gmail / email address.');
      return;
    }
    if (!password || password.length < 10) {
      setError('Password must be at least 10 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Password and confirmation password do not match.');
      return;
    }

    setLoading(true);
    try {
      const finalMobile = `+91${digits}`;
      const res = await signupAdmin({
        name_or_id: trimmedName,
        mobile_number: finalMobile,
        designation: trimmedDesignation,
        email: trimmedEmail || undefined,
        password,
        ...(isSuperAdminSession ? { admin_role: adminRole } : {}),
        ...(inviteSecret.trim() ? { invite_secret: inviteSecret.trim() } : {}),
      });

      setSuccessMsg(res.message || 'Administrator account provisioned successfully! Redirecting...');
      setTimeout(() => {
        navigate('/admin');
      }, 700);
    } catch (err: any) {
      setError(
        err.response?.data?.error ||
        err.message ||
        'Failed to provision administrator account. Please verify details.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col justify-center items-center px-4 py-8 relative overflow-hidden">
      {/* Dynamic Background Glows */}
      <div className="absolute top-1/4 -left-32 w-96 h-96 bg-purple-600/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-1/4 -right-32 w-96 h-96 bg-blue-600/10 rounded-full blur-3xl pointer-events-none" />

      {/* Brand Header */}
      <div className="text-center mb-8 relative z-10">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-tr from-indigo-700 via-blue-600 to-sky-500 shadow-xl shadow-blue-500/25 mb-3 text-white">
          <Vote className="w-7 h-7" />
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white flex items-center justify-center gap-2">
          <span>SG ONE</span>
          <span className="text-xs px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-400 border border-blue-500/30 uppercase tracking-widest font-mono">
            PRO
          </span>
        </h1>
        <p className="text-slate-400 text-sm mt-1">Enterprise Employee Polling & Voting Management</p>
      </div>

      {/* Main Card */}
      <div className="w-full max-w-md relative z-10">
        <Card className="border-slate-800/90 shadow-2xl p-6 sm:p-8 bg-slate-900/95 backdrop-blur-xl rounded-2xl">
          {/* Header Title */}
          <div className="text-center mb-6">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 mb-3">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Special Administrator Signup</span>
            </div>
            <h2 className="text-xl font-bold text-white tracking-tight">Create Admin User</h2>
            <p className="text-xs text-slate-400 mt-1">
              Authorized provisioning for system administration and live polling operations
            </p>
          </div>

          {/* Feedback messages */}
          {error && (
            <div className="mb-4 p-3 rounded-lg bg-rose-500/10 border border-rose-500/20 text-xs text-rose-400 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="mb-4 p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-400 flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Signup Form */}
          <form onSubmit={handleAdminSignup} className="space-y-4">
            <Input
              label="Full Name or Employee ID"
              placeholder="e.g. Selvakumar or SGCS001"
              value={nameOrId}
              onChange={(e) => setNameOrId(e.target.value)}
              helperText="Enter your identification name or official employee code."
              required
            />

            <Input
              label="Mobile Number"
              placeholder="e.g. 9876543210 (10 digits)"
              value={mobileNumber}
              onChange={handleMobileChange}
              maxLength={10}
              helperText="10-digit mobile number for system identification."
              required
            />

            <Input
              label="Designation"
              placeholder="e.g. System Administrator, HR Director"
              value={designation}
              onChange={(e) => setDesignation(e.target.value)}
              helperText="Your official corporate title or operational role."
              required
            />

            <Input
              label="Gmail / Email Address (Optional)"
              type="email"
              placeholder="e.g. admin@gmail.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              helperText="Optional Gmail address for communication and audit logging."
            />

            <Input
              label="Administrator Password"
              type="password"
              placeholder="Minimum 10 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              helperText="Hashed with Argon2id on the backend."
              required
            />

            <Input
              label="Confirm Password"
              type="password"
              placeholder="Re-enter password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
            />

            {isSuperAdminSession ? (
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Administrator Role
                </label>
                <select
                  value={adminRole}
                  onChange={(e) => setAdminRole(e.target.value as 'poll_admin' | 'super_admin')}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
                >
                  <option value="poll_admin">Poll Admin (Standard Administrator)</option>
                  <option value="super_admin">Super Admin (Full Security &amp; Governance)</option>
                </select>
                <p className="text-[11px] text-slate-500 mt-1">
                  Authorized via your active Super Admin session.
                </p>
              </div>
            ) : (
              <Input
                label="Provisioning Invitation Secret"
                type="password"
                placeholder="Required if not logged in as Super Admin"
                value={inviteSecret}
                onChange={(e) => setInviteSecret(e.target.value)}
                helperText="Matches server ADMIN_SIGNUP_SECRET unless signed in as a Super Admin."
              />
            )}

            <Button
              type="submit"
              className="w-full mt-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-semibold py-2.5 shadow-lg shadow-blue-500/20"
              size="lg"
              isLoading={loading}
            >
              <ShieldCheck className="w-4 h-4 mr-1.5" />
              <span>Create Admin & Enter Dashboard</span>
              <ArrowRight className="w-4 h-4 ml-1.5" />
            </Button>

            <div className="pt-2 text-center">
              <Link
                to="/login"
                className="text-xs text-slate-400 hover:text-blue-400 transition-colors inline-flex items-center gap-1"
              >
                <span>Already registered? Sign In to Portal</span>
                <ArrowRight className="w-3 h-3" />
              </Link>
            </div>
          </form>
        </Card>
      </div>

      {/* Footer */}
      <footer className="mt-8 text-center text-xs text-slate-500 relative z-10">
        <p>&copy; {new Date().getFullYear()} SG ONE System. Internal Enterprise Deployment.</p>
      </footer>
    </div>
  );
};
