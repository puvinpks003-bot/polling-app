import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Card, SGOneMark, ThemeToggleButton } from '../../components/ui';
import { MinimalPortalBackdrop } from '../../components/auth/FuturisticLoginVisuals';
import { AdminUserForm, AdminUserFormValues } from '../../components/auth/AdminUserForm';
import { ShieldCheck, ArrowRight, CheckCircle2 } from 'lucide-react';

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
    <div className="min-h-screen flex flex-col justify-center items-center px-4 py-8 relative overflow-hidden text-[#0b241e] dark:text-[#ecf7f2]">
      <MinimalPortalBackdrop />

      <div className="fixed top-5 right-5 z-20">
        <ThemeToggleButton variant="floating" />
      </div>

      {/* Brand Header */}
      <div className="text-center mb-7 relative z-10">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-[#0c2d25] border border-[#b8fee6]/20 shadow-[0_14px_34px_-10px_rgba(9,35,29,0.55)] mb-3">
          <SGOneMark />
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0b241e] dark:text-white flex items-center justify-center gap-2">
          <span>SG ONE</span>
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#0d2e26] text-[#b8fee6] dark:bg-[#b8fee6]/15 uppercase tracking-widest font-mono">
            PRO
          </span>
        </h1>
        <p className="text-[#49625a] dark:text-[#98b8ad] text-sm mt-1">
          Enterprise Employee Polling &amp; Voting Management
        </p>
      </div>

      {/* Main Card */}
      <div className="w-full max-w-md relative z-10">
        <Card className="p-6 sm:p-8 rounded-[26px]">
          <div className="text-center mb-6">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#d8f7ea] text-[#0e5a42] border border-[#28a97d]/25 dark:bg-[#b8fee6]/12 dark:text-[#b8fee6] dark:border-[#b8fee6]/25 mb-3">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Special Administrator Signup</span>
            </div>
            <h2 className="text-xl font-extrabold text-[#0b241e] dark:text-white tracking-tight">
              Create Admin User
            </h2>
            <p className="text-xs text-[#546d64] dark:text-[#8eb0a5] mt-1">
              Authorized provisioning for system administration and live polling operations
            </p>
          </div>

          {successMsg && (
            <div className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 dark:bg-emerald-500/12 dark:border-emerald-400/25 text-xs text-emerald-800 dark:text-emerald-300 flex items-start gap-2.5">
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
                  className="text-xs text-[#49625a] dark:text-[#8eb0a5] hover:text-[#167355] dark:hover:text-[#b8fee6] transition-colors inline-flex items-center gap-1 font-medium"
                >
                  <span>Already registered? Sign In to Portal</span>
                  <ArrowRight className="w-3 h-3" />
                </Link>
              </div>
            }
          />
        </Card>
      </div>

      <footer className="mt-8 text-center text-xs text-[#698078] dark:text-[#6c8e82] relative z-10">
        <p>&copy; {new Date().getFullYear()} SG ONE System. Internal Enterprise Deployment.</p>
      </footer>
    </div>
  );
};
