import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { dayIST, type Candidate, type Daily, type Scan } from "./discovery";

const endpoint = "https://mcp.nseindia.in/bhavcopy/cm/mcp";
const date = z.iso.date();
const history = z.object({
  symbol: z.string(),
  next_end_date: date.nullish(),
  data: z
    .array(
      z.object({
        symbol: z.string(),
        series: z.string(),
        date,
        open: z.number().positive(),
        high: z.number().positive(),
        low: z.number().positive(),
        close: z.number().positive(),
        volume: z.int().nonnegative(),
      }),
    )
    .max(100),
});
const actions = z.object({
  symbol: z.string(),
  count: z.int().nonnegative(),
  actions: z.array(
    z.object({
      purpose: z.string().optional(),
      exDate: date,
      actionType: z.string(),
      adjustmentFactor: z.number().optional(),
    }),
  ),
});
type Call = (
  name: string,
  args: Record<string, string | number>,
) => Promise<unknown>;
let nextId = 1;
let blockedUntil = 0;
export const call: Call = async (name, args) => {
  if (Date.now() < blockedUntil) throw Error("NSE rate limit");
  const id = nextId++;
  const response = await fetch(endpoint, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(12000),
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "MCP-Protocol-Version": "2025-03-26",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id,
      method: "tools/call",
      params: { name, arguments: args },
    }),
  });
  if (response.status === 429)
    blockedUntil =
      Date.now() +
      Math.max(60, Number(response.headers.get("retry-after")) || 60) * 1000;
  if (!response.ok) throw Error("NSE unavailable");
  const raw = await response.text();
  const message = JSON.parse(
    raw.startsWith("event:") || raw.startsWith("data:")
      ? raw
          .split("\n")
          .find((x) => x.startsWith("data:"))!
          .slice(5)
      : raw,
  );
  if (message.id !== id || message.result?.isError || message.error)
    throw Error("NSE tool error");
  return JSON.parse(message.result.content[0].text);
};

export async function verifiedActions(
  symbol: string,
  fromDate: string,
  toDate: string,
  invoke = call,
) {
  const ca = actions.parse(
    await invoke("get_corporate_actions", {
      symbol,
      fromDate: fromDate,
      toDate: toDate,
    }),
  );
  if (ca.symbol !== symbol || ca.count !== ca.actions.length)
    throw Error("Unverified actions");
  return ca;
}
export async function nseCandidate(
  symbol: string,
  required: number,
  invoke: Call = call,
): Promise<Candidate> {
  const bars = new Map<string, Daily>();
  let endDate = "today";
  const today = dayIST(Date.now());
  for (let page = 0; page < 7 && bars.size < required; page++) {
    const chunk = history.parse(
      await invoke("get_stock_history", { symbol, months: 3, endDate }),
    );
    if (chunk.symbol !== symbol) throw Error("Wrong instrument");
    for (const row of chunk.data) {
      if (row.series !== "EQ") continue;
      const { date: time, open, high, low, close, volume } = row;
      if (
        row.symbol !== symbol ||
        time > today ||
        low > Math.min(open, close) ||
        high < Math.max(open, close)
      )
        throw Error("Invalid history");
      bars.set(time, { time, open, high, low, close, volume });
    }
    if (!chunk.next_end_date || chunk.next_end_date >= endDate) break;
    endDate = chunk.next_end_date;
  }
  const sorted = [...bars.values()].sort((a, b) =>
    a.time.localeCompare(b.time),
  );
  if (sorted.length < required) throw Error("Short history");
  const last = sorted.pop()!;
  const time = Date.parse(last.time + "T15:30:00+05:30");
  if (!last.volume || time > Date.now() || Date.now() - time > 7 * 86400000)
    throw Error("Stale close");
  const ca = await verifiedActions(symbol, sorted[0].time, last.time, invoke);
  // Never compare raw prices across a capital change.
  const cutoff = ca.actions
    .filter(
      (a) => a.actionType !== "DIVIDEND" || (a.adjustmentFactor ?? 1) !== 1,
    )
    .map((a) => a.exDate)
    .sort()
    .at(-1);
  const prior = cutoff ? sorted.filter((x) => x.time >= cutoff) : sorted;
  if (prior.length < required - 1) throw Error("Too little post-action data");
  return {
    events: ca.actions,
    lastBar: last,
    name: symbol,
    isin: "NSE:" + symbol,
    aliases: [symbol],
    listing: {
      key: "NSE:" + symbol,
      exchange: "NSE",
      symbol,
      code: symbol,
      lot: 1,
      restricted: false,
    },
    bars: prior,
    price: last.close,
    time,
  };
}

const cache = new Map<string, { until: number; data: Promise<Candidate> }>();
export function load(symbol: string, required: number) {
  const key = symbol + "/" + required;
  const prior = cache.get(key);
  if (prior && prior.until > Date.now()) return prior.data;
  const data = nseCandidate(symbol, required).catch((e) => {
    cache.delete(key);
    throw e;
  });
  if (cache.size >= 64) cache.delete(cache.keys().next().value!);
  cache.set(key, { until: Date.now() + 1800000, data });
  return data;
}
export async function nseScan(
  symbols: string[],
  minimum: number,
  fetchOne = load,
): Promise<Scan> {
  const queue = [...new Set(symbols)];
  const requested = queue.length;
  const valid: Candidate[] = [];
  async function worker() {
    while (queue.length) {
      const symbol = queue.shift()!;
      try {
        valid.push(await fetchOne(symbol, minimum));
      } catch {
        /* Incomplete listings never get demo substitutes. */
      }
    }
  }
  await Promise.all(Array.from({ length: 3 }, worker));
  const latest = Math.max(...valid.map((s) => s.time));
  const rows = valid
    .filter((s) => s.time === latest)
    .sort((a, b) => a.name.localeCompare(b.name));
  return {
    requested,
    available: rows.length,
    selected: requested,
    failed: requested - rows.length,
    rows,
  };
}
export const nse = Router();
let running = 0;
let tail = Promise.resolve();
nse.get("/scan", rateLimit({ windowMs: 60000, limit: 6 }), async (req, res) => {
  res.set("Cache-Control", "private, no-store");
  if (
    !["localhost", "127.0.0.1", "[::1]"].includes(req.hostname) ||
    req.get("sec-fetch-site") === "cross-site"
  )
    return res.sendStatus(403);
  const input = z
    .object({
      symbols: z
        .string()
        .max(220)
        .transform((x) => x.toUpperCase().split(","))
        .pipe(
          z
            .array(z.string().regex(/^[A-Z0-9][A-Z0-9&.-]{0,19}$/))
            .min(1)
            .max(10),
        ),
      days: z.coerce.number().int().positive().max(252),
    })
    .safeParse(req.query);
  if (!input.success)
    return res.status(400).json({ error: "Enter up to 10 NSE symbols." });
  if (running >= 3 || Date.now() < blockedUntil)
    return res
      .status(429)
      .json({ error: "NSE retrieval busy. Try again shortly." });
  running++;
  const previous = tail;
  let release!: () => void;
  tail = new Promise<void>((resolve) => {
    release = resolve;
  });
  await previous;
  try {
    const days = input.data.days;
    const result = await nseScan(
      input.data.symbols,
      days <= 42 ? 103 : days <= 100 ? 161 : days <= 150 ? 211 : 313,
    );
    if (!result.rows.length)
      return res.status(502).json({
        error:
          "No verified NSE history available. Check symbols, connectivity and corporate actions, then retry.",
      });
    res.json(result);
  } finally {
    running--;
    release();
  }
});
