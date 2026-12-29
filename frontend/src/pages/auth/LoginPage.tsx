import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../../context/AuthContext';
import { ThemeToggleButton } from '../../components/ui';
import { PollPosterWallBackdrop } from '../../components/auth/PollPosterWallBackdrop';
import { useTheme } from '../../context/ThemeContext';
import mascotThinking from '../../assets/login/mascot-thinking.webp';
import mascotThinkingBlink from '../../assets/login/mascot-thinking-blink.webp';
import mascotHiding from '../../assets/login/mascot-hiding.webp';
import mascotWaving from '../../assets/login/mascot-waving.webp';
import mascotWavingBlink from '../../assets/login/mascot-waving-blink.webp';
import mascotHappy from '../../assets/login/mascot-happy.webp';
import mascotHappyBlink from '../../assets/login/mascot-happy-blink.webp';
import {
  Vote,
  User,
  Smartphone,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  KeyRound,
  Eye,
  EyeOff,
  Lock,
  Sparkles,
  MessageCircle,
  Check,
  ShieldCheck,
} from 'lucide-react';

type MascotPose = 'thinking' | 'hiding' | 'waving' | 'happy';
type FocusedField = 'name' | 'mobile' | 'otp' | null;

const CURRENT_YEAR = new Date().getFullYear();

const MASCOT_ASSETS: Record<MascotPose, string> = {
  thinking: mascotThinking,
  hiding: mascotHiding,
  waving: mascotWaving,
  happy: mascotHappy,
};

const MASCOT_BLINK_ASSETS: Partial<Record<MascotPose, string>> = {
  thinking: mascotThinkingBlink,
  waving: mascotWavingBlink,
  happy: mascotHappyBlink,
};

const MASCOT_ALTS: Record<MascotPose, string> = {
  thinking: 'SG ONE assistant looking down curiously',
  hiding: 'SG ONE assistant covering eyes for privacy',
  waving: 'SG ONE assistant waving warmly',
  happy: 'SG ONE assistant smiling happily',
};

