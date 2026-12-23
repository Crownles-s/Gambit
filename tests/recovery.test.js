import test from "node:test";
import assert from "node:assert/strict";
import { recover } from "../src/recovery.js";
test("recovery replays a valid mirror and charges only time before checkpoint", () => {
  const row = {
    moves: ["e2e4"],
    level: "tree",
    side: "b",
    checkpoint: 2500,
    clock: { w: 9000, b: 8000, inc: 1000, at: 1000 },
  };
  const restored = recover([{ ...row, moves: ["e2e5"] }, row], { tree: true });
  assert.equal(restored.backup, true);
  assert.equal(restored.game.turn(), "b");
  assert.equal(restored.previous.clock.b, 6500);
  assert.equal(restored.previous.clock.at, null);
  assert.equal(recover([null, { ...row, clock: {} }], { tree: true }), null);
});
