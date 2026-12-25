import { Metrics } from "./Workspace";
import { useState } from "react";

import type { Stock } from "../server/data";
import { scenarios } from "./research";
import { rs, pct, Change, Field, Tabs, Select, Plot } from "./ui";

export type Positions = Record<string, { qty: number; cost: number }>;
export function Holdings({
  stocks,
  positions,
  save,
}: {
  stocks: Stock[];
  positions: Positions;
  save: (next: Positions) => void;
}) {
  const [symbol, pick] = useState(stocks[0].symbol);
  const [qty, setQty] = useState(1),
    [cost, setCost] = useState(0);
  const marked = stocks.filter((s) => positions[s.symbol]?.qty > 0);
  const unknown = Object.keys(positions).filter(
    (x) => !stocks.some((s) => s.symbol === x),
  );
  const basis = marked.reduce(
    (n, s) => n + positions[s.symbol].cost * positions[s.symbol].qty,
    0,
  );
  const total = marked.reduce(
    (n, s) => n + s.price * positions[s.symbol].qty,
    0,
  );
  function remove(symbol: string) {
    const next = { ...positions };
    delete next[symbol];
    save(next);
  }
  return (
    <section>
      <h2>Priced holdings</h2>
      <Metrics
        values={[
          ["Cost basis", rs(basis)],
          ["Market value", rs(total)],
          ["Unrealised change", rs(total - basis)],
        ]}
      />
      <h2>Record a holding</h2>
      <p>
        Enter shares you already own and your average cost per share. Values use
        the last NSE close. No trading or brokerage connection.
      </p>
      <div className="forms">
        <Select
          label="Company"
          options={stocks.map((s) => s.symbol)}
          v={symbol}
          set={pick}
        />
        <Field
          label="Shares"
          max={1e9}
          v={qty}
          set={(v) => setQty(Math.floor(v))}
        />
        <Field label="Average cost ₹" v={cost} set={setCost} />
      </div>
      <button
        className="primary"
        disabled={!qty || !cost || !stocks.some((s) => s.symbol === symbol)}
        onClick={() => save({ ...positions, [symbol]: { qty, cost } })}
      >
        {positions[symbol] ? "Replace holding" : "Add holding"}
      </button>
      <p>Values shown before taxes, fees and dividends</p>
      {marked.map((s) => (
        <div className="row" key={s.symbol}>
          <div>
            <b>{s.symbol}</b>
            <small>
              {positions[s.symbol].qty} × {rs(s.price)} · cost{" "}
              {rs(positions[s.symbol].cost)} each
            </small>
          </div>
          <div>
            {rs(s.price * positions[s.symbol].qty)}{" "}
            <Change x={(s.price / positions[s.symbol].cost - 1) * 100} />
          </div>
          <button onClick={() => remove(s.symbol)}>Remove</button>
        </div>
      ))}
      {unknown.map((sym) => (
        <p key={sym}>
          {sym} · Price unavailable, excluded from totals.{" "}
          <button onClick={() => remove(sym)}>Remove</button>
        </p>
      ))}
    </section>
  );
}
export function HistoryReview({ s, index }: { s: Stock; index: Stock }) {
  const [duration, choose] = useState("21");
  const available = s.bars.length - 1;
  const dates = new Map(index.bars.map((b) => [b.time, b.close]));
  const rows = s.bars.slice(0, -Number(duration)).map((b, i) => {
    const end = s.bars[i + Number(duration)],
      base = dates.get(b.time),
      finish = dates.get(end.time);
    return {
      start: b.time,
      end: end.time,
      stock: (end.close / b.close - 1) * 100,
      benchmark: base && finish ? (finish / base - 1) * 100 : null,
    };
  });
  return (
    <>
      <section>
        <h2>Historical comparison</h2>
        <p>
          Price changes over matching NSE sessions against {index.symbol}. Raw
          closes exclude dividends. Overlapping observations are dependent.
        </p>
        <Tabs
          options={["5", "10", "21", "63", "126", "252"].filter(
            (x) => +x <= available,
          )}
          v={duration}
          set={choose}
        />
        <p>
          {duration} sessions · {rows.length} windows ·{" "}
          {rows.filter((r) => r.stock > 0).length} positive ·{" "}
          {
            rows.filter((r) => r.benchmark !== null && r.stock > r.benchmark)
              .length
          }{" "}
          above benchmark
        </p>
        {rows
          .slice(-12)
          .reverse()
          .map((r) => (
            <div className="row" key={r.start}>
              <small>
                {r.start} → {r.end}
              </small>
              <div>
                {s.symbol} <Change x={r.stock} />
              </div>
              <div>
                {index.symbol}{" "}
                {r.benchmark === null ? "—" : <Change x={r.benchmark} />}
              </div>
            </div>
          ))}
      </section>
      <Plot s={s} />
    </>
  );
}
export function RiskReview({ s, days }: { s: Stock; days: number }) {
  const levels = scenarios(s.bars.slice(0, -1), s.price, days);
  return (
    <section>
      <h2>Historical risk ranges</h2>
      <p>
        {s.symbol} · {rs(s.price)} at the {s.bars.at(-1)?.time} close. No
        predictive model is trained on this data.
      </p>
      {levels ? (
        <>
          <div className="stats">
            <div>
              <small>Median next-session dip level</small>
              {rs(levels.entryLow)}
            </div>
            <div>
              <small>Highs · 40th–65th percentile</small>
              {rs(levels.exitLow)} – {rs(levels.exitHigh)}
            </div>
            <div>
              <small>90th percentile decline</small>
              {pct(-levels.downside * 100)}
            </div>
            <div>
              <small>Worst observed decline</small>
              {pct(-levels.worst * 100)}
            </div>
          </div>
          <p>
            {levels.windows} overlapping windows of {levels.horizon} sessions.
            Levels scale historical moves to the current close. Highs and lows
            may occur in either order. Future losses may be larger.
          </p>
        </>
      ) : (
        <p>
          Too little verified history for this duration. Try a shorter window in
          Find My Stocks.
        </p>
      )}
    </section>
  );
}
export function Events({ stocks }: { stocks: Stock[] }) {
  const [filter, search] = useState("");
  const events = stocks
    .flatMap((s) => (s.events ?? []).map((e) => ({ ...e, symbol: s.symbol })))
    .filter((e) =>
      [e.symbol, e.purpose, e.actionType, e.exDate]
        .join(" ")
        .toLowerCase()
        .includes(filter.trim().toLowerCase()),
    )
    .sort((a, b) => b.exDate.localeCompare(a.exDate));
  return (
    <section>
      <input
        type="search"
        aria-label="Filter actions"
        placeholder="Search ticker, event or date"
        value={filter}
        onChange={(e) => search(e.target.value)}
      />
      <p>
        Source · NSE India, by ex-date for the loaded stocks. Coverage follows
        each stock’s available history. No external news or sentiment feed.
      </p>
      {!events.length && <p>No actions returned for this selection.</p>}
      {events.map((e, i) => (
        <div key={i} className="row">
          <div>
            <b>{e.symbol}</b>
            <small>{e.exDate}</small>
          </div>
          <div>{e.purpose || e.actionType}</div>
        </div>
      ))}
    </section>
  );
}
