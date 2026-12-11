import { Info } from 'lucide-react';
import type { BacktestMetrics } from '../../types';
import { NOT_AVAILABLE, TONE_CLASS, formatCurrency, formatInteger, formatNumber, formatPercent, formatSignedCurrency, toneOf } from '../../utils/format';
import { METRIC_DEFINITIONS, type MetricDefinition } from '../../utils/metrics';

export function formatMetric(def: MetricDefinition, value: number | null | undefined, currency: string | null): string {
  if (value === null || value === undefined) return NOT_AVAILABLE;
  switch (def.format) {
    case 'currency': return formatCurrency(value, currency);
    case 'signedCurrency': return formatSignedCurrency(value, currency);
    case 'percent': return formatPercent(value);
    case 'integer': return formatInteger(value);
    case 'ratio': return formatNumber(value, 2);
  }
}

const SIGNED = new Set<keyof BacktestMetrics>(['grossProfit', 'netProfit', 'totalReturnPct', 'maxDrawdownPct', 'benchmarkReturnPct']);

interface Props {
  metrics: BacktestMetrics | null;
  currency: string | null;
  keys: (keyof BacktestMetrics)[];
}

/** Displays only values supplied by the engine. Missing values read "Not available", never zero. */
export function MetricGrid({ metrics, currency, keys }: Props) {
  const defs = keys.map((k) => METRIC_DEFINITIONS.find((d) => d.key === k)).filter((d): d is MetricDefinition => Boolean(d));
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-3 xl:grid-cols-5">
      {defs.map((def) => {
        const value = metrics ? metrics[def.key] : null;
        const missing = value === null || value === undefined;
        const tone = !missing && SIGNED.has(def.key) ? TONE_CLASS[toneOf(value)] : 'text-ink';
        return (
          <div key={def.key} className="bg-surface p-3">
            <dt className="flex items-center gap-1 text-xs text-ink-2">
              {def.label}
              <span title={def.description}><Info className="h-3 w-3" aria-hidden /></span>
              <span className="sr-only">{def.description}</span>
            </dt>
            <dd className={`num mt-1 text-[19px] font-semibold ${missing ? 'text-ink-2 !text-sm !font-normal' : tone}`}>{formatMetric(def, value, currency)}</dd>
          </div>
        );
      })}
    </dl>
  );
}
