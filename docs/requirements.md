Act as a senior full-stack developer, quantitative financial analyst,
machine learning engineer and professional UI/UX designer.

Build a production-quality, AI-powered Indian stock market analysis
and investment decision-support platform called "ArthLens".

The platform must analyse stocks listed on the National Stock Exchange
(NSE) and Bombay Stock Exchange (BSE) and generate personalised,
data-driven stock rankings, price forecasts, risk assessments and
portfolio suggestions.

The primary target audience consists of students and beginner
investors with limited capital, typically between ₹1,000 and ₹1,00,000,
who prefer short-term investments.

However, the platform must equally support experienced investors,
high-capital investors and long-term wealth-building strategies.

Do not restrict the platform to any particular age group, investment
amount or investment duration.

The website should feel like a professional fintech product comparable
in usability and sophistication to Groww, TradingView, Screener and
Tickertape, while maintaining its own original visual identity.

==================================================
1. PERSONALISED INVESTMENT ANALYSIS
==================================================

Allow users to enter the following parameters.

Investment Budget:
- ₹1,000
- ₹5,000
- ₹10,000
- ₹25,000
- ₹50,000
- ₹1,00,000
- ₹5,00,000
- ₹10,00,000+
- Custom amount

Investment Duration:
- 1–5 trading days
- 1–2 weeks
- 1 month
- 3 months
- 6 months
- 1 year
- 3 years
- 5 years
- 10+ years
- Custom duration

Risk Appetite:
- Conservative
- Moderate
- Aggressive
- Very Aggressive

Investment Objective:
- Capital preservation
- Short-term opportunities
- Swing trading
- Consistent growth
- Dividend income
- Long-term wealth creation
- Undervalued stock discovery

Additional Preferences:
- Preferred sectors
- Sectors to exclude
- Maximum acceptable loss
- Maximum allocation per stock
- Number of stocks
- NSE, BSE or both
- Large-cap, Mid-cap, Small-cap or All
- Minimum liquidity
- Existing investments

Generate personalised analysis based on the combination of these
inputs.

Do not assume that young investors have a high risk tolerance.
Do not equate low share prices with affordability or undervaluation.

Allow the system to recommend holding cash when no suitable
opportunities meet the user's constraints.

==================================================
2. PERSONALISED STOCK DISCOVERY
==================================================

Create a primary feature called "Find My Stocks".

After the user enters their preferences, display a ranked list of
suitable stocks based on quantitative analysis.

Each stock card must contain:

- Company name
- Company logo
- NSE and BSE ticker
- Current market price
- Price timestamp
- Daily percentage change
- Investment suitability score out of 100
- Forecast return range
- Probability of positive returns, when validated
- Suggested research entry range
- Potential exit range
- Risk management level
- Estimated holding period
- Risk-to-reward ratio
- Risk classification
- Forecast uncertainty
- Number of shares affordable
- Estimated investment amount
- Estimated transaction costs
- Potential profit and loss scenarios
- Technical sentiment
- Fundamental sentiment
- News sentiment
- Important upcoming events
- Reasons supporting the ranking
- Reasons the forecast could fail

Use the following research classifications:

- Strong Bullish
- Bullish
- Neutral
- Bearish
- Strong Bearish
- Insufficient Data
- Wait for Better Opportunity

Clearly distinguish historical facts, model predictions,
research signals and hypothetical scenarios.

Never guarantee returns or present unvalidated predictions as facts.

==================================================
3. INTELLIGENT STOCK SCORING ENGINE
==================================================

Develop a transparent stock scoring system using multiple categories.

A. Technical Analysis

Include:

- Simple Moving Average (SMA)
- Exponential Moving Average (EMA)
- RSI
- MACD
- Bollinger Bands
- VWAP
- Average True Range (ATR)
- ADX
- Stochastic Oscillator
- Fibonacci retracement
- Support and resistance
- Volume analysis
- Breakout detection
- Trend identification
- Momentum analysis
- Relative strength against benchmark
- Historical volatility
- Candlestick pattern detection

B. Fundamental Analysis

Include:

- Market capitalisation
- P/E ratio
- P/B ratio
- PEG ratio
- EPS
- ROE
- ROCE
- Debt-to-equity ratio
- Revenue growth
- Profit growth
- Operating margins
- Free cash flow
- Dividend yield
- Promoter holdings
- Promoter pledging
- FII and DII holdings
- Quarterly results
- Intrinsic valuation estimates
- Sector-relative valuation
- Financial health
- Earnings quality

