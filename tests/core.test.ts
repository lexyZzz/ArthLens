import test from "node:test";
import assert from "node:assert/strict";
import { market } from "../server/data";
import { simulate, fees } from "../server/sim";
import { analyze, allocate, defaults } from "../src/engine";
test("Unique dual listings, ordered and internally consistent candles", () => {
  assert.equal(
    new Set(market.stocks.map((x) => x.bse)).size,
    market.stocks.length,
  );
  for (const s of market.stocks) {
    assert.equal(s.bars.at(-1)?.close, s.price);
    s.bars.forEach((b, i) =>
      assert(
        b.low <= Math.min(b.open, b.close) &&
          b.high >= Math.max(b.open, b.close) &&
          (!i || b.time > s.bars[i - 1].time),
      ),
    );
  }
});
test("Portfolio respects whole units, concentration, fees, risk and available cash", () => {
  for (const days of [1, 15, 50, 500, 2500])
    for (const budget of [1, 1000, 25000, 1e7]) {
      const p = { ...defaults, budget, days };
      const rows = market.stocks.map((s) => analyze(s, p));
      for (const s of rows)
        assert(
          Math.abs(s.parts.reduce((a, b) => a + b.weight, 0) - 100) < 1e-7,
        );
      const plan = allocate(rows, p);
      assert.equal(plan.length, new Set(plan.map((x) => x.sector)).size);
      assert(
        plan.every(
          (x) => Number.isInteger(x.units) && x.value <= (budget * p.max) / 100,
        ),
      );
      assert(plan.reduce((a, x) => a + x.value * (1 + fees), 0) <= budget);
      assert(
        plan.reduce((a, x) => a + x.value * (x.stress + fees * 2), 0) <=
          (budget * p.loss) / 100,
      );
      if (budget === 1) assert.equal(plan.length, 0);
      if (budget === 25000) assert(plan.length);
    }
});
test("Future prices cannot affect earlier trades", () => {
  const s = market.stocks[0],
    copy = structuredClone(s);
  copy.bars.at(-4)!.close *= 3;
  const run = (stock: typeof s) =>
    simulate(stock, market.indices[0], 10000, 126).equity.slice(0, -4);
  assert.deepEqual(run(s), run(copy));
});
test("HTTP market and simulation contracts", async () => {
  process.env.NODE_ENV = "test";
  const { app } = await import("../server/index");
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  try {
    const addr = server.address();
    assert(addr && typeof addr !== "string");
    const base = "http://127.0.0.1:" + addr.port + "/api/";
    assert.equal((await fetch(base + "demo/market")).status, 200);
    for (const budget of [0, 10000]) {
      const r = await fetch(base + "backtest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ budget, symbol: "TCS", days: 126 }),
      });
      assert.equal(r.status, budget ? 200 : 400);
      if (budget) assert.equal(((await r.json()) as any).equity.length, 126);
    }
    assert.equal((await fetch(base + "forecast/UNKNOWN")).status, 400);
  } finally {
    server.close();
  }
});

import { shortlist, scenarios } from "../src/research";
import { fresh } from "../server/discovery";
const snapshot = Date.parse("2026-12-18T10:00:00Z");
const candidates = market.stocks.map((s) => ({
  name: s.name,
  isin: s.symbol,
  aliases: [s.symbol],
  time: snapshot,
  price: s.price,
  listing: {
    key: s.symbol,
    exchange: "NSE",
    symbol: s.symbol,
    code: s.bse,
    lot: 1,
    restricted: false,
  },
  bars: s.bars.slice(0, -1),
}));
test("Discovery sizes whole lots within both budgets, once per company", () => {
  const rows = shortlist(candidates, defaults, snapshot);
  assert(rows.picks.length > 1);
  const lots = shortlist(
    [...candidates, ...candidates].map((x) => ({
      ...x,
      listing: { ...x.listing, lot: 2 },
    })),
    defaults,
    snapshot,
  );
  assert(lots.picks.length > 0);
  assert.equal(new Set(lots.picks.map((x) => x.isin)).size, lots.picks.length);
  assert(
    lots.picks.every(
      (x) =>
        x.units % 2 === 0 &&
        x.amount + x.cost <= (defaults.max / 100) * defaults.budget,
    ),
  );
  assert(lots.cash >= 0);
  assert(
    lots.picks.reduce((a, x) => a + x.atRisk, 0) <=
      (defaults.loss / 100) * defaults.budget,
  );
  for (const patch of [
    { budget: 1 },
    { loss: 0 },
    { max: 0 },
    { venue: "BSE" },
    { count: 0 },
  ])
    assert.equal(
      shortlist(candidates, { ...defaults, ...patch }, snapshot).picks.length,
      0,
    );
});
test("Horizon, risk, stale data and history gates", () => {
  const picks = shortlist(candidates, defaults, snapshot).picks;
  const short = shortlist(candidates, { ...defaults, days: 5 }, snapshot).picks;
  assert(short.length && short.every((x) => x.levels.horizon === 5));
  assert(
    shortlist(candidates, { ...defaults, risk: 0 }, snapshot).picks.length <
      picks.length,
  );
  assert.equal(
    shortlist(candidates, defaults, snapshot + 7 * 86400000).picks.length,
    0,
  );
  assert.equal(fresh(snapshot - 16 * 60000, snapshot), false);
  assert.equal(scenarios(candidates[0].bars.slice(-40), 120, 5), null);
  for (const s of picks) {
    assert(
      s.levels.entryLow < s.price &&
        s.levels.exitLow > s.price &&
        s.levels.exitHigh > s.levels.exitLow,
    );
    assert(s.levels.downside > 0 && s.levels.worst >= s.levels.downside);
  }
});

