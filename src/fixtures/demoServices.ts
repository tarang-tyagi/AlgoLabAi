import type { BacktestRun, EquityPoint, SessionUser, StoredStrategy, Trade } from '../types';
import { ApiError } from '../services/apiClient';
import type { Services } from '../services/types';
import { DEFAULT_PREFERENCES, emptyConfig } from '../utils/constants';
import { newId } from '../utils/strategyDefaults';
import { validateStrategy } from '../utils/validateStrategy';
import { DEMO_COVERAGE, DEMO_INSTRUMENTS, DEMO_PROVIDER, buildDemoRun, demoAssistantReply, demoCandles, parseDescription } from './demoData';

const KEY = 'algolab.demo.v1';
const SESSION_KEY = 'algolab.devSession';

interface Store {
  strategies: StoredStrategy[];
  runs: Record<string, { run: BacktestRun; trades: Trade[]; curve: EquityPoint[] }>;
}

function load(): Store {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as Store;
  } catch {
    /* corrupted or unavailable storage: start empty */
  }
  return { strategies: [], runs: {} };
}

function save(s: Store): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    throw new ApiError(0, 'Demo storage is unavailable or full in this browser.');
  }
}

const find = (s: Store, id: string) => {
  const found = s.strategies.find((x) => x.id === id);
  if (!found) throw new ApiError(404, 'Strategy not found.');
  return found;
};

export function startDemoSession(): void {
  sessionStorage.setItem(SESSION_KEY, '1');
}

const demoUser: SessionUser = { id: 'demo', email: 'demo session', name: 'Demo session' };

export const demoServices: Services = {
  mode: 'demo',
  auth: {
    async me() {
      return sessionStorage.getItem(SESSION_KEY) ? demoUser : null;
    },
    async logout() { sessionStorage.removeItem(SESSION_KEY); },
  },
  strategies: {
    async list() { return load().strategies; },
    async get(id) { return find(load(), id); },
    async create({ config, status }) {
      const s = load();
      const now = new Date().toISOString();
      const item: StoredStrategy = { id: newId(), config, status, version: 1, createdAt: now, updatedAt: now, lastBacktestId: null };
      s.strategies.unshift(item);
      save(s);
      return item;
    },
    async update(id, { config, status }) {
      const s = load();
      const item = find(s, id);
      const changed = JSON.stringify(item.config) !== JSON.stringify(config);
      Object.assign(item, { config, status, updatedAt: new Date().toISOString(), version: changed ? item.version + 1 : item.version });
      save(s);
      return item;
    },
    async remove(id) {
      const s = load();
      find(s, id);
      s.strategies = s.strategies.filter((x) => x.id !== id);
      save(s);
    },
    async validate(config) {
      const issues = validateStrategy(config);
      return { valid: issues.length === 0, issues };
    },
    async generateDraft(description) {
      return parseDescription(description, emptyConfig(DEFAULT_PREFERENCES));
    },
  },
  backtests: {
    async create(req) {
      const s = load();
      const strategy = find(s, req.strategyId);
      if (strategy.status !== 'approved') throw new ApiError(400, 'Only approved strategies can be backtested.');
      const info = DEMO_INSTRUMENTS.find((i) => i.symbol === req.instrument.toUpperCase());
      if (!info) throw new ApiError(400, `No demo data for ${req.instrument}. Available: ${DEMO_INSTRUMENTS.map((i) => i.symbol).join(', ')}.`);
      if (req.startDate < DEMO_COVERAGE.start || req.endDate > DEMO_COVERAGE.end) {
        throw new ApiError(400, `Demo data covers ${DEMO_COVERAGE.start} to ${DEMO_COVERAGE.end}.`);
      }
      const built = buildDemoRun(strategy, { ...req, instrument: info.symbol }, info.currency);
      s.runs[built.run.id] = built;
      strategy.lastBacktestId = built.run.id;
      save(s);
      return built.run;
    },
    async get(id) {
      const r = load().runs[id];
      if (!r) throw new ApiError(404, 'Backtest not found.');
      return r.run;
    },
    async list() {
      return Object.values(load().runs).map((r) => r.run).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
    async trades(id) {
      const r = load().runs[id];
      if (!r) throw new ApiError(404, 'Backtest not found.');
      return r.trades;
    },
    async equityCurve(id) {
      const r = load().runs[id];
      if (!r) throw new ApiError(404, 'Backtest not found.');
      return r.curve;
    },
  },
  marketData: {
    async status() {
      return { connected: false, provider: DEMO_PROVIDER, lastSuccessfulFetch: null, message: 'Demo mode. Synthetic sample data only, no live provider is connected.' };
    },
    async instruments(query) {
      const q = (query ?? '').trim().toLowerCase();
      return DEMO_INSTRUMENTS.filter((i) => !q || i.symbol.toLowerCase().includes(q) || i.name.toLowerCase().includes(q));
    },
    async instrument(symbol) {
      const found = DEMO_INSTRUMENTS.find((i) => i.symbol === symbol.toUpperCase());
      if (!found) throw new ApiError(404, `No demo data for ${symbol}.`);
      return found;
    },
    async candles(symbol, _interval, limit, o) {
      if (!DEMO_INSTRUMENTS.some((i) => i.symbol === symbol)) throw new ApiError(404, `No demo data for ${symbol}.`);
      const all = demoCandles(symbol, limit);
      if (!o?.startDate && !o?.endDate) return all;
      return all.filter((c) => {
        const d = c.timestamp.slice(0, 10);
        return (!o.startDate || d >= o.startDate) && (!o.endDate || d <= o.endDate);
      });
    },
  },
  assistant: {
    async chat(req) {
      return { conversationId: req.conversationId ?? newId(), reply: demoAssistantReply(req.message, Boolean(req.context.strategy)), source: 'demo' };
    },
  },
  health: { async check() { return true; } },
};
