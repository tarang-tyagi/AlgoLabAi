import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { DATA_MODE, errorMessage, services } from '../services';
import type { MarketDataStatus } from '../types';
import { useAuth } from './AuthContext';

export type BackendState = 'demo' | 'checking' | 'available' | 'unavailable';

interface ConnectionValue {
  mode: 'demo' | 'api';
  backend: BackendState;
  data: MarketDataStatus | null;
  dataError: string | null;
  recheck: () => void;
}

const Ctx = createContext<ConnectionValue | null>(null);

/** Status is only ever "available" or "connected" after a real check succeeded. */
export function ConnectionProvider({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const [backend, setBackend] = useState<BackendState>(DATA_MODE === 'demo' ? 'demo' : 'checking');
  const [data, setData] = useState<MarketDataStatus | null>(null);
  const [dataError, setDataError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (status !== 'authenticated') return;
    const ctrl = new AbortController();
    if (DATA_MODE === 'api') setBackend('checking');
    services.health.check({ signal: ctrl.signal })
      .then(() => { if (DATA_MODE === 'api') setBackend('available'); })
      .catch(() => { if (!ctrl.signal.aborted && DATA_MODE === 'api') setBackend('unavailable'); });
    services.marketData.status({ signal: ctrl.signal })
      .then((s) => { setData(s); setDataError(null); })
      .catch((e: unknown) => { if (!ctrl.signal.aborted) { setData(null); setDataError(errorMessage(e)); } });
    return () => ctrl.abort();
  }, [status, tick]);

  const recheck = useCallback(() => setTick((t) => t + 1), []);
  const value = useMemo(() => ({ mode: DATA_MODE, backend, data, dataError, recheck }), [backend, data, dataError, recheck]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useConnection(): ConnectionValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useConnection must be used inside ConnectionProvider');
  return v;
}

export function backendLabel(c: ConnectionValue): string {
  if (c.mode === 'demo') return 'Demo mode';
  if (c.backend === 'checking') return 'Checking backend';
  return c.backend === 'available' ? 'Backend reachable' : 'Backend unavailable';
}

export function dataLabel(c: ConnectionValue): string {
  if (c.mode === 'demo') return 'Demo sample data';
  if (c.dataError) return 'Market data unavailable';
  if (!c.data) return 'Checking market data';
  return c.data.connected ? `Market data: ${c.data.provider ?? 'connected'}` : 'No market data provider';
}
