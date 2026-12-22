import React from 'react';

/**
 * Clean midnight-navy dot-grid backdrop with subtle cyan ambient glow (Dark Mode untouched),
 * plus a rich layered sky/cyan/indigo/purple glass backdrop with orbital rings & subtle
 * grid texture in Light Mode so it feels dimensional and polished.
 */
export const MinimalPortalBackdrop: React.FC = () => {
  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden z-0 bg-[#070C18]">
      {/* Dark Mode Layers (100% original f0f0fae) */}
      <div
        className="hidden dark:block absolute inset-0 opacity-75"
        style={{
          backgroundImage: 'radial-gradient(rgba(148, 163, 184, 0.16) 1px, transparent 1px)',
          backgroundSize: '26px 26px',
        }}
      />
      <div className="hidden dark:block absolute top-1/2 right-[12%] -translate-y-1/2 w-[30rem] h-[30rem] rounded-full bg-[#24D0EC]/12 blur-[130px]" />
      <div className="hidden dark:block absolute top-1/3 left-[8%] w-[24rem] h-[24rem] rounded-full bg-[#0EA5E9]/6 blur-[140px]" />

      {/* Light Mode Rich Layered Backdrop (strictly same cyan / blue / indigo / purple palette!) */}
      <div
        className="block dark:hidden absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 12% 18%, rgba(56, 189, 248, 0.24) 0%, transparent 42%),' +
            'radial-gradient(circle at 86% 24%, rgba(36, 208, 236, 0.22) 0%, transparent 40%),' +
            'radial-gradient(circle at 78% 84%, rgba(99, 102, 241, 0.20) 0%, transparent 44%),' +
            'radial-gradient(circle at 22% 88%, rgba(168, 85, 247, 0.14) 0%, transparent 42%),' +
            'linear-gradient(135deg, #f0f6ff 0%, #f6f9ff 48%, #f1f0fe 100%)',
        }}
      />

      {/* Crisp Blueprint Dot Grid (Light Mode) */}
      <div
        className="block dark:hidden absolute inset-0"
        style={{
          backgroundImage: 'radial-gradient(rgba(37, 99, 235, 0.18) 1.25px, transparent 1.25px)',
          backgroundSize: '24px 24px',
          maskImage: 'radial-gradient(ellipse at 50% 50%, black 42%, transparent 92%)',
          WebkitMaskImage: 'radial-gradient(ellipse at 50% 50%, black 42%, transparent 92%)',
        }}
      />

      {/* Subtle Soft Geometric Orbital Rings (Light Mode) */}
      <div className="block dark:hidden absolute -top-44 -left-44 w-[36rem] h-[36rem] rounded-full border border-sky-400/25 bg-gradient-to-br from-sky-200/20 to-transparent" />
      <div className="block dark:hidden absolute -top-28 -left-28 w-[26rem] h-[26rem] rounded-full border border-indigo-300/25" />

      {/* Right-Side Halo Rings Behind Login Card (Light Mode) */}
      <div className="block dark:hidden absolute top-1/2 right-[8%] -translate-y-1/2 w-[38rem] h-[38rem] rounded-full border border-cyan-400/20 bg-gradient-to-tr from-[#24D0EC]/12 via-blue-400/8 to-indigo-400/12 blur-[2px]" />
      <div className="block dark:hidden absolute top-1/2 right-[13%] -translate-y-1/2 w-[28rem] h-[28rem] rounded-full border border-dashed border-sky-500/25" />

      {/* Diagonal Translucent Glass Sheen Stripes (Light Mode) */}
      <div
        className="block dark:hidden absolute -bottom-20 -right-10 w-[34rem] h-[18rem] rounded-[48px] -rotate-12 bg-gradient-to-r from-blue-400/10 via-indigo-400/12 to-purple-400/10 border border-white/60 backdrop-blur-sm"
      />

      {/* Floating Subtle Poll Bar Motif (Left Bottom Corner in Light Mode — echoes Polling App identity!) */}
      <div className="hidden lg:flex dark:hidden items-end gap-3 absolute bottom-12 left-12 opacity-60">
        <div className="w-10 h-16 rounded-2xl bg-gradient-to-t from-blue-500/25 to-sky-300/35 border border-white/80 shadow-sm" />
        <div className="w-10 h-28 rounded-2xl bg-gradient-to-t from-cyan-500/30 to-[#24D0EC]/40 border border-white/80 shadow-sm" />
        <div className="w-10 h-20 rounded-2xl bg-gradient-to-t from-indigo-500/25 to-purple-400/35 border border-white/80 shadow-sm" />
        <div className="w-10 h-36 rounded-2xl bg-gradient-to-t from-blue-600/28 to-indigo-400/38 border border-white/80 shadow-sm" />
      </div>

      {/* Top-Right Accent Floating Chips (Light Mode) */}
      <div className="hidden lg:block dark:hidden absolute top-24 left-[18%] w-20 h-20 rounded-3xl rotate-12 bg-white/55 border border-white/90 shadow-[0_14px_34px_-12px_rgba(37,99,235,0.22)] backdrop-blur-md" />
      <div className="hidden lg:block dark:hidden absolute bottom-28 left-[40%] w-12 h-12 rounded-2xl -rotate-12 bg-white/50 border border-cyan-200/80 shadow-[0_10px_28px_-10px_rgba(36,208,236,0.28)] backdrop-blur-md" />
    </div>
  );
};
