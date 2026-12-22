import { test } from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import { spatial, quiet, guide } from "../src/distilled.js";
import { gpuRoot } from "../src/gpu34.js";
import { combine, budget } from "../src/parallel.js";
import { endingMove, probe } from "../src/endings.js";
import { treeSearch } from "../src/tree.js";
import parity from "../docs/distill/parity.json" with { type: "json" };
import student from "../models/mcts-v3.4.json" with { type: "json" };
import { FastBoard } from "../tools/treeFast.js";
test("Browser spatial policy and value agree with PyTorch", async () => {
  const b = new Chess(parity.fen),
    a = spatial(b);
  assert.ok(a.logits.every((v, i) => Math.abs(v - parity.logits[i]) < 0.0001));
  assert.ok(Math.abs(a.value - parity.value) < 0.0001);
  assert.equal(await gpuRoot(b), undefined);
  const start = new Chess(),
    m = start.moves({ verbose: true });
  const prior = guide(start, m, { logits: new Float32Array(128) });
  assert.ok(
    prior[m.findIndex((x) => x.lan === "e2e4")] >
      prior[m.findIndex((x) => x.lan === "a2a3")],
  );
});
test("Quiescence counts defended captures and restores history", () => {
  const b = new Chess("3rk3/8/8/3p4/8/8/8/3QK3 w - - 0 1");
  const fen = b.fen();
  assert.equal(quiet(b), 0);
  assert.equal(b.fen(), fen);
  assert.equal(b.history().length, 0);
});
test("Student search preserves legal root visits and finds transpositions", () => {
  const b = new FastBoard(),
    fen = b.fen();
  const r = treeSearch(b, student, { simulations: 900 });
  assert.equal(b.fen(), fen);
  assert.ok(r.hits > 0);
  assert.ok(b.move(r.move));
  assert.equal(
    r.counts.reduce((n, x) => n + x[1], 0),
    900,
  );
  assert.equal(
    combine([
      {
        visits: 3,
        counts: [
          ["a", 2],
          ["b", 1],
        ],
      },
      { visits: 5, counts: [["b", 5]] },
    ]).move,
    "b",
  );
  assert.ok(budget(500, 0, 30, false, 5) < budget(30000, 0, 30, true, 5));
});
test("Opposite-square bishop pair mates on both sides and allows capture draws", () => {
  for (const fen of [
    "k7/8/4K3/8/2BB4/8/8/8 w - - 0 1",
    "K7/8/4k3/8/2bb4/8/8/8 b - - 0 1",
  ]) {
    const b = new Chess(fen);
    assert.equal(probe(b).winner, b.turn());
    for (let n = probe(b).plies; n > 0; n--) {
      const best = endingMove(b);
      assert.equal(best.plies, n);
      b.move(best.move);
    }
    assert.ok(b.isCheckmate());
  }
  assert.equal(
    probe(new Chess("k7/1B6/8/8/8/8/8/2B4K b - - 0 1")).winner,
    null,
  );
});
test("Tactical reranking finds an unvisited free queen", async () => {
  const { tacticalVotes } = await import("../src/distilled.js");
  const b = new Chess("4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1");
  const edges = b
    .moves({ verbose: true })
    .map((move) => ({ move, n: move.lan === "d1d2" ? 40 : 0, prior: 0.01 }));
  const r = tacticalVotes(b, edges, Infinity);
  assert.equal(edges[r.indexOf(Math.max(...r))].move.lan, "d1d5");
  assert.equal(b.history().length, 0);
});
test("Training manifest matches the deployed browser networks", async () => {
  const { readFileSync } = await import("node:fs");
  const { createHash } = await import("node:crypto");
  for (const name of ["spatial34", "openings34"]) {
    const digest = createHash("sha256")
      .update(readFileSync("models/" + name + ".json"))
      .digest("hex");
    assert.equal(digest, student[name]);
  }
});
