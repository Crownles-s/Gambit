import test from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import { FastBoard } from "../tools/treeFast.js";
import { treeSearch, validNet } from "../src/tree.js";
import search from "../models/mcts-v4.4.json" with { type: "json" };
import original from "../models/mcts-v3.4.json" with { type: "json" };
test("4.4 isolates search changes from network weights", () => {
  const { search44, ...weights } = search;
  assert.equal(search44, true);
  assert.deepEqual(weights, original);
  assert.ok(validNet(search));
});
test("4.4 saves search effort on mate in one and restores the position", () => {
  for (const Board of [Chess, FastBoard]) {
    const b = new Board("7k/8/5KQ1/8/8/8/8/8 w - - 0 1"),
      fen = b.fen();
    const r = treeSearch(b, search, { simulations: 80 });
    assert.equal(r.visits, 1);
    assert.equal(b.fen(), fen);
    b.move(r.move);
    assert.ok(b.isCheckmate());
  }
});
test("fast and browser searches agree at a fixed budget", () => {
  const results = [Chess, FastBoard].map((Board) => {
    const b = new Board();
    b.move("e4");
    b.move("e5");
    const fen = b.fen(),
      r = treeSearch(b, search, { simulations: 12 });
    assert.equal(b.fen(), fen);
    assert.equal(
      r.counts.reduce((s, [, n]) => s + n, 0),
      12,
    );
    assert.ok(r.ranking.every(([, n]) => Number.isFinite(n)));
    return r.move;
  });
  assert.equal(results[0], results[1]);
});
