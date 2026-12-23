import test from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import {
  turningPoints,
  diagnosis,
  schedule,
  priority,
  hint,
} from "../src/mentor.js";
test("coach separates sides and identifies the mating threat", () => {
  const b = new Chess();
  b.move("f3");
  b.move("e5");
  const row = {
    played: b.move("g4"),
    best: { move: "e2e4" },
    actual: { variation: ["g2g4", "d8h4"] },
    loss: 65,
    color: "w",
  };
  assert.equal(diagnosis(row).theme, "Mate defence");
  const rows = [
    { ...row, color: "b" },
    { ...row, book: true },
    { ...row, loss: 4 },
    row,
  ];
  assert.deepEqual(
    turningPoints(rows, "w").map((r) => r.index),
    [3, 2],
  );
  assert.match(
    hint({ fen: b.fen(), answer: "d8h4", tag: "Checkmate" }),
    /escape/,
  );
});
test("practice prioritizes due tasks then unseen tasks with bigger swings", () => {
  const a = {},
    b = { loss: 7 },
    c = { loss: 36 };
  schedule(a, false, 0);
  assert.equal(a.due, 600000);
  assert.deepEqual(priority([a, b, c], 4000), [c, b, a]);
  assert.equal(priority([c, a], 600001)[0], a);
  schedule(a, true, 1000000);
  assert.equal(a.due, 87400000);
  assert.equal(a.clean, 1);
  assert.equal(a.attempts, 2);
});
