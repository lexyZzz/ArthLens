import { evaluate } from "./research";
import type { Stock } from "../server/data";
import { fees, mean, sd } from "../server/sim";
export const defaults = {
  budget: 25000,
  days: 21,
  risk: 1,
  goal: "Consistent growth",
  max: 30,
  count: 5,
  loss: 10,
  min: 0,
  sector: "All",
  exclude: "",
  existing: "",
  cap: "All",
  venue: "Both",
  method: "Equal weight",
};
export type Profile = typeof defaults;
const clamp = (x: number) => Math.max(0, Math.min(x, 100));
export function analyze(s: Stock, p: Profile) {
  const c = s.bars.map((b) => b.close),
    last = s.price;
  const returns = c
    .slice(1)
    .map((x, i) => x / c[i] - 1)
    .slice(-252);
  const vol = sd(returns) * Math.sqrt(252) * 100;
  const avg = (n: number) => mean(c.slice(-n));
  const momentum = last / c.at(-21)! - 1;
  const delta = c.slice(-14).map((x, i) => x - c.at(i - 15)!),
    rsi =
      (100 * mean(delta.map((x) => Math.max(x, 0)))) /
      (mean(delta.map(Math.abs)) || 1);
  const volume = mean(s.bars.slice(-21, -1).map((b) => b.volume)),
    ratio = s.bars.at(-1)!.volume / volume;
  if (s.source === "NSE") {
    const time = Date.parse(s.bars.at(-1)!.time + "T15:30:00+05:30");
    const check = evaluate(
      {
        name: s.name,
        isin: "NSE:" + s.symbol,
        aliases: [s.symbol],
        listing: {
          key: s.symbol,
          code: s.symbol,
          exchange: "NSE",
          lot: s.lot,
          restricted: false,
          symbol: s.symbol,
        },
        price: s.price,
        time,
        bars: s.bars.slice(0, -1),
      },
      { ...p, venue: "NSE" },
      time,
    );
    const stress = check?.levels.downside ?? 0;
    const qty = Math.floor(
      Math.min(
        (p.budget * p.max) / 100 / (last * (1 + fees)),
        (p.budget * p.loss) / 100 / (last * (stress + 2 * fees)),
      ),
    );
    const eligible = !!check?.qualifies && qty > 0;
    return {
      ...s,
      score: check?.score ?? 0,
      returns,
      penalty: 0,
      parts: [],
      eligible,
      vol,
      stress,
      rsi,
      volume,
      ratio,
      momentum,
      qty,
      sma: avg(20),
      signal: eligible ? "Meets screen" : "Outside screen",
      points: check?.points,
    };
  }
  if (
    s.roe === undefined ||
    s.debt === undefined ||
    s.pe === undefined ||
    s.growth === undefined ||
    s.yieldPct === undefined
  )
    throw Error("Missing demo fields");
  const strength = clamp(
      s.roe * 3 + (s.sector === "Banking" ? 15 : 30 - s.debt * 30),
    ),
    growth = clamp(40 + s.growth * 2),
    valuation = clamp(115 - s.pe * 2);
  const metrics: Record<string, number> = {
    Trend: clamp(50 + 700 * (avg(10) / avg(40) - 1)),
    Momentum: clamp(45 + 350 * momentum + 10 * (ratio - 1)),
    Quality: strength,
    Growth: growth,
    Value: valuation,
    Fundamentals: mean([strength, growth, valuation]),
    Stability: clamp(120 - vol * 3),
  };
  const weights: Record<string, number> =
    p.days <= 5
      ? { Trend: 40, Momentum: 25, Stability: 15, Fundamentals: 5 }
      : p.days <= 21
        ? { Trend: 35, Momentum: 20, Fundamentals: 15, Stability: 15 }
        : p.days <= 252
          ? { Fundamentals: 35, Trend: 25, Stability: 15 }
          : p.days <= 1260
            ? { Quality: 45, Growth: 20, Value: 15, Stability: 15, Trend: 5 }
            : { Quality: 30, Growth: 25, Value: 15, Stability: 10 };
  const objective: Record<string, number> = {
    "Dividend income": s.yieldPct * 25,
    "Capital preservation": metrics.Stability,
    "Short-term opportunities": metrics.Momentum,
    "Swing trading": metrics.Trend,
    "Undervalued stocks": valuation,
  };
  const parts = Object.keys(weights).map((key) => ({
    key,
    value: metrics[key],
    weight:
      (weights[key] / Object.values(weights).reduce((a, b) => a + b)) * 85,
  }));
  parts.push({
    key: "Objective",
    value: objective[p.goal] ?? growth,
    weight: 15,
  });
  const penalty = Math.max(0, vol - [18, 23, 28, 35][p.risk]) * 2;
  const score = Math.round(
    clamp(parts.reduce((a, b) => a + (b.weight * b.value) / 100, 0) - penalty),
  );
  const stress = (2 * vol * Math.sqrt(Math.min(p.days, 252) / 252)) / 100;
  const limit = Math.min(p.max / 100, p.loss / 100 / (stress + 2 * fees));
  const qty = Math.floor((p.budget * limit) / (last * (1 + fees)));
  const eligible =
    qty > 0 &&
    volume >= p.min &&
    (p.cap === "All" || p.cap === s.cap) &&
    (p.sector === "All" || s.sector === p.sector) &&
    !p.exclude
      .toLowerCase()
      .split(",")
      .map((x) => x.trim())
      .includes(s.sector.toLowerCase()) &&
    !p.existing.toUpperCase().split(/[, ]+/).includes(s.symbol);
  return {
    ...s,
    points: undefined,
    score,
    returns,
    penalty,
    parts,
    eligible,
    vol,
    stress,
    rsi,
    volume,
    ratio,
    momentum,
    qty,
    sma: avg(20),
    signal:
      score >= 80
        ? "Strong Bullish"
        : score >= 60
          ? "Bullish"
          : score >= 45
            ? "Neutral"
            : score >= 30
              ? "Bearish"
              : "Strong Bearish",
  };
}
export function allocate(rows: ReturnType<typeof analyze>[], p: Profile) {
  const sectors = new Set<string>();
  const chosen = rows
    .filter((s) => {
      if (!s.eligible || s.score < 45 || sectors.has(s.sector)) return false;
      sectors.add(s.sector);
      return true;
    })
    .slice(0, p.count);
  const weights = chosen.map((s) =>
    p.method === "Equal weight"
      ? 1
      : p.method === "Inverse volatility"
        ? 1 / s.vol
        : s.score / s.vol,
  );
  let remaining = p.budget,
    risk = (p.budget * p.loss) / 100;
  return chosen
    .map((s, i) => {
      const amount = Math.min(
        remaining,
        (p.budget * weights[i]) / weights.reduce((a, b) => a + b),
        risk / (s.stress + 2 * fees),
      );
      const units = Math.min(
        s.qty,
        Math.floor(amount / (s.price * (1 + fees))),
      );
      const value = units * s.price;
      remaining -= value * (1 + fees);
      risk -= value * (s.stress + 2 * fees);
      return { ...s, units, value };
    })
    .filter((s) => s.units > 0);
}

export function portfolioVolatility(
  plan: ReturnType<typeof allocate>,
  budget: number,
) {
  if (!plan.length || !budget) return 0;
  const byDate = plan.map(
    (s) =>
      new Map(
        s.bars
          .slice(1)
          .map((b, i) => [
            s.bars[i].time + "/" + b.time,
            ((b.close / s.bars[i].close - 1) * s.value) / budget,
          ]),
      ),
  );
  const aligned = [...byDate[0].keys()]
    .filter((d) => byDate.every((m) => m.has(d)))
    .slice(-252);
  return aligned.length < 20
    ? null
    : sd(aligned.map((d) => byDate.reduce((n, m) => n + m.get(d)!, 0))) *
        Math.sqrt(252) *
        100;
}
