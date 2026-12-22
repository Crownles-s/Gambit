import test from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import { replay } from "../src/engine.js";
import {
  evaluatePosition,
  grade,
  variation,
  summarize,
  shouldOverride,
} from "../src/analysis.js";
import { Lessons, importLessons } from "../src/memory.js";

const cp = (value) => ({ type: "cp", value });
const mate = (value) => ({ type: "mate", value });
test("Convert side-to-move scores to the White perspective, including forced mates", () => {
  const black = replay(["e4"]);
  assert.equal(evaluatePosition(black, { score: cp(-124) }).label, "+1.24");
  assert.equal(evaluatePosition(black, { score: mate(3) }).label, "−M3");
  assert.equal(
    evaluatePosition(replay(["f3", "e5", "g4", "Qh4#"])).value,
    -100000,
  );
  assert.equal(
    evaluatePosition(new Chess("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1")).value,
    0,
  );
});
test("Blunders count against the correct side and forced replies incur no loss", () => {
  const white = grade(
    { value: 0 },
    { value: -250 },
    { lan: "a2a3", color: "w" },
    false,
  );
  const black = grade(
    { value: 0 },
    { value: 250 },
    { lan: "a7a6", color: "b" },
    false,
  );
  assert.equal(white.verdict, "Blunder");
  assert.equal(black.verdict, "Blunder");
  assert.ok(Math.abs(black.loss - white.loss) < 1e-6);
  assert.equal(
    grade({ value: 0 }, { value: -500 }, { color: "w", lan: "a2a3" }, true)
      .loss,
    0,
  );
  assert.equal(
    grade(
      { move: "a2a3", value: 0 },
      { value: -100 },
      { color: "w", lan: "a2a3" },
      false,
    ).verdict,
    "Best",
  );
});
test("Ratings skip opening theory, forced moves and the opponent's moves", () => {
  const move = { loss: 3, color: "w", verdict: "Good" };
  const rows = [
    ...Array(7).fill(move),
    { ...move, color: "b" },
    { ...move, book: true },
    { ...move, verdict: "Forced" },
  ];
  assert.equal(summarize(rows, "w").band, undefined);
  const band = summarize([...rows, move], "w").band;
  assert.match(band, /\d+–\d+/);
  assert.equal(summarize(rows, "b").count, 1);
});
test("Classic vetoes a major loss and prioritizes forced mate", () => {
  assert.equal(shouldOverride(cp(30), cp(-40)), true);
  assert.equal(shouldOverride(cp(30), cp(10)), false);
  assert.equal(shouldOverride(cp(10), mate(-1)), true);
  assert.equal(shouldOverride(mate(3), cp(600)), true);
  assert.equal(shouldOverride(mate(-3), mate(-1)), true);
});
test("Analysis notation stops at the first illegal reply and leaves the game intact", () => {
  const game = replay(["e4"]);
  assert.deepEqual(variation(game, ["e7e5", "g1f3", "a3h6"]), ["e5", "Nf3"]);
  assert.deepEqual(game.history(), ["e4"]);
});
test("Backups are validated before any data is merged", async () => {
  const memory = new Lessons([]);
  memory.learn(new Chess(), {
    move: "e2e4",
    depth: 10,
    nodes: 13000,
    full: false,
  });
  const doc = { format: "gambit-lessons-v1", examples: memory.list() };
  const fresh = await importLessons(doc, Chess);
  assert.equal(fresh.lookup(new Chess()), "e2e4");
  await assert.rejects(
    importLessons(
      { ...doc, examples: [{ ...doc.examples[0], move: "e2e7" }] },
      Chess,
    ),
  );
  await assert.rejects(
    importLessons(
      { ...doc, examples: [{ ...doc.examples[0], depth: 5000 }] },
      Chess,
    ),
  );
});
