import React from 'react';

/**
 * Botanical Mint & Warm Sand (Light) / Deep Forest Obsidian (Night) ambient backdrop.
 */
export const MinimalPortalBackdrop: React.FC = () => {
  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden z-0 theme-canvas transition-colors duration-300">
      {/* Subtle Micro Dot Grid */}
      <div
        className="absolute inset-0 opacity-60 dark:opacity-35"
        style={{
          backgroundImage: 'radial-gradient(rgba(11, 36, 30, 0.14) 1px, transparent 1px)',
          backgroundSize: '26px 26px',
        }}
      />
      {/* Extra Emerald Spotlight in Night Mode (echoing loading screen) */}
      <div
        className="hidden dark:block absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 68% 48%, rgba(28, 92, 70, 0.36) 0%, rgba(12, 46, 36, 0.22) 32%, transparent 65%)',
        }}
      />
      {/* Soft Peach Warm Wash */}
      <div className="absolute -bottom-24 -right-24 w-[28rem] h-[28rem] rounded-full bg-[#f4be96]/25 dark:bg-[#f4be96]/[0.06] blur-[120px]" />
    </div>
  );
};
