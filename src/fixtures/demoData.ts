/**
 * Demo fixtures. Everything here is synthetic and deterministic. It exists only so the interface can be
 * explored without a backend, and every consumer must label it as illustrative.
 * The run builder below is NOT a backtesting engine: it fabricates a plausible-shaped sample result.
 */
import type {
  BacktestMetrics, BacktestRequest, BacktestRun, Candle, EquityPoint, GenerateDraftResult, InstrumentInfo, StoredStrategy,
  StrategyConfig, Trade,
} from '../types';
import { newId } from '../utils/strategyDefaults';

export const DEMO_PROVIDER = 'Demo sample generator';
export const DEMO_COVERAGE = { start: '2022-01-03', end: '2023-12-29' };
export const DEMO_WARNING = 'Synthetic sample data for demonstration. These are not market prices.';

export function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function hash(str: string): number {
  let h = 2166136261;
  for (const ch of str) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

const base = { provider: DEMO_PROVIDER, intervals: ['1d'], coverageStart: DEMO_COVERAGE.start, coverageEnd: DEMO_COVERAGE.end, qualityWarnings: [DEMO_WARNING] };

export const DEMO_INSTRUMENTS: InstrumentInfo[] = [
  { ...base, symbol: 'AAPL', name: 'Sample series A (labelled AAPL)', market: 'NASDAQ', currency: 'USD' },
  { ...base, symbol: 'MSFT', name: 'Sample series B (labelled MSFT)', market: 'NASDAQ', currency: 'USD' },
  { ...base, symbol: 'SPY', name: 'Sample series C (labelled SPY)', market: 'NYSE', currency: 'USD' },
  { ...base, symbol: 'RELIANCE.NS', name: 'Sample series D (labelled RELIANCE.NS)', market: 'NSE', currency: 'INR' },
];

export function demoCandles(symbol: string, limit: number): Candle[] {
  const rand = seeded(hash(symbol));
  let price = 100;
  const out: Candle[] = [];
  const d = new Date(`${DEMO_COVERAGE.start}T00:00:00Z`);
  const end = new Date(`${DEMO_COVERAGE.end}T00:00:00Z`);
  while (d <= end) {
    const day = d.getUTCDay();
    if (day !== 0 && day !== 6) {
      const open = price;
      const close = open * (1 + (rand() - 0.48) * 0.03);
      const high = Math.max(open, close) * (1 + rand() * 0.008);
      const low = Math.min(open, close) * (1 - rand() * 0.008);
      out.push({ timestamp: d.toISOString(), open: r2(open), high: r2(high), low: r2(low), close: r2(close), volume: Math.floor(1_000_000 + rand() * 5_000_000) });
      price = close;
    }
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out.slice(-limit);
}

export function buildDemoRun(strategy: StoredStrategy, req: BacktestRequest, currency: string | null): { run: BacktestRun; trades: Trade[]; curve: EquityPoint[] } {
  const id = newId();
  const rand = seeded(hash(`${strategy.id}|${req.instrument}|${req.startDate}|${req.endDate}`));
  const s = req.settings;
  const start = Date.parse(`${req.startDate}T00:00:00Z`);
  const end = Date.parse(`${req.endDate}T00:00:00Z`);
  const span = end - start;
  const count = 8;

  const trades: Trade[] = [];
  let equity = s.initialCapital;
  for (let i = 0; i < count; i += 1) {
    const entryPrice = r2(100 * (1 + 0.02 * i + rand() * 0.05));
    const exitPrice = r2(entryPrice * (1 + (rand() - 0.42) * 0.1));
    const qty = s.positionSizing.method === 'fixed_quantity' ? s.positionSizing.value : Math.max(1, Math.floor((equity * s.positionSizing.value) / 100 / entryPrice));
    const gross = r2((exitPrice - entryPrice) * qty);
    const costs = r2(((entryPrice + exitPrice) * qty * (s.transactionCostBps + s.slippageBps)) / 10000);
    const net = r2(gross - costs);
    equity += net;
    trades.push({
      id: `${id}-t${i + 1}`,
      number: i + 1,
      entryDate: new Date(start + (span * (i + 0.1)) / count).toISOString(),
      exitDate: new Date(start + (span * (i + 0.6)) / count).toISOString(),
      side: 'long',
      entryPrice,
      exitPrice,
      quantity: qty,
      grossPnl: gross,
      costs,
      netPnl: net,
      returnPct: r2((net / (entryPrice * qty)) * 100),
      exitReason: 'Exit rule signal',
    });
  }

  const curve: EquityPoint[] = [];
  const week = 7 * 86_400_000;
  let peak = s.initialCapital;
  let bench = s.initialCapital;
  for (let t = start; t <= end; t += week) {
    const realised = trades.filter((tr) => Date.parse(tr.exitDate) <= t).reduce((sum, tr) => sum + tr.netPnl, 0);
    const eq = r2(s.initialCapital + realised);
    peak = Math.max(peak, eq);
    bench = bench * (1 + (rand() - 0.47) * 0.02);
    curve.push({
      date: new Date(t).toISOString(),
      equity: eq,
      benchmarkEquity: s.benchmarkSymbol ? r2(bench) : null,
      drawdownPct: r2(((eq - peak) / peak) * 100),
    });
  }

  const wins = trades.filter((t) => t.netPnl > 0);
  const losses = trades.filter((t) => t.netPnl < 0);
  const winSum = wins.reduce((a, t) => a + t.netPnl, 0);
  const lossSum = Math.abs(losses.reduce((a, t) => a + t.netPnl, 0));
  const gross = r2(trades.reduce((a, t) => a + t.grossPnl, 0));
  const costs = r2(trades.reduce((a, t) => a + t.costs, 0));
  const net = r2(gross - costs);
  const metrics: BacktestMetrics = {
    initialCapital: s.initialCapital,
    finalEquity: r2(s.initialCapital + net),
    grossProfit: gross,
    totalCosts: costs,
    netProfit: net,
    totalReturnPct: r2((net / s.initialCapital) * 100),
    maxDrawdownPct: Math.min(0, ...curve.map((p) => p.drawdownPct ?? 0)),
    winRatePct: r2((wins.length / count) * 100),
    tradeCount: count,
    profitFactor: lossSum > 0 ? r2(winSum / lossSum) : null,
    benchmarkReturnPct: s.benchmarkSymbol ? r2(((bench - s.initialCapital) / s.initialCapital) * 100) : null,
  };

  const run: BacktestRun = {
    id,
    strategyId: strategy.id,
    strategyName: strategy.config.name,
    config: strategy.config,
    settings: s,
    instrument: req.instrument,
    market: req.market,
    timeframe: req.timeframe,
    startDate: req.startDate,
    endDate: req.endDate,
    status: 'completed',
    error: null,
    createdAt: new Date().toISOString(),
    currency,
    benchmarkSymbol: s.benchmarkSymbol,
    dataProvider: DEMO_PROVIDER,
    engineVersion: null,
    illustrative: true,
    metrics,
  };
  return { run, trades, curve };
}

const NOT_ICON = new Set(['RSI', 'SMA', 'EMA', 'AND', 'THE']);

/** Very small pattern matcher standing in for the AI interpretation step in demo mode. */
export function parseDescription(text: string, blank: StrategyConfig): GenerateDraftResult {
  const lower = text.toLowerCase();
  const notes: string[] = [];
  const config: StrategyConfig = { ...blank, description: text.trim() };

  const symbolMatch = [...text.matchAll(/\b(?:on|for)\s+([A-Z]{1,5}(?:\.[A-Z]{1,3})?)\b/g)].find((m) => !NOT_ICON.has(m[1]));
  if (symbolMatch) {
    config.instrument = symbolMatch[1];
    notes.push(`Instrument ${symbolMatch[1]} was read from your description. Confirm it.`);
  } else {
    notes.push('No instrument was found in your description. Enter one before approving.');
  }

  const maRe = /(\d{1,3})[-\s]*(?:day|period|bar)?s?[-\s]*(simple |exponential )?(moving average|average|sma|ema)/g;
  const mas = [...lower.matchAll(maRe)];
  const periods: number[] = [];
  for (const m of mas) if (!periods.includes(Number(m[1]))) periods.push(Number(m[1]));
  const isEma = mas.some((m) => m[2]?.startsWith('exponential') || m[3] === 'ema');

  if (periods.length >= 2 && lower.includes('cross')) {
    const [fast, slow] = periods.slice(0, 2).sort((a, b) => a - b);
    const kind = isEma ? 'ema' : 'sma';
    config.name = `${kind.toUpperCase()} ${fast}/${slow} crossover`;
    config.strategyType = 'trend_following';
    config.entry = { operator: 'AND', conditions: [{ id: newId(), type: 'crossover', fast: { kind, period: fast }, slow: { kind, period: slow }, direction: 'above' }] };
    config.exit = { operator: 'AND', conditions: [{ id: newId(), type: 'crossover', fast: { kind, period: fast }, slow: { kind, period: slow }, direction: 'below' }] };
    notes.push('Entry and exit are mirrored crossovers. Check this matches your intent.');
    return { config, unsupportedReason: null, notes, source: 'demo' };
  }

  if (lower.includes('rsi')) {
    const period = Number(/(\d{1,3})[-\s]*(?:day|period)?\s*rsi/.exec(lower)?.[1] ?? /rsi\s*\((\d+)\)/.exec(lower)?.[1] ?? 14);
    const low = Number(/(?:below|under)\s*(\d{1,3})/.exec(lower)?.[1] ?? 30);
    const high = Number(/(?:above|over)\s*(\d{1,3})/.exec(lower)?.[1] ?? 70);
    config.name = `RSI ${period} mean reversion`;
    config.strategyType = 'mean_reversion';
    config.entry = { operator: 'AND', conditions: [{ id: newId(), type: 'rsi_threshold_cross', period, level: low, direction: 'below' }] };
    config.exit = { operator: 'AND', conditions: [{ id: newId(), type: 'rsi_threshold_cross', period, level: high, direction: 'above' }] };
    notes.push('RSI thresholds were read from your text or defaulted to 30 and 70. Verify them.');
    return { config, unsupportedReason: null, notes, source: 'demo' };
  }

  return {
    config: null,
    unsupportedReason: 'This could not be mapped to supported rules. Supported: SMA or EMA crossovers and RSI threshold crossings, combined with AND/OR. Simplify the description to one of these, or add rules manually in the editor.',
    notes: [],
    source: 'demo',
  };
}

export function demoAssistantReply(message: string, hasStrategy: boolean): string {
  const m = message.toLowerCase();
  if (m.includes('drawdown'))
    return 'Maximum drawdown is the largest peak-to-trough decline in the equity curve during the test period. For example, if equity peaks at 12,000 and later falls to 9,000 before a new high, that decline is 25%. It describes the worst historical loss in that sample, not a limit on future losses.';
  if (m.includes('look-ahead') || m.includes('lookahead'))
    return 'Look-ahead bias happens when a simulation uses information that would not have been available at decision time, such as trading at a bar close using a signal computed from that same close without accounting for fill timing. Checking the execution timing setting under Simulation settings shows which convention a run used.';
  if (m.includes('compare') && m.includes('rsi'))
    return 'Moving-average crossovers react to trends and tend to trade less often, with lag at turning points. RSI threshold rules look for stretched moves and trade more often, and can struggle in strong trends. Neither is better in general. Test both over the same period and costs before comparing.';
  if (m.includes('latest backtest') || m.includes('my backtest'))
    return 'Open a result from History to see its metrics. Read net profit with total costs, then check maximum drawdown and trade count. A handful of trades is too small a sample to trust. In demo mode I cannot read your results directly.';
  if (m.includes('sma') || m.includes('crossover'))
    return `A simple moving average crossover enters when a shorter average rises above a longer one and exits on the opposite cross. ${hasStrategy ? 'Your current draft is open in the builder, check that the fast period is shorter than the slow one.' : 'Use the example selector in the Strategy Builder to start from one.'}`;
  return 'This is a demo response. In demo mode I can only answer a few topics: SMA crossovers, RSI versus moving averages, maximum drawdown, and look-ahead bias. Connect the assistant backend to get full answers.';
}
