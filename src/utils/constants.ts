import type { ExecutionTiming, SizingMethod, StrategyConfig, StrategyType } from '../types';

export const SYMBOL_PATTERN = /^[A-Z0-9][A-Z0-9.\-^=]{0,19}$/;

export const LIMITS = {
  nameMax: 80,
  descriptionMax: 1000,
  maPeriod: { min: 2, max: 500 },
  rsiPeriod: { min: 2, max: 100 },
  rsiLevel: { min: 0, max: 100 },
  riskPercent: { min: 0.1, max: 100 },
  sizingPercent: { min: 1, max: 100 },
  capital: { min: 100, max: 1_000_000_000 },
  costBps: { min: 0, max: 1000 },
  slippageBps: { min: 0, max: 1000 },
} as const;

/** Options below must match what the backend engine supports. Update together with the engine. */
export const MARKETS = ['NASDAQ', 'NYSE', 'NSE', 'BSE', 'LSE'];
export const TIMEFRAMES = ['1d', '15m'];
export const TIMEFRAME_LABELS: Record<string, string> = {
  '1d': 'Yearly / Daily (1d) — 1 candle per trading day',
  '15m': 'Intraday (15m) — 15-minute candles (~60-day Yahoo limit)',
};

export const STRATEGY_TYPE_LABELS: Record<StrategyType, string> = {
  trend_following: 'Trend following',
  mean_reversion: 'Mean reversion',
  momentum: 'Momentum',
  other: 'Other',
};

export const SIZING_LABELS: Record<SizingMethod, string> = {
  percent_equity: 'Percent of equity',
  fixed_quantity: 'Fixed quantity (units)',
};

export const EXECUTION_TIMING_LABELS: Record<ExecutionTiming, string> = {
  next_bar_open: 'Fill at the next bar open after the signal',
  signal_bar_close: 'Fill at the close of the signal bar',
};

export const EXAMPLE_STRATEGIES: { label: string; text: string }[] = [
  {
    label: 'SMA crossover',
    text: 'Buy when the 20-day moving average crosses above the 50-day moving average. Exit when the 20-day average crosses below the 50-day average.',
  },
  {
    label: 'EMA crossover',
    text: 'Enter when the 12-day exponential moving average crosses above the 26-day exponential moving average. Exit when it crosses below.',
  },
  {
    label: 'RSI mean reversion',
    text: 'Buy when the 14-day RSI drops below 30. Sell when the RSI rises above 70.',
  },
];

export const DEFAULT_PREFERENCES = {
  locale: 'en-US' as const,
  defaultMarket: 'NASDAQ',
  defaultTimeframe: '1d',
  defaultCapital: 10000,
  theme: 'light' as const,
};

export function emptyConfig(prefs: { defaultMarket: string; defaultTimeframe: string; defaultCapital: number }): StrategyConfig {
  return {
    name: '',
    description: '',
    instrument: '',
    market: prefs.defaultMarket,
    timeframe: prefs.defaultTimeframe,
    strategyType: 'other',
    entry: { operator: 'AND', conditions: [] },
    exit: { operator: 'AND', conditions: [] },
    stopLoss: { enabled: false, percent: 5 },
    takeProfit: { enabled: false, percent: 10 },
    positionSizing: { method: 'percent_equity', value: 100 },
    initialCapital: prefs.defaultCapital,
    transactionCostBps: 10,
  };
}
