import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  Boxes,
  Building2,
  ChevronDown,
  CloudOff,
  CreditCard,
  Download,
  FileText,
  Landmark,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Moon,
  Package,
  Plug,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Sun,
  Trash2,
  Truck,
  UserCog,
  Users,
  UtensilsCrossed,
  Wifi,
  X,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import { useThemeStore } from '@/design-system/theme';
import { useAuthStore } from '@/stores/authStore';
import { useOfflineStore } from '@/stores/offlineStore';
import { formatINR } from '@/lib/format';
import { Badge, BillProLogo, Button, Drawer, IconButton, toast } from '@/components/ui';

interface NavItem {
  to: string;
  label: string;
  shortLabel: string;
  icon: typeof LayoutDashboard;
  group: 'Core' | 'Operations' | 'Management';
}

const navItems: NavItem[] = [
  { to: '/', label: 'Overview', shortLabel: 'Home', icon: LayoutDashboard, group: 'Core' },
  { to: '/pos', label: 'POS', shortLabel: 'POS', icon: ShoppingBag, group: 'Core' },
  { to: '/invoices', label: 'Sales', shortLabel: 'Sales', icon: FileText, group: 'Core' },
  { to: '/purchases', label: 'Purchases', shortLabel: 'Purchases', icon: ShoppingCart, group: 'Operations' },
  { to: '/products', label: 'Products', shortLabel: 'Products', icon: Package, group: 'Operations' },
  { to: '/inventory', label: 'Inventory', shortLabel: 'Stock', icon: Boxes, group: 'Operations' },
  { to: '/customers', label: 'Customers', shortLabel: 'Customers', icon: Users, group: 'Operations' },
  { to: '/suppliers', label: 'Suppliers', shortLabel: 'Suppliers', icon: Truck, group: 'Operations' },
  { to: '/industry', label: 'Industry Hub', shortLabel: 'Industry', icon: UtensilsCrossed, group: 'Operations' },
  { to: '/finance', label: 'Finance', shortLabel: 'Finance', icon: Landmark, group: 'Management' },
  { to: '/reports', label: 'Reports', shortLabel: 'Reports', icon: BarChart3, group: 'Management' },
  { to: '/employees', label: 'Employees', shortLabel: 'Team', icon: UserCog, group: 'Management' },
  { to: '/integrations', label: 'Integrations', shortLabel: 'Apps', icon: Plug, group: 'Management' },
  { to: '/billing', label: 'Subscription', shortLabel: 'Plan', icon: CreditCard, group: 'Management' },
  { to: '/settings', label: 'Settings', shortLabel: 'Settings', icon: Settings, group: 'Management' },
  { to: '/admin', label: 'Super Admin', shortLabel: 'Admin', icon: ShieldCheck, group: 'Management' },
];

const mobileBottomItems = navItems.slice(0, 5);

