import { useState, useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import { Candles, Change, rs } from "./ui";
import type { Instrument, quoteRows } from "../server/upstox";
import type { Stock } from "../server/data";
type Session = {
  email: string;
  id: string;
  state: Record<string, unknown>;
  revision: number;
  provider: boolean;
};
let account: Session | null = null;
let saving = Promise.resolve(),
  status = "",
  failed = false,
  pending = 0;
const observers = new Set<() => void>();
function notify(value: string) {
  status = value;
  observers.forEach((fn) => fn());
}
function subscribe(fn: () => void) {
  observers.add(fn);
  return () => {
    observers.delete(fn);
  };
}
export function who() {
  return account;
}
export async function bootstrap() {
  const r = await fetch("/api/account/session", { cache: "no-store" });
  if (!r.ok) throw Error();
  account = await r.json();
  return true;
}
function write(path: string, body: object, method = "POST") {
  return fetch("/api/account/" + path, {
    method,
    headers: { "Content-Type": "application/json", "X-ArthLens": "1" },
    body: JSON.stringify(body),
  });
}
const changes = new BroadcastChannel("arthlens-session");
changes.onmessage = () => {
  failed = false;
  pending = 0;
  location.reload();
};
window.addEventListener("beforeunload", (e) => {
  if (pending || failed) e.preventDefault();
});
window.addEventListener("pageshow", (e) => {
  if (e.persisted) location.reload();
});
export function local<T>(key: string, init: T): [T, (x: T) => void] {
  const [v, set] = useState<T>(
    () =>
      (account
        ? account.state[key]
        : JSON.parse(localStorage.getItem("arth." + key) ?? "null")) ?? init,
  );
  return [
    v,
    (x) => {
      if (!account) localStorage.setItem("arth." + key, JSON.stringify(x));
      else {
        if (failed) return;
        const user = account;
        user.state = { ...user.state, [key]: x };
        const state = user.state;
        pending++;
        notify("Saving…");
        saving = saving
          .then(async () => {
            if (failed) return;
            const r = await write(
              "state",
              { id: user.id, revision: user.revision, state },
              "PUT",
            );
            if (!r.ok) throw Error();
            user.revision++;
          })
          .catch(() => {
            failed = true;
            notify(
              "Save failed. Check your session or changes in another tab. Reload to discard unsaved edits.",
            );
          })
          .finally(() => {
            pending--;
            if (!pending && !failed) notify("Saved");
          });
      }
      set(x);
    },
  ];
}
export function Sync() {
  const message = useSyncExternalStore(subscribe, () => status);
  return (
    <small role="status" className={failed ? "syncError" : ""}>
      {message}
      {failed && (
        <button
          onClick={() => {
            failed = false;
            location.reload();
          }}
        >
          {" "}
          Reload
        </button>
      )}
    </small>
  );
}
export function Account() {
  const [mode, set] = useState("login"),
    [error, report] = useState(""),
    [busy, wait] = useState(false);
  async function submit(action: string, body: object) {
    wait(true);
    report("");
    try {
      await saving;
      const r = await write(action, body);
      if (r.ok) {
        changes.postMessage("changed");
        failed = false;
        location.reload();
        return;
      }
      report(
        r.status === 429
          ? "Too many attempts. Try later."
          : r.status === 409
            ? "Registration unavailable for this address."
            : "Check your email and password and try again.",
      );
    } catch {
      report("Account service unavailable.");
    } finally {
      wait(false);
    }
  }
  if (account)
    return (
      <section>
        <h2>{account.email}</h2>
        <p>
          Preferences, watchlists and paper trades sync to your private
          workspace. Only your latest login stays active.
        </p>
        <p>
          Account ID <code>{account.id}</code>
        </p>
        <button
          className="primary"
          disabled={busy}
          onClick={() => submit("logout", {})}
        >
          Sign out
        </button>
        <details>
          <summary>Delete account</summary>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (
                confirm("Permanently delete this account and its saved data?")
              )
                submit("delete", {
                  password: new FormData(e.currentTarget).get("password"),
                });
            }}
          >
            <input
              type="password"
              required
              name="password"
              autoComplete="current-password"
              placeholder="Confirm password"
            />
            <button className="down" disabled={busy}>
              Delete account and saved data
            </button>
          </form>
        </details>
        <p role="alert">{error}</p>
      </section>
    );
  return (
    <section>
      <h2>{mode === "login" ? "Sign in" : "Create account"}</h2>
      <p>
        Guest data stays on this browser. Accounts start with a separate
        workspace. Email verification and recovery are unavailable.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit(mode, Object.fromEntries(new FormData(e.currentTarget)));
        }}
      >
        <div className="forms">
          <label>
            Email
            <input
              name="email"
              type="email"
              autoComplete="email"
              required
              maxLength={254}
            />
          </label>
          <label>
            Password · 12–128 characters
            <input
              name="password"
              type="password"
              autoComplete={
                mode === "login" ? "current-password" : "new-password"
              }
              minLength={12}
              maxLength={128}
              required
            />
          </label>
        </div>
        <div className="flex flex-wrap gap-4">
          <button disabled={busy} className="primary">
            {mode === "login" ? "Sign in" : "Register"}
          </button>
          <button
            className="link"
            type="button"
            onClick={() => {
              set(mode === "login" ? "register" : "login");
              report("");
            }}
          >
            {mode === "login"
              ? "Create account"
              : "Already registered? Sign in"}
          </button>
        </div>
      </form>
      <p role="alert">{error}</p>
    </section>
  );
}
export async function read<T>(path: string): Promise<T> {
  const r = await fetch("/api/upstox/" + path, { cache: "no-store" });
  if (!r.ok)
    throw Error(
      (await r.json().catch(() => null))?.error ||
        "Data unavailable. Check your session and provider settings.",
    );
  return r.json();
}
function HistoryStats({ bars }: { bars: Stock["bars"] }) {
  if (bars.length < 2) return null;
  const sample = bars.slice(-253);
  const returns = sample.slice(1).map((b, i) => b.close / sample[i].close - 1);
  const mean = returns.reduce((x, y) => x + y, 0) / returns.length;
  let peak = sample[0].close;
  const drawdown = Math.min(
    ...sample.map((b) => {
      peak = Math.max(peak, b.close);
      return b.close / peak - 1;
    }),
  );
  const volatility = Math.sqrt(
    (252 * returns.reduce((x, y) => x + (y - mean) ** 2, 0)) / returns.length,
  );
  return (
    <>
      <p>
        Historical observations · {returns.length} daily changes · Price only
      </p>
      <div className="stats">
        <div>
          <small>Period return</small>
          <Change x={(sample.at(-1)!.close / sample[0].close - 1) * 100} />
        </div>
        <div>
          <small>Max drawdown</small>
          <Change x={drawdown * 100} />
        </div>
        <div>
          <small>Annualised volatility</small>
          {returns.length >= 20
            ? (volatility * 100).toFixed(2) + "%"
            : "Insufficient data"}
        </div>
      </div>
    </>
  );
}
function Quotes({ item }: { item: Instrument }) {
  const [exchange, select] = useState(item.listings[0].exchange);
  const quotes = useQuery({
    queryKey: ["quotes", item.isin],
    queryFn: () => read<ReturnType<typeof quoteRows>>("quotes?q=" + item.isin),
    retry: false,
    staleTime: 15000,
  });
  const history = useQuery({
    queryKey: ["bars", item.isin, exchange],
    queryFn: () =>
      read<Stock["bars"]>("history?q=" + item.isin + "&exchange=" + exchange),
    retry: false,
  });
  return (
    <section>
      <div className="between">
        <h2>{item.name}</h2>
        <button
          className="link"
          disabled={quotes.isFetching}
          onClick={() => quotes.refetch()}
        >
          Refresh quotes
        </button>
      </div>
      <p>{item.isin} · Upstox snapshot · May be delayed · All times IST</p>
      {quotes.isError ? (
        <p role="alert">{quotes.error.message}</p>
      ) : quotes.data ? (
        quotes.data.map(({ key, symbol, exchange, quote }) => (
          <div className="row" key={key}>
            <b>
              {exchange} · {symbol}
            </b>
            {quote ? (
              <div className="price">
                {rs(quote.price)}{" "}
                {quote.change !== null && <Change x={quote.change} />}
                <small>
                  {new Date(quote.time).toLocaleString("en-IN", {
                    timeZone: "Asia/Kolkata",
                  })}{" "}
                  {Date.now() - quote.time > 900000
                    ? " · Older than 15 min"
                    : ""}
                </small>
              </div>
            ) : (
              <small>No quote</small>
            )}
          </div>
        ))
      ) : (
        "Loading quotes…"
      )}
      <div className="tabs">
        {item.listings.map((l) => (
          <button
            className={exchange === l.exchange ? "active" : ""}
            key={l.key}
            onClick={() => select(l.exchange)}
          >
            {l.exchange} daily history
          </button>
        ))}
      </div>
      {history.isError ? (
        <p>
          {history.error.message}{" "}
          <button onClick={() => history.refetch()}>Retry</button>
        </p>
      ) : history.data ? (
        <>
          <Candles bars={history.data} overlay={true} />
          <p>
            {history.data.length} daily bars through {history.data.at(-1)?.time}{" "}
            · Volume and 20-session moving average · Latest bar may be
            incomplete. Corporate action adjustments unverified.
          </p>
          <HistoryStats bars={history.data} />
        </>
      ) : (
        "Loading history…"
      )}
    </section>
  );
}
export function Markets() {
  const [term, search] = useState(""),
    [chosen, pick] = useState<Instrument | null>(null),
    [saved, save] = local<string[]>("savedIsins", []);
  const result = useQuery({
    queryKey: ["instruments", term],
    queryFn: () => read<Instrument[]>("search?q=" + encodeURIComponent(term)),
    enabled: !!term && !!account?.provider,
    retry: false,
  });
  if (!account?.provider)
    return (
      <section>
        <h2>Private NSE & BSE data</h2>
        <p>
          Connect your own read-only Upstox Analytics Token for private
          research. Demo data remains separate.
        </p>
        {account ? (
          <>
            <p>
              Set UPSTOX_OWNER_ID to <code>{account.id}</code> and
              UPSTOX_ANALYTICS_TOKEN in the local server environment, then
              restart the API. Never paste secrets into chat.
            </p>
            <a
              className="link"
              href="https://upstox.com/developer/api-documentation/analytics-token/"
              target="_blank"
              rel="noreferrer"
            >
              Upstox token guide
            </a>
          </>
        ) : (
          <Account />
        )}
      </section>
    );
  return (
    <>
      <section>
        <h2>Upstox · Private market data</h2>
        <p>
          Search NSE and BSE equity listings. One watchlist entry per ISIN. Demo
          scores and paper trading use a separate dataset.
        </p>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            pick(null);
            search(String(new FormData(e.currentTarget).get("q")).trim());
          }}
        >
          <input
            required
            name="q"
            maxLength={80}
            placeholder="Company, ticker, BSE code or ISIN"
          />
          <button className="primary">Search</button>
        </form>
        {saved.length > 0 && (
          <div className="tabs">
            {saved.map((isin) => (
              <button
                key={isin}
                onClick={() => {
                  search(isin);
                  pick(null);
                }}
              >
                {isin}
              </button>
            ))}
          </div>
        )}
        {result.isError ? (
          <p>
            {result.error.message}{" "}
            <button onClick={() => result.refetch()}>Retry</button>
          </p>
        ) : result.isFetching ? (
          "Searching…"
        ) : result.data?.length === 0 ? (
          "No matching instruments."
        ) : (
          result.data?.map((x) => (
            <div key={x.isin} className="row">
              <button className="text-left" onClick={() => pick(x)}>
                {x.name}
                <small>
                  {x.listings
                    .map((l) => l.exchange + " " + l.symbol)
                    .join(" · ")}{" "}
                  · {x.isin}
                </small>
              </button>
              <button
                className="link"
                disabled={!saved.includes(x.isin) && saved.length >= 100}
                onClick={() =>
                  save(
                    saved.includes(x.isin)
                      ? saved.filter((y) => y !== x.isin)
                      : [...saved, x.isin],
                  )
                }
              >
                {saved.includes(x.isin) ? "Remove" : "Save"}
              </button>
            </div>
          ))
        )}
      </section>
      {chosen && <Quotes key={chosen.isin} item={chosen} />}
    </>
  );
}
