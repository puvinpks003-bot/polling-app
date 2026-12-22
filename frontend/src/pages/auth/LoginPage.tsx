import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Button, SGOneMark, ThemeToggleButton } from '../../components/ui';
import { MinimalPortalBackdrop } from '../../components/auth/FuturisticLoginVisuals';
import {
  User, Smartphone, ArrowRight,
  CheckCircle2, AlertCircle, RefreshCw, KeyRound
} from 'lucide-react';

const CURRENT_YEAR = new Date().getFullYear();

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { loginEmployee, verifyEmployeeOtp } = useAuth();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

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

      if (res.access) {
        navigate(res.role === 'admin' ? '/admin' : '/employee');
        return;
      }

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

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res: any = await verifyEmployeeOtp({
        mobile_number: employeeMobile,
        otp: otpValue,
      });
      navigate(res?.role === 'admin' ? '/admin' : '/employee');
    } catch (err: any) {
      setError(err.response?.data?.error || 'Verification failed. Please re-check code.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center relative overflow-x-clip px-5 sm:px-8 py-10 text-[#0b241e] dark:text-[#ecf7f2] transition-colors duration-300">
      <MinimalPortalBackdrop />

      {/* Top-Right Theme Switcher */}
      <div className="fixed top-5 right-5 z-20">
        <ThemeToggleButton variant="floating" />
      </div>

      {/* Split-Screen Content Container */}
      <main className="relative z-10 w-full max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
        {/* Left Branding Column */}
        <section className="lg:col-span-6 xl:col-span-7 flex flex-col items-center lg:items-start text-center lg:text-left space-y-6">
          <div className="w-14 h-14 rounded-2xl bg-[#0c2d25] dark:bg-[#0d2e26] border border-[#b8fee6]/20 flex items-center justify-center shadow-[0_14px_34px_-10px_rgba(9,35,29,0.55)]">
            <SGOneMark barClassName="w-[4.5px] h-[20px] first:h-[13px]" dotClassName="w-[6px] h-[6px] mb-[15px]" />
          </div>

          <div className="space-y-3">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider bg-[#d8f7ea] text-[#0e5a42] border border-[#28a97d]/20 dark:bg-[#b8fee6]/12 dark:text-[#b8fee6] dark:border-[#b8fee6]/20">
              <span className="w-1.5 h-1.5 rounded-full bg-[#28a97d] dark:bg-[#b8fee6] animate-pulse" />
              Team Polling Workspace
            </span>
            <h1 className="text-4xl sm:text-5xl font-black tracking-tight text-[#0b241e] dark:text-white leading-tight">
              Decisions work{' '}
              <span
                className="italic font-semibold text-[#1c7c5c] dark:text-[#b8fee6]"
                style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
              >
                better
              </span>{' '}
              together.
            </h1>
            <p className="text-sm sm:text-base text-[#49625a] dark:text-[#98b8ad] max-w-md">
              SG ONE — Enterprise Employee Polling &amp; Voting Management
            </p>
          </div>

          {/* Subtle Metric Accent Pills */}
          <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2.5 pt-1">
            <span className="px-3 py-1.5 rounded-xl bg-white/75 dark:bg-[#0d261f]/85 border border-[#0b241e]/[0.08] dark:border-[#b8fee6]/14 text-xs font-semibold text-[#2e4940] dark:text-[#c7dfd7] shadow-sm">
              Instant Ballots
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-[#fbe0d2]/75 dark:bg-[#f4be96]/14 border border-[#df8f65]/20 dark:border-[#f4be96]/22 text-xs font-semibold text-[#6e371b] dark:text-[#f4be96]">
              Live Turnout
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-[#d3eaf6]/80 dark:bg-sky-400/12 border border-[#2c7fa8]/15 dark:border-sky-400/22 text-xs font-semibold text-[#194c69] dark:text-sky-300">
              Verified Access
            </span>
          </div>

          <p className="text-xs text-[#698078] dark:text-[#6c8e82] pt-2">
            &copy; {CURRENT_YEAR} SG ONE System. Internal Enterprise Deployment.
          </p>
        </section>

        {/* Right Signature Deep Forest Login Card */}
        <section className="lg:col-span-6 xl:col-span-5 flex justify-center lg:justify-end">
          <div className="w-full max-w-[408px] rounded-[28px] forest-sidebar p-7 sm:p-8 text-[#ecf7f2]">
            <div className="mb-4">
              <span className="inline-flex items-center px-3 py-1 rounded-full text-[11px] font-bold bg-[#b8fee6]/14 text-[#b8fee6] border border-[#b8fee6]/25">
                Employee Portal
              </span>
            </div>

            <div className="mb-6">
              <h2 className="text-2xl font-extrabold text-white tracking-tight">
                Portal Identification
              </h2>
              <p className="text-xs text-[#98b8ad] mt-1">
                Enter your registered details to access the portal
              </p>
            </div>

            {error && (
              <div className="mb-4 p-3 rounded-xl bg-rose-500/15 border border-rose-400/30 text-xs text-rose-200 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-300" />
                <span>{error}</span>
              </div>
            )}

            {successMsg && (
              <div className="mb-4 p-3 rounded-xl bg-[#b8fee6]/12 border border-[#b8fee6]/28 text-xs text-[#b8fee6] flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{successMsg}</span>
              </div>
            )}

            {!otpStep ? (
              <form onSubmit={handlePortalLogin} className="space-y-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="portal-employee-name"
                    className="block text-[11px] font-bold uppercase tracking-wider text-[#b9d7cc]"
                  >
                    Full Name or Employee ID
                  </label>
                  <div className="h-12 rounded-xl bg-[#051510]/80 border border-[#b8fee6]/18 px-3.5 flex items-center gap-3 focus-within:border-[#b8fee6] focus-within:ring-2 focus-within:ring-[#b8fee6]/20 transition-all">
                    <User className="w-4 h-4 text-[#b8fee6] shrink-0" />
                    <input
                      id="portal-employee-name"
                      type="text"
                      placeholder="e.g. Selvakumar or SGCS001"
                      value={employeeName}
                      onChange={(e) => setEmployeeName(e.target.value)}
                      required
                      className="w-full bg-transparent text-sm text-white placeholder:text-[#6f9285] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="portal-employee-mobile"
                    className="block text-[11px] font-bold uppercase tracking-wider text-[#b9d7cc]"
                  >
                    Registered Mobile Number
                  </label>
                  <div className="h-12 rounded-xl bg-[#051510]/80 border border-[#b8fee6]/18 px-3.5 flex items-center gap-3 focus-within:border-[#b8fee6] focus-within:ring-2 focus-within:ring-[#b8fee6]/20 transition-all">
                    <Smartphone className="w-4 h-4 text-[#b8fee6] shrink-0" />
                    <input
                      id="portal-employee-mobile"
                      type="tel"
                      inputMode="numeric"
                      placeholder="e.g. 9876543210 (10 digits)"
                      value={employeeMobile}
                      onChange={handleEmployeeMobileChange}
                      maxLength={10}
                      required
                      className="w-full bg-transparent text-sm text-white placeholder:text-[#6f9285] focus:outline-none"
                    />
                  </div>
                </div>

                <Button
                  type="submit"
                  size="lg"
                  variant="peach"
                  isLoading={loading}
                  className="w-full h-12 rounded-xl text-sm font-extrabold mt-2"
                >
                  <span>Sign In to Portal</span>
                  {!loading && <ArrowRight className="w-4 h-4" />}
                </Button>

                <p className="text-[11px] text-[#84a79b] text-center leading-relaxed pt-1">
                  Access is automatically routed based on your authorized credentials.
                </p>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp} className="space-y-4">
                <div className="mb-2">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#b8fee6]/12 border border-[#b8fee6]/25 text-[11px] font-semibold text-[#b8fee6] mb-2">
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>Two-Step Verification</span>
                  </div>
                  <h3 className="text-base font-bold text-white">Enter Verification Code</h3>
                  <p className="text-xs text-[#98b8ad] mt-0.5">
                    Code dispatched to{' '}
                    <span className="text-[#b8fee6] font-medium">{employeeMobile}</span>
                  </p>
                </div>

                {devOtp && (
                  <div className="p-3 bg-[#051510]/80 border border-[#b8fee6]/25 rounded-xl text-center">
                    <span className="text-[10px] uppercase tracking-wider text-[#b8fee6] font-bold block mb-1">
                      Development Testing OTP
                    </span>
                    <span className="text-xl font-mono tracking-widest font-bold text-white bg-[#0a231c] px-3 py-1 rounded border border-[#b8fee6]/20 inline-block">
                      {devOtp}
                    </span>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label
                    htmlFor="portal-otp-code"
                    className="block text-[11px] font-bold uppercase tracking-wider text-[#b9d7cc]"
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
                    className="w-full h-12 px-3.5 rounded-xl bg-[#051510]/80 border border-[#b8fee6]/20 text-center tracking-[0.4em] text-lg font-mono font-bold text-white placeholder:text-[#4e6f63] focus:outline-none focus:border-[#b8fee6]"
                  />
                </div>

                <Button
                  type="submit"
                  size="lg"
                  variant="peach"
                  isLoading={loading}
                  className="w-full h-12 rounded-xl text-sm font-extrabold"
                >
                  Verify Code &amp; Login
                </Button>

                <div className="flex items-center justify-between text-xs pt-1">
                  <button
                    type="button"
                    onClick={() => setOtpStep(false)}
                    className="text-[#98b8ad] hover:text-white cursor-pointer"
                  >
                    Change Details
                  </button>
                  <button
                    type="button"
                    disabled={resendCooldown > 0 || loading}
                    onClick={handlePortalLogin}
                    className="text-[#b8fee6] hover:text-white disabled:text-[#557469] disabled:cursor-not-allowed flex items-center gap-1 cursor-pointer"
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
