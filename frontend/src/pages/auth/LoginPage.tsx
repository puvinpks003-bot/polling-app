import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Button, ThemeToggleButton } from '../../components/ui';
import { MinimalPortalBackdrop } from '../../components/auth/FuturisticLoginVisuals';
import {
  Vote, User, Smartphone, ArrowRight,
  CheckCircle2, AlertCircle, RefreshCw, KeyRound
} from 'lucide-react';

const CURRENT_YEAR = new Date().getFullYear();

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { loginEmployee, verifyEmployeeOtp } = useAuth();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Single Portal Form
  const [employeeName, setEmployeeName] = useState('');
  const [employeeMobile, setEmployeeMobile] = useState('');
  const [otpStep, setOtpStep] = useState(false);
  const [otpValue, setOtpValue] = useState('');
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const cooldownRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (cooldownRef.current !== null) {
        window.clearInterval(cooldownRef.current);
      }
    };
  }, []);

  const handleEmployeeMobileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 10);
    setEmployeeMobile(digitsOnly);
  };

  // Unified Portal Login Submission
  const handlePortalLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    const digits = employeeMobile.replace(/\D/g, '');
    if (!employeeName.trim()) {
      setError('Please enter your Full Name or Employee ID.');
      return;
    }
    if (!digits) {
      setError('Please enter your 10-digit registered mobile number.');
      return;
    }
    if (!/^[6-9]\d{9}$/.test(digits)) {
      setError('Please enter a valid 10-digit mobile number (starts with 6, 7, 8, or 9).');
      return;
    }

    setLoading(true);
    try {
      const finalMobile = `+91${digits}`;
      const res = await loginEmployee({
        full_name: employeeName.trim(),
        mobile_number: finalMobile,
      });

      // Direct login when OTP is disabled: route based on resolved role
      if (res.access) {
        if (res.role === 'admin') {
          navigate('/admin');
        } else {
          navigate('/employee');
        }
        return;
      }

      // If OTP required (when enabled)
      setOtpStep(true);
      setSuccessMsg(res.message);
      if (res.dev_otp) {
        setDevOtp(res.dev_otp);
        setOtpValue(res.dev_otp);
      }
      setResendCooldown(60);
      if (cooldownRef.current !== null) {
        window.clearInterval(cooldownRef.current);
      }
      cooldownRef.current = window.setInterval(() => {
        setResendCooldown((prev) => {
          if (prev <= 1) {
            if (cooldownRef.current !== null) {
              window.clearInterval(cooldownRef.current);
              cooldownRef.current = null;
            }
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Authentication failed. Please verify your details.');
    } finally {
      setLoading(false);
    }
  };

  // Step 2: Verify OTP
  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res: any = await verifyEmployeeOtp({
        mobile_number: employeeMobile,
        otp: otpValue,
      });
      if (res?.role === 'admin') {
        navigate('/admin');
      } else {
        navigate('/employee');
      }
    } catch (err: any) {
      setError(err.response?.data?.error || 'Verification failed. Please re-check code.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-light-surface min-h-screen flex items-center justify-center relative overflow-x-clip bg-[#070C18] text-white px-5 sm:px-8 py-10">
      {/* Top-Right Theme Toggle */}
      <div className="fixed top-5 right-5 z-20">
        <ThemeToggleButton variant="floating" />
      </div>

      {/* Midnight Dot-Grid Backdrop */}
      <MinimalPortalBackdrop />

      {/* Split-Screen Content Container */}
      <main className="relative z-10 w-full max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
        {/* Left Branding Column */}
        <section className="lg:col-span-6 xl:col-span-7 flex flex-col items-center lg:items-start text-center lg:text-left space-y-5">
          <div className="w-12 h-12 rounded-xl bg-[#24D0EC] flex items-center justify-center shadow-[0_8px_24px_rgba(36,208,236,0.28)]">
            <Vote className="w-6 h-6 text-[#07101F] stroke-[2.2]" />
          </div>

          <div className="space-y-2.5">
            <h1 className="text-4xl sm:text-5xl font-black tracking-tight text-white leading-none">
              SG ONE
            </h1>
            <p className="text-sm sm:text-base text-slate-300/90 max-w-md">
              Enterprise Employee Polling &amp; Voting Management
            </p>
          </div>

          {/* Subtle Light-Mode Feature Chips (strictly blue/cyan/indigo palette, hidden in Dark Mode) */}
          <div className="flex dark:hidden flex-wrap items-center justify-center lg:justify-start gap-2 pt-1">
            <span className="px-3 py-1 rounded-full text-[11px] font-semibold bg-white/80 text-cyan-800 border border-cyan-200/90 shadow-[0_6px_16px_-8px_rgba(14,165,233,0.28)] backdrop-blur-sm">
              Instant Ballots
            </span>
            <span className="px-3 py-1 rounded-full text-[11px] font-semibold bg-white/80 text-blue-800 border border-blue-200/90 shadow-[0_6px_16px_-8px_rgba(37,99,235,0.25)] backdrop-blur-sm">
              Live Analytics
            </span>
            <span className="px-3 py-1 rounded-full text-[11px] font-semibold bg-white/80 text-indigo-800 border border-indigo-200/90 shadow-[0_6px_16px_-8px_rgba(79,70,229,0.25)] backdrop-blur-sm">
              Secure Access
            </span>
          </div>

          <p className="text-xs text-slate-500 pt-2">
            &copy; {CURRENT_YEAR} SG ONE System. Internal Enterprise Deployment.
          </p>
        </section>

        {/* Right Employee Portal Login Card */}
        <section className="lg:col-span-6 xl:col-span-5 flex justify-center lg:justify-end">
          <div className="login-card-elevated w-full max-w-[400px] rounded-2xl bg-[#0D1629]/95 border border-[#24D0EC]/20 shadow-[0_0_65px_rgba(36,208,236,0.14),0_24px_60px_rgba(0,0,0,0.65)] p-7 sm:p-8 backdrop-blur-xl relative overflow-hidden">
            {/* Subtle top accent bar visible in Light Mode */}
            <div className="block dark:hidden pointer-events-none absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-[#24D0EC] via-blue-500 to-indigo-500" />
            {/* Employee Portal Pill */}
            <div className="mb-4">
              <span className="inline-flex items-center px-3 py-1 rounded-full text-[11px] font-semibold bg-[#10293E] text-[#24D0EC] border border-[#1E4E68]">
                Employee Portal
              </span>
            </div>

            {/* Card Header */}
            <div className="mb-6">
              <h2 className="text-2xl font-extrabold text-white tracking-tight">
                Portal Identification
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Enter your registered details to access the portal
              </p>
            </div>

            {/* Feedback Messages */}
            {error && (
              <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-300 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                <span>{error}</span>
              </div>
            )}

            {successMsg && (
              <div className="mb-4 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-300 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
                <span>{successMsg}</span>
              </div>
            )}

            {/* Form */}
            {!otpStep ? (
              <form onSubmit={handlePortalLogin} className="space-y-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="portal-employee-name"
                    className="block text-[11px] font-bold uppercase tracking-wider text-slate-300"
                  >
                    Full Name or Employee ID
                  </label>
                  <div className="h-12 rounded-xl bg-[#09101E] border border-slate-700/60 px-3.5 flex items-center gap-3 focus-within:border-[#24D0EC] focus-within:ring-1 focus-within:ring-[#24D0EC]/35 transition-all">
                    <User className="w-4 h-4 text-[#24D0EC] shrink-0" />
                    <input
                      id="portal-employee-name"
                      type="text"
                      placeholder="e.g. Selvakumar or SGCS001"
                      value={employeeName}
                      onChange={(e) => setEmployeeName(e.target.value)}
                      required
                      className="w-full bg-transparent text-sm text-white placeholder:text-slate-400/80 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="portal-employee-mobile"
                    className="block text-[11px] font-bold uppercase tracking-wider text-slate-300"
                  >
                    Registered Mobile Number
                  </label>
                  <div className="h-12 rounded-xl bg-[#09101E] border border-slate-700/60 px-3.5 flex items-center gap-3 focus-within:border-[#24D0EC] focus-within:ring-1 focus-within:ring-[#24D0EC]/35 transition-all">
                    <Smartphone className="w-4 h-4 text-[#24D0EC] shrink-0" />
                    <input
                      id="portal-employee-mobile"
                      type="tel"
                      inputMode="numeric"
                      placeholder="e.g. 9876543210 (10 digits)"
                      value={employeeMobile}
                      onChange={handleEmployeeMobileChange}
                      maxLength={10}
                      required
                      className="w-full bg-transparent text-sm text-white placeholder:text-slate-400/80 focus:outline-none"
                    />
                  </div>
                </div>

                <Button
                  type="submit"
                  size="lg"
                  isLoading={loading}
                  className="w-full h-12 rounded-xl border-0 bg-[#24D0EC] hover:bg-[#3BD9F2] active:bg-[#17B8D3] text-[#071222] text-sm font-bold shadow-[0_8px_28px_rgba(36,208,236,0.28)] mt-2 transition-all"
                >
                  <span>Sign In to Portal</span>
                  {!loading && <ArrowRight className="w-4 h-4" />}
                </Button>

                <p className="text-[11px] text-slate-400 text-center leading-relaxed pt-1">
                  Access is automatically routed based on your authorized credentials.
                </p>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp} className="space-y-4">
                <div className="mb-2">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#10293E] border border-[#1E4E68] text-[11px] font-semibold text-[#24D0EC] mb-2">
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>Two-Step Verification</span>
                  </div>
                  <h3 className="text-base font-bold text-white">Enter Verification Code</h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Code dispatched to{' '}
                    <span className="text-[#24D0EC] font-medium">{employeeMobile}</span>
                  </p>
                </div>

                {devOtp && (
                  <div className="p-3 bg-[#09101E] border border-[#24D0EC]/30 rounded-xl text-center">
                    <span className="text-[10px] uppercase tracking-wider text-[#24D0EC] font-bold block mb-1">
                      Development Testing OTP
                    </span>
                    <span className="text-xl font-mono tracking-widest font-bold text-white bg-[#070C18] px-3 py-1 rounded border border-slate-700/60 inline-block">
                      {devOtp}
                    </span>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label
                    htmlFor="portal-otp-code"
                    className="block text-[11px] font-bold uppercase tracking-wider text-slate-300"
                  >
                    6-Digit OTP
                  </label>
                  <input
                    id="portal-otp-code"
                    type="text"
                    inputMode="numeric"
                    placeholder="••••••"
                    value={otpValue}
                    onChange={(e) => setOtpValue(e.target.value)}
                    maxLength={6}
                    required
                    className="w-full h-12 px-3.5 rounded-xl bg-[#09101E] border border-slate-700/60 text-center tracking-[0.4em] text-lg font-mono font-bold text-white placeholder:text-slate-600 focus:outline-none focus:border-[#24D0EC]"
                  />
                </div>

                <Button
                  type="submit"
                  size="lg"
                  isLoading={loading}
                  className="w-full h-12 rounded-xl border-0 bg-[#24D0EC] hover:bg-[#3BD9F2] text-[#071222] text-sm font-bold shadow-[0_8px_28px_rgba(36,208,236,0.28)]"
                >
                  Verify Code &amp; Login
                </Button>

                <div className="flex items-center justify-between text-xs pt-1">
                  <button
                    type="button"
                    onClick={() => setOtpStep(false)}
                    className="text-slate-400 hover:text-white cursor-pointer"
                  >
                    Change Details
                  </button>
                  <button
                    type="button"
                    disabled={resendCooldown > 0 || loading}
                    onClick={handlePortalLogin}
                    className="text-[#24D0EC] hover:text-cyan-300 disabled:text-slate-600 disabled:cursor-not-allowed flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    {resendCooldown > 0 ? `Resend code in ${resendCooldown}s` : 'Resend Code'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </section>
      </main>
    </div>
  );
};
