import test from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import { motif, phases, lesson } from "../src/coach.js";
test("Recognize a knight fork, a pin and a skewer", () => {
  for (const [fen, move, label] of [
    ["3q3k/8/8/4N3/8/8/8/6K1 w - - 0 1", "Nf7+", "Fork"],
    ["4k3/4n3/8/8/8/8/8/R5K1 w - - 0 1", "Re1", "Pin"],
    ["4q3/4k3/8/8/8/8/8/R5K1 w - - 0 1", "Re1+", "Skewer"],
  ])
    assert.equal(motif(new Chess(fen).move(move)), label);
});
test("Review explains a mating reply and separates phases", () => {
  const b = new Chess();
  b.move("f3");
  b.move("e5");
  const played = b.move("g4"),
    row = {
      played,
      best: { move: "e2e4" },
      actual: { variation: ["g2g4", "d8h4"] },
      color: "w",
      loss: 60,
    };
  assert.match(lesson(row).text, /Qh4# delivers mate/);
  assert.match(phases([row], "w"), /Opening 40.0%/);
});
