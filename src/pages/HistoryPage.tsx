import { useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Pct } from '../components/backtest/Pct';
import { Badge, RunStatusBadge } from '../components/ui/Badge';
import { Button, buttonClass } from '../components/ui/Button';
import { DataTable, type Column } from '../components/ui/DataTable';
import { Dialog } from '../components/ui/Dialog';
import { Input, Select } from '../components/ui/Field';
import { PageHeader, Section } from '../components/ui/PageHeader';
import { EmptyState, ErrorState, Notice, TableSkeleton } from '../components/ui/States';
import { usePageContext } from '../context/AssistantContext';
import { useAsync } from '../hooks/useAsync';
import { services } from '../services';
import type { BacktestRun } from '../types';
import { formatDate, formatDateTime, formatInteger, formatNumber } from '../utils/format';

function incomparable(a: BacktestRun, b: BacktestRun): string[] {
  const out: string[] = [];
  if (a.instrument !== b.instrument) out.push('different instruments');
  if (a.timeframe !== b.timeframe) out.push('different timeframes');
  if (a.startDate !== b.startDate || a.endDate !== b.endDate) out.push('different test periods');
  if (a.settings.initialCapital !== b.settings.initialCapital) out.push('different initial capital');
  if (a.settings.transactionCostBps !== b.settings.transactionCostBps || a.settings.slippageBps !== b.settings.slippageBps) out.push('different cost or slippage assumptions');
  if (a.settings.executionTiming !== b.settings.executionTiming) out.push('different execution timing');
  if (a.benchmarkSymbol !== b.benchmarkSymbol) out.push('different benchmarks');
  if (a.currency !== b.currency) out.push('different currencies');
  if (a.illustrative !== b.illustrative) out.push('one demo result and one real result');
  return out;
}

