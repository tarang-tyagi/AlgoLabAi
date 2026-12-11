import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';

type Tone = 'success' | 'error' | 'info';
interface Toast { id: number; tone: Tone; message: string }
interface ToastApi { notify: (message: string, tone?: Tone) => void }

const Ctx = createContext<ToastApi | null>(null);
let counter = 0;

const ICONS = { success: CheckCircle2, error: AlertTriangle, info: Info } as const;
const TONE_CLASS: Record<Tone, string> = { success: 'text-pos', error: 'text-neg', info: 'text-brand' };

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const dismiss = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const notify = useCallback((message: string, tone: Tone = 'info') => {
    counter += 1;
    const id = counter;
    setToasts((t) => [...t, { id, tone, message }]);
    window.setTimeout(() => dismiss(id), tone === 'error' ? 9000 : 5000);
  }, [dismiss]);
  const api = useMemo(() => ({ notify }), [notify]);

  return (
    <Ctx.Provider value={api}>
      {children}
      <div className="fixed right-4 top-16 z-[60] flex w-[min(360px,calc(100vw-2rem))] flex-col gap-2" role="region" aria-label="Notifications" aria-live="polite">
        {toasts.map((t) => {
          const Icon = ICONS[t.tone];
          return (
            <div key={t.id} className="flex items-start gap-3 rounded-md border border-line bg-surface p-3 text-sm shadow-md" role={t.tone === 'error' ? 'alert' : 'status'}>
              <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${TONE_CLASS[t.tone]}`} aria-hidden />
              <p className="flex-1 text-ink">{t.message}</p>
              <button type="button" onClick={() => dismiss(t.id)} aria-label="Dismiss notification" className="rounded p-0.5 text-ink-2 hover:text-ink">
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>
          );
        })}
      </div>
    </Ctx.Provider>
  );
}

export function useToast(): ToastApi {
  const v = useContext(Ctx);
  if (!v) throw new Error('useToast must be used inside ToastProvider');
  return v;
}
