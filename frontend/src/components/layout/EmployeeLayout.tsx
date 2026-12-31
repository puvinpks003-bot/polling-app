import React, { Suspense, useState, useEffect, useRef } from 'react';
import { NavLink, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { notificationApi } from '../../lib/api';
import { ThemeToggleButton } from '../ui/ThemeToggleButton';
import { SidebarClock } from './SidebarClock';
import { PollLoadingScreen } from '../ui/PollLoadingScreen';
import {
  Home,
  Vote,
  History,
  Bell,
  LogOut,
  Search,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen,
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
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [unreadCount, setUnreadCount] = useState(0);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [expanded, setExpanded] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem(SIDEBAR_PREF_KEY);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [nonDashboardQuery, setNonDashboardQuery] = useState('');
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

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
  const fullName = employee?.full_name || 'Voter';
  const firstName = fullName.trim().split(/\s+/)[0] || 'Voter';
  const userInitial = fullName.trim().charAt(0).toUpperCase() || 'V';
  const isHomeRoute = location.pathname === '/employee' && searchParams.get('tab') !== 'active';
  const isActivePollsRoute =
    location.pathname === '/employee' && searchParams.get('tab') === 'active';

  const navItems = [
    {
      name: 'Overview',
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

  const renderSidebarBody = (isMobile = false) => {
    const showFull = isMobile || expanded;

    return (
      <div className="flex flex-col h-full justify-between">
        <div className="flex flex-col min-h-0 flex-1">
          {/* Brand Plaque */}
          <div className={`flex items-center gap-2 mb-3.5 ${showFull ? 'px-0.5' : 'flex-col'}`}>
            <button
              type="button"
              onClick={() => {
                navigate('/employee');
                if (isMobile) setMobileOpen(false);
              }}
              className={`v32-brand-plaque flex items-center rounded-2xl transition-transform hover:scale-[1.01] cursor-pointer min-w-0 ${
                showFull ? 'flex-1 px-2.5 py-2 gap-2.5 text-left' : 'w-11 h-11 justify-center p-0'
              }`}
              title="SG ONE Voter Portal"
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
                    Voter Portal
                  </div>
                </div>
              )}
            </button>

            {isMobile ? (
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close sidebar"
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

          {showFull && (
            <div className="px-1 mb-2.5 flex items-center justify-between">
              <span className="v32-section-badge px-2.5 py-0.5 rounded-full text-[9px] font-black tracking-[0.16em] uppercase">
                Portal
              </span>
              <span className="text-[9px] font-bold tracking-[0.1em] uppercase text-amber-100/50">
                Active Voter
              </span>
            </div>
          )}

          {/* Nav Tray */}
          <nav
            aria-label="Employee Navigation"
            className="v32-nav-tray rounded-2xl p-1.5 space-y-1.5 overflow-y-auto"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const cls = `relative w-full flex items-center rounded-xl transition-all duration-150 cursor-pointer ${
                showFull ? 'px-3 py-2 justify-between gap-2' : 'w-10 h-10 mx-auto justify-center'
              } ${item.active ? 'v32-pill-btn-active' : 'v32-pill-btn'}`;

              const inner = (
                <>
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        item.active ? 'text-amber-400' : 'opacity-80'
                      }`}
                    />
                    {showFull && (
                      <span className="text-[12.5px] font-semibold truncate">{item.name}</span>
                    )}
                  </span>
                  {item.badge && item.badge > 0 ? (
                    showFull ? (
                      <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold leading-none bg-gradient-to-r from-orange-500 to-amber-500 text-white">
                        {item.badge}
                      </span>
                    ) : (
                      <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-orange-500 ring-2 ring-[#2a1a10]" />
                    )
                  ) : showFull && item.active ? (
                    <span className="w-1.5 h-1.5 rounded-full bg-orange-400 shadow-[0_0_8px_rgba(251,146,60,0.9)] shrink-0" />
                  ) : null}
                </>
              );

              if (item.path) {
                return (
                  <NavLink
                    key={item.name}
                    to={item.path}
                    title={!showFull ? item.name : undefined}
                    onClick={() => isMobile && setMobileOpen(false)}
                    className={cls}
                  >
                    {inner}
                  </NavLink>
                );
              }

              return (
                <button
                  key={item.name}
                  type="button"
                  title={!showFull ? item.name : undefined}
                  onClick={item.onClick}
                  className={cls}
                >
                  {inner}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Dock */}
        <div className="pt-3 mt-2.5 space-y-2 shrink-0">
          <SidebarClock compact={!showFull} />

          <button
            type="button"
            onClick={logout}
            aria-label="Log Out"
            title="Log Out"
            className={`v32-logout-btn w-full flex items-center rounded-xl transition-all cursor-pointer active:scale-[0.98] ${
              showFull ? 'px-3 py-2.5 gap-2.5 justify-center' : 'w-10 h-10 mx-auto justify-center p-0'
            }`}
          >
            <LogOut className="w-4 h-4 shrink-0 keep-white" />
            {showFull && (
              <div className="text-left leading-tight">
                <div className="text-[12.5px] font-bold keep-white">Log Out</div>
                <div className="text-[8px] font-semibold tracking-[0.12em] uppercase text-white/75">
                  Exit Voter Portal
                </div>
              </div>
            )}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="v32-shell min-h-screen text-zinc-100 flex relative overflow-x-clip transition-colors duration-300">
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
          expanded ? 'w-[238px]' : 'w-[84px]'
        }`}
      >
        <aside
          aria-label="Employee Navigation Rail"
          className="v32-wood-sidebar h-full rounded-[24px] p-3 overflow-hidden"
        >
          {renderSidebarBody(false)}
        </aside>
      </div>

      {/* Mobile Walnut Wood Drawer */}
      <aside
        className={`md:hidden fixed top-3 bottom-3 left-3 z-50 w-[244px] v32-wood-sidebar rounded-[24px] p-3 transition-transform duration-200 ease-out ${
          mobileOpen ? 'translate-x-0' : '-translate-x-[120%]'
        }`}
      >
        {renderSidebarBody(true)}
      </aside>

      {/* Main Area */}
      <div className="flex-1 min-w-0 flex flex-col relative z-10">
        {/* Top Bar (uncluttered on < 640px; exact desktop layout on sm:+) */}
        <div className="sticky top-0 z-30 w-full px-3 pt-3 pb-2 v32-topbar-mask transition-colors duration-300">
          <header className="v32-topbar rounded-[20px] px-3.5 sm:px-4 lg:px-5 py-2.5 sm:py-0 sm:h-[68px] flex flex-col justify-center">
            <div className="flex items-center justify-between gap-2.5 sm:gap-3 w-full overflow-hidden">
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileOpen(true)}
                  aria-label="Open navigation menu"
                  className="md:hidden p-2 rounded-xl bg-zinc-500/10 border border-zinc-500/20 text-zinc-200 cursor-pointer shrink-0"
                >
                  <Menu className="w-4 h-4" />
                </button>
                <div className="sm:hidden min-w-0">
                  <h2 className="text-[13.5px] font-bold tracking-tight text-white truncate leading-tight">
                    Hi, {firstName}!
                  </h2>
                  <p className="text-[10px] text-zinc-400 truncate leading-tight">
                    {employee?.department || 'Voter Portal'}
                  </p>
                </div>
                <div className="hidden lg:block min-w-0">
                  <h2 className="text-[14px] xl:text-[15px] font-bold tracking-tight text-white truncate leading-tight">
                    Hi, {firstName}! Welcome back.
                  </h2>
                  <p className="hidden xl:block text-[11px] text-zinc-400 truncate mt-0.5">
                    Cast your vote, check active polls, and view your history.
                  </p>
                </div>
              </div>

              {/* Search (inline on sm:+, toggleable on phones) */}
              <form onSubmit={handleSearchSubmit} className="hidden sm:block relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="search"
                  value={searchQuery}
                  onChange={(e) => handleSearchChange(e.target.value)}
                  placeholder="Search polls, options..."
                  aria-label="Search polls"
                  className="v32-input w-full h-10 pl-10 pr-10 rounded-full bg-[#121316] border border-white/[0.08] text-[13px] text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-orange-500/55 focus:ring-2 focus:ring-orange-500/20 transition-all"
                />
                <span className="hidden sm:block pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded-md bg-zinc-500/15 border border-zinc-500/25 text-[10px] font-mono font-bold text-zinc-400">
                  /
                </span>
              </form>

              {/* Right Controls */}
              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setMobileSearchOpen((v) => !v)}
                  aria-label="Toggle search"
                  className={`sm:hidden w-8 h-8 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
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
                  onClick={() => navigate('/employee/notifications')}
                  title="Notifications"
                  aria-label="Notifications"
                  className="relative w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-zinc-500/10 hover:bg-zinc-500/20 border border-white/[0.08] text-zinc-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                >
                  <Bell className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  {unreadCount > 0 && (
                    <span className="absolute top-1 right-1 sm:top-1.5 sm:right-1.5 w-2 h-2 rounded-full bg-orange-500 ring-2 ring-[#1a1b1f]" />
                  )}
                </button>

                <div className="hidden sm:flex items-center gap-2 p-1 xl:pr-3 rounded-full bg-zinc-500/10 border border-white/[0.08] shrink-0">
                  <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#fb923c] to-[#ea580c] flex items-center justify-center text-xs font-black text-white shadow-[0_3px_10px_rgba(234,88,12,0.45)] shrink-0 keep-white">
                    {userInitial}
                  </div>
                  <div className="hidden xl:block text-left leading-tight">
                    <p className="text-xs font-bold text-white whitespace-nowrap max-w-[110px] truncate">
                      {firstName}
                    </p>
                    <p className="text-[10px] text-zinc-400 truncate max-w-[110px]">
                      {employee?.department || 'Voter'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={logout}
                  title="Log Out"
                  aria-label="Log Out"
                  className="v32-logout-btn inline-flex items-center justify-center gap-1.5 w-8 h-8 sm:w-auto sm:h-9 sm:px-3.5 rounded-full text-xs font-bold transition-all cursor-pointer active:scale-95 shrink-0 keep-white"
                >
                  <LogOut className="w-3.5 h-3.5 shrink-0 keep-white" />
                  <span className="hidden lg:inline keep-white">Log Out</span>
                </button>
              </div>
            </div>

            {mobileSearchOpen && (
              <form
                onSubmit={(e) => {
                  handleSearchSubmit(e);
                  setMobileSearchOpen(false);
                }}
                className="sm:hidden pt-2.5"
              >
                <div className="relative">
                  <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    autoFocus
                    value={searchQuery}
                    onChange={(e) => handleSearchChange(e.target.value)}
                    placeholder="Search polls, options..."
                    aria-label="Search polls"
                    className="v32-input w-full h-10 pl-10 pr-4 rounded-full bg-[#121316] border border-white/[0.09] text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-orange-500/55"
                  />
                </div>
              </form>
            )}
          </header>
        </div>

        <main className="flex-1 w-full px-3 pt-2 pb-24 md:pb-10">
          <Suspense fallback={<PollLoadingScreen />}>
            <Outlet context={{ searchQuery, setSearchQuery } satisfies EmployeeOutletContext} />
          </Suspense>
        </main>
      </div>

      {/* Mobile Bottom Dock */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-safe left-3 right-3 z-30 v32-wood-sidebar v32-mobile-dock rounded-2xl px-2 py-1.5 flex items-center justify-around"
      >
        <button
          type="button"
          onClick={() => navigate('/employee')}
          className={`flex flex-col items-center gap-0.5 text-[10px] py-1.5 px-3 rounded-xl cursor-pointer font-semibold transition-all ${
            isHomeRoute ? 'v32-pill-btn-active text-amber-300' : 'text-amber-100/80'
          }`}
        >
          <Home className="w-4 h-4" />
          <span>Home</span>
        </button>
        <button
          type="button"
          onClick={() => navigate('/employee?tab=active')}
          className={`flex flex-col items-center gap-0.5 text-[10px] py-1.5 px-3 rounded-xl cursor-pointer font-semibold transition-all ${
            isActivePollsRoute ? 'v32-pill-btn-active text-amber-300' : 'text-amber-100/80'
          }`}
        >
          <Vote className="w-4 h-4" />
          <span>Polls</span>
        </button>
        <NavLink
          to="/employee/history"
          className={({ isActive }) =>
            `flex flex-col items-center gap-0.5 text-[10px] py-1.5 px-3 rounded-xl font-semibold transition-all ${
              isActive ? 'v32-pill-btn-active text-amber-300' : 'text-amber-100/80'
            }`
          }
        >
          <History className="w-4 h-4" />
          <span>History</span>
        </NavLink>
        <NavLink
          to="/employee/notifications"
          className={({ isActive }) =>
            `relative flex flex-col items-center gap-0.5 text-[10px] py-1.5 px-3 rounded-xl font-semibold transition-all ${
              isActive ? 'v32-pill-btn-active text-amber-300' : 'text-amber-100/80'
            }`
          }
        >
          <Bell className="w-4 h-4" />
          <span>Alerts</span>
          {unreadCount > 0 && (
            <span className="absolute top-0.5 right-1.5 min-w-[15px] h-[15px] px-1 rounded-full bg-orange-500 text-[9px] font-bold text-white flex items-center justify-center">
              {unreadCount}
            </span>
          )}
        </NavLink>
      </nav>
    </div>
  );
};
