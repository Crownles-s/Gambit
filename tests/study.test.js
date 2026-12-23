import { test } from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import { progress, branchTree } from "../src/study.js";
test("Alternative lines preserve parent state and share repeated choices", () => {
  const { root, add } = branchTree(new Chess().fen());
  const e4 = add(root, "e2e4");
  add(root, "d2d4");
  add(e4, "c7c5");
  assert.equal(root.children.size, 2);
  assert.equal(add(root, "e4"), e4);
  assert.equal(e4.children.get("c7c5").line.join(" "), "e4 c5");
  assert.throws(() => add(root, "d1d5"));
  assert.equal(root.fen, new Chess().fen());
});
test("Rolling score ignores friends and groups opening families", () => {
  const games = ["Win", "Draw", "Loss"].map((outcome, i) => ({
    versusBot: true,
    outcome,
    opening: "English Opening: " + i,
  }));
  const { curve, openings } = progress([
    ...games,
    { outcome: "Win", versusBot: false },
  ]);
  assert.deepEqual(curve, [0, 25, 50]);
  assert.deepEqual(openings, [
    { name: "English Opening", games: 3, score: 1.5 },
  ]);
});
