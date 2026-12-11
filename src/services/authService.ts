import type { SessionUser } from '../types';
import { ApiError, expectObject, request } from './apiClient';
import type { AuthService } from './types';

export const httpAuthService: AuthService = {
  async me(o) {
    try {
      return expectObject<SessionUser>(await request('/api/auth/me', { signal: o?.signal }), 'session');
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return null;
      throw e;
    }
  },
  async logout() {
    await request('/api/auth/logout', { method: 'POST' });
  },
};
