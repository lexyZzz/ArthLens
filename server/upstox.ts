import { universe, dayIST, fresh, type Daily, type Scan } from "./discovery";
import { gunzipSync } from "node:zlib";
import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { setTimeout as delay } from "node:timers/promises";
export type Listing = {
  key: string;
  exchange: string;
  symbol: string;
  code: string;
  lot: number;
  restricted: boolean;
};
export type Instrument = { isin: string; name: string; listings: Listing[] };
const valid = /^IN[A-Z0-9]{10}$/;
export function instruments(raw: unknown): Instrument[] {
  if (!Array.isArray(raw)) throw Error();
  const grouped = new Map<string, Instrument>();
  for (const r of raw) {
    if (
      !r ||
      !["BSE_EQ", "NSE_EQ"].includes(r.segment) ||
      !valid.test(r.isin) ||
      r.instrument_key !== r.segment + "|" + r.isin ||
      typeof r.trading_symbol !== "string" ||
      typeof r.name !== "string" ||
      !["EQ", "A", "B", "X", "T", "XT", "Z", "M", "MT"].includes(
        r.instrument_type,
      )
    )
      continue;
    const item: Instrument = grouped.get(r.isin) ?? {
      isin: r.isin,
      name: r.name,
      listings: [],
    };
    if (!item.listings.some((l) => l.key === r.instrument_key))
      item.listings.push({
        key: r.instrument_key,
        exchange: r.segment.slice(0, 3),
        symbol: r.trading_symbol,
        code: String(r.exchange_token),
        lot: Number.isSafeInteger(r.lot_size) ? r.lot_size : 0,
        restricted:
          !["EQ", "A", "B"].includes(r.instrument_type) ||
          r.is_suspended === true,
      });
    grouped.set(r.isin, item);
  }
  if (!grouped.size) throw Error();
  return [...grouped.values()];
}
function timestamp(v: unknown) {
  const t =
    typeof v === "string" && !/^\d+$/.test(v) ? Date.parse(v) : Number(v);
  return Number.isFinite(t) && t > 0 && t <= Date.now() + 60000 ? t : null;
}
export function quoteRows(item: Instrument, data: Record<string, any>) {
  return item.listings.map((listing) => {
    const q = Object.values(data).find(
      (x) => x?.instrument_token === listing.key,
    );
    const time = timestamp(q?.last_trade_time) ?? timestamp(q?.timestamp);
    if (!time || !Number.isFinite(q.last_price) || q.last_price <= 0)
      return { ...listing, quote: null };
    const price = q.last_price,
      prior = price - q.net_change;
    return {
      ...listing,
      quote: {
        price,
        time,
        change:
          Number.isFinite(q.net_change) && prior > 0
            ? (q.net_change / prior) * 100
            : null,
        volume:
          Number.isSafeInteger(q.volume) && q.volume >= 0 ? q.volume : null,
      },
    };
  });
}
export function candles(raw: unknown) {
  if (!Array.isArray(raw)) throw Error();
  const points = new Map<string, Daily>();
  for (const row of raw) {
    if (!Array.isArray(row)) continue;
    const [stamp, open, high, low, close, volume] = row;
    const time = String(stamp).slice(0, 10);
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(time) ||
      !timestamp(stamp) ||
      ![open, high, low, close].every((x) => Number.isFinite(x) && x > 0) ||
      high < Math.max(open, close) ||
      low > Math.min(open, close) ||
      !Number.isSafeInteger(volume) ||
      volume < 0
    )
      continue;
    points.set(time, { time, open, high, low, close, volume });
  }
  if (!points.size) throw Error();
  return [...points.values()].sort((a, b) => a.time.localeCompare(b.time));
}
class Failure extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
const requests: number[] = [];
function checkQuota() {
  const now = Date.now();
  while (requests.length && requests[0] < now - 1800000) requests.shift();
  if (
    requests.length >= 1800 ||
    requests.at(-400)! > now - 60000 ||
    requests.at(-40)! > now - 1000
  )
    throw new Failure(
      429,
      "Local provider request budget exhausted. Retry later.",
    );
  requests.push(now);
}
async function get(url: string, token?: string) {
  for (let n = 0; n < 2; n++) {
    if (token) checkQuota();
    const r = await fetch(url, {
      signal: AbortSignal.timeout(20000),
      redirect: "error",
      headers: token
        ? { Authorization: "Bearer " + token, Accept: "application/json" }
        : {},
    });
    if (r.ok) return r;
    if ([401, 403].includes(r.status))
      throw new Failure(
        502,
        "Upstox rejected the analytics token or entitlement.",
      );
    if (r.status === 429)
      throw new Failure(429, "Upstox request limit reached. Try again later.");
    if (n || r.status < 500) break;
    await delay(500);
  }
  throw Error();
}
const cache = new Map<string, { expires: number; result: Promise<any> }>();
function cached<T>(
  key: string,
  ttl: number,
  load: () => Promise<T>,
): Promise<T> {
  const old = cache.get(key);
  if (old && old.expires > Date.now()) return old.result;
  if (cache.size >= 128) cache.delete(cache.keys().next().value!);
  const result = load().catch((e) => {
    cache.delete(key);
    throw e;
  });
  cache.set(key, { expires: Date.now() + ttl, result });
  return result;
}
async function api(path: string) {
  const r = await get(
    "https://api.upstox.com/" + path,
    process.env.UPSTOX_ANALYTICS_TOKEN,
  );
  const body = (await r.json()) as any;
  if (body.status !== "success" || !body.data) throw Error();
  return body.data;
}
function historyFor(key: string) {
  const day = (offset: number) => dayIST(Date.now() - offset * 86400000);
  return cached("history" + key + day(0), 900000, async () =>
    candles(
      (
        await api(
          "v3/historical-candle/" +
            encodeURIComponent(key) +
            "/days/1/" +
            day(0) +
            "/" +
            day(730),
        )
      ).candles,
    ),
  );
}
async function scan(
  list: Instrument[],
  saved: string[] | null,
  venue: string,
): Promise<Scan> {
  const pool = universe(list, saved, venue);
  const result: Scan = {
    requested: saved?.length ?? pool.length,
    available: 0,
    selected: 0,
    failed: 0,
    rows: [],
  };
  if (!pool.length) return result;
  const keys = pool.flatMap((x) => x.listings.map((l) => l.key)).join(",");
  const data = await api(
    "v2/market-quote/quotes?instrument_key=" + encodeURIComponent(keys),
  );
  const now = Date.now();
  // Choose the highest traded value on the eligible venues, once per ISIN.
  const liquid = pool
    .flatMap((item) => {
      const best = quoteRows(item, data)
        .filter(
          (r) =>
            r.quote && fresh(r.quote.time, now) && (r.quote.volume ?? 0) > 0,
        )
        .sort(
          (a, b) =>
            b.quote!.price * b.quote!.volume! -
            a.quote!.price * a.quote!.volume!,
        )[0];
      if (!best?.quote) return [];
      const { quote, ...listing } = best;
      return [{ item, listing, quote, turnover: quote.volume! * quote.price }];
    })
    .sort((a, b) => b.turnover - a.turnover);
  result.available = liquid.length;
  const queue = liquid.slice(0, 20);
  result.selected = queue.length;
  const names = new Map(
    list.map((x) => [x.isin, x.listings.map((l) => l.symbol)]),
  );
  let stopped = false;
  async function worker() {
    while (!stopped) {
      const next = queue.shift();
      if (!next) return;
      const { item, listing, quote } = next;
      try {
        const bars = (await historyFor(listing.key)).filter(
          (b) => b.time < dayIST(now) && b.time <= dayIST(quote.time),
        );
        result.rows.push({
          name: item.name,
          isin: item.isin,
          aliases: names.get(item.isin)!,
          listing,
          price: quote.price,
          time: quote.time,
          bars,
        });
      } catch (e) {
        if (e instanceof Failure) {
          stopped = true;
          throw e;
        }
        result.failed++;
      }
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker));
  if (result.selected && !result.rows.length)
    throw new Failure(
      502,
      "No usable Upstox daily histories. Try again later.",
    );
  return result;
}
const scanLimit = rateLimit({ windowMs: 60000, limit: 5 });
export const broker = Router();
broker.get("/scan", scanLimit, (_req, _res, next) => next());
broker.use(
  rateLimit({ windowMs: 60000, limit: 40 }),
  rateLimit({ windowMs: 1800000, limit: 900 }),
);
broker.use(async (req, res) => {
  res.set("Cache-Control", "private, no-store");
  if (
    !process.env.UPSTOX_ANALYTICS_TOKEN ||
    !process.env.UPSTOX_OWNER_ID ||
    res.locals.user._id !== process.env.UPSTOX_OWNER_ID
  )
    return res.sendStatus(403);
  if (
    req.method !== "GET" ||
    typeof req.query.q !== "string" ||
    !req.query.q.trim() ||
    req.query.q.length > 80
  )
    return res.sendStatus(400);
  const q = req.query.q.trim().toUpperCase();
  try {
    const list = await cached("master", 6 * 3600000, async () => {
      const r = await get(
        "https://assets.upstox.com/market-quote/instruments/exchange/complete.json.gz",
      );
      const buf = Buffer.from(await r.arrayBuffer());
      return instruments(
        JSON.parse(
          (buf[0] === 31
            ? gunzipSync(buf, { maxOutputLength: 300000000 })
            : buf
          ).toString(),
        ),
      );
    });
    if (req.path === "/scan") {
      const venue = String(req.query.exchange);
      if (
        !["STARTER", "SAVED"].includes(q) ||
        !["Both", "NSE", "BSE"].includes(venue)
      )
        return res.sendStatus(400);
      const saved: string[] | null =
        q === "SAVED" ? (res.locals.user.state.savedIsins ?? []) : null;
      const cacheKey = "scan:" + venue + ":" + q + ":" + JSON.stringify(saved);
      return res.json(
        await cached(cacheKey, 30000, () => scan(list, saved, venue)),
      );
    }
    if (req.path === "/search") {
      const matches = list.filter(
        (i) =>
          i.isin === q ||
          i.name.toUpperCase().includes(q) ||
          i.listings.some((l) => l.symbol.includes(q) || l.code === q),
      );
      const exact = (i: Instrument) =>
        Number(i.listings.some((l) => l.symbol === q || l.code === q));
      return res.json(matches.sort((a, b) => exact(b) - exact(a)).slice(0, 20));
    }
    const item = list.find((i) => i.isin === q);
    if (!item) return res.sendStatus(404);
    if (req.path === "/quotes") {
      const keys = item.listings.map((l) => l.key).join(",");
      return res.json(
        await cached("quotes" + q, 15000, async () =>
          quoteRows(
            item,
            await api(
              "v2/market-quote/quotes?instrument_key=" +
                encodeURIComponent(keys),
            ),
          ),
        ),
      );
    }
    const listing = item.listings.find(
      (l) => l.exchange === req.query.exchange,
    );
    if (req.path !== "/history" || !listing) return res.sendStatus(400);
    return res.json(await historyFor(listing.key));
  } catch (e) {
    res.status(e instanceof Failure ? e.status : 502).json({
      error:
        e instanceof Failure
          ? e.message
          : "Upstox data unavailable or invalid. No demo substitution.",
    });
  }
});
