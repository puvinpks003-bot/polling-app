import React, { useState, useEffect } from 'react';
import { NavLink, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAuth } from '../../context/AuthContext';
import { notificationApi } from '../../lib/api';
import { SGOneMark } from '../ui/PollLoadingScreen';
import { ThemeToggleButton } from '../ui/ThemeToggleButton';
import {
  Home, Vote, History, Bell, LogOut,
  Search, Menu, X, PanelLeftClose, PanelLeftOpen, Sparkles
} from 'lucide-react';

export interface EmployeeOutletContext {
  searchQuery: string;
  setSearchQuery: (q: string) => void;
}

const SIDEBAR_PREF_KEY = 'sg_one_emp_sidebar_expanded';

export const EmployeeLayout: React.FC = () => {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [unreadCount, setUnreadCount] = useState(0);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [expanded, setExpanded] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(SIDEBAR_PREF_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [nonDashboardQuery, setNonDashboardQuery] = useState('');

  useEffect(() => {
    try {
      window.localStorage.setItem(SIDEBAR_PREF_KEY, String(expanded));
    } catch {
      // ignore storage errors
    }
  }, [expanded]);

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

  const navItems = [
    {
      name: 'Home',
      icon: Home,
      active: isHomeRoute,
      onClick: () => {
        navigate('/employee');
        setMobileOpen(false);
      },
    },
    {
      name: 'Active Polls',
      icon: Vote,
      active: isActivePollsRoute,
      onClick: () => {
        navigate('/employee?tab=active');
        setMobileOpen(false);
      },
    },
    {
      name: 'Voting History',
      icon: History,
      active: location.pathname === '/employee/history',
      path: '/employee/history',
    },
    {
      name: 'Notifications',
      icon: Bell,
      active: location.pathname === '/employee/notifications',
      path: '/employee/notifications',
      badge: unreadCount,
    },
  ];

  return (
    <div className="min-h-screen theme-canvas text-[#0b241e] dark:text-[#ecf7f2] flex relative overflow-x-clip transition-colors duration-300">
      {/* Mobile Drawer Backdrop */}
      {mobileOpen && (
        <div
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 z-40 bg-[#041410]/65 backdrop-blur-sm md:hidden"
        />
      )}

      {/* Signature Floating Dark Forest Side Rail (Desktop) */}
      <div className={`hidden md:block shrink-0 p-3 pr-0 transition-[width] duration-300 ease-out ${expanded ? 'w-[252px]' : 'w-[86px]'}`}>
        <aside
          aria-label="Employee Navigation Rail"
          className="forest-sidebar sticky top-3 h-[calc(100vh-1.5rem)] rounded-[28px] flex flex-col justify-between py-4 px-2.5 z-40"
        >
          <div className="flex-1 flex flex-col min-h-0">
            {/* Brand + Expand Toggle */}
            <div className={`flex items-center mb-6 ${expanded ? 'justify-between px-2' : 'flex-col gap-3'}`}>
              <button
                type="button"
                onClick={() => navigate('/employee')}
                className="flex items-center gap-3 text-left cursor-pointer group"
                title="SG ONE Home"
              >
                <span className="w-11 h-11 rounded-2xl bg-white/[0.06] hover:bg-white/[0.11] border border-[#b8fee6]/15 flex items-center justify-center shrink-0 transition-colors">
                  <SGOneMark />
                </span>
                {expanded && (
                  <div className="min-w-0">
                    <span className="font-black text-base tracking-tight text-white block leading-tight">SG ONE</span>
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#8fe9ca]">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#6ee7b7]" />
                      Active Voter
                    </span>
                  </div>
                )}
              </button>

              <button
                type="button"
                onClick={() => setExpanded((prev) => !prev)}
                aria-label={expanded ? 'Collapse side menu' : 'Expand side menu'}
                title={expanded ? 'Collapse menu' : 'Expand menu'}
                className="w-8 h-8 rounded-xl text-[#95bbb0] hover:text-[#b8fee6] hover:bg-white/[0.08] flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                {expanded ? (
                  <PanelLeftClose className="w-4 h-4" />
                ) : (
                  <PanelLeftOpen className="w-4 h-4" />
                )}
              </button>
            </div>

            {/* Nav Items */}
            <nav
              className={`flex-1 space-y-1.5 px-0.5 ${expanded ? 'overflow-y-auto' : 'overflow-visible'}`}
              aria-label="Employee Navigation"
            >
              {navItems.map((item) => {
                const Icon = item.icon;
                const inner = (
                  <>
                    {item.active && (
                      <>
                        <motion.span
                          layoutId="emp-active-pill"
                          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                          className={`absolute inset-0 bg-[#b8fee6] shadow-[0_0_24px_rgba(184,254,230,0.48)] ${
                            expanded ? 'rounded-2xl' : 'rounded-full'
                          }`}
                        />
                        {!expanded && (
                          <motion.span
                            layoutId="emp-active-notch"
                            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                            className="absolute -right-[17px] top-1/2 -translate-y-1/2 w-[5px] h-5 rounded-full bg-[#0c2e25] dark:bg-[#b8fee6] shadow-sm"
                          />
                        )}
                      </>
                    )}
                    <span className="relative z-10 flex items-center gap-3 min-w-0">
                      <Icon className={`w-[18px] h-[18px] shrink-0 ${item.active ? 'text-[#07201a] stroke-[2.3]' : ''}`} />
                      {expanded && <span className="truncate text-[13px]">{item.name}</span>}
                    </span>
                    {item.badge && item.badge > 0 ? (
                      expanded ? (
                        <span
                          className={`relative z-10 px-2 py-0.5 rounded-full text-[10px] font-bold leading-none ${
                            item.active ? 'bg-[#07201a] text-[#b8fee6]' : 'bg-[#f4be96] text-[#0b241e]'
                          }`}
                        >
                          {item.badge}
                        </span>
                      ) : (
                        <span className="absolute top-1.5 right-1.5 z-20 w-2 h-2 rounded-full bg-[#f4be96] ring-2 ring-[#0a251f]" />
                      )
                    ) : null}
                    {!expanded && (
                      <span className="pointer-events-none opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-150 absolute left-[calc(100%+16px)] top-1/2 -translate-y-1/2 z-[70] whitespace-nowrap px-3 py-1.5 rounded-xl bg-[#071e18] text-[#ecf7f2] border border-[#b8fee6]/20 shadow-[0_12px_28px_rgba(0,0,0,0.45)] text-xs font-semibold flex items-center gap-2">
                        <span>{item.name}</span>
                        {item.badge && item.badge > 0 ? (
                          <span className="px-1.5 py-0.5 rounded-full bg-[#f4be96] text-[#0b241e] text-[10px] font-bold leading-none">
                            {item.badge}
                          </span>
                        ) : null}
                      </span>
                    )}
                  </>
                );

                const itemClasses = `group relative flex items-center rounded-2xl transition-colors duration-200 cursor-pointer ${
                  expanded ? 'w-full px-3.5 py-2.5 gap-3 justify-between' : 'w-11 h-11 mx-auto justify-center'
                } ${
                  item.active
                    ? 'text-[#07201a] font-bold'
                    : 'text-[#9ec4b7] hover:text-white hover:bg-white/[0.07]'
                }`;

                if (item.path) {
                  return (
                    <NavLink
                      key={item.name}
                      to={item.path}
                      onClick={() => setMobileOpen(false)}
                      className={itemClasses}
                    >
                      {inner}
                    </NavLink>
                  );
                }
                return (
                  <button
                    key={item.name}
                    type="button"
                    onClick={item.onClick}
                    className={itemClasses}
                  >
                    {inner}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Bottom Utility Group (echoing video Sun/Moon + Logout) */}
          <div className="pt-3 mt-3 border-t border-white/10 space-y-1.5">
            <ThemeToggleButton variant="rail" expanded={expanded} />

            <button
              type="button"
              onClick={logout}
              aria-label="Logout"
              title="Logout"
              className={`group relative flex items-center rounded-2xl text-[#9ec4b7] hover:text-rose-300 hover:bg-rose-500/15 transition-colors cursor-pointer ${
                expanded ? 'w-full px-3.5 py-2.5 gap-3 justify-start' : 'w-11 h-11 mx-auto justify-center'
              }`}
            >
              <LogOut className="w-[18px] h-[18px] shrink-0" />
              {expanded && <span className="text-[13px] font-medium">Logout</span>}
              {!expanded && (
                <span className="pointer-events-none opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-150 absolute left-[calc(100%+16px)] top-1/2 -translate-y-1/2 z-[70] whitespace-nowrap px-3 py-1.5 rounded-xl bg-[#071e18] text-rose-200 border border-rose-400/25 shadow-[0_12px_28px_rgba(0,0,0,0.45)] text-xs font-semibold">
                  Logout
                </span>
              )}
            </button>
          </div>
        </aside>
      </div>

      {/* Mobile Floating Drawer */}
      <aside
        className={`md:hidden fixed top-3 bottom-3 left-3 z-50 w-64 forest-sidebar rounded-[28px] flex flex-col justify-between py-5 px-3 transition-transform duration-200 ease-out ${
          mobileOpen ? 'translate-x-0' : '-translate-x-[120%]'
        }`}
      >
        <div className="flex-1 flex flex-col min-h-0">
          <div className="px-2 pb-5 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-white/[0.08] border border-[#b8fee6]/15 flex items-center justify-center">
                <SGOneMark />
              </span>
              <div>
                <p className="font-black text-base text-white leading-tight">SG ONE</p>
                <p className="text-[10px] font-semibold text-[#8fe9ca]">Active Voter</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="p-1.5 rounded-xl text-[#9ec4b7] hover:text-white hover:bg-white/10 cursor-pointer"
              aria-label="Close sidebar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <nav className="space-y-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const cls = `w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-medium transition-all ${
                item.active
                  ? 'bg-[#b8fee6] text-[#07201a] font-bold shadow-[0_0_20px_rgba(184,254,230,0.4)]'
                  : 'text-[#a3c7ba] hover:text-white hover:bg-white/[0.07]'
              }`;
              if (item.path) {
                return (
                  <NavLink key={item.name} to={item.path} onClick={() => setMobileOpen(false)} className={cls}>
                    <span className="flex items-center gap-3">
                      <Icon className="w-4 h-4" />
                      <span>{item.name}</span>
                    </span>
                    {item.badge && item.badge > 0 ? (
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${item.active ? 'bg-[#07201a] text-[#b8fee6]' : 'bg-[#f4be96] text-[#0b241e]'}`}>
                        {item.badge}
                      </span>
                    ) : null}
                  </NavLink>
                );
              }
              return (
                <button key={item.name} type="button" onClick={item.onClick} className={cls}>
                  <span className="flex items-center gap-3">
                    <Icon className="w-4 h-4" />
                    <span>{item.name}</span>
                  </span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="pt-3 mt-3 border-t border-white/10 space-y-1.5">
          <ThemeToggleButton variant="rail" expanded />
          <button
            type="button"
            onClick={logout}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-medium text-[#a3c7ba] hover:text-rose-300 hover:bg-rose-500/15 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col relative z-10">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-[68px] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3 backdrop-blur-md bg-[#eef4f1]/65 dark:bg-[#05110e]/65 border-b border-[#0b241e]/[0.06] dark:border-[#b8fee6]/[0.08]">
          <div className="flex items-center gap-3 flex-1 max-w-xl">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="md:hidden p-2 rounded-xl bg-[#0e3027] text-[#b8fee6] shadow-sm cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>

            <form onSubmit={handleSearchSubmit} className="relative flex-1">
              <Search className="w-4 h-4 text-[#5c756c] dark:text-[#82a699] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder="Search polls, movies, options..."
                aria-label="Search polls"
                className="w-full h-10 pl-10 pr-4 rounded-full bg-white/85 dark:bg-[#0c231d]/90 border border-[#0b241e]/10 dark:border-[#b8fee6]/14 text-sm text-[#0b241e] dark:text-[#ecf7f2] placeholder:text-[#6e857d] dark:placeholder:text-[#6c8e82] focus:outline-none focus:border-[#28a97d] dark:focus:border-[#9ef5d8] focus:ring-2 focus:ring-[#28a97d]/20 transition-all shadow-[0_6px_18px_-12px_rgba(11,36,30,0.25)]"
              />
            </form>
          </div>

          {/* Right Profile, Theme Toggle & Logout */}
          <div className="flex items-center gap-2.5 shrink-0">
            <ThemeToggleButton variant="header" />

            <div className="flex items-center gap-2.5 pl-1.5 pr-3 py-1 rounded-full bg-white/80 dark:bg-[#0d261f]/90 border border-[#0b241e]/10 dark:border-[#b8fee6]/15 shadow-[0_6px_18px_-8px_rgba(11,36,30,0.16)]">
              <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-[#0e342b] to-[#28a97d] text-[#ecf7f2] flex items-center justify-center text-xs font-bold shadow-sm">
                {userInitial}
              </div>
              <div className="hidden sm:block text-left leading-tight">
                <p className="text-xs font-bold text-[#0b241e] dark:text-white">{employee?.full_name || 'Voter'}</p>
                <p className="text-[10px] text-[#5c756c] dark:text-[#8eb0a5] font-mono">
                  {employee?.department || employee?.employee_id || 'Active Voter'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={logout}
              title="Logout"
              aria-label="Logout"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-semibold text-[#49625a] dark:text-[#98b8ad] hover:text-rose-600 dark:hover:text-rose-300 hover:bg-rose-500/10 border border-[#0b241e]/10 dark:border-[#b8fee6]/15 bg-white/80 dark:bg-[#0d261f]/90 transition-colors cursor-pointer"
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

      {/* Bottom Navigation for Mobile (Floating Dark Forest Pill!) */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-3 left-3 right-3 z-30 forest-sidebar rounded-3xl px-4 py-2 flex items-center justify-around"
      >
        <button
          type="button"
          onClick={() => navigate('/employee')}
          className={`flex flex-col items-center gap-1 text-[11px] py-1 px-3 rounded-2xl transition-colors cursor-pointer ${
            isHomeRoute || isActivePollsRoute ? 'bg-[#b8fee6] text-[#07201a] font-bold' : 'text-[#9ec4b7]'
          }`}
        >
          <Sparkles className="w-4 h-4" />
          <span>Home</span>
        </button>
        <NavLink
          to="/employee/history"
          className={({ isActive }) =>
            `flex flex-col items-center gap-1 text-[11px] py-1 px-3 rounded-2xl transition-colors ${
              isActive ? 'bg-[#b8fee6] text-[#07201a] font-bold' : 'text-[#9ec4b7]'
            }`
          }
        >
          <History className="w-4 h-4" />
          <span>History</span>
        </NavLink>
        <NavLink
          to="/employee/notifications"
          className={({ isActive }) =>
            `relative flex flex-col items-center gap-1 text-[11px] py-1 px-3 rounded-2xl transition-colors ${
              isActive ? 'bg-[#b8fee6] text-[#07201a] font-bold' : 'text-[#9ec4b7]'
            }`
          }
        >
          <Bell className="w-4 h-4" />
          <span>Alerts</span>
          {unreadCount > 0 && (
            <span className="absolute top-0.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#f4be96] text-[10px] font-bold text-[#0b241e] flex items-center justify-center">
              {unreadCount}
            </span>
          )}
        </NavLink>
      </nav>
    </div>
  );
};
