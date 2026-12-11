import { useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, MessageSquare } from 'lucide-react';
import { MetricGrid, formatMetric } from '../components/backtest/MetricGrid';
import { TradesTable } from '../components/backtest/TradesTable';
import { EquityChart } from '../components/charts/EquityChart';
import { Badge, RunStatusBadge } from '../components/ui/Badge';
import { buttonClass, Button } from '../components/ui/Button';
import { PageHeader, Section } from '../components/ui/PageHeader';
import { ErrorState, Notice, Skeleton } from '../components/ui/States';
import { Tabs } from '../components/ui/Tabs';
import { useAssistant, usePageContext } from '../context/AssistantContext';
import { useAsync } from '../hooks/useAsync';
import { services } from '../services';
import type { BacktestRun } from '../types';
import { EXECUTION_TIMING_LABELS, SIZING_LABELS } from '../utils/constants';
import { NOT_AVAILABLE, formatCurrency, formatDate, formatDateTime } from '../utils/format';
import { KEY_METRIC_KEYS, METRIC_DEFINITIONS } from '../utils/metrics';
import { describeGroup } from '../utils/ruleText';

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'equity', label: 'Equity Curve' },
  { id: 'trades', label: 'Trades' },
  { id: 'metrics', label: 'Metrics' },
  { id: 'config', label: 'Configuration' },
];

function Async({ state, children, label }: { state: { loading: boolean; error: string | null; reload: () => void }; label: string; children: ReactNode }) {
  if (state.loading) return <div role="status" aria-label={`Loading ${label}`}><Skeleton className="h-64 w-full" /></div>;
  if (state.error) return <ErrorState message={state.error} onRetry={state.reload} title={`${label} could not be loaded`} />;
  return <>{children}</>;
}

