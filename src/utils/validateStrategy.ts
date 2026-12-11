import type { Condition, ConditionGroup, Operand, StrategyConfig, ValidationIssue } from '../types';
import { LIMITS, SYMBOL_PATTERN } from './constants';

const isInt = (n: number) => Number.isInteger(n);
const inRange = (n: number, r: { min: number; max: number }) => Number.isFinite(n) && n >= r.min && n <= r.max;

/**
 * Client-side validation of rule parameters only. It checks ranges and shape, nothing about
 * performance. The backend remains the authority and must validate again.
 */
export function validateStrategy(c: StrategyConfig): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const add = (path: string, message: string) => issues.push({ path, message });

  if (!c.name.trim()) add('name', 'Enter a strategy name.');
  else if (c.name.length > LIMITS.nameMax) add('name', `Use ${LIMITS.nameMax} characters or fewer.`);

  const symbol = c.instrument.trim().toUpperCase();
  if (!symbol) add('instrument', 'Enter an instrument symbol.');
  else if (!SYMBOL_PATTERN.test(symbol)) add('instrument', 'Use letters, numbers, and . - ^ = only (maximum 20 characters).');

  if (!c.market.trim()) add('market', 'Select a market.');
  if (!c.timeframe.trim()) add('timeframe', 'Select a timeframe.');

  validateGroup('entry', c.entry, 'Entry', add);
  validateGroup('exit', c.exit, 'Exit', add);

  for (const key of ['stopLoss', 'takeProfit'] as const) {
    const rule = c[key];
    if (rule.enabled && !inRange(rule.percent, LIMITS.riskPercent)) {
      add(`${key}.percent`, `Enter a percentage between ${LIMITS.riskPercent.min} and ${LIMITS.riskPercent.max}.`);
    }
  }

  const sizing = c.positionSizing;
  if (sizing.method === 'percent_equity' && !inRange(sizing.value, LIMITS.sizingPercent)) {
    add('positionSizing.value', `Enter a percentage between ${LIMITS.sizingPercent.min} and ${LIMITS.sizingPercent.max}.`);
  }
  if (sizing.method === 'fixed_quantity' && !(Number.isFinite(sizing.value) && sizing.value > 0)) {
    add('positionSizing.value', 'Enter a quantity greater than zero.');
  }
  if (!inRange(c.initialCapital, LIMITS.capital)) {
    add('initialCapital', `Enter an amount between ${LIMITS.capital.min.toLocaleString('en-US')} and ${LIMITS.capital.max.toLocaleString('en-US')}.`);
  }
  if (!inRange(c.transactionCostBps, LIMITS.costBps)) {
    add('transactionCostBps', `Enter a value between ${LIMITS.costBps.min} and ${LIMITS.costBps.max} basis points.`);
  }
  return issues;
}

function validateGroup(
  base: 'entry' | 'exit',
  group: ConditionGroup,
  label: string,
  add: (path: string, message: string) => void,
): void {
  if (group.conditions.length === 0) {
    add(`${base}.conditions`, `${label} needs at least one condition.`);
    return;
  }
  group.conditions.forEach((cond, i) => validateCondition(`${base}.conditions.${i}`, cond, add));
}

function validateOperand(path: string, o: Operand, add: (p: string, m: string) => void): void {
  if ((o.kind === 'sma' || o.kind === 'ema') && !(isInt(o.period) && inRange(o.period, LIMITS.maPeriod))) {
    add(`${path}.period`, `Use a whole number from ${LIMITS.maPeriod.min} to ${LIMITS.maPeriod.max}.`);
  }
  if (o.kind === 'rsi' && !(isInt(o.period) && inRange(o.period, LIMITS.rsiPeriod))) {
    add(`${path}.period`, `Use a whole number from ${LIMITS.rsiPeriod.min} to ${LIMITS.rsiPeriod.max}.`);
  }
  if (o.kind === 'value' && !Number.isFinite(o.value)) add(`${path}.value`, 'Enter a number.');
}

function validateCondition(path: string, c: Condition, add: (p: string, m: string) => void): void {
  switch (c.type) {
    case 'compare':
      validateOperand(`${path}.left`, c.left, add);
      validateOperand(`${path}.right`, c.right, add);
      if (c.left.kind === 'value' && c.right.kind === 'value') add(path, 'Compare an indicator or price against something. Two fixed numbers never change.');
      break;
    case 'crossover':
      validateOperand(`${path}.fast`, c.fast, add);
      validateOperand(`${path}.slow`, c.slow, add);
      if (c.fast.kind === c.slow.kind && c.fast.period >= c.slow.period) {
        add(`${path}.fast.period`, 'The fast period must be shorter than the slow period.');
      }
      break;
    case 'rsi_threshold_cross':
      if (!(isInt(c.period) && inRange(c.period, LIMITS.rsiPeriod))) {
        add(`${path}.period`, `Use a whole number from ${LIMITS.rsiPeriod.min} to ${LIMITS.rsiPeriod.max}.`);
      }
      if (!inRange(c.level, LIMITS.rsiLevel)) add(`${path}.level`, 'RSI levels run from 0 to 100.');
      break;
  }
}

export function issueFor(issues: ValidationIssue[], path: string): string | undefined {
  return issues.find((i) => i.path === path)?.message;
}

/** Derived display status. `approved` only counts while the configuration is still valid and unedited. */
export function deriveStatus(opts: { hasConfig: boolean; issues: ValidationIssue[]; approved: boolean }): 'draft' | 'needs_review' | 'approved' | 'invalid' {
  if (!opts.hasConfig) return 'draft';
  if (opts.issues.length > 0) return 'invalid';
  return opts.approved ? 'approved' : 'needs_review';
}
