import type { Stock } from "./data";
export const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
export const sd = (a: number[]) => {
  const m = mean(a);
  return Math.sqrt(mean(a.map((v) => (v - m) ** 2)));
};
export const fees = 0.0015;
export function simulate(s: Stock, index: Stock, budget: number, days: number) {
  let cash = budget,
    q = 0,
    cost = 0,
    peak = budget,
    drawdown = 0,
    entry = 0,
    start = 0;
  const trades: { gain: number; days: number }[] = [],
    prices = s.bars.map((b) => b.close);
  const offset = prices.length - days;
  const equity = s.bars.slice(offset).map((b, i) => {
    const t = i + offset,
      buy = mean(prices.slice(t - 10, t)) > mean(prices.slice(t - 40, t));
    if (buy && !q && i < days - 1) {
      q = Math.floor(cash / (b.open * 1.002));
      entry = q * b.open * 1.002;
      start = i;
      cash -= entry;
      cost += q * b.open * 0.002;
    }
    if (q && (!buy || i === days - 1)) {
      cash += q * b.open * 0.998;
      cost += q * b.open * 0.002;
      trades.push({ gain: q * b.open * 0.998 - entry, days: i - start });
      q = 0;
    }
    const value = cash + q * b.close;
    peak = Math.max(value, peak);
    drawdown = Math.min(drawdown, value / peak - 1);
    return {
      time: b.time,
      value,
      index: (budget * index.bars[t].close) / index.bars[offset].open,
      hold: (budget * b.close) / s.bars[offset].open,
    };
  });
  const returns = equity.map(
    (e, i) => e.value / (equity[i - 1]?.value ?? budget) - 1,
  );
  const wins = trades.filter((x) => x.gain > 0),
    loss = trades.reduce((a, t) => a - Math.min(t.gain, 0), 0);
  return {
    equity,
    cash,
    drawdown,
    cost,
    trades: trades.length,
    wins: wins.length,
    holding: trades.length ? mean(trades.map((t) => t.days)) : 0,
    profitFactor: loss ? wins.reduce((a, t) => a + t.gain, 0) / loss : null,
    sharpe: sd(returns) ? (mean(returns) / sd(returns)) * Math.sqrt(252) : null,
  };
}
