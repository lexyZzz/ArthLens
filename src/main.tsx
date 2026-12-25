import type { Scan } from "../server/discovery";
import { Events, Holdings, HistoryReview, RiskReview } from "./MarketTools";
import { Finder } from "./Finder";
import { Account, Markets, Sync, bootstrap, who } from "./account";
import { indicators } from "./metrics";
import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
  useQueries,
} from "@tanstack/react-query";
import { create } from "zustand";
import { motion } from "framer-motion";
import {
  LayoutDashboard,
  Compass,
  SlidersHorizontal,
  Columns2,
  BriefcaseBusiness,
  Bookmark,
  ChartSpline,
  History,
  Wallet,
  Newspaper,
  Sparkles,
  GraduationCap,
  Bell,
  Settings,
  Search,
  Sun,
  Moon,
  Menu,
  ArrowRight,
  Plus,
  ScanSearch,
  Star,
  ArrowUpRight,
  ArrowDownRight,
  CalendarDays,
  ChevronRight,
} from "lucide-react";
import type { MarketSnapshot } from "../server/data";
import { fees, mean, sd } from "../server/sim";
import { defaults, analyze, allocate, portfolioVolatility } from "./engine";
import {
  Change,
  Logo,
  Spark,
  Select,
  Field,
  Tabs,
  Plot,
  num,
  rs,
  pct,
} from "./ui";
import { Lab, Practice, Assistant, Planner, local } from "./tools";
import "@fontsource-variable/inter";
import "./styles.css";
import "./pilot.css";
import { PreviewHeader, Contours } from "./Preview";
import { PilotContext } from "./ui";
const pages = [
  "Dashboard",
  "Find My Stocks",
  "Explore Markets",
  "Stock Screener",
  "Stock Comparison",
  "Portfolio",
  "Watchlist",
  "Predictions",
  "Backtesting",
  "Paper Trading",
  "Market News",
  "Arth AI",
  "Learn",
  "Alerts",
  "Settings",
  "Stock Research",
  "System status",
  "NSE & BSE",
];
const icons = [
  LayoutDashboard,
  ScanSearch,
  Compass,
  SlidersHorizontal,
  Columns2,
  BriefcaseBusiness,
  Bookmark,
  ChartSpline,
  History,
  Wallet,
  Newspaper,
  Sparkles,
  GraduationCap,
  Bell,
  Settings,
];
const demo = new URLSearchParams(location.search).get("mode") === "demo";
if (!demo) {
  pages[7] = "Risk ranges";
  pages[8] = "History";
  pages[9] = "Holdings";
  pages[10] = "Corporate actions";
}
const openNse = new URLSearchParams(location.search).get("view") === "nse";
const useNav = create<{ page: number; go: (i: number) => void }>((set) => ({
  page: openNse ? 1 : 0,
  go: (page) => set({ page }),
}));
const risks = ["Conservative", "Moderate", "Aggressive", "Very aggressive"];
type Row = ReturnType<typeof analyze>;
function App() {
  const preview = useNav(
    (state) => !demo && (state.page === 0 || state.page === 1),
  );
  const session = useQuery({
    queryKey: ["session"],
    queryFn: bootstrap,
    staleTime: Infinity,
    retry: 1,
  });
  const q = useQuery<MarketSnapshot>({
    queryKey: ["data"],
    queryFn: async () => {
      const res = await fetch(demo ? "/api/demo/market" : "/api/market");
      if (!res.ok) throw Error();
      return res.json();
    },
    retry: 1,
    staleTime: demo ? Infinity : 1800000,
    refetchInterval: demo ? false : 1800000,
  });
  if ((q.isError && !q.data) || session.isError)
    return (
      <section className="p-12 text-white">
        {session.isError
          ? "Account service unavailable."
          : "Market data unavailable. No substitute prices are shown."}{" "}
        <button
          onClick={() => {
            session.refetch();
            q.refetch();
          }}
        >
          Retry
        </button>
      </section>
    );
  return q.data && session.data ? (
    <>
      {q.isError && (
        <div className="syncError" role="alert">
          NSE refresh failed. Showing previous close from {q.data.date}.{" "}
          <button onClick={() => q.refetch()}>Retry</button>
        </div>
      )}
      <PilotContext.Provider value={preview}>
        <Workspace data={q.data} />
      </PilotContext.Provider>
    </>
  ) : (
    <div className="animate-pulse p-12 text-white">
      {demo
        ? "Loading demo…"
        : "ArthLens · Retrieving NSE closes, indices and corporate actions…"}
      <section className="h-80 mt-8" />
    </div>
  );
}
function Workspace({ data }: { data: MarketSnapshot }) {
  const { page, go } = useNav();
  const [source, setSource] = useState(demo ? "Demo rankings" : "Free NSE");
  const [book, setBook] = useState<import("./files").Book>(new Map());
  const privateFinder =
    page === 1 &&
    (source === "Free NSE" ||
      source === "Upstox · NSE & BSE" ||
      source === "Import files");
  const [light, theme] = local("light", false),
    [watch, save] = local(
      demo ? "watch" : "nseWatch",
      data.stocks.slice(0, 5).map((x) => x.symbol),
    ),
    [p, profile] = local(
      "profile",
      demo ? defaults : { ...defaults, budget: 5000, days: 5 },
    );
  const [menu, show] = useState(false),
    [query, search] = useState(""),
    [idx, index] = useState("NIFTY 50"),
    [tab, select] = useState("Gainers"),
    [symbol, pick] = useState("RELIANCE"),
    [peer, compare] = useState("TCS"),
    [filter, screen] = local("filter", {
      preset: "All stocks",
      price: 0,
      pe: 0,
      score: 0,
      rsi: 0,
      sector: "All",
      vol: 0,
    }),
    [threshold, alert] = local(demo ? "threshold" : "nseThreshold", 0),
    [tracked, track] = local(demo ? "tracked" : "nseTracked", "RELIANCE");
  const [positions, savePositions] = local<import("./MarketTools").Positions>(
    "holdings",
    {},
  );
  const [automatic, setAutomatic] = useState(true);
  const wide = useQuery<import("../server/wide").WideScan>({
    queryKey: ["nse-wide", data.date, p],
    enabled: !demo && page === 1 && source === "Free NSE" && automatic,
    queryFn: async ({ signal }) => {
      await new Promise((resolve) => setTimeout(resolve, 450));
      signal.throwIfAborted();
      const { budget, days, risk, count, max, min, loss, existing } = p;
      const res = await fetch("/api/nse/discover", {
        method: "POST",
        signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          budget,
          days,
          risk,
          count,
          max,
          min,
          loss,
          existing,
        }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.rows)
        throw Error(body?.error || "Market scan unavailable. Please retry.");
      return body;
    },
    retry: false,
    staleTime: 1800000,
    refetchInterval: 1800000,
  });
  const [symbols, setSymbols] = useState(
    () =>
      localStorage.getItem("arth.nseSymbols") ||
      "RELIANCE,INFY,TCS,SBIN,ITC,NTPC,ONGC,BEL,NHPC,TATASTEEL",
  );
  const tier = [42, 100, 150, 252].find((x) => x >= p.days) ?? 252;
  const scan = useQuery<Scan>({
    queryKey: ["nse-scan", symbols, tier, data.date],
    enabled: !demo && (!automatic || !!localStorage.getItem("arth.nseSymbols")),
    queryFn: async () => {
      const response = await fetch(
        "/api/nse/scan?symbols=" +
          encodeURIComponent(symbols) +
          "&days=" +
          tier,
      );
      const body = await response.json().catch(() => null);
      if (!response.ok || !body?.rows)
        throw Error(body?.error || "NSE unavailable. Retry later.");
      return body;
    },
    retry: false,
    staleTime: 1800000,
    refetchInterval: demo ? false : 1800000,
  });
  const requested = new Set([
    ...data.stocks.map((x) => x.symbol),
    ...symbols.split(","),
  ]);
  const extra = demo
    ? []
    : [
        ...new Set([
          ...Object.keys(positions),
          ...watch,
          ...(threshold ? [tracked] : []),
        ]),
      ].filter((x) => !requested.has(x));
  const batches = Array.from({ length: Math.ceil(extra.length / 10) }, (_, i) =>
    extra.slice(i * 10, i * 10 + 10).join(","),
  );
  const trackedScans = useQueries({
    queries: batches.map((group) => ({
      queryKey: ["tracked", group, data.date],
      queryFn: async () => {
        const response = await fetch(
          "/api/nse/scan?symbols=" + encodeURIComponent(group) + "&days=21",
        );
        if (!response.ok) throw Error();
        return (await response.json()) as Scan;
      },
      staleTime: 1800000,
      refetchInterval: 1800000,
      retry: false,
    })),
    combine: (results) => results.flatMap((x) => x.data?.rows ?? []),
  });
  const merged = React.useMemo(() => {
    const map = new Map(data.stocks.map((s) => [s.symbol, s]));
    if (!demo)
      for (const c of [
        ...(wide.isError ? [] : (wide.data?.rows ?? [])),
        ...trackedScans,
        ...(scan.isError ? [] : (scan.data?.rows ?? [])),
      ]) {
        if (!c.lastBar || c.lastBar.time !== data.date || !c.bars.length)
          continue;
        const ticker = c.listing.symbol,
          prior = map.get(ticker);
        map.set(ticker, {
          name: prior?.name ?? ticker,
          sector: prior?.sector ?? "Other",
          symbol: ticker,
          bse: "",
          lot: c.listing.lot,
          source: "NSE",
          price: c.price,
          change: (c.price / c.bars.at(-1)!.close - 1) * 100,
          bars: [...c.bars, c.lastBar],
          events: c.events,
        });
      }
    return [...map.values()];
  }, [data, scan.data, scan.isError, trackedScans, wide.data, wide.isError]);
  const rows = React.useMemo(
      () => merged.map((x) => analyze(x, p)),
      [merged, p],
    ),
    names = rows.map((x) => x.symbol),
    sectors = ["All", ...new Set(rows.map((s) => s.sector))];
  const ranked = [...rows].sort((a, b) => b.score - a.score),
    plan = allocate(ranked, p),
    spent = plan.reduce((a, x) => a + x.value, 0);
  const current = rows.find((x) => x.symbol === symbol) ?? rows[0],
    chosen = rows.filter((x) => watch.includes(x.symbol));
  const hit =
    threshold > 0 &&
    (rows.find((x) => x.symbol === tracked)?.price ?? 0) >= threshold;
  function nav(i: number) {
    go(i);
    search("");
    show(false);
    window.scrollTo(0, 0);
  }
  function open(s: Row) {
    pick(s.symbol);
    nav(15);
  }
  function star(s: Row) {
    save(
      watch.includes(s.symbol)
        ? watch.filter((x) => x !== s.symbol)
        : [...watch, s.symbol],
    );
  }
  function match(s: Row) {
    return (s.symbol + " " + s.name + " " + s.bse)
      .toLowerCase()
      .includes(query.trim().toLowerCase());
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === "Escape") {
        search("");
        show(false);
      }
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        document.getElementById("search")?.focus();
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  function list(items: Row[], compact = false, score = false) {
    return items.length ? (
      items.map((s) => (
        <div className="row" key={s.symbol}>
          <button onClick={() => open(s)} className="company">
            <Logo s={s} />
            <span>
              {s.symbol}
              <small>{s.name}</small>
            </span>
          </button>
          {!compact && <span className="sector">{s.sector}</span>}
          {score ? (
            <b className="badge">
              {!demo && !s.points ? "—" : s.score + "/100"}
            </b>
          ) : (
            <Spark s={s} />
          )}
          <button className="price" onClick={() => open(s)}>
            {rs(s.price)}
            <Change x={s.change} />
          </button>
          {!compact && (
            <button
              aria-pressed={pilot ? watch.includes(s.symbol) : undefined}
              title="Toggle watchlist"
              onClick={() => star(s)}
            >
              <Star
                size={17}
                fill={watch.includes(s.symbol) ? "#edb949" : "none"}
              />
            </button>
          )}
        </div>
      ))
    ) : (
      <p>No stocks here yet. Try another filter or add a stock from search.</p>
    );
  }
  const movers =
    tab === "Active"
      ? [...rows].sort((a, b) => b.bars.at(-1)!.volume - a.bars.at(-1)!.volume)
      : [...rows].sort(
          (a, b) => (tab === "Gainers" ? 1 : -1) * (b.change - a.change),
        );
  const heat = data.sectorIndices?.length
    ? data.sectorIndices
    : sectors
        .slice(1)
        .map((name) => ({
          name,
          value: mean(
            rows.filter((x) => x.sector === name).map((x) => x.change),
          ),
        }))
        .sort((a, b) => b.value - a.value);
  const presets: Record<string, (s: Row) => boolean> = {
    "All stocks": () => true,
    "Within budget": (s) => s.qty > 0,
    "Low debt": (s) => s.debt! < 0.3,
    "High growth": (s) => s.growth! > 15,
    Dividend: (s) => s.yieldPct! > 2,
    Momentum: (s) => s.momentum > 0.05,
    "Volume breakout": (s) => s.ratio > 1.5,
    "Lower volatility": (s) => s.vol < 23,
    "High ROE": (s) => s.roe! > 20,
    "Low P/E": (s) => s.pe! < 18,
    "Near support": (s) =>
      s.price < Math.min(...s.bars.slice(-20).map((x) => x.low)) * 1.04,
  };
  if (!demo)
    for (const k of [
      "Low debt",
      "High growth",
      "Dividend",
      "High ROE",
      "Low P/E",
    ])
      delete presets[k];
  const selected = ranked.filter(
    (s) =>
      (Object.hasOwn(presets, filter.preset)
        ? presets[filter.preset]
        : presets["All stocks"])(s) &&
      (!filter.price || s.price <= filter.price) &&
      (!demo || !filter.pe || s.pe! <= filter.pe) &&
      s.score >= filter.score &&
      s.rsi >= filter.rsi &&
      (!filter.vol || s.vol <= filter.vol) &&
      (!sectors.includes(filter.sector) ||
        filter.sector === "All" ||
        s.sector === filter.sector),
  );
  function details(s: Row) {
    return (
      <section key={s.symbol}>
        {list([s], true, true)}
        <p>
          NSE {s.symbol} · {s.sector}{" "}
          {demo
            ? " · BSE " + s.bse + " · " + s.cap + " cap"
            : " · " + s.bars.length + " daily bars · price only"}
        </p>
        <div className="stats">
          {Object.entries({
            ...indicators(s, data.indices[0]),
            Signal: s.signal,
            "RSI 14": num(s.rsi),
            "SMA 20": rs(s.sma),
            ...(demo
              ? {
                  "P/E": s.pe,
                  ROE: s.roe + "%",
                  "Debt / equity": s.debt,
                  Growth: s.growth + "%",
                  "Dividend yield": s.yieldPct + "%",
                }
              : {}),
            Volatility: num(s.vol) + "%",
            "Volume / average": num(s.ratio) + "×",
            "20-day return": pct(s.momentum * 100),
            "Avg. volume": Math.round(s.volume).toLocaleString("en-IN"),
          }).map(([k, v]) => (
            <div key={k}>
              <small>{k}</small>
              {v}
            </div>
          ))}
        </div>
        <details>
          <summary>How the score works</summary>
          {!demo && (
            <p>
              {s.points
                ? "Trend " +
                  num(s.points.trend) +
                  " + momentum " +
                  num(s.points.momentum) +
                  " + stability " +
                  num(s.points.stability) +
                  " points. Scores are rounded."
                : "No fit score under current risk, history, liquidity or position filters."}
            </p>
          )}
          {s.parts.map((x) => (
            <p key={x.key}>
              {x.key} · {num(x.value)} × {num(x.weight)}% ={" "}
              {num((x.value * x.weight) / 100)}
            </p>
          ))}
          <p>
            {demo && "Subtract " + num(s.penalty) + " for risk and round."} News
            and sector factors unavailable. Score measures fit, never odds of
            profit.
          </p>
        </details>
        <p>
          {s.price > s.sma ? "Above" : "Below"} its 20-session average. A
          reversal or unexpected event can invalidate this signal. No verified
          news or price target.
        </p>
        <button className="primary" onClick={() => star(s)}>
          {watch.includes(s.symbol) ? "Remove from" : "Add to"} watchlist
        </button>
      </section>
    );
  }
  const update = (v: Partial<typeof defaults>) => profile({ ...p, ...v });
  const stockChoice = (
    <Select label="Company" options={names} v={current.symbol} set={pick} />
  );
  const pilot = React.useContext(PilotContext);
  const [menuX, anchor] = useState(0);
  const menuRef = React.useRef<HTMLElement>(null);
  useEffect(() => {
    if (!pilot || !menu) return;
    const trigger =
      document.querySelector<HTMLButtonElement>(".pilotHeader .more");
    const items = menuRef.current?.querySelectorAll("button");
    items?.[0]?.focus();
    function cycle(e: KeyboardEvent) {
      if (!items || e.key !== "Tab") return;
      const first = items[0],
        last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", cycle);
    return () => {
      document.removeEventListener("keydown", cycle);
      trigger?.focus({ preventScroll: true });
    };
  }, [pilot, menu]);
  const watchPanel = (
    <section>
      <div className="between">
        <h2>My watchlist</h2>
        <button
          className="icon"
          title="Add to watchlist"
          onClick={() => nav(6)}
        >
          <Plus />
        </button>
      </div>
      {list(chosen.slice(0, 5), true)}
      <button className="link center" onClick={() => nav(6)}>
        View watchlist <ArrowRight />
      </button>
    </section>
  );
  const overview = (
    <>
      <div className="indices">
        {data.indices.map((s, i) => (
          <button
            key={s.symbol}
            onClick={() => index(s.symbol)}
            className="index"
            aria-pressed={pilot ? s.symbol === idx : undefined}
          >
            <div>
              <b>{s.symbol}</b>
              <strong>{num(s.price)}</strong>
              <span className={s.change >= 0 ? "up" : "down"}>
                {s.change >= 0 ? <ArrowUpRight /> : <ArrowDownRight />}
                {num(s.price - s.bars.at(-2)!.close)} ({pct(s.change)})
              </span>
            </div>
            <Spark s={s} />
          </button>
        ))}
      </div>
      {pilot && data.breadth && (
        <div className="breadth">
          <b>Market breadth</b>
          <span className="up">
            {data.breadth.advances.toLocaleString("en-IN")} advancing
          </span>
          <div aria-hidden="true">
            {[
              data.breadth.advances,
              data.breadth.unchanged,
              data.breadth.declines,
            ].map((n, i) => (
              <i key={i} style={{ flex: n }} />
            ))}
          </div>
          <span className="down">
            {data.breadth.declines.toLocaleString("en-IN")} declining
          </span>
          <span>
            {data.breadth.unchanged.toLocaleString("en-IN")} unchanged
          </span>
        </div>
      )}
      <div className="dashboard">
        <Plot
          s={data.indices.find((s) => s.symbol === idx) ?? data.indices[0]}
          choices={data.indices.map((x) => x.symbol)}
          choose={index}
        />
        {watchPanel}
        <section>
          <div className="between">
            <h2>
              {demo
                ? "Market movers"
                : pilot
                  ? "Market movers"
                  : "Movers · " + rows.length + " stocks"}
            </h2>
            <button className="link" onClick={() => nav(2)}>
              View all <ChevronRight />
            </button>
          </div>
          {pilot && <small>Across {rows.length} loaded stocks</small>}
          <Tabs
            options={["Gainers", "Losers", "Active"]}
            v={tab}
            set={select}
          />
          {list(
            movers
              .filter(
                (x) =>
                  tab === "Active" ||
                  (tab === "Gainers" ? x.change > 0 : x.change < 0),
              )
              .slice(0, 5),
          )}
        </section>
        <section>
          <div className="between">
            <h2>
              {data.sectorIndices?.length
                ? "Nifty sectors"
                : "Sectors · loaded stocks"}
            </h2>
            <small>1D change</small>
          </div>
          <div className="heat">
            {heat.map((x) => (
              <button
                key={x.name}

                title={
                  data.sectorIndices?.length
                    ? "Nifty " + x.name + " · select to filter related stocks"
                    : x.name
                }
                style={{
                  background:
                    (x.value > 0 ? "#087a59" : "#a9354b") +
                    Math.round(
                      145 + Math.min(105, Math.abs(x.value) * 35),
                    ).toString(16),
                }}
                onClick={() => {
                  screen({
                    ...filter,
                    sector:
                      (
                        {
                          IT: "Technology",
                          Bank: "Banking",
                          Metal: "Metals",
                          FMCG: "Consumer",
                          Pharma: "Healthcare",
                          "Healthcare Index": "Healthcare",
                          "Oil & Gas": "Energy",
                        } as Record<string, string>
                      )[x.name] ?? x.name,
                    price: 0,
                    score: 0,
                    vol: 0,
                    pe: 0,
                    rsi: 0,
                    preset: "All stocks",
                  });
                  nav(3);
                }}
              >
                {x.name}
                <b>{pct(x.value)}</b>
              </button>
            ))}
          </div>
          {(!pilot || !data.breadth) && (
            <p>
              {data.breadth
                ? "NSE breadth · " +
                  data.breadth.advances +
                  " advancing / " +
                  data.breadth.declines +
                  " declining / " +
                  data.breadth.unchanged +
                  " flat"
                : "Loaded stocks · " +
                  rows.filter((s) => s.change > 0).length +
                  " advancing / " +
                  rows.filter((s) => s.change < 0).length +
                  " declining"}
            </p>
          )}
        </section>
        <section>
          <h2>Research ideas</h2>
          {list(ranked.filter((s) => s.eligible).slice(0, 3), false, true)}
        </section>
        <section className={pilot ? "miniPlan" : undefined}>
          {pilot && <Contours />}
          <h2>Portfolio preview</h2>
          <strong>{rs(spent)}</strong>
          <p>
            {plan.length} stocks · {rs(p.budget - spent * (1 + fees))} cash
          </p>
          <button className="link" onClick={() => nav(5)}>
            View allocation <ArrowRight />
          </button>
        </section>
      </div>
    </>
  );
  return (
    <div
      className={"app" + (light ? " light" : "") + (pilot ? " pilot" : "")}
      style={
        pilot ? ({ "--menuX": menuX + "px" } as React.CSSProperties) : undefined
      }
    >
      {menu && (
        <button
          className="shade"
          onClick={() => show(false)}
          aria-label="Close menu"
        />
      )}
      <aside id="siteMenu" ref={menuRef} className={menu ? "show" : ""}>
        <div className="brand">
          <svg width="34" height="34" viewBox="0 0 36 36">
            <path fill="#538cff" d="M1 31 15 4h7L9 31z" />
            <path fill="#21d9ac" d="m14 31 10-20 11 20h-8l-3-7-3 7z" />
          </svg>
          ArthLens
        </div>
        {icons.map((Icon, i) => (
          <React.Fragment key={i}>
            {[0, 5, 10, 13].includes(i) && (
              <h4>
                {i === 0
                  ? "Overview"
                  : i === 5
                    ? "My workspace"
                    : i === 10
                      ? "Insights"
                      : "Preferences"}
              </h4>
            )}
            <button
              className={page === i ? "active" : ""}
              onClick={() => nav(i)}
            >
              <Icon />
              {pages[i]}
              {i === 11 && <span className="ai">AI</span>}
            </button>
          </React.Fragment>
        ))}
        <div className="user">
          <span>AL</span>
          <div>
            {who() ? "Signed in" : "Guest investor"}
            <small>{who() ? "Database workspace" : "Browser workspace"}</small>
          </div>
        </div>
      </aside>
      <main>
        {pilot ? (
          <PreviewHeader
            menu={menu}
            page={page}
            nav={nav}
            show={() => {
              anchor(
                document
                  .querySelector(".pilotHeader .more")
                  ?.getBoundingClientRect().left ?? 0,
              );
              show(true);
            }}
            light={light}
            theme={theme}
            hit={hit}
            rows={rows}
            open={open}
            scan={(ticker) => {
              const next = [...new Set([ticker, ...symbols.split(",")])]
                .slice(0, 10)
                .join(",");
              localStorage.setItem("arth.nseSymbols", next);
              setSymbols(next);
              setAutomatic(false);
              setSource("Free NSE");
              nav(1);
            }}
          />
        ) : (
          <header>
            <button
              className="mobile"
              aria-label="Menu"
              onClick={() => show(true)}
            >
              <Menu />
            </button>
            {page === 17 || privateFinder ? (
              <button className="link" onClick={() => nav(0)}>
                Back to dashboard
              </button>
            ) : (
              <div className="search">
                <Search />
                <input
                  id="search"
                  placeholder={
                    demo ? "Search demo stocks" : "Search loaded NSE stocks"
                  }
                  value={query}
                  onChange={(e) => search(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && rows.find(match))
                      open(rows.find(match)!);
                  }}
                />
                <kbd>Ctrl K</kbd>
                {query && (
                  <section>
                    {list(rows.filter(match).slice(0, 6), true)}
                    {!demo &&
                      !rows.some(match) &&
                      /^[a-zA-Z0-9][a-zA-Z0-9&.-]{0,19}$/.test(
                        query.trim(),
                      ) && (
                        <button
                          className="link"
                          onClick={() => {
                            const next = [
                              query.trim().toUpperCase(),
                              ...symbols.split(","),
                            ]
                              .slice(0, 10)
                              .join(",");
                            localStorage.setItem("arth.nseSymbols", next);
                            setSymbols(next);
                            setAutomatic(false);
                            setSource("Free NSE");
                            nav(1);
                          }}
                        >
                          Scan {query.toUpperCase()} on NSE
                        </button>
                      )}
                  </section>
                )}
              </div>
            )}
            <div className="actions flex gap-5 items-center">
              <button
                className="demo"
                onClick={() =>
                  demo
                    ? location.assign("/")
                    : page === 17
                      ? (setSource(
                          who()?.provider ? "Upstox · NSE & BSE" : "Free NSE",
                        ),
                        nav(1))
                      : (setSource("Free NSE"), nav(1))
                }
              >
                {page === 17
                  ? "Find My Stocks"
                  : demo
                    ? "Exit demo"
                    : "Free NSE"}
              </button>
              <button className="link" onClick={() => nav(14)}>
                {who() ? "Account" : "Sign in"}
              </button>
              <Sync />
              <button onClick={() => theme(!light)} title="Toggle theme">
                {light ? <Moon /> : <Sun />}
              </button>
              <button title="Alerts" onClick={() => nav(13)}>
                <Bell color={hit ? "#ffb454" : undefined} />
              </button>
            </div>
          </header>
        )}
        <article>
          <div className="between heading">
            <div>
              <h1>
                {page === 0
                  ? "Market dashboard"
                  : page === 15
                    ? current.name
                    : pages[page]}
              </h1>
              <small>
                {pilot && (page === 0 || source === "Free NSE") ? (
                  <>
                    <span className="eod">NSE</span> Market close ·{" "}
                    {new Date(data.date + "T00:00:00Z").toLocaleDateString(
                      "en-GB",
                      {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                        timeZone: "UTC",
                      },
                    )}
                  </>
                ) : page === 17 || privateFinder ? (
                  page === 1 && source === "Free NSE" ? (
                    "NSE India · End of day"
                  ) : page === 1 && source === "Import files" ? (
                    "Local files · End of day"
                  ) : (
                    "Personal data connection"
                  )
                ) : (
                  <>
                    <CalendarDays />
                    {data.date} · IST{" "}
                    <span className="sample"> · {data.mode}</span>
                  </>
                )}
              </small>
            </div>
            {page !== 1 && page !== 17 && (
              <button className="primary" onClick={() => nav(1)}>
                {pilot ? (
                  <>
                    Find stocks <ArrowRight />
                  </>
                ) : (
                  <>
                    <ScanSearch /> Find My Stocks
                  </>
                )}
              </button>
            )}
          </div>
          <motion.div
            key={page}
            initial={pilot ? false : { opacity: 0.4 }}
            animate={{ opacity: 1 }}
            className="stack"
          >
            {!demo && !!data.missing?.length && (
              <small role="status">
                Unavailable this close · {data.missing.join(", ")}
              </small>
            )}
            {page === 17 && <Markets />}
            {page === 0 && overview}
            {page === 1 && demo && (
              <div className="sourceTabs">
                <Tabs
                  options={
                    demo
                      ? ["Sample scan", "Demo rankings"]
                      : ["Free NSE", "Import files", "Upstox · NSE & BSE"]
                  }
                  v={source}
                  set={setSource}
                />
              </div>
            )}
            {page === 1 && source !== "Demo rankings" && (
              <Finder
                source={source}
                setSource={setSource}
                p={p}
                update={update}
                stocks={data.stocks}
                nav={nav}
                sample={!privateFinder}
                free={source === "Free NSE"}
                symbols={symbols}
                setSymbols={setSymbols}
                automatic={automatic}
                setAutomatic={setAutomatic}
                wide={wide}
                nseResult={scan}
                files={source === "Import files"}
                book={book}
                setBook={setBook}
              />
            )}
            {page === 1 && source === "Demo rankings" && (
              <>
                <section>
                  <h2>Investment preferences</h2>
                  <div className="forms">
                    <Field
                      label="Budget ₹"
                      v={p.budget}
                      set={(budget) => update({ budget })}
                    />
                    <Field
                      label="Trading sessions"
                      min={1}
                      v={p.days}
                      set={(days) => update({ days: Math.floor(days) })}
                    />
                    <Select
                      label="Risk appetite"
                      v={risks[p.risk]}
                      options={risks}
                      set={(x) => update({ risk: risks.indexOf(x) })}
                    />
                    <Select
                      label="Objective"
                      options={[
                        "Consistent growth",
                        "Capital preservation",
                        "Short-term opportunities",
                        "Swing trading",
                        "Dividend income",
                        "Long-term wealth",
                        "Undervalued stocks",
                      ]}
                      v={p.goal}
                      set={(goal) => update({ goal })}
                    />
                  </div>
                  <details>
                    <summary>Allocation, sectors and liquidity</summary>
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
                      <Select
                        label="Preferred sector"
                        options={sectors}
                        v={p.sector}
                        set={(sector) => update({ sector })}
                      />
                      <Select
                        label="Capitalisation"
                        options={["All", "Large", "Mid", "Small"]}
                        v={p.cap}
                        set={(cap) => update({ cap })}
                      />
                      <Select
                        label="Exchange · all dual listed"
                        options={["Both", "NSE", "BSE"]}
                        v={p.venue}
                        set={(venue) => update({ venue })}
                      />
                      <label>
                        Exclude sectors
                        <input
                          value={p.exclude}
                          onChange={(e) => update({ exclude: e.target.value })}
                        />
                      </label>
                      <label>
                        Existing tickers
                        <input
                          value={p.existing}
                          onChange={(e) => update({ existing: e.target.value })}
                        />
                      </label>
                    </div>
                  </details>
                  <p>
                    Scores update as you type. Use 5 sessions for a week or 252
                    for a year. Separate exclusions with commas.
                  </p>
                  <button className="primary" onClick={() => nav(5)}>
                    Build portfolio <ArrowRight />
                  </button>
                </section>
                <section>
                  <h2>Ranked research matches</h2>
                  <p>
                    Suitability points out of 100. Open a company for the
                    calculation. Forecasts withheld.
                  </p>
                  {!plan.length && (
                    <p>
                      Wait for Better Opportunity · Hold cash under these
                      constraints.
                    </p>
                  )}
                  {ranked
                    .filter((s) => s.eligible && s.score >= 45)
                    .map((s) => (
                      <div key={s.symbol}>
                        {list([s], false, true)}
                        <small>
                          {s.signal} · up to {s.qty} shares ·{" "}
                          {rs(s.qty * s.price)} + {rs(s.qty * s.price * fees)}{" "}
                          fees · ±{num(s.stress * 100)}% stress scenario
                        </small>
                      </div>
                    ))}
                </section>
                <Planner />
              </>
            )}
            {page === 2 && (
              <section>
                <h2>
                  {demo
                    ? "All demo listings"
                    : "NSE · " + rows.length + " tracked listings"}
                </h2>
                {list(movers)}
              </section>
            )}
            {page === 3 && (
              <section>
                <div className="forms">
                  <Select
                    label="Preset"
                    options={Object.keys(presets)}
                    v={
                      Object.hasOwn(presets, filter.preset)
                        ? filter.preset
                        : "All stocks"
                    }
                    set={(preset) => screen({ ...filter, preset })}
                  />
                  <Select
                    label="Sector"
                    options={sectors}
                    v={sectors.includes(filter.sector) ? filter.sector : "All"}
                    set={(sector) => screen({ ...filter, sector })}
                  />
                  {(["price", "pe", "score", "rsi", "vol"] as const).map(
                    (key, i) =>
                      !demo && key === "pe" ? null : (
                        <Field
                          key={key}
                          label={
                            [
                              "Max price",
                              "Max P/E",
                              "Min score",
                              "Min RSI",
                              "Max volatility %",
                            ][i]
                          }
                          v={filter[key]}
                          set={(x) => screen({ ...filter, [key]: x })}
                        />
                      ),
                  )}
                </div>
                <p>Filters saved on this device · 0 disables a filter</p>
                {list(selected, false, true)}
              </section>
            )}
            {page === 4 && (
              <>
                <div className="forms">
                  {stockChoice}
                  <Select
                    label="Compare with"
                    options={names}
                    v={names.includes(peer) ? peer : names.at(-1)!}
                    set={compare}
                  />
                </div>
                <div className="split">
                  {details(current)}
                  {details(rows.find((x) => x.symbol === peer) ?? rows.at(-1)!)}
                </div>
              </>
            )}
            {page === 5 && (
              <section>
                <div className="between">
                  <h2>Hypothetical allocation</h2>
                  <Select
                    options={[
                      "Equal weight",
                      "Inverse volatility",
                      "Risk adjusted",
                    ]}
                    v={p.method}
                    set={(method) => update({ method })}
                  />
                </div>
                <p>
                  {rs(p.budget)} · {risks[p.risk]} · {p.days} sessions · one
                  stock per sector
                  {!demo &&
                    " · based on all loaded NSE stocks with sufficient history"}
                </p>
                {!plan.length && (
                  <p>Hold cash. No whole-share allocation fits.</p>
                )}
                {plan.map((s) => (
                  <div key={s.symbol}>
                    {list([s], false, true)}
                    <p>
                      {s.units} shares × {rs(s.price)} = {rs(s.value)} ·{" "}
                      {num((100 * s.value) / p.budget)}% · {s.signal}
                    </p>
                  </div>
                ))}
                <h2>Cash remaining · {rs(p.budget - spent * (1 + fees))}</h2>
                <p>
                  Entry fees {rs(spent * fees)} · Stressed decline{" "}
                  {rs(
                    plan.reduce(
                      (a, s) => a + s.value * (s.stress + 2 * fees),
                      0,
                    ),
                  )}{" "}
                  · Annual volatility{" "}
                  {portfolioVolatility(plan, p.budget)?.toFixed(2) ??
                    "Unavailable"}
                  %
                </p>
                <p>
                  {demo
                    ? "Stress assumes two standard deviations scaled to at most one year plus fees."
                    : "Stress uses historical downside over your review period plus illustrative fees. Only stocks meeting the price and risk screen qualify."}{" "}
                  Losses may exceed this.
                </p>
              </section>
            )}
            {page === 6 && (
              <section>
                <h2>Saved companies</h2>
                {watch
                  .filter((x) => !names.includes(x))
                  .map((x) => (
                    <p key={x}>
                      {x} · Unavailable in current selection{" "}
                      <button
                        onClick={() => save(watch.filter((y) => x !== y))}
                      >
                        Remove
                      </button>
                    </p>
                  ))}
                {list(chosen)}
                <h2>Add companies</h2>
                {list(rows.filter((x) => !watch.includes(x.symbol)))}
              </section>
            )}
            {!demo && [7, 8].includes(page) && (
              <>
                {stockChoice}
                {page === 7 ? (
                  <RiskReview s={current} days={p.days} />
                ) : (
                  <HistoryReview
                    key={current.symbol}
                    s={current}
                    index={data.indices[0]}
                  />
                )}
              </>
            )}
            {demo && (page === 7 || page === 8) && (
              <section>
                {stockChoice}
                <Lab key={page} forecast={page === 7} s={current} />
              </section>
            )}
            {page === 9 &&
              (demo ? (
                <Practice rows={rows} />
              ) : (
                <Holdings
                  stocks={rows}
                  positions={positions}
                  save={savePositions}
                />
              ))}
            {!demo && page === 10 && <Events stocks={rows} />}
            {demo && page === 10 && (
              <section>
                <h2>No verified announcements available</h2>
                <p>
                  News, corporate actions, institutional flows, IPOs and
                  earnings calendars need a licensed feed. Sentiment is excluded
                  from scores.
                </p>
              </section>
            )}
            {page === 11 && (
              <Assistant
                key={data.date}
                rows={rows}
                current={current}
                invested={spent}
              />
            )}
            {page === 12 && (
              <>
                <Planner />
                <section>
                  <h2>Research basics</h2>
                  <p>
                    RSI compares recent gains with losses. A high reading alone
                    cannot predict a reversal.
                  </p>
                  <p>
                    Volatility measures how widely returns vary. Drawdown
                    measures the fall from a previous peak.
                  </p>
                  <p>
                    P/E compares price with earnings per share. Lower prices
                    alone do not imply better value.
                  </p>
                </section>
              </>
            )}
            {page === 13 && (
              <section>
                <h2>In-app price check</h2>
                <div className="forms">
                  <Select
                    label="Company"
                    options={names}
                    v={tracked}
                    set={track}
                  />
                  <Field
                    label="Alert at or above ₹"
                    v={threshold}
                    set={alert}
                  />
                </div>
                <p>
                  {!threshold
                    ? "Disabled"
                    : !names.includes(tracked)
                      ? "Stock unavailable"
                      : hit
                        ? "Threshold reached"
                        : "Below threshold"}{" "}
                  ·{" "}
                  {demo
                    ? "Demo snapshot"
                    : "NSE close " +
                      data.date +
                      " · checked while the app is open"}
                </p>
                <button className="link" onClick={() => alert(0)}>
                  Disable
                </button>
              </section>
            )}
            {page === 14 && <Account />}
            {page === 14 && (
              <section>
                <h2>Workspace</h2>
                <p>
                  {demo
                    ? "Demo uses generated prices and paper trades."
                    : "NSE India · Free end-of-day research. Holdings are entered manually. Model testing, strategy simulations and virtual orders are isolated in the optional demo."}
                </p>
                <a className="link" href={demo ? "/" : "/?mode=demo"}>
                  {demo ? "Open NSE workspace" : "Open separate synthetic demo"}
                </a>
                <h2>Guest data</h2>
                <p>
                  Guest preferences and simulated trades are stored in this
                  browser. Clearing them leaves registered accounts intact.
                  Model runs stay on the local server.
                </p>
                <button className="link" onClick={() => nav(16)}>
                  System status
                </button>
                <p />
                <button
                  className="down"
                  onClick={() => {
                    if (
                      confirm(
                        "Erase ArthLens browser data including all paper trades?",
                      )
                    ) {
                      Object.keys(localStorage)
                        .filter((k) => k.startsWith("arth."))
                        .forEach((k) => localStorage.removeItem(k));
                      location.reload();
                    }
                  }}
                >
                  Erase guest data
                </button>
              </section>
            )}
            {page === 15 && (
              <>
                <Plot s={current} />
                {details(current)}
                <button className="link" onClick={() => nav(7)}>
                  {demo ? "Inspect model tests" : "Review historical ranges"}{" "}
                  <ArrowRight />
                </button>
              </>
            )}
            {page === 16 && (
              <section>
                <h2>Local service snapshot</h2>
                <p>
                  Market API connected · {rows.length} companies · {data.mode} ·{" "}
                  {data.date} · {current.symbol} has {current.bars.length}{" "}
                  observations
                </p>
                <button className="link" onClick={() => nav(7)}>
                  {demo ? "Model performance" : "Risk ranges"}
                </button>
              </section>
            )}
          </motion.div>
          {!demo || page === 17 || privateFinder ? (
            <footer>
              Private educational research · NSE India · End-of-day data may
              lag. No investment advice, redistribution or order placement.
            </footer>
          ) : (
            <footer>
              Educational simulation · Synthetic prices and financials · No
              trading or investment advice. Historical results cannot guarantee
              future returns. Capital can be lost. No real orders.
            </footer>
          )}
        </article>
      </main>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={new QueryClient()}>
    <App />
  </QueryClientProvider>,
);
