import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 960 },
  });
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  const base = process.env.TEST_URL || "http://localhost:5173";
  const offline = async (target) => {
    if (process.env.TEST_NSE) return;
    await target.route("**/api/market", async (route) => {
      const fixture = await (
        await target.request.get(base + "/api/demo/market")
      ).json();
      fixture.mode = "NSE test fixture";
      for (const x of [...fixture.stocks, ...fixture.indices]) {
        x.source = "NSE";
        for (const field of ["pe", "roe", "growth", "debt", "yieldPct", "cap"])
          delete x[field];
      }
      await route.fulfill({ json: fixture });
    });
    await target.route("**/api/nse/discover", (route) =>
      route.fulfill({ status: 502, json: { error: "NSE test outage" } }),
    );
    await target.route("**/api/nse/scan?*", (route) =>
      route.fulfill({ status: 502, json: { error: "NSE test outage" } }),
    );
  };
  await offline(page);
  const demoCalls = [];
  page.on("request", (r) => {
    if (/api\/(demo|backtest|forecast)/.test(r.url())) demoCalls.push(r.url());
  });
  await page.goto(process.env.TEST_URL || "http://localhost:5173");
  await page.waitForSelector(".recharts-area-curve", { timeout: 90000 });
  await page.waitForTimeout(500);
  if (process.env.TEST_NSE)
    await page.screenshot({ path: "docs/screenshots/dashboard.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300);
  if (process.env.TEST_NSE)
    await page.screenshot({ path: "docs/screenshots/mobile.png" });
  assert(await page.evaluate(() => document.body.scrollWidth <= 390));
  await page.setViewportSize({ width: 1440, height: 960 });
  for (let i = 1; i < 15; i++) {
    await page.getByRole("button", { name: "Menu", exact: true }).click();
    await page.locator("aside button").nth(i).click();
    await page.waitForSelector("h1");
    if (i === 1) {
      const requests = [];
      page.on("request", (r) => requests.push(r.url()));
      await page.getByText("Whole market", { exact: true }).waitFor();
      if (process.env.TEST_NSE) {
        await page.getByText(/Close as of/).waitFor({ timeout: 90000 });
        console.log(
          await page
            .getByText(/Close as of/)
            .first()
            .innerText(),
        );
      } else await page.getByText("NSE test outage").waitFor();
      await page.getByText("Import files", { exact: true }).click();
      await page.getByText("Import end-of-day prices").waitFor();
      const lines = Array.from({ length: 180 }, (_, i) => {
        const close = 90 + i * 0.1 + Math.sin(i) * 0.4;
        return [
          "NSE",
          "INE002A01018",
          "EXAMPLE",
          new Date(Date.UTC(2024, 0, i + 1)).toISOString().slice(0, 10),
          close,
          close + 1,
          close - 1,
          close,
          100000,
        ].join(",");
      });
      const load = async (rows) => {
        const payload = [
          "exchange,isin,symbol,date,open,high,low,close,volume",
          ...rows,
        ].join("\n");
        await page.getByLabel("Price history files").setInputFiles({
          name: "prices.csv",
          mimeType: "text/csv",
          buffer: Buffer.from(payload),
        });
        await page.locator("form button.primary").click();
      };
      await load(lines.slice(0, 1));
      await page.getByText("Insufficient history").waitFor();
      await load(lines);
      await page.locator(".quote summary.quoteLine").first().click();
      await page.getByText("1. EXAMPLE").waitFor();
      await page.getByText(/Imported close/).waitFor();
      assert(!requests.some((x) => x.includes("/api/upstox/")));
      await page.getByText("Clear files").click();
      assert.equal(await page.locator(".match").count(), 0);

      await page.getByText("Upstox · NSE & BSE", { exact: true }).click();
      await page.getByText("Connect your private Upstox feed").waitFor();
    }
    if (i === 2) {
      const filter = page.getByLabel("Filter companies");
      await filter.fill("INFY");
      assert.equal(await page.locator("article .company").count(), 1);
      await filter.clear();
    }
    if (i === 5) await page.getByText("Budget breakdown").waitFor();
    if (i === 12) await page.getByText("Investment planner").waitFor();
    if (i === 3) assert.equal(await page.getByText("Max P/E").count(), 0);
    if (i === 4)
      assert(
        !/NaN|undefined|Synthetic/.test(
          await page.locator("article").innerText(),
        ),
      );
    if (i === 7) await page.getByText("Historical risk ranges").waitFor();
    if (i === 8) await page.getByText("Historical comparison").waitFor();
    if (i === 9) await page.getByText("Priced holdings").waitFor();
    if (i === 10) await page.getByText(/Source · NSE India/).waitFor();
    if (i === 11) await page.getByText(/Rule-based answers from NSE/).waitFor();
    assert(
      !/Synthetic EOD|synthetic bars|NaN|undefined/.test(
        await page.locator("article").innerText(),
      ),
    );
  }
  await page.keyboard.press("Control+k");
  await page.fill("dialog input", "infy");
  await page.keyboard.press("Enter");
  await page.getByTitle("Switch chart type").click();
  await page.waitForSelector("canvas");
  const header = (title) =>
    page.locator("header").getByText(title, { exact: true });
  await header("Sign in").click();
  await page.locator("form").getByText("Create account").click();
  const email = "test-" + Date.now() + "@example.org";
  const password = "workspace test " + Date.now();
  const fill = async () => {
    await page.fill("[name=email]", email);
    await page.fill("[name=password]", password);
  };
  await fill();
  await page.getByText("Register", { exact: true }).click();
  await header("Account").waitFor();
  if (await page.locator(".pilotHeader").isVisible())
    await page.locator(".more").click();
  await page.locator("aside").getByText("Holdings", { exact: true }).click();
  await page.getByLabel("Average cost ₹").fill("100");
  await page.getByText("Add holding", { exact: true }).click();
  await page.getByText("Saved", { exact: true }).waitFor();
  await header("Account").click();
  await page.getByText("Sign out", { exact: true }).click();
  await header("Sign in").click();
  await fill();
  await page.locator("form button.primary").click();
  await header("Account").waitFor();
  if (await page.locator(".pilotHeader").isVisible())
    await page.locator(".more").click();
  await page.locator("aside").getByText("Holdings", { exact: true }).click();
  await page.getByText(/cost ₹100/).waitFor();
  await header("Account").click();
  await page.locator("summary").getByText("Delete account").click();
  await page.fill("[name=password]", password);
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByText("Delete account and saved data").click();
  await header("Sign in").waitFor();
  // Simulate the private API in an isolated browser context. No test prices are saved.
  const owner = await browser.newPage();
  owner.setDefaultTimeout(6000);
  owner.on("pageerror", (e) => errors.push(String(e)));
  await owner.route("**/api/account/session", (route) =>
    route.fulfill({
      json: {
        email: "fixture@example.org",
        id: "test",
        state: {},
        revision: 0,
        provider: true,
      },
    }),
  );
  const now = Date.now();
  const bars = Array.from({ length: 200 }, (_, i) => {
    const close = 90 + i * 0.1 + Math.sin(i) * 0.4;
    return {
      time: new Date(now - (200 - i) * 86400000).toISOString().slice(0, 10),
      open: close,
      close,
      low: close - 1,
      high: close + 1,
      volume: 1000000,
    };
  });
  const candidate = {
    name: "Integration fixture",
    isin: "INE123456789",
    listing: { exchange: "BSE", symbol: "TEST", lot: 1 },
    aliases: ["TEST"],
    time: now,
    bars,
    price: 110,
  };
  await owner.route("**/api/upstox/scan?*", (route) =>
    route.request().url().includes("saved")
      ? route.fulfill({ status: 502, json: { error: "Fixture unavailable" } })
      : route.fulfill({
          json: {
            rows: [candidate],
            requested: 1,
            available: 1,
            selected: 1,
            failed: 0,
          },
        }),
  );
  await offline(owner);
  await owner.goto(process.env.TEST_URL || "http://localhost:5173");
  await owner.locator("nav").getByText("Find My Stocks").click();
  await owner.getByText("Upstox · NSE & BSE", { exact: true }).click();
  await owner.locator(".quote summary.quoteLine").first().click();
  await owner.getByText("1. Integration fixture").waitFor();
  await owner.getByText("Why it matched").waitFor();
  await owner.getByText("Saved stocks", { exact: true }).click();
  await owner.getByText("Fixture unavailable").waitFor();
  assert.equal(await owner.locator(".match").count(), 0);
  assert.deepEqual(demoCalls, []);
  const demo = await browser.newPage();
  await demo.goto(base + "/?mode=demo");
  await demo
    .getByText(/Synthetic EOD/)
    .first()
    .waitFor();
  await demo.locator(".more").click();
  await demo.getByText("Paper Trading", { exact: true }).click();
  await demo.getByText("Virtual buy").click();
  await demo.getByText("Virtual sell").click();
  await demo.locator(".more").click();
  await demo.locator("aside button").nth(8).click();
  await demo.getByText(/round trips/).waitFor();
  await demo.locator(".more").click();
  await demo.locator("aside button").nth(7).click();
  await demo.getByText(/Mean absolute error/).waitFor();
  assert.deepEqual(errors, []);
  console.log("Browser checks passed");
} finally {
  await browser.close();
}
