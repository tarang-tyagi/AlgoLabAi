import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { BacktestMetrics } from '../../types';
import { setNumberLocale } from '../../utils/format';
import { MetricGrid } from './MetricGrid';

const metrics: BacktestMetrics = {
  initialCapital: 10000, finalEquity: 11000, grossProfit: 1200, totalCosts: 200, netProfit: 1000, totalReturnPct: 10,
  maxDrawdownPct: -4.5, winRatePct: null, tradeCount: 12, profitFactor: null, benchmarkReturnPct: null,
};

describe('MetricGrid', () => {
  setNumberLocale('en-US');

  it('renders engine values with explicit signs and units', () => {
    render(<MetricGrid metrics={metrics} currency="USD" keys={['netProfit', 'totalReturnPct', 'maxDrawdownPct']} />);
    expect(screen.getByText('+$1,000.00')).toBeInTheDocument();
    expect(screen.getByText('+10.00%')).toBeInTheDocument();
    expect(screen.getByText('-4.50%')).toBeInTheDocument();
  });

  it('shows missing metrics as Not available rather than zero', () => {
    render(<MetricGrid metrics={metrics} currency="USD" keys={['winRatePct', 'profitFactor', 'benchmarkReturnPct']} />);
    expect(screen.getAllByText('Not available')).toHaveLength(3);
    expect(screen.queryByText('0.00%')).not.toBeInTheDocument();
  });

  it('handles a run with no metrics at all', () => {
    render(<MetricGrid metrics={null} currency={null} keys={['netProfit']} />);
    expect(screen.getByText('Not available')).toBeInTheDocument();
  });
});
