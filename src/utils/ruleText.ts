import type { Comparator, Condition, ConditionGroup, Operand } from '../types';

const COMPARATOR_TEXT: Record<Comparator, string> = {
  gt: 'is greater than',
  gte: 'is greater than or equal to',
  lt: 'is less than',
  lte: 'is less than or equal to',
};

export const COMPARATOR_OPTIONS: { value: Comparator; label: string }[] = [
  { value: 'gt', label: 'is greater than' },
  { value: 'gte', label: 'is at least' },
  { value: 'lt', label: 'is less than' },
  { value: 'lte', label: 'is at most' },
];

export function describeOperand(o: Operand): string {
  switch (o.kind) {
    case 'price':
      return `${o.field} price`;
    case 'sma':
      return `${o.period}-period SMA`;
    case 'ema':
      return `${o.period}-period EMA`;
    case 'rsi':
      return `${o.period}-period RSI`;
    case 'value':
      return String(o.value);
  }
}

export function describeCondition(c: Condition): string {
  switch (c.type) {
    case 'compare': {
      const right = c.right.kind === 'value' ? describeOperand(c.right) : `the ${describeOperand(c.right)}`;
      return `The ${describeOperand(c.left)} ${COMPARATOR_TEXT[c.op]} ${right}.`;
    }
    case 'crossover':
      return `The ${describeOperand(c.fast)} crosses ${c.direction} the ${describeOperand(c.slow)}.`;
    case 'rsi_threshold_cross':
      return `The ${c.period}-period RSI crosses ${c.direction} ${c.level}.`;
  }
}

export function describeGroup(g: ConditionGroup): string[] {
  if (g.conditions.length === 0) return [];
  const lines = g.conditions.map(describeCondition);
  if (lines.length === 1) return lines;
  return [g.operator === 'AND' ? 'All of the following must be true:' : 'Any of the following must be true:', ...lines];
}
