export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export const AUTH_EXPIRED_EVENT = 'algolab:auth-expired';

/** Set VITE_API_BASE_URL per environment. Never hardcode a production URL elsewhere. */
const BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | undefined>;
  signal?: AbortSignal;
}

export function isAbortError(e: unknown): boolean {
  return e instanceof DOMException && e.name === 'AbortError';
}

function readCookie(name: string): string | null {
  const prefix = `${name}=`;
  for (const part of document.cookie.split(';')) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) return decodeURIComponent(trimmed.slice(prefix.length));
  }
  return null;
}

export async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const method = opts.method ?? 'GET';
  const url = new URL(`${BASE_URL}${path}`, window.location.origin);
  for (const [k, v] of Object.entries(opts.query ?? {})) {
    if (v !== undefined && v !== '') url.searchParams.set(k, String(v));
  }

  let xsrf: string | null = null;
  if (method !== 'GET') {
    xsrf = readCookie('XSRF-TOKEN');
    if (!xsrf) {
      await fetch(`${BASE_URL}/api/health`, { credentials: 'include', signal: opts.signal }).catch(() => undefined);
      xsrf = readCookie('XSRF-TOKEN');
    }
  }

  const headers: Record<string, string> = opts.body !== undefined
    ? { 'Content-Type': 'application/json', Accept: 'application/json' }
    : { Accept: 'application/json' };
  if (xsrf) headers['X-XSRF-TOKEN'] = xsrf;

  let res: Response;
  try {
    res = await fetch(url.toString(), {
      method,
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      // Session cookies (httpOnly, set by the backend) carry authentication. No tokens are kept in web storage.
      credentials: 'include',
      signal: opts.signal,
    });
  } catch (e) {
    if (isAbortError(e)) throw e;
    throw new ApiError(0, 'Cannot reach the server. Check your connection and try again.');
  }

  if (res.status === 401) window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
  if (res.status === 204) return undefined as T;

  let payload: unknown;
  try {
    payload = await res.json();
  } catch {
    throw new ApiError(res.status, res.ok ? 'The server returned a response that could not be read.' : `Request failed with status ${res.status}.`);
  }

  if (!res.ok) {
    const msg = typeof payload === 'object' && payload !== null && 'message' in payload && typeof (payload as { message: unknown }).message === 'string'
      ? (payload as { message: string }).message
      : `Request failed with status ${res.status}.`;
    throw new ApiError(res.status, msg, payload);
  }
  return payload as T;
}

export function expectArray<T>(value: unknown, what: string): T[] {
  if (!Array.isArray(value)) throw new ApiError(200, `The server returned an unexpected format for ${what}.`);
  return value as T[];
}

export function expectObject<T extends object>(value: unknown, what: string): T {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new ApiError(200, `The server returned an unexpected format for ${what}.`);
  }
  return value as T;
}

export function errorMessage(e: unknown): string {
  if (e instanceof ApiError) return e.message;
  if (e instanceof Error) return e.message;
  return 'Something went wrong. Try again.';
}
