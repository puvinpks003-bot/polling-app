import React, { useState, useEffect } from 'react';
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { notificationApi } from '../../lib/api';
import { THEATRE_HERO_IMAGE } from '../../lib/movieTheme';
import {
  LayoutDashboard, Users, PlusCircle,
  BarChart3, LineChart, Bell, FileSpreadsheet, Settings,
  LogOut, Menu, X, ChevronRight, ShieldCheck,
  PanelLeftClose, PanelLeftOpen, Vote
} from 'lucide-react';

export const AdminLayout: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    notificationApi.list().then(items => {
      setUnreadCount(items.filter(n => !n.is_read).length);
    }).catch(() => {});
  }, [location.pathname]);

  const navItems = [
    { name: 'Dashboard', path: '/admin', icon: LayoutDashboard },
    { name: 'Employee Management', path: '/admin/employees', icon: Users },
    // { name: 'Department Management', path: '/admin/departments', icon: Building2 }, // Retained for future use
    // { name: 'Poll Management', path: '/admin/polls', icon: Vote }, // Hidden per user request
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
      return location.pathname === '/admin' || location.pathname.startsWith('/admin/polls/') && !location.pathname.startsWith('/admin/polls/create');
    }
    if (itemPath === '/admin/employees') {
      return location.pathname.startsWith('/admin/employees');
    }
    return location.pathname === itemPath;
  };

  return (
    <div className="min-h-screen bg-[#04091b] text-slate-100 flex flex-col md:flex-row relative overflow-x-clip">
      {/* Ambient Cosmic Blue & Purple Spotlights (matching Employee UI) */}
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
              <span className="px-1.5 py-0.2 bg-blue-500/20 border border-blue-400/30 text-sky-300 text-[9px] font-bold rounded-md">PRO</span>
            </div>
            <p className="text-[10px] text-emerald-300 font-semibold">Admin Control Center</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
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

      {/* Sidebar for Desktop (collapsible) & Mobile Overlay */}
      <aside
        className={`fixed md:sticky top-0 left-0 z-50 h-screen bg-gradient-to-b from-[#08112b]/95 via-[#070d23]/95 to-[#0b0d28]/95 border-blue-400/15 backdrop-blur-xl shrink-0 transition-all duration-200 ease-out ${
          mobileOpen ? 'translate-x-0 w-64 border-r' : '-translate-x-full w-64 md:translate-x-0'
        } ${
          sidebarOpen ? 'md:w-64 md:border-r' : 'md:w-0 md:overflow-hidden md:border-r-0'
        }`}
      >
        <div className="w-64 h-full flex flex-col justify-between">
          <div className="flex-1 flex flex-col min-h-0">
            {/* Brand + Sidemenu Close Button */}
            <div className="p-5 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  navigate('/admin');
                  setMobileOpen(false);
                }}
                className="flex items-center gap-3 min-w-0 text-left cursor-pointer group"
              >
                <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-blue-600 via-indigo-500 to-purple-500 flex items-center justify-center text-white shadow-[0_6px_20px_rgba(79,70,229,0.45)] ring-1 ring-white/20 shrink-0 group-hover:scale-105 transition-transform">
                  <Vote className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-black text-lg tracking-tight text-white">SG ONE</span>
                    <span className="px-1.5 py-0.5 bg-blue-500/20 border border-blue-400/30 text-sky-300 text-[9px] font-bold rounded-md">
                      PRO
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-300">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    Admin Control Center
                  </span>
                </div>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSidebarOpen(false);
                  setMobileOpen(false);
                }}
                aria-label="Close side menu"
                title="Close side menu"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
              >
                <PanelLeftClose className="w-4 h-4 hidden md:block" />
                <X className="w-4 h-4 md:hidden" />
              </button>
            </div>

            {/* Navigation items */}
            <nav className="flex-1 overflow-y-auto px-4 py-2 space-y-1.5" aria-label="Admin Navigation">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isItemActive = isNavItemActive(item.path);
                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    end
                    onClick={() => setMobileOpen(false)}
                    className={`group relative flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 cursor-pointer ${
                      isItemActive
                        ? 'bg-gradient-to-r from-blue-600 via-blue-500 to-indigo-600 text-white font-semibold shadow-[0_8px_24px_rgba(37,99,235,0.45)] ring-1 ring-white/20'
                        : 'text-slate-300/85 hover:text-white hover:bg-white/[0.06] border border-transparent'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          isItemActive ? 'text-white' : 'text-slate-400 group-hover:text-sky-300'
                        }`}
                      />
                      <span className="truncate">{item.name}</span>
                    </div>
                    {item.badge && item.badge > 0 ? (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold leading-none ${
                          isItemActive
                            ? 'bg-white/25 text-white'
                            : 'bg-gradient-to-r from-blue-500 to-purple-500 text-white shadow-[0_0_12px_rgba(59,130,246,0.55)]'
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

          {/* Bottom Feature Card (matching EmployeeLayout) */}
          <div className="p-4">
            <div className="relative overflow-hidden rounded-2xl border border-blue-400/20 bg-gradient-to-b from-[#0d1a3d]/90 to-[#161342]/95 p-3.5 text-center shadow-[0_12px_32px_rgba(2,6,23,0.65)]">
              <img
                src={THEATRE_HERO_IMAGE}
                alt=""
                aria-hidden="true"
                className="absolute inset-0 w-full h-full object-cover opacity-20 mix-blend-luminosity pointer-events-none"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0b102d] via-[#0b102d]/70 to-transparent pointer-events-none" />
              <div className="relative z-10 flex flex-col items-center gap-1.5">
                <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-sky-400 via-blue-500 to-purple-500 flex items-center justify-center shadow-[0_0_18px_rgba(59,130,246,0.45)] ring-1 ring-white/25">
                  <ShieldCheck className="w-4 h-4 text-white" />
                </div>
                <div>
                  <p className="text-xs font-bold text-white leading-tight">Enterprise</p>
                  <p className="text-xs font-bold bg-gradient-to-r from-sky-300 to-purple-300 bg-clip-text text-transparent leading-tight">
                    Command Hub
                  </p>
                </div>
                <p className="text-[10px] text-slate-300/75 truncate max-w-full">
                  {adminName} • Admin Portal
                </p>
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col relative z-10">
        {/* Top bar on desktop */}
        <header className="hidden md:flex items-center justify-between h-16 px-6 lg:px-8 border-b border-blue-400/15 bg-[#060d24]/80 backdrop-blur-xl sticky top-0 z-30">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen((prev) => !prev)}
              aria-label={sidebarOpen ? 'Close side menu' : 'Open side menu'}
              title={sidebarOpen ? 'Close side menu' : 'Open side menu'}
              className="p-2 rounded-xl bg-slate-900/75 border border-blue-400/20 text-slate-300 hover:text-white hover:bg-white/[0.06] hover:border-blue-400/40 transition-all cursor-pointer"
            >
              {sidebarOpen ? (
                <PanelLeftClose className="w-4 h-4" />
              ) : (
                <PanelLeftOpen className="w-4 h-4" />
              )}
            </button>
            <div className="flex items-center gap-2 text-xs text-slate-400 px-3 py-1.5 rounded-full bg-slate-900/60 border border-blue-400/15">
              <span className="font-semibold text-slate-300">SG ONE</span>
              <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
              <span className="text-sky-300 font-semibold">{currentSectionLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => navigate('/admin/polls/create')}
              className="px-4 py-2 rounded-full bg-gradient-to-r from-blue-600 via-blue-500 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-xs font-bold shadow-[0_6px_20px_rgba(37,99,235,0.4)] ring-1 ring-white/20 flex items-center gap-1.5 transition-all cursor-pointer active:scale-[0.98]"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Create Poll</span>
            </button>

            <button
              type="button"
              onClick={() => navigate('/admin/notifications')}
              title="Notifications"
              aria-label="Notifications"
              className="relative p-2.5 rounded-full bg-slate-900/75 border border-blue-400/20 text-slate-300 hover:text-white hover:bg-white/[0.06] hover:border-blue-400/40 transition-all cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-gradient-to-r from-blue-500 to-purple-500 text-[10px] font-bold text-white flex items-center justify-center shadow-[0_0_10px_rgba(59,130,246,0.6)]">
                  {unreadCount}
                </span>
              )}
            </button>

            {/* User Profile Pill (matching EmployeeLayout) */}
            <div className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-full bg-slate-900/75 border border-blue-400/20">
              <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-blue-600 via-indigo-500 to-purple-500 flex items-center justify-center text-xs font-bold text-white shadow-sm ring-1 ring-white/25">
                {adminInitial}
              </div>
              <div className="text-left leading-tight pr-1">
                <p className="text-xs font-semibold text-white">{adminName}</p>
                <p className="text-[10px] text-slate-400 font-mono truncate max-w-[170px]">
                  {adminEmail}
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

        {/* Child Views */}
        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-12">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
