import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Preferences } from '../types';
import { DEFAULT_PREFERENCES } from '../utils/constants';
import { setNumberLocale } from '../utils/format';

const KEY = 'algolab.prefs.v1';

function load(): Preferences {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Preferences>;
      return {
        ...DEFAULT_PREFERENCES,
        ...parsed,
        theme: parsed.theme === 'dark' ? 'dark' : 'light',
      };
    }
  } catch {
    /* ignore unreadable storage */
  }
  return DEFAULT_PREFERENCES;
}

interface Value {
  prefs: Preferences;
  /** Returns false when the browser refused to store the value. */
  update: (patch: Partial<Preferences>) => boolean;
}

const Ctx = createContext<Value | null>(null);

/** Preferences are stored in this browser only (localStorage). They do not follow the user across devices. */
export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState<Preferences>(load);
  setNumberLocale(prefs.locale);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', prefs.theme === 'dark');
  }, [prefs.theme]);

  const update = useCallback((patch: Partial<Preferences>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    document.documentElement.classList.toggle('dark', next.theme === 'dark');
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
      return true;
    } catch {
      return false;
    }
  }, [prefs]);

  const value = useMemo(() => ({ prefs, update }), [prefs, update]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function usePreferences(): Value {
  const v = useContext(Ctx);
  if (!v) throw new Error('usePreferences must be used inside PreferencesProvider');
  return v;
}
