import type { Instrument, Listing } from "./upstox";

// Independent search seeds only. Names, prices and listing keys come from the provider.
const symbols = new Set(
  "RELIANCE TCS INFY SBIN HDFCBANK ITC AXISBANK ICICIBANK KOTAKBANK LT MARUTI TATAPOWER POWERGRID NTPC ONGC COALINDIA TATASTEEL HINDALCO JSWSTEEL WIPRO HCLTECH TECHM BHARTIARTL SUNPHARMA CIPLA DRREDDY BEL GAIL BPCL IOC NHPC IRFC PNB BANKBARODA CANBK SAIL ASHOKLEY M&M BAJAJ-AUTO HINDUNILVR ASIANPAINT TITAN ULTRACEMCO".split(
    " ",
  ),
);
export function universe(
  list: Instrument[],
  saved: string[] | null,
  venue: string,
) {
  const selected = saved ? new Set(saved) : null;
  return list
    .filter((i) =>
      selected
        ? selected.has(i.isin)
        : i.listings.some((l) => l.exchange === "NSE" && symbols.has(l.symbol)),
    )
    .map((i) => ({
      ...i,
      listings: i.listings.filter(
        (l) =>
          (venue === "Both" || l.exchange === venue) &&
          l.lot > 0 &&
          !l.restricted,
      ),
    }))
    .filter((i) => i.listings.length);
}
export type Daily = {
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
};
export type Candidate = {
  lastBar?: Daily;
  events?: import("./data").EventRecord[];
  name: string;
  isin: string;
  listing: Listing;
  aliases: string[];
  price: number;
  time: number;
  bars: Daily[];
};
export type Scan = {
  requested: number;
  available: number;
  selected: number;
  failed: number;
  rows: Candidate[];
};
export const dayIST = (ms: number) =>
  new Date(ms + 19800000).toISOString().slice(0, 10);
export function fresh(time: number, now: number) {
  const date = new Date(now + 19800000),
    minutes = date.getUTCHours() * 60 + date.getUTCMinutes();
  const session =
    date.getUTCDay() % 6 !== 0 && minutes >= 555 && minutes <= 930;
  if (!Number.isFinite(time) || time > now + 60000) return false;
  if (session) return now - time <= 900000;
  // Outside the regular session require a near-close observation on the latest weekday.
  // A weekday exchange holiday can suppress matches until the next session.
  if (minutes < 555) date.setUTCDate(date.getUTCDate() - 1);
  while (date.getUTCDay() % 6 === 0) date.setUTCDate(date.getUTCDate() - 1);
  date.setUTCHours(15, 15, 0, 0);
  return time >= date.getTime() - 19800000;
}
