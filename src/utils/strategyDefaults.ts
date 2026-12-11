import type { Condition, ConditionType } from '../types';

export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function defaultCondition(type: ConditionType): Condition {
  const id = newId();
  switch (type) {
    case 'crossover':
      return { id, type, fast: { kind: 'sma', period: 20 }, slow: { kind: 'sma', period: 50 }, direction: 'above' };
    case 'rsi_threshold_cross':
      return { id, type, period: 14, level: 30, direction: 'below' };
    case 'compare':
      return { id, type, left: { kind: 'price', field: 'close' }, op: 'gt', right: { kind: 'sma', period: 50 } };
  }
}
