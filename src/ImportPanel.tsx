import { useEffect, useRef, useState } from "react";
import { Upload } from "lucide-react";
import { Select } from "./ui";
import type { Book, Identity } from "./files";
export function ImportPanel({
  book,
  setBook,
  minimum,
}: {
  book: Book;
  setBook: (b: Book) => void;
  minimum: number;
}) {
  const [venue, choose] = useState("NSE"),
    [single, toggle] = useState(false);
  const [working, wait] = useState(false),
    [message, report] = useState("");
  const job = useRef<Worker | null>(null);
  useEffect(() => () => job.current?.terminate(), []);
  function load(files: File[], identity?: Identity) {
    if (!files.length) return;
    const worker = new Worker(new URL("./import.worker.ts", import.meta.url), {
      type: "module",
    });
    job.current = worker;
    wait(true);
    report("");
    function finish(msg: string) {
      worker.terminate();
      wait(false);
      report(msg);
    }
    worker.onerror = () =>
      finish("Unable to process the files. Try a smaller batch.");
    worker.onmessage = ({ data }) => {
      if (data.error) return finish(data.error);
      const next: Book = new Map(book);
      for (const [key, item] of data.book as Book) {
        const prior = book.get(key);
        if (!prior) {
          next.set(key, item);
          continue;
        }
        const combined = new Map(prior.bars);
        for (const [date, bar] of item.bars) {
          if (
            combined.has(date) &&
            JSON.stringify(combined.get(date)) !== JSON.stringify(bar)
          )
            return finish(
              "Conflicting record for " +
                key +
                " on " +
                date +
                ". Current import unchanged.",
            );
          combined.set(date, bar);
        }
        next.set(key, {
          ...(item.latest > prior.latest ? item : prior),
          bars: combined,
        });
      }
      if (
        [...next.values()].reduce((n, item) => n + item.bars.size, 0) > 1000000
      )
        return finish("Too many records. Clear files or reduce the selection.");
      setBook(next);
      finish(
        data.accepted.toLocaleString("en-IN") +
          " records read · " +
          data.skipped.toLocaleString("en-IN") +
          " duplicate or unsupported rows skipped. Matching dates are merged.",
      );
    };
    worker.postMessage({ files, identity });
  }
  return (
    <section className="filePanel">
      <div className="between">
        <h2>Import end-of-day prices</h2>
        <small>No login or API token</small>
      </div>
      <p>
        Choose price history you have permission to analyse. Files stay in this
        tab until you clear them or reload. The app cannot verify their origin.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          const get = (key: string) =>
            String(form.get(key) ?? "")
              .trim()
              .toUpperCase();
          load(
            form.getAll("files") as File[],
            single
              ? { exchange: venue, symbol: get("symbol"), isin: get("isin") }
              : undefined,
          );
        }}
      >
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={single}
            onChange={(e) => toggle(e.target.checked)}
          />{" "}
          Single-stock history with missing identifiers
        </label>
        {single && (
          <div className="forms">
            <Select
              label="File exchange"
              v={venue}
              options={["NSE", "BSE"]}
              set={choose}
            />
            <label>
              Symbol
              <input name="symbol" required maxLength={50} />
            </label>
            <label>
              ISIN
              <input
                name="isin"
                pattern="[Ii][Nn][A-Za-z0-9]{9}[0-9]"
                required
                placeholder="12-character ISIN"
              />
            </label>
          </div>
        )}
        <div className="fileActions">
          <input
            aria-label="Price history files"
            name="files"
            type="file"
            multiple
            required
            accept=".csv,.zip"
          />
          <button className="primary" disabled={working}>
            <Upload />
            {working ? "Reading…" : "Import files"}
          </button>
          {book.size > 0 && (
            <button
              type="button"
              disabled={working}
              onClick={() => {
                setBook(new Map());
                report("Files cleared.");
              }}
            >
              Clear files
            </button>
          )}
        </div>
      </form>
      {message && <p role="status">{message}</p>}
      <p>
        For this duration you need at least{" "}
        <b>{minimum} trading dates per listing</b>, including the last close. A
        single daily bhavcopy covers only one date.
      </p>
      <details>
        <summary>Where to get files and supported columns</summary>
        <p>
          Use a multi-day stock history CSV or select multiple UDiFF cash-market
          bhavcopy CSV or ZIP files together. Check the source’s usage terms
          before import. No automated downloads, redistribution or paper trades.
        </p>
        <div className="flex flex-wrap gap-4">
          <a
            className="link"
            href="https://www.nseindia.com/report-detail/eq_security"
            target="_blank"
            rel="noreferrer"
          >
            NSE security history ↗
          </a>
          <a
            className="link"
            href="https://www.nseindia.com/all-reports"
            target="_blank"
            rel="noreferrer"
          >
            NSE reports ↗
          </a>
          <a
            className="link"
            href="https://www.bseindia.com/markets/MarketInfo/BhavCopy.aspx"
            target="_blank"
            rel="noreferrer"
          >
            BSE bhavcopy ↗
          </a>
        </div>
        <p>
          Standard header{" "}
          <code>exchange,isin,symbol,date,open,high,low,close,volume,lot</code>.
          Use YYYY-MM-DD or DD-MMM-YYYY, INR prices and share volume. Missing
          lot size defaults to one. For CSVs with only prices and dates, tick
          Single-stock history and enter the correct identifiers. Import those
          one company at a time.
        </p>
      </details>
    </section>
  );
}
