import { demoServices } from '../fixtures/demoServices';
import { httpAuthService } from './authService';
import { httpAssistantService, httpHealthService } from './assistantService';
import { httpBacktestService } from './backtestService';
import { httpMarketDataService } from './marketDataService';
import { httpStrategyService } from './strategyService';
import type { Services } from './types';

export const DATA_MODE: 'demo' | 'api' = import.meta.env.VITE_DATA_MODE === 'demo' ? 'demo' : 'api';

const httpServices: Services = {
  mode: 'api',
  auth: httpAuthService,
  strategies: httpStrategyService,
  backtests: httpBacktestService,
  marketData: httpMarketDataService,
  assistant: httpAssistantService,
  health: httpHealthService,
};

/** The only place the data source is chosen. A failed API call never falls back to demo data. */
export const services: Services = DATA_MODE === 'demo' ? demoServices : httpServices;
export { ApiError, errorMessage, isAbortError } from './apiClient';
