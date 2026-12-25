import { discover } from "./wide";
import { marketSnapshot } from "./market";
import { nse } from "./nse";
import { accounts } from "./auth";
import { openStore } from "./store";
import { broker } from "./upstox";
import express from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { market } from "./data";
import { simulate } from "./sim";
if (
  process.env.NODE_ENV === "production" ||
  (process.env.DATA_MODE || "demo") !== "demo"
)
  throw Error(
    "Only local research mode is supported. Keep DATA_MODE=demo for simulations.",
  );
export const app = express();
app.use(
  helmet(),
  express.json({ limit: "512kb" }),
  rateLimit({ windowMs: 60000, limit: 120 }),
);
const auth = accounts(
  await openStore(
    process.env.NODE_ENV === "test" ? "" : process.env.MONGODB_URI,
    process.env.NODE_ENV === "test" ? ":memory:" : undefined,
  ),
);
app.post(
  "/api/nse/discover",
  rateLimit({ windowMs: 60000, limit: 30 }),
  discover,
);
app.use("/api/nse", nse);
app.use("/api/account", auth.router);
app.use("/api/upstox", auth.session, auth.required, broker);
app.get("/api/market", async (req, r) => {
  if (
    !["localhost", "127.0.0.1", "[::1]"].includes(req.hostname) ||
    req.get("sec-fetch-site") === "cross-site"
  )
    return r.sendStatus(403);
  try {
    r.set("Cache-Control", "private, no-store").json(await marketSnapshot());
  } catch {
    r.status(503).json({ error: "NSE close unavailable. Try again shortly." });
  }
});
app.get("/api/demo/market", (_, r) =>
  r.set("Cache-Control", "private, max-age=60").json(market),
);
app.post("/api/backtest", (req, r) => {
  const { symbol, budget, days, index } = req.body || {};
  const s = market.stocks.find((x) => x.symbol === symbol);
  if (
    !s ||
    !Number.isInteger(days) ||
    days < 5 ||
    days > 750 ||
    !Number.isFinite(budget) ||
    budget <= 0 ||
    budget > Number.MAX_SAFE_INTEGER
  )
    return r.sendStatus(400);
  r.json(
    simulate(
      s,
      market.indices.find((x) => x.symbol === index) ?? market.indices[0],
      budget,
      days,
    ),
  );
});
const file = process.env.LOG_FILE || "predictions.jsonl";
const history = existsSync(file)
  ? readFileSync(file, "utf8")
      .split("\n")
      .filter(Boolean)
      .map((x) => JSON.parse(x))
  : [];
app.get("/api/predictions", (_, r) =>
  r.json(history.map(({ history, ...meta }) => meta)),
);
app.get("/api/forecast/:symbol", async (req, r) => {
  const s = market.stocks.find((x) => x.symbol === req.params.symbol),
    days = Number(req.query.days);
  if (!s || ![1, 5, 10, 21, 63, 126, 252].includes(days))
    return r.sendStatus(400);
  const cached = history.find(
    (x) =>
      x.symbol === s.symbol &&
      x.days === days &&
      x.date === market.date &&
      x.version === "ols-lags-v1",
  );
  if (cached) return r.json(cached);
  try {
    const res = await fetch(
      (process.env.ML_URL || "http://127.0.0.1:8010") + "/forecast",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({ days, closes: s.bars.map((b) => b.close) }),
      },
    );
    if (!res.ok) throw Error();
    const record = {
      ...((await res.json()) as object),
      symbol: s.symbol,
      date: market.date,
      price: s.price,
      run: new Date().toISOString(),
    };
    appendFileSync(file, JSON.stringify(record) + "\n");
    history.push(record);
    r.json(record);
  } catch {
    r.status(503).json({ error: "Model service unavailable" });
  }
});
app.use(express.static("dist"));
app.use(((err, req, res, next) => {
  res.sendStatus(err.status === 400 ? 400 : err.status === 413 ? 413 : 500);
}) as express.ErrorRequestHandler);
if (process.env.NODE_ENV !== "test")
  app.listen(Number(process.env.PORT || 3100), process.env.HOST || "127.0.0.1");
