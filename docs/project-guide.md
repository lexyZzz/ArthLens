# ArthLens | Project guide

ArthLens is a locally hosted stock research and practice application for Indian equities. It helps someone who knows their budget, intended holding period and tolerance for price swings investigate a shortlist without first knowing which tickers to search. It provides no brokerage execution. The current interface is the original dashboard with sidebar navigation and detailed match cards.

## 1. Where to start

| Task | Windows launcher URL | First step |
|---|---|---|
| See the market | [Dashboard](http://127.0.0.1:3125/) | Check the closing date, missing instruments and benchmark performance. |
| Screen equities | [Find My Stocks](http://127.0.0.1:3125/?view=nse) | Choose Free NSE → Whole market. Edit the budget, duration and risk. |
| Practise | [Demo](http://127.0.0.1:3125/?mode=demo) | Select Paper Trading. Start with virtual cash and inspect the journal. |

These links require a local server on the same computer. The standard Windows launcher opens the demo by default. Use the first two links for real NSE research. A first whole-market scan can take several minutes. Research updates as you edit the fields. Always look at the displayed close date.

### What each area does

| Area | What to use it for | Important boundary |
|---|---|---|
| Dashboard | Review Nifty 50, Nifty Next 50, Nifty Bank, India VIX, breadth, sectors, movers and watchlist. | The default directory has 22 equities. Movers reflect loaded instruments. Breadth and sectors depend on available aggregates. |
| Find My Stocks | Screen the eligible market or a chosen list. Inspect quantity, fit, fees, price ranges, stress and supporting evidence. | Whole market is the broadest scan. A match is conditional on the current data and settings. |
| Explore Markets and Stock Research | Open a company, inspect price charts, candles and indicators. | Coverage follows the loaded shares and history. Company labels and sectors can be missing or generic. |
| Stock Screener and Stock Comparison | Filter or compare the loaded companies. | These pages do not automatically contain every equity scanned by the server. |
| Portfolio | Compare equal weighting, inverse volatility and score divided by volatility. Estimate portfolio volatility from aligned returns. | A separate hypothetical allocation with at most one stock per known sector label. Companies grouped under Other can crowd each other out. |
| Holdings | Enter quantities and purchase costs. Monitor values against available closes. | Manual records, without broker reconciliation. |
| Watchlist and Alerts | Track tickers and a price threshold. | A local in-app check while data is available. There is no always-on push notification service. |
| Risk ranges, History and Corporate actions | Examine historical moves, compare with a benchmark and inspect reported events. | Actions are limited to available records. Raw close series are not comprehensive total-return series. |
| Arth AI | Look up loaded symbols and receive explanations for supported questions. | Local keyword rules. It does not call a conversational AI service. |
| Learn | Explore basic terms and compound an initial balance plus monthly deposits. | The assumed annual rate is user input. Deposits are added after monthly growth. |
| Settings and account | Change theme, register, sign in, manage workspace data and access the separate demo. | Guest and account data have different storage paths. |
| Demo | Try sample rankings, model experiments, strategy backtesting and virtual orders. | Generated data only. The paper journal is separate from actual holdings. |

## 2. Data sources and freshness

| Path | Data | Access and coverage |
|---|---|---|
| Free NSE dashboard | NSE India MCP tools for equities, index observations, breadth, sectors and corporate actions | No key required in the current implementation. Nifty 50 determines the common close. Unavailable listings are omitted. |
| Whole market | NSE capital-market UDiFF daily ZIP reports and MCP corporate action checks | Screens eligible traded EQ shares with INE identifiers and usable data. The number changes by session. |
| My symbols | Individual NSE price histories and action lookups | One to ten tickers. The app fetches deeper history for longer durations. |
| Import files | Compatible daily CSV or ZIP data for NSE and BSE | User-supplied, parsed in a browser worker. Ranks up to 100 eligible companies by turnover. Verify provenance and dates separately. |
| Upstox | Optional private NSE and BSE research | Configured owner, account and server-side analytics token. The scan uses a starter set or saved ISINs, with up to 20 companies selected by turnover. |
| Demo | Seeded prices, sample companies and sample financial ratios | Independent of real price feeds. Synthetic weekdays can include actual exchange holidays. |

The NSE workspace checks periodically while open, generally every 30 minutes. It does not stream ticks or run a scheduled download when closed. Rechecking during a trading day may still return the preceding close. The dashboard rejects snapshots older than seven calendar days. The scanner anchors its history to the dashboard close. A data failure can block the normal workspace. Check dates before comparing results from different sources.

The app stores daily report ZIPs under .nse-cache. The server caches recently used sessions and results in memory. Removing the disk cache while the server is stopped forces future downloads. The cache has no automatic disk-retention policy. Keep local data private. The project is designed for personal educational research. Check provider terms before any wider use or redistribution.

## 3. How the whole-market scanner works

1. React sends the selected preferences to the local Express service. The server validates them with Zod. The browser waits briefly during editing to avoid a request per keystroke.
2. The service resolves the common closing date. It reads recent report files newest first, using cached ZIPs where possible. An unavailable latest report stops the scan. Earlier HTTP 404 responses are treated as non-report days.
3. Each report must match the expected date and exchange. The parser checks instrument type, series, ISIN, positive prices, consistent highs and lows, lot size and volume. A file with fewer than 500 usable entries fails the completeness check.
4. The latest eligible entries form the reported screening count. A stock must fit at least one whole lot including entry fees under the per-stock cap. The service joins daily records by ISIN. Missing sessions, changed symbols or an inconsistent previous close exclude a history.
5. The shared research module computes historical price ranges, trend, momentum, volatility and liquidity. It rejects unreliable ranges, excluded holdings, insufficient volume, excessive volatility, large discontinuities and weak candidates.
6. Qualified shares are ordered by descending fit, lower volatility and then ISIN. The allocator spends cash and stress allowance in that order. Each ISIN can appear once.
7. Potential allocations undergo corporate action checks. Unsupported adjustments or unverifiable results are omitted. The server can make up to four allocation passes to refill positions after exclusions. Failed checks can leave partial results. The browser recomputes the visible sizing from returned candidates.

| Requested sessions | Daily reports including latest close |
|---|---:|
| 1–42 | 103 |
| 43–100 | 161 |
| 101–150 | 211 |
| 151–252 | 313 |

### How to interpret a match

The current close is separate from the prior bars. For each historical anchor close, the engine measures the next day's low and the highest and lowest prices over the next H trading sessions. Favourable and adverse excursions are measured independently and clipped at zero. It then applies empirical percentiles to the displayed price P.

| Display | Calculation |
|---|---|
| Research entry | P × (1 − median next-session dip) through P |
| Possible exit | P × (1 + 40th percentile of highs relative to anchor) through P × (1 + 65th percentile) |
| Downside scenario | 90th percentile of declines to a low, expressed as a percentage and a price |
| Worst observed drop | Largest such historical decline in the loaded windows |
| Stressed loss | Quantity × P × [downside + 0.0015 × (2 − downside)] with downside expressed as a fraction |

The percentile implementation selects a sorted observation at floor((N − 1) × percentile). The minimum prior history is the larger of 65 bars and H + 60 bars. With 103 reports and a 21-session horizon, one report supplies the current quote and the 102 prior bars supply 81 overlapping windows. The high can occur before the low. The model does not establish whether an entry would fill before an exit. These are scenarios, not a return forecast or a maximum possible loss.

### Scoring

| Risk choice | Annualised volatility ceiling | Stability weight |
|---|---:|---:|
| Conservative | 22% | 55 |
| Moderate | 32% | 40 |
| Aggressive | 45% | 30 |
| Very aggressive | 60% | 20 |

Volatility is the population standard deviation of up to 252 daily simple returns multiplied by √252. Average volume across the preceding 20 sessions must meet the higher of 10,000 shares or the user's minimum. The recent volume window must have positive observations. The engine requires positive trend and momentum and a rounded fit of at least 55 out of 100.

For reproducibility, let H be the selected sessions, L the rounded square root of 10 × H, bounded by 5, 126 and available history. Trend compares P with the mean of up to 2L previous closes, capped at 200. Momentum compares P with the prior bar at index −L−1. Both are fractional returns. Set scale = annual volatility × √(L / 252). The three sub-scores are clipped to 0–100.

~~~
trend score     = 50 + 40 × trend / scale
momentum score  = 50 + 25 × momentum / scale
stability score = 100 − 65 × annual volatility / volatility ceiling
~~~

Momentum receives 65% of the remaining weight for up to 10 sessions, 45% through 63 sessions and 25% thereafter, rounded to whole points. Trend gets the remainder. For one month and Moderate, the weights are 33 trend, 27 momentum and 40 stability. The final score is a rounded weighted average. An 80/100 fit does not imply an 80% chance of profit.

### Worked example using the earlier scan

A ₹5,000 budget, 21 trading sessions and Moderate risk with a 30% position cap, 10% stress allowance and up to five stocks gives a ₹1,500 position cap and ₹500 combined modelled stress allowance. The manual exclusion box can exclude existing tickers or ISINs. It does not calculate the exposure of the existing portfolio.

In the recorded 21 December 2026 example, 2,451 eligible entries became 2,150 affordable entries, then 1,564 continuous histories and four final positions. At a ₹434.80 reference close, three Biocon shares cost ₹1,304.40 plus approximately ₹1.96 in entry costs. A fourth share exceeds the position cap. The four positions used ₹3,816.12 including estimated entry costs and left ₹1,183.88 in cash. The combined stress estimate was about ₹498.38, leaving little risk allowance for another position. These figures illustrate the previous software run only. Current output can differ.

Sizing assumes 0.15% on each side. The engine calculates affordable units and stress-limited units, uses the smaller value and rounds down to whole lots. It can allocate nothing. No taxes, broker-specific schedules, gap protection or guaranteed fills are implied.

Two pages can legitimately disagree. Find My Stocks evaluates a broader universe and sizes candidates sequentially. Portfolio uses loaded stocks, sector deduplication and a separate weighting method. Neither algorithm solves a global optimisation problem.

## 4. Technical architecture

~~~
Browser
  React and TypeScript
  ├── Dashboard, finder, research, watchlists and holdings
  ├── Web Worker for local imports
  └── Guest storage or account sync
              │ HTTP / JSON
Node.js and Express
  ├── Market snapshot → NSE MCP
  ├── Discovery → daily archive cache → shared research rules → action checks
  ├── Optional authenticated Upstox integration
  ├── Accounts → SQLite by default or MongoDB
  └── Demo data → backtest engine and FastAPI model service → JSONL runs
~~~

| Layer | Implementation and purpose |
|---|---|
| Browser | React 19, TypeScript, JSX, HTML, CSS, Tailwind CSS and Vite. React Query handles remote data. Zustand holds navigation state. React hooks handle local interactions. |
| Visuals | Recharts for dashboard charts, TradingView Lightweight Charts for candles, Lucide icons, Framer Motion and Inter typography. |
| Application server | Node.js 24, Express 5 and TypeScript via tsx. Helmet, express-rate-limit and Zod provide response headers, request throttling and schema validation. |
| Data parsing | Native fetch, csv-parse, fflate, date checks, shared TypeScript calculations and a browser import worker. |
| Persistence | Built-in node:sqlite, optional MongoDB driver, browser localStorage, report ZIPs and JSON Lines experiment logs. |
| Model service | Python 3.13, FastAPI, NumPy and Uvicorn. Only demo regression requests use the Python service. |
| Tooling | npm, TypeScript compiler, Vite, Prettier, Node test runner, Python unittest, Playwright, Docker Compose configuration and GitHub Actions workflow. |

### Where to change things

| File | Responsibility |
|---|---|
| src/main.tsx | Application shell, data queries, page selection and dashboard |
| src/Finder.tsx | Input controls, scan modes, coverage and match cards |
| src/research.ts | Real-data eligibility, ranges, score and whole-lot sizing |
| src/engine.ts | Loaded-stock analysis, demo ranking and separate portfolio allocation |
| src/metrics.ts | Indicators, date-aligned beta and risk measures |
| src/ui.tsx and src/styles.css | Shared controls, candles, typography, layout and breakpoints |
| src/MarketTools.tsx | Holdings, historical comparisons, risks and events |
| src/tools.tsx | Paper trading, lab, planner and local lookup |
| src/account.tsx | Account state, authentication UI and optional market connection |
| src/files.ts, src/import.worker.ts and src/ImportPanel.tsx | Local file parsing and import workflow |
| server/index.ts | Express bootstrap, routes, demo experiment integration and built frontend |
| server/market.ts and server/nse.ts | Snapshot assembly, NSE requests, caches and manual scan |
| server/archive.ts and server/wide.ts | Daily report validation and automatic market discovery |
| server/discovery.ts and server/upstox.ts | Candidate types, venue selection, freshness checks and private API |
| server/auth.ts and server/store.ts | Registration, sessions, access checks, validation and persistence |
| server/data.ts and server/sim.ts | Seeded market and moving-average simulation |
| ml/main.py | Walk-forward regression |
| tests/ | TypeScript, Python and optional browser checks |
| launch.mjs and Start ArthLens.cmd | Local Windows startup and readiness checks |

### API map

All paths below are relative to the Express server. The private endpoints require a session and provider configuration where appropriate.

| Method | Path | Purpose |
|---|---|---|
| GET | /api/market | NSE dashboard snapshot |
| POST | /api/nse/discover | Whole-market screen with user constraints |
| GET | /api/nse/scan?symbols=INFY,TCS&days=21 | Manual screening data |
| GET | /api/account/session | Current account and workspace state |
| POST | /api/account/register, /api/account/login | Create an account or sign in |
| PUT | /api/account/state | Revision-checked workspace update |
| POST | /api/account/logout, /api/account/delete | Revoke session or delete account |
| GET | /api/upstox/search, /api/upstox/quotes, /api/upstox/history, /api/upstox/scan | Private market research |
| GET | /api/demo/market | Seeded simulation data |
| POST | /api/backtest | Demo strategy evaluation |
| GET | /api/forecast/INFY?days=21 | Historical demo model evaluation |
| GET | /api/predictions | Recorded model experiments |
| POST | /forecast | Internal Python endpoint for historical regression |

Example request body for POST /api/nse/discover

~~~json
{
  "budget": 5000,
  "days": 21,
  "risk": 1,
  "max": 30,
  "loss": 10,
  "count": 5,
  "min": 0,
  "existing": ""
}
~~~

Risk is an index from 0 to 3. The values max and loss are percentages. The response includes date, sessions, requested, affordable, available, failed, selected, excluded, unchecked and rows. The returned rows are verified candidates with histories. Calculate the visible order and quantities using shortlist in src/research.ts. The server does not send thousands of full histories to the browser.

## 5. Analytics and experiments

Stock research includes RSI, moving averages, MACD and signal, ATR, Bollinger bands, stochastic %K, a daily-bar VWAP approximation, beta relative to Nifty, drawdown, Sharpe, Sortino, historical daily VaR and opening gaps. Some measures need more history or matching benchmark dates. Their presence in the research page does not mean each measure contributes to the finder score.

**Paper trading.** Start with ₹10,000 by default or choose a different virtual balance. Select shares, record a journal note, use Virtual buy or Virtual sell, then inspect cash, holdings, realised and unrealised profit or loss and history. Quotes are frozen synthetic examples. A purchase followed immediately by a sale can show a loss from fees alone. There is no live order book or broker connection in this module.

**Backtesting.** A simulated position opens at the next available open when the mean of the preceding ten closes is above the mean of the preceding forty. The position closes when the condition fails or on the final session. The model assumes 0.20% per side including slippage. It returns an equity curve, index and buy-and-hold comparisons, cost, drawdown, trade count, wins, holding time, profit factor and Sharpe. This experiment cannot establish the historical performance of Find My Stocks.

**Machine learning.** The demo uses ordinary least squares with an intercept and trailing 5- and 20-session returns. Each training fold uses outcomes that have matured by the evaluation point. The model reports mean absolute error, root mean squared error, direction agreement and a zero-return baseline. Overlapping outcomes limit independence. The future target is deliberately null. There is no validated predictive model for NSE stocks.

## 6. Accounts and data handling

Guests use local browser storage under arth.* keys. A signed-in workspace persists supported state in the accounts table or collection. Fields include the user identifier, email, salted password hash, session digest, expiry, revision and workspace state. The application uses scrypt, random session tokens, HTTP-only SameSite Strict cookies, a 12-hour expiry and revision checks to prevent an outdated client silently overwriting a newer save. A fresh login replaces the stored session. The localhost default permits HTTP. These controls have not been independently audited.

The saved state can contain preferences, holdings, watchlists, alert settings and virtual orders. Browser-local selections may remain specific to one device. Keep a consistent hostname and port. Never publish a real .env, SQLite database, session data, personal watchlists, provider tokens or private reports. Optional Upstox credentials belong on the server. See [private setup](private-data.md) for configuration. Its older ten-ticker description applies to My symbols.

## 7. Running and testing

### Existing Windows installation

Double-click Start ArthLens.cmd from the project directory. The launcher expects a built dist directory and installed dependencies. It starts the web service on 127.0.0.1 port 3125 and the optional model service on 8025. It checks for existing services and opens demo mode. The NSE finder can work without Python when the web server and NSE data are available. Check arthlens-web.log and arthlens-model.log for startup problems. The launcher does not register a permanent Windows startup service.

### Fresh checkout or source ZIP

From the extracted project directory in PowerShell, with Node 24 and Python 3.13 installed, run these commands.

~~~powershell
npm.cmd ci
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r ml/requirements.txt
npm.cmd run build
& ".\Start ArthLens.cmd"
~~~

For development, activate the Python environment and run npm run dev. Vite serves localhost on 5173 and proxies to Express on 3100. FastAPI defaults to 8010. The Windows launcher uses different ports. Rebuild after frontend changes when using the launcher. Stop and restart the existing web process after server code changes. Optional configuration is documented in .env.example. DATA_MODE=demo enables local simulation support alongside the normal NSE workspace. The server explicitly blocks production mode.

### Verification and troubleshooting

- Run npm test with the Python environment active. Run npm run build for type checking and the frontend bundle.
- The verification run for this guide passed 15 TypeScript tests and two Python tests. One MongoDB test was skipped. The build passed with third-party module directive warnings. These tests check implementation behaviours, not investment returns.
- The optional browser script is tests/browser.mjs. It needs Chrome and running services. Its external-feed checks require TEST_NSE=1. It can update screenshot files. The full browser script, live Upstox, Docker and MongoDB were not exercised for this guide.
- If the page cannot be reached, use the launcher, check the startup logs and confirm the port. If the page loads but NSE is unavailable, check connectivity, the data date and upstream availability. Demo mode is an independent fallback.
- If no stocks match, inspect affordability, whole lots, existing exclusions, volume, history and stress allowance. An empty shortlist can be a valid result. A warning about missing source data requires a different response from a legitimate zero-match result.

## 8. What to improve next

1. Validate the actual finder using point-in-time constituents including delisted securities, historical corporate actions, trading calendars, executable prices, realistic taxes and costs. Report out-of-sample results alongside a benchmark.
2. Make scan progress, report gaps, liquidity, sector coverage and the reasons for each exclusion easier to inspect. Track cached report age and bound disk growth.
3. Add real-data paper trading only with appropriate data rights. Model delayed fills, gaps, order rejection, costs and evolving prices. Keep demo and real-data ledgers separate.
4. Improve account recovery, email verification, monitoring, backups, accessibility and deployment hardening. Review data rights and regulatory requirements before considering a public release.
5. Add reliable company fundamentals and news only with verified sources. Compare any model with simple baselines and publish failures as well as successes.

## 9. A one-minute project explanation

“I built ArthLens to help people research Indian stocks when they have a budget and a time horizon but no list of companies to start with. For example, I can enter ₹5,000, select one month and choose moderate risk. The app reads NSE closing reports, filters out shares that exceed the budget or lack usable history, and ranks the rest using price trend, momentum and volatility. Each result explains why it matched, how many shares fit and what historical price movements suggest about downside. I used React and TypeScript for the interface, Node and Express for the market services, and SQLite for saved accounts. There is also a separate practice area with virtual money and a Python regression experiment. The main design decision was to make every result explainable and to show uncertainty, including when the app has no suitable match.”

For planned work, see [the original brief](requirements.md) and [the architecture plan](plan.md). Those documents include ideas beyond the current implementation. The source code is the reference for actual behaviour.
