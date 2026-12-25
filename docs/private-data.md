# Private data and account setup

## Start locally

Use Node 24, Python 3.13, npm ci and python -m pip install -r ml/requirements.txt. Run npm run dev and visit http://localhost:5173. For the built app run npm run build, then npm run ml and npm run api in separate terminals. The built app uses http://127.0.0.1:3100 unless PORT is set. Use one origin consistently. Cookies are scoped to the hostname, not the port. Avoid running multiple preview instances on the same hostname.

The dashboard, assistant, price screener, portfolio research, watchlist, holdings and alerts use official NSE end-of-day observations. Strategy simulation, ML experiments and virtual orders are available only in the separate demo workspace. Select **NSE & BSE** for the private market workspace. Switch back with **Back to demo**. Public deployments are blocked. Use only on a trusted local computer.

## Default NSE workspace

server/market.ts builds GET /api/market from the official index history, market breadth, sector snapshot, equity history and corporate action tools. The starter directory has 22 symbols. The service requests at least 103 observations per starter and caps the oldest accepted closing snapshot at seven calendar days. Nifty 50 defines the common date. Missing or differently dated listings are omitted. Index and stock beta uses overlapping dated returns. The market snapshot is cached in memory for 30 minutes. A failed initial load shows Retry. A failed background refresh identifies the previous close.

Find My Stocks symbols are also loaded into the main site when their closing dates agree. Longer selected durations fetch deeper history for those symbols. Insufficient history suppresses scores and scenarios. Additional tracked symbols can be fetched by their public ticker. Names, holdings quantities, purchase costs and user settings are not sent to the exchange. Holdings and NSE watchlists use separate database fields from virtual orders. Corporate actions show available reported ex-dates. Company financial statements, analyst ratings and verified news are unavailable. The separate demo is under Settings or /?mode=demo.

## Automatic NSE close

