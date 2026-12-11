import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Play } from 'lucide-react';
import { Button, buttonClass } from '../components/ui/Button';
import { Dialog } from '../components/ui/Dialog';
import { Input, Select } from '../components/ui/Field';
import { PageHeader, Section } from '../components/ui/PageHeader';
import { EmptyState, ErrorState, Notice, Skeleton } from '../components/ui/States';
import { usePageContext } from '../context/AssistantContext';
import { usePreferences } from '../context/PreferencesContext';
import { useToast } from '../context/ToastContext';
import { useAsync } from '../hooks/useAsync';
import { useDebounced } from '../hooks/useDebounced';
import { errorMessage, isAbortError, services } from '../services';
import type { BacktestRequest, ExecutionTiming, InstrumentInfo, SizingMethod, StoredStrategy } from '../types';
import { EXECUTION_TIMING_LABELS, LIMITS, MARKETS, SIZING_LABELS, TIMEFRAME_LABELS, TIMEFRAMES } from '../utils/constants';
import { formatCurrency, formatDate } from '../utils/format';
import { describeGroup } from '../utils/ruleText';

const toNumber = (raw: string) => (raw === '' ? NaN : Number(raw));
const show = (n: number) => (Number.isFinite(n) ? n : '');
const today = () => new Date().toISOString().slice(0, 10);

function subtractOneYear(isoDate: string): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return isoDate;
  d.setUTCFullYear(d.getUTCFullYear() - 1);
  return d.toISOString().slice(0, 10);
}

interface Form {
  strategyId: string;
  instrument: string;
  market: string;
  timeframe: string;
  startDate: string;
  endDate: string;
  initialCapital: number;
  sizingMethod: SizingMethod;
  sizingValue: number;
  costBps: number;
  slippageBps: number;
  timing: ExecutionTiming;
  benchmark: string;
}

type Errors = Partial<Record<keyof Form, string>>;
type Phase = 'ready' | 'running' | 'failed' | 'cancelled';

