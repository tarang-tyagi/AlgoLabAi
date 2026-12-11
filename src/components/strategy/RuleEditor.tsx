import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { Condition, ConditionGroup, ConditionType, CrossDirection, MovingAverageOperand, Operand, ValidationIssue } from '../../types';
import { COMPARATOR_OPTIONS } from '../../utils/ruleText';
import { defaultCondition } from '../../utils/strategyDefaults';
import { issueFor } from '../../utils/validateStrategy';
import { Button } from '../ui/Button';
import { Input, Select } from '../ui/Field';

const toNumber = (raw: string) => (raw === '' ? NaN : Number(raw));
const show = (n: number) => (Number.isFinite(n) ? n : '');

const CONDITION_LABELS: Record<ConditionType, string> = {
  crossover: 'Moving-average crossover',
  rsi_threshold_cross: 'RSI threshold crossing',
  compare: 'Price or indicator comparison',
};

interface IssueProps { issues: ValidationIssue[]; path: string }

function MaEditor({ value, onChange, label, path, issues }: IssueProps & { value: MovingAverageOperand; onChange: (v: MovingAverageOperand) => void; label: string }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      <Select label={`${label} type`} value={value.kind} onChange={(e) => onChange({ ...value, kind: e.target.value as 'sma' | 'ema' })}>
        <option value="sma">SMA</option><option value="ema">EMA</option>
      </Select>
      <Input label={`${label} period`} type="number" inputMode="numeric" value={show(value.period)} error={issueFor(issues, `${path}.period`)}
        onChange={(e) => onChange({ ...value, period: toNumber(e.target.value) })} />
    </div>
  );
}

function OperandEditor({ value, onChange, label, path, issues }: IssueProps & { value: Operand; onChange: (v: Operand) => void; label: string }) {
  const changeKind = (kind: Operand['kind']) => {
    if (kind === 'price') onChange({ kind, field: 'close' });
    else if (kind === 'sma' || kind === 'ema') onChange({ kind, period: 20 });
    else if (kind === 'rsi') onChange({ kind, period: 14 });
    else onChange({ kind, value: 0 });
  };
  return (
    <div className="grid grid-cols-2 gap-2">
      <Select label={`${label} type`} value={value.kind} onChange={(e) => changeKind(e.target.value as Operand['kind'])}>
        <option value="price">Price</option><option value="sma">SMA</option><option value="ema">EMA</option><option value="rsi">RSI</option><option value="value">Fixed value</option>
      </Select>
      {value.kind === 'price' && (
        <Select label={`${label} price field`} value={value.field} onChange={(e) => onChange({ kind: 'price', field: e.target.value as 'open' | 'high' | 'low' | 'close' })}>
          <option value="close">Close</option><option value="open">Open</option><option value="high">High</option><option value="low">Low</option>
        </Select>
      )}
      {(value.kind === 'sma' || value.kind === 'ema' || value.kind === 'rsi') && (
        <Input label={`${label} period`} type="number" inputMode="numeric" value={show(value.period)} error={issueFor(issues, `${path}.period`)}
          onChange={(e) => onChange({ ...value, period: toNumber(e.target.value) })} />
      )}
      {value.kind === 'value' && (
        <Input label={`${label} value`} type="number" step="any" value={show(value.value)} error={issueFor(issues, `${path}.value`)}
          onChange={(e) => onChange({ kind: 'value', value: toNumber(e.target.value) })} />
      )}
    </div>
  );
}

function DirectionSelect({ value, onChange }: { value: CrossDirection; onChange: (d: CrossDirection) => void }) {
  return (
    <Select label="Direction" value={value} onChange={(e) => onChange(e.target.value as CrossDirection)}>
      <option value="above">Crosses above</option><option value="below">Crosses below</option>
    </Select>
  );
}

