import { test } from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import { FastBoard } from "../src/fastBoard.js";
import {
  networkChoice,
  currentModel,
  validNet,
  treeSearch,
} from "../src/tree.js";
import { heldOut } from "../src/autopilot.js";
import { validationPanel } from "../src/learning74.js";
import {
  teacherStats,
  trainingStats,
  openingMoves,
  lessonsFor,
} from "../src/insights.js";
import bank from "../models/check67.json" with { type: "json" };
import seed from "../models/mcts-v5.0.json" with { type: "json" };

const model = currentModel(seed);
test("retired selections migrate, personal gradients and both current models survive", () => {
  assert.equal(networkChoice("large77", true), "hybrid80");
  assert.equal(networkChoice("search7910", true), "search7910");
  assert.equal(networkChoice("local", true), "local");
  assert.ok(validNet(model));
  assert.equal(model.trunk, seed.trunk);
  assert.ok(model.search7910 && !model.hybrid80);
  assert.equal(currentModel({ games: 5 }), null);
});
test("extra reference positions are distinct and excluded from stable training", () => {
  assert.equal(new Set(bank.map(([fen]) => fen)).size, 1536);
  assert.ok(
    bank.every(([fen]) => heldOut(fen.split(" ").slice(0, 4).join(" "))),
  );
  const net = { ...model, hybrid80: true };
  assert.equal(validationPanel(net, 23).length, 96);
});
test("live principal variations are legal and leave the searched board unchanged", () => {
  const game = new FastBoard(),
    start = game.fen(),
    lines = [];
  treeSearch(game, model, {
    simulations: 24,
    onDepth: (info) => lines.push(info),
  });
  assert.ok(lines.length);
  for (const { pv, candidates } of lines) {
    const b = new Chess(start);
    assert.equal(pv[0], candidates[0]);
    for (const move of pv) b.move(move);
  }
  assert.equal(game.fen(), start);
});
test("teacher analytics separate mates from cp and normalize across completed games", () => {
  const cp = (value) => ({ type: "cp", value });
  const quality = teacherStats([
    { best: cp(300), played: cp(50), tactical: true },
    { best: cp(0), played: cp(15) },
    { best: { type: "mate", value: 2 }, played: cp(50), tactical: true },
  ]);
  assert.deepEqual(quality, {
    cp: 250,
    scored: 2,
    blunders: 2,
    missed: 2,
    tactics: 2,
    n: 3,
  });
  const reference = {
    before: { n: 96, hits: 40, loss: 3 },
    after: { n: 96, hits: 43, loss: 2.5 },
  };
  const stats = trainingStats([
    { quality, reference, saved: true, trained: 25, fitMs: 500 },
    { reference, saved: false },
  ]);
  assert.equal(stats.speed, 50);
  assert.equal(stats.efficiency, 25);
  assert.equal(trainingStats([]).speed, null);
});
test("opening frequencies follow the selected line and lessons rank repeated mistakes", () => {
  const games = [
    { moves: ["e4", "c5"], versusBot: true, outcome: "Win" },
    { moves: ["d4", "d5"], versusBot: true },
    { moves: ["e4", "c5"], versusBot: true, outcome: "Draw" },
    { moves: ["e4", "e5"], versusBot: false },
  ];
  assert.deepEqual(openingMoves(games, ["e4"]), [
    { move: "c5", wins: 1, draws: 1, n: 2 },
  ]);
  const review = {
    missed: [{ theme: "Fork", fen: "a", advice: "Look twice" }],
  };
  assert.equal(lessonsFor([{ review }, { review }])[0].n, 2);
});