Use industry-specific metrics where appropriate, especially for
banks, NBFCs and insurance companies.

C. Market Sentiment Analysis

Analyse:

- Financial news
- Company announcements
- Exchange filings
- Corporate actions
- Earnings reports
- Management commentary
- Sector performance
- Institutional activity
- Market sentiment
- Significant geopolitical and economic events

Use NLP to classify sentiment as positive, negative or neutral.

Display the original source, publication time and relevance of
every news-driven insight.

D. Risk Analysis

Include:

- Beta
- Annualised volatility
- Maximum drawdown
- Sharpe ratio
- Sortino ratio
- Value at Risk
- Liquidity risk
- Gap risk
- Concentration risk
- Financial distress indicators
- Abnormal trading activity
- Regulatory surveillance indicators
- Upcoming earnings risk

Flag illiquid, manipulated-looking or highly speculative stocks
with clear explanations.

==================================================
4. DYNAMIC SCORING BASED ON INVESTMENT DURATION
==================================================

The ranking algorithm must adapt to the user's investment horizon.

Use the following initial configurable weights as hypotheses.
Validate and optimise them through historical testing.

Very Short Term (1–5 trading days):
- Technical analysis: 40%
- Momentum and volume: 25%
- News sentiment: 15%
- Risk analysis: 15%
- Fundamental analysis: 5%

Short Term (1 week–1 month):
- Technical analysis: 35%
- Momentum and volume: 20%
- News sentiment: 15%
- Fundamental analysis: 15%
- Risk analysis: 15%

Medium Term (1–12 months):
- Fundamental analysis: 35%
- Technical analysis: 25%
- News sentiment: 15%
- Risk analysis: 15%
- Sector performance: 10%

Long Term (1–5 years):
- Fundamental analysis: 45%
- Growth potential: 20%
- Valuation: 15%
- Risk analysis: 15%
- Technical analysis: 5%

Very Long Term (5+ years):
- Financial strength: 30%
- Sustainable growth: 25%
- Competitive advantage: 20%
- Valuation: 15%
- Risk analysis: 10%

Adjust rankings further according to risk appetite, liquidity,
capital availability and portfolio diversification.

Normalise individual metrics appropriately and avoid double-counting
correlated indicators.

A suitability score of 85/100 must never be interpreted as an 85%
probability of making a profit.

Provide a complete breakdown of how each score was calculated.

==================================================
5. MACHINE LEARNING AND PRICE FORECASTING
==================================================

Build a separate Python-based machine learning service.

Evaluate the following models:

- Linear Regression
- Logistic Regression
- Random Forest
- XGBoost
- LightGBM
- ARIMA
- LSTM
- Ensemble learning

Start with simple baseline models before implementing complex models.

Use features such as:

- Historical OHLCV data
- Lagged returns
- Technical indicators
- Historical volatility
- Fundamental ratios
- Quarterly financial performance
- Market index movement
- Sector performance
- News sentiment
- Macroeconomic indicators
- Institutional activity
- Corporate events

Generate forecasts for:

- Next trading day
- Next 5 trading days
- Next 10 trading days
- Next 30 calendar days
- Next 3 months
- Next 6 months
- Next year

Use scenario-based fundamental projections for longer investment
horizons instead of claiming precise long-term price predictions.

Display:

- Bearish scenario
- Base scenario
- Bullish scenario
- Prediction intervals
- Expected return range
- Estimated downside
- Calibrated probability of positive returns, if supported
- Model reliability
- Important contributing features
- Last model training date

Implement explainable AI using SHAP or equivalent techniques.

Never fabricate model accuracy, confidence scores, price targets
or prediction probabilities.

If a model cannot outperform meaningful baseline strategies,
clearly communicate that limitation and suppress unsupported signals.

==================================================
6. BACKTESTING AND MODEL VALIDATION
==================================================

Create a dedicated backtesting engine.

Allow users to simulate:

"If I invested ₹10,000 using this strategy six months ago,
what would my investment be worth today?"

Include:

- Historical portfolio value
- Total returns
- Annualised returns where meaningful
- Win rate
- Loss rate
- Maximum drawdown
- Sharpe ratio
- Average holding period
- Number of trades
- Transaction costs
- Slippage
- Profit factor
- Benchmark comparison
- Risk-adjusted returns

