import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FlaskConical } from 'lucide-react';
import { PriceChart } from '../components/charts/PriceChart';
import { buttonClass } from '../components/ui/Button';
import { DataTable, type Column } from '../components/ui/DataTable';
import { Input, Select } from '../components/ui/Field';
import { PageHeader, Section } from '../components/ui/PageHeader';
import { EmptyState, ErrorState, Notice, Skeleton, TableSkeleton } from '../components/ui/States';
import { usePageContext } from '../context/AssistantContext';
import { dataLabel, useConnection } from '../context/ConnectionContext';
import { useAsync } from '../hooks/useAsync';
import { useDebounced } from '../hooks/useDebounced';
import { services } from '../services';
import type { Candle, InstrumentInfo } from '../types';
import { TIMEFRAME_LABELS, TIMEFRAMES } from '../utils/constants';
import { formatDate, formatDateTime, formatInteger, formatIstDateTime, formatNumber } from '../utils/format';

const MAX_CHART_CANDLES = 5000;

function subtractOneYear(isoDate: string): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return isoDate;
  d.setUTCFullYear(d.getUTCFullYear() - 1);
  return d.toISOString().slice(0, 10);
}

export default function MarketDataPage() {
  const conn = useConnection();
  usePageContext('market-data');
  const [query, setQuery] = useState('');
  const debounced = useDebounced(query);
  const [selected, setSelected] = useState<InstrumentInfo | null>(null);
  const [interval, setInterval] = useState('1d');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const list = useAsync((signal) => services.marketData.instruments(debounced, { signal }), [debounced]);

  const details = useAsync<InstrumentInfo | null>(
    (signal) => {
      if (!selected) return Promise.resolve(null);
      if (services.marketData.instrument) {
        return services.marketData.instrument(selected.symbol, { signal, interval });
      }
      return Promise.resolve(selected);
    },
    [selected?.symbol, interval],
  );

  const activeInfo = details.data ?? selected;

  useEffect(() => {
    if (!details.data) return;
    const covEnd = details.data.coverageEnd ?? '';
    const covStart = details.data.coverageStart ?? '';
    if (covEnd) {
      if (interval === '15m') {
        setEndDate(covEnd);
        setStartDate(covStart || covEnd);
      } else {
        const oneYearAgo = subtractOneYear(covEnd);
        setEndDate(covEnd);
        setStartDate(covStart && oneYearAgo < covStart ? covStart : oneYearAgo);
      }
    }
  }, [details.data?.symbol, details.data?.coverageStart, details.data?.coverageEnd, interval]);

  const dateRangeValid = !startDate || !endDate || startDate <= endDate;

  const candles = useAsync<Candle[]>(
    (signal) => {
      if (!activeInfo || !interval || !dateRangeValid) return Promise.resolve([]);
      return services.marketData.candles(activeInfo.symbol, interval, MAX_CHART_CANDLES, {
        signal,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      });
    },
    [activeInfo?.symbol, interval, startDate, endDate, dateRangeValid],
  );

  const intraday = interval === '15m';
  const candleCols: Column<Candle>[] = [
    { key: 'ts', header: intraday ? 'Timestamp (IST)' : 'Date', render: (c) => (intraday ? formatIstDateTime(c.timestamp) : formatDate(c.timestamp)) },
    { key: 'o', header: 'Open', align: 'right', render: (c) => formatNumber(c.open) },
    { key: 'h', header: 'High', align: 'right', render: (c) => formatNumber(c.high) },
    { key: 'l', header: 'Low', align: 'right', render: (c) => formatNumber(c.low) },
    { key: 'c', header: 'Close', align: 'right', render: (c) => formatNumber(c.close) },
    { key: 'v', header: 'Volume', align: 'right', render: (c) => formatInteger(c.volume) },
  ];
  const listCols: Column<InstrumentInfo>[] = [
    { key: 'sym', header: 'Symbol', sortValue: (i) => i.symbol, render: (i) => <span className="font-medium">{i.symbol}</span> },
    { key: 'name', header: 'Name', sortValue: (i) => i.name, render: (i) => i.name },
    { key: 'mkt', header: 'Market', sortValue: (i) => i.market, render: (i) => i.market },
    { key: 'int', header: 'Intervals', render: (i) => i.intervals.join(', ') },
    {
      key: 'cov',
      header: 'Latest available',
      render: (i) => (i.coverageEnd ? formatDate(i.coverageEnd) : 'Select to load'),
    },
  ];

  const d = conn.data;
  const backtestHref = activeInfo
    ? `/app/backtest/new?instrument=${encodeURIComponent(activeInfo.symbol)}&market=${encodeURIComponent(activeInfo.market)}&timeframe=${encodeURIComponent(interval)}${startDate ? `&startDate=${encodeURIComponent(startDate)}` : ''}${endDate ? `&endDate=${encodeURIComponent(endDate)}` : ''}`
    : '/app/backtest/new';

  return (
    <div>
      <PageHeader title="Market Data" description="Search NSE-listed stocks by symbol or company name, inspect daily (1d) or 15-minute intraday (15m) prices, and launch a backtest on the same data." />
      <div className="mb-6 space-y-3">
        {conn.mode === 'demo' && <Notice tone="warn" title="Synthetic sample data">Demo mode generates deterministic sample candles. They are not real prices and no provider is connected.</Notice>}
        {conn.mode === 'api' && conn.dataError && <Notice tone="error" title="Provider status could not be loaded">{conn.dataError} <button type="button" className="font-medium text-brand underline" onClick={conn.recheck}>Retry</button></Notice>}
        {conn.mode === 'api' && d && !d.connected && <Notice tone="warn" title="No market data provider is connected">{d.message ?? 'Configure a provider on the backend.'} Backtests and data inspection are unavailable until one is configured.</Notice>}
        <dl className="grid gap-px overflow-hidden rounded-lg border border-line bg-line text-sm sm:grid-cols-3">
          <div className="bg-surface p-3"><dt className="text-xs text-ink-2">Data source</dt><dd className="font-medium">{d?.provider ?? 'Not available'}</dd></div>
          <div className="bg-surface p-3"><dt className="text-xs text-ink-2">Connection</dt><dd className="font-medium">{dataLabel(conn)}</dd></div>
          <div className="bg-surface p-3"><dt className="text-xs text-ink-2">Last successful fetch</dt><dd className="font-medium">{d?.lastSuccessfulFetch ? formatDateTime(d.lastSuccessfulFetch) : 'Not available'}</dd></div>
        </dl>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Section title="Search NSE stocks">
          <div className="border-b border-line p-4">
            <Input
              label="Search by symbol or company name"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="e.g. RELIANCE, TCS, Infosys"
            />
          </div>
          {list.loading ? <TableSkeleton label="Searching instruments" /> : list.error ? <ErrorState message={list.error} onRetry={list.reload} title="Instruments could not be loaded" /> : (list.data ?? []).length === 0 ? (
            <EmptyState title="No instruments found" body={query ? 'No NSE stock matches this search.' : 'The provider returned no instruments.'} />
          ) : (
            <DataTable caption="Supported instruments" columns={listCols} rows={list.data ?? []} rowId={(i) => i.symbol} onRowClick={(row) => { setSelected(row); setStartDate(''); setEndDate(''); }} pageSize={15} />
          )}
        </Section>

        <Section
          title={activeInfo ? `${activeInfo.symbol} (${activeInfo.market})` : 'Stock details & chart'}
          actions={
            activeInfo && (
              <Link to={backtestHref} className={buttonClass('primary', 'sm')}>
                <FlaskConical className="h-4 w-4" aria-hidden />
                Backtest this stock
              </Link>
            )
          }
        >
          {!selected ? (
            <EmptyState title="Select an instrument" body="Choose a stock from the list to view its daily price chart, coverage, and latest completed trading day." />
          ) : details.loading ? (
            <div className="space-y-3 p-4">
              <Skeleton className="h-6 w-48" />
              <Skeleton className="h-64 w-full" />
            </div>
          ) : details.error ? (
            <div className="p-4"><ErrorState message={details.error} onRetry={details.reload} title="Stock data could not be loaded" /></div>
          ) : activeInfo ? (
            <div className="space-y-4 p-4">
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <div><dt className="text-xs text-ink-2">Company</dt><dd className="font-medium">{activeInfo.name}</dd></div>
                <div><dt className="text-xs text-ink-2">Data source</dt><dd className="font-medium">{activeInfo.provider}</dd></div>
                <div><dt className="text-xs text-ink-2">Full coverage</dt><dd className="num font-medium">{formatDate(activeInfo.coverageStart)} to {formatDate(activeInfo.coverageEnd)}</dd></div>
                <div><dt className="text-xs text-ink-2">Latest date available</dt><dd className="num font-medium">{formatDate(activeInfo.coverageEnd)}</dd></div>
              </dl>

              <div className="grid gap-3 rounded-lg border border-line bg-canvas/50 p-3 sm:grid-cols-3">
                <Select
                  label="Candle interval"
                  value={interval}
                  onChange={(e) => { setInterval(e.target.value); setStartDate(''); setEndDate(''); }}
                >
                  {TIMEFRAMES.map((t) => <option key={t} value={t}>{TIMEFRAME_LABELS[t] ?? t}</option>)}
                </Select>
                <Input
                  label="Start date"
                  type="date"
                  value={startDate}
                  min={activeInfo.coverageStart ?? undefined}
                  max={endDate || activeInfo.coverageEnd || undefined}
                  onChange={(e) => setStartDate(e.target.value)}
                />
                <Input
                  label="End date"
                  type="date"
                  value={endDate}
                  min={startDate || activeInfo.coverageStart || undefined}
                  max={activeInfo.coverageEnd ?? undefined}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </div>

              {!dateRangeValid && (
                <Notice tone="error" title="Invalid date range">Start date must be on or before end date.</Notice>
              )}

              {activeInfo.qualityWarnings.length > 0 && (
                <Notice tone="info" title="Source & data notes">
                  <ul className="list-disc pl-4">{activeInfo.qualityWarnings.map((w) => <li key={w}>{w}</li>)}</ul>
                </Notice>
              )}

              <div>
                <h3 className="mb-2">{intraday ? '15-minute close price (15m)' : 'Daily close price (1d)'}</h3>
                {candles.loading ? (
                  <Skeleton className="h-[280px] w-full" />
                ) : candles.error ? (
                  <ErrorState message={candles.error} onRetry={candles.reload} title="Price data could not be loaded" />
                ) : (
                  <PriceChart data={candles.data ?? []} currency={activeInfo.currency} intraday={intraday} />
                )}
              </div>

              <div>
                <h3 className="mb-2">{intraday ? '15-minute' : 'Daily'} OHLCV bars ({(candles.data ?? []).length} bars)</h3>
                {candles.loading ? (
                  <TableSkeleton rows={4} label="Loading candles" />
                ) : candles.error ? null : (candles.data ?? []).length === 0 ? (
                  <EmptyState title="No candles returned" body="No completed trading days were returned for this range." />
                ) : (
                  <div className="rounded-lg border border-line">
                    <DataTable caption="Daily price bars" columns={candleCols} rows={[...(candles.data ?? [])].reverse()} rowId={(c) => c.timestamp} pageSize={10} />
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </Section>
      </div>
    </div>
  );
}
