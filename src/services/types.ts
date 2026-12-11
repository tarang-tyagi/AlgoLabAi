import type {
  BacktestRequest, BacktestRun, Candle, ChatRequest, ChatResponse, EquityPoint, GenerateDraftResult, InstrumentInfo,
  MarketDataStatus, SessionUser, StoredStrategy, StrategyConfig, StrategyStatus, Trade, ValidationResult,
} from '../types';

type Opts = { signal?: AbortSignal };

export interface AuthService {
  me(o?: Opts): Promise<SessionUser | null>;
  logout(): Promise<void>;
}

export interface StrategyService {
  list(o?: Opts): Promise<StoredStrategy[]>;
  get(id: string, o?: Opts): Promise<StoredStrategy>;
  create(input: { config: StrategyConfig; status: StrategyStatus }): Promise<StoredStrategy>;
  update(id: string, input: { config: StrategyConfig; status: StrategyStatus }): Promise<StoredStrategy>;
  remove(id: string): Promise<void>;
  validate(config: StrategyConfig, o?: Opts): Promise<ValidationResult>;
  generateDraft(description: string, o?: Opts): Promise<GenerateDraftResult>;
}

export interface BacktestService {
  create(req: BacktestRequest, o?: Opts): Promise<BacktestRun>;
  get(id: string, o?: Opts): Promise<BacktestRun>;
  list(o?: Opts): Promise<BacktestRun[]>;
  trades(id: string, o?: Opts): Promise<Trade[]>;
  equityCurve(id: string, o?: Opts): Promise<EquityPoint[]>;
}

export interface MarketDataService {
  status(o?: Opts): Promise<MarketDataStatus>;
  instruments(query?: string, o?: Opts): Promise<InstrumentInfo[]>;
  instrument?(symbol: string, o?: Opts & { interval?: string }): Promise<InstrumentInfo>;
  candles(symbol: string, interval: string, limit: number, o?: Opts & { startDate?: string; endDate?: string }): Promise<Candle[]>;
}

export interface AssistantService {
  chat(req: ChatRequest, o?: Opts): Promise<ChatResponse>;
}

export interface HealthService {
  check(o?: Opts): Promise<boolean>;
}

export interface Services {
  mode: 'demo' | 'api';
  auth: AuthService;
  strategies: StrategyService;
  backtests: BacktestService;
  marketData: MarketDataService;
  assistant: AssistantService;
  health: HealthService;
}
