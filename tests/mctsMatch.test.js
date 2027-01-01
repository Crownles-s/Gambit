import { test } from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import { readFileSync } from "node:fs";
import { FastBoard } from "../tools/treeFast.js";
import { treeSearch, sample } from "../src/tree.js";
import { loadPolicy } from "../src/policy.js";
import weights from "./fixtures/treeWeights.json" with { type: "json" };
import fixtures from "../docs/mcts/fixtures.json" with { type: "json" };

test("All 50 paired starting positions are distinct and non-terminal", () => {
  const unique = new Set();
  for (const [code, name, pgn] of fixtures) {
    const b = new Chess();
    b.loadPgn(pgn);
    assert.ok(!b.isGameOver());
    unique.add(b.fen().split(" ").slice(0, 4).join(" "));
  }
  assert.equal(unique.size, 50);
});
test("Headless features, decisions and visits match the web engine", () => {
  const buf = readFileSync("public/policy.bin");
  const policy = loadPolicy(
    buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
  );
  for (const fen of [
    new Chess().fen(),
    "r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1",
    "k7/8/8/3pP3/8/8/8/7K w - d6 0 2",
    "7k/P7/8/8/8/8/8/K7 w - - 0 1",
    "rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq g3 0 2",
  ]) {
    const normal = new Chess(fen),
      fast = new FastBoard(fen);
    const inspect = (b) => {
      const moves = b.moves({ verbose: true });
      return [
        moves.map((m) => m.lan),
        sample(b, moves),
        treeSearch(b, weights, { policy, simulations: 90 }),
        b.fen(),
      ];
    };
    assert.deepEqual(inspect(fast), inspect(normal));
  }
});

// The checked-in PGNs are a permanent record. Local model experiments may
// replace tests/fixtures/treeWeights.json, so don't bind this test to the active weights.
test("Release PGNs have matching opening pairs and reproduce both scores", () => {
  const results = JSON.parse(readFileSync("docs/mcts/results.json"));
  for (const stage of ["before", "after"]) {
    const games = readFileSync("docs/mcts/" + stage + ".pgn", "utf8")
      .trim()
      .split(/\r?\n\r?\n(?=\[Event )/);
    assert.equal(games.length, 100);
    const tally = { wins: 0, draws: 0, losses: 0 };
    games.forEach((g, i) => {
      const b = new Chess();
      b.loadPgn(g);
      const h = b.getHeaders(),
        white = i % 2 === 0;
      const [eco, name, line] = fixtures[Math.floor(i / 2)];
      assert.equal(h.ECO, eco);
      assert.equal(h.Opening, name);
      assert.equal(h[white ? "White" : "Black"], "Jonathan MCTS");
      const opening = new Chess();
      opening.loadPgn(line);
      assert.deepEqual(
        b.history().slice(0, opening.history().length),
        opening.history(),
      );
      assert.ok(b.isGameOver());
      if (b.isCheckmate()) {
        assert.equal(h.Result, b.turn() === "b" ? "1-0" : "0-1");
        if ((b.turn() === "b") === white) tally.wins++;
        else tally.losses++;
      } else {
        assert.equal(h.Result, "1/2-1/2");
        tally.draws++;
      }
    });
    for (const key of Object.keys(tally))
      assert.equal(tally[key], results[stage][key]);
    assert.equal(tally.wins + tally.draws / 2, results[stage].points);
  }
});
