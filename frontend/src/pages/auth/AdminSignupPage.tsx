import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Card, ThemeToggleButton } from '../../components/ui';
import { AdminUserForm, AdminUserFormValues } from '../../components/auth/AdminUserForm';
import { ShieldCheck, ArrowRight, CheckCircle2, Vote } from 'lucide-react';

export const AdminSignupPage: React.FC = () => {
  const navigate = useNavigate();
  const { signupAdmin } = useAuth();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleAdminSignup = async (values: AdminUserFormValues) => {
    setError(null);
    setSuccessMsg(null);
    setLoading(true);
    try {
      const res = await signupAdmin({
        name_or_id: values.name_or_id,
        mobile_number: values.mobile_number,
        designation: values.designation,
        email: values.email,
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
    <div className="login-light-surface min-h-screen bg-slate-950 flex flex-col justify-center items-center px-4 py-8 relative overflow-hidden">
      {/* Top-Right Theme Toggle */}
      <div className="fixed top-5 right-5 z-20">
        <ThemeToggleButton variant="floating" />
      </div>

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
        <p className="text-slate-400 text-sm mt-1">Enterprise Employee Polling &amp; Voting Management</p>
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

          {successMsg && (
            <div className="mb-4 p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-400 flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          <AdminUserForm
            onSubmit={handleAdminSignup}
            submitLabel="Create Admin & Enter Dashboard"
            showTrailingArrow
            isLoading={loading}
            externalError={error}
            footerSlot={
              <div className="pt-2 text-center">
                <Link
                  to="/login"
                  className="text-xs text-slate-400 hover:text-blue-400 transition-colors inline-flex items-center gap-1"
                >
                  <span>Already registered? Sign In to Portal</span>
                  <ArrowRight className="w-3 h-3" />
                </Link>
              </div>
            }
          />
        </Card>
      </div>

      {/* Footer */}
      <footer className="mt-8 text-center text-xs text-slate-500 relative z-10">
        <p>&copy; {new Date().getFullYear()} SG ONE System. Internal Enterprise Deployment.</p>
      </footer>
    </div>
  );
};
