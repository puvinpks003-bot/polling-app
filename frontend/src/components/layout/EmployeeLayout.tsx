import React, { useState, useEffect } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { notificationApi } from '../../lib/api';
import {
  Vote, History, Bell, LogOut, CheckCircle2
} from 'lucide-react';

export const EmployeeLayout: React.FC = () => {
  const { user, logout } = useAuth();
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    notificationApi.list().then(items => {
      setUnreadCount(items.filter(n => !n.is_read).length);
    }).catch(() => {});
  }, []);

  const employee = user as any;
  const userInitial = (employee?.full_name || 'V').trim().charAt(0).toUpperCase();

  return (
    <div className="min-h-screen bg-[#060d20] bg-[radial-gradient(ellipse_at_top,_rgba(37,99,235,0.22),_rgba(6,13,32,1)_62%)] text-slate-100 flex flex-col">
      {/* Modern Gradient Navigation Bar */}
      <header className="sticky top-0 z-40 bg-gradient-to-r from-[#09122b]/95 via-[#0f1f4a]/95 to-[#091536]/95 border-b border-blue-400/20 shadow-[0_10px_30px_rgba(2,6,23,0.65)] backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          {/* Logo & Voter Badge */}
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-blue-600 via-indigo-500 to-sky-400 flex items-center justify-center font-bold text-white shadow-lg shadow-blue-500/30 shrink-0">
              <Vote className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-base text-white tracking-tight">SG ONE</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-400/30 flex items-center gap-1 shrink-0">
                  <CheckCircle2 className="w-2.5 h-2.5" /> Active Voter
                </span>
              </div>
              <p className="text-[11px] text-slate-300/80 hidden sm:block truncate">
                {employee?.department || 'Employee'} • ID: {employee?.employee_id}
              </p>
            </div>
          </div>

          {/* Desktop Nav Links */}
          <nav className="hidden md:flex items-center gap-1.5">
            <NavLink
              to="/employee"
              end
              className={({ isActive }) =>
                `relative px-3.5 py-2 rounded-xl text-sm font-medium transition-all flex items-center gap-2 ${
                  isActive
                    ? 'bg-blue-500/15 text-white border border-blue-400/30 font-semibold shadow-[0_0_16px_rgba(59,130,246,0.2)]'
                    : 'text-slate-300/80 hover:text-white hover:bg-white/5 border border-transparent'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <Vote className={`w-4 h-4 ${isActive ? 'text-sky-400' : 'text-slate-400'}`} />
                  <span>Active Polls</span>
                  {isActive && (
                    <span className="absolute -bottom-[1px] left-3 right-3 h-[2px] rounded-full bg-gradient-to-r from-sky-400 via-blue-400 to-indigo-400" />
                  )}
                </>
              )}
            </NavLink>
            <NavLink
              to="/employee/history"
              className={({ isActive }) =>
                `relative px-3.5 py-2 rounded-xl text-sm font-medium transition-all flex items-center gap-2 ${
                  isActive
                    ? 'bg-blue-500/15 text-white border border-blue-400/30 font-semibold shadow-[0_0_16px_rgba(59,130,246,0.2)]'
                    : 'text-slate-300/80 hover:text-white hover:bg-white/5 border border-transparent'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <History className={`w-4 h-4 ${isActive ? 'text-sky-400' : 'text-slate-400'}`} />
                  <span>Voting History</span>
                  {isActive && (
                    <span className="absolute -bottom-[1px] left-3 right-3 h-[2px] rounded-full bg-gradient-to-r from-sky-400 via-blue-400 to-indigo-400" />
                  )}
                </>
              )}
            </NavLink>
            <NavLink
              to="/employee/notifications"
              className={({ isActive }) =>
                `relative px-3.5 py-2 rounded-xl text-sm font-medium transition-all flex items-center gap-2 ${
                  isActive
                    ? 'bg-blue-500/15 text-white border border-blue-400/30 font-semibold shadow-[0_0_16px_rgba(59,130,246,0.2)]'
                    : 'text-slate-300/80 hover:text-white hover:bg-white/5 border border-transparent'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <Bell className={`w-4 h-4 ${isActive ? 'text-sky-400' : 'text-slate-400'}`} />
                  <span>Notifications</span>
                  {unreadCount > 0 && (
                    <span className="w-2 h-2 rounded-full bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.8)]" />
                  )}
                  {isActive && (
                    <span className="absolute -bottom-[1px] left-3 right-3 h-[2px] rounded-full bg-gradient-to-r from-sky-400 via-blue-400 to-indigo-400" />
                  )}
                </>
              )}
            </NavLink>
          </nav>

          {/* User profile & Logout */}
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="hidden sm:flex items-center gap-2.5 px-2.5 py-1 rounded-xl bg-slate-950/45 border border-slate-700/60">
              <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-blue-600 via-indigo-500 to-sky-400 flex items-center justify-center text-xs font-bold text-white shadow-sm ring-1 ring-white/20">
                {userInitial}
              </div>
              <div className="text-left leading-tight">
                <p className="text-xs font-semibold text-white">{employee?.full_name}</p>
                <p className="text-[10px] text-slate-400 font-mono">
                  {(employee?.mobile_number || '').replace(/^\+91/, '').replace(/^\+/, '')}
                </p>
              </div>
            </div>
            <button
              onClick={logout}
              title="Logout"
              className="p-2 rounded-xl text-slate-300 hover:text-rose-300 hover:bg-rose-500/15 border border-slate-700/70 bg-slate-950/45 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 pb-20 md:pb-10">
        <Outlet />
      </main>

      {/* Bottom Navigation for Mobile */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-slate-900/95 border-t border-slate-800 backdrop-blur-md px-6 py-2 flex items-center justify-around">
        <NavLink
          to="/employee"
          end
          className={({ isActive }) =>
            `flex flex-col items-center gap-1 text-xs py-1 ${isActive ? 'text-blue-400 font-semibold' : 'text-slate-400'}`
          }
        >
          <Vote className="w-5 h-5" />
          <span>Polls</span>
        </NavLink>
        <NavLink
          to="/employee/history"
          className={({ isActive }) =>
            `flex flex-col items-center gap-1 text-xs py-1 ${isActive ? 'text-blue-400 font-semibold' : 'text-slate-400'}`
          }
        >
          <History className="w-5 h-5" />
          <span>History</span>
        </NavLink>
        <NavLink
          to="/employee/notifications"
          className={({ isActive }) =>
            `relative flex flex-col items-center gap-1 text-xs py-1 ${isActive ? 'text-blue-400 font-semibold' : 'text-slate-400'}`
          }
        >
          <Bell className="w-5 h-5" />
          <span>Alerts</span>
          {unreadCount > 0 && (
            <span className="absolute top-1 right-2 w-2 h-2 rounded-full bg-blue-500" />
          )}
        </NavLink>
      </div>
    </div>
  );
};
