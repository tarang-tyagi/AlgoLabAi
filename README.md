# AlgoLab AI frontend

AI-assisted strategy research and historical backtesting. React, TypeScript, Vite, Tailwind CSS, React Router, Recharts, Lucide.

## Run it

```bash
npm install
npm run dev          # uses .env.development, which sets demo mode
npm run typecheck
npm test
npm run build
```

Nothing in this repository has been installed, built, or tested by the author of this code in its delivered state. Run the commands above and fix what they report.

## Data modes

| `VITE_DATA_MODE` | Behaviour |
| --- | --- |
| `demo` | Uses `src/fixtures/*`, a small deterministic synthetic dataset stored in this browser. Every screen that shows it is labelled illustrative. |
| anything else (default) | Calls the backend at `VITE_API_BASE_URL`. A failed request shows an error. It never falls back to demo data. |

The mode is chosen in exactly one place: `src/services/index.ts`. Pages talk to the `Services` interface in `src/services/types.ts`, so swapping demo for real implementations does not touch pages.

## Environment variables

| Name | Purpose |
| --- | --- |
| `VITE_DATA_MODE` | `demo` or `api`. |
| `VITE_API_BASE_URL` | Backend origin, no trailing slash. Empty means same origin. |

No secrets belong in these variables. They are bundled into public JavaScript.

## Proposed backend contract

These are proposals, not verified endpoints. If you have an OpenAPI spec for the Spring Boot backend, adapt `src/services/*Service.ts` and `src/types/index.ts` to it.

Sessions are expected as httpOnly cookies. The client sends `credentials: "include"` and stores no tokens.

| Method and path | Request | Response |
| --- | --- | --- |
| `GET /api/health` | none | any 2xx |
| `GET /api/auth/me` | none | `SessionUser`, or 401 |
| `POST /api/auth/login` | `{ email, password }` | `SessionUser` |
| `POST /api/auth/signup` | `{ name, email, password }` | `SessionUser` |
| `POST /api/auth/forgot-password` | `{ email }` | 2xx |
| `POST /api/auth/logout` | none | 2xx |
| `GET /api/strategies` | none | `StoredStrategy[]` |
| `POST /api/strategies` | `{ config, status }` | `StoredStrategy` |
| `GET /api/strategies/{id}` | none | `StoredStrategy` |
| `PUT /api/strategies/{id}` | `{ config, status }` | `StoredStrategy` |
| `DELETE /api/strategies/{id}` | none | 2xx |
| `POST /api/strategies/validate` | `{ config }` | `{ valid, issues: [{ path, message }] }` |
| `POST /api/strategies/generate` (extra) | `{ description }` | `{ config \| null, unsupportedReason, notes, source }` |
| `POST /api/assistant/chat` | `{ message, context, conversationId }` | `{ conversationId, reply, actions? }` |
| `GET /api/market-data/status` (extra) | none | `{ connected, provider, lastSuccessfulFetch, message }` |
| `GET /api/market-data/instruments?q=` | none | `InstrumentInfo[]` |
| `GET /api/market-data/candles?symbol&interval&limit` | none | `Candle[]` |
| `POST /api/backtests` | `BacktestRequest` | `BacktestRun` (synchronous) |
| `GET /api/backtests` | none | `BacktestRun[]` |
| `GET /api/backtests/{id}` | none | `BacktestRun` |
| `GET /api/backtests/{id}/trades` | none | `Trade[]` |
| `GET /api/backtests/{id}/equity-curve` | none | `EquityPoint[]` |

Type definitions are in `src/types/index.ts`. Notes the backend must honour:

- Metrics are nullable. `null` means not supplied and is displayed as "Not available", never as zero.
- `BacktestRun.config` is an immutable snapshot of the rules used for that run.
- Validation `path` values use the dot paths of `StrategyConfig`, for example `entry.conditions.0.fast.period`.
- The execution timing options (`next_bar_open`, `signal_bar_close`) and timeframes in `src/utils/constants.ts` must match what the engine implements.
- The backend must enforce authentication and authorisation itself. The React route guard is a convenience.

## Structure

```
src/app          router, providers, App
src/components   ui primitives, layout, charts, assistant, strategy rule editor, backtest views
src/context      auth, preferences, toasts, connection status, assistant state
src/fixtures     demo-only data and demo service implementations
src/pages        route components (feature pages are lazy loaded)
src/services     typed API client and service modules
src/utils        formatting, validation, constants, metric definitions
```

## Known limits

- Dark mode is not implemented.
- Nested AND/OR groups are not supported. One group per entry and exit.
- The assistant panel and conversation live in memory and reset on reload.
- Recent activity on the dashboard is omitted because no activity endpoint exists.
- Preferences are stored in `localStorage` only.
- The muted text colour `#89919C` does not reach WCAG AA contrast on white and is used only for placeholders.
