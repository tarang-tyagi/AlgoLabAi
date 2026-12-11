import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Activity, BarChart3, Bookmark, Bot, FileCheck2, ListChecks, Repeat2, Scale, SlidersHorizontal, Table2 } from 'lucide-react';
import { EquityChart } from '../components/charts/EquityChart';
import { RulePreview } from '../components/strategy/RulePreview';
import { buttonClass } from '../components/ui/Button';
import { buildDemoRun } from '../fixtures/demoData';
import type { BacktestRequest, StoredStrategy, StrategyConfig } from '../types';
import { DEFAULT_PREFERENCES, EXAMPLE_STRATEGIES, emptyConfig } from '../utils/constants';
import { formatDate, formatPercent, formatNumber } from '../utils/format';
import { newId } from '../utils/strategyDefaults';

const STEPS = [
  { title: 'Describe', body: 'Explain your trading idea in plain English.', icon: Bot },
  { title: 'Review', body: 'Inspect and edit the structured rules generated from your description.', icon: ListChecks },
  { title: 'Backtest', body: 'Select historical data and run the strategy through the simulation engine.', icon: Activity },
  { title: 'Analyze', body: 'Review returns, drawdown, trades, and benchmark performance.', icon: BarChart3 },
];

const FEATURES = [
  { title: 'AI Strategy Assistant', body: 'Turns a plain-English description into a structured draft and answers questions about rules and metrics. It does not run backtests or approve anything.', icon: Bot },
  { title: 'Structured Rule Editor', body: 'Edit SMA, EMA, RSI, price comparison, and crossover rules with AND/OR groups. Each parameter is validated.', icon: SlidersHorizontal },
  { title: 'Historical Backtesting', body: 'A deterministic engine simulates the approved rules over the date range and instrument you choose.', icon: Activity },
  { title: 'Performance Analytics', body: 'Total return, maximum drawdown, win rate, profit factor, and costs, each calculated by the engine.', icon: BarChart3 },
  { title: 'Trade-by-Trade Inspection', body: 'Sort and filter every simulated trade with entry, exit, costs, and net result.', icon: Table2 },
  { title: 'Saved Experiments', body: 'Strategies and runs are kept so you can reopen the exact configuration behind any result.', icon: Bookmark },
  { title: 'Benchmark Comparison', body: 'Compare against a benchmark instrument where the backend supplies benchmark data.', icon: Scale },
  { title: 'Reproducible Results', body: 'Each run stores its rules and assumptions so the setup that produced a result can be inspected later.', icon: Repeat2 },
];

function previewData() {
  const config: StrategyConfig = {
    ...emptyConfig(DEFAULT_PREFERENCES), name: 'SMA 20/50 crossover', instrument: 'SPY', strategyType: 'trend_following', description: EXAMPLE_STRATEGIES[0].text,
    entry: { operator: 'AND', conditions: [{ id: newId(), type: 'crossover', fast: { kind: 'sma', period: 20 }, slow: { kind: 'sma', period: 50 }, direction: 'above' }] },
    exit: { operator: 'AND', conditions: [{ id: newId(), type: 'crossover', fast: { kind: 'sma', period: 20 }, slow: { kind: 'sma', period: 50 }, direction: 'below' }] },
  };
  const strategy: StoredStrategy = { id: 'preview', config, status: 'approved', version: 1, createdAt: '', updatedAt: '', lastBacktestId: null };
  const req: BacktestRequest = {
    strategyId: 'preview', instrument: 'SPY', market: 'NYSE', timeframe: '1d', startDate: '2022-01-03', endDate: '2023-12-29',
    settings: { initialCapital: 10000, positionSizing: { method: 'percent_equity', value: 100 }, transactionCostBps: 10, slippageBps: 5, executionTiming: 'next_bar_open', benchmarkSymbol: null },
  };
  return { config, ...buildDemoRun(strategy, req, 'USD') };
}

