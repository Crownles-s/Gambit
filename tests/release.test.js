import { test } from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import { probe, endingMove } from "../src/endings.js";
import {
  startClock,
  stopClock,
  remaining,
  clockText,
  canMate,
} from "../src/clock.js";
import { estimate } from "../src/benchmark.js";
import { observeStyle, adapt } from "../src/stylePlay.js";
import { validNet, treeSearch, update } from "../src/tree.js";
import net from "./fixtures/treeWeights.json" with { type: "json" };
import { schedule } from "../src/drills.js";

test("Clock charges only the moving side, never increments a flag", () => {
  const c = startClock("180+2", 1000);
  assert.equal(remaining(c, "b", "w", 3600), 180000);
  assert.equal(remaining(c, "w", "w", 3600), 177400);
  assert.ok(stopClock(c, "w", true, 3600));
  assert.equal(c.w, 179400);
  assert.equal(remaining(c, "w", "w", 8000), 179400);
  c.at = 6000;
  assert.equal(stopClock(c, "b", true, 186000), false);
  assert.equal(c.b, 0);
  assert.equal(clockText(59001), "1:00");
  assert.equal(startClock(""), null);
  assert.equal(canMate(new Chess("k7/8/8/8/8/8/8/K6Q w - - 0 1"), "b"), false);
});
test("Tablebases choose shortest mate, defend longest and preserve colors", () => {
  for (const fen of [
    "7k/8/4K3/8/1Q6/8/8/8 w - - 0 1",
    "7k/8/8/8/8/8/1R6/K7 b - - 0 1",
    "K7/8/8/8/8/8/1q6/7k w - - 0 1",
    "k7/8/8/8/8/8/5r2/7K b - - 0 1",
  ]) {
    const b = new Chess(fen);
    const r = probe(b);
    assert.ok(r?.winner);
    for (let n = r.plies; n > 0; n--) {
      const p = endingMove(b);
      assert.equal(p.plies, n);
      assert.equal(p.winner, r.winner);
      b.move(p.move);
    }
    assert.ok(b.isCheckmate());
  }
});
test("Tablebase leaves a hanging rook, fifty-move draws and unsupported positions distinct", () => {
  assert.equal(
    endingMove(new Chess("k7/1R6/8/8/8/8/8/K7 b - - 0 1")).move,
    "a8b7",
  );
  assert.equal(
    probe(new Chess("7k/8/4K3/8/1Q6/8/8/8 w - - 98 1")).winner,
    null,
  );
  assert.equal(probe(new Chess()), null);
  assert.equal(probe(new Chess("7k/8/8/8/8/8/8/4K2R w K - 0 1")), null);
});
test("MCTS takes mate, normalizes visit targets, preserves the board and trains both heads", () => {
  const b = new Chess();
  for (const san of ["f3", "e5", "g4"]) b.move(san);
  const before = b.fen(),
    model = structuredClone(net);
  const r = treeSearch(b, model, { simulations: 12 });
  assert.equal(r.move, "d8h4");
  assert.equal(r.visits, 12);
  assert.equal(
    r.example.target.reduce((s, x) => s + x, 0),
    1,
  );
  assert.equal(b.fen(), before);
  update(model, { ...r.example, reward: 1 });
  assert.notDeepEqual(model.policy, net.policy);
  assert.notDeepEqual(model.value, net.value);
  assert.ok(validNet(model));
  assert.ok(!validNet({ ...model, games: -1 }));
});
test("Style counts only human moves after the prepared opening", () => {
  const board = new Chess();
  for (const m of ["e4", "d5", "exd5", "Qxd5"]) board.move(m);
  const style = observeStyle(null, board, "w", 2);
  assert.equal(style.moves, 1);
  assert.equal(style.captures, 1);
  assert.equal(style.lines[0].move, "e4d5");
  const b = new Chess();
  b.move("e4");
  const moves = b.moves({ verbose: true }),
    logits = adapt(null, style)(b, moves);
  assert.ok(logits[moves.findIndex((m) => m.san === "d5")] > 0);
});
test("Spaced recall grows to 60 days then resets after a miss", () => {
  const item = { box: 0 };
  for (const days of [1, 3, 7, 14, 30, 60, 60]) {
    schedule(item, true, 0);
    assert.equal(item.due, days * 86400000);
  }
  schedule(item, false, 0);
  assert.equal(item.box, 0);
  assert.equal(item.due, 600000);
});
test("Paired Elo uses a fixed native opponent and reports open bounds", () => {
  assert.equal(estimate([], 1600), null);
  assert.equal(estimate([0.5], 400), null);
  const small = estimate([1, 0, 0.5], 1600),
    large = estimate(Array(50).fill(0.5), 1600);
  assert.equal(small.elo, 1600);
  assert.equal(small.low, null);
  assert.ok(large.low < 1600 && large.high > 1600);
  assert.equal(estimate([1, 1], 1900).high, null);
  assert.throws(() => estimate([2], 1500));
});
test("Pawn table handles promotion, color, opposition and the halfmove limit", () => {
  for (const [fen, color] of [
    ["4k3/8/4K3/4P3/8/8/8/8 w - - 0 1", "w"],
    ["8/8/8/8/4p3/4k3/8/4K3 b - - 0 1", "b"],
  ]) {
    const b = new Chess(fen);
    assert.equal(probe(b).winner, color);
    assert.equal(endingMove(b, false), null);
    for (let i = 0; i < 70 && !b.isGameOver(); i++) {
      const move = endingMove(b);
      assert.equal(move.winner, color);
      b.move(move.move);
    }
    assert.ok(b.isCheckmate());
  }
  assert.equal(probe(new Chess("k7/P7/1K6/8/8/8/8/8 w - - 0 1")).winner, null);
  assert.equal(
    endingMove(new Chess("7k/1P6/1K6/8/8/8/8/8 w - - 99 1")).plies,
    1,
  );
  assert.equal(
    probe(new Chess("4k3/8/4K3/4P3/8/8/8/8 w - - 99 1")).winner,
    null,
  );
});