Compare performance against:

- NIFTY 50
- SENSEX
- NIFTY Next 50
- NIFTY Midcap indices
- Appropriate sector indices
- Buy-and-hold strategies
- Simple forecasting baselines

Prevent:

- Look-ahead bias
- Survivorship bias
- Data leakage
- Overfitting
- Unrealistic trade execution

Use walk-forward validation, chronological train-test splits,
point-in-time financial data and historical stock universes.

Include delisted stocks where historical data is available.

Evaluate prediction models using:

- MAE
- RMSE
- Directional accuracy
- Precision
- Recall
- Brier score
- Probability calibration
- Prediction interval coverage
- Net returns after expenses

Provide a public model performance dashboard showing both successful
and unsuccessful predictions.

==================================================
7. SMART PORTFOLIO BUILDER
==================================================

Develop an intelligent portfolio allocation feature.

Given a user's budget, investment horizon and risk tolerance,
generate a hypothetical diversified portfolio.

Display:

- Selected stocks
- Number of shares
- Current price
- Allocation percentage
- Investment per company
- Sector allocation
- Remaining cash
- Forecast return range
- Estimated portfolio volatility
- Downside scenarios
- Estimated transaction charges

Support allocation methods including:

- Equal weight
- Risk parity
- Minimum variance
- Risk-adjusted optimisation
- Custom allocation

Consider:

- Whole-share purchasing constraints
- Applicable market lot sizes
- Stock correlations
- Sector concentration
- Maximum position limits
- Liquidity
- User-defined loss limits
- Transaction costs

Do not force the entire budget to be invested.

Provide suggestions for portfolio rebalancing and explain why
each stock was included.

==================================================
8. SMALL-CAPITAL INVESTOR MODE
==================================================

Create a feature called "Small Capital Mode".

Optimise the experience for users investing between ₹1,000
and ₹1,00,000 without limiting access to other features.

Include:

- Stocks affordable within the user's budget
- Realistic share quantities
- Estimated net returns after charges
- Brokerage and transaction cost calculator
- Capital preservation settings
- Risk management suggestions
- Simple explanations of financial terminology
- Beginner-friendly research summaries
- Virtual trading
- Monthly investment planner
- Capital growth simulator

Show users when frequent trading costs could significantly reduce
potential profits.

Do not promote penny stocks simply because they have low prices.

Avoid encouraging leverage, borrowed-money investing, options
or futures trading for beginners.

==================================================
9. INDIVIDUAL STOCK ANALYSIS PAGE
==================================================

Every listed company should have a detailed research page.

Include:

- Interactive candlestick charts
- Line and area charts
- Multiple technical indicator overlays
- Volume charts
- Historical price movements
- Forecast chart with uncertainty bands
- Company overview
- Business model
- Revenue breakdown where available
- Financial statements
- Balance sheet
- Profit and loss statement
- Cash flow statement
- Quarterly results
- Shareholding patterns
- Peer comparison
- Corporate actions
- Latest news
- Upcoming events
- Historical valuation
- SWOT analysis
- Bull case
- Bear case
- Key risks
- AI-generated research summary

Support chart intervals ranging from intraday to maximum available
historical data, depending on data availability and licensing.

Include a section called "Why is this stock moving?" that explains
possible reasons using verified news and market data.

Avoid presenting speculative explanations as established causes.

==================================================
10. ADVANCED STOCK SCREENER
==================================================

Create a powerful custom stock screener with filters for:

- Stock price
- Market capitalisation
- Industry
- Exchange
- P/E ratio
- ROE
- ROCE
- Debt-to-equity ratio
- Revenue growth
- Profit growth
- Dividend yield
- RSI
- MACD crossover
- Moving average crossover
- Volume breakout
- 52-week high and low
- Historical returns
- Forecast return
- Volatility
- Liquidity
- Risk level
- Suitability score

Allow users to save, edit and share screeners.

Create predefined screeners such as:

- Fundamentally Strong Companies
- Potential Swing Trading Opportunities
- Undervalued Companies
- High Growth Companies
- Low Debt Companies
- Dividend Stocks
- Momentum Stocks
- Breakout Candidates
- Stocks Near Support
- Stocks Within My Budget
- Lower Volatility Stocks
- Companies With Improving Financials

==================================================
11. AI INVESTMENT RESEARCH ASSISTANT
==================================================

