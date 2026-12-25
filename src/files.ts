import { parse } from "csv-parse/browser/esm/sync";
import { Unzip, UnzipInflate, strFromU8 } from "fflate";
import {
  dayIST,
  type Candidate,
  type Daily,
  type Scan,
} from "../server/discovery";

export type Identity = { exchange: string; symbol: string; isin: string };
type Series = {
  latest: string;
  name: string;
  lot: number;
  bars: Map<string, Daily>;
} & Identity;
export type Book = Map<string, Series>;
export const required = (days: number) =>
  1 + Math.max(65, Math.min(days, 252) + 60);
const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, "");
const months = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
function date(v: string) {
  let t = v.split(" ")[0];
  const m = t.match(/^(\d{1,2})[-\/]([a-zA-Z]{3}|\d{1,2})[-\/](\d{4})$/);
  if (m) {
    const month = Number(m[2]) || months.indexOf(m[2].toLowerCase()) + 1;
    t =
      m[3] + "-" + String(month).padStart(2, "0") + "-" + m[1].padStart(2, "0");
  }
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(t) ||
    !Number.isFinite(Date.parse(t)) ||
    new Date(t).toISOString().slice(0, 10) !== t
  )
    return "";
  return t;
}
export function addCSV(book: Book, csv: string, identity?: Identity) {
  const rows = parse(csv, {
    trim: true,
    bom: true,
    skip_empty_lines: true,
    relax_column_count: true,
    max_record_size: 16000,
  }) as string[][];
  const header = rows.shift()?.map(norm);
  if (!header) throw Error("Empty CSV.");
  function column(...keys: string[]) {
    return header!.findIndex((h) => keys.includes(h));
  }
  const columns = {
    time: column("traddt", "date", "timestamp", "date1", "businessdate"),
    open: column("opnpric", "open", "openprice"),
    high: column("hghpric", "high", "highprice"),
    low: column("lwpric", "low", "lowprice"),
    close: column("clspric", "close", "closeprice"),
    volume: column(
      "ttltradgvol",
      "volume",
      "totaltradedquantity",
      "tottrdqty",
      "ttltrdqty",
      "noofshares",
      "shares",
    ),
  };
  if (Object.values(columns).some((i) => i < 0))
    throw Error("Expected date, open, high, low, close and volume columns.");
  const isinCol = column("isin", "isincode"),
    symbolCol = column(
      "tckrsymb",
      "symbol",
      "ticker",
      "securityid",
      "scripcode",
    ),
    venueCol = column("exchange", "src", "venue");
  if (!identity && [isinCol, symbolCol, venueCol].includes(-1))
    throw Error(
      "Missing exchange, symbol or ISIN. For one company, enter the identifiers in Single-stock history.",
    );
  const segment = column("sgmt"),
    series = column("sctysrs", "series"),
    lotCol = column("newbrdlotqty", "lot", "lotsize"),
    nameCol = column("fininstrmnm", "name", "company");
  const today = dayIST(Date.now());
  let accepted = 0,
    skipped = 0;
  for (const row of rows) {
    const cell = (i: number) => row[i]?.trim() ?? "";
    const number = (i: number) => Number(cell(i).replaceAll(",", ""));
    const symbol = (cell(symbolCol) || identity?.symbol || "").toUpperCase();
    const isin = (cell(isinCol) || identity?.isin || "").toUpperCase();
    const exchange = (cell(venueCol) || identity?.exchange || "").toUpperCase();
    const time = date(cell(columns.time));
    const open = number(columns.open),
      high = number(columns.high),
      low = number(columns.low),
      close = number(columns.close),
      volume = number(columns.volume),
      lot = cell(lotCol) ? number(lotCol) : 1;
    if (
      !symbol ||
      !/^IN[A-Z0-9]{9}[0-9]$/.test(isin) ||
      !["NSE", "BSE"].includes(exchange) ||
      (cell(segment) && cell(segment) !== "CM") ||
      (cell(series) &&
        !["EQ", "A", "B"].includes(cell(series).toUpperCase())) ||
      !time ||
      time > today ||
      ![open, high, low, close].every((x) => Number.isFinite(x) && x > 0) ||
      low > Math.min(open, close) ||
      high < Math.max(open, close) ||
      !cell(columns.volume) ||
      !Number.isSafeInteger(volume) ||
      volume < 0 ||
      !Number.isSafeInteger(lot) ||
      lot <= 0
    ) {
      skipped++;
      continue;
    }
    if (
      identity &&
      (symbol !== identity.symbol ||
        isin !== identity.isin ||
        exchange !== identity.exchange)
    )
      throw Error(
        "Provided identifiers differ from a file row. Check the file and identifiers.",
      );
    const key = exchange + "|" + isin;
    let item = book.get(key);
    if (!item) {
      item = {
        latest: time,
        name: cell(nameCol) || symbol,
        exchange,
        isin,
        symbol,
        lot,
        bars: new Map(),
      };
      book.set(key, item);
    }
    const bar = { time, open, high, low, close, volume };
    const previous = item.bars.get(time);
    if (previous) {
      if (JSON.stringify(previous) !== JSON.stringify(bar))
        throw Error(
          "Conflicting data for " +
            key +
            " on " +
            time +
            ". Remove overlapping corrections and retry.",
        );
      skipped++;
      continue;
    }
    if (time > item.latest) {
      item.latest = time;
      item.symbol = symbol;
      item.lot = lot;
      item.name = cell(nameCol) || symbol;
    }
    item.bars.set(time, bar);
    accepted++;
  }
  return { accepted, skipped };
}

