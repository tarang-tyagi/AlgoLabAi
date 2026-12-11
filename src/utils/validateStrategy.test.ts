import { describe, expect, it } from 'vitest';
import type { Condition, StrategyConfig } from '../types';
import { DEFAULT_PREFERENCES, emptyConfig } from './constants';
import { defaultCondition } from './strategyDefaults';
import { deriveStatus, issueFor, validateStrategy } from './validateStrategy';

function validConfig(): StrategyConfig {
  const exitCond = defaultCondition('crossover') as Extract<Condition, { type: 'crossover' }>;
  return {
    ...emptyConfig(DEFAULT_PREFERENCES),
    name: 'SMA 20/50',
    instrument: 'SPY',
    entry: { operator: 'AND', conditions: [defaultCondition('crossover')] },
    exit: { operator: 'AND', conditions: [{ ...exitCond, direction: 'below' }] },
  };
}

describe('validateStrategy', () => {
  it('accepts a complete crossover strategy', () => {
    expect(validateStrategy(validConfig())).toEqual([]);
  });

  it('rejects a missing name and instrument with field-level messages', () => {
    const issues = validateStrategy({ ...validConfig(), name: ' ', instrument: '' });
    expect(issueFor(issues, 'name')).toBeDefined();
    expect(issueFor(issues, 'instrument')).toBeDefined();
  });

  it('requires entry and exit conditions', () => {
    const issues = validateStrategy({ ...validConfig(), entry: { operator: 'AND', conditions: [] } });
    expect(issueFor(issues, 'entry.conditions')).toMatch(/at least one/i);
  });

  it('rejects a fast period that is not shorter than the slow period', () => {
    const cfg = validConfig();
    const cond = defaultCondition('crossover');
    if (cond.type !== 'crossover') throw new Error('unexpected type');
    cfg.entry = { operator: 'AND', conditions: [{ ...cond, fast: { kind: 'sma', period: 50 }, slow: { kind: 'sma', period: 20 } }] };
    expect(issueFor(validateStrategy(cfg), 'entry.conditions.0.fast.period')).toMatch(/shorter/i);
  });

  it('rejects out-of-range and fractional periods', () => {
    const cfg = validConfig();
    const cond = defaultCondition('rsi_threshold_cross');
    if (cond.type !== 'rsi_threshold_cross') throw new Error('unexpected type');
    cfg.entry = { operator: 'AND', conditions: [{ ...cond, period: 1.5, level: 150 }] };
    const issues = validateStrategy(cfg);
    expect(issueFor(issues, 'entry.conditions.0.period')).toBeDefined();
    expect(issueFor(issues, 'entry.conditions.0.level')).toBeDefined();
  });

  it('allows stop-loss and take-profit to be absent but validates them when enabled', () => {
    expect(validateStrategy({ ...validConfig(), stopLoss: { enabled: false, percent: NaN } })).toEqual([]);
    const issues = validateStrategy({ ...validConfig(), stopLoss: { enabled: true, percent: 0 } });
    expect(issueFor(issues, 'stopLoss.percent')).toBeDefined();
  });
});

describe('deriveStatus', () => {
  it('is draft with no configuration', () => {
    expect(deriveStatus({ hasConfig: false, issues: [], approved: false })).toBe('draft');
  });
  it('is invalid whenever issues exist, even if approved was set earlier', () => {
    expect(deriveStatus({ hasConfig: true, issues: [{ path: 'name', message: 'x' }], approved: true })).toBe('invalid');
  });
  it('requires explicit approval to reach approved', () => {
    expect(deriveStatus({ hasConfig: true, issues: [], approved: false })).toBe('needs_review');
    expect(deriveStatus({ hasConfig: true, issues: [], approved: true })).toBe('approved');
  });
});
