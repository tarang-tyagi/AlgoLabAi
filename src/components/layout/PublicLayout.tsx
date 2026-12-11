import { useEffect, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { buttonClass } from '../ui/Button';
import { Wordmark } from '../ui/Logo';
import { ThemeToggle } from '../ui/ThemeToggle';

const LINKS: { label: string; to: string }[] = [
  { label: 'Product', to: '/#product' },
  { label: 'How It Works', to: '/#how-it-works' },
  { label: 'Features', to: '/#features' },
  { label: 'Documentation', to: '/docs' },
];

export function PublicLayout() {
  const [open, setOpen] = useState(false);
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
    else window.scrollTo(0, 0);
  }, [pathname, hash]);
  const year = new Date().getFullYear();
  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-[70] focus:rounded focus:bg-surface focus:px-3 focus:py-2">Skip to main content</a>
      <header className="sticky top-0 z-30 border-b border-line bg-surface/95">
        <div className="mx-auto flex h-14 max-w-[1200px] items-center justify-between px-4 sm:px-6">
          <Link to="/" aria-label="AlgoLab AI home"><Wordmark /></Link>
          <nav aria-label="Main" className="hidden items-center gap-4 text-sm md:flex">
            {LINKS.map((l) => <Link key={l.label} to={l.to} className="text-ink-2 hover:text-ink">{l.label}</Link>)}
            <ThemeToggle />
            <Link to="/login" className={buttonClass('primary', 'sm')}>Sign In with Google</Link>
          </nav>
          <div className="flex items-center gap-2 md:hidden">
            <ThemeToggle />
            <button type="button" className="rounded p-2 hover:bg-canvas" aria-expanded={open} aria-controls="mobile-nav" aria-label={open ? 'Close menu' : 'Open menu'} onClick={() => setOpen((o) => !o)}>
              {open ? <X className="h-5 w-5" aria-hidden /> : <Menu className="h-5 w-5" aria-hidden />}
            </button>
          </div>
        </div>
        {open && (
          <nav id="mobile-nav" aria-label="Mobile" className="border-t border-line px-4 py-3 md:hidden" onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}>
            <ul className="space-y-1 text-sm">
              {[...LINKS, { label: 'Sign In with Google', to: '/login' }].map((l) => (
                <li key={l.label}><Link to={l.to} onClick={() => setOpen(false)} className="block rounded px-2 py-2 hover:bg-canvas">{l.label}</Link></li>
              ))}
            </ul>
          </nav>
        )}
      </header>
      <main id="main" className="flex-1"><Outlet /></main>
      <footer className="border-t border-line bg-surface">
        <div className="mx-auto grid max-w-[1200px] gap-6 px-4 py-8 text-sm sm:grid-cols-3 sm:px-6">
          <div>
            <Wordmark />
            <p className="mt-2 max-w-xs text-ink-2">AI-assisted strategy research and historical backtesting. Simulations are not predictions.</p>
          </div>
          <nav aria-label="Product" className="space-y-1">
            <p className="font-medium">Product</p>
            {LINKS.map((l) => <p key={l.label}><Link to={l.to} className="text-ink-2 hover:text-ink">{l.label}</Link></p>)}
          </nav>
          <nav aria-label="Legal" className="space-y-1">
            <p className="font-medium">Legal</p>
            <p><Link to="/privacy" className="text-ink-2 hover:text-ink">Privacy Policy</Link></p>
            <p><Link to="/terms" className="text-ink-2 hover:text-ink">Terms and Conditions</Link></p>
          </nav>
        </div>
        <p className="border-t border-line px-4 py-4 text-center text-xs text-ink-2">Copyright {year} AlgoLab AI. All rights reserved.</p>
      </footer>
    </div>
  );
}
