# ArthLens product and engineering plan

The accompanying requirements.md is the full product backlog. First release targets a single local learner investigating Indian equities. Success means being able to screen, inspect evidence, model a cash-constrained allocation and practise trading without a broker account. Risk comes from explicit inputs only. Experienced users can inspect model errors and change assumptions. Public advice, broker orders and public data display are blocked pending licensing, security and SEBI review.

## Components and contracts

src/ React TypeScript Vite browser → same-origin server/ Express REST → private ml/ FastAPI NumPy service. tests/ covers calculations and HTTP, docs/screenshots/ captures the UI, .github/workflows/ runs CI. Start on one 2-core 4 GB host with 5 GB storage for synthetic daily bars, no GPU. Measure before scaling. Node owns the provider boundary, simulation and append-only local research records. Browser storage owns personal preferences and practice activity on this device. Never submit credentials here.

GET /api/market → {stocks,indices,date,mode} with unique instrument keys, sector, venue symbols and ascending daily bars {time,open,high,low,close,volume} in INR. POST /api/backtest accepts {symbol,budget,days}, returns equity and metrics. GET /api/forecast/:symbol?days=5 forwards closes and session count to POST /forecast and records results for GET /api/predictions. Reject unknown symbols and invalid amounts, fail closed on model outage.

## Target schemas for multi-user migration

Mongo users(_id,email unique,hash,roles,verifiedAt,oauthSub), sessions(tokenHash unique,userId,expiresAt TTL), profiles(userId unique,preferences,watchlist[isin],alerts), trades(userId,portfolioId,sequence unique within portfolio,isin,qty,price,fees,timestamp,note). Derive balances atomically. Timescale instruments(isin PK,sector,lot), listings(isin,venue,symbol,validFrom,validTo), candles(isin,venue,time PK,ohlcv,adjustment,knownAt), fundamentals(isin,period,knownAt,metrics), news(sourceId PK,url,publishedAt,text), predictions(id PK,isin,asOf,horizon,version,inputs,output), outcomes(predictionId PK,observedAt,price). Deny updates/deletes on prediction history. Redis cache keys include entitlement and as-of time. Use persistent workers and idempotent job keys for ingestion, validation, alerts and settlement.

## Method

Use section 4 weights in requirements.md by trading session count. Bound category scores to 0–100, omit unsupported factors and renormalise. Apply risk penalty separately. Screen on liquidity, whole lots, fees, position cap and stressed loss. Cash is valid. Weights are hypotheses. Never treat a score as probability.

Start with chronological lagged-return regression versus unchanged price. Refit using only matured labels each fold. Report out-of-sample error and suppress targets without validation. Before release require adjusted point-in-time data including delistings and release dates, purged walk-forward tuning, untouched final holdout, cost and calibration checks, drift and subgroup review. Compare logistic, trees, boosting, ARIMA, recurrent and ensemble models only after baseline gates. Beyond one year use scenarios.

## Dependencies and gates

Synthetic mode costs no data fees. [Kite](https://support.zerodha.com/category/trading-and-markets/general-kite/kite-api/articles/what-are-the-charges-for-kite-apis) excludes historical and live data on free tier. [Upstox](https://upstox.com/developer/api-documentation/rate-limiting/) offers free standard access with per-user limits. [Angel](https://smartapi.angelone.in/) needs confirmation of historical quotas and commercial terms. Seek written quotes for authorised vendor feeds, exchange filings, events, corrections and news. Review [NSE usage restrictions](https://nsearchives.nseindia.com/content/circulars/COMP56426.pdf) and [BSE tariffs](https://www.bseindia.com/downloads1/Information_Products_Pricing_Sheet.pdf). No vendor cleared. Confirm current fees, rate windows, archive depth, derived works, retention and public redistribution separately before connecting.

## Milestones and proposed commits

1. feat: synthetic market and research UI — chart and search resolve the same instrument.
2. feat: scoring and portfolio simulator — weights reconcile and spending including fees stays within budget.
3. feat: baseline and simulation API — historical signals precede execution and failed forecasts remain visible.
4. feat: local practice tools — watchlist and journal survive reload.
5. Future: licensed ingestion, authenticated accounts, operations and delivery — require permission matrix, audit, backup restore and privacy tests.
6. Future: validated models and grounded assistant — require independently reproduced out-of-time metrics and citation checks.
