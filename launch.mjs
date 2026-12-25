import { spawn } from "node:child_process";
import { existsSync, openSync, closeSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

process.chdir(fileURLToPath(new URL(".", import.meta.url)));
const base = "http://127.0.0.1:3125";
const ml = "http://127.0.0.1:8025";

async function ensure(url, check, executable, args, log) {
  async function ready() {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(1200) });
      return res.ok && check(await res.json());
    } catch {
      return false;
    }
  }
  if (await ready()) return true;
  const fd = openSync(log, "a");
  const child = spawn(executable, args, {
    detached: true, windowsHide: true, stdio: ["ignore", fd, fd],
    env: { ...process.env, PORT: "3125", HOST: "127.0.0.1", ML_URL: ml },
  });
  closeSync(fd);
  let failed = false;
  child.on("error", (error) => { failed = true; console.error(error.message); });
  child.unref();
  for (let i = 0; i < 40; i++) {
    await delay(300);
    if (await ready()) return true;
    if (failed || child.exitCode !== null) break;
  }
  console.error("Could not start " + url + ". See " + log);
  return false;
}

if (!existsSync("dist/index.html") || !existsSync("node_modules/tsx")) {
  console.error("Run npm ci and npm run build in the ArthLens folder first.");
  process.exit(1);
}
const [web, model] = await Promise.all([
  ensure(base + "/api/demo/market", data => data.mode === "Synthetic EOD",
    process.execPath, ["--env-file-if-exists=.env", "--import", "tsx", "server/index.ts"], "arthlens-web.log"),
  ensure(ml + "/openapi.json", data => !!data.paths?.["/forecast"],
    existsSync(".venv/Scripts/python.exe") ? ".venv/Scripts/python.exe" : "python",
    ["-m", "uvicorn", "ml.main:app", "--host", "127.0.0.1", "--port", "8025"], "arthlens-model.log"),
]);
if (!web) process.exit(1);
if (!model) console.warn("Model experiments unavailable. Paper trading still works.");
console.log("ArthLens is ready at " + base);
