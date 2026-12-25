import type { Profile } from "./engine";
import { fees, mean, sd } from "../server/sim";
import { fresh, dayIST, type Candidate, type Daily } from "../server/discovery";

const clamp = (n: number) => Math.max(0, Math.min(100, n));
function quantile(values: number[], fraction: number) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor((sorted.length - 1) * fraction)];
}
// Rebase excursions on the observed quote. Highs and lows are independent,
// so the illustrated entry and exit are not assumed to fill in order.
export function scenarios(bars: Daily[], price: number, days: number) {
  const horizon = Math.min(252, days);
  if (
    horizon < 1 ||
    !Number.isInteger(horizon) ||
    bars.length < Math.max(65, horizon + 60)
  )
    return null;
  const dips: number[] = [],
    up: number[] = [],
    down: number[] = [];
  for (let i = 0; i < bars.length - horizon; i++) {
    const anchor = bars[i].close;
    const next = bars.slice(i + 1, i + 1 + horizon);
    dips.push(Math.max(0, 1 - next[0].low / anchor));
    up.push(Math.max(0, Math.max(...next.map((b) => b.high)) / anchor - 1));
    down.push(Math.max(0, 1 - Math.min(...next.map((b) => b.low)) / anchor));
  }
  return {
    horizon,
    windows: down.length,
    entryLow: price * (1 - quantile(dips, 0.5)),
    entryHigh: price,
    exitLow: price * (1 + quantile(up, 0.4)),
    exitHigh: price * (1 + quantile(up, 0.65)),
    downside: quantile(down, 0.9),
    worst: Math.max(...down),
  };
}

export const riskLimits = [0.22, 0.32, 0.45, 0.6];
export function evaluate(s: Candidate, p: Profile, now: number) {
  const { price, bars, listing } = s;
  if (
    !fresh(s.time, now) ||
    !bars.length ||
    dayIST(s.time) < bars.at(-1)!.time ||
    s.time - Date.parse(bars.at(-1)!.time) > 7 * 86400000
  )
    return null;
  if (
    bars.some(
      (b, i) =>
        i > 0 &&
        (Math.abs(b.close / bars[i - 1].close - 1) > 0.25 ||
          Date.parse(b.time) - Date.parse(bars[i - 1].time) > 7 * 86400000),
    )
  )
    return null;
  const levels = scenarios(bars, price, p.days);
  if (
    !levels ||
    levels.exitLow <= (price * (1 + fees)) / (1 - fees) ||
    levels.entryLow >= price ||
    levels.exitHigh <= levels.exitLow ||
    !levels.downside
  )
    return null;
  const recent = bars.slice(-253);
  const returns = recent.slice(1).map((b, i) => b.close / recent[i].close - 1);
  const vol = sd(returns) * Math.sqrt(252);
  const volume = mean(recent.slice(-20).map((x) => x.volume));
  const ceiling = riskLimits[p.risk];
  const held = p.existing.toUpperCase().split(/[,\s]+/);
  if (
    !listing.lot ||
    listing.restricted ||
    vol <= 0 ||
    vol > ceiling ||
    volume < Math.max(10000, p.min) ||
    recent.slice(-20).some((x) => x.volume <= 0) ||
    (p.venue !== "Both" && p.venue !== listing.exchange) ||
    [...s.aliases, s.isin].some((x) => held.includes(x)) ||
    Math.abs(price / recent.at(-1)!.close - 1) > 0.25
  )
    return null;
  const span = Math.max(
    5,
    Math.min(
      126,
      Math.round(Math.sqrt(levels.horizon * 10)),
      recent.length - 1,
    ),
  );
  const momentum = price / recent.at(-span - 1)!.close - 1;
  const average = mean(
    recent.slice(-Math.min(200, span * 2)).map((b) => b.close),
  );
  const trend = price / average - 1;
  const scale = vol * Math.sqrt(span / 252);
  // Higher risk tolerance reduces the stability weight without rewarding volatility.
  const stabilityWeight = [55, 40, 30, 20][p.risk];
  const momentumWeight = Math.round(
    (100 - stabilityWeight) *
      (p.days <= 10 ? 0.65 : p.days <= 63 ? 0.45 : 0.25),
  );
  const trendWeight = 100 - stabilityWeight - momentumWeight;
  const points = {
    trend: (trendWeight * clamp(50 + (40 * trend) / scale)) / 100,
    momentum: (momentumWeight * clamp(50 + (25 * momentum) / scale)) / 100,
    stability: (stabilityWeight * clamp(100 - (65 * vol) / ceiling)) / 100,
  };
  const score = Math.round(points.trend + points.momentum + points.stability);
  const qualifies = score >= 55 && trend > 0 && momentum > 0;
  const stress = price * (levels.downside + fees * (2 - levels.downside));
  return {
    ...s,
    qualifies,
    levels,
    vol,
    volume,
    score,
    points,
    span,
    momentum,
    trend,
    stress,
    average,
    ceiling,
  };
}

export function shortlist(rows: Candidate[], p: Profile, now = Date.now()) {
  const candidates = rows
    .map((s) => evaluate(s, p, now))
    .filter((x) => x !== null)
    .filter((x) => x.qualifies)
    .sort(
      (a, b) =>
        b.score - a.score || a.vol - b.vol || a.isin.localeCompare(b.isin),
    );
  let cash = p.budget,
    loss = (p.budget * p.loss) / 100;
  const picks = [];
  const seen = new Set<string>();
  for (const s of candidates) {
    if (picks.length >= p.count) break;
    if (seen.has(s.isin)) continue;
    const cap = Math.min(cash, (p.budget * p.max) / 100);
    const units =
      Math.floor(
        Math.min(cap / (s.price * (1 + fees)), loss / s.stress) / s.listing.lot,
      ) * s.listing.lot;
    if (!units) continue;
    const amount = units * s.price;
    const cost = amount * fees;
    const atRisk = units * s.stress;
    cash -= amount + cost;
    loss -= atRisk;
    seen.add(s.isin);
    picks.push({ ...s, units, amount, cost, atRisk });
  }
  return { picks, cash };
}
