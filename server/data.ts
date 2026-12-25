const universe: [string, string, string, string, number, number][] = [
  ["RELIANCE", "Reliance Industries", "500325", "Energy", 1468.35, 1.82],
  ["TCS", "Tata Consultancy Services", "532540", "Technology", 3521.2, -0.74],
  ["HDFCBANK", "HDFC Bank", "500180", "Banking", 956.6, 1.24],
  ["INFY", "Infosys", "500209", "Technology", 1583.45, 2.16],
  ["ITC", "ITC Limited", "500875", "Consumer", 431.8, -0.53],
  ["SBIN", "State Bank of India", "500112", "Banking", 817.15, 3.42],
  ["BHARTIARTL", "Bharti Airtel", "532454", "Telecom", 1824.65, 2.87],
  ["SUNPHARMA", "Sun Pharma", "524715", "Healthcare", 1685.4, -2.37],
  ["NTPC", "NTPC Limited", "532555", "Energy", 344.9, 1.59],
  ["WIPRO", "Wipro", "507685", "Technology", 267.5, -1.55],
  ["TATASTEEL", "Tata Steel", "500470", "Metals", 156.45, 2.48],
  ["ONGC", "Oil and Natural Gas", "500312", "Energy", 248.6, -1.76],
  ["AXISBANK", "Axis Bank", "532215", "Banking", 1146.6, 0.78],
  ["MARUTI", "Maruti Suzuki", "532500", "Auto", 12469, 1.9],
  ["CIPLA", "Cipla", "500087", "Healthcare", 1460, -0.81],
  ["IRFC", "Indian Railway Finance", "543257", "Finance", 134.6, 1.67],
  ["INDHOTEL", "Indian Hotels", "500850", "Travel", 738, 3.14],
  ["NHPC", "NHPC", "533098", "Energy", 83.65, -0.34],
];
const indexList: typeof universe = [
  ["NIFTY 50", "", "", "", 24837.85, 0.86],
  ["SENSEX", "", "", "", 81532.74, 0.76],
  ["BANK NIFTY", "", "", "", 53264.1, -0.32],
  ["INDIA VIX", "", "", "", 13.48, -2.18],
];
export const date = "2026-12-18";
let d = new Date(date),
  dates: string[] = [];
while (dates.length < 800) {
  if (d.getUTCDay() % 6) dates.unshift(d.toISOString().slice(0, 10));
  d.setUTCDate(d.getUTCDate() - 1);
}
function make(
  [symbol, name, bse, sector, price, change]: (typeof universe)[number],
  i: number,
) {
  let seed = 132 + i * 79,
    rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let next = price;
  const bars = dates
    .slice()
    .reverse()
    .map((time, j) => {
      const close = next;
      next =
        close /
        (1 + (j ? (rand() - 0.48) * (name ? 0.052 : 0.026) : change / 100));
      const open = next * (0.996 + 0.008 * rand());
      return {
        time,
        open,
        close,
        high: Math.max(open, close) * (1 + 0.009 * rand()),
        low: Math.min(open, close) * (1 - 0.009 * rand()),
        volume: Math.round(rand() * 12000000 + 100000),
      };
    })
    .reverse();
  return {
    symbol,
    name,
    bse,
    sector,
    price,
    change,
    bars,
    pe: Math.round(9 + rand() * 40),
    roe: Math.round(rand() * 25 + 5),
    growth: Math.round(rand() * 30 - 5),
    debt: +rand().toFixed(2),
    yieldPct: +(rand() * 4).toFixed(1),
    cap: i < 15 ? "Large" : "Mid",
    lot: 1,
  };
}
export type EventRecord = {
  exDate: string;
  actionType: string;
  purpose?: string;
};
type Example = ReturnType<typeof make>;
export type Stock = Omit<
  Example,
  "roe" | "pe" | "yieldPct" | "growth" | "debt" | "cap"
> & {
  roe?: number;
  pe?: number;
  yieldPct?: number;
  growth?: number;
  debt?: number;
  cap?: string;
  events?: EventRecord[];
  source?: "NSE";
};
export type MarketSnapshot = {
  stocks: Stock[];
  indices: Stock[];
  date: string;
  mode: string;
  breadth?: { advances: number; declines: number; unchanged: number };
  sectorIndices?: { name: string; value: number }[];
  missing?: string[];
};

export interface Provider {
  snapshot(): { stocks: Stock[]; indices: Stock[]; date: string; mode: string };
}
export class Synthetic implements Provider {
  private data = {
    stocks: universe.map(make),
    indices: indexList.map((x, i) => make(x, i + 24)),
    date,
    mode: "Synthetic EOD",
  };
  snapshot() {
    return this.data;
  }
}
export const market = new Synthetic().snapshot();