export default function BacktestResultsPage() {
  const { id = '' } = useParams();
  const assistant = useAssistant();
  const [tab, setTab] = useState('overview');
  const run = useAsync((signal) => services.backtests.get(id, { signal }), [id]);
  const curve = useAsync((signal) => services.backtests.equityCurve(id, { signal }), [id]);
  const trades = useAsync((signal) => services.backtests.trades(id, { signal }), [id]);
  usePageContext('backtest-results', { backtestId: id });

  if (run.loading) return <div role="status" aria-label="Loading backtest" className="space-y-3"><Skeleton className="h-8 w-80" /><Skeleton className="h-24 w-full" /><Skeleton className="h-72 w-full" /></div>;
  if (run.error || !run.data) return <ErrorState message={run.error ?? 'Backtest not found.'} onRetry={run.reload} title="This backtest could not be loaded" />;
  const r: BacktestRun = run.data;

  return (
    <div>
      <Link to="/app/history" className="mb-3 inline-flex items-center gap-1 text-sm text-ink-2 hover:text-ink"><ArrowLeft className="h-4 w-4" aria-hidden />History</Link>
      <PageHeader
        title={r.strategyName}
        description={`${r.instrument} (${r.market}), ${formatDate(r.startDate)} to ${formatDate(r.endDate)}, ${r.timeframe} bars. Run ${formatDateTime(r.createdAt)}.`}
        actions={
          <>
            <Link to={`/app/strategy-builder?id=${encodeURIComponent(r.strategyId)}`} className={buttonClass('secondary')}>View strategy</Link>
            <Link to={`/app/backtest/new?strategyId=${encodeURIComponent(r.strategyId)}`} className={buttonClass('secondary')}>New backtest</Link>
            <Button onClick={() => assistant.setOpen(true)} icon={<MessageSquare className="h-4 w-4" aria-hidden />}>Ask about this backtest</Button>
          </>
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <RunStatusBadge status={r.status} />
        {r.illustrative && <Badge tone="warn">Illustrative demo data</Badge>}
        <Badge>Historical simulation</Badge>
      </div>
      {r.illustrative && <div className="mb-4"><Notice tone="warn" title="Illustrative result">This result was generated from synthetic demo data. It is not a real backtest and not an investment result.</Notice></div>}
      {r.status === 'failed' && <div className="mb-4"><Notice tone="error" title="This run failed">{r.error ?? 'No reason was provided by the server.'}</Notice></div>}

      <Tabs tabs={TABS} value={tab} onChange={setTab} idPrefix="results" label="Backtest sections">
        {tab === 'overview' && (
          <div className="space-y-5">
            <MetricGrid metrics={r.metrics} currency={r.currency} keys={KEY_METRIC_KEYS} />
            <MetricGrid metrics={r.metrics} currency={r.currency} keys={['grossProfit', 'totalCosts', 'netProfit']} />
            <Section title="Equity curve" description="Simulated account value over the test period, after costs.">
              <div className="p-4"><Async state={curve} label="Equity curve"><EquityChart data={curve.data ?? []} currency={r.currency} benchmarkSymbol={r.benchmarkSymbol} intraday={r.timeframe === '15m'} compact height={240} /></Async></div>
            </Section>
            <p className="text-xs text-ink-2">Historical backtests are simulations, not predictions. A profitable historical result does not guarantee future performance. Win rate alone does not show whether a strategy is good.</p>
          </div>
        )}
        {tab === 'equity' && (
          <Section title="Equity curve" description={r.benchmarkSymbol ? `Benchmark: ${r.benchmarkSymbol}.` : 'No benchmark was selected for this run.'}>
            <div className="p-4"><Async state={curve} label="Equity curve"><EquityChart data={curve.data ?? []} currency={r.currency} benchmarkSymbol={r.benchmarkSymbol} intraday={r.timeframe === '15m'} /></Async></div>
          </Section>
        )}
        {tab === 'trades' && <Async state={trades} label="Trades"><TradesTable trades={trades.data ?? []} currency={r.currency} intraday={r.timeframe === '15m'} /></Async>}
        {tab === 'metrics' && (
          <Section title="Metrics" description={r.currency ? `Monetary values in ${r.currency}.` : 'The currency was not specified by the backend, so amounts are shown without a symbol.'}>
            <dl className="divide-y divide-line">
              {METRIC_DEFINITIONS.map((d) => (
                <div key={d.key} className="grid gap-1 px-4 py-3 sm:grid-cols-[220px_160px_1fr]">
                  <dt className="font-medium">{d.label}</dt>
                  <dd className={`num ${r.metrics?.[d.key] == null ? 'text-ink-2' : ''}`}>{formatMetric(d, r.metrics?.[d.key], r.currency)}</dd>
                  <dd className="text-sm text-ink-2">{d.description}</dd>
                </div>
              ))}
            </dl>
          </Section>
        )}
        {tab === 'config' && (
          <div className="grid gap-5 lg:grid-cols-2">
            <Section title="Strategy rules" description="Snapshot of the rules used for this run.">
              <div className="space-y-3 p-4 text-sm">
                <div><h3>Entry</h3><ul className="list-disc pl-5">{describeGroup(r.config.entry).map((l, i) => <li key={i}>{l}</li>)}</ul></div>
                <div><h3>Exit</h3><ul className="list-disc pl-5">{describeGroup(r.config.exit).map((l, i) => <li key={i}>{l}</li>)}</ul></div>
                <p>{r.config.stopLoss.enabled ? `Stop-loss ${r.config.stopLoss.percent}%` : 'No stop-loss'}; {r.config.takeProfit.enabled ? `take-profit ${r.config.takeProfit.percent}%` : 'no take-profit'}.</p>
              </div>
            </Section>
            <Section title="Simulation assumptions and reproducibility record">
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 p-4 text-sm">
                {([
                  ['Run ID', r.id],
                  ['Data provider', r.dataProvider ?? NOT_AVAILABLE],
                  ['Engine version', r.engineVersion ?? NOT_AVAILABLE],
                  ['Initial capital', formatCurrency(r.settings.initialCapital, r.currency)],
                  ['Position sizing', `${SIZING_LABELS[r.settings.positionSizing.method]}: ${r.settings.positionSizing.value}`],
                  ['Transaction cost', `${r.settings.transactionCostBps} bps per side`],
                  ['Slippage', `${r.settings.slippageBps} bps per side`],
                  ['Execution timing', EXECUTION_TIMING_LABELS[r.settings.executionTiming]],
                  ['Benchmark', r.settings.benchmarkSymbol ?? 'None'],
                  ['Period', `${formatDate(r.startDate)} to ${formatDate(r.endDate)}`],
                ] as const).map(([k, v]) => <div key={k}><dt className="text-xs text-ink-2">{k}</dt><dd className="num break-words font-medium">{v}</dd></div>)}
              </dl>
            </Section>
          </div>
        )}
      </Tabs>
    </div>
  );
}
