import { describe, expect, it } from 'vitest';
import { NOT_AVAILABLE, formatCurrency, formatDate, formatDateTime, formatPercent, formatSignedCurrency, setNumberLocale } from './format';

describe('format utilities', () => {
  setNumberLocale('en-US');

  it('shows missing values as unavailable, never zero', () => {
    expect(formatPercent(null)).toBe(NOT_AVAILABLE);
    expect(formatCurrency(undefined, 'USD')).toBe(NOT_AVAILABLE);
    expect(formatPercent(Number.NaN)).toBe(NOT_AVAILABLE);
  });

  it('puts an explicit sign on non-zero percentages', () => {
    expect(formatPercent(12.5)).toBe('+12.50%');
    expect(formatPercent(-3)).toBe('-3.00%');
    expect(formatPercent(0)).toBe('0.00%');
  });

  it('formats currency with a code and falls back to a plain number without one', () => {
    expect(formatCurrency(1234.5, 'USD')).toBe('$1,234.50');
    expect(formatCurrency(1234.5, null)).toBe('1,234.50');
    expect(formatSignedCurrency(-10, 'USD')).toBe('-$10.00');
  });

  it('formats dates consistently in UTC', () => {
    expect(formatDate('2023-05-04T10:00:00Z')).toBe('2023-05-04');
    expect(formatDateTime('2023-05-04T10:15:00Z')).toBe('2023-05-04 10:15 UTC');
    expect(formatDate('not a date')).toBe(NOT_AVAILABLE);
  });
});
