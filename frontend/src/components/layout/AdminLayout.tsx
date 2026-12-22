import React, { useState, useEffect } from 'react';
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAuth } from '../../context/AuthContext';
import { notificationApi } from '../../lib/api';
import { ThemeToggleButton } from '../ui/ThemeToggleButton';
import {
  LayoutDashboard, Users, PlusCircle,
  BarChart3, LineChart, Bell, FileSpreadsheet, Settings,
  LogOut, Menu, X, ChevronRight, ShieldCheck,
  PanelLeftClose, PanelLeftOpen, Vote
} from 'lucide-react';

const SIDEBAR_PREF_KEY = 'sg_one_admin_sidebar_expanded';

export const AdminLayout: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [expanded, setExpanded] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(SIDEBAR_PREF_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    try {
      window.localStorage.setItem(SIDEBAR_PREF_KEY, String(expanded));
    } catch {
      // ignore storage errors
    }
  }, [expanded]);

  useEffect(() => {
    notificationApi.list().then((items) => {
      setUnreadCount(items.filter((n) => !n.is_read).length);
    }).catch(() => {});
  }, [location.pathname]);

  const navItems = [
    { name: 'Dashboard', path: '/admin', icon: LayoutDashboard },
    { name: 'Employee Management', path: '/admin/employees', icon: Users },
    { name: 'Create Poll', path: '/admin/polls/create', icon: PlusCircle },
    { name: 'Voting Results', path: '/admin/results', icon: BarChart3 },
    { name: 'Analytics', path: '/admin/analytics', icon: LineChart },
    { name: 'Notifications', path: '/admin/notifications', icon: Bell, badge: unreadCount },
    { name: 'Reports', path: '/admin/reports', icon: FileSpreadsheet },
    { name: 'Settings', path: '/admin/settings', icon: Settings },
  ];

  const admin = user as any;
  const adminName = admin?.full_name || admin?.username || 'Administrator';
  const adminEmail = admin?.email || 'Admin';
  const adminInitial = adminName.trim().charAt(0).toUpperCase() || 'A';

  const currentSectionLabel = (() => {
    if (location.pathname === '/admin') return 'System Dashboard';
    if (location.pathname.startsWith('/admin/employees')) return 'Employee Management';
    if (location.pathname.startsWith('/admin/polls/create')) return 'Create Poll';
    if (location.pathname.startsWith('/admin/polls')) return 'Poll Operations';
    if (location.pathname.startsWith('/admin/results')) return 'Voting Results';
    if (location.pathname.startsWith('/admin/analytics')) return 'Analytics';
    if (location.pathname.startsWith('/admin/notifications')) return 'Notifications';
    if (location.pathname.startsWith('/admin/reports')) return 'Reports & Exports';
    if (location.pathname.startsWith('/admin/settings')) return 'System Settings';
    return 'Enterprise Management';
  })();

  const isNavItemActive = (itemPath: string) => {
    if (itemPath === '/admin') {
      return (
        location.pathname === '/admin' ||
        (location.pathname.startsWith('/admin/polls/') && !location.pathname.startsWith('/admin/polls/create'))
      );
    }
    if (itemPath === '/admin/employees') {
      return location.pathname.startsWith('/admin/employees');
    }
    return location.pathname === itemPath;
  };

  return (
    <div className="min-h-screen bg-[#04091b] text-slate-100 flex flex-col md:flex-row relative overflow-x-clip transition-colors duration-300">
      {/* Ambient Cosmic Blue & Purple Spotlights (original dev colors) */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <div className="absolute -top-40 -left-28 w-[34rem] h-[34rem] rounded-full bg-blue-600/15 blur-[130px]" />
        <div className="absolute top-1/4 right-0 w-[30rem] h-[30rem] rounded-full bg-purple-600/15 blur-[140px]" />
        <div className="absolute -bottom-32 left-1/3 w-[28rem] h-[28rem] rounded-full bg-indigo-600/12 blur-[130px]" />
      </div>

      {/* Mobile Top Header */}
      <header className="md:hidden sticky top-0 z-30 flex items-center justify-between px-4 py-3 bg-[#060d24]/85 backdrop-blur-xl border-b border-blue-400/15">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-label={mobileOpen ? 'Close side menu' : 'Open side menu'}
            title={mobileOpen ? 'Close menu' : 'Open menu'}
            className="p-2 rounded-xl bg-slate-900/80 border border-blue-400/20 text-slate-200 hover:text-white cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-blue-600 via-indigo-500 to-purple-500 flex items-center justify-center text-white shadow-[0_6px_18px_rgba(79,70,229,0.45)] ring-1 ring-white/20">
            <Vote className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <h1 className="text-sm font-black tracking-tight text-white">SG ONE</h1>
              <span className="px-1.5 py-0.2 bg-blue-500/20 border border-blue-400/30 text-sky-300 text-[9px] font-bold rounded-md">
                PRO
              </span>
            </div>
            <p className="text-[10px] text-emerald-300 font-semibold">Admin Control Center</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <ThemeToggleButton variant="header" />
          <button
            type="button"
            onClick={() => navigate('/admin/polls/create')}
            title="Create Poll"
            className="p-2 rounded-full bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-[0_4px_14px_rgba(37,99,235,0.45)] ring-1 ring-white/20 cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={logout}
            title="Logout"
            aria-label="Logout"
            className="p-2 rounded-full text-slate-300 hover:text-rose-300 hover:bg-rose-500/15 border border-blue-400/20 bg-slate-900/75 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 z-40 bg-slate-950/75 backdrop-blur-sm md:hidden"
        />
      )}

      {/* New Floating Rounded Pill Side Rail (strictly original cosmic blue/indigo/purple colors) */}
      <div className={`hidden md:block shrink-0 p-3 pr-0 transition-[width] duration-300 ease-out relative z-40 ${expanded ? 'w-[260px]' : 'w-[86px]'}`}>
        <aside
          aria-label="Admin Navigation Rail"
          className="cosmic-sidebar sticky top-3 h-[calc(100vh-1.5rem)] rounded-[28px] flex flex-col justify-between py-4 px-2.5"
        >
          <div className="flex-1 flex flex-col min-h-0">
            {/* Brand + Expand/Collapse Toggle */}
            <div className={`flex items-center mb-5 ${expanded ? 'justify-between px-2' : 'flex-col gap-3'}`}>
              <button
                type="button"
                onClick={() => navigate('/admin')}
                className="flex items-center gap-3 min-w-0 text-left cursor-pointer group"
                title="SG ONE Admin"
              >
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-blue-600 via-indigo-500 to-purple-500 flex items-center justify-center text-white shadow-[0_6px_20px_rgba(79,70,229,0.45)] ring-1 ring-white/20 shrink-0 group-hover:scale-105 transition-transform">
                  <Vote className="w-5 h-5" />
                </div>
                {expanded && (
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-black text-base tracking-tight text-white">SG ONE</span>
                      <span className="px-1.5 py-0.5 bg-blue-500/20 border border-blue-400/30 text-sky-300 text-[9px] font-bold rounded-md">
                        PRO
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-300">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      Admin Hub
                    </span>
                  </div>
                )}
              </button>

              <button
                type="button"
                onClick={() => setExpanded((prev) => !prev)}
                aria-label={expanded ? 'Collapse side menu' : 'Expand side menu'}
                title={expanded ? 'Collapse menu' : 'Expand menu'}
                className="w-8 h-8 rounded-xl text-slate-400 hover:text-white hover:bg-white/[0.08] flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                {expanded ? (
                  <PanelLeftClose className="w-4 h-4" />
                ) : (
                  <PanelLeftOpen className="w-4 h-4" />
                )}
              </button>
            </div>

            {/* Navigation Items with Animated Active Pill + Notch + Floating Tooltips */}
            <nav
              className={`flex-1 space-y-1.5 px-0.5 ${expanded ? 'overflow-y-auto' : 'overflow-visible'}`}
              aria-label="Admin Navigation"
            >
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = isNavItemActive(item.path);
                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    end
                    className={`group relative flex items-center rounded-2xl transition-colors duration-200 cursor-pointer ${
                      expanded ? 'px-3.5 py-2.5 gap-3 justify-between' : 'w-11 h-11 mx-auto justify-center'
                    } ${
                      active
                        ? 'text-white font-semibold'
                        : 'text-slate-300/85 hover:text-white hover:bg-white/[0.07]'
                    }`}
                  >
                    {active && (
                      <>
                        <motion.span
                          layoutId="admin-active-pill"
                          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                          className={`absolute inset-0 bg-gradient-to-r from-blue-600 via-blue-500 to-indigo-600 shadow-[0_0_24px_rgba(59,130,246,0.55)] ring-1 ring-white/25 ${
                            expanded ? 'rounded-2xl' : 'rounded-full'
                          }`}
                        />
                        {!expanded && (
                          <motion.span
                            layoutId="admin-active-notch"
                            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                            className="absolute -right-[17px] top-1/2 -translate-y-1/2 w-[5px] h-5 rounded-full bg-blue-500 shadow-[0_0_12px_rgba(59,130,246,0.75)]"
                          />
                        )}
                      </>
                    )}

                    <span className="relative z-10 flex items-center gap-3 min-w-0">
                      <Icon
                        className={`w-[18px] h-[18px] shrink-0 ${
                          active ? 'text-white' : 'text-slate-400 group-hover:text-sky-300'
                        }`}
                      />
                      {expanded && <span className="truncate text-[13px]">{item.name}</span>}
                    </span>

                    {item.badge && item.badge > 0 ? (
                      expanded ? (
                        <span
                          className={`relative z-10 px-2 py-0.5 rounded-full text-[10px] font-bold leading-none ${
                            active
                              ? 'bg-white/25 text-white'
                              : 'bg-gradient-to-r from-blue-500 to-purple-500 text-white shadow-[0_0_12px_rgba(59,130,246,0.55)]'
                          }`}
                        >
                          {item.badge}
                        </span>
                      ) : (
                        <span className="absolute top-1.5 right-1.5 z-20 w-2 h-2 rounded-full bg-gradient-to-r from-sky-400 to-purple-500 ring-2 ring-[#070d23]" />
                      )
                    ) : null}

                    {!expanded && (
                      <span className="pointer-events-none opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-150 absolute left-[calc(100%+16px)] top-1/2 -translate-y-1/2 z-[70] whitespace-nowrap px-3 py-1.5 rounded-xl bg-[#08112b] text-slate-100 border border-blue-400/25 shadow-[0_12px_28px_rgba(2,6,23,0.65)] text-xs font-semibold flex items-center gap-2">
                        <span>{item.name}</span>
                        {item.badge && item.badge > 0 ? (
                          <span className="px-1.5 py-0.5 rounded-full bg-gradient-to-r from-blue-500 to-purple-500 text-white text-[10px] font-bold leading-none">
                            {item.badge}
                          </span>
                        ) : null}
                      </span>
                    )}
                  </NavLink>
                );
              })}
            </nav>
          </div>

          {/* Bottom Utility Cluster: Profile (expanded) + Light/Dark Toggle + Logout */}
          <div className="pt-3 mt-3 border-t border-blue-400/15 space-y-1.5">
            {expanded && (
              <div className="mx-1 mb-2.5 px-3 py-2.5 rounded-2xl bg-white/[0.04] border border-blue-400/15 flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-sky-400 via-blue-500 to-purple-500 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4 h-4 text-white" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-white truncate">{adminName}</p>
                  <p className="text-[10px] text-slate-400 truncate">Command Hub</p>
                </div>
              </div>
            )}

            <ThemeToggleButton variant="rail" expanded={expanded} />

            <button
              type="button"
              onClick={logout}
              aria-label="Logout"
              title="Logout"
              className={`group relative flex items-center rounded-2xl text-slate-300/85 hover:text-rose-300 hover:bg-rose-500/15 transition-colors cursor-pointer ${
                expanded ? 'w-full px-3.5 py-2.5 gap-3 justify-start' : 'w-11 h-11 mx-auto justify-center'
              }`}
            >
              <LogOut className="w-[18px] h-[18px] shrink-0" />
              {expanded && <span className="text-[13px] font-medium">Logout</span>}
              {!expanded && (
                <span className="pointer-events-none opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-150 absolute left-[calc(100%+16px)] top-1/2 -translate-y-1/2 z-[70] whitespace-nowrap px-3 py-1.5 rounded-xl bg-[#08112b] text-rose-200 border border-rose-400/25 shadow-[0_12px_28px_rgba(2,6,23,0.65)] text-xs font-semibold">
                  Logout
                </span>
              )}
            </button>
          </div>
        </aside>
      </div>

      {/* Mobile Floating Pill Drawer */}
      <aside
        className={`md:hidden fixed top-3 bottom-3 left-3 z-50 w-64 cosmic-sidebar rounded-[28px] flex flex-col justify-between py-5 px-3 transition-transform duration-200 ease-out ${
          mobileOpen ? 'translate-x-0' : '-translate-x-[120%]'
        }`}
      >
        <div className="flex-1 flex flex-col min-h-0">
          <div className="px-2 pb-5 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-blue-600 via-indigo-500 to-purple-500 flex items-center justify-center text-white ring-1 ring-white/20">
                <Vote className="w-5 h-5" />
              </div>
              <div>
                <p className="font-black text-base text-white leading-tight">SG ONE</p>
                <p className="text-[10px] font-semibold text-emerald-300">Admin Hub</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
              aria-label="Close side menu"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <nav className="flex-1 overflow-y-auto space-y-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = isNavItemActive(item.path);
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  end
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-medium transition-all ${
                    active
                      ? 'bg-gradient-to-r from-blue-600 via-blue-500 to-indigo-600 text-white font-semibold shadow-[0_6px_20px_rgba(37,99,235,0.45)] ring-1 ring-white/20'
                      : 'text-slate-300/85 hover:text-white hover:bg-white/[0.07]'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.name}</span>
                  </span>
                  {item.badge && item.badge > 0 ? (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        active ? 'bg-white/25 text-white' : 'bg-gradient-to-r from-blue-500 to-purple-500 text-white'
                      }`}
                    >
                      {item.badge}
                    </span>
                  ) : null}
                </NavLink>
              );
            })}
          </nav>
        </div>

        <div className="pt-3 mt-3 border-t border-blue-400/15 space-y-1.5">
          <ThemeToggleButton variant="rail" expanded />
          <button
            type="button"
            onClick={logout}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-medium text-slate-300 hover:text-rose-300 hover:bg-rose-500/15 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col relative z-10">
        {/* Matching Floating Cosmic Pill Top Bar on Desktop */}
        <div className="hidden md:block sticky top-3 z-30 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-3">
          <header className="cosmic-topbar h-16 px-4 lg:px-5 rounded-[24px] flex items-center justify-between gap-3">
            {/* Left Breadcrumb Pill */}
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex items-center gap-2 text-xs px-3.5 py-2 rounded-full bg-slate-950/55 border border-blue-400/20">
                <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.85)] shrink-0" />
                <span className="font-bold tracking-tight text-white">SG ONE</span>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="text-sky-300 font-semibold truncate">{currentSectionLabel}</span>
              </div>
            </div>

            {/* Right Actions Cluster */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => navigate('/admin/polls/create')}
                className="px-4 py-2 rounded-full bg-gradient-to-r from-blue-600 via-blue-500 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-xs font-bold shadow-[0_6px_20px_rgba(37,99,235,0.48)] ring-1 ring-white/25 flex items-center gap-1.5 transition-all cursor-pointer active:scale-[0.98]"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>Create Poll</span>
              </button>

              <span className="h-6 w-px bg-blue-400/20 mx-0.5" aria-hidden="true" />

              <button
                type="button"
                onClick={() => navigate('/admin/notifications')}
                title="Notifications"
                aria-label="Notifications"
                className="relative w-9 h-9 rounded-full bg-slate-950/55 border border-blue-400/20 text-slate-200 hover:text-white hover:bg-white/[0.1] hover:border-blue-400/45 flex items-center justify-center transition-all cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-gradient-to-r from-blue-500 to-purple-500 text-[10px] font-bold text-white flex items-center justify-center shadow-[0_0_10px_rgba(59,130,246,0.75)] ring-2 ring-[#09122d]">
                    {unreadCount}
                  </span>
                )}
              </button>

              <ThemeToggleButton variant="header" />

              <div className="flex items-center gap-2.5 pl-1.5 pr-3.5 py-1.5 rounded-full bg-slate-950/55 border border-blue-400/20">
                <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-blue-600 via-indigo-500 to-purple-500 flex items-center justify-center text-xs font-bold text-white shadow-[0_0_12px_rgba(99,102,241,0.5)] ring-1 ring-white/25 shrink-0">
                  {adminInitial}
                </div>
                <div className="text-left leading-tight">
                  <p className="text-xs font-bold text-white whitespace-nowrap">{adminName}</p>
                  <p className="text-[10px] text-slate-400 font-mono truncate max-w-[155px]">
                    {adminEmail}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={logout}
                title="Logout"
                aria-label="Logout"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-semibold text-slate-200 hover:text-rose-300 hover:bg-rose-500/18 border border-blue-400/20 hover:border-rose-400/40 bg-slate-950/55 transition-all cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden lg:inline">Logout</span>
              </button>
            </div>
          </header>
        </div>

        {/* Child Views */}
        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 pb-12">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