const EMOTION_PARTICLES: Array<{ id: number; x: number; y: number; delay: number; size: number }> = [
  { id: 0, x: -78, y: -12, delay: 0, size: 11 },
  { id: 1, x: 76, y: -18, delay: 0.35, size: 12 },
  { id: 2, x: -62, y: -56, delay: 0.7, size: 9 },
  { id: 3, x: 64, y: -58, delay: 0.2, size: 10 },
];

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { isDark } = useTheme();
  const { loginEmployee, verifyEmployeeOtp } = useAuth();

  const [loading, setLoading] = useState(false);
  const [loginSuccess, setLoginSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Single Portal Form
  const [employeeName, setEmployeeName] = useState('');
  const [employeeMobile, setEmployeeMobile] = useState('');
  const [showMobile, setShowMobile] = useState(false);
  const [focusedField, setFocusedField] = useState<FocusedField>(null);
  const [isBlinking, setIsBlinking] = useState(false);
  const [isButtonHovered, setIsButtonHovered] = useState(false);
  const [keystrokePulse, setKeystrokePulse] = useState(0);
  const [errorShakeKey, setErrorShakeKey] = useState(0);
  const [otpStep, setOtpStep] = useState(false);
  const [otpValue, setOtpValue] = useState('');
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const cooldownRef = useRef<number | null>(null);
  const navTimerRef = useRef<number | null>(null);
  const blinkTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (cooldownRef.current !== null) {
        window.clearInterval(cooldownRef.current);
      }
      if (navTimerRef.current !== null) {
        window.clearTimeout(navTimerRef.current);
      }
      if (blinkTimerRef.current !== null) {
        window.clearTimeout(blinkTimerRef.current);
      }
    };
  }, []);

  // Natural randomized eye-blink loop (with occasional playful double-blink)
  useEffect(() => {
    let cancelled = false;

    const scheduleNextBlink = () => {
      const waitMs = 2400 + Math.random() * 2600;
      blinkTimerRef.current = window.setTimeout(() => {
        if (cancelled) return;
        setIsBlinking(true);
        const doDouble = Math.random() < 0.28;
        blinkTimerRef.current = window.setTimeout(() => {
          if (cancelled) return;
          setIsBlinking(false);
          if (doDouble) {
            blinkTimerRef.current = window.setTimeout(() => {
              if (cancelled) return;
              setIsBlinking(true);
              blinkTimerRef.current = window.setTimeout(() => {
                if (cancelled) return;
                setIsBlinking(false);
                scheduleNextBlink();
              }, 110);
            }, 120);
          } else {
            scheduleNextBlink();
          }
        }, 135);
      }, waitMs);
    };

    scheduleNextBlink();
    return () => {
      cancelled = true;
      if (blinkTimerRef.current !== null) {
        window.clearTimeout(blinkTimerRef.current);
      }
    };
  }, []);

  const triggerErrorFeedback = (message: string) => {
    setError(message);
    setErrorShakeKey((k) => k + 1);
  };

  const handleEmployeeNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setEmployeeName(e.target.value);
    setKeystrokePulse((k) => k + 1);
  };

  const handleEmployeeMobileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 10);
    setEmployeeMobile(digitsOnly);
    setKeystrokePulse((k) => k + 1);
  };

  const navigateWithCelebration = (targetPath: string) => {
    setLoginSuccess(true);
    setError(null);
    if (navTimerRef.current !== null) {
      window.clearTimeout(navTimerRef.current);
    }
    navTimerRef.current = window.setTimeout(() => {
      navigate(targetPath);
    }, 650);
  };

  // Unified Portal Login Submission
  const handlePortalLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    const digits = employeeMobile.replace(/\D/g, '');
    if (!employeeName.trim()) {
      triggerErrorFeedback('Please enter your Full Name or Employee ID.');
      return;
    }
    if (!digits) {
      triggerErrorFeedback('Please enter your 10-digit registered mobile number.');
      return;
    }
    if (!/^[6-9]\d{9}$/.test(digits)) {
      triggerErrorFeedback('Please enter a valid 10-digit mobile number (starts with 6, 7, 8, or 9).');
      return;
    }

    setLoading(true);
    try {
      const finalMobile = `+91${digits}`;
      const res = await loginEmployee({
        full_name: employeeName.trim(),
        mobile_number: finalMobile,
      });

      // Direct login when OTP is disabled: celebrate briefly then route based on resolved role
      if (res.access) {
        navigateWithCelebration(res.role === 'admin' ? '/admin' : '/employee');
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
      triggerErrorFeedback(err.response?.data?.error || 'Authentication failed. Please verify your details.');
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
      navigateWithCelebration(res?.role === 'admin' ? '/admin' : '/employee');
    } catch (err: any) {
      triggerErrorFeedback(err.response?.data?.error || 'Verification failed. Please re-check code.');
    } finally {
      setLoading(false);
    }
  };

  // Derived validation & interactive mascot states
  const trimmedName = employeeName.trim();
  const isNameReady = trimmedName.length >= 3;
  const isMobileValid = /^[6-9]\d{9}$/.test(employeeMobile);

  let mascotPose: MascotPose = 'thinking';
  let bubbleText = 'Who are we saying hi to?';
  let bubbleSide: 'left' | 'right' = 'right';
  let bubbleTone: 'neutral' | 'success' | 'privacy' | 'error' = 'neutral';
  let BubbleIcon: React.FC<{ className?: string }> = MessageCircle;

  if (loginSuccess) {
    mascotPose = 'waving';
    bubbleText = "You're in — welcome!";
    bubbleSide = 'right';
    bubbleTone = 'success';
    BubbleIcon = Sparkles;
  } else if (loading) {
    mascotPose = 'happy';
    bubbleText = 'Checking your pass...';
    bubbleSide = 'right';
    bubbleTone = 'neutral';
    BubbleIcon = Sparkles;
  } else if (error) {
    mascotPose = 'thinking';
    bubbleText = 'Oops, check your details!';
    bubbleSide = 'left';
    bubbleTone = 'error';
    BubbleIcon = AlertCircle;
  } else if (otpStep) {
    mascotPose = otpValue.trim().length === 6 ? 'happy' : 'hiding';
    bubbleText = otpValue.trim().length === 6 ? 'Code ready — tap verify!' : 'Your code is safe!';
    bubbleSide = otpValue.trim().length === 6 ? 'right' : 'left';
    bubbleTone = otpValue.trim().length === 6 ? 'success' : 'privacy';
    BubbleIcon = otpValue.trim().length === 6 ? CheckCircle2 : Lock;
  } else if (focusedField === 'mobile') {
    if (showMobile) {
      mascotPose = 'waving';
      bubbleText = 'Number visible — hi there!';
      bubbleSide = 'right';
      bubbleTone = 'neutral';
      BubbleIcon = Eye;
    } else if (isMobileValid) {
      mascotPose = 'hiding';
      bubbleText = 'All set — ready to go!';
      bubbleSide = 'left';
      bubbleTone = 'success';
      BubbleIcon = ShieldCheck;
    } else {
      mascotPose = 'hiding';
      bubbleText = 'Your number is safe!';
      bubbleSide = 'left';
      bubbleTone = 'privacy';
      BubbleIcon = Lock;
    }
  } else if (focusedField === 'name') {
    if (isNameReady) {
      mascotPose = 'happy';
      bubbleText = 'Found you — lovely!';
      bubbleSide = 'right';
      bubbleTone = 'success';
      BubbleIcon = CheckCircle2;
    } else if (trimmedName.length > 0) {
      mascotPose = 'thinking';
      bubbleText = 'Nice start... keep going!';
      bubbleSide = 'right';
      bubbleTone = 'neutral';
      BubbleIcon = Sparkles;
    } else {
      mascotPose = 'thinking';
      bubbleText = 'Enter your name or ID';
      bubbleSide = 'right';
      bubbleTone = 'neutral';
      BubbleIcon = MessageCircle;
    }
  } else if (isButtonHovered && isNameReady && isMobileValid) {
    mascotPose = 'happy';
    bubbleText = "Let's go — tap in!";
    bubbleSide = 'right';
    bubbleTone = 'success';
    BubbleIcon = Sparkles;
  } else if (isNameReady && isMobileValid) {
    mascotPose = 'happy';
    bubbleText = 'Ready when you are!';
    bubbleSide = 'right';
    bubbleTone = 'success';
    BubbleIcon = CheckCircle2;
  } else if (isNameReady) {
    mascotPose = 'happy';
    bubbleText = 'Now add your mobile!';
    bubbleSide = 'right';
    bubbleTone = 'success';
    BubbleIcon = CheckCircle2;
  }

  // Expressive head/body motion choreographed to current emotion & typing position
  const nameTrackX = Math.max(-6, Math.min(6, -6 + trimmedName.length * 0.85));
  const nameTrackTilt = Math.max(-2.6, Math.min(2.6, -2.6 + trimmedName.length * 0.36));
  const typingBob = keystrokePulse % 2 === 0 ? 0 : -2.5;
  const shouldShowBlink = isBlinking && Boolean(MASCOT_BLINK_ASSETS[mascotPose]);
  const showSparkles =
    loginSuccess ||
    mascotPose === 'waving' ||
    (mascotPose === 'happy' && (isNameReady || isButtonHovered));

  const emotionAnimate = loginSuccess
    ? {
        x: 0,
        y: [0, -10, -2, -8, 0],
        rotate: [0, -4, 4, -3, 3, 0],
        scale: 1.06,
      }
    : loading
    ? {
        x: 0,
        y: [0, -4, 0],
        rotate: [-1.5, 1.5, -1.5],
        scale: 1.03,
      }
    : error
    ? {
        x: [0, -8, 8, -6, 5, -2, 0],
        y: 0,
        rotate: [0, -2.5, 2.5, -1.5, 1, 0],
        scale: 0.99,
      }
    : mascotPose === 'hiding'
    ? {
        x: [0, -1.5, 1.5, -1, 0],
        y: 2 + typingBob * 0.45,
        rotate: [-2.2, 2.2, -1.5, 0],
        scale: 1.02,
      }
    : mascotPose === 'waving'
    ? {
        x: 0,
        y: [0, -4, 0],
        rotate: [-2.5, 3.8, -2, 3, -2.5],
        scale: 1.04,
      }
    : isButtonHovered
    ? {
        x: 0,
        y: -5,
        rotate: 1.2,
        scale: 1.05,
      }
    : focusedField === 'name'
    ? {
        x: nameTrackX,
        y: -2 + typingBob,
        rotate: nameTrackTilt,
        scale: 1.03,
      }
    : mascotPose === 'happy'
    ? {
        x: 0,
        y: [0, -4, 0],
        rotate: [-1.2, 1.4, -1.2],
        scale: 1.02,
      }
    : {
        x: 0,
        y: [0, -3.5, 0],
        rotate: [-1, 1, -1],
        scale: 1,
      };

  const emotionTransition = loginSuccess
    ? { duration: 0.65, ease: 'easeInOut' as const }
    : loading
    ? { duration: 0.9, repeat: Infinity, ease: 'easeInOut' as const }
    : error
    ? { duration: 0.45, ease: 'easeOut' as const }
    : mascotPose === 'waving'
    ? { duration: 1.6, repeat: Infinity, ease: 'easeInOut' as const }
    : mascotPose === 'hiding'
    ? { duration: 0.55, ease: 'easeOut' as const }
    : focusedField === 'name' || isButtonHovered
    ? { type: 'spring' as const, stiffness: 260, damping: 18 }
    : { duration: 3.4, repeat: Infinity, ease: 'easeInOut' as const };

  const bubbleClasses =
    bubbleTone === 'success'
      ? isDark
        ? 'bg-[#10241c]/95 border-emerald-400/35 text-emerald-300 shadow-[0_10px_28px_rgba(16,185,129,0.2)]'
        : 'bg-white/95 border-emerald-300 text-emerald-700 shadow-[0_10px_28px_rgba(16,185,129,0.16)]'
      : bubbleTone === 'privacy'
      ? isDark
        ? 'bg-[#241b12]/95 border-amber-400/35 text-amber-300 shadow-[0_10px_28px_rgba(245,158,11,0.2)]'
        : 'bg-white/95 border-amber-300 text-amber-700 shadow-[0_10px_28px_rgba(245,158,11,0.16)]'
      : bubbleTone === 'error'
      ? isDark
        ? 'bg-[#261218]/95 border-rose-400/35 text-rose-300 shadow-[0_10px_28px_rgba(244,63,94,0.2)]'
        : 'bg-white/95 border-rose-300 text-rose-700 shadow-[0_10px_28px_rgba(244,63,94,0.14)]'
      : isDark
      ? 'bg-[#1d1f28]/95 border-white/[0.16] text-zinc-100 shadow-[0_10px_28px_rgba(0,0,0,0.45)]'
      : 'bg-white/95 border-[#6e4a24]/15 text-zinc-800 shadow-[0_10px_28px_rgba(48,30,14,0.14)]';

  return (
    <div className="v32-shell min-h-[100dvh] flex flex-col items-center justify-center relative overflow-hidden px-4 py-14 sm:py-10 transition-colors duration-300">
      {/* Subtle Netflix-style angled poll poster wall backdrop */}
      <PollPosterWallBackdrop />

      {/* Top-Left Brand Pill */}
      <div
        className={`fixed top-4 left-4 sm:top-5 sm:left-5 z-20 inline-flex items-center gap-2 px-3 py-1.5 rounded-full backdrop-blur-md border shadow-lg ${
          isDark
            ? 'bg-black/60 border-white/18 text-white'
            : 'bg-[#F5EBD8]/92 border-[#6e4a24]/25 text-[#1c140d]'
        }`}
      >
        <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-[#fb923c] to-[#ea580c] flex items-center justify-center text-white shrink-0 shadow-[0_3px_10px_rgba(234,88,12,0.4)]">
          <Vote className="w-3.5 h-3.5 keep-white" />
        </div>
        <span className="text-xs font-black tracking-tight">SG ONE</span>
        <span className="hidden sm:inline-flex items-center gap-1 pl-2 ml-0.5 border-l border-current/15 text-[10px] font-semibold text-emerald-500">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
          Online
        </span>
      </div>

      {/* Top-Right Theme Toggle */}
      <div
        className={`fixed top-4 right-4 sm:top-5 sm:right-5 z-20 p-1 rounded-full backdrop-blur-md border shadow-lg transition-colors ${
          isDark
            ? 'bg-black/60 border-white/18'
            : 'bg-[#F5EBD8]/92 border-[#6e4a24]/25'
        }`}
      >
        <ThemeToggleButton variant="segmented" />
      </div>

      {/* Centered Cozy Interactive Login Card (inspired by animated mascot video) */}
      <motion.main
        initial={{ opacity: 0, y: 22, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className={`relative z-10 w-full max-w-[450px] rounded-[34px] px-4 pt-6 pb-5 sm:px-6 sm:pt-7 sm:pb-6 border backdrop-blur-2xl transition-colors ${
          isDark
            ? 'bg-[#121319]/78 border-white/[0.15] shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_32px_90px_rgba(0,0,0,0.78)]'
            : 'bg-[#FAF2E4]/88 border-white/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_28px_72px_-12px_rgba(48,30,14,0.3)]'
        }`}
      >
        {/* Top Ambient Soft Glow */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute -top-16 left-1/2 -translate-x-1/2 w-64 h-40 rounded-full blur-3xl ${
            isDark ? 'bg-orange-500/18' : 'bg-orange-400/22'
          }`}
        />

        {/* Top Header */}
        <div className="relative z-10 text-center px-2">
          <div
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-bold tracking-[0.14em] uppercase border mb-3 ${
              isDark
                ? 'bg-orange-500/14 border-orange-400/30 text-orange-300'
                : 'bg-white/90 border-orange-500/25 text-orange-700 shadow-sm'
            }`}
          >
            <Sparkles className="w-3 h-3 text-orange-500" />
            <span>SG ONE · Polling Console</span>
          </div>

          <h1
            className={`text-[30px] sm:text-[34px] font-black tracking-tight leading-[1.06] ${
              isDark ? 'text-white' : 'text-[#2b1f14]'
            }`}
          >
            {otpStep ? (
              <>
                Verify your{' '}
                <span className="bg-gradient-to-r from-[#f59e0b] via-[#fb923c] to-[#ea580c] bg-clip-text text-transparent">
                  passcode!
                </span>
              </>
            ) : (
              <>
                Welcome back,{' '}
                <span className="bg-gradient-to-r from-[#f59e0b] via-[#fb923c] to-[#ea580c] bg-clip-text text-transparent">
                  friend!
                </span>
              </>
            )}
          </h1>

          <p
            className={`text-xs sm:text-[13px] mt-1.5 font-medium ${
              isDark ? 'text-zinc-400' : 'text-[#6a5644]'
            }`}
          >
            {otpStep
              ? `Enter the 6-digit OTP sent to +91${employeeMobile}`
              : 'Sign in to cast verified votes & track live results.'}
          </p>
        </div>

        {/* Interactive Mascot Stage (peeks snugly over the form card's top edge) */}
        <div className="relative z-10 h-[176px] sm:h-[192px] w-full flex items-end justify-center mt-1 -mb-[10px] sm:-mb-[12px] pointer-events-none select-none">
          {/* Dynamic Floating Speech Bubble */}
          <AnimatePresence mode="wait">
            <motion.div
              key={`${bubbleSide}-${bubbleTone}-${bubbleText}`}
              initial={{ opacity: 0, y: 8, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -4, scale: 0.94 }}
              transition={{ duration: 0.22, ease: 'easeOut' }}
              className={`absolute top-3 sm:top-4 z-20 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-2xl border text-[11px] font-bold whitespace-nowrap backdrop-blur-md ${bubbleClasses} ${
                bubbleSide === 'left'
                  ? 'left-1 sm:left-0'
                  : 'right-1 sm:right-0'
              }`}
            >
              <BubbleIcon className="w-3.5 h-3.5 shrink-0" />
              <span>{bubbleText}</span>
              {/* Bubble tail pointer */}
              <span
                aria-hidden="true"
                className={`absolute -bottom-[5px] w-2.5 h-2.5 rotate-45 border-b border-r ${
                  bubbleSide === 'left' ? 'right-5' : 'left-5'
                } ${
                  bubbleTone === 'success'
                    ? isDark
                      ? 'bg-[#10241c] border-emerald-400/35'
                      : 'bg-white border-emerald-300'
                    : bubbleTone === 'privacy'
                    ? isDark
                      ? 'bg-[#241b12] border-amber-400/35'
                      : 'bg-white border-amber-300'
                    : bubbleTone === 'error'
                    ? isDark
                      ? 'bg-[#261218] border-rose-400/35'
                      : 'bg-white border-rose-300'
                    : isDark
                    ? 'bg-[#1d1f28] border-white/[0.16]'
                    : 'bg-white border-[#6e4a24]/15'
                }`}
              />
            </motion.div>
          </AnimatePresence>

          {/* Subtle warm halo directly behind mascot */}
          <div
            aria-hidden="true"
            className={`absolute bottom-4 w-44 h-44 rounded-full blur-2xl ${
              mascotPose === 'hiding'
                ? isDark
                  ? 'bg-amber-500/20'
                  : 'bg-amber-400/28'
                : mascotPose === 'waving'
                ? isDark
                  ? 'bg-orange-400/22'
                  : 'bg-orange-300/35'
                : isDark
                ? 'bg-orange-500/14'
                : 'bg-orange-300/25'
            } transition-colors duration-300`}
          />

          {/* Floating Emotion Sparkles */}
          <AnimatePresence>
            {showSparkles &&
              EMOTION_PARTICLES.map((p) => (
                <motion.span
                  key={`${loginSuccess ? 'win' : mascotPose}-${p.id}`}
                  aria-hidden="true"
                  initial={{ opacity: 0, scale: 0, x: p.x * 0.55, y: p.y * 0.5 }}
                  animate={{
                    opacity: [0, 1, 0],
                    scale: loginSuccess ? [0.5, 1.35, 0.4] : [0.4, 1, 0.4],
                    x: p.x,
                    y: [p.y + 8, p.y - (loginSuccess ? 26 : 12)],
                    rotate: [0, 90, 180],
                  }}
                  exit={{ opacity: 0, scale: 0 }}
                  transition={{
                    duration: loginSuccess ? 0.75 : 2.1,
                    delay: loginSuccess ? p.id * 0.06 : p.delay,
                    repeat: loginSuccess ? 0 : Infinity,
                    ease: 'easeInOut',
                  }}
                  style={{ fontSize: `${p.size}px` }}
                  className={`absolute bottom-[82px] left-1/2 z-10 pointer-events-none select-none font-black ${
                    loginSuccess || bubbleTone === 'success'
                      ? 'text-emerald-400 drop-shadow-[0_0_8px_rgba(52,211,153,0.75)]'
                      : 'text-amber-400 drop-shadow-[0_0_8px_rgba(251,191,36,0.7)]'
                  }`}
                >
                  ✦
                </motion.span>
              ))}
          </AnimatePresence>

          {/* Subtle Shy Lock Glint when covering eyes */}
          <AnimatePresence>
            {mascotPose === 'hiding' && (
              <motion.span
                aria-hidden="true"
                initial={{ opacity: 0, scale: 0.5, y: 8 }}
                animate={{ opacity: [0.65, 1, 0.65], scale: [0.95, 1.08, 0.95], y: [0, -5, 0] }}
                exit={{ opacity: 0, scale: 0.5 }}
                transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
                className={`absolute bottom-[98px] right-[68px] sm:right-[78px] z-20 w-6 h-6 rounded-full flex items-center justify-center border shadow-md ${
                  isDark
                    ? 'bg-[#2a1f12]/90 border-amber-400/40 text-amber-300'
                    : 'bg-white/95 border-amber-300 text-amber-600'
                }`}
              >
                <Lock className="w-3 h-3" />
              </motion.span>
            )}
          </AnimatePresence>

          {/* Preloaded Stacked Mascot Poses + Blink Frames (reactive emotions & 60fps blink!) */}
          <motion.div
            key={error ? `shake-${errorShakeKey}` : 'mascot-stage'}
            animate={emotionAnimate}
            transition={emotionTransition}
            style={{ transformOrigin: '50% 88%' }}
            className="relative w-[186px] h-[186px] sm:w-[202px] sm:h-[202px]"
          >
            {(['thinking', 'hiding', 'waving', 'happy'] as MascotPose[]).map((pose) => {
              const active = mascotPose === pose;
              const blinkSrc = MASCOT_BLINK_ASSETS[pose];
              const poseIsBlinking = active && shouldShowBlink && Boolean(blinkSrc);
              return (
                <React.Fragment key={pose}>
                  <img
                    src={MASCOT_ASSETS[pose]}
                    alt={MASCOT_ALTS[pose]}
                    aria-hidden={!active || poseIsBlinking}
                    draggable={false}
                    className={`absolute inset-0 w-full h-full object-contain object-bottom transition-all duration-200 ease-out drop-shadow-[0_10px_22px_rgba(0,0,0,0.22)] ${
                      active && !poseIsBlinking
                        ? 'opacity-100 scale-100'
                        : active && poseIsBlinking
                        ? 'opacity-0 scale-100 duration-[55ms]'
                        : 'opacity-0 scale-[0.95] translate-y-1.5'
                    }`}
                  />
                  {blinkSrc && (
                    <img
                      src={blinkSrc}
                      alt=""
                      aria-hidden="true"
                      draggable={false}
                      className={`absolute inset-0 w-full h-full object-contain object-bottom transition-opacity duration-[55ms] ease-out drop-shadow-[0_10px_22px_rgba(0,0,0,0.22)] ${
                        poseIsBlinking ? 'opacity-100 scale-100' : 'opacity-0 scale-100'
                      }`}
                    />
                  )}
                </React.Fragment>
              );
            })}
          </motion.div>
        </div>

        {/* Inner Soft Rounded Form Card */}
        <section
          className={`relative z-20 rounded-[26px] p-5 sm:p-6 border backdrop-blur-xl transition-colors ${
            isDark
              ? 'bg-[#191b22]/94 border-white/[0.11] shadow-[0_18px_42px_rgba(0,0,0,0.52),inset_0_1px_0_rgba(255,255,255,0.08)]'
              : 'bg-white/96 border-[#6e4a24]/12 shadow-[0_20px_44px_-16px_rgba(48,30,14,0.24),inset_0_1px_0_rgba(255,255,255,1)]'
          }`}
        >
          {/* Feedback Messages */}
          <AnimatePresence>
            {error && (
              <motion.div
                initial={{ opacity: 0, height: 0, marginBottom: 0 }}
                animate={{ opacity: 1, height: 'auto', marginBottom: 14 }}
                exit={{ opacity: 0, height: 0, marginBottom: 0 }}
                className="overflow-hidden"
              >
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-500 dark:text-rose-300 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500" />
                  <span>{error}</span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {successMsg && (
            <div className="mb-3.5 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-600 dark:text-emerald-300 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-500" />
              <span>{successMsg}</span>
            </div>
          )}

          {!otpStep ? (
            <form onSubmit={handlePortalLogin} className="space-y-4">
              {/* Field 1: Full Name or Employee ID */}
              <div className="space-y-1.5">
                <label
                  htmlFor="portal-employee-name"
                  className={`block text-[11.5px] font-bold tracking-tight pl-0.5 ${
                    isDark ? 'text-zinc-200' : 'text-[#3a2a1c]'
                  }`}
                >
                  Full Name or Employee ID
                </label>
                <div
                  className={`h-[52px] rounded-2xl border px-2 pr-3 flex items-center gap-2.5 transition-all ${
                    focusedField === 'name'
                      ? isDark
                        ? 'bg-[#121318] border-orange-500 ring-4 ring-orange-500/15'
                        : 'bg-white border-orange-500 ring-4 ring-orange-500/15 shadow-sm'
                      : isDark
                      ? 'bg-[#121318]/90 border-white/[0.1] hover:border-white/[0.18]'
                      : 'bg-[#f6efe3] border-[#6e4a24]/14 hover:border-[#6e4a24]/25'
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-all ${
                      focusedField === 'name'
                        ? 'bg-gradient-to-br from-[#fb923c] to-[#ea580c] text-white shadow-[0_4px_12px_rgba(234,88,12,0.35)] keep-white'
                        : isDark
                        ? 'bg-orange-500/16 text-orange-400'
                        : 'bg-orange-500/14 text-orange-600'
                    }`}
                  >
                    <User className="w-4 h-4" />
                  </div>

                  <input
                    id="portal-employee-name"
                    type="text"
                    autoComplete="username"
                    placeholder="e.g. Selvakumar or admin"
                    value={employeeName}
                    onChange={handleEmployeeNameChange}
                    onFocus={() => setFocusedField('name')}
                    onBlur={() => setFocusedField((f) => (f === 'name' ? null : f))}
                    required
                    className={`login-input w-full bg-transparent text-sm font-medium focus:outline-none ${
                      isDark
                        ? 'text-white placeholder:text-zinc-500'
                        : 'text-[#2b1f14] placeholder:text-[#9c8977]'
                    }`}
                  />

                  <AnimatePresence>
                    {isNameReady && (
                      <motion.span
                        initial={{ opacity: 0, scale: 0.5 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.5 }}
                        transition={{ type: 'spring', stiffness: 450, damping: 22 }}
                        className="w-6 h-6 rounded-full bg-emerald-500/18 border border-emerald-500/35 text-emerald-500 flex items-center justify-center shrink-0"
                        title="Looks good"
                      >
                        <Check className="w-3.5 h-3.5 stroke-[2.8]" />
                      </motion.span>
                    )}
                  </AnimatePresence>
                </div>
              </div>

              {/* Field 2: Registered Mobile Number (masked by default for privacy animation!) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between pl-0.5">
                  <label
                    htmlFor="portal-employee-mobile"
                    className={`block text-[11.5px] font-bold tracking-tight ${
                      isDark ? 'text-zinc-200' : 'text-[#3a2a1c]'
                    }`}
                  >
                    Registered Mobile Number
                  </label>
                  <span
                    className={`text-[10px] font-semibold transition-colors ${
                      isMobileValid
                        ? 'text-emerald-500'
                        : isDark
                        ? 'text-zinc-500'
                        : 'text-[#8c7763]'
                    }`}
                  >
                    {employeeMobile.length}/10 digits
                  </span>
                </div>
                <div
                  className={`h-[52px] rounded-2xl border px-2 pr-2 flex items-center gap-2.5 transition-all ${
                    focusedField === 'mobile'
                      ? isDark
                        ? 'bg-[#121318] border-orange-500 ring-4 ring-orange-500/15'
                        : 'bg-white border-orange-500 ring-4 ring-orange-500/15 shadow-sm'
                      : isDark
                      ? 'bg-[#121318]/90 border-white/[0.1] hover:border-white/[0.18]'
                      : 'bg-[#f6efe3] border-[#6e4a24]/14 hover:border-[#6e4a24]/25'
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-all ${
                      focusedField === 'mobile'
                        ? 'bg-gradient-to-br from-[#fb923c] to-[#ea580c] text-white shadow-[0_4px_12px_rgba(234,88,12,0.35)] keep-white'
                        : isDark
                        ? 'bg-orange-500/16 text-orange-400'
                        : 'bg-orange-500/14 text-orange-600'
                    }`}
                  >
                    {focusedField === 'mobile' && !showMobile ? (
                      <Lock className="w-4 h-4" />
                    ) : (
                      <Smartphone className="w-4 h-4" />
                    )}
                  </div>

                  <span
                    className={`text-xs font-mono font-bold pr-2 border-r shrink-0 ${
                      isDark
                        ? 'text-zinc-400 border-white/10'
                        : 'text-[#6e5a46] border-[#6e4a24]/18'
                    }`}
                  >
                    +91
                  </span>

                  <input
                    id="portal-employee-mobile"
                    type={showMobile ? 'tel' : 'password'}
                    inputMode="numeric"
                    autoComplete="tel-national"
                    placeholder="••••••••••"
                    value={employeeMobile}
                    onChange={handleEmployeeMobileChange}
                    onFocus={() => setFocusedField('mobile')}
                    onBlur={() => setFocusedField((f) => (f === 'mobile' ? null : f))}
                    maxLength={10}
                    required
                    className={`login-input w-full bg-transparent text-sm font-semibold tracking-wider focus:outline-none ${
                      isDark
                        ? 'text-white placeholder:text-zinc-500'
                        : 'text-[#2b1f14] placeholder:text-[#9c8977]'
                    }`}
                  />

                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => setShowMobile((prev) => !prev)}
                    aria-label={showMobile ? 'Hide mobile number' : 'Show mobile number'}
                    title={showMobile ? 'Hide mobile number' : 'Show mobile number'}
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                      isDark
                        ? 'text-zinc-300 hover:text-orange-400 hover:bg-white/[0.08]'
                        : 'text-[#6e5640] hover:text-orange-600 hover:bg-[#eadbc4]/85'
                    }`}
                  >
                    {showMobile ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Animated Submit Button */}
              <motion.button
                type="submit"
                disabled={loading || loginSuccess}
                onHoverStart={() => setIsButtonHovered(true)}
                onHoverEnd={() => setIsButtonHovered(false)}
                whileHover={{ scale: loading || loginSuccess ? 1 : 1.015 }}
                whileTap={{ scale: loading || loginSuccess ? 1 : 0.985 }}
                className={`w-full h-[50px] rounded-2xl text-sm font-bold text-white keep-white flex items-center justify-center gap-2 transition-all cursor-pointer mt-2 shadow-[0_10px_24px_-6px_rgba(234,88,12,0.5)] disabled:cursor-default ${
                  loginSuccess
                    ? 'bg-gradient-to-r from-emerald-500 to-teal-600 shadow-[0_10px_24px_-6px_rgba(16,185,129,0.55)]'
                    : 'bg-gradient-to-r from-[#fb923c] via-[#f97316] to-[#ea580c] hover:brightness-105'
                }`}
              >
                {loginSuccess ? (
                  <motion.span
                    initial={{ scale: 0.8, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    className="inline-flex items-center gap-2 keep-white"
                  >
                    <span>You're in!</span>
                    <CheckCircle2 className="w-4 h-4 keep-white" />
                  </motion.span>
                ) : loading ? (
                  <span className="inline-flex items-center gap-1.5" aria-label="Signing in">
                    {[0, 1, 2].map((i) => (
                      <motion.span
                        key={i}
                        animate={{ scale: [0.8, 1.35, 0.8], opacity: [0.55, 1, 0.55] }}
                        transition={{
                          duration: 0.75,
                          repeat: Infinity,
                          delay: i * 0.14,
                          ease: 'easeInOut',
                        }}
                        className="w-2 h-2 rounded-full bg-white"
                      />
                    ))}
                  </span>
                ) : (
                  <>
                    <span className="keep-white">Let me in</span>
                    <ArrowRight className="w-4 h-4 keep-white" />
                  </>
                )}
              </motion.button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div className="flex items-center justify-center">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/12 border border-amber-500/25 text-[11px] font-semibold text-amber-500">
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Two-Step Verification</span>
                </div>
              </div>

              {devOtp && (
                <div
                  className={`p-3 rounded-xl text-center border ${
                    isDark
                      ? 'bg-[#121318] border-amber-500/30'
                      : 'bg-amber-50 border-amber-200'
                  }`}
                >
                  <span className="text-[10px] uppercase tracking-wider text-amber-500 font-bold block mb-1">
                    Development Testing OTP
                  </span>
                  <span
                    className={`text-xl font-mono tracking-widest font-bold px-3 py-1 rounded border inline-block ${
                      isDark
                        ? 'text-white bg-[#191b22] border-white/10'
                        : 'text-zinc-900 bg-white border-amber-200'
                    }`}
                  >
                    {devOtp}
                  </span>
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="portal-otp-code"
                  className={`block text-[11.5px] font-bold tracking-tight text-center ${
                    isDark ? 'text-zinc-200' : 'text-[#3a2a1c]'
                  }`}
                >
                  6-Digit Verification Code
                </label>
                <input
                  id="portal-otp-code"
                  type="text"
                  inputMode="numeric"
                  placeholder="••••••"
                  value={otpValue}
                  onChange={(e) => setOtpValue(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  onFocus={() => setFocusedField('otp')}
                  onBlur={() => setFocusedField((f) => (f === 'otp' ? null : f))}
                  maxLength={6}
                  required
                  className={`w-full h-[52px] px-4 rounded-2xl border text-center tracking-[0.45em] text-lg font-mono font-bold focus:outline-none focus:border-orange-500 focus:ring-4 focus:ring-orange-500/15 transition-all ${
                    isDark
                      ? 'bg-[#121318] border-white/[0.1] text-white placeholder:text-zinc-600'
                      : 'bg-[#f6efe3] border-[#6e4a24]/14 text-[#2b1f14] placeholder:text-[#9c8977]'
                  }`}
                />
              </div>

              <motion.button
                type="submit"
                disabled={loading || loginSuccess}
                whileHover={{ scale: loading || loginSuccess ? 1 : 1.015 }}
                whileTap={{ scale: loading || loginSuccess ? 1 : 0.985 }}
                className={`w-full h-[50px] rounded-2xl text-sm font-bold text-white keep-white flex items-center justify-center gap-2 transition-all cursor-pointer shadow-[0_10px_24px_-6px_rgba(234,88,12,0.5)] ${
                  loginSuccess
                    ? 'bg-gradient-to-r from-emerald-500 to-teal-600'
                    : 'bg-gradient-to-r from-[#fb923c] via-[#f97316] to-[#ea580c] hover:brightness-105'
                }`}
              >
                {loginSuccess ? (
                  <>
                    <span>You're in!</span>
                    <CheckCircle2 className="w-4 h-4 keep-white" />
                  </>
                ) : loading ? (
                  <span className="inline-flex items-center gap-1.5" aria-label="Verifying">
                    {[0, 1, 2].map((i) => (
                      <motion.span
                        key={i}
                        animate={{ scale: [0.8, 1.35, 0.8], opacity: [0.55, 1, 0.55] }}
                        transition={{
                          duration: 0.75,
                          repeat: Infinity,
                          delay: i * 0.14,
                          ease: 'easeInOut',
                        }}
                        className="w-2 h-2 rounded-full bg-white"
                      />
                    ))}
                  </span>
                ) : (
                  <>
                    <span className="keep-white">Verify Code &amp; Login</span>
                    <ArrowRight className="w-4 h-4 keep-white" />
                  </>
                )}
              </motion.button>

              <div className="flex items-center justify-between text-xs pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setOtpStep(false);
                    setError(null);
                  }}
                  className={`cursor-pointer font-semibold ${
                    isDark ? 'text-zinc-400 hover:text-white' : 'text-[#6a5644] hover:text-[#2b1f14]'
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
        </section>

        {/* Bottom Subtle Footer */}
        <p
          className={`relative z-10 text-[11px] text-center mt-4 font-medium ${
            isDark ? 'text-zinc-400' : 'text-[#6e5a46]'
          }`}
        >
          Automatic admin &amp; voter routing · &copy; {CURRENT_YEAR} SG ONE
        </p>
      </motion.main>
    </div>
  );
};