function ConditionEditor({ cond, path, issues, onChange, onRemove, onTypeChange }: IssueProps & {
  cond: Condition; onChange: (c: Condition) => void; onRemove: () => void; onTypeChange: (t: ConditionType) => void;
}) {
  return (
    <div className="rounded-md border border-line p-3">
      <div className="mb-3 flex items-end gap-2">
        <Select label="Rule type" value={cond.type} onChange={(e) => onTypeChange(e.target.value as ConditionType)} wrapperClassName="flex-1">
          {(Object.keys(CONDITION_LABELS) as ConditionType[]).map((t) => <option key={t} value={t}>{CONDITION_LABELS[t]}</option>)}
        </Select>
        <Button variant="ghost" onClick={onRemove} aria-label="Remove condition" icon={<Trash2 className="h-4 w-4" aria-hidden />}>Remove</Button>
      </div>
      {issueFor(issues, path) && <p role="alert" className="mb-2 text-xs font-medium text-neg">{issueFor(issues, path)}</p>}
      {cond.type === 'crossover' && (
        <div className="grid gap-3 md:grid-cols-3">
          <MaEditor label="Fast" value={cond.fast} path={`${path}.fast`} issues={issues} onChange={(fast) => onChange({ ...cond, fast })} />
          <DirectionSelect value={cond.direction} onChange={(direction) => onChange({ ...cond, direction })} />
          <MaEditor label="Slow" value={cond.slow} path={`${path}.slow`} issues={issues} onChange={(slow) => onChange({ ...cond, slow })} />
        </div>
      )}
      {cond.type === 'rsi_threshold_cross' && (
        <div className="grid gap-3 sm:grid-cols-3">
          <Input label="RSI period" type="number" inputMode="numeric" value={show(cond.period)} error={issueFor(issues, `${path}.period`)} onChange={(e) => onChange({ ...cond, period: toNumber(e.target.value) })} />
          <DirectionSelect value={cond.direction} onChange={(direction) => onChange({ ...cond, direction })} />
          <Input label="Level (0 to 100)" type="number" step="any" value={show(cond.level)} error={issueFor(issues, `${path}.level`)} onChange={(e) => onChange({ ...cond, level: toNumber(e.target.value) })} />
        </div>
      )}
      {cond.type === 'compare' && (
        <div className="grid gap-3 md:grid-cols-3">
          <OperandEditor label="Left" value={cond.left} path={`${path}.left`} issues={issues} onChange={(left) => onChange({ ...cond, left })} />
          <Select label="Comparison" value={cond.op} onChange={(e) => onChange({ ...cond, op: e.target.value as typeof cond.op })}>
            {COMPARATOR_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </Select>
          <OperandEditor label="Right" value={cond.right} path={`${path}.right`} issues={issues} onChange={(right) => onChange({ ...cond, right })} />
        </div>
      )}
    </div>
  );
}

interface GroupProps {
  title: string;
  base: 'entry' | 'exit';
  group: ConditionGroup;
  issues: ValidationIssue[];
  onChange: (g: ConditionGroup) => void;
}

/** Edits one AND/OR group of supported conditions. Nested groups are not supported yet. */
export function GroupEditor({ title, base, group, issues, onChange }: GroupProps) {
  const [newType, setNewType] = useState<ConditionType>('crossover');
  const groupError = issueFor(issues, `${base}.conditions`);
  const replace = (i: number, c: Condition) => onChange({ ...group, conditions: group.conditions.map((x, j) => (j === i ? c : x)) });

  return (
    <fieldset className="space-y-3">
      <legend className="mb-1 text-[15px] font-semibold">{title}</legend>
      {group.conditions.length > 1 && (
        <Select label="Combine conditions with" value={group.operator} onChange={(e) => onChange({ ...group, operator: e.target.value as 'AND' | 'OR' })} wrapperClassName="max-w-xs">
          <option value="AND">AND (all must be true)</option><option value="OR">OR (any can be true)</option>
        </Select>
      )}
      {group.conditions.map((c, i) => (
        <ConditionEditor key={c.id} cond={c} path={`${base}.conditions.${i}`} issues={issues} onChange={(next) => replace(i, next)}
          onRemove={() => onChange({ ...group, conditions: group.conditions.filter((_, j) => j !== i) })}
          onTypeChange={(t) => replace(i, defaultCondition(t))} />
      ))}
      {groupError && <p role="alert" className="text-xs font-medium text-neg">{groupError}</p>}
      <div className="flex flex-wrap items-end gap-2">
        <Select label="Add a condition" value={newType} onChange={(e) => setNewType(e.target.value as ConditionType)}>
          {(Object.keys(CONDITION_LABELS) as ConditionType[]).map((t) => <option key={t} value={t}>{CONDITION_LABELS[t]}</option>)}
        </Select>
        <Button onClick={() => onChange({ ...group, conditions: [...group.conditions, defaultCondition(newType)] })} icon={<Plus className="h-4 w-4" aria-hidden />}>Add condition</Button>
      </div>
    </fieldset>
  );
}
