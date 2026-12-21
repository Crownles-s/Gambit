import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { replay } from "../src/engine.js";
import { Lessons } from "../src/memory.js";
import { loadPolicy } from "../src/policy.js";

test("Retain deeper legal searches through reload and distinguish draw clocks", () => {
  const board = replay([]);
  const store = new Lessons(null);
  const record = { move: "e2e4", depth: 14, nodes: 30000, full: true };
  assert.equal(store.learn(board, record), true);
  assert.equal(
    store.learn(board, { ...record, move: "d2d4", depth: 12, nodes: 35000 }),
    false,
  );
  assert.equal(
    store.learn(board, { ...record, move: "d2d4", full: false }),
    false,
  );
  assert.equal(
    store.learn(board, { ...record, move: "e2e6", depth: 26 }),
    false,
  );
  const restored = new Lessons(JSON.parse(JSON.stringify(store.list())));
  assert.equal(restored.lookup(board), "e2e4");
  assert.equal(restored.lookup(replay(["Nf3", "Nf6", "Ng1", "Ng8"])), null);
  assert.equal(
    restored.learn(board, { ...record, move: "d2d4", depth: 15 }),
    true,
  );
  assert.equal(restored.lookup(board), "d2d4");
});
test("A teaching step improves the target probability and reset restores the checkpoint", () => {
  const policy = loadPolicy(
    Uint8Array.from(readFileSync("public/policy.bin")).buffer,
  );
  const game = replay(["e4"]);
  const moves = game.moves({ verbose: true });
  const before = policy(game, moves);
  const i = before.indexOf(Math.min(...before));
  const probability = (logits) =>
    Math.exp(logits[i]) / logits.reduce((sum, x) => sum + Math.exp(x), 0);
  policy(game, moves, moves[i].lan);
  assert.ok(probability(policy(game, moves)) > probability(before));
  for (let j = 0; j < 10; j++) policy(game, moves, moves[i].lan);
  assert.ok(policy(game, moves)[i] - before[i] <= 0.75001);
  policy.reset();
  assert.deepEqual(policy(game, moves), before);
});
