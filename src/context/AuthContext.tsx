import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { startDemoSession } from '../fixtures/demoServices';
import { DATA_MODE, errorMessage, services } from '../services';
import { AUTH_EXPIRED_EVENT } from '../services/apiClient';
import type { SessionUser } from '../types';

type Status = 'loading' | 'authenticated' | 'anonymous';

interface AuthValue {
  status: Status;
  user: SessionUser | null;
  /** Set when the session check itself failed, for example because the backend is unreachable. */
  error: string | null;
  logout: () => Promise<void>;
  continueInDemo: () => Promise<void>;
}

const Ctx = createContext<AuthValue | null>(null);

/**
 * Route protection in the browser is a convenience only. Real access control must be enforced by the
 * backend on every API call. Sessions are expected to be httpOnly cookies set by the server.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [user, setUser] = useState<SessionUser | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const me = await services.auth.me();
      setUser(me);
      setStatus(me ? 'authenticated' : 'anonymous');
      setError(null);
    } catch (e) {
      setUser(null);
      setStatus('anonymous');
      setError(errorMessage(e));
    }
  }, []);

  useEffect(() => {
    void refresh();
    const onExpired = () => {
      setUser(null);
      setStatus('anonymous');
    };
    window.addEventListener(AUTH_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, onExpired);
  }, [refresh]);

  const value = useMemo<AuthValue>(() => ({
    status,
    user,
    error,
    async logout() {
      await services.auth.logout();
      setUser(null);
      setStatus('anonymous');
    },
    async continueInDemo() {
      if (DATA_MODE !== 'demo') return;
      startDemoSession();
      await refresh();
    },
  }), [status, user, error, refresh]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth must be used inside AuthProvider');
  return v;
}
