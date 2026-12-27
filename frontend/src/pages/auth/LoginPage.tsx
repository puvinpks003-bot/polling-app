import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAuth } from '../../context/AuthContext';
import { Button, ThemeToggleButton } from '../../components/ui';
import { SidebarClock } from '../../components/layout/SidebarClock';
import { PollPosterWallBackdrop } from '../../components/auth/PollPosterWallBackdrop';
import { useTheme } from '../../context/ThemeContext';
import {
  Vote,
  User,
  Smartphone,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  KeyRound,
  BarChart3,
  ShieldCheck,
  Zap,
} from 'lucide-react';

const CURRENT_YEAR = new Date().getFullYear();

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { isDark } = useTheme();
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

  const features = [
    { icon: Zap, label: 'Instant Ballots', sub: 'Fast single, multi & rating polls' },
    { icon: BarChart3, label: 'Live Analytics', sub: 'Real-time turnout & visual results' },
    { icon: ShieldCheck, label: 'Authorized Access', sub: 'Automatic admin & voter routing' },
  ];

  return (
    <div className="v32-shell min-h-[100dvh] flex flex-col justify-end lg:flex-row lg:items-center lg:justify-center relative overflow-hidden px-0 sm:px-6 pt-20 pb-0 sm:py-10 transition-colors duration-300">
      {/* Concept 1 — Angled Poll Poster Wall (Netflix-style masonry collage + frosted/vignetted glass veil) */}
      <PollPosterWallBackdrop />

      {/* Mobile Floating Brand Pill (top-left) */}
      <div
        className={`lg:hidden fixed top-4 left-4 z-20 inline-flex items-center gap-2 px-3 py-1.5 rounded-full backdrop-blur-md border shadow-lg ${
          isDark
            ? 'bg-black/65 border-white/20 text-white'
            : 'bg-[#F5EBD8]/92 border-[#6e4a24]/25 text-[#1c140d]'
        }`}
      >
        <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-[#fb923c] to-[#ea580c] flex items-center justify-center text-white shrink-0">
          <Vote className="w-3.5 h-3.5 keep-white" />
        </div>
        <span className="text-xs font-black tracking-tight">SG ONE</span>
      </div>

      {/* Top-Right Theme Toggle */}
      <div
        className={`fixed top-4 right-4 sm:top-5 sm:right-5 z-20 p-1 rounded-full backdrop-blur-md border shadow-lg transition-colors ${
          isDark
            ? 'bg-black/60 border-white/20'
            : 'bg-[#F5EBD8]/92 border-[#6e4a24]/25'
        }`}
      >
        <ThemeToggleButton variant="segmented" />
      </div>

      {/* Unified V32 Split Console Card (Bottom Sheet on phones; centered split console on lg+) */}
      <motion.main
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: 'easeOut' }}
        className={`relative z-10 w-full max-w-[920px] grid grid-cols-1 lg:grid-cols-12 rounded-t-[30px] rounded-b-none sm:rounded-[28px] p-0 sm:p-3 gap-0 lg:gap-3 border-t sm:border backdrop-blur-2xl transition-colors ${
          isDark
            ? 'bg-[#101116]/52 border-white/[0.18] shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_32px_90px_rgba(0,0,0,0.82)]'
            : 'bg-[#fcf5e8]/52 border-white/75 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_28px_72px_-12px_rgba(48,30,14,0.32)]'
        }`}
      >
        {/* Left Panel: Signature Walnut Wood Console Showcase (desktop lg+) */}
        <section className="hidden lg:flex lg:col-span-5 v32-wood-sidebar rounded-[22px] p-5 sm:p-6 flex-col justify-between gap-6">
          <div className="space-y-5">
            {/* Brand Plaque */}
            <div className="v32-brand-plaque inline-flex items-center gap-3 px-3.5 py-2.5 rounded-2xl w-full">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#fb923c] to-[#ea580c] flex items-center justify-center text-white shadow-[0_4px_12px_rgba(234,88,12,0.45)] shrink-0">
                <Vote className="w-5 h-5 keep-white" />
              </div>
              <div className="leading-tight">
                <h1 className="text-[19px] font-black tracking-tight text-stone-900">SG ONE</h1>
                <p className="text-[9.5px] font-bold tracking-[0.14em] uppercase text-stone-500">
                  Polling Console
                </p>
              </div>
            </div>

            {/* Section Capsule & Tagline */}
            <div className="space-y-2.5 px-0.5">
              <span className="v32-section-badge inline-flex px-2.5 py-0.5 rounded-full text-[9px] font-black tracking-[0.16em] uppercase">
                Enterprise Portal
              </span>
              <h2 className="keep-white text-xl sm:text-[22px] font-extrabold tracking-tight text-amber-50 leading-snug">
                Smart polling for faster team decisions.
              </h2>
              <p className="text-xs text-amber-50/90 leading-relaxed">
                Launch polls, collect verified responses, and monitor live turnout from one unified console.
              </p>
            </div>

            {/* Tactile Feature Pills in Recessed Walnut Tray */}
            <div className="v32-nav-tray rounded-2xl p-2 space-y-1.5">
              {features.map((f) => {
                const Icon = f.icon;
                return (
                  <div
                    key={f.label}
                    className="v32-pill-btn rounded-xl px-3 py-2 flex items-center gap-3"
                  >
                    <div className="w-7 h-7 rounded-lg bg-orange-500/18 border border-orange-400/25 flex items-center justify-center text-amber-400 shrink-0">
                      <Icon className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0 leading-tight">
                      <p className="text-[12px] font-bold truncate">{f.label}</p>
                      <p className="text-[10px] opacity-75 truncate">{f.sub}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Bottom Live Digital Clock */}
          <div className="space-y-2.5">
            <SidebarClock />
            <p className="text-[10px] text-amber-100/80 text-center">
              &copy; {CURRENT_YEAR} SG ONE System · Internal Deployment
            </p>
          </div>
        </section>

        {/* Right Panel: Frosted Glass Sign-In Card / Mobile Bottom Sheet */}
        <section
          className={`lg:col-span-7 rounded-t-[30px] sm:rounded-[22px] px-5 pt-3 pb-8 pb-safe sm:p-9 flex flex-col justify-center relative overflow-hidden sm:border backdrop-blur-2xl ${
            isDark
              ? 'bg-[#14151b]/66 border-white/[0.12] shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
              : 'bg-[#fcf6ec]/72 border-white/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.92),0_12px_36px_-14px_rgba(48,30,14,0.18)]'
          }`}
        >
          {/* Mobile Bottom-Sheet Handle */}
          <div className="lg:hidden flex justify-center pb-3">
            <span className="w-11 h-1.5 rounded-full bg-zinc-500/35" aria-hidden="true" />
          </div>
          {/* Subtle top warm accent line */}
          <div
            aria-hidden="true"
            className="pointer-events-none hidden sm:block absolute top-0 inset-x-0 z-10 h-[3px] bg-gradient-to-r from-[#f59e0b] via-[#fb923c] to-[#ea580c]"
          />

          <div className="w-full max-w-[380px] mx-auto">
            {/* Portal Pill */}
            <div className="mb-4">
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold border ${
                  isDark
                    ? 'bg-amber-500/14 text-amber-300 border-amber-500/30'
                    : 'bg-amber-500/16 text-amber-800 border-amber-600/30'
                }`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                Unified Sign-In
              </span>
            </div>

            {/* Card Header */}
            <div className="mb-6">
              <h2
                className={`text-2xl sm:text-[26px] font-black tracking-tight ${
                  isDark ? 'text-white' : 'text-zinc-900'
                }`}
              >
                {otpStep ? 'Verify Your Code' : 'Portal Identification'}
              </h2>
              <p className={`text-xs mt-1.5 ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
                {otpStep
                  ? `Enter the 6-digit OTP sent to +91${employeeMobile}`
                  : 'Enter your registered details to access your admin or voter dashboard.'}
              </p>
            </div>

            {/* Feedback Messages */}
            {error && (
              <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-500 dark:text-rose-300 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500" />
                <span>{error}</span>
              </div>
            )}

            {successMsg && (
              <div className="mb-4 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-600 dark:text-emerald-300 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-500" />
                <span>{successMsg}</span>
              </div>
            )}

            {/* Form */}
            {!otpStep ? (
              <form onSubmit={handlePortalLogin} className="space-y-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="portal-employee-name"
                    className={`block text-[11px] font-bold uppercase tracking-wider ${
                      isDark ? 'text-zinc-300' : 'text-zinc-700'
                    }`}
                  >
                    Full Name or Employee ID
                  </label>
                  <div
                    className={`h-12 rounded-xl border px-3.5 flex items-center gap-3 backdrop-blur-md transition-all focus-within:border-orange-500 focus-within:ring-2 focus-within:ring-orange-500/20 ${
                      isDark
                        ? 'bg-black/35 border-white/[0.12]'
                        : 'bg-white/60 border-[#6e4a24]/18 shadow-[inset_0_1px_2px_rgba(68,42,18,0.05)]'
                    }`}
                  >
                    <User className="w-4 h-4 text-orange-500 shrink-0" />
                    <input
                      id="portal-employee-name"
                      type="text"
                      placeholder="e.g. Selvakumar or admin"
                      value={employeeName}
                      onChange={(e) => setEmployeeName(e.target.value)}
                      required
                      className={`w-full bg-transparent text-sm focus:outline-none ${
                        isDark
                          ? 'text-white placeholder:text-zinc-500'
                          : 'text-zinc-900 placeholder:text-zinc-500'
                      }`}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="portal-employee-mobile"
                    className={`block text-[11px] font-bold uppercase tracking-wider ${
                      isDark ? 'text-zinc-300' : 'text-zinc-700'
                    }`}
                  >
                    Registered Mobile Number
                  </label>
                  <div
                    className={`h-12 rounded-xl border px-3.5 flex items-center gap-3 backdrop-blur-md transition-all focus-within:border-orange-500 focus-within:ring-2 focus-within:ring-orange-500/20 ${
                      isDark
                        ? 'bg-black/35 border-white/[0.12]'
                        : 'bg-white/60 border-[#6e4a24]/18 shadow-[inset_0_1px_2px_rgba(68,42,18,0.05)]'
                    }`}
                  >
                    <Smartphone className="w-4 h-4 text-orange-500 shrink-0" />
                    <span
                      className={`text-xs font-mono font-bold pr-2 border-r ${
                        isDark
                          ? 'text-zinc-400 border-white/10'
                          : 'text-zinc-500 border-zinc-300'
                      }`}
                    >
                      +91
                    </span>
                    <input
                      id="portal-employee-mobile"
                      type="tel"
                      inputMode="numeric"
                      placeholder="9876543210 (10 digits)"
                      value={employeeMobile}
                      onChange={handleEmployeeMobileChange}
                      maxLength={10}
                      required
                      className={`w-full bg-transparent text-sm focus:outline-none ${
                        isDark
                          ? 'text-white placeholder:text-zinc-500'
                          : 'text-zinc-900 placeholder:text-zinc-400'
                      }`}
                    />
                  </div>
                </div>

                <Button
                  type="submit"
                  size="lg"
                  isLoading={loading}
                  className="w-full h-12 rounded-xl text-sm font-bold mt-2 keep-white"
                >
                  <span>Sign In to Portal</span>
                  {!loading && <ArrowRight className="w-4 h-4" />}
                </Button>

                <p
                  className={`text-[11px] text-center leading-relaxed pt-1 ${
                    isDark ? 'text-zinc-400' : 'text-zinc-600'
                  }`}
                >
                  Access is automatically routed based on your authorized credentials.
                </p>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp} className="space-y-4">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/12 border border-amber-500/25 text-[11px] font-semibold text-amber-500">
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Two-Step Verification</span>
                </div>

                {devOtp && (
                  <div
                    className={`p-3 rounded-xl text-center border backdrop-blur-md ${
                      isDark
                        ? 'bg-black/35 border-amber-500/35'
                        : 'bg-amber-50/75 border-amber-300/70'
                    }`}
                  >
                    <span className="text-[10px] uppercase tracking-wider text-amber-500 font-bold block mb-1">
                      Development Testing OTP
                    </span>
                    <span
                      className={`text-xl font-mono tracking-widest font-bold px-3 py-1 rounded border inline-block ${
                        isDark
                          ? 'text-white bg-white/[0.08] border-white/15'
                          : 'text-zinc-900 bg-white/80 border-amber-200'
                      }`}
                    >
                      {devOtp}
                    </span>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label
                    htmlFor="portal-otp-code"
                    className={`block text-[11px] font-bold uppercase tracking-wider ${
                      isDark ? 'text-zinc-300' : 'text-zinc-700'
                    }`}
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
                    className={`w-full h-12 px-3.5 rounded-xl border text-center tracking-[0.4em] text-lg font-mono font-bold backdrop-blur-md focus:outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 ${
                      isDark
                        ? 'bg-black/35 border-white/[0.12] text-white placeholder:text-zinc-600'
                        : 'bg-white/60 border-[#6e4a24]/18 text-zinc-900 placeholder:text-zinc-400'
                    }`}
                  />
                </div>

                <Button
                  type="submit"
                  size="lg"
                  isLoading={loading}
                  className="w-full h-12 rounded-xl text-sm font-bold keep-white"
                >
                  Verify Code &amp; Login
                </Button>

                <div className="flex items-center justify-between text-xs pt-1">
                  <button
                    type="button"
                    onClick={() => setOtpStep(false)}
                    className={`cursor-pointer font-medium ${
                      isDark ? 'text-zinc-400 hover:text-white' : 'text-zinc-500 hover:text-zinc-900'
                    }`}
                  >
                    Change Details
                  </button>
                  <button
                    type="button"
                    disabled={resendCooldown > 0 || loading}
                    onClick={handlePortalLogin}
                    className="text-orange-500 hover:text-orange-400 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 cursor-pointer font-semibold"
                  >
                    <RefreshCw className="w-3 h-3" />
                    {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend Code'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </section>
      </motion.main>
    </div>
  );
};
