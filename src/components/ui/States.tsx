import type { ReactNode } from 'react';
import { AlertTriangle, Inbox, Info } from 'lucide-react';
import { Button } from './Button';

export function Skeleton({ className = '' }: { className?: string }) {
  return <div aria-hidden className={`animate-pulse rounded bg-line/70 ${className}`} />;
}

export function TableSkeleton({ rows = 5, label = 'Loading' }: { rows?: number; label?: string }) {
  return (
    <div role="status" aria-label={label} className="space-y-2 p-4">
      {Array.from({ length: rows }, (_, i) => <Skeleton key={i} className="h-8 w-full" />)}
    </div>
  );
}

export function EmptyState({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <Inbox className="mb-3 h-6 w-6 text-ink-2" aria-hidden />
      <h3>{title}</h3>
      <p className="mt-1 max-w-md text-sm text-ink-2">{body}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry, title = 'This could not be loaded' }: { message: string; onRetry?: () => void; title?: string }) {
  return (
    <div role="alert" className="flex flex-col items-center px-6 py-12 text-center">
      <AlertTriangle className="mb-3 h-6 w-6 text-neg" aria-hidden />
      <h3>{title}</h3>
      <p className="mt-1 max-w-md text-sm text-ink-2">{message}</p>
      {onRetry && <Button className="mt-4" onClick={onRetry}>Retry</Button>}
    </div>
  );
}

type NoticeTone = 'info' | 'warn' | 'error' | 'success';
const NOTICE: Record<NoticeTone, string> = {
  info: 'border-brand/30 bg-tint',
  warn: 'border-warn/50 bg-warn/10',
  error: 'border-neg/40 bg-neg/10',
  success: 'border-pos/40 bg-pos/10',
};

export function Notice({ tone = 'info', title, children }: { tone?: NoticeTone; title?: string; children: ReactNode }) {
  return (
    <div role={tone === 'error' ? 'alert' : undefined} className={`flex gap-3 rounded-md border p-3 text-sm ${NOTICE[tone]}`}>
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-ink-2" aria-hidden />
      <div>
        {title && <p className="font-medium text-ink">{title}</p>}
        <div className="text-ink">{children}</div>
      </div>
    </div>
  );
}
