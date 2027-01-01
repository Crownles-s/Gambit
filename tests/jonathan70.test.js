import assert from "node:assert/strict";
import test from "node:test";
import { createHash } from "node:crypto";
import { Chess } from "chess.js";
import { FastBoard } from "../src/fastBoard.js";
import { auxiliary, decodeAuxiliary } from "../src/auxiliary70.js";
import { Accumulator } from "../src/neural60.js";
import { networkChoice, validNet, sample, treeSearch } from "../src/tree.js";
import base from "../models/mcts-v5.0.json" with { type:"json" };
import weights from "./fixtures/value70.json" with { type:"json" };
import asset from "../models/auxiliary70.json" with { type:"json" };

const previous = { ...base, search53:true, search56:true, search57:true,
  search592:true, hybrid60:true, hybrid65:true };
const net = { ...previous, dual70:true };

test("7.0 preserves named models and local training across upgrades", () => {
  assert.equal(networkChoice(null, false), "hybrid80");
  assert.equal(networkChoice(null, true), "local");
  for (const id of ["dual70", "hybrid65", "hybrid60"]) assert.equal(networkChoice(id, true), "hybrid80");
  assert.ok(validNet(structuredClone(net)));
  assert.ok(!validNet({ ...net, hybrid65:false }));
});

test("auxiliary weights are intact and decode to a color-symmetric evaluator", () => {
  const bytes = Buffer.from(asset.data, "base64");
  assert.equal(createHash("sha256").update(bytes).digest("hex"),
    "37f18f62d772f3107e1d6aaca3898c130c3c86f2ab63e6555fbbca20635a899d");
  assert.throws(() => decodeAuxiliary(bytes.subarray(0, 200)));
  const white = new Chess("4k3/8/8/8/8/8/8/3QK3 w - - 0 1");
  const black = new FastBoard("3qk3/8/8/8/8/8/8/4K3 b - - 0 1");
  assert.ok(auxiliary(white) > 0);
  assert.equal(auxiliary(white), auxiliary(black));
  assert.equal(auxiliary(white), auxiliary(new Chess("3k4/8/8/8/8/8/8/3KQ3 w - - 0 1")));
  assert.ok(auxiliary(new Chess("4k3/8/8/8/8/8/8/3QK3 b - - 0 1")) < 0);
});

test("512-unit value path matches a refreshed accumulator across special moves", () => {
  assert.equal(weights.bias.length, 512);
  for (const [fen, line] of [
    [undefined, ["e4","a6","e5","d5","exd6","cxd6","Nf3","Nf6","Be2","e6","O-O"]],
    ["1r5k/P7/8/8/8/8/8/K7 w - - 0 1", ["axb8=N"]]
  ]) {
    const board = new FastBoard(fen), state = new Accumulator(board, weights);
    for (const move of line) {
      board.move(move);
      state.push(board._history.at(-1).move);
      const moves = board.moves({ verbose:true });
      assert.deepEqual(state.stack[state.ply], new Accumulator(board, weights).stack[0]);
      assert.equal(sample(board, moves, net).positional, state.evaluate(board, moves.length));
    }
  }
});

test("dual evaluation is isolated from 6.5 and restores all search state", () => {
  const board = new FastBoard(), fen = board.fen(), hash = board.hash();
  const counts = new Map(board._positionCount);
  for (const model of [net, previous, net]) {
    const r = treeSearch(board, model, { simulations:16 });
    assert.ok(board.moves({ verbose:true }).some(m => m.lan === r.move));
    assert.equal(r.consultations > 0, !!model.dual70);
    assert.equal(board.fen(), fen);
    assert.equal(board.hash(), hash);
    assert.deepEqual(board._positionCount, counts);
  }
  for (const m of ["Nf3","Nf6","Ng1","Ng8","Nf3","Nf6","Ng1","Ng8"]) board.move(m);
  assert.equal(treeSearch(board, net), null);
  const mate = new FastBoard();
  for (const m of ["f3","e5","g4"]) mate.move(m);
  assert.equal(treeSearch(mate, net, { simulations:8 }).move, "d8h4");
});
