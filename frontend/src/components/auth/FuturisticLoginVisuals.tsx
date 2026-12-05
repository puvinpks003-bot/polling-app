import React from 'react';

/**
 * Clean midnight-navy dot-grid backdrop with a subtle cyan ambient glow.
 */
export const MinimalPortalBackdrop: React.FC = () => {
  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden z-0 bg-[#070C18]">
      {/* Subtle Micro Dot Grid */}
      <div
        className="absolute inset-0 opacity-75"
        style={{
          backgroundImage: 'radial-gradient(rgba(148, 163, 184, 0.16) 1px, transparent 1px)',
          backgroundSize: '26px 26px',
        }}
      />

      {/* Soft Cyan Ambient Aura Behind Card */}
      <div className="absolute top-1/2 right-[12%] -translate-y-1/2 w-[30rem] h-[30rem] rounded-full bg-[#24D0EC]/12 blur-[130px]" />
      <div className="absolute top-1/3 left-[8%] w-[24rem] h-[24rem] rounded-full bg-[#0EA5E9]/6 blur-[140px]" />
    </div>
  );
};