export function AppShell({ children }: { children: ReactNode }) {
  const { mode, toggleMode } = useThemeStore();
  const {
    user,
    memberships,
    activeBusinessId,
    branches,
    activeBranchId,
    setActiveBranchId,
    switchBusiness,
    logout,
  } = useAuthStore();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [businessMenuOpen, setBusinessMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [syncDrawerOpen, setSyncDrawerOpen] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<{ prompt: () => Promise<void> } | null>(null);

  const { isOnline, drafts, isSyncing, setOnline, loadDrafts, syncDrafts, removeDraft } =
    useOfflineStore();

  useEffect(() => {
    if (activeBusinessId) void loadDrafts(activeBusinessId);
  }, [activeBusinessId, loadDrafts]);

  useEffect(() => {
    const onOnline = () => {
      setOnline(true);
      if (activeBusinessId) {
        void syncDrafts(activeBusinessId).then(({ syncedCount, conflictCount }) => {
          if (syncedCount > 0) toast(`Synced ${syncedCount} offline bill(s)`, { variant: 'success' });
          if (conflictCount > 0) {
            toast(`${conflictCount} offline draft(s) have stock conflicts`, { variant: 'warning' });
          }
        });
      }
    };
    const onOffline = () => setOnline(false);
    const onInstallPrompt = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as unknown as { prompt: () => Promise<void> });
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('beforeinstallprompt', onInstallPrompt);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('beforeinstallprompt', onInstallPrompt);
    };
  }, [activeBusinessId, setOnline, syncDrafts]);

  const location = useLocation();
  const navigate = useNavigate();

  const activeBusiness =
    memberships.find((m) => m.businessId === activeBusinessId) ?? memberships[0];

  const initials = (user?.name ?? 'BP')
    .split(' ')
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();

  const isPos = location.pathname === '/pos';

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return navItems.slice(0, 5);
    return navItems.filter((item) => item.label.toLowerCase().includes(q));
  }, [searchQuery]);

  const handleBusinessSwitch = async (id: string) => {
    setBusinessMenuOpen(false);
    if (id === activeBusinessId) return;
    try {
      await switchBusiness(id);
      toast('Switched business workspace', { variant: 'success' });
    } catch {
      toast('Unable to switch business', { variant: 'error' });
    }
  };

  const renderNavGroups = (onNavigate?: () => void) => (
    <div className="space-y-5">
      {(['Core', 'Operations', 'Management'] as const).map((group) => (
        <div key={group}>
          <p className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-wider text-bp-text-muted">
            {group}
          </p>
          <div className="space-y-0.5">
            {navItems
              .filter((item) => item.group === group && (item.to !== '/admin' || user?.isSuperAdmin))
              .map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    onClick={onNavigate}
                    className={({ isActive }) =>
                      cn(
                        'flex items-center gap-3 rounded-[12px] px-3 py-2 text-[13px] font-semibold transition-all',
                        isActive
                          ? 'bg-gradient-to-r from-[#3B82F6] to-[#2563EB] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_6px_16px_-4px_rgba(37,99,235,0.42)]'
                          : 'text-bp-text-secondary hover:bg-bp-surface-subtle/80 hover:text-bp-text',
                      )
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <div className="min-h-dvh bg-bp-bg bp-ambient-canvas text-bp-text flex flex-col md:flex-row overflow-x-clip">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 border-r border-bp-border bp-glass z-30">
        <div className="flex h-16 items-center justify-between px-5 border-b border-bp-border shrink-0">
          <BillProLogo />
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Primary Navigation">
          {renderNavGroups()}
        </nav>

        <div className="border-t border-bp-border p-3.5 shrink-0">
          <div className="flex items-center justify-between gap-2 rounded-[14px] bg-bp-surface-subtle/70 p-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-bp-primary text-xs font-bold text-white">
                {initials}
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-bp-text">{user?.name ?? 'Owner'}</p>
                <p className="truncate text-[11px] text-bp-text-secondary">
                  {activeBusiness?.roleName ?? 'Member'}
                </p>
              </div>
            </div>
            <IconButton
              variant="ghost"
              size="sm"
              aria-label="Sign out"
              onClick={() => void logout()}
            >
              <LogOut className="h-4 w-4" />
            </IconButton>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 md:pl-64 flex flex-col min-w-0">
        {/* Top Navbar */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-2 sm:gap-3 border-b border-bp-border bp-glass px-3 sm:px-6">
          <div className="flex items-center gap-2.5 flex-1 min-w-0">
            <IconButton
              variant="ghost"
              size="sm"
              className="md:hidden"
              aria-label="Open navigation menu"
              onClick={() => setMobileMenuOpen(true)}
            >
              <Menu className="h-5 w-5" />
            </IconButton>
            <div className="md:hidden">
              <BillProLogo compact />
            </div>

            {/* Global Search */}
            <div className="relative hidden sm:block w-full max-w-xs lg:max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-bp-text-muted" />
              <input
                type="search"
                value={searchQuery}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setTimeout(() => setSearchFocused(false), 160)}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Jump to module (POS, Sales, Stock...)"
                aria-label="Search modules"
                className="h-9 w-full rounded-full border border-bp-border bg-bp-surface-subtle/70 pl-9 pr-3 text-xs text-bp-text placeholder:text-bp-text-muted focus:border-bp-primary focus:bg-bp-surface focus:outline-none"
              />
              {searchFocused && (
                <div className="absolute left-0 right-0 mt-1.5 rounded-[16px] border border-bp-border bg-bp-surface p-1.5 shadow-[var(--bp-shadow-lg)] z-40">
                  {searchMatches.length === 0 ? (
                    <p className="px-3 py-2 text-xs text-bp-text-secondary">No matching modules</p>
                  ) : (
                    searchMatches.map((m) => {
                      const Icon = m.icon;
                      return (
                        <button
                          key={m.to}
                          type="button"
                          onMouseDown={() => {
                            navigate(m.to);
                            setSearchQuery('');
                          }}
                          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-bp-text hover:bg-bp-surface-subtle cursor-pointer"
                        >
                          <Icon className="h-3.5 w-3.5 text-bp-primary" />
                          <span>{m.label}</span>
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right Navbar Controls: Sync Status, Install PWA, Business Switcher, Branch Selector, Theme, Notifications, Profile */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Offline / Sync Status Pill */}
            <button
              type="button"
              onClick={() => setSyncDrawerOpen(true)}
              aria-label={`Sync status: ${isOnline ? 'Online' : 'Offline'}`}
              className={cn(
                'inline-flex h-9 items-center gap-1.5 rounded-full border px-2 sm:px-2.5 text-xs font-semibold cursor-pointer',
                !isOnline
                  ? 'border-bp-warning bg-bp-warning-soft text-bp-warning'
                  : drafts.length > 0
                    ? 'border-bp-primary bg-bp-primary-light text-bp-primary'
                    : 'border-bp-border bg-bp-surface text-bp-text-secondary',
              )}
            >
              {isOnline ? <Wifi className="h-3.5 w-3.5" /> : <CloudOff className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{isOnline ? 'Online' : 'Offline'}</span>
              {drafts.length > 0 && <Badge variant="primary">{drafts.length}</Badge>}
            </button>

            {installPrompt && (
              <IconButton
                variant="soft"
                size="sm"
                aria-label="Install BillPro App"
                onClick={() => void installPrompt.prompt()}
              >
                <Download className="h-4 w-4" />
              </IconButton>
            )}

            {/* Business Switcher */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setBusinessMenuOpen((v) => !v);
                  setProfileMenuOpen(false);
                  setNotificationsOpen(false);
                }}
                className="inline-flex h-9 items-center gap-1.5 sm:gap-2 rounded-full border border-bp-border bg-bp-surface px-2.5 sm:px-3 text-xs font-semibold text-bp-text hover:border-bp-border-strong cursor-pointer"
              >
                <Building2 className="h-3.5 w-3.5 text-bp-primary shrink-0" />
                <span className="max-w-[72px] sm:max-w-[150px] truncate">
                  {activeBusiness?.businessName ?? 'Business'}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-bp-text-secondary shrink-0" />
              </button>

              {businessMenuOpen && (
                <div className="absolute right-0 mt-2 w-64 max-w-[calc(100vw-1.5rem)] rounded-[18px] border border-bp-border bg-bp-surface p-2 shadow-[var(--bp-shadow-lg)] z-40">
                  <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-bp-text-muted">
                    Switch Business
                  </p>
                  <div className="space-y-0.5 max-h-56 overflow-y-auto">
                    {memberships.map((m) => (
                      <button
                        key={m.membershipId}
                        type="button"
                        onClick={() => void handleBusinessSwitch(m.businessId)}
                        className={cn(
                          'flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs font-semibold cursor-pointer',
                          m.businessId === activeBusinessId
                            ? 'bg-bp-primary-light text-bp-primary-dark dark:text-bp-primary'
                            : 'text-bp-text hover:bg-bp-surface-subtle',
                        )}
                      >
                        <span className="truncate">{m.businessName}</span>
                        <span className="text-[10px] text-bp-text-secondary ml-2">{m.roleName}</span>
                      </button>
                    ))}
                  </div>
                  <div className="mt-1.5 border-t border-bp-border pt-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setBusinessMenuOpen(false);
                        navigate('/select-business');
                      }}
                      className="w-full rounded-xl px-2.5 py-1.5 text-left text-xs font-semibold text-bp-primary hover:bg-bp-primary-muted cursor-pointer"
                    >
                      + Manage / Create Business
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Branch Selector */}
            <div className="hidden lg:flex items-center gap-1.5 rounded-full border border-bp-border bg-bp-surface px-3 h-9">
              <MapPin className="h-3.5 w-3.5 text-bp-primary shrink-0" />
              <select
                aria-label="Select branch"
                value={activeBranchId}
                onChange={(e) => setActiveBranchId(e.target.value)}
                className="bg-transparent text-xs font-semibold text-bp-text focus:outline-none cursor-pointer pr-1"
              >
                <option value="all" className="bg-bp-surface text-bp-text">
                  All Branches
                </option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id} className="bg-bp-surface text-bp-text">
                    {b.name} ({b.code})
                  </option>
                ))}
              </select>
            </div>

            <IconButton
              variant="default"
              size="sm"
              className="hidden sm:inline-flex"
              aria-label={mode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              onClick={toggleMode}
            >
              {mode === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </IconButton>

            {/* Notifications */}
            <div className="relative hidden sm:block">
              <IconButton
                variant="default"
                size="sm"
                aria-label="Notifications"
                onClick={() => {
                  setNotificationsOpen((v) => !v);
                  setBusinessMenuOpen(false);
                  setProfileMenuOpen(false);
                }}
              >
                <Bell className="h-4 w-4" />
              </IconButton>
              {notificationsOpen && (
                <div className="absolute right-0 mt-2 w-72 max-w-[calc(100vw-1.5rem)] rounded-[18px] border border-bp-border bg-bp-surface p-3 shadow-[var(--bp-shadow-lg)] z-40">
                  <p className="text-xs font-bold text-bp-text mb-2">Notifications</p>
                  <p className="rounded-xl bg-bp-surface-subtle p-3 text-xs text-bp-text-secondary">
                    Real-time alerts for low stock and payment reminders appear on your Overview dashboard.
                  </p>
                </div>
              )}
            </div>

            {/* User Profile Menu */}
            <div className="relative">
              <button
                type="button"
                aria-label="User profile menu"
                onClick={() => {
                  setProfileMenuOpen((v) => !v);
                  setBusinessMenuOpen(false);
                  setNotificationsOpen(false);
                }}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-bp-primary text-xs font-bold text-white shadow-xs cursor-pointer"
              >
                {initials}
              </button>
              {profileMenuOpen && (
                <div className="absolute right-0 mt-2 w-56 max-w-[calc(100vw-1.5rem)] rounded-[18px] border border-bp-border bg-bp-surface p-2 shadow-[var(--bp-shadow-lg)] z-40">
                  <div className="px-2.5 py-2 border-b border-bp-border">
                    <p className="truncate text-xs font-bold text-bp-text">{user?.name}</p>
                    <p className="truncate text-[11px] text-bp-text-secondary">{user?.email}</p>
                  </div>
                  <div className="pt-1.5 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        navigate('/select-business');
                      }}
                      className="w-full rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-bp-text hover:bg-bp-surface-subtle cursor-pointer"
                    >
                      Switch Business
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        void logout();
                      }}
                      className="w-full rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-bp-danger hover:bg-bp-danger-soft/50 cursor-pointer"
                    >
                      Sign Out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Viewport */}
        <main
          className={cn(
            'flex-1 min-w-0 pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:pb-8',
            isPos ? 'p-3 sm:p-4 lg:p-5' : 'p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto',
          )}
        >
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile Navigation"
        className="fixed bottom-0 inset-x-0 z-30 flex md:hidden items-center justify-around border-t border-bp-border bp-glass px-1 sm:px-2 pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))]"
      >
        {mobileBottomItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                cn(
                  'flex flex-col items-center gap-0.5 rounded-xl px-2 py-1.5 text-[11px] font-semibold transition-colors min-w-0',
                  isActive ? 'text-bp-primary' : 'text-bp-text-secondary',
                )
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{item.shortLabel}</span>
            </NavLink>
          );
        })}
      </nav>

      {/* Mobile Slide-Over Menu */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-[#0E0D16]/55 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 flex h-full w-[82vw] max-w-72 flex-col bg-bp-surface border-r border-bp-border p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-bp-border">
              <BillProLogo />
              <IconButton
                variant="ghost"
                size="sm"
                aria-label="Close navigation menu"
                onClick={() => setMobileMenuOpen(false)}
              >
                <X className="h-4 w-4" />
              </IconButton>
            </div>

            {branches.length > 0 && (
              <div className="mt-3 rounded-xl border border-bp-border bg-bp-surface-subtle/70 px-3 py-2">
                <label className="text-[10px] font-bold uppercase tracking-wider text-bp-text-muted">
                  Active Branch
                </label>
                <select
                  value={activeBranchId}
                  onChange={(e) => setActiveBranchId(e.target.value)}
                  className="mt-1 w-full bg-transparent text-xs font-semibold text-bp-text focus:outline-none"
                >
                  <option value="all">All Branches</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.code})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <nav className="mt-4 flex-1">{renderNavGroups(() => setMobileMenuOpen(false))}</nav>

            <div className="mt-4 pt-3 border-t border-bp-border flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={toggleMode}
                className="inline-flex items-center gap-2 rounded-xl border border-bp-border bg-bp-surface-subtle/70 px-3 py-2 text-xs font-semibold text-bp-text cursor-pointer"
              >
                {mode === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                <span>{mode === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  void logout();
                }}
                className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-bp-danger hover:bg-bp-danger-soft/50 cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Offline Drafts & Sync Drawer */}
      <Drawer
        open={syncDrawerOpen}
        onClose={() => setSyncDrawerOpen(false)}
        title="Offline Drafts & Sync"
        description="Offline drafts are stored in IndexedDB and are never finalized until synced and validated by the server."
        footer={
          activeBusinessId && drafts.length > 0 ? (
            <Button
              loading={isSyncing}
              disabled={!isOnline}
              leftIcon={<RefreshCw className="h-4 w-4" />}
              onClick={() =>
                void syncDrafts(activeBusinessId).then(({ syncedCount, conflictCount }) => {
                  toast(`Synced ${syncedCount}, Conflicts ${conflictCount}`, {
                    variant: conflictCount > 0 ? 'warning' : 'success',
                  });
                })
              }
            >
              Sync Now
            </Button>
          ) : undefined
        }
      >
        {drafts.length === 0 ? (
          <p className="py-8 text-center text-xs text-bp-text-secondary">
            All bills are synchronized. Status: {isOnline ? 'Online' : 'Offline'}.
          </p>
        ) : (
          <div className="space-y-3">
            {drafts.map((d) => (
              <div
                key={d.localDraftId}
                className="rounded-2xl border border-bp-border bg-bp-surface-subtle/50 p-3.5 space-y-2 text-xs"
              >
                <div className="flex items-center justify-between">
                  <Badge variant={d.syncState === 'conflict' ? 'danger' : 'warning'}>
                    {d.syncState === 'conflict' ? 'Sync Conflict' : 'Offline Draft (Not Finalized)'}
                  </Badge>
                  <button
                    type="button"
                    aria-label="Discard draft"
                    onClick={() =>
                      activeBusinessId && void removeDraft(d.localDraftId, activeBusinessId)
                    }
                    className="text-bp-danger cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <p className="font-bold text-bp-text">{formatINR(d.totalPaise)}</p>
                {d.errorMessage && <p className="text-bp-danger">{d.errorMessage}</p>}
              </div>
            ))}
          </div>
        )}
      </Drawer>
    </div>
  );
}
