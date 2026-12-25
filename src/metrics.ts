import type { Stock } from "../server/data";
import { mean, sd } from "../server/sim";
const ema = (prices: number[], period: number) => {
  let current = prices[0];
  return prices.map((x) => (current += (2 * (x - current)) / (period + 1)));
};
export function indicators(stock: Stock, index: Stock) {
  const bars = stock.bars,
    prices = bars.map((b) => b.close),
    recent = bars.slice(-20);
  const slow = ema(prices, 26),
    macd = ema(prices, 12).map((x, i) => x - slow[i]);
  const signal = ema(macd, 9),
    last = stock.price;
  const atr = mean(
    bars
      .slice(-14)
      .map(
        (b, i) =>
          Math.max(b.high, prices.at(i - 15)!) -
          Math.min(b.low, prices.at(i - 15)!),
      ),
  );
  const high = Math.max(...recent.map((b) => b.high)),
    low = Math.min(...recent.map((b) => b.low));
  const mid = mean(prices.slice(-20)),
    width = 2 * sd(prices.slice(-20));
  const period = bars.slice(-Math.min(252, bars.length - 1)),
    r = period.map((b, i) => b.close / prices.at(i - period.length - 1)! - 1);
  const indexPrices = new Map(index.bars.map((x) => [x.time, x.close]));
  const aligned = period.flatMap((b, i) => {
    const a = indexPrices.get(bars.at(i - period.length - 1)!.time),
      end = indexPrices.get(b.time);
    return a && end ? [{ r: r[i], bench: end / a - 1 }] : [];
  });
  const benchmark = aligned.map((x) => x.bench),
    avg = mean(r),
    base = mean(benchmark),
    equityMean = mean(aligned.map((x) => x.r));
  const beta =
    aligned.length >= 20
      ? mean(aligned.map((x) => (x.r - equityMean) * (x.bench - base))) /
        sd(benchmark) ** 2
      : NaN;
  let peak = prices.at(-period.length - 1)!;
  const drawdown = Math.min(
    ...period.map((b) => {
      peak = Math.max(peak, b.close);
      return b.close / peak - 1;
    }),
  );
  const downside = Math.sqrt(mean(r.map((x) => Math.min(0, x) ** 2)));
  const vwap =
    recent.reduce(
      (sum, b) => sum + ((b.high + b.low + b.close) / 3) * b.volume,
      0,
    ) / recent.reduce((sum, b) => sum + b.volume, 0);
  const n = (x: number) => (Number.isFinite(x) ? x.toFixed(2) : "—");
  const pc = (x: number) => n(x * 100) + "%";
  return {
    "EMA 20": n(ema(prices, 20).at(-1)!),
    "MACD / signal": n(macd.at(-1)!) + " / " + n(signal.at(-1)!),
    "ATR 14 · simple": n(atr),
    "Bollinger 20": n(mid - width) + " – " + n(mid + width),
    "20-day VWAP proxy": n(vwap),
    "Stochastic %K 20": n(((last - low) / (high - low)) * 100),
    "20-day low / high": n(low) + " / " + n(high),
    "Period low / high":
      n(Math.min(...period.map((x) => x.low))) +
      " / " +
      n(Math.max(...period.map((x) => x.high))),
    "Beta vs NIFTY": n(beta),
    "Max drawdown": pc(drawdown),
    "Sharpe · zero cash rate": n((avg / sd(r)) * Math.sqrt(252)),
    "Sortino · zero target": n((avg / downside) * Math.sqrt(252)),
    "Daily 95% historical VaR": pc(
      -[...r].sort((a, b) => a - b)[Math.floor(r.length * 0.05)],
    ),
    "Worst opening gap": pc(
      Math.min(
        ...period.map((b, i) => b.open / prices.at(i - period.length - 1)! - 1),
      ),
    ),
  };
}
