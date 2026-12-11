import type { BacktestRun, EquityPoint, Trade } from '../types';
import { expectArray, expectObject, request } from './apiClient';
import type { BacktestService } from './types';

export const httpBacktestService: BacktestService = {
  async create(req, o) {
    return expectObject<BacktestRun>(await request('/api/backtests', { method: 'POST', body: req, signal: o?.signal }), 'backtest');
  },
  async get(id, o) {
    return expectObject<BacktestRun>(await request(`/api/backtests/${encodeURIComponent(id)}`, { signal: o?.signal }), 'backtest');
  },
  async list(o) {
    return expectArray<BacktestRun>(await request('/api/backtests', { signal: o?.signal }), 'backtests');
  },
  async trades(id, o) {
    return expectArray<Trade>(await request(`/api/backtests/${encodeURIComponent(id)}/trades`, { signal: o?.signal }), 'trades');
  },
  async equityCurve(id, o) {
    return expectArray<EquityPoint>(await request(`/api/backtests/${encodeURIComponent(id)}/equity-curve`, { signal: o?.signal }), 'equity curve');
  },
};
