import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openStore } from "../server/store";
import { instruments, quoteRows, candles } from "../server/upstox";
import { gzipSync } from "node:zlib";
const isin = "INE002A01018";
const master = ["NSE_EQ", "BSE_EQ"].map((segment) => ({
  segment,
  instrument_key: segment + "|" + isin,
  isin,
  trading_symbol: "RELIANCE",
  name: "Reliance",
  instrument_type: "EQ",
  exchange_token: "1",
  lot_size: 1,
}));
const sample = {
  instrument_token: master[0].instrument_key,
  last_price: 110,
  net_change: 10,
  last_trade_time: "1697624972130",
};
test("Dual listings deduplicate, missing quotes stay missing and malformed candles drop", () => {
  const result = instruments([...master, ...master]);
  assert.equal(result.length, 1);
  assert.equal(result[0].listings.length, 2);
  const rows = quoteRows(result[0], { a: sample });
  assert.equal(rows[0].quote?.change, 10);
  assert.equal(rows[1].quote, null);
  const bar = ["2025-01-01T00:00:00+05:30", 10, 12, 8, 9, 100];
  assert.equal(candles([bar, bar, [bar[0], 10, 8, 12, 9, 100]]).length, 1);
  assert.throws(() => candles([]));
});
test("SQLite persists across reopen", async () => {
  const path = join(mkdtempSync(join(tmpdir(), "arth-test-")), "test.sqlite");
  let store = await openStore("", path);
  await store.create({
    _id: "1",
    email: "test@example.org",
    session: "x",
    expires: Date.now() + 60000,
    hash: "test",
    revision: 0,
    state: {},
  });
  await store.save("x", 0, { light: true });
  await store.close();
  store = await openStore("", path);
  assert.deepEqual((await store.find("session", "x"))?.state, { light: true });
  await store.close();
});
test("Private sessions, concurrent updates, provider isolation, logout and deletion", async () => {
  process.env.NODE_ENV = "test";
  process.env.DB_FILE = ":memory:";
  delete process.env.MONGODB_URI;
  delete process.env.UPSTOX_OWNER_ID;
  process.env.UPSTOX_ANALYTICS_TOKEN = "fixture";
  const { app } = await import("../server/index");
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const address = server.address();
  assert(address && typeof address !== "string");
  const base = "http://127.0.0.1:" + address.port + "/api/";
  const original = global.fetch;
  let cookie = "";
  const call = (path: string, body?: object, method = "POST") =>
    original(base + "account/" + path, {
      headers: {
        cookie,
        "Content-Type": "application/json",
        "X-ArthLens": "1",
      },
      method: body ? method : "GET",
      body: body ? JSON.stringify(body) : undefined,
    });
  const credentials = {
    email: "person@example.com",
    password: "password fixture 234",
  };
  try {
    assert.equal((await call("state", {}, "PUT")).status, 401);
    assert.equal(
      (await original(base + "account/register", { method: "POST" })).status,
      403,
    );
    const r = await call("register", credentials);
    assert.equal(r.status, 204);
    assert.match(r.headers.get("set-cookie")!, /HttpOnly/);
    cookie = r.headers.get("set-cookie")!.split(";")[0];
    const user = (await (await call("session")).json()) as any;
    assert(!user.hash && !user.session);
    const doc = { id: user.id, revision: 0, state: { watch: ["TCS"] } };
    assert.equal((await call("state", doc, "PUT")).status, 204);
    assert.equal((await call("state", doc, "PUT")).status, 409);
    const quote = () =>
      original(base + "upstox/quotes?q=" + isin, { headers: { cookie } });
    assert.equal((await quote()).status, 403);
    process.env.UPSTOX_OWNER_ID = user.id;
    global.fetch = async (url, init) => {
      if (String(url).startsWith("https://assets.upstox.com/"))
        return new Response(gzipSync(JSON.stringify(master)));
      assert.equal(
        new Headers(init?.headers).get("authorization"),
        "Bearer fixture",
      );
      if (String(url).includes("/historical-candle/")) {
        assert(String(url).includes("BSE_EQ%7C"));
        const candles = Array.from({ length: 185 }, (_, i) => [
          new Date(Date.now() - i * 86400000).toISOString(),
          100,
          110,
          90,
          100,
          50000,
        ]);
        return Response.json({ status: "success", data: { candles } });
      }
      assert(String(url).includes("BSE_EQ%7C"));
      return Response.json({
        status: "success",
        data: {
          first: sample,
          second: {
            ...sample,
            instrument_token: master[1].instrument_key,
            volume: 20000,
            last_trade_time: String(Date.now()),
          },
        },
      });
    };
    assert.equal(((await (await quote()).json()) as any)[0].quote.price, 110);
    const scan = () =>
      original(base + "upstox/scan?q=starter&exchange=Both", {
        headers: { cookie },
      });
    const result = (await (await scan()).json()) as any;
    assert.equal(result.rows.length, 1);
    assert.equal(result.rows[0].listing.exchange, "BSE");
    assert(result.rows[0].bars.length >= 180);
    assert.equal(result.rows[0].price, 110);
    assert.equal(result.rows[0].pe, undefined);
    await call("logout", {});
    assert.equal((await scan()).status, 401);
    assert.equal((await quote()).status, 401);
    assert.equal(
      (await call("login", { ...credentials, password: "wrong password" }))
        .status,
      401,
    );
    const login = await call("login", credentials);
    cookie = login.headers.get("set-cookie")!.split(";")[0];
    assert.deepEqual(
      ((await (await call("session")).json()) as any).state,
      doc.state,
    );
    assert.equal(
      (await call("delete", { password: credentials.password })).status,
      204,
    );
    assert.equal(await (await call("session")).json(), null);
  } finally {
    global.fetch = original;
    server.close();
  }
});

test(
  "Mongo account uniqueness and conditional saves",
  { skip: !process.env.TEST_MONGODB_URI },
  async () => {
    const db = await openStore(process.env.TEST_MONGODB_URI);
    const id = crypto.randomUUID();
    try {
      const account = {
        _id: id,
        email: id + "@example.org",
        session: id,
        expires: Date.now() + 60000,
        hash: "test",
        revision: 0,
        state: {},
      };
      assert(await db.create(account));
      assert(
        !(await db.create({
          ...account,
          _id: crypto.randomUUID(),
          session: crypto.randomUUID(),
        })),
      );
      assert(await db.save(id, 0, { balance: 5000 }));
      assert(!(await db.save(id, 0, { balance: 9000 })));
      assert.deepEqual((await db.find("session", id))?.state, {
        balance: 5000,
      });
    } finally {
      await db.revoke(id, true);
      await db.close();
    }
  },
);