export default function LandingPage() {
  const preview = useMemo(previewData, []);
  const m = preview.run.metrics;

  return (
    <div>
      <section className="border-b border-line bg-surface">
        <div className="mx-auto max-w-[1200px] px-4 py-14 sm:px-6 lg:py-20">
          <h1 className="max-w-3xl text-[30px] leading-[38px]">Turn trading ideas into testable strategies.</h1>
          <p className="mt-4 max-w-2xl text-[15px] text-ink-2">Describe a rule-based trading strategy in plain English, review its rules, and evaluate its historical performance with a reproducible backtest.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to="/app/strategy-builder" className={buttonClass('primary')}>Build a Strategy</Link>
            <a href="#how-it-works" className={buttonClass('secondary')}>Explore the Workflow</a>
          </div>
          <p className="mt-4 text-sm text-ink-2">AI-assisted strategy creation. Deterministic backtesting. Transparent results.</p>
        </div>
      </section>

      <section id="product" aria-labelledby="preview-title" className="scroll-mt-16 border-b border-line">
        <div className="mx-auto max-w-[1200px] px-4 py-12 sm:px-6">
          <h2 id="preview-title" className="mb-1">Product preview</h2>
          <p className="mb-5 text-sm text-ink-2">The same components used in the application. The data below is illustrative.</p>
          <div className="overflow-hidden rounded-lg border border-line bg-surface">
            <p className="border-b border-warn/40 bg-warn/10 px-4 py-2 text-xs">Illustrative sample. Synthetic data, not market prices and not an investment result.</p>
            <div className="grid gap-px bg-line lg:grid-cols-2">
              <div className="space-y-4 bg-surface p-4">
                <div>
                  <p className="mb-1 text-sm font-medium">Describe your trading strategy</p>
                  <p className="rounded-md border border-line bg-canvas p-3 text-sm text-ink-2">{EXAMPLE_STRATEGIES[0].text}</p>
                </div>
                <div><p className="mb-2 text-sm font-medium">Generated rule summary</p><RulePreview config={preview.config} /></div>
                <div><p className="text-sm font-medium">Historical date range</p><p className="num text-sm text-ink-2">{formatDate(preview.run.startDate)} to {formatDate(preview.run.endDate)}</p></div>
              </div>
              <div className="space-y-4 bg-surface p-4">
                <div><p className="mb-2 text-sm font-medium">Equity curve (illustrative)</p><EquityChart data={preview.curve} currency="USD" compact height={220} /></div>
                <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                  <div><dt className="text-xs text-ink-2">Total return</dt><dd className="num font-semibold">{formatPercent(m?.totalReturnPct)}</dd></div>
                  <div><dt className="text-xs text-ink-2">Max drawdown</dt><dd className="num font-semibold">{formatPercent(m?.maxDrawdownPct)}</dd></div>
                  <div><dt className="text-xs text-ink-2">Trades</dt><dd className="num font-semibold">{formatNumber(m?.tradeCount, 0)}</dd></div>
                  <div><dt className="text-xs text-ink-2">Win rate</dt><dd className="num font-semibold">{formatPercent(m?.winRatePct, false)}</dd></div>
                </dl>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="how-it-works" aria-labelledby="how-title" className="scroll-mt-16 border-b border-line bg-surface">
        <div className="mx-auto max-w-[1200px] px-4 py-12 sm:px-6">
          <h2 id="how-title" className="mb-6">How it works</h2>
          <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s, i) => (
              <li key={s.title} className="rounded-lg border border-line p-4">
                <p className="flex items-center gap-2 text-sm font-semibold"><s.icon className="h-4 w-4 text-brand" aria-hidden />Step {i + 1}: {s.title}</p>
                <p className="mt-2 text-sm text-ink-2">{s.body}</p>
              </li>
            ))}
          </ol>
          <p className="mt-5 max-w-3xl text-sm text-ink-2">AI helps interpret your description into rules. It does not calculate official results. The backtesting engine does, from historical data and documented simulation rules.</p>
        </div>
      </section>

      <section id="features" aria-labelledby="features-title" className="scroll-mt-16 border-b border-line">
        <div className="mx-auto max-w-[1200px] px-4 py-12 sm:px-6">
          <h2 id="features-title" className="mb-6">Features</h2>
          <dl className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
            {FEATURES.map((f) => (
              <div key={f.title} className="flex gap-3">
                <f.icon className="mt-0.5 h-5 w-5 shrink-0 text-brand" aria-hidden />
                <div><dt className="font-semibold">{f.title}</dt><dd className="mt-0.5 text-sm text-ink-2">{f.body}</dd></div>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section aria-labelledby="responsible-title" className="bg-tint">
        <div className="mx-auto max-w-[1200px] px-4 py-12 sm:px-6">
          <h2 id="responsible-title" className="mb-2 flex items-center gap-2"><FileCheck2 className="h-5 w-5" aria-hidden />Responsible use</h2>
          <p className="max-w-3xl text-sm">Historical backtests are simulations, not predictions. Results depend on data quality, strategy assumptions, execution timing, and transaction costs. A profitable historical result does not guarantee future performance.</p>
          <p className="mt-3 text-sm"><Link to="/privacy" className="font-medium text-brand underline">Privacy Policy</Link> and <Link to="/terms" className="font-medium text-brand underline">Terms and Conditions</Link></p>
        </div>
      </section>
    </div>
  );
}
