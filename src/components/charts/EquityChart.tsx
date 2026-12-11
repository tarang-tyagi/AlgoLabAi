import { useMemo, useState } from 'react';
import { Area, AreaChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { EquityPoint } from '../../types';
import { formatCurrency, formatDate, formatIstDateTime, formatPercent } from '../../utils/format';
import { EmptyState } from '../ui/States';

interface Props {
  data: EquityPoint[];
  currency: string | null;
  benchmarkSymbol?: string | null;
  intraday?: boolean;
  height?: number;
  compact?: boolean;
}

const compactNumber = (v: number) => new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(v);

export function EquityChart({ data, currency, benchmarkSymbol, intraday = false, height = 320, compact = false }: Props) {
  const fmtTs = intraday ? formatIstDateTime : formatDate;
  const [view, setView] = useState<'equity' | 'drawdown'>('equity');
  const [showBenchmark, setShowBenchmark] = useState(true);
  const hasBenchmark = data.some((p) => p.benchmarkEquity !== null);
  const hasDrawdown = data.some((p) => p.drawdownPct !== null);

  const summary = useMemo(() => {
    if (data.length === 0) return '';
    const first = data[0];
    const last = data[data.length - 1];
    const values = data.map((p) => p.equity);
    return `Equity curve from ${fmtTs(first.date)} to ${fmtTs(last.date)}. Starts at ${formatCurrency(first.equity, currency)}, ends at ${formatCurrency(last.equity, currency)}, low ${formatCurrency(Math.min(...values), currency)}, high ${formatCurrency(Math.max(...values), currency)}.`;
  }, [data, currency, fmtTs]);

  if (data.length === 0) {
    return <EmptyState title="No equity curve data" body="The backend returned no equity points for this run, so there is nothing to plot." />;
  }

  const benchmarkName = benchmarkSymbol ? `Benchmark (${benchmarkSymbol})` : 'Benchmark';

  return (
    <div>
      {!compact && (
        <div className="mb-3 flex flex-wrap items-center gap-4 text-sm">
          {hasDrawdown && (
            <div role="group" aria-label="Chart view" className="inline-flex overflow-hidden rounded-md border border-line">
              {(['equity', 'drawdown'] as const).map((v) => (
                <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}
                  className={`px-3 py-1.5 ${view === v ? 'bg-tint font-medium text-brand' : 'bg-surface text-ink-2 hover:bg-canvas'}`}>
                  {v === 'equity' ? 'Equity' : 'Drawdown'}
                </button>
              ))}
            </div>
          )}
          {hasBenchmark && view === 'equity' && (
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={showBenchmark} onChange={(e) => setShowBenchmark(e.target.checked)} className="h-4 w-4 accent-brand" />
              Show {benchmarkName}
            </label>
          )}
        </div>
      )}
      <div role="img" aria-label={summary} style={{ height }} className="w-full">
        <ResponsiveContainer width="100%" height="100%">
          {view === 'equity' ? (
            <LineChart data={data} margin={{ top: 8, right: 16, bottom: 8, left: 8 }}>
              <CartesianGrid stroke="rgb(var(--c-line))" strokeDasharray="3 3" />
              <XAxis dataKey="date" tickFormatter={fmtTs} minTickGap={48} tick={{ fontSize: 12, fill: 'rgb(var(--c-ink-2))' }} />
              <YAxis tickFormatter={compactNumber} width={56} domain={['auto', 'auto']} tick={{ fontSize: 12, fill: 'rgb(var(--c-ink-2))' }}
                label={compact ? undefined : { value: currency ? `Equity (${currency})` : 'Equity', angle: -90, position: 'insideLeft', fontSize: 12, fill: 'rgb(var(--c-ink-2))' }} />
              <Tooltip contentStyle={{ backgroundColor: 'rgb(var(--c-surface))', borderColor: 'rgb(var(--c-line))', color: 'rgb(var(--c-ink))' }} labelFormatter={(l) => fmtTs(String(l))} formatter={(v) => formatCurrency(Number(v), currency)} />
              {!compact && <Legend />}
              <Line type="stepAfter" dataKey="equity" name="Strategy equity" stroke="rgb(var(--c-brand))" strokeWidth={2} dot={false} isAnimationActive={false} />
              {hasBenchmark && showBenchmark && (
                <Line type="monotone" dataKey="benchmarkEquity" name={benchmarkName} stroke="rgb(var(--c-ink-2))" strokeWidth={1.5} strokeDasharray="5 4" dot={false} connectNulls isAnimationActive={false} />
              )}
            </LineChart>
          ) : (
            <AreaChart data={data} margin={{ top: 8, right: 16, bottom: 8, left: 8 }}>
              <CartesianGrid stroke="rgb(var(--c-line))" strokeDasharray="3 3" />
              <XAxis dataKey="date" tickFormatter={fmtTs} minTickGap={48} tick={{ fontSize: 12, fill: 'rgb(var(--c-ink-2))' }} />
              <YAxis tickFormatter={(v) => `${v}%`} width={56} tick={{ fontSize: 12, fill: 'rgb(var(--c-ink-2))' }} label={{ value: 'Drawdown (%)', angle: -90, position: 'insideLeft', fontSize: 12, fill: 'rgb(var(--c-ink-2))' }} />
              <Tooltip contentStyle={{ backgroundColor: 'rgb(var(--c-surface))', borderColor: 'rgb(var(--c-line))', color: 'rgb(var(--c-ink))' }} labelFormatter={(l) => fmtTs(String(l))} formatter={(v) => formatPercent(Number(v))} />
              <Legend />
              <Area type="stepAfter" dataKey="drawdownPct" name="Drawdown from peak" stroke="rgb(var(--c-neg))" fill="rgb(var(--c-neg))" fillOpacity={0.15} isAnimationActive={false} />
            </AreaChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  );
}
