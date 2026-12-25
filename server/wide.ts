import type { RequestHandler } from "express";
import { z } from "zod";
import { defaults, type Profile } from "../src/engine";
import { shortlist } from "../src/research";
import { fees } from "./sim";
import { sessions, historyFor } from "./archive";
import { marketSnapshot } from "./market";
import { verifiedActions } from "./nse";
import type { Candidate, Scan } from "./discovery";

export type WideScan = Scan & {
  date: string;
  affordable: number;
  sessions: number;
  excluded: number;
  unchecked: number;
};
const input = z.object({
  budget: z.number().positive(),
  days: z.int().min(1).max(252),
  risk: z.int().min(0).max(3),
  max: z.number().min(0).max(100),
  loss: z.number().min(0).max(100),
  count: z.int().min(1).max(18),
  min: z.number().nonnegative(),
  existing: z.string().max(4096),
});
const checks = new Map<string, Promise<boolean>>();
function verify(row: Candidate) {
  const symbol = row.listing.symbol,
    start = row.bars[0].time,
    end = row.lastBar!.time;
  const key = [symbol, start, end].join("/");
  if (!checks.has(key)) {
    if (checks.size >= 500) checks.delete(checks.keys().next().value!);
    checks.set(
      key,
      verifiedActions(symbol, start, end)
        .then((ca) =>
          ca.actions.every(
            (a) =>
              a.actionType === "DIVIDEND" && (a.adjustmentFactor ?? 1) === 1,
          ),
        )
        .catch((e) => {
          checks.delete(key);
          throw e;
        }),
    );
  }
  return checks.get(key)!;
}
export async function screen(
  days: Awaited<ReturnType<typeof sessions>>,
  date: string,
  p: Profile,
  check = verify,
): Promise<WideScan> {
  const latest = days[0],
    rows: Candidate[] = [];
  let affordable = 0,
    excluded = 0,
    unchecked = 0;
  for (const [isin, q] of latest) {
    if (q.close * q.lot * (1 + fees) > (p.budget * p.max) / 100) continue;
    affordable++;
    const row = historyFor(days, isin);
    if (row) rows.push(row);
  }
  const available = rows.length;
  const rejected = new Set<string>(),
    verified = new Set<string>();
  const now = Date.parse(date + "T15:30:00+05:30");
  // Refill positions after exclusions, preserving the same ranking and sizing rules as the browser.
  for (let round = 0; round < 4; round++) {
    const { picks } = shortlist(
      rows.filter((s) => !rejected.has(s.isin)),
      p,
      now,
    );
    const pending = picks.filter((s) => !verified.has(s.isin));
    if (!pending.length) break;
    for (const s of pending) {
      try {
        if (await check(s)) {
          verified.add(s.isin);
          continue;
        }
        excluded++;
      } catch {
        unchecked++;
      }
      rejected.add(s.isin);
    }
    if (unchecked || pending.every((s) => verified.has(s.isin))) break;
  }
  const selected = rows.filter((s) => verified.has(s.isin));
  return {
    date,
    requested: latest.size,
    affordable,
    available,
    sessions: days.length,
    selected: selected.length,
    failed: affordable - available,
    excluded,
    unchecked,
    rows: selected,
  };
}
export const discover: RequestHandler = async (req, res) => {
  res.set("Cache-Control", "private, no-store");
  if (
    !["localhost", "127.0.0.1", "[::1]"].includes(req.hostname) ||
    req.get("sec-fetch-site") === "cross-site"
  )
    return res.sendStatus(403);
  const profile = input.safeParse(req.body);
  if (!profile.success)
    return res
      .status(400)
      .json({
        error:
          "Check your budget, position limits and duration (1–252 sessions).",
      });
  try {
    const { date } = await marketSnapshot();
    const { days } = profile.data;
    const reports = await sessions(
      date,
      days <= 42 ? 103 : days <= 100 ? 161 : days <= 150 ? 211 : 313,
    );
    if (res.destroyed) return;
    const result = await screen(reports, date, {
      ...defaults,
      ...profile.data,
      venue: "NSE",
    });
    if (!res.destroyed) res.json(result);
  } catch (e) {
    console.error("NSE discovery", e);
    res
      .status(503)
      .json({
        error:
          "NSE market reports are unavailable or incomplete. Retry later or use My symbols.",
      });
  }
};
