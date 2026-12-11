export type PriceField = 'open' | 'high' | 'low' | 'close';

export type Operand =
  | { kind: 'price'; field: PriceField }
  | { kind: 'sma'; period: number }
  | { kind: 'ema'; period: number }
  | { kind: 'rsi'; period: number }
  | { kind: 'value'; value: number };

export type MovingAverageOperand = Extract<Operand, { kind: 'sma' | 'ema' }>;
export type Comparator = 'gt' | 'gte' | 'lt' | 'lte';
export type CrossDirection = 'above' | 'below';

export type Condition =
  | { id: string; type: 'compare'; left: Operand; op: Comparator; right: Operand }
  | { id: string; type: 'crossover'; fast: MovingAverageOperand; slow: MovingAverageOperand; direction: CrossDirection }
  | { id: string; type: 'rsi_threshold_cross'; period: number; level: number; direction: CrossDirection };

export type ConditionType = Condition['type'];

/** One level of AND/OR grouping. Nested groups are not supported by this version of the rule set. */
export interface ConditionGroup {
  operator: 'AND' | 'OR';
  conditions: Condition[];
}

export interface OptionalRule {
  enabled: boolean;
  percent: number;
}

export type StrategyType = 'trend_following' | 'mean_reversion' | 'momentum' | 'other';
export type SizingMethod = 'percent_equity' | 'fixed_quantity';

export interface StrategyConfig {
  name: string;
  description: string;
  instrument: string;
  market: string;
  timeframe: string;
  strategyType: StrategyType;
  entry: ConditionGroup;
  exit: ConditionGroup;
  stopLoss: OptionalRule;
  takeProfit: OptionalRule;
  positionSizing: { method: SizingMethod; value: number };
  initialCapital: number;
  transactionCostBps: number;
}

export type StrategyStatus = 'draft' | 'needs_review' | 'approved' | 'invalid';

export interface StoredStrategy {
  id: string;
  config: StrategyConfig;
  status: StrategyStatus;
  version: number;
  createdAt: string;
  updatedAt: string;
  lastBacktestId: string | null;
}

export interface ValidationIssue {
  /** Dot path into StrategyConfig, for example "entry.conditions.0.fast.period". */
  path: string;
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  issues: ValidationIssue[];
}

export interface GenerateDraftResult {
  config: StrategyConfig | null;
  /** Set when the description cannot be mapped to supported rules. */
  unsupportedReason: string | null;
  notes: string[];
  source: 'live' | 'demo';
}

export type ExecutionTiming = 'next_bar_open' | 'signal_bar_close';

export interface SimulationSettings {
  initialCapital: number;
  positionSizing: { method: SizingMethod; value: number };
  transactionCostBps: number;
  slippageBps: number;
  executionTiming: ExecutionTiming;
  benchmarkSymbol: string | null;
}

export interface BacktestRequest {
  strategyId: string;
  instrument: string;
  market: string;
  timeframe: string;
  startDate: string;
  endDate: string;
  settings: SimulationSettings;
}

export type BacktestStatus = 'queued' | 'running' | 'completed' | 'failed';

/** Every metric is nullable. null means "not provided", never zero. */
export interface BacktestMetrics {
  initialCapital: number | null;
  finalEquity: number | null;
  grossProfit: number | null;
  totalCosts: number | null;
  netProfit: number | null;
  totalReturnPct: number | null;
  maxDrawdownPct: number | null;
  winRatePct: number | null;
  tradeCount: number | null;
  profitFactor: number | null;
  benchmarkReturnPct: number | null;
}

export interface BacktestRun {
  id: string;
  strategyId: string;
  strategyName: string;
  /** Immutable snapshot of the configuration used for this run. */
  config: StrategyConfig;
  settings: SimulationSettings;
  instrument: string;
  market: string;
  timeframe: string;
  startDate: string;
  endDate: string;
  status: BacktestStatus;
  error: string | null;
  createdAt: string;
  currency: string | null;
  benchmarkSymbol: string | null;
  dataProvider: string | null;
  engineVersion: string | null;
  /** True for demo-mode results. Never display such a run as a verified result. */
  illustrative: boolean;
  metrics: BacktestMetrics | null;
}

export interface Trade {
  id: string;
  number: number;
  entryDate: string;
  exitDate: string;
  side: 'long' | 'short';
  entryPrice: number;
  exitPrice: number;
  quantity: number;
  grossPnl: number;
  costs: number;
  netPnl: number;
  returnPct: number;
  exitReason: string | null;
}

export interface EquityPoint {
  date: string;
  equity: number;
  benchmarkEquity: number | null;
  drawdownPct: number | null;
}

export interface InstrumentInfo {
  symbol: string;
  name: string;
  market: string;
  currency: string | null;
  provider: string;
  intervals: string[];
  coverageStart: string | null;
  coverageEnd: string | null;
  qualityWarnings: string[];
}

export interface Candle {
  timestamp: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number | null;
}

export interface MarketDataStatus {
  connected: boolean;
  provider: string | null;
  lastSuccessfulFetch: string | null;
  message: string | null;
}

export interface AssistantContextPayload {
  page: string;
  backtestId?: string | null;
  strategy?: StrategyConfig | null;
}

export interface BacktestPlan {
  draft: StrategyConfig;
  startDate: string;
  endDate: string;
  settings: SimulationSettings;
  assumptions: string[];
}

export type AssistantAction =
  | { type: 'GenerateStrategyDraft'; draft: StrategyConfig }
  | { type: 'RunBacktestPlan'; draft: StrategyConfig; plan: BacktestPlan };

export interface ChatRequest {
  message: string;
  context: AssistantContextPayload;
  conversationId: string | null;
}

export interface ChatResponse {
  conversationId: string;
  reply: string;
  source: 'live' | 'demo';
  actions?: AssistantAction[];
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  source?: 'live' | 'demo';
  actions?: AssistantAction[];
  backtestResult?: {
    run: BacktestRun;
    assumptions: string[];
  };
}

export interface SessionUser {
  id: string;
  email: string;
  name: string | null;
}

export interface Preferences {
  locale: 'en-US' | 'en-IN';
  defaultMarket: string;
  defaultTimeframe: string;
  defaultCapital: number;
  theme: 'light' | 'dark';
}
