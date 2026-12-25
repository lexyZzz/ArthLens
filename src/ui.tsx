import { createContext, useContext, useId } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { useState, useRef, useEffect } from "react";
import {
  AreaChart,
  Area,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  CartesianGrid,
  LineChart,
  Line,
} from "recharts";
import {
  createChart,
  CandlestickSeries,
  HistogramSeries,
  LineSeries,
  ColorType,
} from "lightweight-charts";
import {
  ChartCandlestick,
  ChartNoAxesCombined,
  ChevronDown,
} from "lucide-react";
import type { Stock } from "../server/data";
import { mean } from "../server/sim";
export const PilotContext = createContext(false);
export const num = (x: number) =>
    x.toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }),
  rs = (x: number) => "₹" + num(x),
  pct = (x: number) => (x > 0 ? "+" : "") + num(x) + "%";
export function Change({ x }: { x: number }) {
  return <span className={x >= 0 ? "up" : "down"}>{pct(x)}</span>;
}
export function Logo({ s }: { s: Stock }) {
  const [color, label] = (
    {
      RELIANCE: ["#bf8b3b", "◕"],
      TCS: ["#b63687", "tcs"],
      HDFCBANK: ["#e22e3b", "▣"],
      INFY: ["#0874ba", "Infy"],
      ITC: ["#2653a5", "▲"],
      SBIN: ["#10a7db", "⚿"],
      BHARTIARTL: ["#ed2331", "a"],
      INDHOTEL: ["#9b712b", "IH"],
      TATASTEEL: ["#1155be", "T"],
    } as Record<string, string[]>
  )[s.symbol] || ["#455fb9", s.symbol.slice(0, 2)];
  return (
    <span
      className="logo"
      style={{ color, fontSize: label.length === 1 ? 24 : 13 }}
    >
      {label}
    </span>
  );
}
export function Spark({ s }: { s: Stock }) {
  let a = s.bars.slice(-38).map((b) => b.close),
    lo = Math.min(...a),
    hi = Math.max(...a),
    color = s.change >= 0 ? "#22d6a0" : "#ff697d";
  const points = a
    .map(
      (x, i) => (i * 100) / 37 + "," + (37 - (34 * (x - lo)) / (hi - lo || 1)),
    )
    .join(" ");
  const id = useId();
  return (
    <svg className="spark" viewBox="0 0 100 45" preserveAspectRatio="none">
      <defs>
        <linearGradient id={id} x2="0" y2="1">
          <stop stopColor={color} stopOpacity=".27" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon
        points={"0,45 " + points + " 100,45"}
        fill={"url(#" + id + ")"}
      />
      <polyline
        points={points}
        fill="none"
        stroke={color}
        strokeWidth="1.7"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
export function Select({
  v,
  set,
  options,
  label,
}: {
  v: string;
  set: (s: string) => void;
  options: string[];
  label?: string;
}) {
  return (
    <label>
      {label}
      <span className="select">
        <select
          aria-label={label || v}
          value={v}
          onChange={(e) => set(e.target.value)}
        >
          {options.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
        <ChevronDown size={14} />
      </span>
    </label>
  );
}
export function Field({
  label,
  v,
  set,
  min = 0,
  max = 1e12,
}: {
  label: string;
  v: number;
  set: (x: number) => void;
  min?: number;
  max?: number;
}) {
  return (
    <label>
      {label}
      <input
        type="number"
        min={min}
        max={max}
        value={v || ""}
        placeholder="0"
        onChange={(e) => set(Math.min(max, Math.max(min, +e.target.value)))}
      />
    </label>
  );
}
export function Tabs({
  options,
  v,
  set,
}: {
  options: string[];
  v: string;
  set: (s: string) => void;
}) {
  const pilot = useContext(PilotContext),
    id = useId(),
    reduce = useReducedMotion();
  return (
    <div className="tabs">
      {options.map((o) => (
        <button
          key={o}
          aria-pressed={pilot ? v === o : undefined}
          onClick={() => set(o)}
          className={v === o ? "active" : ""}
        >
          {pilot && v === o && (
            <motion.span
              aria-hidden
              className="glide"
              layoutId={reduce ? undefined : id}
              transition={{ type: "spring", stiffness: 490, damping: 38 }}
            />
          )}
          {o}
        </button>
      ))}
    </div>
  );
}
export function Candles({
  bars,
  overlay,
}: {
  bars: Stock["bars"];
  overlay: boolean;
}) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const chart = createChart(el.current!, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: "#8493ab",
      },
      grid: {
        vertLines: { visible: false },
        horzLines: { color: "#8999bf22" },
      },
    });
    chart.addSeries(CandlestickSeries).setData(bars);
    if (bars.some((b) => b.volume > 0)) {
      const volume = chart.addSeries(HistogramSeries, {
        priceScaleId: "vol",
        color: "#588cf978",
      });
      volume
        .priceScale()
        .applyOptions({ scaleMargins: { top: 0.84, bottom: 0 } });
      volume.setData(bars.map((b) => ({ time: b.time, value: b.volume })));
    }
    if (overlay)
      chart.addSeries(LineSeries, { color: "#6394ff", lineWidth: 2 }).setData(
        bars.slice(19).map((b, i) => ({
          time: b.time,
          value: mean(bars.slice(i, i + 20).map((x) => x.close)),
        })),
      );
    chart.timeScale().fitContent();
    return () => chart.remove();
  }, [bars, overlay]);
  return <div ref={el} className="plot" />;
}
export function Plot({
  s,
  choices,
  choose,
}: {
  s: Stock;
  choices?: string[];
  choose?: (x: string) => void;
}) {
  const pilot = useContext(PilotContext);
  const [range, set] = useState("6M"),
    [candles, flip] = useState(false),
    [overlay, toggle] = useState(false);
  const bars = s.bars.slice(
    -({ "1M": 21, "3M": 63, "6M": 126, "1Y": 252, Max: 800 }[range] || 126),
  );
  const diff = s.price - s.bars.at(-2)!.close;
  return (
    <section className="plotcard">
      <div className="between">
        <h2>{choices ? "Market overview" : "Price history"}</h2>
        <div className="flex items-center gap-2">
          {choices && <Select options={choices} v={s.symbol} set={choose!} />}
          <button
            className="icon"
            title="Switch chart type"
            onClick={() => flip(!candles)}
          >
            {candles ? <ChartNoAxesCombined /> : <ChartCandlestick />}
          </button>
        </div>
      </div>
      <div className="between plothead">
        <div>
          <strong>{num(s.price)}</strong>{" "}
          <span className={diff >= 0 ? "up" : "down"}>
            {diff >= 0 ? "+" : ""}
            {num(diff)} ({pct(s.change)})
          </span>{" "}
          <small>1D</small>
        </div>
        <Tabs
          options={[
            "1M",
            "3M",
            "6M",
            ...(s.bars.length > 220 ? ["1Y"] : []),
            "Max",
          ]}
          v={range}
          set={set}
        />
      </div>
      {candles ? (
        <>
          <label>
            <input
              type="checkbox"
              checked={overlay}
              onChange={() => toggle(!overlay)}
            />{" "}
            SMA 20
          </label>
          <Candles bars={bars} overlay={overlay} />
        </>
      ) : (
        <div className="plot">
          <ResponsiveContainer>
            <AreaChart
              data={bars}
              margin={{ top: 10, right: 15, left: 0, bottom: 0 }}
            >
              <defs>
                <linearGradient id="fill" x2="0" y2="1">
                  <stop
                    stopColor={pilot ? "var(--chart)" : "#19dca6"}
                    stopOpacity=".32"
                  />
                  <stop
                    offset="1"
                    stopColor={pilot ? "var(--chart)" : "#19dca6"}
                    stopOpacity=".01"
                  />
                </linearGradient>
              </defs>
              <CartesianGrid
                vertical={false}
                stroke="var(--border)"
                strokeDasharray="4 4"
              />
              <XAxis
                dataKey="time"
                axisLine={false}
                tickLine={false}
                minTickGap={32}
                dy={8}
                tickFormatter={(x) =>
                  new Date(x).toLocaleDateString("en-GB", {
                    month: "short",
                    ...(range === "Max"
                      ? { year: "2-digit" }
                      : { day: "numeric" }),
                  })
                }
              />
              <YAxis
                width={58}
                axisLine={false}
                tickLine={false}
                domain={["auto", "auto"]}
                tickFormatter={(x) => x.toLocaleString("en-IN")}
              />
              <Tooltip
                contentStyle={{
                  background: "var(--bg)",
                  border: "1px solid var(--border)",
                  borderRadius: 8,
                }}
                formatter={(x) => num(Number(x))}
              />
              <Area
                dataKey="close"
                stroke={pilot ? "var(--chart)" : "#1ed9a5"}
                strokeWidth={2.3}
                fill="url(#fill)"
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
export function Equity({ data }: { data: any[] }) {
  return (
    <div className="plot">
      <ResponsiveContainer>
        <LineChart data={data}>
          <XAxis dataKey="time" minTickGap={40} />
          <YAxis domain={["auto", "auto"]} />
          <Tooltip
            contentStyle={{ background: "var(--bg)" }}
            formatter={(x) => rs(Number(x))}
          />
          {["value", "index", "hold"].map((key, i) => (
            <Line
              key={key}
              dataKey={key}
              stroke={["#20cfa0", "#659aff", "#e7a955"][i]}
              dot={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
