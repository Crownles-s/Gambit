import test from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import { FastBoard } from "../src/fastBoard.js";
import { Accumulator } from "../src/neural60.js";
import { valid65, endpoints, tower, newTape, encodeMoves, patch65, jointPolicy } from "../src/neural65.js";
import { encodeValue } from "../src/value56.js";
import { heldOut, partition } from "../src/autopilot.js";
import { reinforce, replayLessons } from "../src/reinforce65.js";
import { networkChoice, sample, predictTree, validNet, treeSearch } from "../src/tree.js";
import { exchangeScore, refine } from "../src/search65.js";
import weights from "../models/hybrid65.json" with { type:"json" };
import base from "../models/mcts-v5.0.json" with { type:"json" };

const net = { ...base, search53:true, search56:true, search57:true, search592:true,
  hybrid60:true, hybrid65:true };

test("6.5 has valid weights, normalized outcome probabilities and independent promotion logits", () => {
  assert.ok(valid65(weights));
  assert.ok(!valid65({ ...weights, layers:[] }));
  assert.equal(networkChoice("hybrid60", true), "hybrid80");
  assert.equal(networkChoice("hybrid65", true), "hybrid80");
  const board = new FastBoard("7k/P7/8/8/8/8/8/K7 w - - 0 1");
  const moves = board.moves({verbose:true});
  const input = sample(board, moves, net);
  const {wdl} = predictTree(net, input);
  assert.ok(wdl.every(x => x >= 0 && x <= 1));
  assert.ok(Math.abs(wdl.reduce((a,b) => a+b,0) - 1) < 1e-9);
  assert.ok(new Set(input.cnn.filter((_, i) => moves[i].promotion)).size > 1);
  const encoded = encodeMoves(moves, board.turn());
  const maps = tower(weights, patch65(encodeValue(board).active), endpoints(encoded), newTape());
  assert.deepEqual(jointPolicy(weights, maps, encoded), input.cnn);
});

test("6.5 incremental values match refreshed values and search restores the input", () => {
  for (const Board of [Chess, FastBoard]) {
    const b = new Board(), state = new Accumulator(b, weights);
    for (const move of ["e4","a6","e5","d5","exd6","cxd6","Nf3","Nf6","Be2","e6","O-O"]) {
      b.move(move);
      state.push(b._history.at(-1).move);
      assert.deepEqual(state.stack[state.ply], new Accumulator(b, weights).stack[0]);
    }
    const fen = b.fen(), hash = b.hash(), counts = new Map(b._positionCount);
    const edges = b.moves({verbose:true}).map(move => ({move,prior:0.02}));
    assert.equal(refine(b, edges, edges.map(() => 1), state, Infinity, 1), null);
    assert.equal(state.ply, 11);
    assert.equal(b.fen(), fen);
    assert.equal(b.hash(), hash);
    assert.deepEqual(b._positionCount, counts);
  }
});

test("6.5 sees an unprofitable capture and excludes illegal pinned recaptures", () => {
  for (const [fen, expected] of [
    ["3r2k1/8/8/3p4/8/8/8/3Q2K1 w - - 0 1", -840],
    ["R2r2k1/8/8/3p4/8/8/8/3Q2K1 w - - 0 1", 100],
  ]) {
    const b = new FastBoard(fen);
    const capture = b._moves().find(m => b.algebraicMove(m) === "d1d5");
    assert.equal(exchangeScore(b, capture), expected);
    assert.equal(b.fen(), fen);
  }
});

test("6.5 completion, repetition and terminal handling survive cached evaluations", () => {
  const b = new FastBoard();
  assert.ok(treeSearch(b, net, {simulations:16}).depth >= 1);
  for (const m of ["Nf3","Nf6","Ng1","Ng8","Nf3","Nf6","Ng1","Ng8"]) b.move(m);
  assert.equal(treeSearch(b,net), null);
  for (const fen of ["7k/5Q2/6K1/8/8/8/8/8 b - - 0 1", "7k/6Q1/6K1/8/8/8/8/8 b - - 0 1"])
    assert.equal(treeSearch(new FastBoard(fen),net), null);
});

test("reward-weighted targets stay normalized and never revive a refuted move", () => {
  const board = new FastBoard(), moves = board.moves({verbose:true});
  const row = { ...sample(board,moves,net), moves:moves.map(m => m.lan), played:moves[0].lan,
    target:moves.map((_,i) => i < 2 ? 0.5 : 0), reward:1 };
  const [win, loss, capped] = reinforce(net, [row, {...row,reward:-1}, {...row,reward:null}]);
  assert.ok(win.target[0] > 0.5 && loss.target[0] < 0.5);
  assert.equal(win.target[2], 0);
  assert.equal(loss.target[0] + loss.target[1], 1);
  assert.deepEqual(capped.target, row.target);
});

test("replay is bounded and excludes held-out positions even across different game orders", () => {
  const board = new FastBoard();
  const rows = board.moves({verbose:true}).map(move => {
    board.move(move);
    const fen = board.fen(), reply = board.moves({verbose:true})[0].lan;
    board.undo();
    return { position:fen.split(" ").slice(0,4).join(" "), fen, move:reply, value:0, priority:1 };
  });
  const {check} = partition(rows,true);
  assert.ok(check.length);
  assert.deepEqual(partition(rows.slice().reverse(),true).check.reverse(), check);
  const local = { ...structuredClone(net), replay65:rows };
  assert.equal(replayLessons(local, [], 1), 8);
  assert.ok(local.replay65.every(r => !heldOut(r.position)));
  assert.ok(validNet(local));
  assert.ok(!validNet({...local, replay65:Array(65).fill(rows[0])}));
});
