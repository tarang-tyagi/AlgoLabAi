import { lazy } from 'react';
import { Navigate, createBrowserRouter, createMemoryRouter, type RouteObject } from 'react-router-dom';
import { AppShell } from '../components/layout/AppShell';
import { PublicLayout } from '../components/layout/PublicLayout';
import { RequireAuth } from '../components/layout/RequireAuth';
import { LoginPage } from '../pages/AuthPages';
import DocsPage from '../pages/DocsPage';
import LandingPage from '../pages/LandingPage';
import { PrivacyPage, TermsPage } from '../pages/LegalPages';
import NotFoundPage from '../pages/NotFoundPage';

const DashboardPage = lazy(() => import('../pages/DashboardPage'));
const StrategyBuilderPage = lazy(() => import('../pages/StrategyBuilderPage'));
const StrategiesPage = lazy(() => import('../pages/StrategiesPage'));
const NewBacktestPage = lazy(() => import('../pages/NewBacktestPage'));
const BacktestResultsPage = lazy(() => import('../pages/BacktestResultsPage'));
const HistoryPage = lazy(() => import('../pages/HistoryPage'));
const MarketDataPage = lazy(() => import('../pages/MarketDataPage'));
const SettingsPage = lazy(() => import('../pages/SettingsPage'));

export const routes: RouteObject[] = [
  {
    element: <PublicLayout />,
    children: [
      { path: '/', element: <LandingPage /> },
      { path: '/privacy', element: <PrivacyPage /> },
      { path: '/terms', element: <TermsPage /> },
      { path: '/docs', element: <DocsPage /> },
    ],
  },
  { path: '/login', element: <LoginPage /> },
  { path: '/signup', element: <Navigate to="/login" replace /> },
  { path: '/forgot-password', element: <Navigate to="/login" replace /> },
  {
    element: <RequireAuth />,
    children: [
      {
        path: '/app',
        element: <AppShell />,
        children: [
          { index: true, element: <DashboardPage /> },
          { path: 'dashboard', element: <DashboardPage /> },
          { path: 'strategy-builder', element: <StrategyBuilderPage /> },
          { path: 'strategies', element: <StrategiesPage /> },
          { path: 'backtest/new', element: <NewBacktestPage /> },
          { path: 'backtest/:id', element: <BacktestResultsPage /> },
          { path: 'history', element: <HistoryPage /> },
          { path: 'data', element: <MarketDataPage /> },
          { path: 'settings', element: <SettingsPage /> },
        ],
      },
    ],
  },
  { path: '*', element: <NotFoundPage /> },
];

export const createAppRouter = () => createBrowserRouter(routes);
export const createTestRouter = (initialEntries: string[]) => createMemoryRouter(routes, { initialEntries });
