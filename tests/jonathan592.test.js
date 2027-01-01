import assert from "node:assert/strict";
import test from "node:test";
import { Chess } from "chess.js";
import { FastBoard } from "../src/fastBoard.js";
import { teacherPlan } from "../src/autopilot.js";
import { challenge } from "../src/challenge.js";
import { EvaluationCache } from "../src/evaluationCache.js";
import { positionScore } from "../src/hybrid.js";
import { combine } from "../src/parallel.js";
import { adapt } from "../src/stylePlay.js";
import { networkChoice, treeSearch } from "../src/tree.js";
import base from "../models/mcts-v5.0.json" with { type: "json" };

const model = { ...base, search53: true, search56: true, search57: true, search592: true };

test("5.9.2 reuses static evaluations without bypassing draws or changing saved choices", () => {
  assert.equal(networkChoice(null, false), "hybrid80");
  for (const id of ["search56", "search57", "search592"]) assert.equal(networkChoice(id, true), "hybrid80");
  const cache = new EvaluationCache(2);
  assert.equal(cache.read("a", "value", () => 0), 0);
  assert.equal(cache.read("a", "value", () => 1), 0);
  for (const key of ["b", "c"]) cache.read(key, "value", () => 2);
  assert.equal(cache.entries.size, 2);
  assert.equal(cache.entries.has("a"), false);
  const game = new FastBoard();
  const result = treeSearch(game, model, { simulations: 4 });
  assert.equal(treeSearch(game, model, { simulations: 4 }).move, result.move);
  for (const move of ["Nf3", "Nf6", "Ng1", "Ng8", "Nf3", "Nf6", "Ng1", "Ng8"]) game.move(move);
  assert.equal(treeSearch(game, model), null);
});

test("strategic evaluation rewards a king helping its own passed pawn", () => {
  const close = new Chess("7k/8/1K6/P7/8/8/8/8 w - - 0 1");
  const far = new Chess("7k/8/8/P7/8/8/6K1/8 w - - 0 1");
  const bonus = b => positionScore(b, true, true) - positionScore(b, true);
  assert.ok(bonus(close) > bonus(far));
  const fen = close.fen();
  assert.ok(treeSearch(close, model, { simulations: 4 }).move);
  assert.equal(close.fen(), fen);
});

test("loss review targets late confident misses without changing the validation set", () => {
  const rows = Array.from({ length: 15 }, (_, i) => ({
    position: String(i), moves: ["a", "b"], reward: i % 2 ? -1 : 1,
    target: i < 8 ? [0.5, 0.5] : [1, 0],
  }));
  const plan = teacherPlan(rows, null, true);
  assert.deepEqual(plan.slice(0, 2), [rows[11], rows[13]]);
  assert.deepEqual(plan.slice(4), teacherPlan(rows).slice(4));
});

test("the challenger plays both colors and capped games never become wins", async () => {
  const challenger = {}, colors = [];
  const score = await challenge({}, challenger, async () => {}, (game, net) => {
    if (!game.history().length) colors.push(net === challenger);
    return { move: game.moves({ verbose: true })[0].lan };
  });
  assert.deepEqual(colors, [true, false, true, false]);
  assert.equal(score.wins, score.losses);
  assert.equal(score.wins + score.losses + score.draws + score.capped, 4);
});

test("worker influence depends on effort, not arbitrary ranking scale", () => {
  const row = (visits, a, b) => ({
    visits, normalize: true, ranking: [["a", a], ["b", b]],
  });
  assert.equal(combine([row(5, 9000, 0), row(80, 0, 1)]).move, "b");
  assert.equal(combine([row(5, 9000, 0), { ...row(80, 0, 1), refuted: ["b"] }]).move, "a");
});

test("Adaptive uses saved replies on both boards and duel styles preserve the board", () => {
  const style = { moves: 40, checks: 10, captures: 12, lines: [
    { key: new Chess().move("e4").after.split(" ").slice(0, 4).join(" "), n: 3 },
  ] };
  for (const Board of [Chess, FastBoard]) {
    const game = new Board(), moves = game.moves({ verbose: true });
    const scores = adapt(null, style, "balanced", true)(game, moves);
    assert.ok(scores[moves.findIndex(m => m.lan === "e2e4")] > 0);
    assert.deepEqual(game.history(), []);
    game.move("e4");
    game.move("d5");
    const replies = game.moves({ verbose: true });
    const attack = adapt(null, null, "attacking")(game, replies);
    const solid = adapt(null, null, "positional")(game, replies);
    assert.ok(attack[replies.findIndex(m => m.lan === "e4d5")] > 0);
    assert.ok(solid[replies.findIndex(m => m.lan === "g1f3")] > 0);
  }
});
