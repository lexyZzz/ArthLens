import { fileScan, required, type Book } from "./files";
import { ImportPanel } from "./ImportPanel";
import { useState, useEffect, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Contours } from "./SiteHeader";
import {
  ArrowRight,
  RefreshCw,
  ChevronDown,
  SlidersHorizontal,
} from "lucide-react";
import { Field, Select, Tabs, num, pct, rs } from "./ui";
import { who, read } from "./account";
import { riskLimits, shortlist } from "./research";
import type { Profile } from "./engine";
import type { Scan } from "../server/discovery";
import type { Stock } from "../server/data";

export const appetites = [
  "Conservative",
  "Moderate",
  "Aggressive",
  "Very aggressive",
];
const sampleScan = (stocks: Stock[], exchange: string): Scan => ({
  requested: stocks.length,
  available: stocks.length,
  selected: stocks.length,
  failed: 0,
  rows: stocks.map((s) => ({
    name: s.name,
    isin: "Sample " + s.symbol,
    aliases: [s.symbol],
    price: s.price,
    time: Date.parse(s.bars.at(-1)!.time + "T15:30:00+05:30"),
    bars: s.bars.slice(0, -1),
    listing: {
      key: s.symbol,
      exchange: exchange === "BSE" ? "BSE" : "NSE",
      symbol: s.symbol,
      code: s.bse,
      lot: s.lot,
      restricted: false,
    },
  })),
});
const durations: Record<string, number> = {
  "1 week": 5,
  "2 weeks": 10,
  "1 month": 21,
  "3 months": 63,
  "6 months": 126,
  "1 year": 252,
};
export function Finder({
  source,
  setSource,
  p,
  update,
  stocks,
  nav,
  sample,
  free,
  symbols,
  setSymbols,
  automatic,
  setAutomatic,
  wide,
  nseResult,
  files,
  book,
  setBook,
}: {
  source: string;
  setSource: (v: string) => void;
  p: Profile;
  update: (patch: Partial<Profile>) => void;
  stocks: Stock[];
  nav: (n: number) => void;
  sample: boolean;
  free: boolean;
  symbols: string;
  setSymbols: (x: string) => void;
  automatic: boolean;
  setAutomatic: (v: boolean) => void;
  wide: import("@tanstack/react-query").UseQueryResult<
    import("../server/wide").WideScan
  >;
  nseResult: import("@tanstack/react-query").UseQueryResult<Scan>;
  files: boolean;
  book: Book;
  setBook: (b: Book) => void;
}) {
  const [scope, choose] = useState("Starter list");
  const [now, tick] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const connected = !files && !free && !!who()?.provider;
  const [warning, warn] = useState("");

  const remote = free || (!files && !sample);
  const broker = remote && !free;
  const imported = useMemo(
    () => (files ? fileScan(book, p.venue, p.days) : null),
    [files, book, p.venue, p.days],
  );

  const minimum = required(p.days);
  const saved = scope === "Saved stocks";
  const privateResult = useQuery({
    queryKey: ["private-scan", scope, p.venue],
    enabled: connected && !sample,
    queryFn: async () => {
      return read<Scan>(
        "scan?q=" +
          (saved ? "saved" : "starter") +
          "&exchange=" +
          encodeURIComponent(p.venue),
      );
    },
    retry: false,
    staleTime: free ? 1800000 : 30000,
    refetchInterval: remote ? 1800000 : false,
    gcTime: 0,
    refetchOnWindowFocus: remote,
  });
  const auto = free && automatic;
  const result = auto ? wide : free ? nseResult : privateResult;
  const data = useMemo(
    () =>
      files
        ? imported?.scan
        : sample
          ? sampleScan(stocks, p.venue)
          : result.data,
    [files, imported, sample, stocks, p.venue, result.data],
  );
  const { picks, cash } = useMemo(
    () =>
      shortlist(
        data?.rows ?? [],
        free ? { ...p, venue: "NSE" } : p,
        files || sample || free
          ? (data?.rows[0]?.time ?? now)
          : Math.max(now, Date.now()),
      ),
    [data, p, sample, files, now, free],
  );
  const busy = remote && result.isFetching;
  const ready = !busy && (!remote || !result.isError);
  return (
    <>
      {!sample && (
        <div className="feedChoice">
          <Tabs
            options={["Free NSE", "Import files", "Upstox · NSE & BSE"]}
            v={source}
            set={setSource}
          />
          {free && (
            <Tabs
              options={["Whole market", "My symbols"]}
              v={auto ? "Whole market" : "My symbols"}
              set={(v) => setAutomatic(v === "Whole market")}
            />
          )}
        </div>
      )}
      <section className="preferences">
        <div className="between">
          <h2>Investment preferences</h2>
          {!sample && connected && (
            <Tabs
              options={["Starter list", "Saved stocks"]}
              v={scope}
              set={choose}
            />
          )}
        </div>
        <div className="forms">
          {!sample ? (
            <label>
              Budget
              <span className="money">
                ₹
                <input
                  type="number"
                  min="0"
                  max="1000000000000"
                  aria-label="Budget ₹"
                  value={p.budget || ""}
                  placeholder="0"
                  onChange={(e) =>
                    update({
                      budget: Math.min(1e12, Math.max(0, +e.target.value)),
                    })
                  }
                />
              </span>
            </label>
          ) : (
            <Field
              label="Budget ₹"
              v={p.budget}
              set={(budget) => update({ budget })}
            />
          )}
          <Field
            label="Trading sessions"
            v={p.days}
            min={1}
            set={(days) => update({ days: Math.floor(days) })}
          />
          <Select
            label="Risk appetite"
            v={appetites[p.risk]}
            options={appetites}
            set={(x) => update({ risk: appetites.indexOf(x) })}
          />
          {free ? (
            <button
              className="primary runScan"
              aria-busy={busy}
              disabled={busy || !p.budget}
              onClick={() => {
                if (auto) result.refetch();
                document
                  .getElementById("findResults")
                  ?.scrollIntoView({ block: "start" });
              }}
            >
              {busy ? "Scanning…" : auto ? "Find stocks" : "Go to symbols"}
              {busy ? <RefreshCw /> : <ArrowRight />}
            </button>
          ) : (
            <Select
              label="Exchange"
              v={p.venue}
              options={["Both", "NSE", "BSE"]}
              set={(venue) => update({ venue })}
            />
          )}
        </div>
        <Tabs
          options={Object.keys(durations)}
          v={Object.keys(durations).find((k) => durations[k] === p.days) ?? ""}
          set={(x) => update({ days: durations[x] })}
        />
        <details>
          <summary>
            {sample ? (
              "Position limits, liquidity and existing holdings"
            ) : (
              <>
                <SlidersHorizontal /> More filters
              </>
            )}
          </summary>
          <div className="forms">
            <Field
              label="Max per stock %"
              max={100}
              v={p.max}
              set={(max) => update({ max })}
            />
            <Field
              label="Stress loss budget %"
              max={100}
              v={p.loss}
              set={(loss) => update({ loss })}
            />
            <Field
              label="Stock count"
              max={18}
              v={p.count}
              set={(count) => update({ count: Math.floor(count) })}
            />
            <Field
              label="Minimum daily volume"
              v={p.min}
              set={(min) => update({ min })}
            />
            <label>
              Exclude tickers or ISINs
              <input
                value={p.existing}
                maxLength={256}
                onChange={(e) => update({ existing: e.target.value })}
              />
            </label>
          </div>
        </details>
        {!sample ? (
          <div className="limits">
            <Contours />
            <span>Position limit</span>
            <strong>{rs((p.budget * p.max) / 100)}</strong>
            <span>per stock · {p.max}% of budget</span>
            <div>
              Stress allowance <b>{rs((p.budget * p.loss) / 100)}</b>
            </div>
            <div>
              Volatility ceiling <b>{Math.round(riskLimits[p.risk] * 100)}%</b>
            </div>
          </div>
        ) : (
          <p>
            {appetites[p.risk]} · up to {num(riskLimits[p.risk] * 100)}% annual
            volatility · {rs((p.budget * p.max) / 100)} per stock ·{" "}
            {rs((p.budget * p.loss) / 100)} combined stress allowance. Results
            update as you edit.
          </p>
        )}
        {p.days > 252 && (
          <p className="down">
            Only a 252-session review is supported by this history. Long-term
            price targets are unavailable.
          </p>
        )}
      </section>

      {files && <ImportPanel book={book} setBook={setBook} minimum={minimum} />}
      {files && (!book.size || !imported?.scan.rows.length) ? (
        book.size ? (
          <section>
            <h2>Insufficient history</h2>
            <p>
              {imported?.asOf
                ? "Latest file date " +
                  imported.asOf +
                  " · Longest history " +
                  imported.longest +
                  " sessions. Add more dates for the same listing through the latest file date."
                : "No listings for this exchange. Change the exchange or import additional files."}
            </p>
          </section>
        ) : null
      ) : broker && !connected ? (
        <section>
          <h2>Connect your private Upstox feed</h2>
          <p>
            {who()
              ? "Set up a read-only token for your account to load market prices and history."
              : "Sign in to use your own authorised NSE and BSE data."}{" "}
            Your inputs above stay separate from broker credentials.
          </p>
          <button className="primary" onClick={() => nav(17)}>
            Open NSE & BSE setup <ArrowRight />
          </button>
        </section>
      ) : (
        <>
          <section className="scanResults">
            <div id="findResults" aria-live="polite" className="between">
              <h2>
                {auto && ready && data
                  ? picks.length === 1
                    ? "1 match"
                    : picks.length + " matches"
                  : free
                    ? auto
                      ? "NSE market scan"
                      : "NSE research matches"
                    : files
                      ? "Historical matches · " + imported?.asOf
                      : sample
                        ? "Synthetic example"
                        : "Upstox research matches"}
              </h2>
              {remote && (
                <button
                  className="link"
                  disabled={result.isFetching}
                  onClick={() => result.refetch()}
                >
                  <RefreshCw /> Refresh
                </button>
              )}
            </div>
            {free && (
              <>
                <details className="aboutFeed">
                  <summary>About the NSE feed</summary>{" "}
                  <p>
                    <a
                      className="link"
                      target="_blank"
                      rel="noreferrer"
                      href="https://www.nse.in/nse-mcp"
                    >
                      NSE India · Official end-of-day feed ↗
                    </a>
                    Free for noncommercial learning. No login required. Checks
                    every 30 minutes while this screen is visible. Unadjusted
                    closing prices only. BSE requires Upstox or imported files.
                  </p>
                  <p>
                    Automatically ranks NSE EQ stocks by trend, momentum and
                    stability. Whole market checks corporate actions before
                    showing results.
                  </p>
                </details>
                {!auto && (
                  <>
                    <form
                      className="flex gap-2 flex-wrap items-end"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const parts = [
                          ...new Set(
                            String(new FormData(e.currentTarget).get("symbols"))
                              .trim()
                              .toUpperCase()
                              .split(/[,\s]+/),
                          ),
                        ];
                        if (
                          parts.length > 10 ||
                          parts.some(
                            (x) => !/^[A-Z0-9][A-Z0-9&.-]{0,19}$/.test(x),
                          )
                        )
                          return warn(
                            "Enter 1–10 valid NSE tickers separated by commas.",
                          );
                        warn("");
                        localStorage.setItem(
                          "arth.nseSymbols",
                          parts.join(","),
                        );
                        setSymbols(parts.join(","));
                      }}
                    >
                      <label className="flex-1 min-w-44">
                        NSE symbols · up to 10 · Also loaded into Explore
                        Markets
                        <input
                          name="symbols"
                          defaultValue={symbols}
                          maxLength={250}
                          required
                        />
                      </label>
                      <button className="primary" disabled={result.isFetching}>
                        Scan stocks
                      </button>
                    </form>
                    {warning && <p role="alert">{warning}</p>}
                  </>
                )}
              </>
            )}
            {broker && (
              <p>
                Up to 20 companies by quoted turnover from{" "}
                {saved
                  ? "your private watchlist"
                  : "a fixed starter list of NSE symbols and their BSE listings"}
                . One venue per ISIN. Snapshots may be delayed and are cached
                for 30 seconds.{" "}
                <button className="link" onClick={() => nav(17)}>
                  Manage saved stocks <ArrowRight />
                </button>
              </p>
            )}
            {files && (
              <p>
                Based on the latest imported close only. This historical screen
                uses up to 100 eligible companies by traded value on that date.
                Prices and ranges may be outdated. Check current prices and
                corporate actions before making decisions.
              </p>
            )}
            {remote && result.isError ? (
              <p role="alert">{result.error.message}</p>
            ) : remote && result.isFetching ? (
              <p role="status">
                Checking prices and daily histories…{" "}
                {auto && "The first scan may take several minutes."}
              </p>
            ) : (
              data && (
                <>
                  {auto && wide.data ? (
                    <>
                      <div className="scanStats">
                        <span>
                          <b>{wide.data.requested.toLocaleString("en-IN")}</b>{" "}
                          screened
                        </span>
                        <span>
                          <b>{wide.data.affordable.toLocaleString("en-IN")}</b>{" "}
                          affordable
                        </span>
                        <span>
                          <b>{wide.data.available.toLocaleString("en-IN")}</b>{" "}
                          continuous histories
                        </span>
                        <span>
                          Close as of {wide.data.date} · {wide.data.sessions}{" "}
                          sessions
                        </span>
                      </div>
                      <div className="cashSummary">
                        <b>{rs(p.budget - cash)}</b> allocated with fees ·{" "}
                        {rs(cash)} remaining
                      </div>
                      {wide.data.excluded > 0 && (
                        <p>
                          {wide.data.excluded} candidates excluded after
                          corporate action checks.
                        </p>
                      )}
                      {wide.data.unchecked > 0 && (
                        <p role="alert">
                          Partial scan. NSE could not verify corporate actions
                          for {wide.data.unchecked} candidates. They were
                          omitted. Retry to complete the scan.
                        </p>
                      )}
                    </>
                  ) : (
                    <p>
                      {free && (
                        <>
                          <b>
                            Close as of{" "}
                            {new Date(data.rows[0].time)
                              .toISOString()
                              .slice(0, 10)}
                          </b>{" "}
                          ·{" "}
                        </>
                      )}
                      {data.available} of {data.requested}{" "}
                      {free
                        ? "with matching close dates"
                        : files
                          ? "selected from files"
                          : "had recent quotes"}{" "}
                      · {data.rows.length} histories loaded
                      {data.failed
                        ? " · " + data.failed + " unavailable"
                        : ""}{" "}
                      · {picks.length} matches · {rs(cash)} unallocated
                    </p>
                  )}
                  {!picks.length && !(auto && wide.data?.unchecked) && (
                    <p>
                      {auto && wide.data?.affordable === 0
                        ? "No whole share lot fits your per-stock limit including entry costs. Check your budget or maximum per stock."
                        : auto && !data.available
                          ? "No affordable stocks had a continuous price history for this duration."
                          : !data.requested && saved
                            ? "Save companies under NSE & BSE or switch to the starter list."
                            : !data.available
                              ? "No recent eligible quotes. Check the venue or refresh later."
                              : "Hold cash under these constraints. Check the position cap, whole-lot cost, history, trend and risk limits."}
                    </p>
                  )}
                  <small>
                    Historical scenarios only. Entry and exit may never occur in
                    sequence. Losses can exceed the downside estimate.
                  </small>
                  <details>
                    <summary>How to read these ranges and scores</summary>
                    <p>
                      Entry spans the median next-day dip up to the quote. Exit
                      uses the 40th to 65th percentiles of past highs over the
                      review period. Downside uses the 90th percentile of past
                      drops to a low. Each move is measured from a prior close
                      and applied to the displayed quote. The low and high may
                      occur in either order. These scenarios do not predict
                      returns or guarantee fills.
                    </p>
                    <p>
                      Fit combines price trend, momentum and volatility. Shorter
                      periods emphasise momentum. Lower risk settings give more
                      weight to stability. Positive trend and momentum, fit of
                      at least 55, sufficient history and average daily volume
                      of at least 10,000 are required. No fundamental, sector or
                      news data enters this screen. Scores are not
                      probabilities.
                    </p>
                    <p>
                      Whole lots use the upper entry level plus assumed fees of
                      0.15% per side. Stress sizing includes both fees. Gaps,
                      costs, unadjusted corporate actions and correlated
                      positions can make losses larger. No orders are placed.
                    </p>
                  </details>
                </>
              )
            )}
          </section>
          {ready && !sample && !!picks.length && (
            <div className="quoteHead quoteLine">
              <span>Company</span>
              <span>Price</span>
              <span>Entry range</span>
              <span>Possible exit</span>
              <span>Downside</span>
              <span>Shares</span>
              <span>Fit</span>
            </div>
          )}
          {ready &&
            picks.map((s, i) => {
              const detail = (
                <section className="match" key={s.isin}>
                  <div className="between">
                    <div>
                      <h2>
                        {i + 1}. {s.name}
                      </h2>
                      <small>
                        {free ? (
                          "NSE · EQ"
                        ) : (
                          <>
                            {s.listing.exchange} · {s.listing.symbol} · {s.isin}
                          </>
                        )}
                      </small>
                    </div>
                    <div className="badge">{s.score}/100 fit</div>
                  </div>
                  <p>
                    {free
                      ? "NSE close"
                      : files
                        ? "Imported close"
                        : sample
                          ? "Synthetic"
                          : "Upstox"}{" "}
                    · {rs(s.price)} ·{" "}
                    {free ? (
                      new Date(s.time).toISOString().slice(0, 10)
                    ) : files ? (
                      imported?.asOf
                    ) : (
                      <>
                        {" "}
                        {new Date(s.time).toLocaleString("en-IN", {
                          timeZone: "Asia/Kolkata",
                        })}{" "}
                        IST{" "}
                        {!sample && now - s.time > 900000
                          ? " · Older than 15 minutes"
                          : ""}
                      </>
                    )}{" "}
                  </p>
                  <div className="stats">
                    <div>
                      <small>Research entry</small>
                      {rs(s.levels.entryLow)} – {rs(s.price)}
                    </div>
                    <div>
                      <small>Possible exit · {s.levels.horizon} sessions</small>
                      <span className="up">
                        {rs(s.levels.exitLow)} – {rs(s.levels.exitHigh)}
                      </span>
                    </div>
                    <div>
                      <small>Downside scenario</small>
                      <span className="down">
                        {pct(-s.levels.downside * 100)} to{" "}
                        {rs(s.price * (1 - s.levels.downside))}
                      </span>
                    </div>
                  </div>
                  <b>
                    {s.units} shares · {rs(s.amount)} + {rs(s.cost)} entry costs
                  </b>
                  <p>
                    Stressed loss including fees{" "}
                    <span className="down">{rs(s.atRisk)}</span>. Worst observed
                    drop {pct(-100 * s.levels.worst)}.
                  </p>
                  <b>Why it matched</b>
                  <p>
                    The quote is {num(100 * s.trend)}% above its recent average
                    of {rs(s.average)}. It gained {num(s.momentum * 100)}%
                    versus the close {s.span} sessions back. Annual volatility
                    of {num(s.vol * 100)}% fits your {num(s.ceiling * 100)}%
                    ceiling. Average daily volume was{" "}
                    {Math.round(s.volume).toLocaleString("en-IN")} shares.
                  </p>
                  <details>
                    <summary>Score breakdown and evidence</summary>
                    <p>
                      Trend {num(s.points.trend)} + momentum{" "}
                      {num(s.points.momentum)} + stability{" "}
                      {num(s.points.stability)} points, rounded. Based on{" "}
                      {s.levels.windows} overlapping {s.levels.horizon}
                      -session windows through {s.bars.at(-1)?.time}. A reversal
                      or price gap could invalidate the setup.
                    </p>
                  </details>
                </section>
              );
              if (sample) return detail;
              return (
                <details className="quote" key={s.isin}>
                  <summary className="quoteLine">
                    <span className="identifier">
                      <strong>{s.listing.symbol}</strong>
                      <small>
                        {s.name.includes(" · ")
                          ? s.name.split(" · ").at(-1)
                          : s.name === s.listing.symbol
                            ? s.listing.exchange
                            : s.name}
                      </small>
                    </span>
                    <span>{rs(s.price)}</span>
                    <span>
                      <small>Entry</small>
                      {rs(s.levels.entryLow)} – {num(s.price)}
                    </span>
                    <span>
                      <small>Possible exit</small>
                      {rs(s.levels.exitLow)} – {num(s.levels.exitHigh)}
                    </span>
                    <span className="down">
                      <small>Downside</small>
                      {pct(-100 * s.levels.downside)}
                    </span>
                    <span>
                      <small>Shares</small>
                      {s.units}
                    </span>
                    <span className="fit">
                      <b>{s.score}</b>/100
                    </span>
                    <ChevronDown />
                  </summary>
                  {detail}
                </details>
              );
            })}
        </>
      )}
    </>
  );
}
