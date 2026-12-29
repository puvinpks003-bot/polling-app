import React, { useEffect, useState } from 'react';
import { getKolkataDateParts, IST_TIMEZONE } from '../../lib/date';

interface SidebarClockProps {
  compact?: boolean;
}

export const SidebarClock: React.FC<SidebarClockProps> = ({ compact = false }) => {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const { hour12: hours, minute: minutes, second: seconds, dayPeriod } = getKolkataDateParts(now);
  const dayLabel = now
    .toLocaleDateString('en-IN', {
      timeZone: IST_TIMEZONE,
      weekday: 'short',
      day: '2-digit',
      month: 'short',
    })
    .toUpperCase();

  if (compact) {
    return (
      <div
        className="v32-clock-panel px-1.5 py-2 rounded-xl text-center"
        title={`${hours}:${minutes}:${seconds} ${dayPeriod} IST · ${dayLabel}`}
      >
        <div className="font-mono tabular-nums text-[12px] font-bold leading-none text-[#fbbf24] tracking-tight">
          {hours}
          <span className="animate-pulse">:</span>
          {minutes}
        </div>
        <div className="mt-0.5 text-[8px] font-bold tracking-wider text-amber-200/80 uppercase">
          {dayPeriod}
        </div>
        <div className="mt-1 flex items-center justify-center">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.9)]" />
        </div>
      </div>
    );
  }

  return (
    <div className="v32-clock-panel px-3 py-2 rounded-xl select-none">
      <div className="flex items-baseline justify-between gap-2">
        <div className="flex items-baseline gap-1 font-mono tabular-nums whitespace-nowrap">
          <span className="text-[20px] font-extrabold leading-none tracking-[0.04em] text-[#fbbf24] drop-shadow-[0_0_10px_rgba(245,158,11,0.4)]">
            {hours}
            <span className="opacity-80 mx-0.5 animate-pulse">:</span>
            {minutes}
          </span>
          <span className="text-[10.5px] font-bold text-[#f59e0b]/80 tracking-wider">{seconds}</span>
          <span className="text-[9.5px] font-extrabold text-amber-200/90 tracking-wider ml-0.5">
            {dayPeriod}
          </span>
        </div>
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)] shrink-0 mb-1" />
      </div>
      <div className="mt-1 flex items-center justify-between text-[8.5px] font-bold tracking-[0.12em] uppercase">
        <span className="text-amber-100/75">{dayLabel}</span>
        <span className="text-emerald-400/95">SYSTEM ONLINE</span>
      </div>
    </div>
  );
};
