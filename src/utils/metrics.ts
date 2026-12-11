import type { BacktestMetrics } from '../types';

export type MetricFormat = 'currency' | 'signedCurrency' | 'percent' | 'integer' | 'ratio';

export interface MetricDefinition {
  key: keyof BacktestMetrics;
  label: string;
  format: MetricFormat;
  description: string;
}

export const METRIC_DEFINITIONS: MetricDefinition[] = [
  { key: 'initialCapital', label: 'Initial Capital', format: 'currency', description: 'The starting account value used for the simulation.' },
  { key: 'finalEquity', label: 'Final Equity', format: 'currency', description: 'Simulated account value at the end of the test period, after costs.' },
  { key: 'grossProfit', label: 'Gross P&L', format: 'signedCurrency', description: 'Total profit or loss from closed trades before transaction costs and slippage.' },
  { key: 'totalCosts', label: 'Total Costs', format: 'currency', description: 'Transaction costs and slippage charged across all trades.' },
  { key: 'netProfit', label: 'Net Profit or Loss', format: 'signedCurrency', description: 'Gross P&L minus costs. This is the figure the equity curve reflects.' },
  { key: 'totalReturnPct', label: 'Total Return', format: 'percent', description: 'Net profit or loss as a percentage of initial capital over the test period. It is not annualised.' },
  { key: 'maxDrawdownPct', label: 'Maximum Drawdown', format: 'percent', description: 'The largest peak-to-trough decline in the equity curve during the selected period.' },
  { key: 'winRatePct', label: 'Win Rate', format: 'percent', description: 'Share of closed trades with a positive net result. A high win rate does not by itself indicate a good strategy, because loss size matters too.' },
  { key: 'tradeCount', label: 'Number of Trades', format: 'integer', description: 'Closed trades in the simulation. Small samples make every other metric unreliable.' },
  { key: 'profitFactor', label: 'Profit Factor', format: 'ratio', description: 'Gross winning amounts divided by gross losing amounts. Values above 1 mean winners outweighed losers in this sample.' },
  { key: 'benchmarkReturnPct', label: 'Benchmark Return', format: 'percent', description: 'Return of the selected benchmark instrument over the same period. Shown only when the engine supplies it.' },
];

export const KEY_METRIC_KEYS: (keyof BacktestMetrics)[] = [
  'initialCapital', 'finalEquity', 'netProfit', 'totalReturnPct', 'maxDrawdownPct', 'winRatePct', 'tradeCount', 'profitFactor', 'benchmarkReturnPct',
];