import {
  addCSV,
  csvContents,
  fileScan,
  required,
  type Book,
} from "../src/files";
import { zipSync, strToU8 } from "fflate";
test("UDiFF batches, ZIP, missing history, duplicate ISIN, corrupt rows and date order", () => {
  const book: Book = new Map();
  const header =
    "TradDt,Sgmt,Src,FinInstrmTp,ISIN,TckrSymb,SctySrs,FinInstrmNm,OpnPric,HghPric,LwPric,ClsPric,TtlTradgVol,NewBrdLotQty";
  const lines = Array.from(
    { length: 82 },
    (_, i) =>
      new Date(Date.UTC(2025, 0, 1 + i)).toISOString().slice(0, 10) +
      ',CM,NSE,STK,INE002A01018,EXAMPLE,EQ,"Example, Ltd",100,105,97,102,200000,1',
  );
  const csv = [header, ...lines].join("\n");
  assert.equal(required(21), 82);
  addCSV(book, header + "\n" + lines[0]);
  assert(!fileScan(book, "Both", 21).scan.rows.length);
  const archive = zipSync({ "market.csv": strToU8(csv) });
  csvContents(archive, true, (text) =>
    assert.equal(addCSV(book, text).accepted, 81),
  );
  addCSV(
    book,
    csv
      .replaceAll(",NSE,", ",BSE,")
      .replaceAll(",EQ,", ",A,")
      .replaceAll("200000", "100000"),
  );
  const rows = fileScan(book, "Both", 21).scan.rows;
  assert.equal(rows.length, 1);
  assert.equal(rows[0].listing.exchange, "NSE");
  assert.equal(rows[0].bars.length, 81);
  assert.equal(fileScan(book, "BSE", 21).scan.rows[0].listing.exchange, "BSE");
  assert.equal(
    addCSV(book, header + "\n" + lines[0].replace("105", "80")).skipped,
    1,
  );
  assert.throws(() =>
    addCSV(book, header + "\n" + lines[0].replace("102", "103")),
  );
});
test("Single security archives require identifiers and accept formatted volumes", () => {
  const book: Book = new Map();
  const csv =
    'Date,Open Price,High Price,Low Price,Close Price,No. of Shares\n08-Jan-2025,100,103,98,102,"50,000"';
  assert.throws(() => addCSV(book, csv));
  addCSV(book, csv, {
    isin: "INE002A01018",
    exchange: "BSE",
    symbol: "EXAMPLE",
  });
  assert.equal(
    book.get("BSE|INE002A01018")?.bars.get("2025-01-08")?.volume,
    50000,
  );
});

import { nseCandidate, nseScan } from "../server/nse";
test("NSE daily scan chains history and verifies capital changes without credentials", async () => {
  const dates = Array.from({ length: 120 }, (_, i) =>
    new Date(Date.now() - (121 - i) * 86400000).toISOString().slice(0, 10),
  );
  let action = "DIVIDEND";
  const mock = async (name: string, args: Record<string, string | number>) => {
    const symbol = args.symbol;
    if (name === "get_corporate_actions")
      return {
        symbol,
        count: 1,
        actions: [{ actionType: action, exDate: dates[99] }],
      };
    const latest = args.endDate === "today";
    if (!latest) assert.equal(args.endDate, dates[59]);
    return {
      symbol,
      next_end_date: latest ? dates[59] : null,
      data: dates.slice(latest ? 60 : 0, latest ? 120 : 60).map((date) => ({
        symbol,
        date,
        series: "EQ",
        open: 10,
        high: 12,
        low: 9,
        close: 11,
        volume: 90000,
      })),
    };
  };
  const candidate = await nseCandidate("EXAMPLE", 103, mock);
  assert.equal(candidate.bars.length, 119);
  assert.equal(candidate.bars.at(-1)?.time, dates[118]);
  const scan = await nseScan(
    ["EXAMPLE", "EXAMPLE", "BAD"],
    103,
    async (symbol) => {
      if (symbol === "BAD") throw Error();
      return candidate;
    },
  );
  assert.equal(scan.rows.length, 1);
  assert.equal(scan.failed, 1);
  action = "SPLIT";
  await assert.rejects(nseCandidate("EXAMPLE", 103, mock));
});

