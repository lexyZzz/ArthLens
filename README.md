# ArthLens

The default workspace runs on free [NSE India end-of-day data](https://www.nse.in/nse-mcp). Open the root URL for the dashboard or /?view=nse for Find My Stocks. No login or API key is required. The site checks for updates while open. The displayed trading date identifies the close, not the retrieval time. The feed is for private, noncommercial educational research.

**Find My Stocks.** Whole market is the default Free NSE view. Choose a budget, duration (1 to 252 sessions) and risk appetite. POST /api/nse/discover uses the dashboard close date and official NSE CM UDiFF daily reports. The first request downloads 103 to 313 sessions into .nse-cache and may take several minutes. Keep the local cache for reuse or remove it with the server stopped to reclaim space. Coverage includes traded EQ stocks with INE identifiers and valid quotes. Missing sessions, symbol changes and inconsistent previous closes exclude histories. The scanner applies lot costs, liquidity, trend, volatility, existing holdings and downside limits. It verifies potential allocations with NSE corporate actions, retrying allocation up to four rounds after exclusions. Incomplete checks can leave money unallocated. Scores and ranges are historical research only. My symbols retains the optional ten-ticker scan.

**Coverage.** The dashboard starter list has 22 equities. Use search or Find My Stocks for custom symbols. The four indices are Nifty 50, Nifty Next 50, Nifty Bank and India VIX. Breadth and sector indices use NSE aggregates when available. Movers are computed over loaded companies. The market API omits unavailable or misaligned listings. It never substitutes generated prices. Descriptive company and industry labels come from a local directory. Unknown symbols use ticker labels. No free individual-company fundamentals or news are inferred from prices.

**Data boundaries.** The normal workspace shows historical risk ranges, benchmark comparisons, corporate actions and manually entered holdings marked to the last close. The separate /?mode=demo workspace contains the synthetic training lab, strategy simulation, virtual orders and example fundamentals. NSE data never enters those paths. Upstox and file import remain optional alternate sources within Find My Stocks. The application has no order execution.

**[Account, database and private market data setup](docs/private-data.md)**

[Desktop screenshot](docs/screenshots/dashboard.png) · [Mobile screenshot](docs/screenshots/mobile.png) · [Product brief](docs/requirements.md) · [Architecture, planned schemas, data vendors and milestones](docs/plan.md)

## Run all implemented milestones

Use Node 24 and Python 3.13 with an active virtual environment. Run from the repository root.

~~~sh
npm ci
python -m pip install -r ml/requirements.txt
npm test
npm run build
npm run dev
~~~

Visit http://localhost:5173. The Vite development proxy expects Express on 127.0.0.1 port 3100. FastAPI runs on port 8010. Defaults require no configuration. Set variables from .env.example in your shell if needed. For static preview after build, run npm run ml and npm run api in separate terminals and visit http://127.0.0.1:3100. The Express service refuses NODE_ENV=production. Keep DATA_MODE=demo for the simulated workspace even when the private feed is configured. Never expose the demo to a network.


For containerized local deployment run docker compose up --build then visit http://127.0.0.1:3100. The named volume persists model runs and SQLite accounts. Stop with docker compose down. Compose requires Docker and has not been exercised on the development host.

## Verification

### Automated checks

Run `npm test` to execute the TypeScript tests in `tests/core.test.ts` and `tests/account.test.ts`, followed by Python test discovery in `tests/`. The MongoDB integration test is skipped unless `TEST_MONGODB_URI` points to a test database. [CI](.github/workflows/ci.yml) supplies MongoDB 8 and runs both `npm test` and `npm run build`.

### Browser checks

Start the app with `npm run dev`. With Chrome installed, open a second terminal in the repository root and run `node tests/browser.mjs`. The script checks navigation, mobile layout and paper trading. It runs separately from CI.

| Mode | How to run |
| --- | --- |
| Local fixtures | Leave `TEST_NSE` unset. The script serves a market fixture and simulates NSE outages. Existing screenshots stay unchanged. |
| Live NSE | Set `TEST_NSE=1` for the browser test process. The script uses the app's market feed and updates `docs/screenshots/dashboard.png` and `docs/screenshots/mobile.png`. |

The default target is `http://localhost:5173`. To check the running built preview, set `TEST_URL=http://127.0.0.1:3100` for the browser test process.

## Implementation map

1. server/data.ts defines the Provider interface and seeded fixture. src/main.tsx, src/ui.tsx and src/styles.css implement search, dashboard, stock comparison, screener and chart interactions. Synthetic weekdays include holidays. Icons are stylised identifiers. Both exchange choices use the same sample quote and one-share lot. No small-cap samples.
2. src/Finder.tsx and src/research.ts handle the private and sample scans. In Demo rankings, src/engine.ts scores and sizes positions. src/metrics.ts computes supplemental indicators. Use Find My Stocks to change budget, objective and constraints. A zero stress allowance should leave everything in cash. Allocation is greedy, at most one position per sector. Inverse volatility and score divided by volatility are heuristic options. The portfolio volatility uses aligned trailing returns at fixed weights. Existing tickers are excluded, without modelling their quantities.
3. In demo mode, server/sim.ts and ml/main.py implement separate experiments. Backtesting uses a fixed moving-average strategy on one instrument. It cannot validate the ranking system. Try changing the benchmark. Predictions displays historical regression results including misses and withholds future forecasts.
4. src/tools.tsx handles practice, planner, research lookup and lab controls. For guests, browser storage under arth.* persists holdings via the order journal, preferences, screener state, alerts and watchlists. Paper orders fill at the frozen quote. Browser data can be cleared in Settings. Never enter sensitive data.

## REST reference

- GET /api/market returns NSE closing date, equities, indices, missing symbols and available market breadth and sector data. GET /api/demo/market returns isolated generated histories with 800 bars each. Prices are rupees and volumes are shares.
- POST /api/backtest JSON example {"symbol":"INFY","budget":10000,"days":126,"index":"SENSEX"}. Accepts 5–750 sessions and a positive budget. Returns equity points with time, value, index and hold, plus cash, drawdown as a fraction, rupee cost, round trips, wins, mean holding sessions, profit factor and annualised Sharpe at zero cash rate. Gross benchmark series allow fractions. The strategy charges 15 basis points plus 5 basis points of slippage each side. These are simulation assumptions.
- GET /api/forecast/INFY?days=5 accepts 1, 5, 10, 21, 63, 126 or 252 sessions. Calls internal POST /forecast with closes and days. Response includes version, sample count, absolute and squared-root mean squared errors in return units, unchanged-price error, direction match fraction, history triples [prediction,actual,barIndex] and null target.
- GET /api/predictions lists experiment metadata. Local predictions.jsonl caches runs by symbol, date, horizon and model version. Append-only through this API, without tamper protection or prospective outcome settlement. Use a new LOG_FILE for changed fixtures. Invalid parameters yield 400, model outage 503 and throttling 429.

## Demo methods and release boundaries

For the separate Demo rankings tab, the five horizon bands in the plan, unavailable factors are removed. Long-term quality substitutes for broad fundamentals to reduce overlap. Remaining category weights sum to 85 points. The objective assigns another 15. Trend uses the 10/40 SMA ratio, momentum combines 20-session return and volume ratio, quality uses ROE and non-bank leverage, value uses P/E and stability uses annualised volatility. Each component is clipped to 0–100. Deduct two points per volatility percentage point over 18, 23, 28 or 35 according to the selected risk tier. The thresholds, mappings and minimum score of 45 are unvalidated. No score is a profit probability. Stress is a two-standard-deviation illustration, never a loss cap.

The regression uses least squares with intercept and trailing 5/20-session returns. Training labels must mature by the fold origin. Adjacent outcomes can overlap. No market inference, confidence intervals or calibration claims are supported. The simulation engine does not consume private quotes, verified news or an exchange calendar.

The full brief is a backlog. Remaining work includes authorised data and corporate-action handling, broader indicators and statements, point-in-time universes, model selection and independent validation, calibrated forecasts, portfolio optimisation, verified retrieval and conversational AI, advanced alerts and news, web sockets, workers, email verification, recovery, OAuth, audited administrative access, historical market storage, admin controls, operational monitoring, accessibility and regulatory review. The local lookup is rule-based. The system status page is read-only. The app is unsuitable for public deployment or investment decisions.

Candlestick charts use [TradingView Lightweight Charts](https://www.tradingview.com/) with the library attribution enabled.
