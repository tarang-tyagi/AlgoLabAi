import type { GenerateDraftResult, StoredStrategy, ValidationResult } from '../types';
import { expectArray, expectObject, request } from './apiClient';
import type { StrategyService } from './types';

export const httpStrategyService: StrategyService = {
  async list(o) {
    return expectArray<StoredStrategy>(await request('/api/strategies', { signal: o?.signal }), 'strategies');
  },
  async get(id, o) {
    return expectObject<StoredStrategy>(await request(`/api/strategies/${encodeURIComponent(id)}`, { signal: o?.signal }), 'strategy');
  },
  async create(input) {
    return expectObject<StoredStrategy>(await request('/api/strategies', { method: 'POST', body: input }), 'strategy');
  },
  async update(id, input) {
    return expectObject<StoredStrategy>(await request(`/api/strategies/${encodeURIComponent(id)}`, { method: 'PUT', body: input }), 'strategy');
  },
  async remove(id) {
    await request(`/api/strategies/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },
  async validate(config, o) {
    return expectObject<ValidationResult>(await request('/api/strategies/validate', { method: 'POST', body: { config }, signal: o?.signal }), 'validation result');
  },
  // Proposed endpoint, not in the original contract list. Returns a constrained draft, never an approved strategy.
  async generateDraft(description, o) {
    return expectObject<GenerateDraftResult>(await request('/api/strategies/generate', { method: 'POST', body: { description }, signal: o?.signal }), 'strategy draft');
  },
};
