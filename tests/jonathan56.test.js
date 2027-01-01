import test from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import { FastBoard } from "../src/fastBoard.js";
import { replay } from "../src/engine.js";
import { positionScore } from "../src/hybrid.js";
import { networkChoice, predictTree, sample, treeSearch, update } from "../src/tree.js";
import { encodeValue, validValue, valueLogit } from "../src/value56.js";
import weights from "./fixtures/value56.json" with { type: "json" };
import base from "../models/mcts-v5.0.json" with { type: "json" };

const previous = { ...base, search53: true };
const model = { ...previous, search56: true };

test("5.6 value features preserve orientation, castling and piece placement", () => {
  assert.ok(validValue(weights));
  assert.ok(!validValue({ ...weights, embedding: [] }));
  const white = new Chess("4k3/8/8/8/3N4/8/8/4K2R w K - 0 1");
  const black = new Chess("4k2r/8/8/3n4/8/8/8/4K3 b k - 0 1");
  const evaluate = board => valueLogit(weights, encodeValue(board));
  assert.ok(Math.abs(evaluate(white) - evaluate(black)) < 1e-10);
  assert.ok(encodeValue(white).active.includes(768));
  assert.notEqual(evaluate(white), evaluate(new Chess("4k3/8/8/8/N7/8/8/4K2R w K - 0 1")));
});

test("5.6 online training uses the blended prediction without altering frozen weights", () => {
  const board = new Chess();
  const input = sample(board, board.moves({ verbose: true }), model);
  const local = structuredClone(model);
  const before = predictTree(local, input);
  assert.ok(Number.isFinite(input.positional));
  assert.deepEqual(before.logits, predictTree(previous, input).logits);
  assert.notEqual(before.value, predictTree(previous, input).value);
  update(local, { ...input, target: input.features.map((_, i) => Number(i === 0)), reward: 1 });
  assert.ok(predictTree(local, input).value > before.value);
  assert.equal(valueLogit(weights, encodeValue(board)), input.positional);
  assert.equal(networkChoice("search56", true), "hybrid80");
  assert.equal(networkChoice("search53", true), "hybrid80");
});

test("5.6 retains history, recognizes draws and gives both adapters the same decision", () => {
  const cycle = ["Nf3", "Nf6", "Ng1", "Ng8"];
  const fast = replay(cycle, FastBoard);
  const options = { simulations: 12 };
  const normal = treeSearch(replay(cycle), model, options);
  const result = treeSearch(fast, model, options);
  assert.equal(result.move, normal.move);
  assert.deepEqual(result.counts, normal.counts);
  assert.deepEqual(fast.history(), cycle);
  for (const move of cycle) fast.move(move);
  assert.equal(treeSearch(fast, model, options), null);
  const mate = new FastBoard("7k/6Q1/5K2/8/8/8/8/8 b - - 100 1");
  assert.equal(treeSearch(mate, model, options), null);
});

test("5.6 rewards a passed pawn when the adjacent blocker falls behind it", () => {
  // c2 keeps the black pawn from also becoming a passer.
  const passed = new Chess("7k/8/8/P7/1p6/8/2P5/K7 w - - 0 1");
  const opposed = new Chess("7k/1p6/8/P7/8/8/2P5/K7 w - - 0 1");
  const bonus = board => positionScore(board, true) - positionScore(board);
  assert.ok(bonus(passed) > bonus(opposed));
});