Integrate a conversational AI assistant called "Arth AI".

Allow users to ask questions such as:

- What stocks should I research with ₹5,000 for two weeks?
- Compare Reliance and Tata Motors.
- Why is this stock falling?
- Is this company fundamentally strong?
- What are the risks of investing in this company?
- Explain RSI in simple terms.
- Analyse my current portfolio.
- What happens if the market falls by 10%?
- Explain why this stock received a score of 82.

Use retrieval-augmented generation (RAG) connected to verified
financial data, company filings and trustworthy news sources.

The AI assistant must:

- Cite its sources
- Display data timestamps
- Explain its reasoning using available evidence
- Clearly distinguish facts from forecasts
- Admit when information is unavailable
- Never invent stock prices or financial results
- Never guarantee profits
- Avoid unsupported personalised financial advice

Provide two explanation modes:

- Beginner Mode
- Advanced Mode

==================================================
12. PAPER TRADING AND PREDICTION TRACKING
==================================================

Create a virtual trading environment where users can practise
without risking real money.

Features:

- Custom virtual starting balance
- Virtual buy and sell orders
- Simulated brokerage charges
- Portfolio tracking
- Realised and unrealised profit/loss
- Trade history
- Performance analytics
- Trading journal
- Watchlists
- Strategy testing

Create a dedicated "Prediction Tracker" that permanently records:

- Stock name
- Prediction date
- Price at prediction
- Forecast range
- Forecast horizon
- Model version
- Original research signal
- Actual subsequent price
- Actual return
- Prediction outcome

Do not allow unsuccessful forecasts to be silently deleted.

==================================================
13. MARKET DASHBOARD
==================================================

The homepage should include:

- NIFTY 50
- SENSEX
- BANK NIFTY
- India VIX
- Sector performance
- Market breadth
- Top gainers
- Top losers
- Most active stocks
- Volume breakouts
- Market heatmap
- FII and DII activity
- Trending financial news
- Upcoming IPOs
- Upcoming results
- Dividend calendar
- Personalised watchlist
- Personalised research opportunities
- Portfolio overview

Clearly label real-time, delayed and end-of-day market data.

Account for Indian market holidays and trading sessions using
Asia/Kolkata timezone.

==================================================
14. SMART ALERT SYSTEM
==================================================

Allow users to configure alerts for:

- Price crossing a specified level
- RSI entering a specified range
- Moving average crossover
- Volume breakout
- Significant news
- Earnings announcements
- Dividend announcements
- Risk threshold breaches
- Portfolio drawdown
- Changes in stock suitability score
- Changes in forecast sentiment

Support:

- In-app notifications
- Email notifications
- Browser push notifications

Allow users to control notification frequency and disable alerts.

==================================================
15. UI/UX AND VISUAL DESIGN
==================================================

Design a premium, modern and professional fintech interface.

The platform should be visually appealing without overwhelming
beginner investors.

Use:

- Deep navy and charcoal backgrounds
- Emerald green positive indicators
- Soft red negative indicators
- Electric blue interactive elements
- Clean typography
- Subtle gradients
- Rounded cards
- Smooth micro-interactions
- Interactive financial charts
- Consistent spacing
- Dark and light modes
- Responsive mobile-first layouts

Avoid excessive glassmorphism, unnecessary animations, generic
AI-generated layouts and overly colourful interfaces.

Use Indian currency formatting:

₹1,000
₹10,000
₹1,00,000
₹10,00,000
₹1,00,00,000

Create the following navigation structure:

- Dashboard
- Find My Stocks
- Explore Markets
- Stock Screener
- Stock Comparison
- Portfolio
- Watchlist
- Predictions
- Backtesting
- Paper Trading
- Market News
- Arth AI
- Learn
- Alerts
- Settings

The main dashboard should prominently display a search bar and
a call-to-action button labelled "Find My Stocks".

Include loading skeletons, empty states, error states, tooltips,
accessible colours and smooth transitions.

Every button and navigation item must be functional.

==================================================
16. TECHNOLOGY STACK
==================================================

Use the following architecture.

Frontend:
- React.js
- TypeScript
- Vite
- Tailwind CSS
- shadcn/ui
- Framer Motion
- TradingView Lightweight Charts
- Recharts
- TanStack Query
- Zustand

Backend:
- Node.js
- Express.js
- TypeScript
- REST APIs
- WebSockets

