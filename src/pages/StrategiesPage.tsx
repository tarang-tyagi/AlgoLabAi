import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Copy, Play, Trash2 } from 'lucide-react';
import { StrategyStatusBadge } from '../components/ui/Badge';
import { Button, buttonClass } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { DataTable, type Column } from '../components/ui/DataTable';
import { Input, Select } from '../components/ui/Field';
import { PageHeader, Section } from '../components/ui/PageHeader';
import { EmptyState, ErrorState, TableSkeleton } from '../components/ui/States';
import { usePageContext } from '../context/AssistantContext';
import { useToast } from '../context/ToastContext';
import { useAsync } from '../hooks/useAsync';
import { errorMessage, services } from '../services';
import type { StoredStrategy, StrategyStatus } from '../types';
import { STRATEGY_TYPE_LABELS } from '../utils/constants';
import { formatDateTime } from '../utils/format';

export default function StrategiesPage() {
  const navigate = useNavigate();
  const { notify } = useToast();
  const strategies = useAsync((signal) => services.strategies.list({ signal }), []);
  const runs = useAsync((signal) => services.backtests.list({ signal }), []);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<'all' | StrategyStatus>('all');
  const [toDelete, setToDelete] = useState<StoredStrategy | null>(null);
  const [busy, setBusy] = useState(false);
  usePageContext('strategies');

  const lastRun = (s: StoredStrategy) => runs.data?.find((r) => r.id === s.lastBacktestId)?.createdAt ?? null;

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (strategies.data ?? []).filter((s) => (status === 'all' || s.status === status) && (!q || `${s.config.name} ${s.config.description} ${s.config.instrument}`.toLowerCase().includes(q)));
  }, [strategies.data, query, status]);

  const duplicate = async (s: StoredStrategy) => {
    try {
      await services.strategies.create({ config: { ...s.config, name: `${s.config.name} (copy)` }, status: 'needs_review' });
      notify('Strategy duplicated. The copy needs review and approval before it can be backtested.', 'success');
      strategies.reload();
    } catch (e) {
      notify(errorMessage(e), 'error');
    }
  };

  const remove = async () => {
    if (!toDelete) return;
    setBusy(true);
    try {
      await services.strategies.remove(toDelete.id);
      notify(`Deleted ${toDelete.config.name}.`, 'success');
      setToDelete(null);
      strategies.reload();
    } catch (e) {
      notify(errorMessage(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  const stop = (e: { stopPropagation: () => void }) => e.stopPropagation();
  const columns: Column<StoredStrategy>[] = [
    { key: 'name', header: 'Strategy Name', sortValue: (s) => s.config.name.toLowerCase(), render: (s) => <span><span className="font-medium">{s.config.name}</span> <span className="text-xs text-ink-2">v{s.version}</span></span> },
    { key: 'desc', header: 'Description', render: (s) => <span className="line-clamp-2 max-w-xs text-ink-2">{s.config.description || 'No description'}</span> },
    { key: 'inst', header: 'Instrument', sortValue: (s) => s.config.instrument, render: (s) => `${s.config.instrument || 'Not set'} (${s.config.market})` },
    { key: 'type', header: 'Rule Type', sortValue: (s) => s.config.strategyType, render: (s) => STRATEGY_TYPE_LABELS[s.config.strategyType] },
    { key: 'status', header: 'Status', sortValue: (s) => s.status, render: (s) => <StrategyStatusBadge status={s.status} /> },
    { key: 'updated', header: 'Last Updated', sortValue: (s) => s.updatedAt, render: (s) => formatDateTime(s.updatedAt) },
    { key: 'last', header: 'Last Backtest', sortValue: (s) => lastRun(s), render: (s) => (lastRun(s) ? formatDateTime(lastRun(s)) : 'Never run') },
    {
      key: 'actions', header: 'Actions',
      render: (s) => (
        <div className="flex gap-1" onClick={stop} onKeyDown={stop} role="presentation">
          <Link to={`/app/strategy-builder?id=${encodeURIComponent(s.id)}&edit=1`} className={buttonClass('ghost', 'sm')}>Edit<span className="sr-only"> {s.config.name}</span></Link>
          {s.status === 'approved' && <Link to={`/app/backtest/new?strategyId=${encodeURIComponent(s.id)}`} className={buttonClass('ghost', 'sm')} aria-label={`Backtest ${s.config.name}`}><Play className="h-3.5 w-3.5" aria-hidden />Backtest</Link>}
          <Button size="sm" variant="ghost" aria-label={`Duplicate ${s.config.name}`} onClick={() => void duplicate(s)} icon={<Copy className="h-3.5 w-3.5" aria-hidden />} />
          <Button size="sm" variant="ghost" aria-label={`Delete ${s.config.name}`} onClick={() => setToDelete(s)} icon={<Trash2 className="h-3.5 w-3.5" aria-hidden />} />
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader title="My Strategies" description="Saved strategies and their approval status. Only approved strategies can be backtested." actions={<Link to="/app/strategy-builder" className={buttonClass('primary')}>Create New Strategy</Link>} />
      <Section title="Strategies">
        <div className="flex flex-wrap gap-3 border-b border-line p-4">
          <Input label="Search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name, description, or symbol" wrapperClassName="w-64" />
          <Select label="Status" value={status} onChange={(e) => setStatus(e.target.value as typeof status)} wrapperClassName="w-44">
            <option value="all">All statuses</option><option value="draft">Draft</option><option value="needs_review">Needs Review</option><option value="approved">Approved</option><option value="invalid">Invalid</option>
          </Select>
        </div>
        {strategies.loading ? <TableSkeleton label="Loading strategies" /> : strategies.error ? <ErrorState message={strategies.error} onRetry={strategies.reload} title="Strategies could not be loaded" /> : (strategies.data ?? []).length === 0 ? (
          <EmptyState title="No saved strategies" body="Describe a trading idea in the Strategy Builder, review the generated rules, and save it." action={<Link to="/app/strategy-builder" className={buttonClass('primary')}>Create your first strategy</Link>} />
        ) : rows.length === 0 ? (
          <EmptyState title="No strategies match" body="Change the search text or status filter." action={<Button onClick={() => { setQuery(''); setStatus('all'); }}>Reset filters</Button>} />
        ) : (
          <DataTable caption="Saved strategies" columns={columns} rows={rows} rowId={(s) => s.id} onRowClick={(s) => navigate(`/app/strategy-builder?id=${encodeURIComponent(s.id)}`)} initialSort={{ key: 'updated', dir: 'desc' }} />
        )}
      </Section>
      <ConfirmDialog open={toDelete !== null} title="Delete this strategy?" description={toDelete ? `${toDelete.config.name} will be removed. Existing backtest results keep their own configuration snapshot.` : undefined} confirmLabel="Delete strategy" danger loading={busy} onCancel={() => setToDelete(null)} onConfirm={() => void remove()} />
    </div>
  );
}