export default function NewBacktestPage() {
  const { prefs } = usePreferences();
  const { notify } = useToast();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  usePageContext('new-backtest');

  const strategies = useAsync((signal) => services.strategies.list({ signal }), []);
  const instruments = useAsync((signal) => services.marketData.instruments('', { signal }), []);
  const approved = useMemo(() => (strategies.data ?? []).filter((s) => s.status === 'approved'), [strategies.data]);

  const [form, setForm] = useState<Form>({
    strategyId: params.get('strategyId') ?? '',
    instrument: params.get('instrument') ?? '',
    market: params.get('market') ?? prefs.defaultMarket,
    timeframe: params.get('timeframe') ?? prefs.defaultTimeframe,
    startDate: params.get('startDate') ?? '',
    endDate: params.get('endDate') ?? '',
    initialCapital: prefs.defaultCapital,
    sizingMethod: 'percent_equity',
    sizingValue: 100,
    costBps: 10,
    slippageBps: 5,
    timing: 'next_bar_open',
    benchmark: '',
  });
  const [errors, setErrors] = useState<Errors>({});
  const [phase, setPhase] = useState<Phase>('ready');
  const [runError, setRunError] = useState<string | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const abort = useRef<AbortController | null>(null);

  const strategy: StoredStrategy | undefined = approved.find((s) => s.id === form.strategyId);
  const symbolUpper = form.instrument.trim().toUpperCase();
  const debouncedSymbol = useDebounced(symbolUpper, 350);

  const instrumentDetail = useAsync<InstrumentInfo | null>(
    (signal) => {
      if (!debouncedSymbol || !services.marketData.instrument) return Promise.resolve(null);
      return services.marketData.instrument(debouncedSymbol, { signal, interval: form.timeframe });
    },
    [debouncedSymbol, form.timeframe],
  );

  const info = instrumentDetail.data ?? instruments.data?.find((i) => i.symbol === symbolUpper);

  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((f) => ({ ...f, [key]: value }));

  const pickStrategy = (id: string) => {
    const s = approved.find((x) => x.id === id);
    setForm((f) => s ? {
      ...f,
      strategyId: id,
      instrument: f.instrument || s.config.instrument,
      market: f.instrument ? f.market : s.config.market,
      timeframe: s.config.timeframe,
      initialCapital: s.config.initialCapital,
      sizingMethod: s.config.positionSizing.method,
      sizingValue: s.config.positionSizing.value,
      costBps: s.config.transactionCostBps,
    } : { ...f, strategyId: id });
  };

  // Apply a strategy passed in the URL once the approved list is available.
  useEffect(() => {
    if (form.strategyId && strategy && !form.instrument) pickStrategy(form.strategyId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [strategy]);

  // Suggest a valid range for the selected mode when no dates have been chosen yet.
  useEffect(() => {
    if (info?.coverageStart && info.coverageEnd && !form.startDate && !form.endDate) {
      if (form.timeframe === '15m') {
        setForm((f) => ({ ...f, startDate: info.coverageStart ?? '', endDate: info.coverageEnd ?? '' }));
      } else {
        const oneYearAgo = subtractOneYear(info.coverageEnd);
        const start = info.coverageStart && oneYearAgo < info.coverageStart ? info.coverageStart : oneYearAgo;
        setForm((f) => ({ ...f, startDate: start, endDate: info.coverageEnd ?? '' }));
      }
    }
  }, [info, form.startDate, form.endDate, form.timeframe]);

  const validate = (): Errors => {
    const e: Errors = {};
    if (!strategy) e.strategyId = 'Select an approved strategy.';
    const symbol = form.instrument.trim();
    if (!symbol) e.instrument = 'Enter an instrument symbol.';
    if (!form.timeframe) e.timeframe = 'Select a timeframe.';
    if (info && !info.intervals.includes(form.timeframe)) e.timeframe = `The data provider offers ${info.intervals.join(', ')} for ${info.symbol}.`;
    if (!form.startDate) e.startDate = 'Choose a start date.';
    if (!form.endDate) e.endDate = 'Choose an end date.';
    const intraday = form.timeframe === '15m';
    if (form.startDate && form.endDate && (intraday ? form.startDate > form.endDate : form.startDate >= form.endDate)) {
      e.endDate = intraday ? 'The end date must be on or after the start date.' : 'The end date must be after the start date.';
    }
    if (form.endDate > today()) e.endDate = 'The end date cannot be in the future.';
    if (info?.coverageStart && form.startDate && form.startDate < info.coverageStart) {
      e.startDate = intraday
        ? `15-minute intraday data for ${info.symbol} starts on ${info.coverageStart} (Yahoo Finance ~60-day intraday limit). Choose a later date or switch to Daily (1d).`
        : `Data starts on ${info.coverageStart}.`;
    }
    if (info?.coverageEnd && form.endDate && form.endDate > info.coverageEnd) e.endDate = `Data ends on ${info.coverageEnd}.`;
    if (!(form.initialCapital >= LIMITS.capital.min && form.initialCapital <= LIMITS.capital.max)) e.initialCapital = `Enter an amount from ${LIMITS.capital.min} to ${LIMITS.capital.max}.`;
    if (form.sizingMethod === 'percent_equity' && !(form.sizingValue >= LIMITS.sizingPercent.min && form.sizingValue <= LIMITS.sizingPercent.max)) e.sizingValue = 'Enter a percentage from 1 to 100.';
    if (form.sizingMethod === 'fixed_quantity' && !(form.sizingValue > 0)) e.sizingValue = 'Enter a quantity greater than zero.';
    if (!(form.costBps >= LIMITS.costBps.min && form.costBps <= LIMITS.costBps.max)) e.costBps = 'Enter 0 to 1000 basis points.';
    if (!(form.slippageBps >= LIMITS.slippageBps.min && form.slippageBps <= LIMITS.slippageBps.max)) e.slippageBps = 'Enter 0 to 1000 basis points.';
    return e;
  };

  const openReview = () => {
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length === 0) setReviewOpen(true);
  };

  const buildRequest = (): BacktestRequest => ({
    strategyId: form.strategyId,
    instrument: form.instrument.trim().toUpperCase(),
    market: form.market,
    timeframe: form.timeframe,
    startDate: form.startDate,
    endDate: form.endDate,
    settings: {
      initialCapital: form.initialCapital,
      positionSizing: { method: form.sizingMethod, value: form.sizingValue },
      transactionCostBps: form.costBps,
      slippageBps: form.slippageBps,
      executionTiming: form.timing,
      benchmarkSymbol: form.benchmark.trim() ? form.benchmark.trim().toUpperCase() : null,
    },
  });

  const run = async () => {
    setReviewOpen(false);
    setPhase('running');
    setRunError(null);
    const ctrl = new AbortController();
    abort.current = ctrl;
    try {
      const result = await services.backtests.create(buildRequest(), { signal: ctrl.signal });
      if (result.status === 'failed') {
        setPhase('failed');
        setRunError(result.error ?? 'The backtest failed without a reason from the server.');
        return;
      }
      notify('Backtest completed.', 'success');
      navigate(`/app/backtest/${encodeURIComponent(result.id)}`);
    } catch (e) {
      if (isAbortError(e) || ctrl.signal.aborted) {
        setPhase('cancelled');
        return;
      }
      setPhase('failed');
      setRunError(errorMessage(e));
    }
  };

  const running = phase === 'running';

  if (strategies.loading) return <div role="status" aria-label="Loading strategies" className="space-y-3"><Skeleton className="h-8 w-64" /><Skeleton className="h-72 w-full" /></div>;
  if (strategies.error) return <ErrorState message={strategies.error} onRetry={strategies.reload} title="Strategies could not be loaded" />;

  if (approved.length === 0) {
    return (
      <div>
        <PageHeader title="New Backtest" />
        <div className="rounded-lg border border-line bg-surface">
          <EmptyState title="No approved strategies yet" body="Only approved, valid strategies can be backtested. Create a strategy, review its rules, approve it, and save it first."
            action={<Link to="/app/strategy-builder" className={buttonClass('primary')}>Create Strategy</Link>} />
        </div>
      </div>
    );
  }

  return (
    <div>
      <PageHeader title="New Backtest" description="Choose an approved strategy, a historical period, and the simulation assumptions. You review everything before it runs." />
      <form className="space-y-6" onSubmit={(e) => { e.preventDefault(); openReview(); }} noValidate>
        <fieldset disabled={running} className="space-y-6">
          <Section title="A. Strategy">
            <div className="grid gap-4 p-4 sm:grid-cols-2">
              <Select label="Approved strategy" value={form.strategyId} error={errors.strategyId} onChange={(e) => pickStrategy(e.target.value)}>
                <option value="">Select a strategy</option>
                {approved.map((s) => <option key={s.id} value={s.id}>{s.config.name}</option>)}
              </Select>
              {strategy && (
                <div className="text-sm">
                  <p className="mb-1 font-medium">Rules</p>
                  <ul className="list-disc space-y-0.5 pl-5 text-ink-2">
                    {[...describeGroup(strategy.config.entry).map((l) => `Entry: ${l}`), ...describeGroup(strategy.config.exit).map((l) => `Exit: ${l}`)].map((l, i) => <li key={i}>{l}</li>)}
                  </ul>
                  <Link to={`/app/strategy-builder?id=${encodeURIComponent(strategy.id)}`} className="mt-2 inline-block font-medium text-brand hover:underline">Open strategy details</Link>
                </div>
              )}
            </div>
          </Section>

          <Section title="B. Instrument and market data" description="Availability comes from the connected data provider.">
            <div className="space-y-4 p-4">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <Input label="Instrument" list="instrument-options" value={form.instrument} error={errors.instrument} onChange={(e) => set('instrument', e.target.value.toUpperCase())} hint="Ticker symbol. Suggestions come from the provider's instrument list." autoComplete="off" />
                  <datalist id="instrument-options">{(instruments.data ?? []).map((i) => <option key={i.symbol} value={i.symbol}>{i.name}</option>)}</datalist>
                </div>
                <Select label="Market" value={form.market} onChange={(e) => set('market', e.target.value)}>
                  {[...new Set([...MARKETS, form.market])].map((m) => <option key={m} value={m}>{m}</option>)}
                </Select>
                <Select
                  label="Backtest mode &amp; candle interval"
                  value={form.timeframe}
                  error={errors.timeframe}
                  onChange={(e) => setForm((f) => ({ ...f, timeframe: e.target.value, startDate: '', endDate: '' }))}
                  hint={form.timeframe === '15m' ? 'Intraday mode uses closed 15m candles (Yahoo ~60-day history limit).' : 'Yearly / Daily mode uses 1d candles for multi-month or 1-year backtests.'}
                >
                  {[...new Set([...TIMEFRAMES, form.timeframe])].map((t) => <option key={t} value={t}>{TIMEFRAME_LABELS[t] ?? t}</option>)}
                </Select>
                <Input label="Start date" type="date" value={form.startDate} max={today()} error={errors.startDate} onChange={(e) => set('startDate', e.target.value)} />
                <Input label="End date" type="date" value={form.endDate} max={today()} error={errors.endDate} onChange={(e) => set('endDate', e.target.value)} />
              </div>
              {(instruments.loading || instrumentDetail.loading) && <p role="status" className="text-sm text-ink-2">Loading data availability</p>}
              {instruments.error && <Notice tone="warn" title="Data availability could not be loaded">{instruments.error} You can still enter a symbol, but coverage is not checked here. <button type="button" className="font-medium text-brand underline" onClick={instruments.reload}>Retry</button></Notice>}
              {info && (
                <Notice title="Data availability">
                  <p>Provider: {info.provider}. Intervals: {info.intervals.join(', ')}. Coverage: {formatDate(info.coverageStart)} to {formatDate(info.coverageEnd)}.</p>
                  {info.qualityWarnings.map((w) => <p key={w} className="mt-1 font-medium">Warning: {w}</p>)}
                </Notice>
              )}
              {!info && !instruments.loading && !instruments.error && form.instrument.trim() && (
                <Notice tone="warn" title="Symbol not found in the provider's list">No coverage information is available for {form.instrument.trim().toUpperCase()}. The backend will reject the run if it has no data.</Notice>
              )}
            </div>
          </Section>

          <Section title="C. Simulation settings" description="All assumptions that affect the result are listed here and in the review step.">
            <div className="grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-3">
              <Input label="Initial capital" type="number" min={0} value={show(form.initialCapital)} error={errors.initialCapital} onChange={(e) => set('initialCapital', toNumber(e.target.value))} />
              <Select label="Position-sizing method" value={form.sizingMethod} onChange={(e) => setForm((f) => ({ ...f, sizingMethod: e.target.value as SizingMethod, sizingValue: e.target.value === 'percent_equity' ? 100 : 1 }))}>
                {Object.entries(SIZING_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Select>
              <Input label={form.sizingMethod === 'percent_equity' ? 'Position size (% of equity)' : 'Position size (units)'} type="number" min={0} value={show(form.sizingValue)} error={errors.sizingValue} onChange={(e) => set('sizingValue', toNumber(e.target.value))} />
              <Input label="Transaction cost (basis points per side)" type="number" min={0} value={show(form.costBps)} error={errors.costBps} onChange={(e) => set('costBps', toNumber(e.target.value))} hint="100 basis points equal 1%." />
              <Input label="Slippage (basis points per side)" type="number" min={0} value={show(form.slippageBps)} error={errors.slippageBps} onChange={(e) => set('slippageBps', toNumber(e.target.value))} />
              <Select label="Execution timing" value={form.timing} onChange={(e) => set('timing', e.target.value as ExecutionTiming)} hint="Must match a convention the engine documents.">
                {Object.entries(EXECUTION_TIMING_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Select>
              <Input label="Benchmark symbol (optional)" value={form.benchmark} onChange={(e) => set('benchmark', e.target.value.toUpperCase())} hint="Leave empty if the backend does not support benchmarks." />
            </div>
          </Section>
        </fieldset>

        {phase === 'running' && (
          <Notice title="Running backtest">
            <p>Waiting for the server. Progress is not reported, so no percentage is shown.</p>
            <Button className="mt-2" onClick={() => abort.current?.abort()}>Cancel request</Button>
            <p className="mt-1 text-xs text-ink-2">Cancelling stops this page from waiting. The server may still finish the run.</p>
          </Notice>
        )}
        {phase === 'failed' && <Notice tone="error" title="Backtest failed">{runError} Your settings are unchanged. Adjust them or try again.</Notice>}
        {phase === 'cancelled' && <Notice tone="warn" title="Request cancelled">This page stopped waiting. If the server finished the run, it appears in History.</Notice>}

        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="primary" disabled={running} icon={<Play className="h-4 w-4" aria-hidden />}>{phase === 'failed' ? 'Review and retry' : 'Review and run'}</Button>
          <Link to="/app/dashboard" className={buttonClass('secondary')}>Cancel</Link>
        </div>
      </form>

      <Dialog open={reviewOpen} onClose={() => setReviewOpen(false)} size="lg" title="Review before running" description="Check the strategy and every assumption. Results depend on all of them."
        footer={<><Button onClick={() => setReviewOpen(false)}>Edit settings</Button><Button variant="primary" onClick={() => void run()} icon={<Play className="h-4 w-4" aria-hidden />}>Run backtest</Button></>}>
        {strategy && (
          <div className="space-y-4 text-sm">
            <div>
              <h3>{strategy.config.name}</h3>
              <ul className="mt-1 list-disc space-y-0.5 pl-5">
                {describeGroup(strategy.config.entry).map((l, i) => <li key={`e${i}`}>Entry: {l}</li>)}
                {describeGroup(strategy.config.exit).map((l, i) => <li key={`x${i}`}>Exit: {l}</li>)}
                <li>{strategy.config.stopLoss.enabled ? `Stop-loss ${strategy.config.stopLoss.percent}%` : 'No stop-loss'}; {strategy.config.takeProfit.enabled ? `take-profit ${strategy.config.takeProfit.percent}%` : 'no take-profit'}.</li>
              </ul>
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
              {([
                ['Instrument', `${form.instrument.trim().toUpperCase()} (${form.market})`],
                ['Historical period', `${form.startDate} to ${form.endDate}`],
                ['Timeframe', form.timeframe],
                ['Initial capital', formatCurrency(form.initialCapital, info?.currency)],
                ['Position sizing', `${SIZING_LABELS[form.sizingMethod]}: ${form.sizingValue}${form.sizingMethod === 'percent_equity' ? '%' : ' units'}`],
                ['Transaction cost', `${form.costBps} bps per side`],
                ['Slippage', `${form.slippageBps} bps per side`],
                ['Execution', EXECUTION_TIMING_LABELS[form.timing]],
                ['Benchmark', form.benchmark.trim() ? form.benchmark.trim().toUpperCase() : 'None'],
              ] as const).map(([k, v]) => <div key={k}><dt className="text-xs text-ink-2">{k}</dt><dd className="num font-medium">{v}</dd></div>)}
            </dl>
            <p className="text-xs text-ink-2">The result is a historical simulation calculated by the backtesting engine. It is not a prediction and does not guarantee future performance.</p>
          </div>
        )}
      </Dialog>
    </div>
  );
}
