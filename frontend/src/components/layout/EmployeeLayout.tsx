import React, { useState, useEffect } from 'react';
import { NavLink, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { notificationApi } from '../../lib/api';
import { THEATRE_HERO_IMAGE } from '../../lib/movieTheme';
import {
  Home, Vote, History, Bell, LogOut, CheckCircle2,
  Search, Menu, X, Star, Sparkles
} from 'lucide-react';

export interface EmployeeOutletContext {
  searchQuery: string;
  setSearchQuery: (q: string) => void;
}

export const EmployeeLayout: React.FC = () => {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [unreadCount, setUnreadCount] = useState(0);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [nonDashboardQuery, setNonDashboardQuery] = useState('');

  const searchQuery =
    location.pathname === '/employee' ? searchParams.get('q') || '' : nonDashboardQuery;

  useEffect(() => {
    notificationApi
      .list()
      .then((items) => {
        setUnreadCount(items.filter((n) => !n.is_read).length);
      })
      .catch(() => {});
  }, [location.pathname]);

  const handleSearchChange = (value: string) => {
    if (location.pathname === '/employee') {
      const next = new URLSearchParams(searchParams);
      if (value.trim()) {
        next.set('q', value);
      } else {
        next.delete('q');
      }
      setSearchParams(next, { replace: true });
    } else {
      setNonDashboardQuery(value);
    }
  };

  const setSearchQuery = (value: string) => {
    handleSearchChange(value);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (location.pathname !== '/employee') {
      const q = searchQuery.trim();
      navigate(q ? `/employee?q=${encodeURIComponent(q)}` : '/employee');
    }
  };

  const employee = user as any;
  const userInitial = (employee?.full_name || 'V').trim().charAt(0).toUpperCase();
  const isHomeRoute = location.pathname === '/employee' && searchParams.get('tab') !== 'active';
  const isActivePollsRoute = location.pathname === '/employee' && searchParams.get('tab') === 'active';

  const navLinkClass = (active: boolean) =>
    `group relative flex items-center justify-between gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all duration-200 cursor-pointer ${
      active
        ? 'bg-gradient-to-r from-blue-600 via-blue-500 to-indigo-600 text-white font-semibold shadow-[0_8px_24px_rgba(37,99,235,0.45)] ring-1 ring-white/20'
        : 'text-slate-300/85 hover:text-white hover:bg-white/[0.06] border border-transparent'
    }`;

  return (
    <div className="min-h-screen bg-[#04091b] text-slate-100 flex relative overflow-x-clip">
      {/* Ambient Cosmic Blue & Purple Spotlights */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <div className="absolute -top-40 -left-28 w-[34rem] h-[34rem] rounded-full bg-blue-600/15 blur-[130px]" />
        <div className="absolute top-1/4 right-0 w-[30rem] h-[30rem] rounded-full bg-purple-600/15 blur-[140px]" />
        <div className="absolute -bottom-32 left-1/3 w-[28rem] h-[28rem] rounded-full bg-indigo-600/12 blur-[130px]" />
      </div>

      {/* Mobile Drawer Backdrop */}
      {mobileOpen && (
        <div
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 z-40 bg-slate-950/75 backdrop-blur-sm md:hidden"
        />
      )}

      {/* Left Sidebar Navigation */}
      <aside
        className={`fixed md:sticky top-0 left-0 z-50 h-screen w-64 shrink-0 flex flex-col justify-between bg-gradient-to-b from-[#08112b]/95 via-[#070d23]/95 to-[#0b0d28]/95 border-r border-blue-400/15 backdrop-blur-xl transition-transform duration-200 ease-out ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        }`}
      >
        <div className="p-5 space-y-7">
          {/* Brand Logo */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                navigate('/employee');
                setMobileOpen(false);
              }}
              className="flex items-center gap-3 text-left cursor-pointer group"
            >
              <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-blue-600 via-indigo-500 to-purple-500 flex items-center justify-center text-white shadow-[0_6px_20px_rgba(79,70,229,0.45)] ring-1 ring-white/20 group-hover:scale-105 transition-transform">
                <Vote className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="font-black text-lg tracking-tight text-white">SG ONE</span>
                </div>
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-300">
                  <CheckCircle2 className="w-2.5 h-2.5" />
                  Active Voter
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close sidebar"
              className="md:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Primary Navigation */}
          <nav className="space-y-1.5" aria-label="Employee Navigation">
            <button
              type="button"
              onClick={() => {
                navigate('/employee');
                setMobileOpen(false);
              }}
              className={`w-full ${navLinkClass(isHomeRoute)}`}
            >
              <span className="flex items-center gap-3">
                <Home className={`w-4 h-4 ${isHomeRoute ? 'text-white' : 'text-slate-400 group-hover:text-sky-300'}`} />
                <span>Home</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                navigate('/employee?tab=active');
                setMobileOpen(false);
              }}
              className={`w-full ${navLinkClass(isActivePollsRoute)}`}
            >
              <span className="flex items-center gap-3">
                <Vote className={`w-4 h-4 ${isActivePollsRoute ? 'text-white' : 'text-slate-400 group-hover:text-sky-300'}`} />
                <span>Active Polls</span>
              </span>
            </button>

            <NavLink
              to="/employee/history"
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) => navLinkClass(isActive)}
            >
              {({ isActive }) => (
                <span className="flex items-center gap-3">
                  <History className={`w-4 h-4 ${isActive ? 'text-white' : 'text-slate-400 group-hover:text-sky-300'}`} />
                  <span>Voting History</span>
                </span>
              )}
            </NavLink>

            <NavLink
              to="/employee/notifications"
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) => navLinkClass(isActive)}
            >
              {({ isActive }) => (
                <>
                  <span className="flex items-center gap-3">
                    <Bell className={`w-4 h-4 ${isActive ? 'text-white' : 'text-slate-400 group-hover:text-sky-300'}`} />
                    <span>Notifications</span>
                  </span>
                  {unreadCount > 0 && (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-bold leading-none ${
                        isActive
                          ? 'bg-white/25 text-white'
                          : 'bg-gradient-to-r from-blue-500 to-purple-500 text-white shadow-[0_0_12px_rgba(59,130,246,0.55)]'
                      }`}
                    >
                      {unreadCount}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          </nav>
        </div>

        {/* Bottom Feature Card */}
        <div className="p-4 space-y-3">
          <div className="relative overflow-hidden rounded-2xl border border-blue-400/20 bg-gradient-to-b from-[#0d1a3d]/90 to-[#161342]/95 p-4 text-center shadow-[0_12px_32px_rgba(2,6,23,0.65)]">
            <img
              src={THEATRE_HERO_IMAGE}
              alt=""
              aria-hidden="true"
              className="absolute inset-0 w-full h-full object-cover opacity-20 mix-blend-luminosity pointer-events-none"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0b102d] via-[#0b102d]/70 to-transparent pointer-events-none" />
            <div className="relative z-10 flex flex-col items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-amber-400 to-orange-400 flex items-center justify-center shadow-[0_0_18px_rgba(251,191,36,0.45)]">
                <Star className="w-4 h-4 text-slate-950 fill-slate-950" />
              </div>
              <div>
                <p className="text-sm font-bold text-white leading-tight">Together</p>
                <p className="text-sm font-bold bg-gradient-to-r from-sky-300 to-purple-300 bg-clip-text text-transparent leading-tight">
                  We Decide
                </p>
              </div>
              <p className="text-[11px] text-slate-300/75 truncate max-w-full">
                {employee?.department || 'Enterprise Team'} • {employee?.employee_id || 'Voter'}
              </p>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col relative z-10">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3 bg-[#060d24]/80 border-b border-blue-400/15 backdrop-blur-xl">
          <div className="flex items-center gap-3 flex-1 max-w-xl">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="md:hidden p-2 rounded-xl bg-slate-900/80 border border-blue-400/20 text-slate-200 hover:text-white cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>

            <form onSubmit={handleSearchSubmit} className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder="Search polls, movies, options..."
                aria-label="Search polls"
                className="w-full h-10 pl-10 pr-4 rounded-full bg-slate-900/75 border border-blue-400/20 text-sm text-slate-100 placeholder:text-slate-400/80 focus:outline-none focus:border-blue-400/60 focus:ring-2 focus:ring-blue-500/25 transition-all"
              />
            </form>
          </div>

          {/* Right Profile & Logout */}
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-full bg-slate-900/75 border border-blue-400/20">
              <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-blue-600 via-indigo-500 to-purple-500 flex items-center justify-center text-xs font-bold text-white shadow-sm ring-1 ring-white/25">
                {userInitial}
              </div>
              <div className="hidden sm:block text-left leading-tight pr-1">
                <p className="text-xs font-semibold text-white">{employee?.full_name || 'Voter'}</p>
                <p className="text-[10px] text-slate-400 font-mono">
                  {employee?.department || employee?.employee_id || 'Active Voter'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={logout}
              title="Logout"
              aria-label="Logout"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-medium text-slate-300 hover:text-rose-300 hover:bg-rose-500/15 border border-blue-400/20 bg-slate-900/75 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Logout</span>
            </button>
          </div>
        </header>

        {/* Main Workspace */}
        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 md:pb-10">
          <Outlet context={{ searchQuery, setSearchQuery } satisfies EmployeeOutletContext} />
        </main>
      </div>

      {/* Bottom Navigation for Mobile */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-[#070e25]/95 border-t border-blue-400/20 backdrop-blur-xl px-4 py-2 flex items-center justify-around"
      >
        <button
          type="button"
          onClick={() => navigate('/employee')}
          className={`flex flex-col items-center gap-1 text-[11px] py-1 cursor-pointer ${
            isHomeRoute || isActivePollsRoute ? 'text-sky-400 font-semibold' : 'text-slate-400'
          }`}
        >
          <Sparkles className="w-5 h-5" />
          <span>Dashboard</span>
        </button>
        <NavLink
          to="/employee/history"
          className={({ isActive }) =>
            `flex flex-col items-center gap-1 text-[11px] py-1 ${isActive ? 'text-sky-400 font-semibold' : 'text-slate-400'}`
          }
        >
          <History className="w-5 h-5" />
          <span>History</span>
        </NavLink>
        <NavLink
          to="/employee/notifications"
          className={({ isActive }) =>
            `relative flex flex-col items-center gap-1 text-[11px] py-1 ${isActive ? 'text-sky-400 font-semibold' : 'text-slate-400'}`
          }
        >
          <Bell className="w-5 h-5" />
          <span>Alerts</span>
          {unreadCount > 0 && (
            <span className="absolute top-0.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-gradient-to-r from-blue-500 to-purple-500 text-[10px] font-bold text-white flex items-center justify-center">
              {unreadCount}
            </span>
          )}
        </NavLink>
      </nav>
    </div>
  );
};
