import { Suspense, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { CircleHelp, Database, FlaskConical, History, LayoutDashboard, Library, LogOut, Menu, Settings, SlidersHorizontal, User, X } from 'lucide-react';
import { AssistantProvider, useAssistant } from '../../context/AssistantContext';
import { useAuth } from '../../context/AuthContext';
import { backendLabel, dataLabel, useConnection } from '../../context/ConnectionContext';
import { usePreferences } from '../../context/PreferencesContext';
import { useToast } from '../../context/ToastContext';
import { AssistantDock } from '../assistant/AssistantDock';
import { Wordmark } from '../ui/Logo';
import { Skeleton } from '../ui/States';
import { ThemeToggle } from '../ui/ThemeToggle';

const NAV = [
  { to: '/app/dashboard', label: 'Dashboard', icon: LayoutDashboard, match: '/app/dashboard' },
  { to: '/app/strategy-builder', label: 'Strategy Builder', icon: SlidersHorizontal, match: '/app/strategy-builder' },
  { to: '/app/strategies', label: 'My Strategies', icon: Library, match: '/app/strategies' },
  { to: '/app/backtest/new', label: 'Backtest', icon: FlaskConical, match: '/app/backtest' },
  { to: '/app/history', label: 'History', icon: History, match: '/app/history' },
  { to: '/app/data', label: 'Market Data', icon: Database, match: '/app/data' },
  { to: '/app/settings', label: 'Settings', icon: Settings, match: '/app/settings' },
];

function titleFor(path: string): string {
  if (path.startsWith('/app/backtest/new')) return 'New Backtest';
  if (path.startsWith('/app/backtest/')) return 'Backtest Results';
  return NAV.find((n) => path.startsWith(n.match))?.label ?? 'AlgoLab AI';
}

function StatusDot({ tone }: { tone: 'ok' | 'bad' | 'neutral' }) {
  const cls = tone === 'ok' ? 'bg-pos' : tone === 'bad' ? 'bg-neg' : 'bg-ink-muted';
  return <span aria-hidden className={`inline-block h-2 w-2 rounded-full ${cls}`} />;
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { pathname } = useLocation();
  const conn = useConnection();
  const tone = conn.mode === 'demo' ? 'neutral' : conn.backend === 'available' ? 'ok' : conn.backend === 'unavailable' ? 'bad' : 'neutral';
  return (
    <div className="flex h-full flex-col">
      <div className="px-4 py-4"><Link to="/" onClick={onNavigate}><Wordmark /></Link></div>
      <nav aria-label="Primary" className="flex-1 space-y-0.5 px-2">
        {NAV.map(({ to, label, icon: Icon, match }) => {
          const active = pathname.startsWith(match);
          return (
            <NavLink key={to} to={to} onClick={onNavigate} aria-current={active ? 'page' : undefined}
              className={`flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium ${active ? 'bg-surface text-brand shadow-sm ring-1 ring-line' : 'text-ink-2 hover:bg-line/50 hover:text-ink'}`}>
              <Icon className="h-4 w-4" aria-hidden />
              {label}
            </NavLink>
          );
        })}
      </nav>
      <div className="border-t border-line px-4 py-3 text-xs text-ink-2">
        <p className="font-medium text-ink">Environment: {conn.mode === 'demo' ? 'Demo' : 'API'}</p>
        <p className="mt-1 flex items-center gap-2"><StatusDot tone={tone} />{backendLabel(conn)}</p>
      </div>
    </div>
  );
}

function UserMenu() {
  const { user, logout } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  const signOut = async () => {
    try {
      await logout();
      navigate('/login');
    } catch {
      notify('Sign out failed. Try again.', 'error');
    }
  };

  return (
    <div ref={ref} className="relative" onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu" aria-label="User menu"
        className="flex h-9 items-center gap-2 rounded-md border border-line px-2 text-sm hover:bg-canvas">
        <User className="h-4 w-4" aria-hidden />
        <span className="hidden max-w-[140px] truncate sm:inline">{user?.name ?? user?.email ?? 'Account'}</span>
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-30 mt-1 w-56 rounded-md border border-line bg-surface p-1 shadow-md">
          <p className="truncate px-3 py-2 text-xs text-ink-2">{user?.email}</p>
          <Link role="menuitem" to="/app/settings" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded px-3 py-2 text-sm hover:bg-canvas"><Settings className="h-4 w-4" aria-hidden />Settings</Link>
          <button role="menuitem" type="button" onClick={signOut} className="flex w-full items-center gap-2 rounded px-3 py-2 text-left text-sm hover:bg-canvas"><LogOut className="h-4 w-4" aria-hidden />Sign out</button>
        </div>
      )}
    </div>
  );
}

