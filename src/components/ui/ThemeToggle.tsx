import { Moon, Sun } from 'lucide-react';
import { usePreferences } from '../../context/PreferencesContext';

export function ThemeToggle({ className = '' }: { className?: string }) {
  const { prefs, update } = usePreferences();
  const dark = prefs.theme === 'dark';

  return (
    <button
      type="button"
      onClick={() => update({ theme: dark ? 'light' : 'dark' })}
      aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      aria-pressed={dark}
      title={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      className={`rounded-md border border-line bg-surface p-2 text-ink hover:bg-canvas ${className}`}
    >
      {dark ? <Sun className="h-4 w-4" aria-hidden /> : <Moon className="h-4 w-4" aria-hidden />}
    </button>
  );
}