import { assemble } from "../server/market";
import { indicators } from "../src/metrics";
import { dayIST } from "../server/discovery";
test("NSE workspace aligns sessions, keeps incomplete data out and uses no demo financials", async () => {
  const bars = Array.from({ length: 105 }, (_, i) => ({
    time: dayIST(Date.now() - (105 - i) * 86400000),
    open: 100,
    high: 105,
    low: 95,
    close: 100 + (i % 4),
    volume: 50000,
  }));
  const date = bars.at(-1)!.time;
  const invoke = async (
    name: string,
    args: Record<string, string | number>,
  ) => {
    if (name === "get_market_breadth")
      return { date, advances: 5, declines: 7, unchanged: 1 };
    if (name === "get_index_snapshot")
      return {
        date,
        indices: [
          { date, indexName: "Nifty IT", pctChange: 0.7 },
          { date, indexName: "Other" },
        ],
      };
    return {
      index: args.indexName,
      data: bars.map((b) => ({ ...b, date: b.time })),
    };
  };
  const loader = async (symbol: string) => {
    const lastBar = bars.at(symbol === "INFY" ? -1 : -2)!;
    return {
      ...candidates[0],
      listing: { ...candidates[0].listing, symbol },
      price: lastBar.close,
      lastBar,
      bars: bars.slice(0, -2),
      events: [],
    };
  };
  const result = await assemble(["INFY", "TCS"], loader, invoke);
  assert.equal(result.stocks.length, 1);
  assert.equal(result.stocks[0].pe, undefined);
  assert.equal(result.stocks[0].source, "NSE");
  assert.deepEqual(result.missing, ["TCS"]);
  assert.equal(result.sectorIndices?.[0].value, 0.7);
  assert.equal(result.breadth?.advances, 5);
  assert(Number.isFinite(analyze(result.stocks[0], defaults).vol));
  assert(
    !JSON.stringify(indicators(result.stocks[0], result.indices[0])).includes(
      "NaN",
    ),
  );
  await assert.rejects(assemble(["TCS"], loader, invoke));
});

import { parseSession, historyFor } from "../server/archive";
import { screen } from "../server/wide";

test("NSE archive keeps only valid EQ shares and rejects mismatched dates and discontinuities", () => {
  const header =
    "TradDt,Sgmt,Src,FinInstrmTp,SctySrs,ISIN,TckrSymb,OpnPric,HghPric,LwPric,ClsPric,TtlTradgVol,NewBrdLotQty,PrvsClsgPric";
  const csv =
    header +
    "\n2026-12-18,CM,NSE,STK,EQ,INE123456789,EXAMPLE,10,12,9,11,20000,1,10";
  const report = parseSession(csv, "2026-12-18");
  assert.equal(report.size, 1);
  assert.equal(parseSession(csv.replace(",EQ,", ",BE,"), "2026-12-18").size, 0);
  assert.throws(() => parseSession(csv, "2026-12-17"));
  assert.equal(historyFor([report, new Map()], "INE123456789"), null);
  assert.equal(historyFor([report, report], "INE123456789"), null);
});

test("Whole market scan goes beyond ten symbols, filters budgets and fails closed on action checks", async () => {
  const days = Array.from(
    { length: 103 },
    (_, i) =>
      new Map(
        market.stocks.map((s) => {
          const bar = s.bars.at(-i - 1)!;
          return [
            s.symbol,
            {
              ...bar,
              symbol: s.symbol,
              name: s.name,
              lot: 1,
              previous: s.bars.at(-i - 2)!.close,
            },
          ] as const;
        }),
      ),
  );
  const date = market.stocks[0].bars.at(-1)!.time;
  const p = { ...defaults, days: 5, risk: 3, count: 1 };
  const good = await screen(days, date, p, async () => true);
  assert(good.requested > 10);
  assert.equal(good.rows.length, 1);
  const poor = await screen(days, date, { ...p, budget: 1 }, async () => true);
  assert.equal(poor.affordable, 0);
  const bad = await screen(days, date, p, async () => {
    throw Error("offline");
  });
  assert.equal(bad.rows.length, 0);
  assert.equal(bad.unchecked, 1);
  const next = await screen(
    days,
    date,
    p,
    async (row) => row.isin !== good.rows[0].isin,
  );
  assert.equal(next.excluded, 1);
  assert(!next.rows.some((row) => row.isin === good.rows[0].isin));
});
