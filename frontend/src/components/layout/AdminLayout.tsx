import React, { useState, useEffect } from 'react';
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAuth } from '../../context/AuthContext';
import { notificationApi } from '../../lib/api';
import { SGOneMark } from '../ui/PollLoadingScreen';
import { ThemeToggleButton } from '../ui/ThemeToggleButton';
import {
  LayoutDashboard, Users, PlusCircle,
  BarChart3, LineChart, Bell, FileSpreadsheet, Settings,
  LogOut, Menu, X, ChevronRight, ShieldCheck,
  PanelLeftClose, PanelLeftOpen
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
    { name: 'Employees', path: '/admin/employees', icon: Users },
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

  const showLabels = expanded || mobileOpen;

  return (
    <div className="min-h-screen theme-canvas text-[#0b241e] dark:text-[#ecf7f2] flex flex-col md:flex-row relative overflow-x-clip transition-colors duration-300">
      {/* Mobile Top Header */}
      <header className="md:hidden sticky top-0 z-30 flex items-center justify-between px-4 py-3 bg-white/80 dark:bg-[#081d18]/85 backdrop-blur-xl border-b border-[#0b241e]/[0.08] dark:border-[#b8fee6]/12">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-label={mobileOpen ? 'Close side menu' : 'Open side menu'}
            className="p-2 rounded-xl bg-[#0e3027] text-[#b8fee6] cursor-pointer shadow-sm"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
          <div className="flex items-center gap-2">
            <div>
              <div className="flex items-center gap-1.5">
                <h1 className="text-sm font-black tracking-tight text-[#0b241e] dark:text-white">SG ONE</h1>
                <span className="px-1.5 py-0.5 bg-[#0d2e26] text-[#b8fee6] dark:bg-[#b8fee6]/15 text-[9px] font-bold rounded-md">
                  ADMIN
                </span>
              </div>
              <p className="text-[10px] text-[#3a7c66] dark:text-[#86d8bc] font-semibold">Control Center</p>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <ThemeToggleButton variant="header" />
          <button
            type="button"
            onClick={() => navigate('/admin/polls/create')}
            title="Create Poll"
            className="p-2 rounded-full bg-[#f4be96] text-[#0b241e] shadow-sm cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={logout}
            title="Logout"
            aria-label="Logout"
            className="p-2 rounded-full text-[#49625a] dark:text-[#98b8ad] hover:text-rose-600 dark:hover:text-rose-300 bg-white/80 dark:bg-[#0d261f] border border-[#0b241e]/10 dark:border-[#b8fee6]/15 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 z-40 bg-[#041410]/65 backdrop-blur-sm md:hidden"
        />
      )}

      {/* Signature Floating Dark Forest Side Rail */}
      <div className={`hidden md:block shrink-0 p-3 pr-0 transition-[width] duration-300 ease-out ${expanded ? 'w-[258px]' : 'w-[86px]'}`}>
        <aside
          aria-label="Admin Navigation Rail"
          className="forest-sidebar sticky top-3 h-[calc(100vh-1.5rem)] rounded-[28px] flex flex-col justify-between py-4 px-2.5 z-40"
        >
          {/* Top Brand + Nav */}
          <div className="flex-1 flex flex-col min-h-0">
            <div className={`flex items-center mb-5 ${expanded ? 'justify-between px-2' : 'flex-col gap-3'}`}>
              <button
                type="button"
                onClick={() => navigate('/admin')}
                className="flex items-center gap-3 text-left cursor-pointer group"
                title="SG ONE Admin"
              >
                <span className="w-11 h-11 rounded-2xl bg-white/[0.06] hover:bg-white/[0.11] border border-[#b8fee6]/15 flex items-center justify-center shrink-0 transition-colors">
                  <SGOneMark />
                </span>
                {expanded && (
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-black text-base tracking-tight text-white">SG ONE</span>
                      <span className="px-1.5 py-0.5 bg-[#b8fee6]/15 border border-[#b8fee6]/25 text-[#b8fee6] text-[9px] font-bold rounded-md">
                        PRO
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#8fe9ca]">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#6ee7b7] animate-pulse" />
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
                className="w-8 h-8 rounded-xl text-[#95bbb0] hover:text-[#b8fee6] hover:bg-white/[0.08] flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                {expanded ? (
                  <PanelLeftClose className="w-4 h-4" />
                ) : (
                  <PanelLeftOpen className="w-4 h-4" />
                )}
              </button>
            </div>

            {/* Vertical Navigation Icons / Items */}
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
                        ? 'text-[#07201a] font-bold'
                        : 'text-[#9ec4b7] hover:text-white hover:bg-white/[0.07]'
                    }`}
                  >
                    {/* Animated Glowing Mint Pill Indicator (from video!) */}
                    {active && (
                      <>
                        <motion.span
                          layoutId="admin-active-pill"
                          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                          className={`absolute inset-0 bg-[#b8fee6] shadow-[0_0_24px_rgba(184,254,230,0.48)] ${
                            expanded ? 'rounded-2xl' : 'rounded-full'
                          }`}
                        />
                        {!expanded && (
                          <motion.span
                            layoutId="admin-active-notch"
                            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                            className="absolute -right-[17px] top-1/2 -translate-y-1/2 w-[5px] h-5 rounded-full bg-[#0c2e25] dark:bg-[#b8fee6] shadow-sm"
                          />
                        )}
                      </>
                    )}

                    <span className="relative z-10 flex items-center gap-3 min-w-0">
                      <Icon className={`w-[18px] h-[18px] shrink-0 ${active ? 'text-[#07201a] stroke-[2.3]' : ''}`} />
                      {expanded && <span className="truncate text-[13px]">{item.name}</span>}
                    </span>

                    {item.badge && item.badge > 0 ? (
                      expanded ? (
                        <span
                          className={`relative z-10 px-2 py-0.5 rounded-full text-[10px] font-bold leading-none ${
                            active
                              ? 'bg-[#07201a] text-[#b8fee6]'
                              : 'bg-[#f4be96] text-[#0b241e]'
                          }`}
                        >
                          {item.badge}
                        </span>
                      ) : (
                        <span className="absolute top-1.5 right-1.5 z-20 w-2 h-2 rounded-full bg-[#f4be96] ring-2 ring-[#0a251f]" />
                      )
                    ) : null}

                    {/* Floating Dark Forest Tooltip in Compact Rail Mode (from video!) */}
                    {!expanded && (
                      <span className="pointer-events-none opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-150 fixed-tooltip absolute left-[calc(100%+16px)] top-1/2 -translate-y-1/2 z-[70] whitespace-nowrap px-3 py-1.5 rounded-xl bg-[#071e18] text-[#ecf7f2] border border-[#b8fee6]/20 shadow-[0_12px_28px_rgba(0,0,0,0.45)] text-xs font-semibold flex items-center gap-2">
                        <span>{item.name}</span>
                        {item.badge && item.badge > 0 ? (
                          <span className="px-1.5 py-0.5 rounded-full bg-[#f4be96] text-[#0b241e] text-[10px] font-bold leading-none">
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

          {/* Bottom Utilities (Theme Toggle + Logout, echoing video!) */}
          <div className="pt-3 mt-3 border-t border-white/10 space-y-1.5">
            {expanded && (
              <div className="mx-1 mb-2.5 px-3 py-2.5 rounded-2xl bg-white/[0.05] border border-[#b8fee6]/12 flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#b8fee6]/15 text-[#b8fee6] flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-white truncate">{adminName}</p>
                  <p className="text-[10px] text-[#8ab4a6] truncate">Command Hub</p>
                </div>
              </div>
            )}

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
                <p className="text-[10px] font-semibold text-[#8fe9ca]">Admin Hub</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="p-1.5 rounded-xl text-[#9ec4b7] hover:text-white hover:bg-white/10 cursor-pointer"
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
                      ? 'bg-[#b8fee6] text-[#07201a] font-bold shadow-[0_0_20px_rgba(184,254,230,0.4)]'
                      : 'text-[#a3c7ba] hover:text-white hover:bg-white/[0.07]'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.name}</span>
                  </span>
                  {item.badge && item.badge > 0 ? (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        active ? 'bg-[#07201a] text-[#b8fee6]' : 'bg-[#f4be96] text-[#0b241e]'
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

        <div className="pt-3 mt-3 border-t border-white/10 space-y-1.5">
          <ThemeToggleButton variant="rail" expanded={showLabels} />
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
        {/* Desktop Floating Top Bar */}
        <header className="hidden md:flex items-center justify-between h-[68px] px-6 lg:px-8 sticky top-0 z-30 backdrop-blur-md bg-[#eef4f1]/65 dark:bg-[#05110e]/65 border-b border-[#0b241e]/[0.06] dark:border-[#b8fee6]/[0.08]">
          <div className="flex items-center gap-2 text-xs text-[#49625a] dark:text-[#8eb0a5] px-3.5 py-1.5 rounded-full bg-white/75 dark:bg-[#0b211b]/80 border border-[#0b241e]/[0.08] dark:border-[#b8fee6]/12 shadow-[0_6px_18px_-10px_rgba(11,36,30,0.18)]">
            <span className="font-bold text-[#0b241e] dark:text-white">SG ONE</span>
            <ChevronRight className="w-3.5 h-3.5 text-[#7a948b]" />
            <span className="text-[#197a5a] dark:text-[#9ef5d8] font-semibold">{currentSectionLabel}</span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => navigate('/admin/polls/create')}
              className="px-4 py-2 rounded-full bg-[#0d2e26] hover:bg-[#144035] text-[#ecf7f2] dark:bg-[#f4be96] dark:hover:bg-[#f8cca9] dark:text-[#081e18] text-xs font-bold shadow-[0_8px_20px_-8px_rgba(11,36,30,0.45)] flex items-center gap-1.5 transition-all cursor-pointer active:scale-[0.98]"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Create Poll</span>
            </button>

            <button
              type="button"
              onClick={() => navigate('/admin/notifications')}
              title="Notifications"
              aria-label="Notifications"
              className="relative w-9 h-9 rounded-full bg-white/80 hover:bg-white dark:bg-[#0d261f]/90 dark:hover:bg-[#13362c] border border-[#0b241e]/10 dark:border-[#b8fee6]/15 text-[#0b241e] dark:text-[#ecf7f2] flex items-center justify-center shadow-[0_6px_18px_-8px_rgba(11,36,30,0.18)] transition-all cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#f4be96] text-[10px] font-bold text-[#0b241e] flex items-center justify-center shadow-sm">
                  {unreadCount}
                </span>
              )}
            </button>

            <ThemeToggleButton variant="header" />

            <div className="flex items-center gap-2.5 pl-1.5 pr-3 py-1 rounded-full bg-white/80 dark:bg-[#0d261f]/90 border border-[#0b241e]/10 dark:border-[#b8fee6]/15 shadow-[0_6px_18px_-8px_rgba(11,36,30,0.16)]">
              <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-[#0e342b] to-[#28a97d] text-[#ecf7f2] flex items-center justify-center text-xs font-bold shadow-sm">
                {adminInitial}
              </div>
              <div className="text-left leading-tight">
                <p className="text-xs font-bold text-[#0b241e] dark:text-white">{adminName}</p>
                <p className="text-[10px] text-[#5c756c] dark:text-[#8eb0a5] font-mono truncate max-w-[155px]">
                  {adminEmail}
                </p>
              </div>
            </div>
          </div>
        </header>

        {/* Child Views */}
        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-12">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
