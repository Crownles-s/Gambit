import test from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import { LocalEngine } from "../src/stockfish.js";
import { limits, ratings, rivalMove, jonathanMove } from "../src/strength.js";

test("Strength ladder, Stockfish floor and unrestricted Max", () => {
  assert.deepEqual(ratings.slice(0, 5), [400, 600, 800, 1000, 1200]);
  for (const r of ratings.slice(0, -1))
    assert.equal(limits(r).elo, Math.max(1320, r));
  assert.equal(limits("max").elo, null);
  assert.throws(() => limits(3210));
});
test("Native limited bestmove takes precedence over the top PV and the next search can reset to Max", async () => {
  const engine = new LocalEngine(true),
    sent = [];
  engine.send = (cmd) => sent.push(cmd);
  engine.wait = (_, fn) =>
    new Promise((resolve) => {
      fn("info depth 8 nodes 500 score cp 45 pv e2e4 e7e5", resolve);
      fn("bestmove d2d4", resolve);
    });
  const game = new Chess();
  assert.equal((await engine.search(game, limits(1800))).move, "d2d4");
  assert.ok(sent.includes("setoption name UCI_Elo value 1800"));
  await engine.search(game, limits("max"));
  assert.ok(sent.includes("setoption name UCI_LimitStrength value false"));
});
test("Each side returns legal moves across all presets and preserves the position", async () => {
  const engine = { search: async () => ({ move: "e2e4" }) },
    board = new Chess(),
    fen = board.fen();
  const policy = (_, moves) => moves.map((m) => (m.lan === "d2d4" ? 10 : 0));
  const moves = board.moves({ verbose: true }).map((m) => m.lan);
  for (const r of ratings) {
    for (const rand of [() => 0, () => 0.99]) {
      assert.ok(
        moves.includes(await rivalMove(board, engine, String(r), rand)),
      );
      assert.ok(
        moves.includes(
          await jonathanMove(board, policy, null, String(r), engine, rand),
        ),
      );
    }
  }
  assert.equal(await jonathanMove(board, policy, null, "neural", null), "d2d4");
  assert.equal(board.fen(), fen);
});
