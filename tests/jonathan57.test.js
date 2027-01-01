import test from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import { FastBoard } from "../src/fastBoard.js";
import { hybridVotes, replyReserve, screenReplies } from "../src/hybrid.js";
import { networkChoice, treeSearch } from "../src/tree.js";
import base from "../models/mcts-v5.0.json" with { type: "json" };

function candidates(board, moves) {
  const legal = board.moves({ verbose: true });
  return moves.map(lan => ({
    move: legal.find(m => m.lan === lan), n: 0, prior: 1 / moves.length,
  }));
}

test("5.7 screens unvisited finalists without disturbing either board adapter", () => {
  for (const Board of [Chess, FastBoard]) {
    const board = new Board();
    board.move("f3");
    board.move("e5");
    const fen = board.fen();
    const edges = candidates(board, ["g2g4", "e2e4"]);
    screenReplies(board, edges, [100, 1], 0);
    assert.equal(edges[0].mate, undefined);
    screenReplies(board, edges, [100, 1], Infinity);
    assert.equal(edges[0].mate, true);
    assert.equal(edges[1].mate, undefined);
    assert.equal(board.fen(), fen);
    assert.deepEqual(board.history(), ["f3", "e5"]);
  }
});

test("5.7 keeps a completed refutation when the search runs out of nodes", () => {
  const fen = "3r2k1/8/8/3p4/8/8/8/3Q2K1 w - - 0 1";
  const board = new Chess(fen);
  const edges = candidates(board, ["d1d5", "d1e2", "d1a1", "d1b1"]);
  const votes = [100, 10, 2, 1];
  const run = (nodes, progressive) =>
    hybridVotes(board, edges, votes, Infinity, true, { nodes, progressive });
  assert.equal(run(1, true), null);
  assert.equal(run(30, false), null);
  const adjusted = run(30, true);
  assert.ok(adjusted[0] < adjusted[1]);
  assert.deepEqual(adjusted.slice(1), votes.slice(1));
  assert.equal(board.fen(), fen);
});

test("5.7 stays optional and has a legal fallback on an expired clock", () => {
  assert.equal(networkChoice(null, false), "search7910");
  assert.equal(networkChoice("search57", true), "search57");
  assert.equal(replyReserve(Infinity, 35), 0);
  assert.equal(replyReserve(80, 1), 0);
  assert.ok(replyReserve(80, 40) > replyReserve(80, 6));
  assert.ok(replyReserve(20, 40) <= 8);
  const board = new FastBoard();
  const model = { ...base, search53: true, search56: true, search57: true };
  const result = treeSearch(board, model, { simulations: 16, ms: 0 });
  assert.ok(board.moves({ verbose: true }).some(m => m.lan === result.move));
  assert.ok(Math.abs(result.example.target.reduce((a, b) => a + b) - 1) < 1e-10);
});
