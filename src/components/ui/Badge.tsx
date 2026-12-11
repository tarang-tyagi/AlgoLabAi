import type { ReactNode } from 'react';
import type { BacktestStatus, StrategyStatus } from '../../types';

type Tone = 'neutral' | 'pos' | 'neg' | 'warn' | 'info';
const TONES: Record<Tone, string> = {
  neutral: 'border-line bg-canvas text-ink-2',
  pos: 'border-pos/40 bg-pos/10 text-[#0F6A4A]',
  neg: 'border-neg/40 bg-neg/10 text-[#A8323A]',
  warn: 'border-warn/50 bg-warn/10 text-[#7A5210]',
  info: 'border-brand/30 bg-tint text-brand-hover',
};

export function Badge({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-medium ${TONES[tone]}`}>{children}</span>;
}

const STRATEGY: Record<StrategyStatus, { label: string; tone: Tone }> = {
  draft: { label: 'Draft', tone: 'neutral' },
  needs_review: { label: 'Needs Review', tone: 'warn' },
  approved: { label: 'Approved', tone: 'pos' },
  invalid: { label: 'Invalid', tone: 'neg' },
};
const RUN: Record<BacktestStatus, { label: string; tone: Tone }> = {
  queued: { label: 'Queued', tone: 'neutral' },
  running: { label: 'Running', tone: 'info' },
  completed: { label: 'Completed', tone: 'pos' },
  failed: { label: 'Failed', tone: 'neg' },
};

export function StrategyStatusBadge({ status }: { status: StrategyStatus }) {
  const s = STRATEGY[status];
  return <Badge tone={s.tone}>{s.label}</Badge>;
}

export function RunStatusBadge({ status }: { status: BacktestStatus }) {
  const s = RUN[status];
  return <Badge tone={s.tone}>{s.label}</Badge>;
}
