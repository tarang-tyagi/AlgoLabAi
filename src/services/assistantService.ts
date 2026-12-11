import type { ChatResponse } from '../types';
import { expectObject, request } from './apiClient';
import type { AssistantService, HealthService } from './types';

export const httpAssistantService: AssistantService = {
  async chat(req, o) {
    const res = expectObject<ChatResponse>(await request('/api/assistant/chat', { method: 'POST', body: req, signal: o?.signal }), 'assistant reply');
    if (typeof res.reply !== 'string') throw new Error('The assistant returned an empty reply.');
    return { ...res, source: 'live' };
  },
};

export const httpHealthService: HealthService = {
  // Proposed endpoint. Any 2xx response counts as reachable.
  async check(o) {
    await request('/api/health', { signal: o?.signal });
    return true;
  },
};
