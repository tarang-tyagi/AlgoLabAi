import { render, screen } from '@testing-library/react';
import { RouterProvider } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../services', () => ({
  DATA_MODE: 'api',
  services: {
    mode: 'api',
    auth: { me: vi.fn().mockResolvedValue(null), logout: vi.fn() },
    health: { check: vi.fn().mockRejectedValue(new Error('down')) },
    marketData: { status: vi.fn().mockRejectedValue(new Error('down')) },
    strategies: {}, backtests: {}, assistant: {},
  },
  errorMessage: (e: unknown) => (e instanceof Error ? e.message : 'Unknown error'),
  isAbortError: () => false,
}));

import { Providers } from './providers';
import { createTestRouter } from './router';

function renderAt(path: string) {
  return render(<Providers><RouterProvider router={createTestRouter([path])} /></Providers>);
}

describe('routing', () => {
  it('renders the landing page with the required headline', async () => {
    renderAt('/');
    expect(await screen.findByRole('heading', { level: 1, name: 'Turn trading ideas into testable strategies.' })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Privacy Policy' }).length).toBeGreaterThan(0);
  });

  it('renders the legal pages', async () => {
    renderAt('/terms');
    expect(await screen.findByRole('heading', { level: 1, name: 'Terms and Conditions' })).toBeInTheDocument();
  });

  it('redirects anonymous visitors from app routes to sign in', async () => {
    renderAt('/app/dashboard');
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
  });

  it('shows a not-found page for unknown routes', async () => {
    renderAt('/nope');
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
  });
});
