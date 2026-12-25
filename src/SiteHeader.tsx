import { useEffect, useRef, useState } from "react";
import {
  Bell,
  LayoutDashboard,
  ScanSearch,
  Bookmark,
  BriefcaseBusiness,
  ChevronDown,
  Moon,
  Search,
  Sun,
  X,
  ArrowUpRight,
} from "lucide-react";
import { Sync, who } from "./account";
import type { Stock } from "../server/data";
import { rs } from "./ui";

export function SiteHeader<T extends Stock>({
  demo,
  page,
  nav,
  show,
  menu,
  light,
  theme,
  hit,
  rows,
  open,
  scan,
}: {
  demo: boolean;
  page: number;
  nav: (i: number) => void;
  menu: boolean;
  show: () => void;
  light: boolean;
  theme: (v: boolean) => void;
  hit: boolean;
  rows: T[];
  open: (s: T) => void;
  scan: (symbol: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, set] = useState(""),
    [active, highlight] = useState(0);
  const text = query.trim().toUpperCase();
  const matches = rows
    .filter((s) => (s.symbol + " " + s.name).toUpperCase().includes(text))
    .slice(0, 6);
  const valid = !demo && /^[A-Z0-9][A-Z0-9&.-]{0,19}$/.test(text);
  function launch() {
    if (menu || dialog.current?.open) return;
    set("");
    highlight(0);
    dialog.current?.showModal();
    dialog.current?.querySelector("input")?.focus();
  }
  function choose(i: number) {
    if (!matches[i] && (!valid || matches.length)) return;
    dialog.current?.close();
    if (matches[i]) open(matches[i]);
    else scan(text);
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        launch();
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [menu]);
  return (
    <header className="pilotHeader">
      <button
        className="word"
        onClick={() => nav(0)}
        aria-label="ArthLens home"
      >
        <svg width="34" height="34" viewBox="0 0 36 36" aria-hidden="true">
          <path fill="#416aff" d="M0 30 14 5h8L8 30Z" />
          <path fill="#809aff" d="M12 30 24 9l4 7-8 14Z" />
          <path fill="#416aff" d="m24 30 6-10 6 10Z" />
        </svg>
        ArthLens
      </button>
      <div className="phoneNav">
        {[0, 1, 6, 5].map((id, i) => {
          const Icon = [
            LayoutDashboard,
            ScanSearch,
            Bookmark,
            BriefcaseBusiness,
          ][i];
          return (
            <button
              key={id}
              aria-current={page === id ? "page" : undefined}
              onClick={() => nav(id)}
            >
              <Icon />
              {["Dashboard", "Find stocks", "Watchlist", "Portfolio"][i]}
            </button>
          );
        })}
      </div>
      <nav>
        {[0, 1, 2, 6, 5].map((id, i) => (
          <button
            key={id}
            aria-current={page === id ? "page" : undefined}
            onClick={() => nav(id)}
          >
            {
              [
                "Dashboard",
                "Find My Stocks",
                "Explore",
                "Watchlist",
                "Portfolio",
              ][i]
            }
          </button>
        ))}
      </nav>
      <button
        className="more"
        aria-label="Menu"
        aria-expanded={menu}
        aria-controls="siteMenu"
        onClick={show}
      >
        More <ChevronDown />
      </button>
      <div className="pilotActions">
        <button className="quick" title="Search stocks" onClick={launch}>
          <Search />
          <span>Search</span>
          <kbd>Ctrl K</kbd>
        </button>
        <button
          title="Toggle theme"
          aria-label="Light mode"
          role="switch"
          aria-checked={light}
          className="switcher"
          onClick={() => theme(!light)}
        >
          <span>{light ? <Sun /> : <Moon />}</span>
        </button>
        <button className="alarm" title="Alerts" onClick={() => nav(13)}>
          <Bell color={hit ? "#f7b64c" : undefined} />
        </button>
        <button className="signin" onClick={() => nav(14)}>
          {who() ? "Account" : "Sign in"}
        </button>
        <Sync />
      </div>
      <dialog
        className="lookup"
        ref={dialog}
        aria-label="Search stocks"
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current.close();
        }}
      >
        <div>
          <div className="query">
            <Search />
            <input
              aria-label="Search stocks"
              placeholder="Search by symbol or company"
              value={query}
              onChange={(e) => {
                set(e.target.value);
                highlight(0);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  choose(active);
                }
                if (
                  matches.length &&
                  ["ArrowUp", "ArrowDown"].includes(e.key)
                ) {
                  e.preventDefault();
                  highlight(
                    (active + (e.key === "ArrowUp" ? -1 : 1) + matches.length) %
                      matches.length,
                  );
                }
              }}
              role="combobox"
              aria-expanded="true"
              aria-controls="stocks"
              aria-activedescendant={
                matches.length ? "stock" + active : undefined
              }
            />
            <button
              title="Close search"
              onClick={() => dialog.current?.close()}
            >
              <X />
            </button>
          </div>
          <small>
            {text
              ? "Matching stocks"
              : demo
                ? "Demo stocks"
                : "Loaded NSE stocks"}
          </small>
          <div role="listbox" id="stocks" aria-label="Matching stocks">
            {matches.map((s, i) => (
              <button
                key={s.symbol}
                id={"stock" + i}
                role="option"
                aria-selected={active === i}
                onClick={() => choose(i)}
              >
                <b>{s.symbol}</b>
                {s.name}
                <span>{rs(s.price)}</span>
              </button>
            ))}
          </div>
          {!matches.length &&
            (valid ? (
              <button onClick={() => choose(0)}>
                Scan {text} on NSE <ArrowUpRight />
              </button>
            ) : (
              <p>No matching stocks.</p>
            ))}
        </div>
      </dialog>
    </header>
  );
}

export function Contours() {
  return (
    <svg
      aria-hidden="true"
      className="contours"
      viewBox="0 0 340 180"
      preserveAspectRatio="none"
      fill="none"
    >
      {Array.from({ length: 34 }, (_, i) => (
        <path
          key={i}
          d={`M -10 ${130 + i * 4} C 100 ${230 + i * 2} 120 ${-90 + i * 8} 222 ${58 + i * 3} S 320 ${-60 + i * 4} 380 ${i * 5}`}
          stroke="currentColor"
          strokeWidth="1.1"
        />
      ))}
    </svg>
  );
}
