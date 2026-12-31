import React, { Suspense, useState, useEffect, useRef } from 'react';
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../../context/AuthContext';
import { notificationApi } from '../../lib/api';
import { ThemeToggleButton } from '../ui/ThemeToggleButton';
import { SidebarClock } from './SidebarClock';
import { PollLoadingScreen } from '../ui/PollLoadingScreen';
import {
  LayoutDashboard,
  Users,
  Vote,
  BarChart3,
  LineChart,
  Bell,
  FileSpreadsheet,
  Settings,
  LogOut,
  Menu,
  X,
  ChevronDown,
  Search,
  Plus,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';

const SIDEBAR_PREF_KEY = 'sg_one_admin_sidebar_expanded';

interface NavSubItem {
  label: string;
  path: string;
}

interface NavGroupItem {
  key: string;
  label: string;
  icon: React.FC<{ className?: string }>;
  path?: string;
  badge?: number;
  children?: NavSubItem[];
}

export const AdminLayout: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [mobileOpen, setMobileOpen] = useState(false);
  const [expanded, setExpanded] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem(SIDEBAR_PREF_KEY);
      // Default to expanded so the walnut wood V32 console displays full tactile pills
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [openMenus, setOpenMenus] = useState<Record<string, boolean>>({
    polls: true,
    employees: false,
  });
  const [unreadCount, setUnreadCount] = useState(0);
  const [topSearch, setTopSearch] = useState('');
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(SIDEBAR_PREF_KEY, String(expanded));
    } catch {
      // ignore storage errors
    }
  }, [expanded]);

  // Auto-open parent accordion matching current route
  useEffect(() => {
    if (location.pathname.startsWith('/admin/polls')) {
      setOpenMenus((prev) => ({ ...prev, polls: true }));
    } else if (location.pathname.startsWith('/admin/employees')) {
      setOpenMenus((prev) => ({ ...prev, employees: true }));
    }
  }, [location.pathname]);

  useEffect(() => {
    notificationApi
      .list()
      .then((items) => {
        setUnreadCount(items.filter((n) => !n.is_read).length);
      })
      .catch(() => {});
  }, [location.pathname]);

  // '/' shortcut focuses search bar just like Dashboard V32
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      e.preventDefault();
      searchInputRef.current?.focus();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleGlobalSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = topSearch.trim();
    if (!q) {
      navigate('/admin/polls/all');
      return;
    }
    navigate(`/admin/polls/all?q=${encodeURIComponent(q)}`);
  };

  const navItems: NavGroupItem[] = [
    { key: 'dashboard', label: 'Overview', path: '/admin', icon: LayoutDashboard },
    {
      key: 'polls',
      label: 'Polls',
      icon: Vote,
      children: [
        { label: 'All Polls', path: '/admin/polls/all' },
        { label: 'Create Poll', path: '/admin/polls/create' },
        { label: 'Active Polls', path: '/admin/polls/active' },
        { label: 'Scheduled Polls', path: '/admin/polls/scheduled' },
        { label: 'Draft Polls', path: '/admin/polls/draft' },
        { label: 'Closed Polls', path: '/admin/polls/closed' },
      ],
    },
    {
      key: 'employees',
      label: 'Employees',
      icon: Users,
      children: [
        { label: 'All Employees', path: '/admin/employees' },
        { label: 'Active Voters', path: '/admin/employees/active' },
        { label: 'Inactive', path: '/admin/employees/inactive' },
      ],
    },
    { key: 'results', label: 'Results', path: '/admin/results', icon: BarChart3 },
    { key: 'analytics', label: 'Analytics', path: '/admin/analytics', icon: LineChart },
    { key: 'reports', label: 'Reports', path: '/admin/reports', icon: FileSpreadsheet },
  ];

  const admin = user as any;
  const adminName = admin?.full_name || admin?.username || 'Admin';
  const adminFirstName = adminName.trim().split(/\s+/)[0] || 'Admin';
  const adminInitial = adminName.trim().charAt(0).toUpperCase() || 'A';

  const isPathActive = (targetPath: string) => {
    if (targetPath === '/admin') return location.pathname === '/admin';
    if (targetPath === '/admin/polls/all') {
      return (
        location.pathname === '/admin/polls' ||
        location.pathname === '/admin/polls/all' ||
        location.pathname === '/admin/polls/overview'
      );
    }
    return location.pathname === targetPath;
  };

  const isGroupActive = (item: NavGroupItem) => {
    if (item.path) return isPathActive(item.path);
    return Boolean(item.children?.some((c) => isPathActive(c.path)));
  };

  const toggleGroup = (item: NavGroupItem) => {
    if (!expanded) {
      setExpanded(true);
      setOpenMenus((prev) => ({ ...prev, [item.key]: true }));
      return;
    }
    setOpenMenus((prev) => ({ ...prev, [item.key]: !prev[item.key] }));
  };

  const renderSidebarBody = (isMobile = false) => {
    const showFull = isMobile || expanded;

    return (
      <div className="flex flex-col h-full justify-between">
        <div className="flex flex-col min-h-0 flex-1">
          {/* Brand Plaque */}
          <div className={`flex items-center gap-2 mb-2.5 ${showFull ? 'px-0.5' : 'flex-col'}`}>
            <button
              type="button"
              onClick={() => {
                navigate('/admin');
                if (isMobile) setMobileOpen(false);
              }}
              className={`v32-brand-plaque flex items-center rounded-2xl transition-transform hover:scale-[1.01] cursor-pointer min-w-0 ${
                showFull ? 'flex-1 px-2.5 py-2 gap-2.5 text-left' : 'w-11 h-11 justify-center p-0'
              }`}
              title="SG ONE Polling Console"
            >
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#fb923c] to-[#ea580c] flex items-center justify-center text-white shadow-[0_3px_10px_rgba(234,88,12,0.45)] shrink-0">
                <Vote className="w-4 h-4 keep-white" />
              </div>
              {showFull && (
                <div className="min-w-0 leading-tight">
                  <div className="text-[15px] font-black tracking-tight text-stone-900 truncate">
                    SG ONE
                  </div>
                  <div className="text-[8.5px] font-bold tracking-[0.14em] text-stone-500 uppercase truncate">
                    Polling Console
                  </div>
                </div>
              )}
            </button>

            {isMobile ? (
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close side menu"
                className="w-8 h-8 rounded-xl bg-black/30 border border-white/10 text-amber-100 hover:text-white flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setExpanded((prev) => !prev)}
                aria-label={expanded ? 'Collapse side menu' : 'Expand side menu'}
                title={expanded ? 'Collapse menu' : 'Expand menu'}
                className="w-7 h-7 rounded-lg bg-black/25 hover:bg-black/40 border border-white/10 text-amber-100/80 hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                {expanded ? (
                  <PanelLeftClose className="w-3.5 h-3.5" />
                ) : (
                  <PanelLeftOpen className="w-3.5 h-3.5" />
                )}
              </button>
            )}
          </div>

          {/* Section Capsule Badge */}
          {showFull && (
            <div className="px-1 mb-2 flex items-center justify-between">
              <span className="v32-section-badge px-2.5 py-0.5 rounded-full text-[9px] font-black tracking-[0.16em] uppercase">
                Console
              </span>
              <span className="text-[9px] font-bold tracking-[0.1em] uppercase text-amber-100/80">
                Admin Hub
              </span>
            </div>
          )}

          {/* Recessed Nav Tray with 3D Tactile Pill Buttons */}
          <nav
            aria-label="Admin Navigation"
            className={`v32-nav-tray rounded-2xl p-1.5 space-y-1 overflow-y-auto flex-1 min-h-0 ${
              showFull ? '' : 'px-1'
            }`}
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = isGroupActive(item);
              const isAccordionOpen = Boolean(openMenus[item.key]) && showFull;

              if (item.children) {
                return (
                  <div key={item.key} className="space-y-1">
                    <button
                      type="button"
                      onClick={() => toggleGroup(item)}
                      title={!showFull ? item.label : undefined}
                      className={`w-full flex items-center rounded-xl transition-all duration-150 cursor-pointer ${
                        showFull ? 'px-2.5 py-1.5 justify-between gap-2' : 'w-10 h-10 mx-auto justify-center'
                      } ${active ? 'v32-pill-btn-active' : 'v32-pill-btn'}`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon
                          className={`w-4 h-4 shrink-0 ${
                            active ? 'text-amber-400' : 'opacity-80'
                          }`}
                        />
                        {showFull && (
                          <span className="text-[12.5px] font-semibold truncate">{item.label}</span>
                        )}
                      </span>
                      {showFull && (
                        <ChevronDown
                          className={`w-3.5 h-3.5 shrink-0 opacity-75 transition-transform duration-200 ${
                            isAccordionOpen ? 'rotate-180 text-amber-400' : ''
                          }`}
                        />
                      )}
                    </button>

                    <AnimatePresence initial={false}>
                      {isAccordionOpen && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.2, ease: 'easeOut' }}
                          className="overflow-hidden"
                        >
                          <div className="v32-sub-tray rounded-xl py-1 px-1 space-y-0.5 ml-1">
                            {item.children.map((sub) => {
                              const subActive = isPathActive(sub.path);
                              return (
                                <NavLink
                                  key={sub.path}
                                  to={sub.path}
                                  onClick={() => isMobile && setMobileOpen(false)}
                                  className={`flex items-center justify-between gap-2 px-2 py-1 rounded-lg text-[10px] font-bold tracking-[0.06em] uppercase transition-colors ${
                                    subActive
                                      ? 'bg-orange-500/20 text-amber-300 border border-orange-400/30'
                                      : 'text-amber-50/80 hover:text-white hover:bg-white/[0.08] border border-transparent'
                                  }`}
                                >
                                  <span className="flex items-center gap-2 truncate">
                                    <span
                                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                        subActive
                                          ? 'bg-orange-400 shadow-[0_0_6px_rgba(251,146,60,0.9)]'
                                          : 'bg-stone-500/60'
                                      }`}
                                    />
                                    <span className="truncate">{sub.label}</span>
                                  </span>
                                </NavLink>
                              );
                            })}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              }

              return (
                <NavLink
                  key={item.key}
                  to={item.path!}
                  end={item.path === '/admin'}
                  title={!showFull ? item.label : undefined}
                  onClick={() => isMobile && setMobileOpen(false)}
                  className={`w-full flex items-center rounded-xl transition-all duration-150 cursor-pointer ${
                    showFull ? 'px-2.5 py-1.5 justify-between gap-2' : 'w-10 h-10 mx-auto justify-center'
                  } ${active ? 'v32-pill-btn-active' : 'v32-pill-btn'}`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${active ? 'text-amber-400' : 'opacity-80'}`}
                    />
                    {showFull && (
                      <span className="text-[12.5px] font-semibold truncate">{item.label}</span>
                    )}
                  </span>
                  {showFull && active && (
                    <span className="w-1.5 h-1.5 rounded-full bg-orange-400 shadow-[0_0_8px_rgba(251,146,60,0.9)] shrink-0" />
                  )}
                </NavLink>
              );
            })}
          </nav>
        </div>

        {/* Bottom Dock: Live Digital Clock + Utility Pills + Coral Log Out */}
        <div className="pt-2 mt-2 space-y-1.5 shrink-0">
          <SidebarClock compact={!showFull} />

          <div className="v32-nav-tray rounded-2xl p-1.5 space-y-1">
            <NavLink
              to="/admin/notifications"
              title={!showFull ? 'Notifications' : undefined}
              onClick={() => isMobile && setMobileOpen(false)}
              className={`relative w-full flex items-center rounded-xl transition-all duration-150 ${
                showFull ? 'px-2.5 py-1.5 justify-between gap-2' : 'w-10 h-10 mx-auto justify-center'
              } ${
                isPathActive('/admin/notifications') ? 'v32-pill-btn-active' : 'v32-pill-btn'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Bell
                  className={`w-4 h-4 shrink-0 ${
                    isPathActive('/admin/notifications') ? 'text-amber-400' : 'opacity-80'
                  }`}
                />
                {showFull && (
                  <span className="text-[12.5px] font-semibold truncate">Notifications</span>
                )}
              </span>
              {unreadCount > 0 &&
                (showFull ? (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold leading-none bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-[0_0_8px_rgba(249,115,22,0.55)]">
                    {unreadCount}
                  </span>
                ) : (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-orange-500 ring-2 ring-[#2a1a10]" />
                ))}
            </NavLink>

            <NavLink
              to="/admin/settings"
              title={!showFull ? 'Settings' : undefined}
              onClick={() => isMobile && setMobileOpen(false)}
              className={`w-full flex items-center rounded-xl transition-all duration-150 ${
                showFull ? 'px-2.5 py-1.5 justify-between gap-2' : 'w-10 h-10 mx-auto justify-center'
              } ${isPathActive('/admin/settings') ? 'v32-pill-btn-active' : 'v32-pill-btn'}`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Settings
                  className={`w-4 h-4 shrink-0 ${
                    isPathActive('/admin/settings') ? 'text-amber-400' : 'opacity-80'
                  }`}
                />
                {showFull && <span className="text-[12.5px] font-semibold truncate">Settings</span>}
              </span>
            </NavLink>
          </div>

          <button
            type="button"
            onClick={logout}
            aria-label="Log Out"
            title="Log Out"
            className={`v32-logout-btn w-full flex items-center rounded-xl transition-all cursor-pointer active:scale-[0.98] ${
              showFull ? 'px-3 py-2 gap-2.5 justify-center' : 'w-10 h-10 mx-auto justify-center p-0'
            }`}
          >
            <LogOut className="w-4 h-4 shrink-0 keep-white" />
            {showFull && (
              <div className="text-left leading-tight">
                <div className="text-[12.5px] font-bold keep-white">Log Out</div>
                <div className="text-[8px] font-semibold tracking-[0.12em] uppercase text-white/75">
                  Exit Admin Console
                </div>
              </div>
            )}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="v32-shell min-h-screen text-zinc-100 flex flex-col md:flex-row relative overflow-x-clip transition-colors duration-300">
      {/* Mobile Header */}
      <header className="md:hidden sticky top-0 z-30 v32-topbar border-b border-white/[0.07]">
        <div className="flex items-center justify-between gap-2 px-3 py-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(!mobileOpen)}
              aria-label={mobileOpen ? 'Close side menu' : 'Open side menu'}
              className="p-2 rounded-xl bg-zinc-500/10 border border-zinc-500/20 text-zinc-200 cursor-pointer shrink-0"
            >
              {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#fb923c] to-[#ea580c] flex items-center justify-center text-white shadow-[0_3px_10px_rgba(234,88,12,0.4)] shrink-0">
              <Vote className="w-4 h-4 keep-white" />
            </div>
            <div className="min-w-0">
              <h1 className="text-[13.5px] font-black tracking-tight text-white truncate leading-tight">
                Hi, {adminFirstName}!
              </h1>
              <p className="text-[9.5px] font-semibold text-amber-400 uppercase tracking-wider leading-tight">
                Admin Hub
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setMobileSearchOpen((v) => !v)}
              aria-label="Toggle search"
              className={`w-8 h-8 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                mobileSearchOpen
                  ? 'bg-orange-500/20 border-orange-500/45 text-orange-400'
                  : 'bg-zinc-500/10 border-white/[0.08] text-zinc-300'
              }`}
            >
              <Search className="w-3.5 h-3.5" />
            </button>
            <ThemeToggleButton variant="segmented" />
            <button
              type="button"
              onClick={() => navigate('/admin/notifications')}
              aria-label="Notifications"
              className="relative w-8 h-8 rounded-full bg-zinc-500/10 border border-white/[0.08] text-zinc-300 flex items-center justify-center cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5" />
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-orange-500 ring-2 ring-[#1a1b1f]" />
              )}
            </button>
            <button
              type="button"
              onClick={logout}
              aria-label="Log Out"
              title="Log Out"
              className="v32-logout-btn w-8 h-8 rounded-full inline-flex items-center justify-center cursor-pointer active:scale-95 shrink-0 keep-white"
            >
              <LogOut className="w-3.5 h-3.5 keep-white" />
            </button>
          </div>
        </div>

        {/* Expandable Mobile Search Strip */}
        <AnimatePresence initial={false}>
          {mobileSearchOpen && (
            <motion.form
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              onSubmit={(e) => {
                handleGlobalSearchSubmit(e);
                setMobileSearchOpen(false);
              }}
              className="overflow-hidden px-3 pb-2.5"
            >
              <div className="relative">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  autoFocus
                  value={topSearch}
                  onChange={(e) => setTopSearch(e.target.value)}
                  placeholder="Search polls or options..."
                  aria-label="Search polls"
                  className="v32-input w-full h-10 pl-10 pr-4 rounded-full bg-[#121316] border border-white/[0.09] text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-orange-500/55"
                />
              </div>
            </motion.form>
          )}
        </AnimatePresence>
      </header>

      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 z-40 bg-black/65 backdrop-blur-sm md:hidden"
        />
      )}

      {/* Desktop Floating Walnut Wood Sidebar */}
      <div
        className={`hidden md:block shrink-0 sticky top-0 self-start h-screen p-3 pr-0 transition-[width] duration-300 ease-out z-40 ${
          expanded ? 'w-[244px]' : 'w-[84px]'
        }`}
      >
        <aside
          aria-label="Admin Navigation Rail"
          className="v32-wood-sidebar h-full rounded-[24px] p-3 overflow-hidden"
        >
          {renderSidebarBody(false)}
        </aside>
      </div>

      {/* Mobile Walnut Wood Drawer */}
      <aside
        className={`md:hidden fixed top-3 bottom-3 left-3 z-50 w-[248px] v32-wood-sidebar rounded-[24px] p-3 transition-transform duration-200 ease-out ${
          mobileOpen ? 'translate-x-0' : '-translate-x-[120%]'
        }`}
      >
        {renderSidebarBody(true)}
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col relative z-10">
        {/* Desktop Floating Top Bar (responsive across tablet & desktop) */}
        <div className="hidden md:block sticky top-0 z-30 w-full px-3 pt-3 pb-2 v32-topbar-mask transition-colors duration-300">
          <header className="v32-topbar h-[68px] px-3.5 xl:px-5 rounded-[20px] flex items-center justify-between gap-2.5 xl:gap-4 overflow-hidden">
            {/* Left Greeting */}
            <div className="min-w-0 flex-1 lg:flex-initial xl:shrink-0">
              <h2 className="text-[14px] xl:text-[15px] font-bold tracking-tight text-white truncate leading-tight">
                Hi, {adminFirstName}! Welcome back.
              </h2>
              <p className="hidden xl:block text-[11px] text-zinc-400 truncate mt-0.5">
                Manage polls, analyze participation, and track votes with ease.
              </p>
            </div>

            {/* Center Pill Search with '/' hint (hidden on cramped 768px–1023px tablet bar) */}
            <form
              onSubmit={handleGlobalSearchSubmit}
              className="hidden lg:block relative flex-1 min-w-[160px] max-w-md mx-1 xl:mx-2"
            >
              <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="search"
                value={topSearch}
                onChange={(e) => setTopSearch(e.target.value)}
                placeholder="Search polls..."
                aria-label="Search polls"
                className="v32-input w-full h-10 pl-10 pr-10 rounded-full bg-[#121316] border border-white/[0.08] text-[13px] text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-orange-500/55 focus:ring-2 focus:ring-orange-500/20 transition-all"
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded-md bg-zinc-500/15 border border-zinc-500/25 text-[10px] font-mono font-bold text-zinc-400">
                /
              </span>
            </form>

            {/* Right Controls Cluster */}
            <div className="flex items-center gap-1.5 xl:gap-2 shrink-0">
              <ThemeToggleButton variant="segmented" />

              <button
                type="button"
                onClick={() => navigate('/admin/notifications')}
                title="Notifications"
                aria-label="Notifications"
                className="relative w-9 h-9 rounded-full bg-zinc-500/10 hover:bg-zinc-500/20 border border-white/[0.08] text-zinc-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-orange-500 ring-2 ring-[#1a1b1f]" />
                )}
              </button>

              <button
                type="button"
                onClick={() => navigate('/admin/polls/create')}
                title="Create Poll"
                aria-label="Create Poll"
                className="w-9 h-9 rounded-full bg-zinc-500/10 hover:bg-orange-500/20 border border-white/[0.08] hover:border-orange-500/40 text-zinc-300 hover:text-orange-400 flex items-center justify-center transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>

              <div className="hidden xl:block h-6 w-px bg-zinc-500/20 mx-0.5" aria-hidden="true" />

              <button
                type="button"
                onClick={() => navigate('/admin/settings')}
                className="flex items-center gap-2.5 p-1 xl:pr-3 rounded-full bg-zinc-500/10 border border-white/[0.08] hover:border-orange-500/35 transition-colors cursor-pointer shrink-0"
                title={admin?.email || adminName}
              >
                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#fb923c] to-[#ea580c] flex items-center justify-center text-xs font-black text-white shadow-[0_3px_10px_rgba(234,88,12,0.45)] shrink-0 keep-white">
                  {adminInitial}
                </div>
                <div className="hidden xl:block text-left leading-tight">
                  <p className="text-xs font-bold text-white whitespace-nowrap max-w-[115px] truncate">
                    {adminFirstName}
                  </p>
                  <p className="text-[10px] text-zinc-400">Admin</p>
                </div>
              </button>

              <button
                type="button"
                onClick={logout}
                title="Log Out"
                aria-label="Log Out"
                className="v32-logout-btn inline-flex items-center justify-center gap-1.5 h-9 px-2.5 sm:px-3.5 rounded-full text-xs font-bold transition-all cursor-pointer active:scale-95 shrink-0 keep-white"
              >
                <LogOut className="w-3.5 h-3.5 shrink-0 keep-white" />
                <span className="hidden lg:inline keep-white">Log Out</span>
              </button>
            </div>
          </header>
        </div>

        {/* Page Outlet */}
        <main className="flex-1 w-full px-3 pt-2 pb-24 md:pb-10">
          <Suspense fallback={<PollLoadingScreen />}>
            <Outlet />
          </Suspense>
        </main>
      </div>

      {/* Mobile Floating Walnut Bottom Dock (matches 2027 Admin Hub flow) */}
      <nav
        aria-label="Mobile Admin Navigation"
        className="md:hidden fixed bottom-safe left-3 right-3 z-30 v32-wood-sidebar v32-mobile-dock rounded-2xl px-2 py-1.5 flex items-center justify-around"
      >
        <NavLink
          to="/admin"
          end
          className={({ isActive }) =>
            `flex flex-col items-center gap-0.5 text-[10px] py-1.5 px-2.5 rounded-xl font-semibold transition-all ${
              isActive ? 'v32-pill-btn-active text-amber-300' : 'text-amber-100/80'
            }`
          }
        >
          <LayoutDashboard className="w-4 h-4" />
          <span>Home</span>
        </NavLink>
        <NavLink
          to="/admin/polls/all"
          className={() =>
            `flex flex-col items-center gap-0.5 text-[10px] py-1.5 px-2.5 rounded-xl font-semibold transition-all ${
              location.pathname.startsWith('/admin/polls') && location.pathname !== '/admin/polls/create'
                ? 'v32-pill-btn-active text-amber-300'
                : 'text-amber-100/80'
            }`
          }
        >
          <Vote className="w-4 h-4" />
          <span>Polls</span>
        </NavLink>
        <button
          type="button"
          onClick={() => navigate('/admin/polls/create')}
          aria-label="Create New Poll"
          title="Create Poll"
          className="-mt-6 w-12 h-12 rounded-full bg-gradient-to-b from-[#fb923c] to-[#ea580c] text-white flex items-center justify-center shadow-[0_10px_24px_rgba(234,88,12,0.55)] ring-4 ring-[#2e1a0e] active:scale-95 transition-transform cursor-pointer shrink-0 keep-white"
        >
          <Plus className="w-5 h-5 keep-white" />
        </button>
        <NavLink
          to="/admin/employees"
          className={() =>
            `flex flex-col items-center gap-0.5 text-[10px] py-1.5 px-2.5 rounded-xl font-semibold transition-all ${
              location.pathname.startsWith('/admin/employees')
                ? 'v32-pill-btn-active text-amber-300'
                : 'text-amber-100/80'
            }`
          }
        >
          <Users className="w-4 h-4" />
          <span>People</span>
        </NavLink>
        <NavLink
          to="/admin/results"
          className={({ isActive }) =>
            `flex flex-col items-center gap-0.5 text-[10px] py-1.5 px-2.5 rounded-xl font-semibold transition-all ${
              isActive ? 'v32-pill-btn-active text-amber-300' : 'text-amber-100/80'
            }`
          }
        >
          <BarChart3 className="w-4 h-4" />
          <span>Stats</span>
        </NavLink>
      </nav>
    </div>
  );
};
