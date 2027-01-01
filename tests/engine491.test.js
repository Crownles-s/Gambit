import test from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import { FastBoard } from "../src/fastBoard.js";
import { encode } from "../src/policy.js";
import { probeDuel } from "../src/syzygy.js";
import { fitRating } from "../src/benchmark.js";
import { decision } from "../tools/promote491.js";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

test("fast encoding preserves pushes, captures and undo without replaying history", () => {
  const b = new FastBoard(),
    ref = new Chess();
  for (const move of ["e4", "a6", "e5", "d5", "exd6", "cxd6", "d4", "Nf6"]) {
    ref.move(move);
    b.move(
      b
        .moves({ verbose: true })
        .find((m) => m.lan === ref.history({ verbose: true }).at(-1).lan),
    );
    assert.deepEqual(encode(b), encode(ref));
  }
  for (let i = 0; i < 8; i++) {
    ref.undo();
    b.undo();
    assert.deepEqual(encode(b), encode(ref));
  }
});
test("online duel table rejects mismatches and handles timeout, errors and cancellation", async () => {
  const b = new Chess("8/8/5k2/8/8/8/2P5/2K5 w - - 0 1");
  const good = { label: "Win", moves: [{ uci: "c1b2", label: "Win" }] };
  const check = (f) => probeDuel(b, f, new AbortController(), 25);
  assert.deepEqual(await check(() => good), { move: "c1b2", label: "Win" });
  assert.equal(await check(() => ({ ...good, label: "Loss" })), null);
  assert.equal(
    await check(() => ({
      label: "Win",
      moves: [{ uci: "a1a8", label: "Win" }],
    })),
    null,
  );
  assert.equal(
    await check(() => {
      throw Error("offline");
    }),
    null,
  );
  assert.equal(await check(() => new Promise(() => {})), null);
  const controller = new AbortController();
  const pending = probeDuel(b, () => new Promise(() => {}), controller);
  controller.abort();
  assert.equal(await pending, null);
  assert.equal(
    await check(() => {
      b.move("Kb2");
      return good;
    }),
    null,
  );
  let calls = 0;
  assert.equal(
    await probeDuel(new Chess(), () => calls++, new AbortController()),
    null,
  );
  assert.equal(calls, 0);
});
test("calibration fits totals over different levels and avoids unbounded ratings", () => {
  assert.equal(fitRating([{ rating: 1400, n: 500, score: 250 }]), 1400);
  assert.equal(
    fitRating([
      { rating: 1400, n: 100, score: 70 },
      { rating: 1800, n: 100, score: 30 },
    ]),
    1600,
  );
  assert.equal(fitRating([{ rating: 1800, n: 100, score: 100 }]), null);
  assert.throws(() => fitRating([{ rating: 1400, n: 50, score: 51 }]));
});
test("the gate refuses stale weights, uncertain results or worse held-out accuracy", () => {
  const bytes = readFileSync("tests/fixtures/treeWeights.json");
  const next = Buffer.from(
    JSON.stringify({ ...JSON.parse(bytes), games: 1200 }),
  );
  const fingerprint = (b) => createHash("sha256").update(b).digest("hex");
  const side = (sha256, wins) => ({
    sha256,
    wins,
    losses: 500 - wins,
    draws: 0,
    points: wins,
    pairs: Array.from({ length: 250 }, (_, i) => (i < wins / 2 ? 2 : 0)),
  });
  const r = {
    games: 500,
    openings: 250,
    before: side(fingerprint(bytes), 200),
    after: side(fingerprint(next), 300),
    passed: true,
    training: { elo: 141, interval: [22, 230] },
    validation: [
      { loss: 3, mse: 0.2 },
      { loss: 2.8, mse: 0.18 },
    ],
  };
  assert.equal(decision(r, bytes, next), true);
  assert.throws(() => decision(r, next, bytes));
  r.training.interval[0] = -1;
  assert.equal(decision(r, bytes, next), false);
  r.training.interval[0] = 22;
  r.validation[1].loss = 3.1;
  assert.equal(decision(r, bytes, next), false);
});

test("the 4.9.1 release reports both matched 500-game trials and distinguishes both models", () => {
  const read = (path) => JSON.parse(readFileSync(path));
  const report = read("docs/v491/results.json");
  const fit = read("docs/v491/fit.json");
  assert.equal(fit.trace.length, 128);
  assert.equal(fit.training + fit.additional, 37531);
  assert.equal(fit.validation, 4000);
  for (const name of ["before", "after"]) {
    const result = report[name];
    assert.equal(result.wins + result.losses + result.draws, 500);
    assert.equal(result.pairs.length, 250);
    assert.equal(result.points, result.wins + result.draws / 2);
    assert.equal(result.white + result.black, result.points);
    assert.equal(
      result.pairs.reduce((s, p) => s + p, 0),
      result.points,
    );
    assert.equal(
      (
        readFileSync("docs/v491/" + name + ".pgn", "utf8").match(
          /^\[Event /gm,
        ) || []
      ).length,
      500,
    );
  }
  const relative = ({ points }) => 400 * Math.log10(points / (500 - points));
  assert.ok(
    Math.abs(
      report.training.elo - relative(report.after) + relative(report.before),
    ) < 0.006,
  );
  assert.equal(report.passed, false);
  assert.notEqual(report.before.sha256, report.after.sha256);
});
