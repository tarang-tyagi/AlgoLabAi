import { useMemo, useState } from 'react';
import type { Trade } from '../../types';
import { NOT_AVAILABLE, TONE_CLASS, formatCurrency, formatDate, formatInteger, formatIstDateTime, formatNumber, formatPercent, formatSignedCurrency, toneOf } from '../../utils/format';
import { Button } from '../ui/Button';
import { DataTable, type Column } from '../ui/DataTable';
import { Dialog } from '../ui/Dialog';
import { Select } from '../ui/Field';
import { EmptyState } from '../ui/States';

export function TradesTable({ trades, currency, intraday = false }: { trades: Trade[]; currency: string | null; intraday?: boolean }) {
  const fmtTs = intraday ? formatIstDateTime : formatDate;
  const [side, setSide] = useState<'all' | 'long' | 'short'>('all');
  const [result, setResult] = useState<'all' | 'win' | 'loss'>('all');
  const [selected, setSelected] = useState<Trade | null>(null);

  const rows = useMemo(
    () => trades.filter((t) => (side === 'all' || t.side === side) && (result === 'all' || (result === 'win' ? t.netPnl > 0 : t.netPnl < 0))),
    [trades, side, result],
  );

  const pnl = (v: number) => <span className={TONE_CLASS[toneOf(v)]}>{formatSignedCurrency(v, currency)}</span>;
  const columns: Column<Trade>[] = [
    { key: 'number', header: '#', sortValue: (t) => t.number, render: (t) => t.number },
    { key: 'entryDate', header: 'Entry Date', sortValue: (t) => t.entryDate, render: (t) => fmtTs(t.entryDate) },
    { key: 'exitDate', header: 'Exit Date', sortValue: (t) => t.exitDate, render: (t) => fmtTs(t.exitDate) },
    { key: 'side', header: 'Side', sortValue: (t) => t.side, render: (t) => (t.side === 'long' ? 'Long' : 'Short') },
    { key: 'entryPrice', header: 'Entry Price', align: 'right', sortValue: (t) => t.entryPrice, render: (t) => formatNumber(t.entryPrice) },
    { key: 'exitPrice', header: 'Exit Price', align: 'right', sortValue: (t) => t.exitPrice, render: (t) => formatNumber(t.exitPrice) },
    { key: 'quantity', header: 'Quantity', align: 'right', sortValue: (t) => t.quantity, render: (t) => formatInteger(t.quantity) },
    { key: 'grossPnl', header: 'Gross P&L', align: 'right', sortValue: (t) => t.grossPnl, render: (t) => pnl(t.grossPnl) },
    { key: 'costs', header: 'Costs', align: 'right', sortValue: (t) => t.costs, render: (t) => formatCurrency(t.costs, currency) },
    { key: 'netPnl', header: 'Net P&L', align: 'right', sortValue: (t) => t.netPnl, render: (t) => pnl(t.netPnl) },
    { key: 'returnPct', header: 'Return', align: 'right', sortValue: (t) => t.returnPct, render: (t) => <span className={TONE_CLASS[toneOf(t.returnPct)]}>{formatPercent(t.returnPct)}</span> },
    { key: 'exitReason', header: 'Exit Reason', sortValue: (t) => t.exitReason, render: (t) => t.exitReason ?? NOT_AVAILABLE },
  ];

  if (trades.length === 0) {
    return <EmptyState title="No trades" body="The strategy produced no closed trades in this period. This is a valid result, not an error. Longer periods or looser rules may generate signals." />;
  }

  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-3">
        <Select label="Side" value={side} onChange={(e) => setSide(e.target.value as typeof side)} wrapperClassName="w-36">
          <option value="all">All sides</option><option value="long">Long</option><option value="short">Short</option>
        </Select>
        <Select label="Result" value={result} onChange={(e) => setResult(e.target.value as typeof result)} wrapperClassName="w-40">
          <option value="all">All results</option><option value="win">Winning</option><option value="loss">Losing</option>
        </Select>
      </div>
      <div className="rounded-lg border border-line bg-surface">
        {rows.length === 0 ? (
          <EmptyState title="No trades match these filters" body="Change or reset the filters to see trades." action={<Button onClick={() => { setSide('all'); setResult('all'); }}>Reset filters</Button>} />
        ) : (
          <DataTable caption="Trade history" columns={columns} rows={rows} rowId={(t) => t.id} onRowClick={setSelected} initialSort={{ key: 'number', dir: 'asc' }} pageSize={15} />
        )}
      </div>
      <Dialog open={selected !== null} onClose={() => setSelected(null)} title={selected ? `Trade ${selected.number}` : 'Trade'} description="Values as returned by the simulation engine.">
        {selected && (
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
            {([
              ['Side', selected.side === 'long' ? 'Long' : 'Short'],
              ['Quantity', formatInteger(selected.quantity)],
              ['Entry date', fmtTs(selected.entryDate)],
              ['Exit date', fmtTs(selected.exitDate)],
              ['Entry price', formatNumber(selected.entryPrice)],
              ['Exit price', formatNumber(selected.exitPrice)],
              ['Gross P&L', formatSignedCurrency(selected.grossPnl, currency)],
              ['Costs', formatCurrency(selected.costs, currency)],
              ['Net P&L', formatSignedCurrency(selected.netPnl, currency)],
              ['Return', formatPercent(selected.returnPct)],
              ['Exit reason', selected.exitReason ?? NOT_AVAILABLE],
            ] as const).map(([k, v]) => (
              <div key={k}><dt className="text-xs text-ink-2">{k}</dt><dd className="num font-medium">{v}</dd></div>
            ))}
          </dl>
        )}
      </Dialog>
    </div>
  );
}