Choose Find My Stocks → Free NSE. The local API reads [NSE India’s official MCP service](https://www.nse.in/nse-mcp) for noncommercial educational research. It requires no login or token. This is NSE EQ daily data only. Do not redistribute, use for trading or advice, or train models on it. NSE does not endorse these calculations. It does not provide BSE prices. The optional synthetic demo, paper trading and model service never consume this feed.

The initial selection contains ten example tickers. Edit the comma-separated list and choose Scan stocks to save it in this browser. Only symbols and a duration bucket go to the local NSE endpoint. The server sends symbols and date ranges to NSE. No budget, account or risk information goes to NSE. The app checks on opening, on refocus after 30 minutes, and every 30 minutes while the screen is visible. It does not run a background job while closed. In-memory caching lasts 30 minutes. The as-of date reflects the latest matching close returned, which may lag. It does not imply intraday freshness.

GET /api/nse/scan?symbols=INFY,TCS&days=21 accepts one to ten symbols and 1–252 sessions. Six local scans per minute, three concurrent symbol workers. server/nse.ts requests get_stock_history in up to seven three-month pages and checks get_corporate_actions. It keeps raw prices, excluding history before non-dividend capital events or reported adjustments. It withholds incomplete or inconsistent results, history over seven calendar days old, and dates lagging the newest returned close. Daily closes use the NSE ticker as the local identifier and a one-share assumption. The private Upstox and file screens use ISINs for venue matching. Research scenarios are illustrative, price-only and unvalidated.

Run npm test for offline checks. With the server running, set TEST_NSE=1 and run node tests/browser.mjs to exercise the real external feed. Without this opt-in the browser test simulates an outage. API access and provider terms can change.

## No-account file import

Open Find My Stocks → Import files. No registration, broker token or database is needed. There is no background download. The app cannot authenticate the origin or grant reuse rights to a file. Only use historical data you may analyse privately under its source terms. The [NSE terms](https://www.nseindia.com/static/nse-terms-of-use) prohibit automated collection. The import is separate from virtual trading and the broker API.

1. For one company, check the [NSE security archive](https://www.nseindia.com/report-detail/eq_security) for a multi-day CSV. For daily cash-market reports, check [NSE All Reports](https://www.nseindia.com/all-reports) and the [BSE bhavcopy page](https://www.bseindia.com/markets/MarketInfo/BhavCopy.aspx). The BSE download could not be independently tested. Availability and permissions can change. A single daily report is insufficient.
2. Select the files together, or import in batches without refreshing. Choose Single-stock history for a CSV missing the exchange, symbol or ISIN, then supply those identifiers and import each company separately. Verify each ISIN from the source. Standard columns are exchange,isin,symbol,date,open,high,low,close,volume,lot. Lot defaults to 1. Use INR, volume in shares, dates YYYY-MM-DD or DD-MMM-YYYY. The parser also recognises common UDiFF cash-market headers. It ignores unsupported series, invalid or future dates and malformed candles. Conflicting records for a venue, ISIN and day block that batch.
3. For H sessions, supply at least 1 + max(65, min(H, 252) + 60) dates per listing. Two weeks needs 71 dates, one month 82 and one year 313. The last date supplies the reference close. Earlier dates supply price history. Ensure the series have the same latest date. The screen selects at most 100 eligible ISINs by close times volume, choosing one venue per company. The displayed analysis date is the imported date, never a live verification. Results may be stale. No recommendations are produced when the evidence is insufficient.
4. Files are parsed by a web worker. Records stay in this tab's memory until Clear files or reload. Screen preferences still use the existing guest or signed-in storage. Maximum 500 files and 300 MB per batch, 20 MB per CSV, one million total bars. Use smaller batches on low-memory devices. Tests use generated exchange-format fixtures, without verified current prices.

## Connect your own feed

1. Choose the database before registering. Open **Sign in → Create account** and register a local account. Use a unique password of 12–128 characters. Save it securely. Email addresses are local identifiers. No verification or recovery email is sent.
2. Open **Account** and copy the generated UUID. It identifies the one local owner entitled to use the configured token. Never assign another person's ID.
3. Review the [Upstox usage policy](https://upstox.com/developer/api-documentation/api-usage-policy/). This integration is for the token owner's personal research. No public or third-party display, sharing or commercial distribution. Confirm account entitlements, current fees and terms directly with Upstox before use. The [rate plan](https://upstox.com/developer/api-documentation/rate-limiting/) lists standard access and paid additions.
4. Generate a read-only [Analytics Token](https://upstox.com/developer/api-documentation/analytics-token/) in Upstox Developer Apps. Keep the token private. Do not enter a trading credential. No order endpoint exists in this application.
5. Create a local .env in the project directory. Keep DATA_MODE=demo. Add just these values, replacing the examples.

~~~dotenv
UPSTOX_OWNER_ID=your-account-uuid
UPSTOX_ANALYTICS_TOKEN=your-private-read-only-token
~~~

6. Restart the Node API so the server reads .env. For an already running desktop preview you can instead start npm run dev on localhost and sign into the same database there. Restart after token rotation. Do not put secrets in VITE_ variables, screenshots, chat or Git. Restrict filesystem access to the local owner. The sample Compose setup mounts SQLite storage and does not forward broker credentials.
7. Open **NSE & BSE**, search for a company and select a listing group. Compare returned exchange prices and timestamps with the broker terminal. Click **Save** to persist the ISIN once. Click a saved ISIN to load its search result. Select the venue for daily candles. Quotes refresh on demand and can be delayed. Missing observations remain missing. A rejected token, absent entitlement or provider outage never triggers a synthetic quote.

## Data boundary

server/upstox.ts reads the official [instrument master](https://upstox.com/developer/api-documentation/instruments/) and groups supported NSE_EQ and BSE_EQ listings by ISIN. Instrument coverage depends on vendor fields and the supported type allowlist. The compressed master is decoded in memory and cached for six hours. [Full quotes](https://upstox.com/developer/api-documentation/get-full-market-quote/) are cached for 15 seconds, with the last trade or feed timestamp displayed in IST. A 15-minute age flag is independent of market hours. [Daily candles](https://upstox.com/developer/api-documentation/v3/get-historical-candle-data/) span up to 730 calendar days and are cached for 15 minutes. Invalid candles are discarded and duplicate dates collapsed. Historical metrics use at most 252 close-to-close observations. Provider adjustments, holidays, splits and completeness have not been independently reconciled. No interpolation. No raw market records are written to the account database.

The app caps private requests per IP at 40 per minute and 900 per 30 minutes, coalesces concurrent identical requests and retries an upstream 5xx once. Observe provider limits across all clients sharing an entitlement. Each upstream request times out after 20 seconds. New commercial uses require separate licensing and regulatory review.

## Persistence

SQLite defaults to arthlens.sqlite with WAL enabled. DB_FILE overrides the path. Back up the database consistently with SQLite backup tools or shut down the API before taking a filesystem backup. Use encrypted storage. MongoDB is optional. Configure MONGODB_URI with a database name, TLS and a least-privileged account on a secured deployment. Changing backends creates a separate workspace and does not migrate existing accounts. Connection failure stops startup.

server/store.ts uses an accounts table or collection keyed by UUID, with unique email, salted scrypt password hash, hashed session identifier, expiry, revision and JSON state. State includes preferences, demo watchlist, private ISIN list, filters, theme, alert settings, practice balance and journal. These are user-editable simulations. No financial ledger or authoritative order execution is implied. Snapshots are limited to 512 KB and 1,000 paper trades. Guest browser data remains separate. Model test logs remain server-wide demo artifacts.

One active session per account expires after 12 hours. Session cookies use HttpOnly and SameSite Strict. SECURE_COOKIES=true requires HTTPS. Mutations require JSON and X-ArthLens: 1. Password hashing follows the scrypt parameters in [OWASP guidance](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html). Account deletion requires password confirmation and removes the active account record. Remove broker credentials separately and revoke the token at the provider. Backups need a separate retention policy.

## HTTP contracts

- GET /api/account/session returns null or {id,email,state,revision,provider}.
- POST /api/account/register and /login accept {email,password}, return 204 and rotate the session. POST /api/account/logout accepts {}. POST /api/account/delete takes {password}.
- PUT /api/account/state takes {id,revision,state}. Success increments revision. Conflict 409 preserves the previous database record. Reload before retrying conflicting edits.
- GET /api/upstox/search?q=RELIANCE returns up to 20 instrument groups. GET /api/upstox/quotes?q=INE002A01018 returns venue records with price, percentage change, volume and timestamp in epoch milliseconds or a null quote. GET /api/upstox/history?q=INE002A01018&exchange=NSE returns daily OHLCV in ascending order. Substitute BSE for the other venue. Access requires a valid session and an exact owner ID match. No token or provider error payload is sent to clients.

## Verification

Run npm test for auth, validation, stale revision handling, credential isolation, fixture-based quote parsing, simulated model tests and SQLite reopen. Set TEST_MONGODB_URI to a disposable Mongo database before testing to include MongoDB. CI supplies a Mongo service. Run node tests/browser.mjs with the local app and Chrome available. The script creates and deletes a temporary practice account. Verify live responses separately with the owner's credential. No authenticated live call was made during development.

Suggested commits are feat: persist versioned account workspaces, feat: add private Upstox quotes and history, and test: exercise account and provider boundaries.

## Find My Stocks

In the owner's workspace choose **Find My Stocks → Upstox · NSE & BSE**. Set the budget in INR, duration in trading sessions, risk and venue. The starter list is a fixed set of symbol search keys in server/discovery.ts, without any seeded prices. To screen specific companies, save them through **NSE & BSE**, then choose **Saved stocks**. The screener works from prices and volume alone. Demo-only objectives, sector constraints and synthetic fundamentals do not enter this screen.

GET /api/upstox/scan?q=starter&exchange=Both accepts starter or saved and Both, NSE or BSE. It requires the owner session. It returns requested, available, selected, failed and rows. The server batches quotes, selects the eligible listing with highest last-price times daily volume per ISIN and requests daily histories for at most 20 companies by that measure. Cached for 30 seconds, five scans per minute. Only EQ, A and B types with valid lot sizes qualify. History excludes the current IST calendar day. A weekday regular-session snapshot must be within 15 minutes. Outside that window the last expected weekday close must have a quote from 15:15 IST or later. This conservative weekday approximation can suppress matches on holidays. Missing histories and stale quotes never trigger sample substitution.

The unvalidated screen in src/research.ts uses a review horizon H of 1–252 sessions. For longer requests only the first-year review is shown. At least 60 overlapping windows and 65 bars are required. Gaps over seven days, daily moves above 25% in absolute value, nonpositive recent volume, very low liquidity and zero volatility suppress results. Adjustments remain unverified.

- The trend compares the quote with the trailing average of up to twice the momentum span (maximum 200 observations). Momentum compares with the close at a lookback of roughly sqrt(10 × H), bounded to 5–126. Both must be positive.
- Conservative through very aggressive annualised volatility ceilings are 22%, 32%, 45% and 60%. Volatility uses up to 252 daily returns. Stability carries 55, 40, 30 or 20 points. Momentum takes 65%, 45% or 25% of the remaining points for H up to 10, up to 63 or longer. Trend takes the remainder. A fit of 55 is the minimum. Points are heuristics, without probability calibration.
- Entry spans the median next-session dip to the quote. Exit spans the 40th and 65th percentiles of maximum rises over H sessions. Downside uses the 90th percentile of maximum drops over H sessions. Each historical window starts at its preceding close. These are separate excursions. They cannot establish the order of fills or imply profitability. Overlapping samples are correlated.
- Ranked positions use whole lots, the per-stock cap, remaining cash, remaining loss allowance and 0.15% illustrative fees per leg. Actual costs, concentration and drawdowns can be higher. This is private research with no orders and no connection to the demo portfolio.

Run npm test and node tests/browser.mjs against a running local instance. The tests include simulated broker responses and an isolated owner page. Verify your own quotes and history against Upstox before relying on observations.
