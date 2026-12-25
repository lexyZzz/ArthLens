import { mkdir, readFile, writeFile } from "node:fs/promises";
import { unzipSync } from "fflate";
import { parse } from "csv-parse/sync";
import type { Candidate, Daily } from "./discovery";

type Quote = Daily & {
  symbol: string;
  lot: number;
  name: string;
  previous: number;
};
type Session = Map<string, Quote>;
const cache = new Map<string, Promise<Session | null>>();
export function parseSession(csv: string, time: string) {
  const rows: Record<string, string>[] = parse(csv, {
    columns: true,
    trim: true,
    bom: true,
    skip_empty_lines: true,
  });
  const session: Session = new Map();
  for (const r of rows) {
    if (r.TradDt !== time || r.Sgmt !== "CM" || r.Src !== "NSE")
      throw Error("Unexpected NSE session");
    if (
      r.SctySrs !== "EQ" ||
      r.FinInstrmTp !== "STK" ||
      !/^INE[A-Z0-9]{9}$/.test(r.ISIN)
    )
      continue;
    const symbol = r.TckrSymb,
      open = +r.OpnPric,
      high = +r.HghPric,
      low = +r.LwPric,
      close = +r.ClsPric,
      volume = +r.TtlTradgVol,
      lot = +r.NewBrdLotQty,
      previous = +r.PrvsClsgPric;
    if (
      !symbol ||
      ![open, high, low, close, volume, lot, previous].every(
        (x) => Number.isFinite(x) && x > 0,
      ) ||
      !Number.isSafeInteger(volume) ||
      !Number.isSafeInteger(lot) ||
      low > Math.min(open, close) ||
      high < Math.max(open, close)
    )
      continue;
    if (session.has(r.ISIN)) throw Error("Duplicate equity");
    session.set(r.ISIN, {
      symbol,
      name: r.FinInstrmNm,
      lot,
      time,
      open,
      high,
      low,
      close,
      volume,
      previous,
    });
  }
  return session;
}

async function download(time: string) {
  const path = ".nse-cache/" + time + ".zip";
  const decode = (bytes: Uint8Array) => {
    const [file] = Object.values(
      unzipSync(bytes, {
        filter: (f) => f.name.endsWith(".csv") && f.originalSize < 5000000,
      }),
    );
    if (!file) throw Error("Missing NSE report");
    const result = parseSession(new TextDecoder().decode(file), time);
    if (result.size < 500) throw Error("Incomplete NSE report");
    return result;
  };
  try {
    return decode(await readFile(path));
  } catch {
    /* Missing or damaged local file. */
  }
  const url =
    "https://nsearchives.nseindia.com/content/cm/BhavCopy_NSE_CM_0_0_0_" +
    time.replaceAll("-", "") +
    "_F_0000.csv.zip";
  const res = await fetch(url, {
    signal: AbortSignal.timeout(15000),
    redirect: "error",
  });
  if (res.status === 404) return null;
  if (!res.ok) throw Error("NSE archive " + res.status);
  const bytes = new Uint8Array(await res.arrayBuffer());
  const result = decode(bytes);
  await mkdir(".nse-cache", { recursive: true });
  await writeFile(path, bytes);
  return result;
}
function day(time: string) {
  if (!cache.has(time)) {
    if (cache.size >= 550) cache.delete(cache.keys().next().value!);
    cache.set(
      time,
      download(time).catch((e) => {
        cache.delete(time);
        throw e;
      }),
    );
  }
  return cache.get(time)!;
}

export async function sessions(date: string, count: number) {
  const result: Session[] = [];
  for (let i = 0; i < count * 2 && result.length < count; i++) {
    const time = new Date(Date.parse(date) - i * 86400000)
      .toISOString()
      .slice(0, 10);
    const report = await day(time);
    if (!report && !i) {
      cache.delete(time);
      throw Error("Latest report pending");
    }
    if (report) result.push(report);
  }
  if (result.length !== count) throw Error("Insufficient reports");
  return result;
}

export function historyFor(days: Session[], isin: string): Candidate | null {
  const last = days[0].get(isin)!;
  const { symbol, lot, close: price, time: date } = last;
  const bars: Daily[] = [];
  let newer = last;
  for (let i = 1; i < days.length; i++) {
    const r = days[i].get(isin);
    if (!r || r.symbol !== symbol || Math.abs(r.close - newer.previous) > 0.01)
      return null;
    bars.push(r);
    newer = r;
  }
  return {
    name: symbol + " · " + last.name,
    isin,
    aliases: [symbol],
    listing: {
      symbol,
      lot,
      code: symbol,
      exchange: "NSE",
      key: "NSE:" + symbol,
      restricted: false,
    },
    bars: bars.reverse(),
    price,
    time: Date.parse(date + "T15:30:00+05:30"),
    lastBar: last,
  };
}
