import assert from "node:assert/strict";
import test from "node:test";
import { Chess } from "chess.js";
import { FastBoard } from "../src/fastBoard.js";
import { Accumulator, channels, convolution, moveSquares, patches, validHybrid } from "../src/neural60.js";
import { encodeValue } from "../src/value56.js";
import { networkChoice, predictTree, sample, treeSearch, update } from "../src/tree.js";
import { hybridVotes } from "../src/hybrid.js";
import weights from "./fixtures/hybrid60.json" with { type: "json" };
import base from "../models/mcts-v5.0.json" with { type: "json" };

const previous = { ...base, search53: true, search56: true, search57: true, search592: true };
const model = { ...previous, hybrid60: true };

test("6.0 accumulators equal a full refresh on both sides, including special moves and undo", () => {
  assert.ok(validHybrid(weights));
  assert.equal(validHybrid({ ...weights, kernel: [] }), false);
  for (const Board of [Chess, FastBoard]) {
    for (const [fen, line] of [
      [undefined, ["e4", "a6", "e5", "d5", "exd6", "cxd6"]],
      [undefined, ["a3", "e5", "a4", "e4", "d4", "exd3"]],
      ["r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1", ["O-O", "O-O-O"]],
      ["1r2k3/P7/8/8/8/8/6p1/4K3 w - - 0 1", ["axb8=N", "g1=Q+"]],
    ]) {
      const board = new Board(fen);
      const state = new Accumulator(board, weights);
      function verify() {
        const fresh = new Accumulator(board, weights);
        assert.deepEqual(state.stack[state.ply], fresh.stack[0]);
        assert.equal(state.evaluate(board, 20), fresh.evaluate(board, 20));
      }
      for (const move of line) {
        board.move(move);
        state.push(board._history.at(-1).move);
        verify();
      }
      while (state.ply) {
        state.pop();
        board.undo();
        verify();
      }
    }
  }
});

test("sparse policy convolution agrees with dense 3x3 filters for either perspective", () => {
  const board = new FastBoard();
  for (const move of ["e4", "d5"]) {
    board.move(move);
    const { active } = encodeValue(board);
    const scores = convolution(weights, patches(active));
    const input = new Set(active.filter(i => i < 768));
    for (const square of [0, 7, 27, 28, 56, 63]) {
      let from = 0, to = 0;
      for (let c = 0; c < channels; c++) {
        let v = weights.convBias[c];
        for (let k = 0; k < 9; k++) {
          const x = (square & 7) + k % 3 - 1;
          const y = (square >> 3) + Math.floor(k / 3) - 1;
          if (x < 0 || x > 7 || y < 0 || y > 7) continue;
          for (let p = 0; p < 12; p++) {
            if (input.has(p * 64 + y * 8 + x)) v += weights.kernel[(p * 9 + k) * channels + c];
          }
        }
        from += weights.policy[c] * Math.max(0, v);
        to += weights.policy[channels + c] * Math.max(0, v);
      }
      assert.ok(Math.abs(scores[square] - from) < 1e-5);
      assert.ok(Math.abs(scores[64 + square] - to) < 1e-5);
    }
  }
  assert.deepEqual(moveSquares({ from: "e7", to: "e5" }, "b"), [12, 92]);
});

test("6.0 keeps both neural branches active during search and local training", () => {
  assert.equal(networkChoice("search592", true), "hybrid80");
  assert.equal(networkChoice("hybrid60", true), "hybrid80");
  const board = new FastBoard();
  const fast = treeSearch(board, model, { simulations: 12 });
  const normal = treeSearch(new Chess(), model, { simulations: 12 });
  assert.deepEqual(fast.counts, normal.counts);
  assert.equal(fast.move, normal.move);
  const input = fast.example;
  assert.equal(input.cnn.length, input.target.length);
  assert.ok(input.cnn.every(Number.isFinite));
  const local = structuredClone(model);
  const before = predictTree(local, input);
  const classic = predictTree(previous, sample(board, board.moves({ verbose: true }), previous));
  assert.notDeepEqual(before.logits, classic.logits);
  assert.notEqual(before.value, classic.value);
  update(local, { ...input, reward: 1 });
  assert.notDeepEqual(local.policy, model.policy);
  assert.notDeepEqual(local.value, model.value);
  assert.deepEqual(board.history(), []);
});

test("interrupted tactical search unwinds the accumulator and board together", () => {
  const game = new FastBoard();
  const state = new Accumulator(game, weights);
  const edges = game.moves({ verbose: true }).map(move => ({ move, prior: 0.05 }));
  const result = hybridVotes(game, edges, edges.map(() => 1), Infinity, true,
    { accumulator: state, strategic: true, nodes: 3 });
  assert.equal(result, null);
  assert.equal(state.ply, 0);
  assert.deepEqual(game.history(), []);
  assert.deepEqual(state.stack[0], new Accumulator(game, weights).stack[0]);
});
