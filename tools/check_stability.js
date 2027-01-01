// Local-only endurance check. The offline browser owns a disposable profile.
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { appendFileSync, existsSync, mkdirSync, copyFileSync } from "node:fs";
import { resolve } from "node:path";
import assert from "node:assert/strict";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const duration = process.argv.slice(2).find(arg=>arg!=="--source");
const singleGame = duration === undefined;
const minutes = singleGame ? 1 : Number(duration);
assert(Number.isFinite(minutes) && minutes > 0 && minutes <= 480);
const dir = resolve("runs", "stability-" + Date.now());
mkdirSync(dir, { recursive: true });
const file = resolve(dir, "Gambit.html");
const source = process.argv.includes("--source");
let server;
if (!source) copyFileSync("dist/Gambit.html", file);
const start = Date.now(),
  errors = [];
let games = 0,
  kept = 0,
  last = start;
function log(state, detail) {
  const record = {
    at: new Date().toISOString(),
    state,
    minutes: (Date.now() - start) / 60000,
    games,
    kept,
    detail,
  };
  appendFileSync(resolve(dir, "events.jsonl"), JSON.stringify(record) + "\n");
  console.log(dir, record);
}
log("starting", { minutes, pid: process.pid, source });
const browser = await chromium.launch({
  channel: "msedge",
  headless: true,
  args: ["--disable-gpu"],
});
try {
  let url = pathToFileURL(file).href;
  if (source) {
    const { createServer } = await import("vite");
    server = await createServer({
      configLoader: "native",
      server: { host: "127.0.0.1", hmr: false, watch: null, open: false },
      logLevel: "error",
    });
    await server.listen();
    url = server.resolvedUrls.local[0];
  }
  const p = await browser.newPage({
    offline: !source,
    viewport: { width: 1366, height: 768 },
  });
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("crash", () => errors.push("Browser crash"));
  if (source) {
    await p.context().route("**/*", (route) => {
      const request = new URL(route.request().url());
      return request.origin === new URL(url).origin
        ? route.continue()
        : route.abort();
    });
  }
  await p.goto(url, { timeout: 60000 });
  if (source) assert.equal(await p.inputValue("#treeChoice"), "search7910");
  await p.waitForSelector("#intro", { state: "hidden" });
  await p.click("#train");
  await p.click("#treePanel > summary");
  await p.check("#treeCoach");
  await p.click("#treeTrain");
  await p.waitForFunction(() =>
    document.querySelector("#treeNote").textContent.includes("Playing"),
  );
  await p.click("#treeTrain");
  assert.equal(await p.evaluate(() => localStorage.getItem("vg-tree")), null);
  do {
    await p.click("#treeTrain");
    await p.waitForFunction(() =>
      document.querySelector("#treeNote").textContent.includes("Playing"),
    );
    await p.click("#treePause");
    await p.waitForTimeout(300);
    assert.match(await p.innerText("#treeNote"), /Paused by you/);
    await p.click("#treePause");
    await p.waitForFunction(
      () => !document.querySelector("#treeRounds").disabled,
      null,
      { timeout: 90000 },
    );
    assert.match(await p.innerText("#treeNote"), /Training complete/);
    const rows = await p.evaluate(() =>
      JSON.parse(localStorage.getItem("vg-tree-history")),
    );
    assert.equal(rows.length, Math.min(50, ++games));
    assert.ok(rows[0].checked > 0 || rows[0].insufficient);
    const row = rows[0];
    if (row.saved) {
      assert(row.after < row.before && row.teacherAfter <= row.teacherBefore);
      if (source)
        assert(row.value.n > 0 && row.value.after <= row.value.before);
      kept++;
    }
    const choice = await p.inputValue("#treeChoice");
    if (source) assert.equal(choice, kept ? "local" : "search7910");
    assert.deepEqual(errors, []);
    assert(Date.now() - last < 120000, "Browser stalled or computer suspended");
    last = Date.now();
    log("game", {
      decision: rows[0].reason,
      heap: await p.evaluate(() => performance.memory?.usedJSHeapSize),
    });
    if (games === 1 || games % 50 === 0) {
      await p.reload();
      await p.waitForSelector("#intro", { state: "hidden" });
      await p.click("#train");
      await p.click("#treePanel > summary");
      assert(await p.isChecked("#treeCoach"));
      assert.equal(await p.locator("#treeLog li").count(), Math.min(games, 50));
      assert.equal(await p.inputValue("#treeChoice"), choice);
    }
    if (singleGame) break;
    const delay = Math.min(30000, start + minutes * 60000 - Date.now());
    if (delay > 0) await p.waitForTimeout(delay);
    if (existsSync(resolve(dir, "STOP"))) {
      log("stopped");
      break;
    }
  } while (Date.now() - start < minutes * 60000);
  if (!existsSync(resolve(dir, "STOP"))) {
    assert(Date.now() - last < 120000);
    assert.deepEqual(errors, []);
    assert(await p.isVisible("#treeTrain"));
    log(singleGame ? "smoke-passed" : "passed");
  }
} catch (e) {
  log("failed", String(e));
  throw e;
} finally {
  await browser.close();
  await server?.close();
}