Machine Learning Service:
- Python
- FastAPI
- Pandas
- NumPy
- Scikit-learn
- XGBoost
- LightGBM
- Statsmodels
- PyTorch where necessary
- SHAP

Database:
- MongoDB for users, preferences, watchlists and portfolios
- PostgreSQL with TimescaleDB for historical market data when needed
- Redis for caching and background task coordination

Authentication:
- Secure session-based authentication or properly managed JWTs
- Google OAuth
- Email verification
- Password recovery
- Secure password hashing

Background Processing:
- Scheduled market data ingestion
- News ingestion
- Indicator calculations
- Model training
- Prediction generation
- Alert processing

Deployment:
- Docker
- Docker Compose
- GitHub Actions
- Environment-based configuration
- Cloud-ready deployment architecture

Keep the architecture modular and avoid unnecessary infrastructure
during the initial MVP.

==================================================
17. FINANCIAL DATA INTEGRATION
==================================================

Implement a provider-independent market data service.

Investigate suitable authorised data sources and APIs, including:

- NSE and BSE authorised data providers
- Zerodha Kite Connect
- Upstox
- Angel One SmartAPI
- Financial data vendors
- Official exchange announcements and company filings

Verify current API availability, licensing, costs, rate limits,
historical coverage and redistribution rights before integration.

For development, support legally permitted historical datasets
and clearly labelled synthetic demonstration data.

Implement:

- API rate limiting
- Caching
- Retry mechanisms
- Duplicate removal
- Data validation
- Missing data handling
- Corporate action adjustments
- Exchange symbol mapping
- ISIN-based company identification
- Data freshness checks
- Market holiday handling

Do not count the same company listed on NSE and BSE as two
different portfolio holdings.

Never bypass exchange restrictions or scrape protected endpoints.

Never display mock data as live financial data.

==================================================
18. SECURITY AND REGULATORY CONSIDERATIONS
==================================================

Implement:

- Input validation
- Secure authentication
- Role-based access control
- API rate limiting
- Secure secret management
- HTTPS-ready configuration
- Protection against common web vulnerabilities
- Data privacy controls
- Audit logging
- Account deletion
- Secure database access

Treat the initial product as an educational research and paper
trading platform.

Before enabling public personalised investment recommendations,
paid stock calls or real-money execution, obtain appropriate review
of applicable SEBI regulations, registration requirements and
market data licensing obligations.

Do not assume that a disclaimer alone satisfies regulatory obligations.

Include appropriate disclosures about:

- Market risk
- Forecast uncertainty
- Historical performance
- Data delays
- Potential losses
- Model limitations
- Conflicts of interest

Keep real-money order execution disabled in the initial version.

==================================================
19. ADMIN DASHBOARD
==================================================

Create a separate administrator dashboard containing:

- User statistics
- Market data ingestion status
- API usage
- Rate-limit monitoring
- Data freshness
- Failed background jobs
- Model performance
- Prediction accuracy history
- Model drift monitoring
- System health
- Application logs
- User feedback
- Feature management

==================================================
20. DEVELOPMENT REQUIREMENTS
==================================================

Before writing code:

1. Produce the product requirements document.
2. Design the system architecture.
3. Define the database schemas.
4. Define the API contracts.
5. Explain the stock scoring methodology.
6. Define the machine learning pipeline.
7. Identify free and paid API dependencies.
8. Estimate infrastructure requirements.
9. Create a complete project folder structure.
10. Divide implementation into manageable milestones.

Then implement the application incrementally.

For every milestone provide:

- Complete working code
- File names and directory locations
- Installation commands
- Environment variable examples
- API documentation
- Unit tests
- Integration tests
- Acceptance criteria
- Instructions for running locally
- Git commit suggestions

Maintain a clean GitHub-ready repository with:

- README.md
- .env.example
- .gitignore
- Docker configuration
- Architecture documentation
- Database documentation
- API documentation
- Model documentation
- Testing instructions
- Screenshots
- Deployment instructions

Do not create a frontend-only demonstration and claim that the
entire application is complete.

Do not use hardcoded financial information in production mode.

If an external API requires credentials, implement its integration
interface and a clearly labelled demo mode.

Prioritise correctness, maintainability, financial transparency
and usability over unnecessary complexity.

The final product should be a functional, scalable and professionally
designed stock research platform suitable for a real-world fintech
startup and a high-quality software engineering portfolio.