import type { Candle, InstrumentInfo, MarketDataStatus } from '../types';
import { expectArray, expectObject, request } from './apiClient';
import type { MarketDataService } from './types';

export const httpMarketDataService: MarketDataService = {
  // Proposed endpoint. Reports whether a provider is configured and when data last loaded.
  async status(o) {
    return expectObject<MarketDataStatus>(await request('/api/market-data/status', { signal: o?.signal }), 'market data status');
  },
  async instruments(query, o) {
    return expectArray<InstrumentInfo>(await request('/api/market-data/instruments', { query: { q: query }, signal: o?.signal }), 'instruments');
  },
  async instrument(symbol, o) {
    return expectObject<InstrumentInfo>(
      await request('/api/market-data/instrument', { query: { symbol, interval: o?.interval }, signal: o?.signal }),
      'instrument',
    );
  },
  async candles(symbol, interval, limit, o) {
    return expectArray<Candle>(
      await request('/api/market-data/candles', {
        query: { symbol, interval, limit, startDate: o?.startDate, endDate: o?.endDate },
        signal: o?.signal,
      }),
      'candles',
    );
  },
};