function Shell() {
  const { pathname } = useLocation();
  const conn = useConnection();
  const { prefs } = usePreferences();
  const { open: assistantOpen } = useAssistant();
  const [drawer, setDrawer] = useState(false);

  useEffect(() => { setDrawer(false); }, [pathname]);
  useEffect(() => { document.title = `${titleFor(pathname)} | AlgoLab AI`; }, [pathname]);

  const dataTone = conn.mode === 'demo' ? 'neutral' : conn.data?.connected ? 'ok' : conn.dataError ? 'bad' : 'neutral';

  return (
    <div className="min-h-screen">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-[70] focus:rounded focus:bg-surface focus:px-3 focus:py-2">Skip to main content</a>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 border-r border-line bg-sidebar lg:block"><SidebarContent /></aside>

      {drawer && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu" onKeyDown={(e) => { if (e.key === 'Escape') setDrawer(false); }}>
          <button type="button" className="absolute inset-0 bg-black/40" aria-label="Close navigation menu" onClick={() => setDrawer(false)} />
          <div className="relative h-full w-64 bg-sidebar">
            <button type="button" autoFocus onClick={() => setDrawer(false)} aria-label="Close navigation menu" className="absolute right-2 top-3 rounded p-1.5 text-ink-2 hover:bg-line/50"><X className="h-4 w-4" aria-hidden /></button>
            <SidebarContent onNavigate={() => setDrawer(false)} />
          </div>
        </div>
      )}

      <div className={`lg:pl-60 ${assistantOpen ? 'xl:pr-[420px]' : ''}`}>
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-line bg-surface px-4">
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setDrawer(true)} aria-label="Open navigation menu" aria-expanded={drawer} className="rounded p-1.5 hover:bg-canvas lg:hidden"><Menu className="h-5 w-5" aria-hidden /></button>
            <p className="text-sm font-medium">{titleFor(pathname)}</p>
          </div>
          <div className="flex items-center gap-2">
            <p className="hidden items-center gap-2 text-xs text-ink-2 md:flex"><StatusDot tone={dataTone} />{dataLabel(conn)}</p>
            <ThemeToggle />
            <Link to="/docs" aria-label="Help and documentation" className="rounded-md border border-line p-2 hover:bg-canvas"><CircleHelp className="h-4 w-4" aria-hidden /></Link>
            <UserMenu />
          </div>
        </header>
        {conn.mode === 'demo' && (
          <p className="border-b border-warn/40 bg-warn/10 px-4 py-2 text-xs text-ink">
            Demo mode. Instruments, prices, and backtest results shown here are synthetic and illustrative. They are stored in this browser only and are not real market data or investment results.
          </p>
        )}
        <main id="main" key={prefs.locale} className="mx-auto max-w-[1280px] px-4 py-6 sm:px-6">
          <Suspense fallback={<div role="status" aria-label="Loading page" className="space-y-3"><Skeleton className="h-8 w-64" /><Skeleton className="h-64 w-full" /></div>}>
            <Outlet />
          </Suspense>
        </main>
      </div>
      <AssistantDock />
    </div>
  );
}

export function AppShell() {
  return (
    <AssistantProvider>
      <Shell />
    </AssistantProvider>
  );
}