export default function HistoryPage() {
  const navigate = useNavigate();
  const runs = useAsync((signal) => services.backtests.list({ signal }), []);
  usePageContext('history');
  const [strategy, setStrategy] = useState('all');
  const [instrument, setInstrument] = useState('all');
  const [status, setStatus] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);

  const all = runs.data ?? [];
  const rows = useMemo(() => all.filter((r) =>
    (strategy === 'all' || r.strategyName === strategy) && (instrument === 'all' || r.instrument === instrument) && (status === 'all' || r.status === status)
    && (!from || r.createdAt.slice(0, 10) >= from) && (!to || r.createdAt.slice(0, 10) <= to)), [all, strategy, instrument, status, from, to]);

  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= 2 ? [p[1], id] : [...p, id]));
  const pair = picked.map((id) => all.find((r) => r.id === id)).filter((r): r is BacktestRun => Boolean(r));
  const stop = (e: { stopPropagation: () => void }) => e.stopPropagation();

  const columns: Column<BacktestRun>[] = [
    { key: 'pick', header: 'Compare', render: (r) => <span onClick={stop} onKeyDown={stop} role="presentation"><input type="checkbox" className="h-4 w-4 accent-brand" aria-label={`Select run ${r.id} for comparison`} checked={picked.includes(r.id)} onChange={() => toggle(r.id)} /></span> },
    { key: 'id', header: 'Run ID', render: (r) => <span className="num text-xs">{r.id.slice(0, 8)}</span> },
    { key: 'strategy', header: 'Strategy', sortValue: (r) => r.strategyName, render: (r) => <span className="font-medium">{r.strategyName}</span> },
    { key: 'inst', header: 'Instrument', sortValue: (r) => r.instrument, render: (r) => r.instrument },
    { key: 'period', header: 'Test Period', sortValue: (r) => r.startDate, render: (r) => `${formatDate(r.startDate)} to ${formatDate(r.endDate)}` },
    { key: 'ret', header: 'Return', align: 'right', sortValue: (r) => r.metrics?.totalReturnPct ?? null, render: (r) => <Pct value={r.metrics?.totalReturnPct} /> },
    { key: 'dd', header: 'Max Drawdown', align: 'right', sortValue: (r) => r.metrics?.maxDrawdownPct ?? null, render: (r) => <Pct value={r.metrics?.maxDrawdownPct} /> },
    { key: 'trades', header: 'Trades', align: 'right', sortValue: (r) => r.metrics?.tradeCount ?? null, render: (r) => formatInteger(r.metrics?.tradeCount) },
    { key: 'date', header: 'Run Date', sortValue: (r) => r.createdAt, render: (r) => formatDateTime(r.createdAt) },
    { key: 'status', header: 'Status', sortValue: (r) => r.status, render: (r) => <span className="flex items-center gap-1"><RunStatusBadge status={r.status} />{r.illustrative && <Badge tone="warn">Demo</Badge>}</span> },
  ];

  const issues = pair.length === 2 ? incomparable(pair[0], pair[1]) : [];
  const metricRows: { label: string; get: (r: BacktestRun) => ReactNode }[] = [
    { label: 'Total return', get: (r) => <Pct value={r.metrics?.totalReturnPct} /> },
    { label: 'Maximum drawdown', get: (r) => <Pct value={r.metrics?.maxDrawdownPct} /> },
    { label: 'Number of trades', get: (r) => formatInteger(r.metrics?.tradeCount) },
    { label: 'Win rate', get: (r) => <Pct value={r.metrics?.winRatePct} /> },
    { label: 'Profit factor', get: (r) => formatNumber(r.metrics?.profitFactor) },
    { label: 'Benchmark return', get: (r) => <Pct value={r.metrics?.benchmarkReturnPct} /> },
  ];

  return (
    <div>
      <PageHeader title="Backtest History" description="Completed and failed runs. Select two runs to compare them." actions={<Button variant="primary" disabled={pair.length !== 2} onClick={() => setCompareOpen(true)}>Compare selected ({pair.length} of 2)</Button>} />
      <Section title="Runs">
        <div className="flex flex-wrap gap-3 border-b border-line p-4">
          <Select label="Strategy" value={strategy} onChange={(e) => setStrategy(e.target.value)} wrapperClassName="w-48"><option value="all">All strategies</option>{[...new Set(all.map((r) => r.strategyName))].map((n) => <option key={n} value={n}>{n}</option>)}</Select>
          <Select label="Instrument" value={instrument} onChange={(e) => setInstrument(e.target.value)} wrapperClassName="w-40"><option value="all">All instruments</option>{[...new Set(all.map((r) => r.instrument))].map((n) => <option key={n} value={n}>{n}</option>)}</Select>
          <Select label="Status" value={status} onChange={(e) => setStatus(e.target.value)} wrapperClassName="w-40"><option value="all">All statuses</option><option value="completed">Completed</option><option value="failed">Failed</option><option value="running">Running</option><option value="queued">Queued</option></Select>
          <Input label="Run date from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          <Input label="Run date to" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
        {runs.loading ? <TableSkeleton label="Loading history" /> : runs.error ? <ErrorState message={runs.error} onRetry={runs.reload} title="History could not be loaded" /> : all.length === 0 ? (
          <EmptyState title="No backtest runs yet" body="Runs appear here after you start a backtest." action={<Link to="/app/backtest/new" className={buttonClass('primary')}>New Backtest</Link>} />
        ) : rows.length === 0 ? (
          <EmptyState title="No runs match these filters" body="Widen the date range or reset the filters." action={<Button onClick={() => { setStrategy('all'); setInstrument('all'); setStatus('all'); setFrom(''); setTo(''); }}>Reset filters</Button>} />
        ) : (
          <DataTable caption="Backtest runs" columns={columns} rows={rows} rowId={(r) => r.id} onRowClick={(r) => navigate(`/app/backtest/${encodeURIComponent(r.id)}`)} initialSort={{ key: 'date', dir: 'desc' }} pageSize={20} />
        )}
      </Section>
      <Dialog open={compareOpen} onClose={() => setCompareOpen(false)} size="lg" title="Compare runs" description="Engine-calculated metrics side by side.">
        {pair.length === 2 && (
          <div className="space-y-4">
            {issues.length > 0 && <Notice tone="warn" title="These runs may not be comparable">The runs have {issues.join(', ')}. Differences in data or assumptions can explain a gap in results, so treat the comparison with care.</Notice>}
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="sr-only">Run comparison</caption>
                <thead><tr className="border-b border-line text-left text-xs text-ink-2"><th scope="col" className="py-2 pr-3 font-medium">Metric</th>{pair.map((r) => <th key={r.id} scope="col" className="px-3 py-2 font-medium">{r.strategyName}<br /><span className="font-normal">{r.instrument}, {formatDate(r.startDate)} to {formatDate(r.endDate)}</span></th>)}</tr></thead>
                <tbody>{metricRows.map((m) => <tr key={m.label} className="border-b border-line last:border-0"><th scope="row" className="py-2 pr-3 text-left font-medium">{m.label}</th>{pair.map((r) => <td key={r.id} className="num px-3 py-2">{m.get(r)}</td>)}</tr>)}</tbody>
              </table>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
