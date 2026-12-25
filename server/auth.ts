import {
  randomBytes,
  randomUUID,
  createHash,
  scrypt,
  timingSafeEqual,
} from "node:crypto";
import { Router, type RequestHandler } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import type { Store, Account } from "./store";

const amount = z.number().min(0).max(1e12),
  short = z.string().max(256);
const symbol = z.string().regex(/^[A-Z0-9][A-Z0-9&.-]{0,19}$/);
const schema = z
  .strictObject({
    holdings: z.record(
      symbol,
      z.object({ qty: z.int().nonnegative().max(1e9), cost: amount }),
    ),
    nseWatch: z.array(symbol).max(100),
    nseTracked: symbol,
    nseThreshold: amount,
    light: z.boolean(),
    watch: z.array(symbol).max(100),
    profile: z.strictObject({
      budget: amount,
      days: amount.min(1),
      risk: z.int().min(0).max(3),
      goal: short,
      max: amount.max(100),
      count: amount.max(18),
      loss: amount.max(100),
      min: amount,
      sector: short,
      exclude: short,
      existing: short,
      cap: short,
      venue: short,
      method: short,
    }),
    filter: z.strictObject({
      preset: short,
      sector: short,
      price: amount,
      pe: amount,
      score: amount,
      rsi: amount,
      vol: amount,
    }),
    threshold: amount,
    tracked: symbol,
    balance: amount,
    orders: z
      .array(
        z.strictObject({
          symbol,
          q: z.int().min(-1e12).max(1e12),
          price: amount.positive(),
          note: z.string().max(1000),
          time: short,
        }),
      )
      .max(1000),
    savedIsins: z.array(z.string().regex(/^IN[A-Z0-9]{10}$/)).max(100),
  })
  .partial();
const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");
const hash = (pass: string, salt: string) =>
  new Promise<Buffer>((resolve, reject) =>
    scrypt(
      pass,
      salt,
      64,
      { N: 131072, r: 8, p: 1, maxmem: 160 * 1024 ** 2 },
      (err, key) => (err ? reject(err) : resolve(key)),
    ),
  );
const ttl = 12 * 3600000;
const secure = process.env.SECURE_COOKIES === "true";
const cookie = secure ? "__Host-arth_session" : "arth_session";
const options = {
  httpOnly: true,
  sameSite: "strict" as const,
  secure,
  path: "/",
};
function view(user: Account) {
  return {
    id: user._id,
    email: user.email,
    revision: user.revision,
    state: user.state,
    provider:
      user._id === process.env.UPSTOX_OWNER_ID &&
      !!process.env.UPSTOX_ANALYTICS_TOKEN,
  };
}
export function accounts(store: Store) {
  const router = Router();
  router.use((req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (
      req.method !== "GET" &&
      (!req.is("application/json") ||
        req.get("x-arthlens") !== "1" ||
        (req.get("sec-fetch-site") &&
          req.get("sec-fetch-site") !== "same-origin"))
    )
      return res.sendStatus(403);
    next();
  });
  const session: RequestHandler = async (req, res, next) => {
    const token = req.headers.cookie
      ?.split(/;\s*/)
      .find((x) => x.startsWith(cookie + "="))
      ?.slice(cookie.length + 1);
    const user = token ? await store.find("session", digest(token)) : null;
    if (user && user.expires > Date.now()) res.locals.user = user;
    next();
  };
  const required: RequestHandler = (req, res, next) =>
    res.locals.user ? next() : res.sendStatus(401);
  router.get("/session", session, (_, res) =>
    res.json(res.locals.user ? view(res.locals.user) : null),
  );
  const limit = rateLimit({ windowMs: 600000, limit: 15 });
  router.post(["/register", "/login"], limit, async (req, res) => {
    const input = z
      .strictObject({
        email: z.email().max(254),
        password: z.string().min(12).max(128),
      })
      .safeParse(req.body);
    if (!input.success) return res.sendStatus(400);
    const email = input.data.email.toLowerCase();
    const register = req.path === "/register";
    const known = register ? null : await store.find("email", email);
    const salt = known?.hash.split(":")[0] ?? randomBytes(16).toString("hex");
    const key = await hash(input.data.password, salt);
    const raw = randomBytes(32).toString("hex"),
      session = digest(raw),
      expires = Date.now() + ttl;
    if (register) {
      if (
        !(await store.create({
          _id: randomUUID(),
          email,
          session,
          expires,
          revision: 0,
          state: {},
          hash: salt + ":" + key.toString("hex"),
        }))
      )
        return res.sendStatus(409);
    } else if (
      !known ||
      !timingSafeEqual(key, Buffer.from(known.hash.split(":")[1], "hex")) ||
      !(await store.login(known._id, session, expires))
    )
      return res.sendStatus(401);
    res.cookie(cookie, raw, { ...options, maxAge: ttl }).sendStatus(204);
  });
  router.post("/logout", session, async (_, res) => {
    if (res.locals.user) await store.revoke(res.locals.user.session, false);
    res.clearCookie(cookie, options).sendStatus(204);
  });
  router.post("/delete", limit, session, required, async (req, res) => {
    const user: Account = res.locals.user;
    const [salt, expected] = user.hash.split(":");
    if (
      typeof req.body?.password !== "string" ||
      req.body.password.length > 128 ||
      !timingSafeEqual(
        await hash(req.body.password, salt),
        Buffer.from(expected, "hex"),
      )
    )
      return res.sendStatus(403);
    await store.revoke(user.session, true);
    res.clearCookie(cookie, options).sendStatus(204);
  });
  router.put("/state", session, required, async (req, res) => {
    const data = z
      .strictObject({
        id: z.uuid(),
        revision: z.int().nonnegative(),
        state: schema,
      })
      .safeParse(req.body);
    if (!data.success) return res.sendStatus(400);
    const user: Account = res.locals.user;
    if (
      user._id !== data.data.id ||
      !(await store.save(user.session, data.data.revision, data.data.state))
    )
      return res.sendStatus(409);
    res.sendStatus(204);
  });
  return { router, session, required };
}