export function csvContents(
  bytes: Uint8Array,
  zip: boolean,
  consume: (text: string) => void,
) {
  if (!zip) {
    consume(strFromU8(bytes));
    return;
  }
  let total = 0,
    count = 0;
  const reader = new Unzip((file) => {
    if (!file.name.toLowerCase().endsWith(".csv")) return;
    if (++count > 500) throw Error("Too many entries in ZIP.");
    const parts: Uint8Array[] = [];
    let size = 0;
    file.ondata = (error, chunk, final) => {
      if (error) throw error;
      total += chunk.length;
      size += chunk.length;
      if (total > 300e6 || size > 20e6)
        throw Error("ZIP exceeds extraction limit.");
      parts.push(chunk);
      if (final) {
        const data = new Uint8Array(size);
        let start = 0;
        for (const part of parts) {
          data.set(part, start);
          start += part.length;
        }
        consume(strFromU8(data));
      }
    };
    file.start();
  });
  reader.register(UnzipInflate);
  for (let offset = 0; offset < bytes.length; offset += 8192)
    reader.push(
      bytes.subarray(offset, offset + 8192),
      offset + 8192 >= bytes.length,
    );
  if (!count) throw Error("No CSV in ZIP.");
}

export function fileScan(book: Book, venue: string, days: number) {
  let asOf = "";
  const pool = [...book.values()].filter(
    (x) => venue === "Both" || x.exchange === venue,
  );
  const aliases = new Map<string, string[]>();
  for (const item of book.values())
    aliases.set(item.isin, [...(aliases.get(item.isin) ?? []), item.symbol]);
  for (const item of pool)
    for (const day of item.bars.keys()) if (day > asOf) asOf = day;
  const enough = required(days);
  const eligible = pool.filter(
    (x) => x.bars.has(asOf) && x.bars.size >= enough,
  );
  const turnover = (x: Series) =>
    x.bars.get(asOf)!.volume * x.bars.get(asOf)!.close;
  eligible.sort((a, b) => turnover(b) - turnover(a));
  const seen = new Set<string>(),
    rows: Candidate[] = [];
  for (const s of eligible) {
    if (seen.has(s.isin)) continue;
    seen.add(s.isin);
    const { name, isin, symbol, exchange, lot } = s;
    rows.push({
      name,
      isin,
      aliases: aliases.get(isin)!,
      listing: {
        symbol,
        exchange,
        lot,
        code: symbol,
        key: exchange + "|" + isin,
        restricted: false,
      },
      price: s.bars.get(asOf)!.close,
      time: Date.parse(asOf + "T15:30:00+05:30"),
      bars: [...s.bars.values()]
        .filter((b) => b.time !== asOf)
        .sort((a, b) => a.time.localeCompare(b.time))
        .slice(-500),
    });
    if (rows.length === 100) break;
  }
  const count = new Set(pool.map((s) => s.isin)).size;
  const longest = pool.reduce((m, s) => Math.max(m, s.bars.size), 0);
  const scan: Scan = {
    requested: count,
    available: rows.length,
    selected: rows.length,
    failed: 0,
    rows,
  };
  return { asOf, longest, scan };
}
