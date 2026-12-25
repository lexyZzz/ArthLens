import { z } from "zod";
import type { MarketSnapshot, Stock } from "./data";
import { call, load } from "./nse";
import { dayIST, type Candidate, type Daily } from "./discovery";

// Display metadata only. All observations come from NSE.
const directory = new Map<string, [string, string]>([
  ["RELIANCE", ["Reliance Industries", "Energy"]],
  ["TCS", ["Tata Consultancy Services", "Technology"]],
  ["HDFCBANK", ["HDFC Bank", "Banking"]],
  ["INFY", ["Infosys", "Technology"]],
  ["ITC", ["ITC Limited", "Consumer"]],
  ["SBIN", ["State Bank of India", "Banking"]],
  ["BHARTIARTL", ["Bharti Airtel", "Telecom"]],
  ["SUNPHARMA", ["Sun Pharma", "Healthcare"]],
  ["NTPC", ["NTPC", "Energy"]],
  ["WIPRO", ["Wipro", "Technology"]],
  ["TATASTEEL", ["Tata Steel", "Metals"]],
  ["ONGC", ["Oil and Natural Gas", "Energy"]],
  ["AXISBANK", ["Axis Bank", "Banking"]],
  ["MARUTI", ["Maruti Suzuki", "Auto"]],
  ["CIPLA", ["Cipla", "Healthcare"]],
  ["IRFC", ["Indian Railway Finance", "Finance"]],
  ["INDHOTEL", ["Indian Hotels", "Travel"]],
  ["NHPC", ["NHPC", "Energy"]],
  ["DLF", ["DLF", "Realty"]],
  ["TITAN", ["Titan Company", "Consumer Durables"]],
  ["SUNTV", ["Sun TV Network", "Media"]],
  ["BEL", ["Bharat Electronics", "Industrials"]],
]);
export const universe = [...directory.keys()];
const indices = ["Nifty 50", "Nifty Next 50", "Nifty Bank", "India VIX"];
const sectorNames = [
  "IT",
  "Bank",
  "Auto",
  "Pharma",
  "Metal",
  "Energy",
  "FMCG",
  "Realty",
  "Media",
  "Oil & Gas",
  "Healthcare Index",
  "Consumer Durables",
];
const daily = z.object({
  date: z.iso.date(),
  open: z.number().positive(),
  high: z.number().positive(),
  low: z.number().positive(),
  close: z.number().positive(),
  volume: z.int().nonnegative().optional(),
});
function instrument(symbol: string, bars: Daily[]): Stock {
  const [name, sector] = directory.get(symbol) ?? [symbol, "Other"];
  const price = bars.at(-1)!.close;
  return {
    symbol,
    name,
    sector,
    price,
    change: 100 * (price / bars.at(-2)!.close - 1),
    bars,
    bse: "",
    lot: 1,
    source: "NSE",
  };
}
export function toStock(c: Candidate): Stock {
  if (!c.lastBar || !c.bars.length || c.lastBar.close !== c.price)
    throw Error("Incomplete stock history");
  return {
    ...instrument(c.listing.symbol, [...c.bars, c.lastBar]),
    events: c.events,
  };
}
async function benchmark(indexName: string, invoke: typeof call) {
  const raw = z
    .object({ index: z.string(), data: z.array(daily).min(38) })
    .parse(
      await invoke("get_index_history", {
        indexName,
        months: 12,
        endDate: "today",
      }),
    );
  if (raw.index.toLowerCase() !== indexName.toLowerCase()) throw Error();
  const bars = raw.data
    .map(({ date, volume, ...d }) => ({
      time: date,
      volume: volume ?? 0,
      ...d,
    }))
    .sort((a, b) => a.time.localeCompare(b.time));
  if (
    bars.some(
      (b, i) =>
        b.high < Math.max(b.open, b.close) ||
        b.low > Math.min(b.open, b.close) ||
        (i && b.time === bars[i - 1].time),
    )
  )
    throw Error();
  return instrument(indexName.toUpperCase(), bars);
}
export async function assemble(
  symbols: string[],
  fetchOne = load,
  invoke = call,
): Promise<MarketSnapshot> {
  const queue = [...new Set(symbols)];
  const equities = new Map<string, Stock>();
  async function worker() {
    while (queue.length) {
      const symbol = queue.shift()!;
      try {
        equities.set(symbol, toStock(await fetchOne(symbol, 103)));
      } catch {
        /* Omit failed listings. */
      }
    }
  }
  const [benchmarks] = await Promise.all([
    Promise.all(
      indices.map((name) => benchmark(name, invoke).catch(() => undefined)),
    ),
    worker(),
    worker(),
    worker(),
  ]);
  const date = benchmarks[0]?.bars.at(-1)?.time;
  if (
    !date ||
    date > dayIST(Date.now()) ||
    Date.now() - Date.parse(date) > 7 * 86400000
  )
    throw Error("No current Nifty 50 date");
  const current = (item: Stock | undefined): item is Stock =>
    !!item && item.bars.at(-1)?.time === date;
  const stocks = symbols.map((s) => equities.get(s)).filter(current);
  if (!stocks.length) throw Error("No stocks on index date");
  const result: MarketSnapshot = {
    mode: "NSE EOD",
    date,
    stocks,
    indices: benchmarks.filter(current),
    missing: [
      ...symbols.filter((s) => !current(equities.get(s))),
      ...indices.filter((_, i) => !current(benchmarks[i])),
    ],
  };
  const [breadth, sectors] = await Promise.all([
    invoke("get_market_breadth", { date })
      .then((x) =>
        z
          .object({
            date: z.literal(date),
            advances: z.int().nonnegative(),
            declines: z.int().nonnegative(),
            unchanged: z.int().nonnegative(),
          })
          .parse(x),
      )
      .catch(() => undefined),
    invoke("get_index_snapshot", { date, filter: "" })
      .then((x) =>
        z
          .object({
            date: z.literal(date),
            indices: z.array(
              z.object({
                indexName: z.string(),
                pctChange: z.number().optional(),
                date: z.string(),
              }),
            ),
          })
          .parse(x),
      )
      .catch(() => undefined),
  ]);
  result.breadth = breadth;
  result.sectorIndices = sectors?.indices
    .filter(
      (x) =>
        x.date === date &&
        x.pctChange !== undefined &&
        sectorNames.some(
          (n) => "nifty " + n.toLowerCase() === x.indexName.toLowerCase(),
        ),
    )
    .map((x) => ({ name: x.indexName.slice(6), value: x.pctChange! }))
    .sort((a, b) => b.value - a.value);
  return result;
}
let active: { expires: number; response: Promise<MarketSnapshot> } | undefined;
export function marketSnapshot() {
  if (active && active.expires > Date.now()) return active.response;
  const response = assemble(universe).catch((e) => {
    active = undefined;
    throw e;
  });
  active = { response, expires: Date.now() + 1800000 };
  return response;
}
