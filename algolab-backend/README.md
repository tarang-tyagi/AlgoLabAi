# AlgoLab AI backend

Spring Boot 3.3 (Java 21) API for the AlgoLab AI frontend. It implements the contract in the handoff document: session auth with CSRF, strategies, a deterministic backtest engine, file-based market data, and server-side AI.

## Status: read this first

This code was written without network access and without Maven or the Spring jars, so **the full project has not been compiled or run**. What was verified, using the JDK compiler with stubbed annotations:

- Compiled and executed: the model types, the engine (indicators, signal evaluator, simulator, metrics), the strategy validator, and the CSV market data provider. Hand-computed checks passed for fills, costs, stop-loss, end-of-period close, no-trade metrics, determinism, benchmark alignment, validator paths, and CSV parsing. An end-to-end engine run on synthetic CSV data produced internally consistent numbers (final equity equals the last curve point, net profit equals the sum of trades).
- Not compiled or run: everything that touches Spring (security, repositories, services, controllers, Jackson polymorphism, Flyway, sessions), the AI client against the live API, mail sending, and the JUnit and Testcontainers tests. Expect to fix some compile errors and SQL or configuration mistakes on the first build.

Run these first and fix what they report:

```bash
mvn -q test                # unit tests, no Docker needed (engine, indicators, validator)
mvn -q verify              # also runs FullFlowIT, which needs Docker for PostgreSQL
```

## Run locally

```bash
python3 scripts/make_synthetic_csv.py market-data   # SYNTHETIC data, not real prices
docker compose up db -d
SPRING_PROFILES_ACTIVE=dev mvn spring-boot:run
# frontend: set VITE_DATA_MODE=api in algolab-ai, then npm run dev (it proxies /api to port 8080)
```

The `dev` profile turns off the Secure cookie flag so plain http works, enables the OpenAPI docs at `/v3/api-docs` and `/swagger-ui.html`, and logs password reset links. Never use it in production.

## Configuration

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL`, `DATABASE_USER`, `DATABASE_PASSWORD` | PostgreSQL 16. Flyway runs `V1__init.sql` and `V2__google_auth.sql` on start. |
| `SESSION_COOKIE_SECURE` | Defaults to true. Keep `true` in production (required for `SameSite=None`). |
| `SESSION_COOKIE_SAME_SITE` | Defaults to `none` for cross-site Vercel + Render deployments (`lax` in `dev` profile). |
| `APP_BASE_URL` | Frontend origin, e.g. `https://algolabai.vercel.app`. |
| `ALLOWED_ORIGINS` | Comma list for credentialed CORS, e.g. `https://algolabai.vercel.app`. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | Google OAuth2 credentials and callback, e.g. `https://algolabai.onrender.com/api/auth/google/callback`. |
| `CSRF_COOKIE_DOMAIN` | Only for same-site, cross-subdomain setups. |
| `FORWARD_HEADERS_STRATEGY` | Set to `framework` behind a reverse proxy so client IPs are correct for rate limiting. |
| `LLM_API_KEY`, `LLM_MODEL`, `LLM_DAILY_LIMIT` | Anthropic Messages API. Without a key, AI endpoints return 503 with a clear message. |
| `MARKET_DATA_CSV_DIR` | Directory of licensed CSV data (layout below). |
| `MAIL_ENABLED`, `MAIL_FROM`, `SMTP_*` | Needed for password reset emails. Without them no email is sent. |
| `ENGINE_VERSION`, `TERMS_VERSION` | Recorded on runs and signups. |
| `BACKTEST_MAX_CANDLES` | Cap on bars per backtest (default 20000). |

## Market data layout

```
market-data/
  instruments.csv      symbol,name,market,currency
  SPY_1d.csv           timestamp,open,high,low,close,volume
```

Timestamps are `YYYY-MM-DD` or ISO instants. Files load once at startup. Prices are used exactly as supplied, so supply consistently adjusted data. Malformed rows are skipped and reported as warnings on the instrument. To use a remote provider, implement `MarketDataProvider`, add caching, and check the provider's licence terms.

## Engine semantics (what the UI promises)

Long only, one position at a time. SMA, EMA (seeded with the first SMA), Wilder RSI. A crossover above fires when the previous fast value is at or below slow and the current is above. Entry signals are ignored while in a position and exit signals while flat. `next_bar_open` fills at the next bar's open, `signal_bar_close` fills at the signal bar's close and carries look-ahead risk. Stop-loss and take-profit are checked on bar low and high, the stop wins when both trigger, and a gap fills at the open. No re-entry on the bar where a position closed. Costs per side are `notional * (transactionCostBps + slippageBps) / 10000`, charged when incurred. Percent-of-equity sizing uses whole units and is capped by available cash. Trades skipped for lack of size are counted internally but not yet exposed. An open position closes at the last bar's close. Equity is marked to market every bar. See `engine/` and its tests.

## Security notes

- Session in an httpOnly, SameSite=Lax cookie stored in PostgreSQL (Spring Session JDBC). The session id rotates on login.
- CSRF uses a readable `XSRF-TOKEN` cookie and the `X-XSRF-TOKEN` header. The frontend sends it. This works for same-origin or same-site deployments only.
- BCrypt (cost 12). Login failures are throttled per email, and sign-in, AI, and backtest endpoints have in-memory rate limits that protect a single instance only.
- Other users' resources return 404. Strategies cannot be saved as approved if they fail validation, and only approved strategies can be backtested.
- AI output is untrusted. Drafts are parsed strictly, ids are regenerated, and nothing is ever auto-approved or auto-run.

## Not done yet

- Email verification, and invalidating a user's other sessions after a password reset.
- Pagination (list endpoints return up to 500 runs and all strategies).
- Asynchronous backtests. The request is synchronous, bounded by the bar cap.
- A remote market data provider and database caching of candles.
- Distributed rate limiting, an admin role, and user data export or deletion endpoints.
- Verification of the Anthropic client against the live API.
- Legal text, operator identity, and the privacy policy facts the frontend marks as needing verification.
