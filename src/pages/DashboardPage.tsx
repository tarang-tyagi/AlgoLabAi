import { useNavigate, Link } from 'react-router-dom';
import { Pct } from '../components/backtest/Pct';
import { RunStatusBadge } from '../components/ui/Badge';
import { buttonClass } from '../components/ui/Button';
import { DataTable, type Column } from '../components/ui/DataTable';
import { PageHeader, Section } from '../components/ui/PageHeader';
import { EmptyState, ErrorState, TableSkeleton } from '../components/ui/States';
import { usePageContext } from '../context/AssistantContext';
import { dataLabel, useConnection } from '../context/ConnectionContext';
import { useAsync } from '../hooks/useAsync';
import { services } from '../services';
import type { BacktestRun } from '../types';
import { formatDate, formatDateTime } from '../utils/format';

function StatCard({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className="rounded-lg border border-line bg-surface p-4">
      <p className="text-xs text-ink-2">{label}</p>
      <p className="num mt-1 text-[19px] font-semibold">{value}</p>
      {detail && <p className="mt-0.5 truncate text-xs text-ink-2">{detail}</p>}
    </div>
  );
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const conn = useConnection();
  const strategies = useAsync((signal) => services.strategies.list({ signal }), []);
  const runs = useAsync((signal) => services.backtests.list({ signal }), []);
  usePageContext('dashboard');

  const all = runs.data ?? [];
  const sorted = [...all].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const latest = sorted[0];
  const completed = all.filter((r) => r.status === 'completed').length;
  const unavailable = 'Unavailable';

  const columns: Column<BacktestRun>[] = [
    { key: 'strategy', header: 'Strategy', sortValue: (r) => r.strategyName, render: (r) => <span className="font-medium">{r.strategyName}</span> },
    { key: 'instrument', header: 'Instrument', sortValue: (r) => r.instrument, render: (r) => r.instrument },
    { key: 'timeframe', header: 'Timeframe', render: (r) => r.timeframe },
    { key: 'period', header: 'Test Period', sortValue: (r) => r.startDate, render: (r) => `${formatDate(r.startDate)} to ${formatDate(r.endDate)}` },
    { key: 'ret', header: 'Total Return', align: 'right', sortValue: (r) => r.metrics?.totalReturnPct ?? null, render: (r) => <Pct value={r.metrics?.totalReturnPct} /> },
    { key: 'dd', header: 'Max Drawdown', align: 'right', sortValue: (r) => r.metrics?.maxDrawdownPct ?? null, render: (r) => <Pct value={r.metrics?.maxDrawdownPct} /> },
    { key: 'run', header: 'Last Run', sortValue: (r) => r.createdAt, render: (r) => formatDateTime(r.createdAt) },
    { key: 'status', header: 'Status', sortValue: (r) => r.status, render: (r) => <RunStatusBadge status={r.status} /> },
    { key: 'actions', header: 'Actions', render: (r) => <Link to={`/app/backtest/${encodeURIComponent(r.id)}`} onClick={(e) => e.stopPropagation()} className="font-medium text-brand hover:underline">Open<span className="sr-only"> {r.strategyName} results</span></Link> },
  ];

  return (
    <div>
      <PageHeader
        title="Strategy Research"
        description="Create, test, and compare rule-based trading strategies using historical market data."
        actions={<><Link to="/app/backtest/new" className={buttonClass('primary')}>New Backtest</Link><Link to="/app/strategy-builder" className={buttonClass('secondary')}>Create Strategy</Link></>}
      />
      <div className="mb-6 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard label="Saved Strategies" value={strategies.loading ? '...' : strategies.error ? unavailable : String(strategies.data?.length ?? 0)} />
        <StatCard label="Completed Backtests" value={runs.loading ? '...' : runs.error ? unavailable : String(completed)} />
        <StatCard label="Most Recent Backtest" value={runs.loading ? '...' : runs.error ? unavailable : latest ? formatDate(latest.createdAt) : 'None yet'} detail={latest?.strategyName} />
        <StatCard label="Data Connection Status" value={dataLabel(conn)} />
      </div>
      <Section title="Recent experiments" description="Historical simulation results. Select a row to open it.">
        {runs.loading ? <TableSkeleton label="Loading recent experiments" /> : runs.error ? <ErrorState message={runs.error} onRetry={runs.reload} title="Experiments could not be loaded" /> : sorted.length === 0 ? (
          <EmptyState title="No backtests yet" body="Create a strategy, approve it, and run it against historical data. Completed runs appear here."
            action={<Link to="/app/strategy-builder" className={buttonClass('primary')}>Create your first strategy</Link>} />
        ) : (
          <DataTable caption="Recent backtests" columns={columns} rows={sorted.slice(0, 8)} rowId={(r) => r.id} onRowClick={(r) => navigate(`/app/backtest/${encodeURIComponent(r.id)}`)} initialSort={{ key: 'run', dir: 'desc' }} />
        )}
      </Section>
    </div>
  );
}
