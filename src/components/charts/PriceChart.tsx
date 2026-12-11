import { useMemo } from 'react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Candle } from '../../types';
import { formatCurrency, formatDate, formatIstDateTime } from '../../utils/format';
import { EmptyState } from '../ui/States';

interface Props {
  data: Candle[];
  currency: string | null;
  intraday?: boolean;
  height?: number;
}

const compactNumber = (v: number) => new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(v);

export function PriceChart({ data, currency, intraday = false, height = 280 }: Props) {
  const fmtTs = intraday ? formatIstDateTime : formatDate;
  const summary = useMemo(() => {
    if (data.length === 0) return '';
    const first = data[0];
    const last = data[data.length - 1];
    const closes = data.map((c) => c.close);
    return `${intraday ? '15-minute' : 'Daily'} close price from ${fmtTs(first.timestamp)} to ${fmtTs(last.timestamp)}. Starts at ${formatCurrency(first.close, currency)}, ends at ${formatCurrency(last.close, currency)}, low ${formatCurrency(Math.min(...closes), currency)}, high ${formatCurrency(Math.max(...closes), currency)}.`;
  }, [data, currency, intraday, fmtTs]);

  if (data.length === 0) {
    return <EmptyState title="No price data in range" body={`No ${intraday ? '15-minute' : 'daily'} trading bars were returned for the selected date range.`} />;
  }

  return (
    <div role="img" aria-label={summary} style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 16, bottom: 8, left: 8 }}>
          <CartesianGrid stroke="rgb(var(--c-line))" strokeDasharray="3 3" />
          <XAxis dataKey="timestamp" tickFormatter={fmtTs} minTickGap={48} tick={{ fontSize: 12, fill: 'rgb(var(--c-ink-2))' }} />
          <YAxis
            tickFormatter={compactNumber}
            width={56}
            domain={['auto', 'auto']}
            tick={{ fontSize: 12, fill: 'rgb(var(--c-ink-2))' }}
            label={{ value: currency ? `Close (${currency})` : 'Close', angle: -90, position: 'insideLeft', fontSize: 12, fill: 'rgb(var(--c-ink-2))' }}
          />
          <Tooltip
            contentStyle={{ backgroundColor: 'rgb(var(--c-surface))', borderColor: 'rgb(var(--c-line))', color: 'rgb(var(--c-ink))' }}
            labelFormatter={(l) => fmtTs(String(l))}
            formatter={(v) => [formatCurrency(Number(v), currency), 'Close']}
          />
          <Area
            type="monotone"
            dataKey="close"
            name="Close"
            stroke="rgb(var(--c-brand))"
            fill="rgb(var(--c-brand))"
            fillOpacity={0.14}
            strokeWidth={2}
            dot={false}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
