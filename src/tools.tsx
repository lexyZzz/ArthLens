import { Metrics } from "./Workspace";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { fees } from "../server/sim";
import type { analyze } from "./engine";
import { Field, Select, Equity, rs, num, pct, Tabs } from "./ui";
type Row = ReturnType<typeof analyze>;
import { local } from "./account";
export { local };
async function request(path: string, body?: object) {
  const res = await fetch(
    "/api/" + path,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {},
  );
  if (!res.ok) throw Error();
  return res.json();
}
export function Lab({ forecast, s }: { forecast: boolean; s: Row }) {
  const [budget, set] = useState(10000),
    [days, horizon] = useState(forecast ? "5" : "126"),
    [index, choose] = useState("NIFTY 50");
  const {
    data: d,
    isError,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ["run", forecast, s.symbol, days, budget, index],
    queryFn: () =>
      forecast
        ? request("forecast/" + s.symbol + "?days=" + days)
        : request("backtest", { symbol: s.symbol, budget, days: +days, index }),
    retry: false,
    enabled: budget > 0,
  });
  return (
    <>
      <div className="forms">
        <Select
          label="Trading sessions"
          options={
            forecast
              ? ["1", "5", "10", "21", "63", "126", "252"]
              : ["21", "63", "126", "252", "504", "750"]
          }
          v={days}
          set={horizon}
        />
        {!forecast && (
          <>
            <Field label="Budget ₹" v={budget} set={set} />
            <Select
              label="Benchmark"
              v={index}
              set={choose}
              options={["NIFTY 50", "SENSEX", "BANK NIFTY"]}
            />
          </>
        )}
      </div>
      {isError ? (
        <button onClick={() => refetch()}>Service unavailable · Retry</button>
      ) : isLoading ? (
        "Calculating…"
      ) : !d ? (
        "Enter an amount"
      ) : forecast ? (
        <>
          <h2>{d.reason}</h2>
          <p>
            {d.version} · Walk-forward regression on 5 and 20-session returns ·{" "}
            {d.samples} tests · {d.date}
          </p>
          <Metrics
            values={[
              ["Mean absolute error", pct(d.mae * 100)],
              ["Unchanged baseline", pct(d.baseline * 100)],
              ["RMSE", pct(d.rmse * 100)],
              ["Direction correct", num(d.direction * 100) + "%"],
            ]}
          />
          <p>
            {d.mae >= d.baseline
              ? "Failed to beat the baseline."
              : "Lower sample error alone does not establish reliability."}{" "}
            Overlapping periods may be correlated.
          </p>
          <details>
            <summary>Prediction tracker · historical simulations</summary>
            {d.history.map(([pred, actual, t]: number[]) => (
              <p key={t}>
                {s.bars[t].time} · {rs(s.bars[t].close)} · estimated{" "}
                {pct(pred * 100)} · actual {pct(actual * 100)} ·{" "}
                {pred * actual > 0 ? "direction hit" : "miss"}
              </p>
            ))}
          </details>
        </>
      ) : (
        <>
          <h2>
            {rs(d.cash)}{" "}
            <span className={d.cash >= budget ? "up" : "down"}>
              {pct(100 * (d.cash / budget - 1))}
            </span>
          </h2>
          <p>
            Long when SMA 10 exceeds SMA 40. Next open execution, liquidated at
            final open. Fees 0.15% and slippage 0.05% each way.
          </p>
          <Equity data={d.equity} />
          <p>
            Green strategy · Blue index · Gold buy and hold. Benchmarks are
            gross.
          </p>
          <p>
            {d.trades} round trips · {d.wins} wins · {d.trades - d.wins}{" "}
            non-wins · average {num(d.holding)} sessions · costs {rs(d.cost)}
          </p>
          <Metrics
            values={[
              ["Max drawdown", pct(d.drawdown * 100)],
              ["Sharpe", d.sharpe?.toFixed(2) ?? "—"],
              ["Profit factor", d.profitFactor?.toFixed(2) ?? "—"],
            ]}
          />
        </>
      )}
    </>
  );
}
export function Practice({ rows }: { rows: Row[] }) {
  const [start, initial] = local("balance", 10000),
    [orders, save] = local(
      "orders",
      [] as {
        symbol: string;
        q: number;
        price: number;
        note: string;
        time: string;
      }[],
    );
  const [symbol, pick] = useState(rows[0].symbol),
    [qty, set] = useState(1),
    [note, write] = useState("");
  const s = rows.find((r) => r.symbol === symbol)!;
  let cash = start,
    realized = 0,
    unrealized = 0;
  const holdings = rows
    .map((r) => {
      let units = 0,
        cost = 0;
      for (const o of orders.filter((o) => o.symbol === r.symbol)) {
        const out = o.price * (o.q + Math.abs(o.q) * fees);
        cash -= out;
        if (o.q > 0) cost += out;
        else {
          const basis = (cost * -o.q) / units;
          realized += -out - basis;
          cost -= basis;
        }
        units += o.q;
      }
      unrealized += units * r.price - cost;
      return { r, units };
    })
    .filter((x) => x.units);
  function place(q: number) {
    save([
      ...orders,
      {
        symbol,
        q,
        price: s.price,
        note,
        time: new Date().toLocaleString("en-IN"),
      },
    ]);
    write("");
  }
  return (
    <>
      <section>
        <Metrics
          values={[
            ["Virtual cash", rs(cash)],
            ["Realised", rs(realized)],
            ["Unrealised", rs(unrealized)],
          ]}
        />
      </section>
      <div className="workspaceGrid">
        <section>
          <h2>Virtual order</h2>
          {!orders.length && (
            <Field label="Starting cash ₹" v={start} set={initial} />
          )}
          <div className="forms">
            <Select
              label="Stock"
              v={symbol}
              set={pick}
              options={rows.map((x) => x.symbol)}
            />
            <Field label="Shares" v={qty} set={(x) => set(Math.floor(x))} />
            <label>
              Journal
              <input value={note} onChange={(e) => write(e.target.value)} />
            </label>
          </div>
          <p>
            {rs(s.price)} per share · simulated charges{" "}
            {rs(qty * s.price * fees)}
          </p>
          <div className="flex gap-3">
            <button
              className="primary"
              disabled={!qty || qty * s.price * (1 + fees) > cash}
              onClick={() => place(qty)}
            >
              Virtual buy
            </button>
            <button
              className="primary"
              disabled={
                !qty || qty > (holdings.find((x) => x.r === s)?.units ?? 0)
              }
              onClick={() => place(-qty)}
            >
              Virtual sell
            </button>
          </div>
        </section>
        <section>
          <h2>Practice holdings</h2>
          {!holdings.length && <p>Your virtual purchases will appear here.</p>}
          {holdings.map(({ r, units }) => (
            <p key={r.symbol}>
              {r.symbol} · {units} shares · {rs(units * r.price)}
            </p>
          ))}
        </section>
      </div>
      <section>
        <h2>Trade history</h2>
        {!orders.length && <p>No virtual orders yet.</p>}
        {orders
          .slice()
          .reverse()
          .map((o, i) => (
            <div className="row" key={i}>
              <div>
                <b>{o.symbol}</b>
                <small>
                  {o.time} {o.note}
                </small>
              </div>
              <div className={o.q > 0 ? "up" : "down"}>
                {o.q > 0 ? "Buy" : "Sell"} {Math.abs(o.q)} × {rs(o.price)}
              </div>
            </div>
          ))}
      </section>
    </>
  );
}
export function Planner() {
  const [cash, set] = useState(5000),
    [monthly, add] = useState(1000),
    [rate, change] = useState(6),
    [months, duration] = useState(12);
  let total = cash;
  for (let i = 0; i < months; i++) total = total * (1 + rate / 1200) + monthly;
  return (
    <section>
      <h2>Investment planner</h2>
      <div className="projection">
        <small>Hypothetical value before charges</small>
        <strong>{rs(total)}</strong>
        <div>
          <span
            style={{
              width:
                (total ? (100 * (cash + monthly * months)) / total : 0) + "%",
            }}
          />
        </div>
        <p>
          Deposits {rs(cash + monthly * months)} · Growth{" "}
          {rs(total - cash - monthly * months)}
        </p>
      </div>
      <div className="forms">
        <Field label="Initial ₹" v={cash} set={set} />
        <Field label="Monthly ₹" v={monthly} set={add} />
        <Field label="Assumed annual % " max={100} v={rate} set={change} />
        <Field
          label="Months"
          max={1200}
          v={months}
          set={(x) => duration(Math.floor(x))}
        />
      </div>
      <p>
        Trading your starting amount back and forth ten times costs about{" "}
        {rs(cash * fees * 20)} at simulated rates, even if prices stay flat.
      </p>
    </section>
  );
}
export function Assistant({
  rows,
  current,
  invested,
}: {
  rows: Row[];
  current: Row;
  invested: number;
}) {
  const [q, type] = useState(""),
    [mode, choose] = useState("Beginner"),
    [answers, save] = useState<string[]>([]);
  function ask() {
    const text = q.toLowerCase(),
      matches = rows.filter(
        (x) =>
          text.includes(x.symbol.toLowerCase()) ||
          text.includes(x.name.toLowerCase()),
      );
    const result = text.includes("rsi")
      ? "RSI measures the balance of gains and losses over 14 sessions. High readings do not guarantee a fall."
      : text.includes("10%")
        ? "A uniform 10% decline in the hypothetical allocation loses " +
          rs(invested * 0.1) +
          " before fees."
        : text.includes("why") && !text.includes("score")
          ? "No verified news or causal evidence available."
          : matches.length || /risk|score|this stock/.test(text)
            ? (matches.length ? matches : [current])
                .map(
                  (x) =>
                    x.symbol +
                    " · " +
                    rs(x.price) +
                    " · " +
                    (x.source && !x.points
                      ? "Outside score filters"
                      : x.score + "/100 fit") +
                    " · " +
                    x.signal +
                    " · annual volatility " +
                    pct(x.vol) +
                    (mode === "Advanced"
                      ? " · RSI " +
                        num(x.rsi) +
                        (x.source === "NSE"
                          ? " · 20-session return " + pct(x.momentum * 100)
                          : " · P/E " +
                            x.pe +
                            " · risk deduction " +
                            num(x.penalty))
                      : " · higher volatility means wider swings."),
                )
                .join(" / ")
            : "Unavailable. Try comparing two loaded tickers, asking about RSI or testing a 10% fall.";
    save([q + " — " + result, ...answers]);
    type("");
  }
  return (
    <section>
      <h2>Arth AI · local research lookup</h2>
      <p>
        Rule-based answers from {current.source ? "NSE India" : "synthetic"}{" "}
        closes · {current.bars.at(-1)?.time} EOD. No external AI or verified
        news connected.
      </p>
      <Tabs options={["Beginner", "Advanced"]} v={mode} set={choose} />
      <div className="prompts">
        {[
          "Compare INFY and TCS",
          "What is RSI?",
          "What if prices drop 10%?",
        ].map((x) => (
          <button key={x} onClick={() => type(x)}>
            {x}
          </button>
        ))}
      </div>
      <form
        className="flex gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          ask();
        }}
      >
        <input
          required
          value={q}
          onChange={(e) => type(e.target.value)}
          placeholder="Compare INFY and TCS"
        />
        <button className="primary">Ask</button>
      </form>
      {answers.map((x, i) => (
        <p className="response" key={i}>
          {x}
        </p>
      ))}
    </section>
  );
}
