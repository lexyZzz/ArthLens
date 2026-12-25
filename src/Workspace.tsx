import { useState } from "react";
import { rs } from "./ui";
export function Metrics({ values }: { values: [string, string | number][] }) {
  return (
    <div className="metrics">
      {values.map(([name, value], i) => (
        <div key={i}>
          <small>{name}</small>
          <strong>{value}</strong>
        </div>
      ))}
    </div>
  );
}
const colors = [
  "var(--chart)",
  "#26bd99",
  "#b58bf3",
  "#f0a754",
  "#de7285",
  "#68c6ec",
];
export function Allocation({
  budget,
  invested,
  items,
  fees,
}: {
  budget: number;
  invested: number;
  fees: number;
  items: { symbol: string; value: number }[];
}) {
  const [focus, set] = useState<number | null>(null);
  const parts = [
    ...items.map((s, i) => ({ ...s, color: colors[i % colors.length] })),
    { symbol: "Entry fees", value: fees, color: "var(--muted)" },
    {
      symbol: "Cash",
      value: Math.max(0, budget - invested - fees),
      color: "var(--border)",
    },
  ];
  let end = 0;
  const stops = parts.map(({ value, color }) => {
    const start = end;
    end += budget ? (100 * value) / budget : 0;
    return color + " " + start + "% " + end + "%";
  });
  const active = focus === null ? undefined : parts[focus];
  return (
    <section className="breakdown">
      <h2>Budget breakdown</h2>
      <div
        className="allocationRing"
        style={{ background: "conic-gradient(" + stops.join(",") + ")" }}
      >
        <div>
          <small>{active?.symbol ?? "Allocated"}</small>
          <strong>
            {budget
              ? ((100 * (active?.value ?? invested)) / budget).toFixed(1)
              : 0}
            %
          </strong>
        </div>
      </div>
      {parts.map(({ symbol, color, value }, i) => (
        <div
          className="legendRow"
          key={symbol}
          tabIndex={0}
          onFocus={() => set(i)}
          onBlur={() => set(null)}
          onMouseEnter={() => set(i)}
          onMouseLeave={() => set(null)}
        >
          <i style={{ background: color }} />
          {symbol}
          <b>{rs(value)}</b>
        </div>
      ))}
    </section>
  );
}
const lessons = [
  [
    "What does RSI measure?",
    "The relative strength index compares recent gains with losses. A high reading alone cannot predict a reversal.",
  ],
  [
    "How volatile is a stock?",
    "Volatility measures how widely returns vary. Large moves in either direction increase volatility.",
  ],
  [
    "What is a drawdown?",
    "A drawdown is a fall from a previous peak. A move from ₹100 to ₹80 is a 20% drawdown.",
  ],
  [
    "How do I read P/E?",
    "Divide the share price by earnings per share. A lower ratio alone does not imply better value.",
  ],
  [
    "How should I read risk ranges?",
    "ArthLens looks at earlier periods of the same length. The highs and lows can occur in either order, and losses can exceed historical estimates.",
  ],
];
export function Guide() {
  return (
    <section className="guide">
      <h2>Research basics</h2>
      {lessons.map(([q, a], i) => (
        <details key={q} open={i === 0}>
          <summary>{q}</summary>
          <p>{a}</p>
        </details>
      ))}
    </section>
  );
}
